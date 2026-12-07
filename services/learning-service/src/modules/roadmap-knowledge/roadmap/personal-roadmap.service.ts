import { randomUUID } from 'node:crypto';
import { readRuntimeSystemConfig } from '@lms/nestjs-common';
import { careerNativeDraftSchema, isCareerSkillSelections } from '@lms/types';
import { Injectable } from '@nestjs/common';
import { ownerComposedRoadmapRecipeV3Schema, ownerEditRecipeV1Schema, ownerItemActionV2Schema, ownerStructureEditRecipeV3Schema, personalRoadmapCloneProposalViewSchema, personalRoadmapCommandAckSchema } from '@lms/types';
import { agentOwnedRoadmapReadQueryV1Schema, agentReadPageV1Schema, agentRoadmapDetailQueryV1Schema, agentRoadmapReadDetailRowV1Schema, agentRoadmapReadSummaryV1Schema, careerCatalogFingerprint, creatorSelectorKey, hasRoadmapSearchWholePhrase, normalizePersonalRoadmapTitle, normalizeRoadmapSearchText, normalizeSkillSupportLabel, personalPlacementId, personalRoadmapProgressSummary, personalRoadmapWarnings, resolveRoadmapSearchTargets, roadmapIdentityPhrases, suggestPersonalRoadmapTitle, validatePersonalResourceSelections, validatePersonalRoadmapDocument } from '@lms/types';
import type { AgentOwnedRoadmapReadQueryV1, AgentReadPageV1, AgentRoadmapDetailQueryV1, AgentRoadmapReadDetailRowV1, AgentRoadmapReadSummaryV1, AdminSkillSupportRequestPage, AdminSkillSupportRequestStatus, AdminSkillSupportRequestSummary, AdminSkillSupportRequestView, OwnerComposedRoadmapRecipeV3, OwnerEditRecipeV1, OwnerItemActionV2, OwnerPreparedProposal, OwnerRecipe, OwnerStructureEditRecipeV3, PersonalItemRef, PersonalProgressView, PersonalRoadmapCloneProposalView, PersonalRoadmapCommandAck, PersonalRoadmapCreateComposition, PersonalRoadmapCreateInput, PersonalRoadmapDocument, PersonalRoadmapExpectedMapping, PersonalRoadmapItemView, PersonalRoadmapListQuery, PersonalRoadmapListResult, PersonalRoadmapOrigin, PersonalRoadmapPreview, PersonalRoadmapPreviewInput, PersonalRoadmapProgressInput, PersonalRoadmapSaveInput, PersonalRoadmapView, Roadmap, RoadmapCatalogSnapshot, RoadmapProgressStatus, SkillSupportRequestContext, SkillSupportRequestFilterStatus, SkillSupportRequestInput, SkillSupportRequestListQuery, SkillSupportRequestSource, SkillSupportRequestStatus, SkillSupportRequestTriageInput, SkillSupportRequestView } from '@lms/types';
import { z } from 'zod';
import type { PersonalRoadmap, Prisma as PrismaTypes } from '../../../generated/prisma/index.js';
import { Prisma } from '../../../generated/prisma/index.js';
import type { CommandAck, PersonalCommandBoundary } from './personal-roadmap-command.js';
import type { PreparedSkillsCreate, SkillsCreateRecipe, SkillsCreateDraftInput } from './personal-roadmap-skills.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { getUserDisplayName, getUsersBatch } from '../../../infrastructure/clients/auth-client.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from '../clients/course-roadmap-client.js';
import { MAX_REVISION, PERSONAL_UUID, PersonalRoadmapError, lockPersonalPlan, personalCommandHash, personalFingerprint, personalRecord, requirePersonalRevision, runPersonalCommand } from './personal-roadmap-command.js';
import { blankPersonalDocument, clonePersonalTemplate, personalOrigin, prepareComposedRoadmapCreate, preparePersonalRoadmapEdit, prepareStructureEditDocument, reconcilePersonalDocument, type PreparedComposedCreate } from './personal-roadmap-structure.js';
import { appendSkillRoadmapDocument, composePersonalSkills, prepareCareerDraft, resolvePersonalSkills, prepareSkillsCreate } from './personal-roadmap-skills.js';
import { verifiedAgentCreatedPlanIds } from './personal-roadmap-origin.js';

type Row = Record<string, any>;
function itemActionSourceFingerprint(catalog: RoadmapCatalogSnapshot, recipe: Extract<OwnerItemActionV2, { mode: 'ITEM_ADD' }>): string {
  return personalFingerprint({ datasetId: catalog.dataset.id,
    source: catalog.dataset.roadmaps.find(roadmap => roadmap.id === recipe.sourceRoadmapId),
    item: catalog.dataset.items.find(item => item.id === recipe.itemId) });
}
export interface OwnerArchivePreparation { planId: string; title: string; revision: number; status: string }
type ResourceSelection = NonNullable<PersonalRoadmapDocument['resourceSelections']>[number];
type ResourceSelectionHistory = Map<string, { itemId: string; selection: ResourceSelection }>;
const agentRoadmapReadCursorSchema = z.object({
  version: z.literal(1), actorHash: z.string().regex(/^[a-f0-9]{64}$/u), queryHash: z.string().regex(/^[a-f0-9]{64}$/u),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/u), lastScannedId: z.string().uuid(), hadMatches: z.boolean(),
}).strict();
type AgentRoadmapReadCursor = z.infer<typeof agentRoadmapReadCursorSchema>;
const agentRoadmapDetailCursorSchema = z.object({
  version: z.literal(1), actorHash: z.string().regex(/^[a-f0-9]{64}$/u), queryHash: z.string().regex(/^[a-f0-9]{64}$/u),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/u), lastOrder: z.number().int().nonnegative(), lastPlacementId: z.string().min(1).max(160), hadMatches: z.boolean(),
}).strict();
const agentOwnedRoadmapDetailEntrySchema = agentRoadmapReadDetailRowV1Schema;
type AgentOwnedRoadmapDetailEntry = AgentRoadmapReadDetailRowV1;
type ResourceSelectionEvent = { kind: 'ARCHIVE'; itemId: string; selection: ResourceSelection } | { kind: 'RESTORE'; selectionId: string };
export type PersonalRoadmapSavePreparation = { catalog: RoadmapCatalogSnapshot | null; visibleItems: Set<string> | null; selectionHistory: ResourceSelectionHistory };
export type PreparedSkillAppend = {
  recipe: Extract<OwnerRecipe, { mode: 'ADD_SKILL' }>;
  recipeHash: string;
  sourceFingerprint: string;
  skillSourceFingerprint: string;
  projection: { title: string; status: 'ACTIVE'; revision: number; sourceRoadmapId: string | null; document: PersonalRoadmapDocument; learningState: unknown };
  effectiveHash: string;
  documentHash: string;
  initStateHash: string;
  sourceDocumentHash: string;
  sourceLearningStateHash: string;
  sourceProgressRevision: number;
  saveInput: { commandId: string; expectedRevision: number; title: string; document: PersonalRoadmapDocument;
    originRequests: NonNullable<PersonalRoadmapSaveInput['originRequests']> };
  preview: Extract<OwnerPreparedProposal['preview'], { kind: 'ADD_SKILL' }>;
};
export type PreparedAgentEdit = {
  recipe: OwnerEditRecipeV1 | OwnerItemActionV2 | OwnerStructureEditRecipeV3; recipeHash: string; sourceFingerprint: string; effectiveHash: string; documentHash: string; initStateHash: string;
  itemSourceFingerprint?: string;
  projection: { title: string; status: 'ACTIVE'; revision: number; sourceRoadmapId: string | null; document: PersonalRoadmapDocument; learningState: unknown };
  sourceDocumentHash: string; sourceLearningStateHash: string; sourceProgressRevision: number;
  saveInput: PersonalRoadmapSaveInput;
  preview: Extract<OwnerPreparedProposal['preview'], { kind: 'EDIT_OWNED_ROADMAP' | 'EDIT_COMPOSED_STRUCTURE' }>;
};
type PersonalSavePrepared = PersonalRoadmapSavePreparation;
const statuses = new Set<RoadmapProgressStatus>(['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED']);
const json = (value: unknown) => value as PrismaTypes.InputJsonValue;
const object = (value: unknown): value is Record<string, unknown> => personalRecord(value);
function currentPersonalPrerequisites(document: PersonalRoadmapDocument, catalog: Row | null): Record<string, string[]> | undefined {
  if (!catalog) return undefined;
  const roadmaps = new Map<string, Row>((catalog.dataset.roadmaps as Row[])
    .filter(roadmap => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status)).map(roadmap => [roadmap.id, roadmap]));
  const current: Record<string, string[]> = {};
  for (const placement of document.placements) {
    if (placement.ref.kind !== 'CANONICAL' || !placement.origin) continue;
    const source = roadmaps.get(placement.origin.roadmapId);
    if (!source || !Array.isArray(source.placements) || !Array.isArray(source.relations)) continue;
    const itemId = placement.ref.itemId;
    const sourcePlacement = source.placements.find((candidate: Row) => candidate.id === placement.origin!.placementId && candidate.itemId === itemId);
    if (!sourcePlacement) continue;
    const relations = source.relations.filter((relation: Row) => relation.type === 'PREREQUISITE' && relation.toPlacementId === sourcePlacement.id);
    const prerequisites = relations.map((relation: Row) => source.placements.find((candidate: Row) => candidate.id === relation.fromPlacementId)?.itemId);
    if (prerequisites.some(itemId => typeof itemId !== 'string')) continue;
    current[placement.id] = [...new Set(prerequisites as string[])];
  }
  return Object.keys(current).length ? current : undefined;
}
const titleValue = (value: unknown): string => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(value)) throw new PersonalRoadmapError('INVALID_INPUT', 400, 'Plan title must contain 1 to 200 characters');
  return value.trim();
};
const DEFAULT_MESSAGES: Record<string, string> = {
  INVALID_INPUT: 'Input does not match the My Roadmap contract', INVALID_GRAPH: 'The document contains invalid structure',
  PLAN_NOT_FOUND: 'My Roadmap was not found', SOURCE_CHANGED: 'The source changed; review the preview and retry',
  REVISION_CONFLICT: 'My Roadmap changed; compare with the current version', PLAN_REVISION_CONFLICT: 'Plan membership changed; reload before retrying',
  ITEM_UNAVAILABLE: 'The canonical Item is no longer publicly available', ARCHIVED: 'Restore this plan before editing or learning',
  DOCUMENT_TOO_LARGE: 'Learning state exceeds 250 KB', UNAUTHENTICATED: 'Authentication is required',
  MATCH_SOURCE_CHANGED: 'The mapped catalog content changed; rerun matching before applying suggestions',
  TITLE_CONFLICT: 'Tên lộ trình đã được sử dụng cho một lộ trình đang theo học. Vui lòng chọn tên khác.',
};
const err = (code: string, status: number, message: string, data?: unknown) => new PersonalRoadmapError(code, status, message === 'The request could not be completed' ? DEFAULT_MESSAGES[code] ?? message : message, data);
function documentOf(row: Row): PersonalRoadmapDocument { return row.document as unknown as PersonalRoadmapDocument; }
function publicCanonicalItems(catalog: RoadmapCatalogSnapshot) {
  const publicIds = new Set(catalog.dataset.roadmaps
    .filter(roadmap => roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')
    .flatMap(roadmap => roadmap.placements.map(placement => placement.itemId)));
  return new Map(catalog.dataset.items.filter(item => publicIds.has(item.id)).map(item => [item.id, item]));
}
export function countPublicCanonicalItems(document: Pick<PersonalRoadmapDocument, 'placements'>, catalog: RoadmapCatalogSnapshot) {
  const publicItems = publicCanonicalItems(catalog);
  return new Set(document.placements.flatMap(placement => placement.ref.kind === 'CANONICAL' && publicItems.has(placement.ref.itemId)
    ? [placement.ref.itemId] : [])).size;
}
export function projectAgentRoadmapDetail(plan: { id: string; title: string; status: string; revision: number; document: PersonalRoadmapDocument }, catalog: RoadmapCatalogSnapshot) {
  const items = publicCanonicalItems(catalog);
  const groupsById = new Map(plan.document.groups.map(group => [group.id, group]));
  const includedPlacements = plan.document.placements.filter(placement => placement.ref.kind === 'CANONICAL'
    && items.has(placement.ref.itemId) && groupsById.has(placement.groupId));
  const placementItems = new Map(includedPlacements.flatMap(placement => {
    if (placement.ref.kind !== 'CANONICAL') return [];
    const item = items.get(placement.ref.itemId);
    return item ? [[placement.id, item] as const] : [];
  }));
  const includedGroupIds = new Set(includedPlacements.map(placement => placement.groupId));
  const groups = plan.document.groups.filter(group => includedGroupIds.has(group.id))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map(group => ({ title: group.title, order: group.order }));
  const projectedItems = includedPlacements
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .flatMap(placement => {
      if (placement.ref.kind !== 'CANONICAL') return [];
      const item = items.get(placement.ref.itemId);
      const group = groupsById.get(placement.groupId);
      if (!item || !group) return [];
      const prerequisites = [...new Set(plan.document.relations
        .filter(relation => relation.type === 'PREREQUISITE' && relation.toPlacementId === placement.id)
        .flatMap(relation => {
          const prerequisite = placementItems.get(relation.fromPlacementId);
          return prerequisite ? [prerequisite.id] : [];
        }))].map(itemId => ({ itemId, title: items.get(itemId)!.title }));
      return [{ itemId: item.id, title: item.title, summary: item.summary, groupTitle: group.title, order: placement.order, prerequisites }];
    });
  return { id: plan.id, title: plan.title, status: plan.status, revision: plan.revision, groups, items: projectedItems };
}
function selectionHistoryFromCommands(rows: unknown[]): ResourceSelectionHistory {
  const history: ResourceSelectionHistory = new Map();
  const ordered = rows.map((row, index) => ({ row, index, revision: object(row) && object(row.result) && Number.isSafeInteger(row.result.revision) ? Number(row.result.revision) : Number.MAX_SAFE_INTEGER }))
    .sort((left, right) => left.revision - right.revision || left.index - right.index);
  for (const { row } of ordered) {
    if (!object(row) || !object(row.result) || !object(row.result.privateData) || !Array.isArray(row.result.privateData.selectionEvents)) continue;
    for (const event of row.result.privateData.selectionEvents) {
      if (!object(event)) continue;
      if (event.kind === 'RESTORE' && typeof event.selectionId === 'string') { history.delete(event.selectionId); continue; }
      if (event.kind !== 'ARCHIVE' || typeof event.itemId !== 'string' || !object(event.selection)) continue;
      const selection = event.selection as unknown as ResourceSelection;
      let canonicalPlacementId: string;
      try { canonicalPlacementId = personalPlacementId({ kind: 'CANONICAL', itemId: event.itemId }); } catch { continue; }
      if (selection.placementId !== canonicalPlacementId || validatePersonalResourceSelections([selection], new Set([selection.placementId])).length) continue;
      history.set(selection.id, { itemId: event.itemId, selection });
    }
  }
  return history;
}
function stateOf(value: unknown): Row {
  if (!object(value)) return { cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [], notes: {}, privateStatuses: {} };
  return {
    cursorPlacementId: typeof value.cursorPlacementId === 'string' ? value.cursorPlacementId : null,
    selectedChoices: object(value.selectedChoices) ? value.selectedChoices : {},
    skippedPlacementIds: Array.isArray(value.skippedPlacementIds) ? value.skippedPlacementIds.filter((id): id is string => typeof id === 'string') : [],
    notes: object(value.notes) ? value.notes : {}, privateStatuses: object(value.privateStatuses) ? value.privateStatuses : {},
  };
}
function refId(ref: PersonalItemRef): string { return ref.kind === 'CANONICAL' ? ref.itemId : ref.privateItemId; }
function selected(document: PersonalRoadmapDocument, state: Row): Record<string, string> {
  const choices = new Map(document.choiceSets.map(choice => [choice.id, new Set(choice.candidates.map(candidate => candidate.id))]));
  return Object.fromEntries(Object.entries(state.selectedChoices as Record<string, unknown>).filter(([key, value]) => choices.get(key)?.has(String(value)))) as Record<string, string>;
}
function safeStatus(row: Row | undefined): RoadmapProgressStatus { return row && statuses.has(row.status) ? row.status : 'NOT_STARTED'; }
function validateDocument(value: unknown): PersonalRoadmapDocument {
  const result = validatePersonalRoadmapDocument(value);
  if (result.errors.some(error => error.reason === 'DOCUMENT_TOO_LARGE')) throw err('DOCUMENT_TOO_LARGE', 413, 'Personal Roadmap document exceeds 250 KB');
  if (result.errors.length) throw err('INVALID_GRAPH', 400, `${result.errors[0].path}: ${result.errors[0].reason}`);
  return value as PersonalRoadmapDocument;
}
function roadmapSourceFingerprint(roadmap: Row, choices: Record<string, string>) {
  return personalFingerprint({ sourceRoadmapId: roadmap.id, title: roadmap.title, groups: roadmap.groups, placements: roadmap.placements, relations: roadmap.relations,
    branches: roadmap.branches, choiceSets: roadmap.choiceSets, selectedChoices: choices });
}
function roadmapById(snapshot: Row, id: string) {
  const row = snapshot.dataset.roadmaps.find((item: Row) => item.id === id && ['PREVIEW', 'SUPPORTED'].includes(item.status));
  if (!row) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
  return row;
}
const supportStatuses = new Set<AdminSkillSupportRequestStatus>(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
const supportFilterStatuses = new Set<SkillSupportRequestFilterStatus>(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'LINKED', 'REJECTED']);
const supportSources = new Set<SkillSupportRequestSource>(['AI', 'CV_JD', 'CAREER', 'MY_ROADMAP', 'OTHER']);

function normalizeSupportFilterStatus(value: SkillSupportRequestFilterStatus | undefined): AdminSkillSupportRequestStatus | undefined {
  if (!value || value === 'ALL') return undefined;
  if (value === 'LINKED') return 'RESOLVED';
  if (value === 'REJECTED') return 'CLOSED';
  return value;
}

function normalizeSupportTriageStatus(value: unknown): AdminSkillSupportRequestStatus | null {
  if (value === 'LINKED') return 'RESOLVED';
  if (value === 'REJECTED') return 'CLOSED';
  return typeof value === 'string' && supportStatuses.has(value as AdminSkillSupportRequestStatus)
    ? (value as AdminSkillSupportRequestStatus)
    : null;
}

function parseSupportContext(value: unknown): SkillSupportRequestContext | undefined {
  if (value === undefined) return undefined;
  if (!object(value) || !exact(value, ['planId', 'placementId', 'roadmapId', 'roadmapTitle'])) {
    throw err('INVALID_INPUT', 400, 'The request could not be completed');
  }
  const clean: SkillSupportRequestContext = {};
  for (const key of ['planId', 'placementId', 'roadmapId', 'roadmapTitle'] as const) {
    const rawVal = value[key];
    if (rawVal === undefined) continue;
    if (typeof rawVal !== 'string' || !rawVal.trim() || rawVal.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(rawVal)) {
      throw err('INVALID_INPUT', 400, 'The request could not be completed');
    }
    clean[key] = rawVal.trim();
  }
  return Object.keys(clean).length ? clean : undefined;
}

function parseSupportDateBoundary(value: unknown): Date | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) throw err('INVALID_INPUT', 400, 'The request could not be completed');
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
  return new Date(parsed);
}

function supportListQuery(value: unknown): {
  status?: AdminSkillSupportRequestStatus;
  source?: SkillSupportRequestSource;
  from?: Date;
  to?: Date;
  search?: string;
  page: number;
  pageSize: number;
} {
  if (!object(value) || !exact(value, ['status', 'source', 'from', 'to', 'search', 'page', 'pageSize'])
    || value.status !== undefined && (typeof value.status !== 'string' || !supportFilterStatuses.has(value.status as SkillSupportRequestFilterStatus))
    || value.source !== undefined && (typeof value.source !== 'string' || (value.source !== 'ALL' && !supportSources.has(value.source as SkillSupportRequestSource)))
    || value.search !== undefined && (typeof value.search !== 'string' || value.search.length > 100 || /[\u0000-\u001f\u007f]/.test(value.search))
    || value.page !== undefined && (!Number.isSafeInteger(value.page) || Number(value.page) < 1)
    || value.pageSize !== undefined && (!Number.isSafeInteger(value.pageSize) || Number(value.pageSize) < 1 || Number(value.pageSize) > 50)) {
    throw err('INVALID_INPUT', 400, 'The request could not be completed');
  }
  const from = parseSupportDateBoundary(value.from);
  const to = parseSupportDateBoundary(value.to);
  if (from && to && from.getTime() >= to.getTime()) throw err('INVALID_INPUT', 400, 'The request could not be completed');
  const page = value.page === undefined ? 1 : Number(value.page);
  const pageSize = value.pageSize === undefined ? 20 : Number(value.pageSize);
  if (!Number.isSafeInteger((page - 1) * pageSize)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
  const search = typeof value.search === 'string' ? value.search.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  const status = normalizeSupportFilterStatus(value.status as SkillSupportRequestFilterStatus | undefined);
  const source = typeof value.source === 'string' && value.source !== 'ALL'
    ? (value.source as SkillSupportRequestSource)
    : undefined;
  return {
    ...(status ? { status } : {}),
    ...(source ? { source } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(search ? { search } : {}),
    page,
    pageSize,
  };
}
function parseExpectedMapping(value: unknown): PersonalRoadmapExpectedMapping | undefined {
  if (value === undefined) return undefined;
  if (!object(value) || !exact(value, ['itemIds', 'fingerprint']) || !Array.isArray(value.itemIds) || value.itemIds.length > 100
    || value.itemIds.some(itemId => typeof itemId !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(itemId))
    || new Set(value.itemIds).size !== value.itemIds.length || typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.fingerprint)) {
    throw err('INVALID_INPUT', 400, 'Expected mapping does not match the request contract');
  }
  return value as unknown as PersonalRoadmapExpectedMapping;
}
function parseCreateComposition(value: unknown): PersonalRoadmapCreateComposition {
  if (!object(value) || !exact(value, ['canonicalItems', 'unsupportedSkills']) || !Array.isArray(value.canonicalItems) || !Array.isArray(value.unsupportedSkills)
    || value.canonicalItems.length + value.unsupportedSkills.length > 100) throw err('INVALID_INPUT', 400, 'Career composition does not match the request contract');
  const importances = new Set(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']);
  const intents = new Set(['LEARN', 'REVIEW']);
  const canonicalIds = new Set<string>();
  const canonicalItems: PersonalRoadmapCreateComposition['canonicalItems'] = [];
  for (const item of value.canonicalItems) {
    if (!object(item) || !exact(item, ['itemId', 'importance', 'intent']) || typeof item.itemId !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(item.itemId)
      || canonicalIds.has(item.itemId) || typeof item.importance !== 'string' || !importances.has(item.importance)
      || typeof item.intent !== 'string' || !intents.has(item.intent) || item.intent === 'REVIEW' && item.importance === 'REQUIRED') {
      throw err('INVALID_INPUT', 400, 'Career composition does not match the request contract');
    }
    canonicalIds.add(item.itemId);
    canonicalItems.push({ itemId: item.itemId, importance: item.importance as PersonalRoadmapCreateComposition['canonicalItems'][number]['importance'], intent: item.intent as 'LEARN' | 'REVIEW' });
  }
  const skillIds = new Set<string>();
  const labels = new Set<string>();
  const unsupportedSkills: PersonalRoadmapCreateComposition['unsupportedSkills'] = [];
  for (const skill of value.unsupportedSkills) {
    if (!object(skill) || !exact(skill, ['id', 'label', 'importance', 'intent']) || typeof skill.id !== 'string' || !PERSONAL_UUID.test(skill.id)
      || skill.id !== skill.id.toLowerCase() || skillIds.has(skill.id) || typeof skill.label !== 'string'
      || typeof skill.importance !== 'string' || !importances.has(skill.importance) || typeof skill.intent !== 'string' || !intents.has(skill.intent)
      || skill.intent === 'REVIEW' && skill.importance === 'REQUIRED') throw err('INVALID_INPUT', 400, 'Career composition does not match the request contract');
    const { label } = normalizeSkillLabel(skill.label);
    const normalized = normalizeSkillSupportLabel(label);
    if (skill.label !== label || labels.has(normalized)) throw err('INVALID_INPUT', 400, 'Career composition does not match the request contract');
    skillIds.add(skill.id);
    labels.add(normalized);
    unsupportedSkills.push({ id: skill.id, label, importance: skill.importance as PersonalRoadmapCreateComposition['unsupportedSkills'][number]['importance'], intent: skill.intent as 'LEARN' | 'REVIEW' });
  }
  return { canonicalItems, unsupportedSkills };
}
function normalizeSkillLabel(value: unknown): { label: string; normalizedLabel: string } {
  if (typeof value !== 'string') throw err('INVALID_INPUT', 400, 'A skill label is required');
  const label = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!label || label.length > 200 || /[\u0000-\u001f\u007f]/.test(label)) throw err('INVALID_INPUT', 400, 'A skill label must contain 1 to 200 characters');
  return { label, normalizedLabel: normalizeSkillSupportLabel(label) };
}
function formatRequesterDisplay(ownerId: string, resolvedName?: string | null): string {
  const shortId = ownerId.slice(0, 8);
  const cleanName = typeof resolvedName === 'string' ? resolvedName.trim() : '';
  return cleanName ? `${cleanName} (#${shortId})` : `Học viên #${shortId}`;
}

function supportView(row: Row): SkillSupportRequestView {
  const resolved = Array.isArray(row.resolvedCanonicalItemIds) ? row.resolvedCanonicalItemIds.filter((id: unknown): id is string => typeof id === 'string') : [];
  const source = typeof row.source === 'string' && supportSources.has(row.source as SkillSupportRequestSource)
    ? (row.source as SkillSupportRequestSource)
    : undefined;
  const context = object(row.contextJson) ? (row.contextJson as SkillSupportRequestContext) : undefined;
  const learnerStatus: SkillSupportRequestStatus = row.status === 'IN_PROGRESS' ? 'OPEN' : row.status;
  return {
    id: row.id,
    label: row.label,
    status: learnerStatus,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
    ...(resolved.length ? { resolvedCanonicalItemIds: resolved } : {}),
    ...(source ? { source } : {}),
    ...(context ? { context } : {}),
  };
}
function adminSupportView(row: Row, resolvedName?: string | null): AdminSkillSupportRequestView {
  return {
    ...supportView(row),
    status: row.status as AdminSkillSupportRequestStatus,
    ownerId: row.ownerId,
    requesterDisplay: formatRequesterDisplay(row.ownerId, resolvedName ?? row.requesterName),
    ...(row.adminNote ? { adminNote: row.adminNote } : {}),
  };
}

@Injectable()
export class PersonalRoadmapService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(actor: string, input: PersonalRoadmapPreviewInput): Promise<PersonalRoadmapPreview> {
    this.requireActor(actor); this.validatePreviewInput(input);
    if (input.mode === 'BLANK') return { mode: 'BLANK', title: 'My Roadmap', document: blankPersonalDocument(), initialSelectedChoices: {}, warnings: [] };
    if (input.mode === 'SKILLS') {
      if (input.careerDraft && process.env.CAREER_V2_DISABLED === 'true') throw err('CAREER_PREVIEW_UNAVAILABLE', 503, 'The request could not be completed');
      const catalog = await getPublicRoadmapCatalog();
      if (input.careerDraft) {
        const title = titleValue(input.title);
        const prepared = await prepareCareerDraft(catalog, actor, title, input.skills, input.careerDraft);
        return { mode: 'SKILLS', title, document: prepared.document, sourceFingerprint: prepared.sourceFingerprint,
          draftFingerprint: prepared.draftFingerprint, skillComposition: prepared.skillComposition, initialSelectedChoices: {}, warnings: [] };
      }
      const composition = await resolvePersonalSkills(catalog, input.skills);
      const document = composePersonalSkills(catalog, composition);
      validateDocument(document);
      return { mode: 'SKILLS', title: input.skills.length ? `Lộ trình ${input.skills.slice(0, 3).map(skill => skill.label).join(' · ')}`.slice(0, 200) : 'My Roadmap',
        document, initialSelectedChoices: {}, warnings: [], sourceFingerprint: composition.fingerprint, skillComposition: composition };
    }
    if (input.mode === 'CLONE') {
      const catalog = await getPublicRoadmapCatalog(); const source = roadmapById(catalog, input.sourceRoadmapId);
      const choices = input.selectedChoices ?? {};
      const sourceFingerprint = roadmapSourceFingerprint(source, choices);
      const prior = input.originatingTurnId ? await this.prisma.personalRoadmapProposal.findFirst({ where: { ownerId: actor, originatingTurnId: input.originatingTurnId }, orderBy: { createdAt: 'desc' } }) : null;
      let proposal = prior;
      if (prior) {
        if (prior.status !== 'READY' || prior.expiresAt <= new Date() || prior.sourceFingerprint !== sourceFingerprint
          || personalFingerprint(prior.selectedChoices ?? {}) !== personalFingerprint(choices)) {
          if (prior.status === 'READY') await this.prisma.personalRoadmapProposal.updateMany({ where: { id: prior.id, ownerId: actor, status: 'READY' }, data: { status: 'EXPIRED' } });
          throw err('PROPOSAL_STALE', 409, 'The request could not be completed');
        }
      } else {
        try {
          proposal = await this.prisma.personalRoadmapProposal.create({ data: { ownerId: actor, sourceRoadmapId: source.id,
            sourceFingerprint, selectedChoices: json(choices), originatingTurnId: input.originatingTurnId,
            expiresAt: new Date(Date.now() + 15 * 60_000) } });
        } catch (error) {
          if (!input.originatingTurnId || !object(error) || error.code !== 'P2002') throw error;
          proposal = await this.prisma.personalRoadmapProposal.findFirst({ where: { ownerId: actor, originatingTurnId: input.originatingTurnId } });
          if (!proposal || proposal.status !== 'READY' || proposal.expiresAt <= new Date() || proposal.sourceFingerprint !== sourceFingerprint
            || personalFingerprint(proposal.selectedChoices ?? {}) !== personalFingerprint(choices)) throw err('PROPOSAL_STALE', 409, 'The request could not be completed');
        }
      }
      const clone = clonePersonalTemplate(source, choices, proposal!.id);
      return { mode: 'CLONE', title: source.title, document: clone.document, initialSelectedChoices: clone.initialSelectedChoices,
        sourceRoadmapId: source.id, sourceFingerprint, proposalId: proposal!.id, warnings: [] };
    }
    throw err('INVALID_INPUT', 400, 'The request could not be completed');
  }

  async create(actor: string, raw: unknown): Promise<PersonalRoadmapCommandAck> {
    const input = this.parseCreate(raw);
    const proposal = input.mode === 'CLONE' ? await this.findOwnedCloneProposal(actor, input.proposalId!) : undefined;
    if (proposal && (proposal.sourceRoadmapId !== input.sourceRoadmapId || proposal.sourceFingerprint !== input.sourceFingerprint)) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
    return this.createCommand(actor, input, undefined, proposal);
  }

  private async findOwnedCloneProposal(actor: string, proposalId: string) {
    if (!PERSONAL_UUID.test(proposalId)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const proposal = await this.prisma.personalRoadmapProposal.findFirst({ where: { id: proposalId, ownerId: actor } });
    if (!proposal) throw err('PROPOSAL_STALE', 409, 'The request could not be completed');
    return proposal;
  }

  async getCloneProposal(actor: string, proposalId: string): Promise<PersonalRoadmapCloneProposalView> {
    this.requireActor(actor);
    const proposal = await this.findOwnedCloneProposal(actor, proposalId);
    if (proposal.status === 'READY' && proposal.expiresAt <= new Date()) {
      await this.prisma.personalRoadmapProposal.updateMany({ where: { id: proposal.id, ownerId: actor, status: 'READY', expiresAt: { lte: new Date() } }, data: { status: 'EXPIRED' } });
      return this.cloneProposalView(actor, await this.findOwnedCloneProposal(actor, proposalId));
    }
    return this.cloneProposalView(actor, proposal);
  }

  async getCloneProposalForTurn(actor: string, originatingTurnId: string): Promise<PersonalRoadmapCloneProposalView> {
    this.requireActor(actor);
    const proposal = await this.findCloneProposalRowForTurn(actor, originatingTurnId);
    if (!proposal) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    return this.getCloneProposal(actor, proposal.id);
  }

  async findCloneProposalForTurn(actor: string, originatingTurnId: string): Promise<PersonalRoadmapCloneProposalView | null> {
    this.requireActor(actor);
    const proposal = await this.findCloneProposalRowForTurn(actor, originatingTurnId);
    return proposal ? this.getCloneProposal(actor, proposal.id) : null;
  }

  private async findCloneProposalRowForTurn(actor: string, originatingTurnId: string): Promise<Row | null> {
    if (!PERSONAL_UUID.test(originatingTurnId)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    return this.prisma.personalRoadmapProposal.findFirst({ where: { ownerId: actor, originatingTurnId }, orderBy: { createdAt: 'desc' } });
  }

  async cancelCloneProposalForTurn(actor: string, originatingTurnId: string, input: unknown) {
    this.requireActor(actor);
    if (!PERSONAL_UUID.test(originatingTurnId)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (!object(input) || !exact(input, ['requestId']) || typeof input.requestId !== 'string' || !PERSONAL_UUID.test(input.requestId)) {
      throw err('INVALID_INPUT', 400, 'The request could not be completed');
    }
    let proposal = await this.prisma.personalRoadmapProposal.findFirst({ where: { ownerId: actor, originatingTurnId } });
    if (!proposal) {
      try {
        proposal = await this.prisma.personalRoadmapProposal.create({ data: { ownerId: actor, sourceRoadmapId: null,
          sourceFingerprint: null, selectedChoices: json({}), originatingTurnId, status: 'CANCELLED',
          expiresAt: new Date('9999-12-31T23:59:59.999Z') } });
      } catch (error) {
        if (!object(error) || error.code !== 'P2002') throw error;
        proposal = await this.prisma.personalRoadmapProposal.findFirst({ where: { ownerId: actor, originatingTurnId } });
        if (!proposal) throw err('PROPOSAL_STALE', 409, 'The request could not be completed');
      }
    }
    return this.cancelCloneProposal(actor, proposal.id, input);
  }

  async cancelCloneProposal(actor: string, proposalId: string, input: unknown): Promise<PersonalRoadmapCloneProposalView> {
    this.requireActor(actor);
    if (!PERSONAL_UUID.test(proposalId) || !object(input) || !exact(input, ['requestId']) || typeof input.requestId !== 'string' || !PERSONAL_UUID.test(input.requestId)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const now = new Date();
    await this.prisma.personalRoadmapProposal.updateMany({ where: { id: proposalId, ownerId: actor, status: 'READY', expiresAt: { gt: now } }, data: { status: 'CANCELLED' } });
    const proposal = await this.prisma.personalRoadmapProposal.findFirst({ where: { id: proposalId, ownerId: actor } });
    if (!proposal) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    if (proposal.status === 'READY' && proposal.expiresAt <= now) {
      await this.prisma.personalRoadmapProposal.updateMany({ where: { id: proposal.id, ownerId: actor, status: 'READY' }, data: { status: 'EXPIRED' } });
    }
    return this.getCloneProposal(actor, proposalId);
  }

  private async cloneProposalView(actor: string, proposal: Row): Promise<PersonalRoadmapCloneProposalView> {
    const sourceRoadmapId = typeof proposal.sourceRoadmapId === 'string' ? proposal.sourceRoadmapId : undefined;
    const sourceFingerprint = typeof proposal.sourceFingerprint === 'string' && /^[a-f0-9]{64}$/u.test(proposal.sourceFingerprint)
      ? proposal.sourceFingerprint : undefined;
    const selectedChoices = object(proposal.selectedChoices) && Object.values(proposal.selectedChoices).every(value => typeof value === 'string')
      ? proposal.selectedChoices as Record<string, string> : undefined;
    const base = { proposalId: proposal.id, expiresAt: proposal.expiresAt.toISOString(),
      ...(proposal.originatingTurnId ? { originatingTurnId: proposal.originatingTurnId } : {}),
      ...(sourceRoadmapId ? { sourceRoadmapId } : {}), ...(sourceFingerprint ? { sourceFingerprint } : {}),
      ...(selectedChoices ? { selectedChoices } : {}) };
    let previewProjection: { previewStatus: 'CURRENT' | 'STALE' | 'UNAVAILABLE'; preview?: NonNullable<PersonalRoadmapCloneProposalView['preview']> } | undefined;
    if (proposal.status === 'READY' && sourceRoadmapId && sourceFingerprint && selectedChoices) {
      previewProjection = { previewStatus: 'STALE' };
      try {
        const catalog = await getPublicRoadmapCatalog();
        const source = catalog.dataset.roadmaps.find(row => row.id === sourceRoadmapId && ['PREVIEW', 'SUPPORTED'].includes(row.status));
        if (source && roadmapSourceFingerprint(source, selectedChoices) === sourceFingerprint) {
          const clone = clonePersonalTemplate(source, selectedChoices, proposal.id);
          const document = validateDocument(clone.document);
          previewProjection = { previewStatus: 'CURRENT', preview: {
            title: source.title, document: { ...document }, initialSelectedChoices: clone.initialSelectedChoices,
            previewHash: personalFingerprint({ title: source.title, document, initialSelectedChoices: clone.initialSelectedChoices }),
          } };
        }
      } catch {
        previewProjection = { previewStatus: 'UNAVAILABLE' };
      }
    }
    const bound = { ...base, ...(previewProjection ?? {}) };
    if (proposal.status !== 'CONFIRMED') {
      return personalRoadmapCloneProposalViewSchema.parse({ ...bound, status: proposal.status });
    }

    const planId = typeof proposal.planId === 'string' ? proposal.planId : undefined;
    let receipt: { status: 'UNKNOWN' } | { status: 'COMMITTED'; ack: PersonalRoadmapCommandAck } = { status: 'UNKNOWN' };
    if (planId && typeof proposal.confirmedCommandId === 'string' && typeof proposal.confirmedPayloadHash === 'string'
      && /^[a-f0-9]{64}$/.test(proposal.confirmedPayloadHash)) {
      const native = await this.prisma.personalRoadmapCommand.findUnique({
        where: { ownerId_commandId: { ownerId: actor, commandId: proposal.confirmedCommandId } },
      });
      if (native && native.operation === 'CREATE' && native.planId === planId && native.payloadHash === proposal.confirmedPayloadHash) {
        const ack = personalRoadmapCommandAckSchema.safeParse(native.result);
        if (ack.success && ack.data.commandId === proposal.confirmedCommandId && ack.data.planId === planId && !ack.data.replayed) {
          receipt = { status: 'COMMITTED', ack: ack.data };
        }
      }
    }
    let readback: { kind: 'COMPLETE' | 'APPLIED_THEN_CHANGED' | 'UNKNOWN'; committedRevision: number; currentRevision?: number } | undefined;
    if (receipt.status === 'COMMITTED') {
      readback = { kind: 'UNKNOWN', committedRevision: receipt.ack.revision };
      try {
        const current = await this.prisma.personalRoadmap.findFirst({ where: { id: receipt.ack.planId, ownerId: actor },
          select: { revision: true, status: true, sourceRoadmapId: true } });
        if (current) readback = { kind: current.status === 'ACTIVE' && current.revision === receipt.ack.revision
          && current.sourceRoadmapId === proposal.sourceRoadmapId
          ? 'COMPLETE' : 'APPLIED_THEN_CHANGED', committedRevision: receipt.ack.revision, currentRevision: current.revision };
      } catch { /* Preserve the committed receipt while its current plan is unavailable. */ }
    }
    return personalRoadmapCloneProposalViewSchema.parse({ ...bound, status: 'CONFIRMED', ...(planId ? { planId } : {}), receipt,
      ...(readback ? { readback } : {}) });
  }

  async prepareSkillsCreate(actor: string, input: SkillsCreateDraftInput, catalog?: RoadmapCatalogSnapshot): Promise<PreparedSkillsCreate> {
    this.requireActor(actor);
    return prepareSkillsCreate(catalog ?? await getPublicRoadmapCatalog(), input);
  }

  async prepareSkillAppend(actor: string, recipe: Extract<OwnerRecipe, { mode: 'ADD_SKILL' }>): Promise<PreparedSkillAppend> {
    this.requireActor(actor); this.requirePlanId(recipe.planId);
    const snapshot = await this.readVerificationSnapshot(actor, recipe.planId);
    if (snapshot.status !== 'ACTIVE' || snapshot.planRevision !== recipe.expectedRevision) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
    return this.composeSkillAppend(snapshot, await getPublicRoadmapCatalog(), recipe);
  }

  async prepareComposedCreate(actor: string, raw: OwnerComposedRoadmapRecipeV3, catalog?: RoadmapCatalogSnapshot): Promise<PreparedComposedCreate> {
    this.requireActor(actor);
    return prepareComposedRoadmapCreate(catalog ?? await getPublicRoadmapCatalog(), raw);
  }

  async prepareAgentEdit(actor: string, raw: OwnerEditRecipeV1 | OwnerItemActionV2 | OwnerStructureEditRecipeV3): Promise<PreparedAgentEdit> {
    this.requireActor(actor);
    if ('schemaVersion' in raw && raw.schemaVersion === 3) {
      return this.prepareComposedStructureEdit(actor, raw);
    }
    const recipe = 'schemaVersion' in raw ? ownerItemActionV2Schema.parse(raw) : ownerEditRecipeV1Schema.parse(raw);
    this.requirePlanId(recipe.planId);
    const snapshot = await this.readVerificationSnapshot(actor, recipe.planId);
    if (snapshot.status !== 'ACTIVE') throw err('ARCHIVED', 409, 'The request could not be completed');
    if (snapshot.planRevision !== recipe.expectedRevision || snapshot.planRevision >= MAX_REVISION) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');

    const title = recipe.mode === 'RENAME_TITLE' ? titleValue(recipe.title) : snapshot.title;
    if (recipe.mode === 'RENAME_TITLE' && normalizePersonalRoadmapTitle(snapshot.title) !== normalizePersonalRoadmapTitle(title)) {
      const activePlans = await this.prisma.personalRoadmap.findMany({ where: { ownerId: actor, status: 'ACTIVE', id: { not: recipe.planId } }, select: { id: true, title: true } });
      if (activePlans.some((plan: Row) => normalizePersonalRoadmapTitle(plan.title) === normalizePersonalRoadmapTitle(title))) {
        throw err('TITLE_CONFLICT', 409, DEFAULT_MESSAGES.TITLE_CONFLICT,
          { suggestedTitle: suggestPersonalRoadmapTitle(title, activePlans.map((plan: Row) => plan.title)) });
      }
    }

    const itemAddCatalog = 'schemaVersion' in recipe && recipe.mode === 'ITEM_ADD' ? await getPublicRoadmapCatalog() : undefined;
    const sourceDocumentHash = personalFingerprint(snapshot.document);
    const sourceLearningStateHash = personalFingerprint(snapshot.learningState);
    const itemSourceFingerprint = itemAddCatalog && 'schemaVersion' in recipe && recipe.mode === 'ITEM_ADD'
      ? itemActionSourceFingerprint(itemAddCatalog, recipe) : undefined;
    const sourceFingerprint = personalFingerprint({ planId: snapshot.planId, title: snapshot.title, status: snapshot.status,
      revision: snapshot.planRevision, sourceRoadmapId: snapshot.sourceRoadmapId, documentHash: sourceDocumentHash,
      learningStateHash: sourceLearningStateHash, progressRevision: snapshot.progressRevision, ...(itemSourceFingerprint ? { itemSourceFingerprint } : {}) });
    const structural = preparePersonalRoadmapEdit(snapshot.document, snapshot.learningState, recipe, snapshot.title, itemAddCatalog);
    const projection = { title, status: 'ACTIVE' as const, revision: snapshot.planRevision + 1, sourceRoadmapId: snapshot.sourceRoadmapId,
      document: structural.document, learningState: structural.learningState };
    const recipeHash = personalFingerprint(recipe);
    const effectiveHash = personalFingerprint({ sourceFingerprint, projection });
    const preview = { kind: 'EDIT_OWNED_ROADMAP' as const, planId: snapshot.planId, title: snapshot.title, status: 'ACTIVE' as const,
      revision: snapshot.planRevision, operation: structural.operation };
    const saveDocument = structuredClone(structural.document);
    const originRequests: NonNullable<PersonalRoadmapSaveInput['originRequests']> = [];
    if ('schemaVersion' in recipe && recipe.mode === 'ITEM_ADD') {
      const placement = saveDocument.placements.find(candidate => candidate.id === `canonical.${recipe.itemId}`);
      if (!placement?.origin) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
      originRequests.push({ placementId: placement.id, roadmapId: placement.origin.roadmapId, sourcePlacementId: placement.origin.placementId });
      delete placement.origin;
    }
    return { recipe, recipeHash, sourceFingerprint, effectiveHash, documentHash: personalFingerprint(projection.document),
      ...(itemSourceFingerprint ? { itemSourceFingerprint } : {}),
      initStateHash: personalFingerprint(projection.learningState), projection, sourceDocumentHash, sourceLearningStateHash,
      sourceProgressRevision: snapshot.progressRevision,
      saveInput: { commandId: recipe.commandId, expectedRevision: recipe.expectedRevision, title, document: saveDocument,
        ...(originRequests.length ? { originRequests } : {}) }, preview };
  }

  async prepareComposedStructureEdit(actor: string, raw: OwnerStructureEditRecipeV3): Promise<PreparedAgentEdit> {
    this.requireActor(actor);
    const recipe = ownerStructureEditRecipeV3Schema.parse(raw);
    this.requirePlanId(recipe.planId);
    const snapshot = await this.readVerificationSnapshot(actor, recipe.planId);
    if (snapshot.status !== 'ACTIVE') throw err('ARCHIVED', 409, 'The request could not be completed');
    if (snapshot.planRevision !== recipe.expectedRevision || snapshot.planRevision >= MAX_REVISION) {
      throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
    }
    const structural = prepareStructureEditDocument(snapshot.document, snapshot.learningState, recipe);
    const sourceDocumentHash = structural.sourceDocumentHash;
    const sourceLearningStateHash = personalFingerprint(snapshot.learningState);
    const sourceFingerprint = personalFingerprint({
      planId: snapshot.planId, title: snapshot.title, status: snapshot.status,
      revision: snapshot.planRevision, sourceRoadmapId: snapshot.sourceRoadmapId,
      documentHash: sourceDocumentHash, learningStateHash: sourceLearningStateHash,
      progressRevision: snapshot.progressRevision,
    });
    const projection = {
      title: snapshot.title, status: 'ACTIVE' as const, revision: snapshot.planRevision + 1,
      sourceRoadmapId: snapshot.sourceRoadmapId, document: structural.document, learningState: structural.learningState,
    };
    const recipeHash = personalFingerprint(recipe);
    const effectiveHash = personalFingerprint({ sourceFingerprint, projection });
    const previewHash = personalFingerprint({
      kind: 'EDIT_COMPOSED_STRUCTURE',
      planId: snapshot.planId,
      sourceRevision: snapshot.planRevision,
      sourceDocumentHash,
      resultingDocumentHash: structural.resultingDocumentHash,
      changes: recipe.changes,
    });
    const preview: Extract<OwnerPreparedProposal['preview'], { kind: 'EDIT_COMPOSED_STRUCTURE' }> = {
      kind: 'EDIT_COMPOSED_STRUCTURE',
      planId: snapshot.planId,
      title: snapshot.title,
      sourceRevision: snapshot.planRevision,
      sourceDocumentHash,
      resultingDocument: structural.document,
      resultingDocumentHash: structural.resultingDocumentHash,
      previewHash,
      changes: recipe.changes,
      ...(structural.warnings.length ? { warnings: structural.warnings } : {}),
    };
    return {
      recipe, recipeHash, sourceFingerprint, effectiveHash,
      documentHash: structural.resultingDocumentHash,
      initStateHash: personalFingerprint(projection.learningState),
      projection, sourceDocumentHash, sourceLearningStateHash,
      sourceProgressRevision: snapshot.progressRevision,
      saveInput: {
        commandId: recipe.commandId,
        expectedRevision: recipe.expectedRevision,
        title: snapshot.title,
        document: structuredClone(structural.document),
      },
      preview,
    };
  }

  private async composeSkillAppend(snapshot: Awaited<ReturnType<PersonalRoadmapService['readVerificationSnapshot']>>,
    catalog: RoadmapCatalogSnapshot, recipe: Extract<OwnerRecipe, { mode: 'ADD_SKILL' }>): Promise<PreparedSkillAppend> {
    const source = catalog.dataset.roadmaps.find(roadmap => roadmap.id === recipe.skillRoadmapId && roadmap.kind === 'SKILL_BASED'
      && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
    if (!source) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
    const selection = { id: source.id, label: source.title, priority: 'MUST' as const, catalogRef: { kind: 'ROADMAP' as const, id: source.id } };
    const skills = await prepareSkillsCreate(catalog, { commandId: recipe.commandId, skills: [selection] });
    if (skills.gaps.length) throw err('UNSUPPORTED_COVERAGE', 409, 'The request could not be completed');
    const appended = appendSkillRoadmapDocument(snapshot.document, skills.projection.document, catalog.dataset, recipe.commandId);
    if (!appended.addedItems.length) throw err('ALREADY_PRESENT', 409, 'The request could not be completed');
    const projection = { title: snapshot.title, status: 'ACTIVE' as const, revision: snapshot.planRevision + 1,
      sourceRoadmapId: snapshot.sourceRoadmapId, document: appended.document, learningState: snapshot.learningState };
    const sourceDocumentHash = personalFingerprint(snapshot.document);
    const sourceLearningStateHash = personalFingerprint(snapshot.learningState);
    const sourceFingerprint = personalFingerprint({ planId: snapshot.planId, title: snapshot.title, status: snapshot.status,
      revision: snapshot.planRevision, sourceRoadmapId: snapshot.sourceRoadmapId, sourceDocumentHash,
      sourceLearningStateHash, progressRevision: snapshot.progressRevision, skillSourceFingerprint: skills.sourceFingerprint });
    const recipeHash = personalFingerprint(recipe);
    const saveDocument = structuredClone(projection.document);
    const originRequests = appended.addedItems.map(item => {
      const placement = saveDocument.placements.find(candidate => candidate.ref.kind === 'CANONICAL' && candidate.ref.itemId === item.itemId);
      if (!placement?.origin) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
      const origin = placement.origin;
      delete placement.origin;
      return { placementId: placement.id, roadmapId: origin.roadmapId, sourcePlacementId: origin.placementId };
    });
    return {
      recipe, recipeHash, sourceFingerprint, skillSourceFingerprint: skills.sourceFingerprint, projection,
      effectiveHash: personalFingerprint({ sourceFingerprint, projection }), documentHash: personalFingerprint(projection.document),
      initStateHash: personalFingerprint(projection.learningState), sourceDocumentHash, sourceLearningStateHash,
      sourceProgressRevision: snapshot.progressRevision,
      saveInput: { commandId: recipe.commandId, expectedRevision: recipe.expectedRevision, title: projection.title,
        document: saveDocument, originRequests },
      preview: { kind: 'ADD_SKILL', planId: snapshot.planId, title: snapshot.title, revision: snapshot.planRevision,
        skillRoadmapId: source.id, skillTitle: source.title, addedItems: appended.addedItems, skippedExistingCount: appended.skippedExistingCount },
    };
  }

  async createSkillsWithBoundary(actor: string, recipe: SkillsCreateRecipe, boundary: PersonalCommandBoundary<PreparedSkillsCreate>): Promise<CommandAck> {
    const { excludedCanonicalItemIds, ...input } = recipe;
    return this.createCommand(actor, input, boundary, undefined, excludedCanonicalItemIds);
  }

  async createComposedWithBoundary(actor: string, raw: OwnerComposedRoadmapRecipeV3,
    boundary: PersonalCommandBoundary<PreparedComposedCreate>): Promise<CommandAck> {
    this.requireActor(actor);
    const input = ownerComposedRoadmapRecipeV3Schema.parse(raw);
    const title = titleValue(input.title);
    const commandId = input.commandId;
    return runPersonalCommand<PreparedComposedCreate>(this.prisma, actor, 'CREATE', null, commandId, input, async (tx, prepared) => {
      await this.assertUniqueActiveTitle(tx, actor, title);
      if (!prepared || prepared.recipeHash !== personalFingerprint(input)) {
        throw err('SOURCE_CHANGED', 409, 'Selected catalog sources changed');
      }
      const document = validateDocument(prepared.projection.document);
      const row = await tx.personalRoadmap.create({ data: {
        ownerId: actor, title, sourceRoadmapId: null, status: 'ACTIVE', revision: 1,
        document: json(document), learningState: json(prepared.projection.learningState),
      } });
      return { planId: row.id, revision: 1, commandId, replayed: false };
    }, async () => {
      const catalog = await getPublicRoadmapCatalog();
      return prepareComposedRoadmapCreate(catalog, input);
    }, {
      beforeTransaction: boundary.beforeTransaction,
      authorize: async (tx, prepared) => {
        if (!prepared) throw err('INVALID_INPUT', 400, 'Missing owner preparation');
        await boundary.authorize(tx, prepared);
      },
      afterReceipt: async (tx, ack, prepared) => {
        if (!prepared) throw err('INVALID_INPUT', 400, 'Missing owner preparation');
        await boundary.afterReceipt(tx, ack, prepared);
      },
    });
  }

  private async createCommand(actor: string, raw: unknown, boundary?: PersonalCommandBoundary<PreparedSkillsCreate>, cloneProposal?: Row,
    excludedCanonicalItemIds?: string[]): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor);
    const input = this.parseCreate(raw); const title = titleValue(input.title);
    const commandId = input.commandId;
    return runPersonalCommand(this.prisma, actor, 'CREATE', null, commandId,
      excludedCanonicalItemIds?.length ? { ...input, excludedCanonicalItemIds } : input, async (tx, prepared) => {
      await this.assertUniqueActiveTitle(tx, actor, title);
      let document: PersonalRoadmapDocument; let sourceRoadmapId: string | null = null; let initialChoices: Record<string, string> = {};
      let notes: Record<string, string> = {};
      if (input.mode === 'BLANK') document = blankPersonalDocument();
      else if (input.mode === 'SKILLS') {
        if (input.careerDraft) {
          const draft = prepared?.careerDraft;
          if (!draft || draft.sourceFingerprint !== input.sourceFingerprint || draft.draftFingerprint !== input.draftFingerprint) {
            throw err('SOURCE_CHANGED', 409, 'The reviewed roadmap changed');
          }
          document = draft.document;
          notes = draft.notes;
        } else {
          if (!prepared?.catalog || !prepared.skillComposition) throw err('INVALID_INPUT', 400, 'Missing skill composition');
          if (prepared.skillComposition.fingerprint !== input.sourceFingerprint) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
          document = prepared.effective?.projection.document ?? composePersonalSkills(prepared.catalog, prepared.skillComposition);
        }
        if (!document.placements.length) throw err('INVALID_INPUT', 400, 'Select at least one roadmap item');
      }
      else if (input.mode === 'CLONE') {
        if (!prepared?.catalog || !input.sourceRoadmapId) throw err('INVALID_INPUT', 400, 'The request could not be completed');
        const source = roadmapById(prepared.catalog, input.sourceRoadmapId);
        const fingerprint = roadmapSourceFingerprint(source, input.selectedChoices ?? {});
        if (fingerprint !== input.sourceFingerprint) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        await this.assertExpectedMapping(prepared.catalog, source.id, input.expectedMapping);
        const clone = clonePersonalTemplate(source, input.selectedChoices ?? {}, cloneProposal?.id);
        document = input.composition
          ? this.composeCareerCreate(clone.document, prepared.catalog, input.composition)
          : clone.document;
        initialChoices = clone.initialSelectedChoices; sourceRoadmapId = source.id;
      } else throw err('INVALID_INPUT', 400, 'The request could not be completed');
      validateDocument(document);
      const row = await tx.personalRoadmap.create({ data: { ownerId: actor, title, sourceRoadmapId, status: 'ACTIVE', revision: 1,
        document: json(document), learningState: json({ cursorPlacementId: null, selectedChoices: initialChoices, skippedPlacementIds: [], notes, privateStatuses: {} }) } });
      return { planId: row.id, revision: 1, commandId, replayed: false };
    }, async () => {
      if (input.mode === 'SKILLS') {
        if (input.careerDraft && boundary) throw err('INVALID_INPUT', 400, 'Invalid native career draft');
        if (input.careerDraft && process.env.CAREER_V2_DISABLED === 'true') throw err('CAREER_PREVIEW_UNAVAILABLE', 503, 'The request could not be completed');
        const catalog = await getPublicRoadmapCatalog();
        if (input.careerDraft) return { catalog, visibleItems: new Set<string>(), careerDraft: await prepareCareerDraft(catalog, actor, title, input.skills, input.careerDraft) };
        return { catalog, visibleItems: new Set<string>(), skillComposition: await resolvePersonalSkills(catalog, input.skills!),
          effective: boundary ? await prepareSkillsCreate(catalog, { commandId, title, skills: input.skills!, excludedCanonicalItemIds }) : undefined };
      }
      if (input.mode === 'CLONE') return { catalog: await getPublicRoadmapCatalog(), visibleItems: new Set<string>() };
      return undefined;
    }, boundary || input.mode === 'CLONE' ? {
      beforeTransaction: boundary?.beforeTransaction,
      authorize: async (tx, prepared) => {
        if (input.mode === 'CLONE') {
          if (!cloneProposal || cloneProposal.ownerId !== actor || cloneProposal.sourceRoadmapId !== input.sourceRoadmapId
            || cloneProposal.sourceFingerprint !== input.sourceFingerprint
            || personalFingerprint(cloneProposal.selectedChoices ?? {}) !== personalFingerprint(input.selectedChoices ?? {})) throw err('PROPOSAL_STALE', 409, 'The request could not be completed');
          const claimed = await tx.personalRoadmapProposal.updateMany({ where: { id: cloneProposal.id, ownerId: actor, status: 'READY', expiresAt: { gt: new Date() } }, data: { status: 'CONFIRMED' } });
          if (claimed.count !== 1) throw err('PROPOSAL_STALE', 409, 'The request could not be completed');
        }
        if (boundary) {
          if (!prepared || !('effective' in prepared) || !prepared.effective) throw err('INVALID_INPUT', 400, 'Missing owner preparation');
          await boundary.authorize(tx, prepared.effective);
        }
      },
      afterReceipt: async (tx, ack, prepared) => {
        if (input.mode === 'CLONE' && cloneProposal) {
          const receipt = await tx.personalRoadmapCommand.findUnique({
            where: { ownerId_commandId: { ownerId: actor, commandId: ack.commandId } },
          });
          if (!receipt || receipt.operation !== 'CREATE' || receipt.planId !== ack.planId || !/^[a-f0-9]{64}$/.test(receipt.payloadHash)) {
            throw err('RECEIPT_UNAVAILABLE', 503, 'The request could not be completed');
          }
          await tx.personalRoadmapProposal.update({ where: { id: cloneProposal.id }, data: {
            planId: ack.planId, confirmedCommandId: ack.commandId, confirmedPayloadHash: receipt.payloadHash,
          } });
        }
        if (boundary) {
          if (!prepared || !('effective' in prepared) || !prepared.effective) throw err('INVALID_INPUT', 400, 'Missing owner preparation');
          await boundary.afterReceipt(tx, ack, prepared.effective);
        }
      },
    } : undefined);
  }

  async list(actor: string, query: PersonalRoadmapListQuery = {}): Promise<PersonalRoadmapListResult> {
    this.requireActor(actor);
    const status = query.status ?? 'ACTIVE'; const page = query.page ?? 1; const pageSize = query.pageSize ?? 20;
    if (!['ACTIVE', 'ARCHIVED'].includes(status) || query.origin !== undefined && query.origin !== 'CV_JD'
      || query.search !== undefined && (typeof query.search !== 'string' || query.search.length > 100 || /[\u0000-\u001f\u007f]/.test(query.search))
      || !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const where: PrismaTypes.PersonalRoadmapWhereInput = {
      ownerId: actor, status,
      ...(query.origin === 'CV_JD' ? { AND: [
        { document: { path: ['careerSource', 'version'], equals: 2 } },
        { OR: [
          { document: { path: ['careerSource', 'sourceKinds'], array_contains: ['CV'] } },
          { document: { path: ['careerSource', 'sourceKinds'], array_contains: ['JD'] } },
        ] },
      ] } : {}),
    };
    const orderBy = query.origin === 'CV_JD' ? [{ createdAt: 'desc' as const }, { id: 'desc' as const }]
      : [{ updatedAt: 'desc' as const }, { id: 'desc' as const }];
    const search = query.search === undefined ? '' : normalizePersonalRoadmapTitle(query.search);
    const selectFields = { id: true, title: true, status: true, sourceRoadmapId: true, revision: true, createdAt: true, updatedAt: true, archivedAt: true };
    if (search) {
      const rows = await this.prisma.personalRoadmap.findMany({ where, orderBy, select: selectFields });
      const pagedRows = rows.filter((row: Row) => normalizePersonalRoadmapTitle(row.title).includes(search));
      const slice = pagedRows.slice((page - 1) * pageSize, page * pageSize);
      const { aiPlanIds, cvJdPlanIds } = await this.findOriginPlanIds(actor, slice.map((row: Row) => row.id));
      return { entries: slice.map((row: Row) => this.listEntry(row, this.deriveOrigin(row, aiPlanIds, cvJdPlanIds))), total: pagedRows.length, page, pageSize };
    }
    const [rows, total] = await Promise.all([this.prisma.personalRoadmap.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize,
      select: selectFields }), this.prisma.personalRoadmap.count({ where })]);
    const { aiPlanIds, cvJdPlanIds } = await this.findOriginPlanIds(actor, rows.map((row: Row) => row.id));
    return { entries: rows.map(row => this.listEntry(row, this.deriveOrigin(row, aiPlanIds, cvJdPlanIds))), total, page, pageSize };
  }

  async listAgentRoadmapSummaries(actor: string, readQuery?: AgentOwnedRoadmapReadQueryV1): Promise<{
    roadmaps: Array<{ id: string; title: string; status: string; revision: number; itemCount: number; updatedAt: string }>;
  } | AgentReadPageV1<AgentRoadmapReadSummaryV1>> {
    if (readQuery) return this.queryAgentRoadmaps(actor, readQuery);
    this.requireActor(actor);
    const rows = await this.prisma.personalRoadmap.findMany({ where: { ownerId: actor, status: 'ACTIVE' },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, title: true, status: true, revision: true, updatedAt: true, document: true } });
    if (!rows.length) return { roadmaps: [] as { id: string; title: string; status: string; revision: number; itemCount: number; updatedAt: string }[] };
    const catalog = await getPublicRoadmapCatalog();
    const roadmaps = rows.map((row: Row) => {
      const document = documentOf(row);
      const itemCount = countPublicCanonicalItems(document, catalog);
      return { id: row.id, title: row.title, status: row.status, revision: row.revision, itemCount, updatedAt: row.updatedAt.toISOString() };
    });
    return { roadmaps };
  }

  private async queryAgentRoadmaps(actor: string, rawQuery: AgentOwnedRoadmapReadQueryV1): Promise<AgentReadPageV1<AgentRoadmapReadSummaryV1>> {
    this.requireActor(actor);
    const query = agentOwnedRoadmapReadQueryV1Schema.parse(rawQuery);
    const parsePage = (value: unknown) => agentReadPageV1Schema(agentRoadmapReadSummaryV1Schema).parse(value) as AgentReadPageV1<AgentRoadmapReadSummaryV1>;
    const titleQuery = normalizeRoadmapSearchText(query.query ?? '');
    const itemQuery = normalizeRoadmapSearchText(query.itemQuery ?? '');
    const actorHash = personalFingerprint(actor);
    const queryHash = personalFingerprint({ titleQuery, itemQuery, status: query.status, limit: query.limit });
    const where = { ownerId: actor, ...(query.status === 'ALL' ? {} : { status: query.status }) };
    const readMetadata = () => this.prisma.personalRoadmap.findMany({ where, orderBy: [{ id: 'asc' }],
      select: { id: true, revision: true, status: true } });
    const metadata = await readMetadata();
    const catalog = await getPublicRoadmapCatalog();
    const catalogFingerprint = personalFingerprint(catalog.dataset);
    const sourceHash = personalFingerprint({ metadata: metadata.map((row: Row) => ({ id: row.id, revision: row.revision, status: row.status }))
      .sort((left: Row, right: Row) => left.id.localeCompare(right.id)), catalogFingerprint });
    let cursor: AgentRoadmapReadCursor | undefined;
    if (query.cursor) {
      try { cursor = agentRoadmapReadCursorSchema.parse(JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'))); }
      catch { return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false }); }
      if (cursor.actorHash !== actorHash || cursor.queryHash !== queryHash) {
        return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
      }
      if (cursor.sourceHash !== sourceHash) {
        return parsePage({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
      }
      if (!metadata.some((row: Row) => row.id === cursor!.lastScannedId)) {
        return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
      }
    }

    const rows = await this.prisma.personalRoadmap.findMany({ where: { ...where, ...(cursor ? { id: { gt: cursor.lastScannedId } } : {}) },
      orderBy: [{ id: 'asc' }], take: 100,
      select: { id: true, title: true, status: true, revision: true, document: true } });
    const publicItems = publicCanonicalItems(catalog);
    const titleTargets = resolveRoadmapSearchTargets(query.query ?? '', (rows as Row[]).map((row: Row) => ({ title: String(row.title ?? '') })));
    const data: AgentRoadmapReadSummaryV1[] = [];
    let omittedMatchCount = 0;
    let lastScannedId = cursor?.lastScannedId;
    for (const row of rows as Row[]) {
      lastScannedId = row.id;
      if (titleTargets.length === 1) {
        const target = titleTargets[0]!;
        if (!roadmapIdentityPhrases({ title: row.title }).some(phrase => phrase.includes(target) || hasRoadmapSearchWholePhrase(phrase, target))) continue;
      } else if (titleTargets.length > 1) {
        if (!titleTargets.some(target => roadmapIdentityPhrases({ title: row.title }).some(phrase => phrase === target || hasRoadmapSearchWholePhrase(phrase, target)))) continue;
      }
      const matchedItems = new Map<string, AgentRoadmapReadSummaryV1['matchedItems'][number]>();
      if (itemQuery) {
        for (const placement of documentOf(row).placements) {
          if (placement.ref.kind !== 'CANONICAL' || matchedItems.has(placement.ref.itemId)) continue;
          const item = publicItems.get(placement.ref.itemId);
          if (!item) continue;
          const titleMatches = normalizeRoadmapSearchText(item.title).includes(itemQuery);
          const summaryMatches = normalizeRoadmapSearchText(item.summary).includes(itemQuery);
          if (titleMatches || summaryMatches) matchedItems.set(item.id, { itemRef: { kind: 'ITEM', id: item.id }, title: item.title,
            matchBasis: titleMatches ? 'TITLE' : 'SUMMARY' });
        }
        if (!matchedItems.size) continue;
      }
      const matches = [...matchedItems.values()];
      omittedMatchCount = Math.min(100_000, omittedMatchCount + Math.max(0, matches.length - 20));
      data.push({ id: row.id, type: 'MY_ROADMAP', scope: 'OWNED', title: row.title, status: row.status,
        revisionOrFingerprint: row.revision, matchedItems: matches.slice(0, 20) });
      if (data.length >= query.limit) break;
    }
    const lastId = lastScannedId ?? cursor?.lastScannedId;
    const complete = !lastId || !metadata.some((row: Row) => row.id > lastId);
    const [currentMetadata, currentCatalog] = await Promise.all([readMetadata(), getPublicRoadmapCatalog()]);
    if (personalFingerprint({ metadata: currentMetadata.map((row: Row) => ({ id: row.id, revision: row.revision, status: row.status }))
      .sort((left: Row, right: Row) => left.id.localeCompare(right.id)),
    catalogFingerprint: personalFingerprint(currentCatalog.dataset) }) !== sourceHash) {
      return parsePage({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    }
    const hadMatches = Boolean(cursor?.hadMatches || data.length);
    if (!data.length && complete && !hadMatches) {
      return parsePage({ version: 1, status: 'NO_MATCH', data: [],
        provenance: { owner: 'LEARNING', entityRefs: [], revisionOrFingerprint: sourceHash, fetchedAt: new Date().toISOString(), exportDisposition: 'OWNER_SCOPED_READ' },
        omissions: [], complete: true });
    }
    const nextCursor = !complete && lastId ? Buffer.from(JSON.stringify({ version: 1, actorHash, queryHash, sourceHash,
      lastScannedId: lastId, hadMatches }), 'utf8').toString('base64url') : undefined;
    return parsePage({ version: 1, status: 'OK', data,
      provenance: { owner: 'LEARNING', entityRefs: data.map(row => ({ kind: 'MY_ROADMAP', id: row.id })),
        revisionOrFingerprint: sourceHash, fetchedAt: new Date().toISOString(), exportDisposition: 'OWNER_SCOPED_READ' },
      omissions: omittedMatchCount ? [{ reason: 'SCAN_LIMIT', count: omittedMatchCount }] : [],
      ...(nextCursor ? { nextCursor } : {}), complete });
  }

  async getAgentRoadmapDetail(actor: string, id: string, readQuery?: AgentRoadmapDetailQueryV1) {
    if (readQuery) return this.queryAgentRoadmapDetail(actor, id, readQuery);
    this.requireActor(actor); this.requirePlanId(id);
    const row = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor },
      select: { id: true, title: true, status: true, revision: true, document: true } });
    if (!row) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    const catalog = await getPublicRoadmapCatalog();
    return projectAgentRoadmapDetail({ ...row, document: documentOf(row) }, catalog);
  }

  private async queryAgentRoadmapDetail(actor: string, id: string, rawQuery: AgentRoadmapDetailQueryV1): Promise<AgentReadPageV1<AgentOwnedRoadmapDetailEntry>> {
    this.requireActor(actor); this.requirePlanId(id);
    const query = agentRoadmapDetailQueryV1Schema.parse(rawQuery);
    const row = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor },
      select: { id: true, title: true, status: true, revision: true, document: true } });
    const pageSchema = agentReadPageV1Schema(agentOwnedRoadmapDetailEntrySchema);
    const parsePage = (value: unknown) => pageSchema.parse(value) as AgentReadPageV1<AgentOwnedRoadmapDetailEntry>;
    if (!row) return parsePage({ version: 1, status: 'DENIED', safeReason: 'NOT_FOUND_OR_UNAVAILABLE', retryable: false });
    const catalog = await getPublicRoadmapCatalog();
    const catalogFingerprint = personalFingerprint(catalog.dataset);
    const actorHash = personalFingerprint(actor);
    const queryHash = personalFingerprint({ planId: id, limit: query.limit });
    const sourceHash = personalFingerprint({ planId: id, revision: row.revision, status: row.status, catalogFingerprint });
    let cursor: z.infer<typeof agentRoadmapDetailCursorSchema> | undefined;
    if (query.cursor) {
      try { cursor = agentRoadmapDetailCursorSchema.parse(JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'))); }
      catch { return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false }); }
      if (cursor.actorHash !== actorHash || cursor.queryHash !== queryHash) {
        return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
      }
      if (cursor.sourceHash !== sourceHash) return parsePage({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    }

    const document = documentOf(row);
    const publicItems = publicCanonicalItems(catalog);
    const groups = new Map(document.groups.map(group => [group.id, group]));
    const placements = document.placements.flatMap(placement => {
      if (placement.ref.kind !== 'CANONICAL' || !groups.has(placement.groupId)) return [];
      const item = publicItems.get(placement.ref.itemId);
      const group = groups.get(placement.groupId);
      if (!item || !group) return [];
      return [{ placement, item, group }];
    }).sort((left, right) => left.placement.order - right.placement.order || left.placement.id.localeCompare(right.placement.id));
    const omittedPlacements = document.placements.length - placements.length;
    const publicPlacementIds = new Set(placements.map(({ placement }) => placement.id));
    const afterCursor = placements.filter(({ placement }) => !cursor || placement.order > cursor.lastOrder
      || placement.order === cursor.lastOrder && placement.id > cursor.lastPlacementId);
    const selected = afterCursor.slice(0, query.limit);
    const data = selected.map(({ placement, item, group }) => ({
      placementId: placement.id,
      group: { id: group.id, title: group.title, order: group.order, ...(group.parentId ? { parentId: group.parentId } : {}) },
      itemRef: { kind: 'ITEM' as const, id: item.id }, itemTitle: item.title, itemSummary: item.summary,
      order: placement.order, importance: placement.importance,
      ...(placement.branchId ? { branchId: placement.branchId } : {}),
      ...(placement.choiceMembership ? { choiceMembership: placement.choiceMembership } : {}),
      relations: document.relations.filter(relation => relation.toPlacementId === placement.id && publicPlacementIds.has(relation.fromPlacementId))
        .map(({ id: relationId, type, fromPlacementId, toPlacementId }) => ({ id: relationId, type, fromPlacementId, toPlacementId })),
    }));
    const unresolvedRelations = document.relations.filter(relation => !publicPlacementIds.has(relation.fromPlacementId)
      || !publicPlacementIds.has(relation.toPlacementId)).length;
    const complete = afterCursor.length <= query.limit;
    const last = selected[selected.length - 1]?.placement;
    const hadMatches = Boolean(cursor?.hadMatches || placements.length);
    const provenance = { owner: 'LEARNING' as const, entityRefs: [{ kind: 'MY_ROADMAP' as const, id }],
      revisionOrFingerprint: sourceHash, roadmapRevision: row.revision, fetchedAt: new Date().toISOString(), exportDisposition: 'OWNER_SCOPED_READ' as const };
    const omissions = [
      ...(omittedPlacements ? [{ reason: 'PRIVATE_FIELDS' as const, count: Math.min(20, omittedPlacements) }] : []),
      ...(unresolvedRelations ? [{ reason: 'UNRESOLVED_RELATION' as const, count: Math.min(20, unresolvedRelations) }] : []),
    ];
    const [current, currentCatalog] = await Promise.all([
      this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor }, select: { revision: true, status: true } }),
      getPublicRoadmapCatalog(),
    ]);
    if (!current || current.revision !== row.revision || current.status !== row.status
      || personalFingerprint(currentCatalog.dataset) !== catalogFingerprint) {
      return parsePage({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    }
    if (!data.length && complete && !hadMatches && omittedPlacements === 0) {
      return parsePage({ version: 1, status: 'NO_MATCH', data: [], provenance, omissions: [], complete: true });
    }
    const nextCursor = !complete && last ? Buffer.from(JSON.stringify({ version: 1, actorHash, queryHash, sourceHash,
      lastOrder: last.order, lastPlacementId: last.id, hadMatches }), 'utf8').toString('base64url') : undefined;
    return parsePage({ version: 1, status: 'OK', data, provenance, omissions,
      ...(nextCursor ? { nextCursor } : {}), complete });
  }

  async requestSkillSupport(actor: string, raw: unknown): Promise<SkillSupportRequestView> {
    this.requireActor(actor);
    const intakeFlag = await readRuntimeSystemConfig({
      caller: 'learning-service',
      key: 'feature_skill_support_intake',
      fallback: true,
      validate: (value): value is boolean => typeof value === 'boolean',
    });
    if (!intakeFlag.value) {
      throw err('SKILL_SUPPORT_INTAKE_DISABLED', 503, 'Chức năng gửi yêu cầu kỹ năng mới hiện đang tạm tắt.');
    }
    if (!object(raw) || !exact(raw, ['commandId', 'skillLabel', 'source', 'context'])
      || typeof raw.commandId !== 'string' || !PERSONAL_UUID.test(raw.commandId)
      || raw.source !== undefined && (typeof raw.source !== 'string' || !supportSources.has(raw.source as SkillSupportRequestSource))) {
      throw err('INVALID_INPUT', 400, 'The request could not be completed');
    }
    const commandId = raw.commandId;
    const { label, normalizedLabel } = normalizeSkillLabel(raw.skillLabel);
    const source = raw.source as SkillSupportRequestSource | undefined;
    const context = parseSupportContext(raw.context);
    const payloadHash = personalCommandHash(actor, 'SKILL_SUPPORT_REQUEST', null, {
      normalizedLabel,
      ...(source ? { source } : {}),
      ...(context ? { context } : {}),
    });
    const commandKey = { ownerId_commandId: { ownerId: actor, commandId } };
    const replay = async (client: typeof this.prisma) => {
      const receipt = await client.skillSupportRequestCommand.findUnique({ where: commandKey });
      if (!receipt) return undefined;
      if (receipt.payloadHash !== payloadHash) throw err('COMMAND_MISMATCH', 409, 'Command ID was already used for a different support request');
      const request = await client.skillSupportRequest.findFirst({ where: { ownerId: actor, id: receipt.requestId } });
      if (!request) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      return supportView(request);
    };
    const prior = await replay(this.prisma);
    if (prior) return prior;
    const requesterName = await getUserDisplayName(actor).catch(() => null);
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`skill-support:${actor}`}))`;
        const current = await replay(tx as typeof this.prisma);
        if (current) return current;
        const today = new Date(); today.setUTCHours(0, 0, 0, 0);
        if (await tx.skillSupportRequestCommand.count({ where: { ownerId: actor, createdAt: { gte: today } } }) >= 100) throw err('SUPPORT_REQUEST_LIMIT', 429, 'Đã đạt giới hạn 100 yêu cầu kỹ năng trong ngày. Thử lại vào ngày mai.');
        const existing = await tx.skillSupportRequest.findFirst({ where: { ownerId: actor, normalizedLabel } });
        const request = existing ?? await tx.skillSupportRequest.create({ data: {
          ownerId: actor,
          commandId,
          payloadHash,
          label,
          normalizedLabel,
          status: 'OPEN',
          ...(source ? { source } : {}),
          ...(context ? { contextJson: json(context) } : {}),
          ...(requesterName ? { requesterName } : {}),
        } });
        await tx.skillSupportRequestCommand.create({ data: { ownerId: actor, commandId, payloadHash, requestId: request.id } });
        return supportView(request);
      });
    } catch (error) {
      if (!object(error) || error.code !== 'P2002') throw error;
      const commandWinner = await replay(this.prisma);
      if (commandWinner) return commandWinner;
      return this.prisma.$transaction(async tx => {
        const current = await replay(tx as typeof this.prisma);
        if (current) return current;
        const request = await tx.skillSupportRequest.findFirst({ where: { ownerId: actor, normalizedLabel } });
        if (!request) throw error;
        await tx.skillSupportRequestCommand.create({ data: { ownerId: actor, commandId, payloadHash, requestId: request.id } });
        return supportView(request);
      });
    }
  }

  async getSkillSupportRequests(actor: string): Promise<SkillSupportRequestView[]> {
    this.requireActor(actor);
    const rows = await this.prisma.skillSupportRequest.findMany({ where: { ownerId: actor }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 50 });
    return rows.map(supportView);
  }

  async getSkillSupportRequestByLabel(actor: string, rawLabel: unknown): Promise<SkillSupportRequestView | null> {
    this.requireActor(actor);
    const { normalizedLabel } = normalizeSkillLabel(rawLabel);
    const row = await this.prisma.skillSupportRequest.findFirst({ where: { ownerId: actor, normalizedLabel } });
    return row ? supportView(row) : null;
  }

  async listAdminSkillSupportRequests(actor: string, role: string, rawQuery: SkillSupportRequestListQuery = {}): Promise<AdminSkillSupportRequestPage> {
    this.requireAdmin(actor, role);
    const query = supportListQuery(rawQuery);
    const createdAtFilter = query.from || query.to
      ? { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lt: query.to } : {}) }
      : undefined;
    const nonStatusWhere: Prisma.SkillSupportRequestWhereInput = {
      ...(query.source ? { source: query.source } : {}),
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
      ...(query.search ? { OR: [
        { label: { contains: query.search, mode: 'insensitive' } },
        { ownerId: { contains: query.search, mode: 'insensitive' } },
        { requesterName: { contains: query.search, mode: 'insensitive' } },
        { id: query.search },
      ] } : {}),
    };
    const where: Prisma.SkillSupportRequestWhereInput = {
      ...nonStatusWhere,
      ...(query.status ? { status: query.status } : {}),
    };
    const skip = (query.page - 1) * query.pageSize;
    const [total, statusGroups] = await Promise.all([
      this.prisma.skillSupportRequest.count({ where }),
      typeof this.prisma.skillSupportRequest.groupBy === 'function'
        ? this.prisma.skillSupportRequest.groupBy({ by: ['status'], where: nonStatusWhere, _count: { _all: true } })
        : Promise.resolve([]),
    ]);
    const rows = skip >= total ? [] : await this.prisma.skillSupportRequest.findMany({
      where, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], skip, take: query.pageSize,
    });
    const missingNameIds = [...new Set(rows.filter((row: Row) => !row.requesterName).map((row: Row) => row.ownerId as string))];
    const usersById = missingNameIds.length ? await getUsersBatch(missingNameIds) : {};
    const summary: AdminSkillSupportRequestSummary = {
      total: 0, open: 0, inProgress: 0, resolved: 0, closed: 0, linked: 0, rejected: 0,
    };
    for (const group of statusGroups) {
      const count = group._count._all;
      summary.total += count;
      if (group.status === 'OPEN') summary.open += count;
      else if (group.status === 'IN_PROGRESS') summary.inProgress += count;
      else if (group.status === 'RESOLVED') { summary.resolved += count; summary.linked += count; }
      else if (group.status === 'CLOSED') { summary.closed += count; summary.rejected += count; }
    }
    return {
      entries: rows.map((row: Row) => {
        const user = usersById[row.ownerId];
        const resolvedName = row.requesterName || user?.name || user?.username || null;
        return adminSupportView(row, resolvedName);
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
      summary,
    };
  }

  async triageSkillSupportRequest(actor: string, role: string, id: string, raw: unknown): Promise<AdminSkillSupportRequestView> {
    this.requireAdmin(actor, role);
    const normalizedStatus = object(raw) ? normalizeSupportTriageStatus(raw.status) : null;
    if (!PERSONAL_UUID.test(id) || !object(raw) || !exact(raw, ['status', 'expectedUpdatedAt', 'resolvedCanonicalItemIds', 'note', 'commandId'])
      || !normalizedStatus
      || typeof raw.expectedUpdatedAt !== 'string' || !Number.isFinite(new Date(raw.expectedUpdatedAt).getTime())
      || new Date(raw.expectedUpdatedAt).toISOString() !== raw.expectedUpdatedAt
      || raw.commandId !== undefined && (typeof raw.commandId !== 'string' || !PERSONAL_UUID.test(raw.commandId))
      || raw.note !== undefined && (typeof raw.note !== 'string' || raw.note.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw.note))
      || raw.resolvedCanonicalItemIds !== undefined && (!Array.isArray(raw.resolvedCanonicalItemIds) || raw.resolvedCanonicalItemIds.length > 50
        || raw.resolvedCanonicalItemIds.some(itemId => typeof itemId !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,119}$/i.test(itemId))
        || new Set(raw.resolvedCanonicalItemIds).size !== raw.resolvedCanonicalItemIds.length)
      || normalizedStatus !== 'RESOLVED' && raw.resolvedCanonicalItemIds !== undefined) throw err('INVALID_INPUT', 400, 'The request could not be completed');

    const commandId = typeof raw.commandId === 'string' ? raw.commandId : undefined;
    const idempotencyKey = commandId ? `skill-support-triage:${actor}:${id}:${commandId}` : undefined;
    const payloadHash = commandId
      ? personalCommandHash(actor, 'SKILL_SUPPORT_TRIAGE', id, {
          status: normalizedStatus,
          expectedUpdatedAt: raw.expectedUpdatedAt,
          resolvedCanonicalItemIds: raw.resolvedCanonicalItemIds ?? null,
          note: typeof raw.note === 'string' ? raw.note.trim() : null,
        })
      : undefined;

    if (idempotencyKey && payloadHash) {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) {
        if ((priorAudit.request as Row)?.payloadHash !== payloadHash) {
          throw err('COMMAND_MISMATCH', 409, 'Command ID was already used for a different triage update');
        }
        return priorAudit.result as unknown as AdminSkillSupportRequestView;
      }
    }

    const current = await this.prisma.skillSupportRequest.findFirst({ where: { id } });
    if (!current) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    const expectedUpdatedAt = new Date(raw.expectedUpdatedAt as string);
    if (new Date(current.updatedAt).getTime() !== expectedUpdatedAt.getTime()) throw err('SUPPORT_REQUEST_CONFLICT', 409, 'Skill support request changed; refresh before saving');
    const status = normalizedStatus;
    const storedItemIds = Array.isArray(current.resolvedCanonicalItemIds)
      ? current.resolvedCanonicalItemIds.filter((itemId): itemId is string => typeof itemId === 'string') : [];
    const resolvedCanonicalItemIds = status === 'RESOLVED'
      ? (raw.resolvedCanonicalItemIds as string[] | undefined ?? storedItemIds)
      : [];
    if (status === 'RESOLVED' && resolvedCanonicalItemIds.length === 0) throw err('INVALID_INPUT', 400, 'A resolved request must link at least one public Item');
    if (resolvedCanonicalItemIds.length) {
      const catalog = await getPublicRoadmapCatalog();
      const visible = publicCanonicalItems(catalog);
      if (resolvedCanonicalItemIds.some(itemId => !visible.has(itemId))) throw err('ITEM_UNAVAILABLE', 409, 'An Item is no longer publicly available');
    }
    const resolvedRequesterName = current.requesterName ?? await getUserDisplayName(current.ownerId).catch(() => null);
    const nextUpdatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const adminNote = typeof raw.note === 'string' ? raw.note.trim() || null : undefined;
    const row = await this.prisma.$transaction(async tx => {
      if (idempotencyKey && payloadHash) {
        const existingAudit = await tx.supportActionAudit.findUnique({ where: { idempotencyKey } });
        if (existingAudit) {
          if ((existingAudit.request as Row)?.payloadHash !== payloadHash) {
            throw err('COMMAND_MISMATCH', 409, 'Command ID was already used for a different triage update');
          }
          return { view: existingAudit.result as unknown as AdminSkillSupportRequestView };
        }
      }
      const result = await tx.skillSupportRequest.updateMany({ where: { id, updatedAt: expectedUpdatedAt }, data: {
        status, resolvedCanonicalItemIds, updatedAt: nextUpdatedAt,
        ...(adminNote === undefined ? {} : { adminNote }),
      } });
      if (!result.count) throw err('SUPPORT_REQUEST_CONFLICT', 409, 'Skill support request changed; refresh before saving');
      const updated = await tx.skillSupportRequest.findFirst({ where: { id } });
      if (!updated) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      const view = adminSupportView(updated, resolvedRequesterName);
      if (idempotencyKey && payloadHash) {
        await tx.supportActionAudit.create({
          data: {
            actorId: actor,
            action: 'SKILL_SUPPORT_TRIAGE',
            resourceType: 'SkillSupportRequest',
            resourceId: id,
            reason: adminNote ?? status,
            idempotencyKey,
            request: json({ payloadHash }),
            result: json(view),
          },
        });
      }
      return { view };
    });
    return row.view;
  }

  async get(actor: string, id: string): Promise<PersonalRoadmapView> {
    this.requireActor(actor); this.requirePlanId(id);
    const snapshot = await this.readSnapshot(actor, id, true);
    return this.makeView(snapshot.plan, snapshot.stateRevision, snapshot.rows, snapshot.planCursor, snapshot.catalog);
  }

  async getProgress(actor: string, id: string): Promise<PersonalProgressView> {
    this.requireActor(actor); this.requirePlanId(id);
    const snapshot = await this.readSnapshot(actor, id);
    return this.progressView(snapshot.plan, snapshot.stateRevision, snapshot.rows, snapshot.planCursor);
  }

  async getItem(actor: string, id: string, placementId: string): Promise<PersonalRoadmapItemView> {
    this.requireActor(actor); this.requirePlanId(id);
    const plan = await this.ownedPlan(id, actor); const doc = documentOf(plan);
    const placement = doc.placements.find(item => item.id === placementId);
    if (!placement) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    if (placement.ref.kind === 'PRIVATE') {
      const privateItemId = placement.ref.privateItemId;
      const item = doc.privateItems.find(candidate => candidate.id === privateItemId);
      if (!item) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      return { kind: 'PRIVATE', ref: placement.ref, item };
    }
    const view = await getPublicRoadmapItem(placement.ref.itemId);
    if (!view) return { kind: 'UNAVAILABLE', ref: placement.ref, reason: 'MISSING' };
    return { kind: 'CANONICAL', ref: placement.ref, view };
  }

  async appendSkillWithBoundary(actor: string, recipe: Extract<OwnerRecipe, { mode: 'ADD_SKILL' }>,
    boundary: PersonalCommandBoundary<PreparedSkillAppend>): Promise<CommandAck> {
    const prepared = await this.prepareSkillAppend(actor, recipe);
    return this.saveWithBoundary(actor, recipe.planId, prepared.saveInput, {
      beforeTransaction: boundary.beforeTransaction,
      authorize: async (tx, savePrepared) => {
        await boundary.authorize(tx, prepared);
        const catalog = savePrepared.catalog;
        if (!catalog) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        const source = catalog.dataset.roadmaps.find(roadmap => roadmap.id === recipe.skillRoadmapId && roadmap.kind === 'SKILL_BASED'
          && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
        if (!source) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        const currentSkills = await prepareSkillsCreate(catalog, { commandId: recipe.commandId, skills: [
          { id: source.id, label: source.title, priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: source.id } },
        ] });
        if (currentSkills.sourceFingerprint !== prepared.skillSourceFingerprint) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');

        await tx.roadmapProgressState.upsert({ where: { userId: actor }, create: { userId: actor, revision: 0 }, update: {} });
        await tx.$queryRaw`SELECT user_id FROM roadmap_progress_states WHERE user_id = ${actor} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM personal_roadmaps WHERE id = ${recipe.planId} AND owner_id = ${actor} FOR UPDATE`;
        const [plan, progress] = await Promise.all([
          tx.personalRoadmap.findFirst({ where: { id: recipe.planId, ownerId: actor } }),
          tx.roadmapProgressState.findUnique({ where: { userId: actor } }),
        ]);
        if (!plan || plan.status !== 'ACTIVE' || plan.revision !== recipe.expectedRevision
          || plan.sourceRoadmapId !== prepared.projection.sourceRoadmapId
          || personalFingerprint(plan.document) !== prepared.sourceDocumentHash
          || personalFingerprint(plan.learningState) !== prepared.sourceLearningStateHash
          || (progress?.revision ?? 0) !== prepared.sourceProgressRevision) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      },
      afterReceipt: (tx, ack) => boundary.afterReceipt(tx, ack, prepared),
    });
  }

  async applyAgentEditWithBoundary(actor: string, prepared: PreparedAgentEdit,
    boundary: PersonalCommandBoundary<PreparedAgentEdit>): Promise<CommandAck> {
    return this.saveCommand(actor, prepared.recipe.planId, prepared.saveInput, {
      beforeTransaction: boundary.beforeTransaction,
      authorize: async (tx, savePreparation) => {
        if ('schemaVersion' in prepared.recipe && prepared.recipe.mode === 'ITEM_ADD'
          && (!savePreparation.catalog || !prepared.itemSourceFingerprint
            || itemActionSourceFingerprint(savePreparation.catalog, prepared.recipe) !== prepared.itemSourceFingerprint)) {
          throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        }
        await boundary.authorize(tx, prepared);
        await tx.roadmapProgressState.upsert({ where: { userId: actor }, create: { userId: actor, revision: 0 }, update: {} });
        await tx.$queryRaw`SELECT user_id FROM roadmap_progress_states WHERE user_id = ${actor} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM personal_roadmaps WHERE id = ${prepared.recipe.planId} AND owner_id = ${actor} FOR UPDATE`;
        const [plan, progress] = await Promise.all([
          tx.personalRoadmap.findFirst({ where: { id: prepared.recipe.planId, ownerId: actor } }),
          tx.roadmapProgressState.findUnique({ where: { userId: actor } }),
        ]);
        if (!plan || plan.status !== 'ACTIVE' || plan.revision !== prepared.recipe.expectedRevision
          || plan.sourceRoadmapId !== prepared.projection.sourceRoadmapId
          || personalFingerprint(plan.document) !== prepared.sourceDocumentHash
          || personalFingerprint(plan.learningState) !== prepared.sourceLearningStateHash
          || (progress?.revision ?? 0) !== prepared.sourceProgressRevision) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      },
      afterReceipt: (tx, ack) => boundary.afterReceipt(tx, ack, prepared),
    }, prepared.projection.learningState);
  }

  async save(actor: string, id: string, raw: unknown): Promise<PersonalRoadmapCommandAck> {
    return this.saveCommand(actor, id, raw);
  }

  async saveWithBoundary(actor: string, id: string, raw: unknown,
    boundary: PersonalCommandBoundary<PersonalRoadmapSavePreparation>): Promise<PersonalRoadmapCommandAck> {
    return this.saveCommand(actor, id, raw, boundary);
  }

  private async saveCommand(actor: string, id: string, raw: unknown,
    boundary?: PersonalCommandBoundary<PersonalRoadmapSavePreparation>, learningStateOverride?: unknown): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor); this.requirePlanId(id);
    const input = this.parseSave(raw); const title = titleValue(input.title); const document = validateDocument(input.document);
    return runPersonalCommand<PersonalSavePrepared>(this.prisma, actor, 'SAVE', id, input.commandId, input, async (tx, prepared) => {
      const current = await lockPersonalPlan(tx, actor, id); requirePersonalRevision(current.revision, input.expectedRevision);
      if (current.status !== 'ACTIVE') throw err('ARCHIVED', 409, 'The request could not be completed');
      if (normalizePersonalRoadmapTitle(current.title) !== normalizePersonalRoadmapTitle(title)) {
        await this.assertUniqueActiveTitle(tx, actor, title, id);
      }
      const previous = documentOf(current);
      const withOrigins = structuredClone(document);
      if (withOrigins.careerSource && personalFingerprint(withOrigins.careerSource) !== personalFingerprint(previous.careerSource ?? null)) {
        throw err('INVALID_INPUT', 400, 'Roadmap source metadata cannot be changed');
      }
      if (previous.careerSource) withOrigins.careerSource = previous.careerSource;
      const newIds = new Set(withOrigins.placements.filter(p => !previous.placements.some(old => old.id === p.id) && p.ref.kind === 'CANONICAL').map(p => p.id));
      const newItemIds = withOrigins.placements.filter(p => newIds.has(p.id) && p.ref.kind === 'CANONICAL').map(p => p.ref.kind === 'CANONICAL' ? p.ref.itemId : '');
      const selectionEvents: ResourceSelectionEvent[] = [];
      const candidateSelections = [...(withOrigins.resourceSelections ?? [])];
      for (const placement of withOrigins.placements) {
        if (!newIds.has(placement.id) || placement.ref.kind !== 'CANONICAL') continue;
        for (const [selectionId, archived] of prepared.selectionHistory) {
          if (archived.itemId !== placement.ref.itemId || archived.selection.placementId !== placement.id) continue;
          const existing = candidateSelections.find(selection => selection.id === selectionId);
          if (existing) {
            selectionEvents.push({ kind: 'RESTORE', selectionId });
            continue;
          }
          const sourceKey = creatorSelectorKey(archived.selection.selector);
          if (candidateSelections.some(selection => selection.placementId === placement.id && creatorSelectorKey(selection.selector) === sourceKey)) {
            selectionEvents.push({ kind: 'RESTORE', selectionId });
            continue;
          }
          candidateSelections.push(archived.selection);
          selectionEvents.push({ kind: 'RESTORE', selectionId });
        }
      }
      if (candidateSelections.length) withOrigins.resourceSelections = candidateSelections;
      if (newItemIds.length && input.expectedMapping) {
        const actualIds = new Set(newItemIds);
        if (input.expectedMapping.itemIds.some(itemId => !actualIds.has(itemId))) throw err('INVALID_INPUT', 400, 'Expected mapping must name only newly selected Items');
        if (!prepared?.catalog || current.sourceRoadmapId === null) throw err('MATCH_SOURCE_CHANGED', 409, 'The request could not be completed');
        await this.assertExpectedMapping(prepared.catalog, current.sourceRoadmapId, input.expectedMapping, 'SAVE');
      }
      for (const placement of withOrigins.placements) if (newIds.has(placement.id) && placement.origin) throw err('INVALID_REFERENCE', 400, 'The request could not be completed');
      const originRequestIds = (input.originRequests ?? []).map(request => request.placementId);
      if (new Set(originRequestIds).size !== originRequestIds.length) throw err('INVALID_INPUT', 400, 'The request could not be completed');
      const generatedOrigins = new Map<string, ReturnType<typeof personalOrigin>>();
      for (const request of input.originRequests ?? []) {
        if (!newIds.has(request.placementId)) throw err('INVALID_REFERENCE', 400, 'The request could not be completed');
        const source = prepared?.catalog?.dataset.roadmaps.find((roadmap: Row) => roadmap.id === request.roadmapId && ['PREVIEW','SUPPORTED'].includes(roadmap.status));
        if (!source) throw err('INVALID_REFERENCE', 400, 'The request could not be completed');
        const origin = personalOrigin(source, request.sourcePlacementId);
        const placement = withOrigins.placements.find(p => p.id === request.placementId)!;
        if (placement.ref.kind !== 'CANONICAL') throw err('INVALID_REFERENCE', 400, 'The request could not be completed');
        const requestedItemId = placement.ref.itemId;
        if (!source.placements.some((p: Row) => p.id === request.sourcePlacementId && p.itemId === requestedItemId)) throw err('INVALID_REFERENCE', 400, 'The request could not be completed');
        generatedOrigins.set(request.placementId, origin);
      }
      validateDocument(withOrigins);
      const visible = prepared?.visibleItems ?? null;
      const candidateWithoutNewOrigins = structuredClone(withOrigins);
      for (const placement of candidateWithoutNewOrigins.placements) if (!previous.placements.some(old => old.id === placement.id)) delete placement.origin;
      const validationPrevious = prepared.selectionHistory.size
        ? { ...previous, resourceSelections: [...(previous.resourceSelections ?? []), ...[...prepared.selectionHistory.values()].map(value => value.selection)] }
        : previous;
      const reconciled = reconcilePersonalDocument(validationPrevious, candidateWithoutNewOrigins, visible, prepared?.catalog);
      for (const [placementId, origin] of generatedOrigins) reconciled.placements.find(p => p.id === placementId)!.origin = origin;
      const replacements = input.placementReplacements ?? [];
      const learningState = stateOf(structuredClone(learningStateOverride ?? current.learningState));
      let learningStateChanged = replacements.length > 0 || learningStateOverride !== undefined
        && personalFingerprint(learningState) !== personalFingerprint(current.learningState);
      const newPlacementIds = new Set(reconciled.placements.map(p => p.id));
      const removedPlacements = previous.placements.filter(oldP => !newPlacementIds.has(oldP.id));
      const removedPlacementIds = new Set(removedPlacements.map(placement => placement.id));
      for (const selection of previous.resourceSelections ?? []) {
        if (!removedPlacementIds.has(selection.placementId)) continue;
        const placement = previous.placements.find(candidate => candidate.id === selection.placementId);
        if (placement?.ref.kind === 'CANONICAL') selectionEvents.push({ kind: 'ARCHIVE', itemId: placement.ref.itemId, selection });
      }
      for (const removed of removedPlacements) {
        const trimmedContext = (removed.context || '').trim();
        if (trimmedContext && trimmedContext !== removed.id) {
          const existingNote = learningState.notes[removed.id] || '';
          if (!existingNote.includes(trimmedContext)) {
            const combined = existingNote ? `${existingNote}\n\n[Ghi chú bối cảnh]: ${trimmedContext}` : trimmedContext;
            if (combined.length > 5000) throw err('NOTE_TOO_LONG', 409, 'Ghi chú vượt quá 5000 ký tự; hãy kiểm tra trước khi lưu');
            learningState.notes[removed.id] = combined;
            learningStateChanged = true;
          }
        }
      }
      for (const { fromPlacementId, toPlacementId } of replacements) {
        const from = previous.placements.find(placement => placement.id === fromPlacementId);
        const to = reconciled.placements.find(placement => placement.id === toPlacementId);
        if (from?.ref.kind !== 'PRIVATE' || to?.ref.kind !== 'CANONICAL'
          || !previous.privateItems.some(item => from.ref.kind === 'PRIVATE' && item.id === from.ref.privateItemId && item.purpose === 'UNSUPPORTED_SKILL')
          || reconciled.placements.some(placement => placement.id === fromPlacementId)
          || previous.placements.some(placement => placement.id === toPlacementId)) throw err('INVALID_REFERENCE', 400, 'Replacement must link an existing unsupported placement to a new canonical placement');
        if (Object.prototype.hasOwnProperty.call(learningState.notes, fromPlacementId)) {
          const sourceNote = learningState.notes[fromPlacementId];
          const retainedNote = learningState.notes[toPlacementId];
          const note = typeof retainedNote === 'string' && retainedNote && retainedNote !== sourceNote
            ? `${retainedNote}\n\nGhi chú từ mục giữ chỗ:\n${sourceNote}` : sourceNote;
          if (typeof note !== 'string' || note.length > 5000) throw err('REPLACEMENT_NOTE_CONFLICT', 409, 'Combined notes exceed 5000 characters; review the notes before linking');
          learningState.notes[toPlacementId] = note;
          delete learningState.notes[fromPlacementId];
        }
        learningState.skippedPlacementIds = learningState.skippedPlacementIds.map((placementId: string) => placementId === fromPlacementId ? toPlacementId : placementId);
        if (learningState.cursorPlacementId === fromPlacementId) learningState.cursorPlacementId = toPlacementId;
      }
      if (learningState && new TextEncoder().encode(JSON.stringify(learningState)).byteLength > 250_000) throw err('DOCUMENT_TOO_LARGE', 413, 'Personal learning context exceeds 250 KB');
      const revision = current.revision + 1;
      const claimed = await tx.personalRoadmap.updateMany({ where: { id, ownerId: actor, status: 'ACTIVE', revision: input.expectedRevision }, data: { title, document: json(reconciled), revision, ...(learningStateChanged ? { learningState: json(learningState) } : {}) } });
      if (claimed.count !== 1) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      return { planId: id, revision, commandId: input.commandId, replayed: false,
        ...(selectionEvents.length ? { privateData: { selectionEvents } } : {}) };
    }, async () => {
      const current = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor } });
      if (!current) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      const previous = documentOf(current); const oldIds = new Set(previous.placements.map(p => p.id));
      const previousSelectionIds = new Set((previous.resourceSelections ?? []).map(s => s.id));
      const hasNewSelections = (document.resourceSelections ?? []).some(s => !previousSelectionIds.has(s.id));
      const selectionCommands = await this.prisma.personalRoadmapCommand.findMany({
        where: { ownerId: actor, planId: id, operation: 'SAVE' }, orderBy: [{ createdAt: 'asc' }, { commandId: 'asc' }], select: { result: true },
      });
      const needsCatalog = document.placements.some(p => p.ref.kind === 'CANONICAL' && !oldIds.has(p.id))
        || (input.originRequests?.length ?? 0) > 0
        || hasNewSelections;
      const selectionHistory = selectionHistoryFromCommands(selectionCommands);
      if (!needsCatalog) return { visibleItems: null, catalog: null, selectionHistory };
      const catalog = await getPublicRoadmapCatalog();
      return { catalog, visibleItems: new Set(catalog.dataset.items.map(item => item.id)), selectionHistory };
    }, boundary);
  }

  async archive(actor: string, id: string, raw: unknown): Promise<PersonalRoadmapCommandAck> { return this.lifecycle(actor, id, raw, 'ARCHIVE'); }
  async archiveWithBoundary(actor: string, id: string, raw: unknown, boundary: PersonalCommandBoundary<OwnerArchivePreparation>): Promise<CommandAck> {
    return this.lifecycle(actor, id, raw, 'ARCHIVE', boundary);
  }

  async lookupPersonalReceipt(actor: string, commandId: string, payloadHash: string): Promise<CommandAck | null> {
    this.requireActor(actor);
    const receipt = await this.prisma.personalRoadmapCommand.findUnique({ where: { ownerId_commandId: { ownerId: actor, commandId } } });
    if (!receipt) return null;
    if (receipt.payloadHash !== payloadHash) throw err('COMMAND_MISMATCH', 409, 'Command payload mismatch');
    const result = receipt.result as unknown as CommandAck;
    return { planId: result.planId, revision: result.revision, commandId: result.commandId, replayed: true,
      ...(result.progressRevision === undefined ? {} : { progressRevision: result.progressRevision }) };
  }

  async readVerificationSnapshot(actor: string, id: string) {
    this.requireActor(actor); this.requirePlanId(id);
    return this.prisma.$transaction(async tx => {
      const plan = await tx.personalRoadmap.findFirst({ where: { id, ownerId: actor } });
      if (!plan) throw err('PLAN_NOT_FOUND', 404, 'My Roadmap was not found');
      const progress = await tx.roadmapProgressState.findUnique({ where: { userId: actor } });
      return { ownerId: actor, planId: id, title: plan.title, status: plan.status, planRevision: plan.revision,
        sourceRoadmapId: plan.sourceRoadmapId, document: documentOf(plan), learningState: plan.learningState,
        progressRevision: progress?.revision ?? 0 };
    }, { isolationLevel: 'RepeatableRead' });
  }
  async restore(actor: string, id: string, raw: unknown): Promise<PersonalRoadmapCommandAck> { return this.lifecycle(actor, id, raw, 'RESTORE'); }

  async updateProgress(actor: string, id: string, raw: unknown): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor); this.requirePlanId(id); const input = this.parseProgress(raw);
    return runPersonalCommand(this.prisma, actor, 'PROGRESS', id, input.commandId, input, async (tx, prepared) => {
      if (input.expectedProgressRevision >= MAX_REVISION) throw err('REVISION_LIMIT', 409, 'The request could not be completed');
      await tx.roadmapProgressState.upsert({ where: { userId: actor }, create: { userId: actor, revision: 0 }, update: {} });
      const claim = await tx.roadmapProgressState.updateMany({ where: { userId: actor, revision: input.expectedProgressRevision }, data: { revision: { increment: 1 } } });
      if (claim.count !== 1) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      const plan = await lockPersonalPlan(tx, actor, id);
      if (plan.status !== 'ACTIVE') throw err('ARCHIVED', 409, 'The request could not be completed');
      if (plan.revision !== input.expectedPlanRevision) throw err('PLAN_REVISION_CONFLICT', 409, 'The request could not be completed');
      const doc = documentOf(plan); const member = (placementId: string) => doc.placements.find(p => p.id === placementId);
      if (input.statusChange && !member(input.statusChange.placementId)) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      if (input.cursorPlacementId && !member(input.cursorPlacementId)) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      if (input.placementContext && !member(input.placementContext.placementId)) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      const current = stateOf(plan.learningState); const choices = { ...(current.selectedChoices as Record<string, string>) };
      const choiceSets = new Map(doc.choiceSets.map(c => [c.id, new Set(c.candidates.map(v => v.id))]));
      for (const [choiceId, choice] of Object.entries(input.choiceChanges ?? {})) {
        if (!choiceSets.has(choiceId) || choice !== null && !choiceSets.get(choiceId)!.has(choice)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
        if (choice === null) delete choices[choiceId]; else choices[choiceId] = choice;
      }
      if (input.statusChange) {
        const placement = member(input.statusChange.placementId)!;
        if (placement.ref.kind === 'CANONICAL') {
          const catalog = prepared;
          const canonicalItemId = placement.ref.itemId;
          if (!catalog?.dataset.items.some((item: Row) => item.id === canonicalItemId)) throw err('ITEM_UNAVAILABLE', 409, 'The request could not be completed');
          const key = { userId_itemId: { userId: actor, itemId: canonicalItemId } };
          if (input.statusChange.status === 'NOT_STARTED') await tx.roadmapItemProgress.deleteMany({ where: { userId: actor, itemId: canonicalItemId } });
          else await tx.roadmapItemProgress.upsert({ where: key, create: { userId: actor, itemId: canonicalItemId, status: input.statusChange.status }, update: { status: input.statusChange.status } });
        } else {
          const privateItemId = placement.ref.privateItemId;
          if (doc.privateItems.find(item => item.id === privateItemId)?.purpose === 'UNSUPPORTED_SKILL') throw err('UNSUPPORTED_SKILL', 400, 'Informational skills do not accept learning status');
          const privateStatuses = { ...(current.privateStatuses as Record<string, string>) };
          if (input.statusChange.status === 'NOT_STARTED') delete privateStatuses[privateItemId];
          else privateStatuses[privateItemId] = input.statusChange.status;
          current.privateStatuses = privateStatuses;
        }
      }
      const skipped = new Set(current.skippedPlacementIds as string[]); const notes = { ...(current.notes as Record<string, unknown>) };
      if (input.placementContext) {
        const { placementId, skipped: skip, note } = input.placementContext;
        if (skip === true) skipped.add(placementId); if (skip === false) skipped.delete(placementId);
        if (note === '') delete notes[placementId]; else if (note !== undefined) notes[placementId] = note;
      }
      const learningState = { cursorPlacementId: input.cursorPlacementId === undefined ? current.cursorPlacementId : input.cursorPlacementId,
        selectedChoices: choices, skippedPlacementIds: [...skipped], notes, privateStatuses: current.privateStatuses };
      if (new TextEncoder().encode(JSON.stringify(learningState)).byteLength > 250_000) throw err('DOCUMENT_TOO_LARGE', 413, 'The request could not be completed');
      await tx.personalRoadmap.update({ where: { id, ownerId: actor }, data: { learningState: json(learningState) } });
      return { planId: id, revision: plan.revision, progressRevision: input.expectedProgressRevision + 1, commandId: input.commandId, replayed: false };
    }, async () => {
      if (!input.statusChange) return undefined;
      const plan = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor } });
      if (!plan) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      const placement = documentOf(plan).placements.find(p => p.id === input.statusChange!.placementId);
      if (!placement) return undefined;
      if (placement.ref.kind === 'PRIVATE') return undefined;
      try { return await getPublicRoadmapCatalog(); } catch (error) { throw error; }
    });
  }

  private async lifecycle(actor: string, id: string, raw: unknown, op: 'ARCHIVE' | 'RESTORE', boundary?: PersonalCommandBoundary<OwnerArchivePreparation>): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor); this.requirePlanId(id);
    const allowed = op === 'RESTORE' ? ['commandId', 'expectedRevision', 'title'] : ['commandId', 'expectedRevision'];
    if (!object(raw) || !exact(raw, allowed) || !Number.isSafeInteger(raw.expectedRevision) || Number(raw.expectedRevision) < 1) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (op === 'RESTORE' && raw.title !== undefined && (typeof raw.title !== 'string' || !raw.title.trim())) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const { commandId, expectedRevision } = raw as { commandId: string; expectedRevision: number; title?: unknown };
    const nextTitle = op === 'RESTORE' && raw.title !== undefined ? titleValue(raw.title) : undefined;
    return runPersonalCommand(this.prisma, actor, op, id, commandId, raw, async (tx) => {
      const plan = await lockPersonalPlan(tx, actor, id); requirePersonalRevision(plan.revision, expectedRevision);
      const from = op === 'ARCHIVE' ? 'ACTIVE' : 'ARCHIVED'; const to = op === 'ARCHIVE' ? 'ARCHIVED' : 'ACTIVE';
      if (plan.status !== from) throw err(op === 'ARCHIVE' ? 'ALREADY_ARCHIVED' : 'ALREADY_ACTIVE', 409, 'The request could not be completed');
      if (op === 'RESTORE') {
        const targetTitle = nextTitle ?? plan.title;
        await this.assertUniqueActiveTitle(tx, actor, targetTitle, id);
      }
      const claimed = await tx.personalRoadmap.updateMany({
        where: { id, ownerId: actor, status: from, revision: expectedRevision },
        data: {
          status: to,
          revision: expectedRevision + 1,
          archivedAt: op === 'ARCHIVE' ? new Date() : null,
          ...(nextTitle ? { title: nextTitle } : {}),
        },
      });
      if (claimed.count !== 1) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      return { planId: id, revision: expectedRevision + 1, commandId, replayed: false };
    }, boundary ? async () => {
      const current = await this.readVerificationSnapshot(actor, id);
      return { planId: id, title: current.title, revision: current.planRevision, status: current.status };
    } : undefined, boundary);
  }

  async assertUniqueActiveTitle(tx: Prisma.TransactionClient, actor: string, title: string, excludePlanId?: string): Promise<void> {
    if (typeof (tx as any).$executeRaw === 'function') {
      try {
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`personal-roadmap-title:${actor}`}))`;
      } catch {
        // Fallback if db engine doesn't support pg_advisory_xact_lock
      }
    }
    const normalized = normalizePersonalRoadmapTitle(title);
    const activePlans = await tx.personalRoadmap.findMany({
      where: {
        ownerId: actor,
        status: 'ACTIVE',
        ...(excludePlanId ? { id: { not: excludePlanId } } : {}),
      },
      select: { id: true, title: true },
    });
    if (activePlans.some((p: Row) => normalizePersonalRoadmapTitle(p.title) === normalized)) {
      const suggestedTitle = suggestPersonalRoadmapTitle(title, activePlans.map((plan: Row) => plan.title));
      throw err('TITLE_CONFLICT', 409, DEFAULT_MESSAGES.TITLE_CONFLICT, { suggestedTitle });
    }
  }

  private async readSnapshot(actor: string, id: string, includeCatalog = false): Promise<{ plan: Row; stateRevision: number; rows: Row[]; planCursor: Row; catalog: Row | null }> {
    // One statement keeps the owner plan and progress on the same database snapshot.
    const [row] = await this.prisma.$queryRaw<Array<PersonalRoadmap & {
      stateRevision: number; rows: Array<{ itemId: string; status: string }>;
    }>>`
      SELECT plan.id, plan.owner_id AS "ownerId", plan.title, plan.status, plan.revision,
        plan.source_roadmap_id AS "sourceRoadmapId", plan.document, plan.learning_state AS "learningState",
        plan.created_at AS "createdAt", plan.updated_at AS "updatedAt", plan.archived_at AS "archivedAt",
        COALESCE(state.revision, 0) AS "stateRevision",
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object('itemId', progress.item_id, 'status', progress.status))
          FROM roadmap_item_progress progress
          WHERE progress.user_id = plan.owner_id AND progress.item_id IN (
            SELECT placement->'ref'->>'itemId'
            FROM jsonb_array_elements(plan.document->'placements') AS placement
            WHERE placement->'ref'->>'kind' = 'CANONICAL'
          )
        ), '[]'::jsonb) AS rows
      FROM personal_roadmaps plan
      LEFT JOIN roadmap_progress_states state ON state.user_id = plan.owner_id
      WHERE plan.id = ${id} AND plan.owner_id = ${actor}
    `;
    if (!row) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    const { stateRevision, rows, ...plan } = row;
    let catalog: Row | null = null;
    const hasCanonical = documentOf(plan).placements.some(placement => placement.ref.kind === 'CANONICAL');
    if (includeCatalog && hasCanonical) {
      try { catalog = await getPublicRoadmapCatalog(); } catch { catalog = null; }
    }
    const state = stateOf(plan.learningState);
    const planCursor = { cursorPlacementId: state.cursorPlacementId, choices: state.selectedChoices, context: { skippedPlacementIds: state.skippedPlacementIds, notes: state.notes }, revision: stateRevision };
    return { plan, stateRevision, rows, planCursor, catalog };
  }

  private makeView(plan: Row, stateRevision: number, rows: Row[], cursor: Row, catalog: Row | null): PersonalRoadmapView {
    const document = documentOf(plan); const progress = this.progressView(plan, stateRevision, rows, cursor);
    const currentPrerequisites = currentPersonalPrerequisites(document, catalog);
    const visible = new Set<string>(catalog?.dataset.items.map((item: Row) => item.id) ?? []);
    const resolutions = [...new Set(document.placements.flatMap(p => p.ref.kind === 'CANONICAL' ? [p.ref.itemId] : []))].map(itemId => {
      const item = catalog?.dataset.items.find((candidate: Row) => candidate.id === itemId);
      const title = item?.title;
      return { itemId, state: catalog ? item ? 'AVAILABLE' as const : 'UNAVAILABLE' as const : 'UNVERIFIED' as const, ...(title ? { title } : {}) };
    });
    const state = { selectedChoices: progress.selectedChoices, skippedPlacementIds: progress.skippedPlacementIds, cursorPlacementId: progress.cursorPlacementId };
    return { id: plan.id, title: plan.title, status: plan.status, revision: plan.revision, sourceRoadmapId: plan.sourceRoadmapId,
      document, createdAt: plan.createdAt.toISOString(), updatedAt: plan.updatedAt.toISOString(), archivedAt: plan.archivedAt?.toISOString() ?? null,
      progress, summary: personalRoadmapProgressSummary(document, progress, resolutions),
      warnings: [...personalRoadmapWarnings(document, state, resolutions, currentPrerequisites), ...validatePersonalRoadmapDocument(document).warnings], resolutions,
      ...(currentPrerequisites ? { currentPrerequisites } : {}) };
  }

  private progressView(plan: Row, stateRevision: number, rows: Row[], cursor: Row): PersonalProgressView {
    const document = documentOf(plan); const state = stateOf(plan.learningState);
    const byItem = new Map(rows.map(row => [row.itemId, row])); const statuses: Record<string, RoadmapProgressStatus> = {};
    const privateItems = new Map(document.privateItems.map(item => [item.id, item]));
    for (const placement of document.placements) {
      if (placement.ref.kind === 'CANONICAL') statuses[placement.id] = safeStatus(byItem.get(placement.ref.itemId));
      else if (privateItems.get(placement.ref.privateItemId)?.purpose !== 'UNSUPPORTED_SKILL') statuses[placement.id] = safeStatus({ status: state.privateStatuses[placement.ref.privateItemId] });
    }
    const membership = new Set(document.placements.map(p => p.id)); const selectedChoices = selected(document, state);
    const skippedPlacementIds = [...new Set((state.skippedPlacementIds as unknown[]).filter((id): id is string => typeof id === 'string' && membership.has(id)))];
    const notes = Object.fromEntries(Object.entries(state.notes).filter(([id, note]) => membership.has(id) && typeof note === 'string' && note.length <= 5000)) as Record<string, string>;
    const cursorPlacementId = state.cursorPlacementId && membership.has(state.cursorPlacementId) ? state.cursorPlacementId : null;
    return { planId: plan.id, planRevision: plan.revision, progressRevision: stateRevision, statuses, cursorPlacementId, selectedChoices,
      skippedPlacementIds, notes, evidenceType: 'SELF_REPORTED', affectsMastery: false };
  }

  private async findOriginPlanIds(actor: string, planIds: string[]): Promise<{ aiPlanIds: Set<string>; cvJdPlanIds: Set<string> }> {
    const aiPlanIds = new Set<string>();
    const cvJdPlanIds = new Set<string>();
    if (!planIds.length) return { aiPlanIds, cvJdPlanIds };
    const [proposals, ownerCommands, cvJdRows] = await Promise.all([
      typeof this.prisma.personalRoadmapProposal?.findMany === 'function'
        ? this.prisma.personalRoadmapProposal.findMany({
            where: { ownerId: actor, planId: { in: planIds }, originatingTurnId: { not: null } },
            select: { planId: true },
          })
        : Promise.resolve([]),
      typeof this.prisma.agentOwnerCommand?.findMany === 'function'
        ? this.prisma.agentOwnerCommand.findMany({
            where: {
              ownerId: actor,
              kind: { in: ['SKILLS', 'COMPOSED_ROADMAP'] },
              state: 'COMMITTED',
              OR: planIds.map((planId) => ({ commitProof: { path: ['planId'], equals: planId } })),
            },
            select: { state: true, kind: true, commitProof: true, readback: true },
          })
        : Promise.resolve([]),
      typeof this.prisma.$queryRaw === 'function'
        ? this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
            SELECT id::text AS id FROM personal_roadmaps
            WHERE owner_id = ${actor}
              AND id::text = ANY(${planIds}::text[])
              AND (
                (document ? 'skillSources' AND jsonb_array_length(document->'skillSources') > 0)
                OR EXISTS (
                  SELECT 1 FROM jsonb_array_elements(COALESCE(document->'privateItems', '[]'::jsonb)) AS item
                  WHERE item->>'purpose' = 'UNSUPPORTED_SKILL'
                )
                OR EXISTS (
                  SELECT 1 FROM jsonb_array_elements(COALESCE(document->'groups', '[]'::jsonb)) AS grp
                  WHERE grp->>'title' = 'Mục tiêu bổ sung'
                )
              )
          `)
        : Promise.resolve([]),
    ]);
    for (const p of proposals) if (typeof p.planId === 'string') aiPlanIds.add(p.planId);
    for (const planId of verifiedAgentCreatedPlanIds(actor, planIds, ownerCommands)) aiPlanIds.add(planId);
    for (const row of cvJdRows) if (typeof row.id === 'string') cvJdPlanIds.add(row.id);
    return { aiPlanIds, cvJdPlanIds };
  }

  private deriveOrigin(row: Row, aiPlanIds: Set<string>, cvJdPlanIds: Set<string>): PersonalRoadmapOrigin {
    if (aiPlanIds.has(row.id)) return 'AI_ASSISTANT';
    if (cvJdPlanIds.has(row.id)) return 'CV_JD';
    if (typeof row.sourceRoadmapId === 'string' && row.sourceRoadmapId.length > 0) return 'LIBRARY';
    return 'MANUAL';
  }

  private listEntry(row: Row, origin?: PersonalRoadmapOrigin) { return { id: row.id, title: row.title, status: row.status, sourceRoadmapId: row.sourceRoadmapId, ...(origin ? { origin } : {}), revision: row.revision,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), archivedAt: row.archivedAt?.toISOString() ?? null }; }
  private async ownedPlan(id: string, actor: string): Promise<Row> { const row = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor } }); if (!row) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed'); return row; }
  private composeCareerCreate(base: PersonalRoadmapDocument, catalog: RoadmapCatalogSnapshot, composition: PersonalRoadmapCreateComposition): PersonalRoadmapDocument {
    const document = structuredClone(base);
    const baseItemIds = new Set(document.placements.flatMap(placement => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []));
    if (composition.canonicalItems.some(item => baseItemIds.has(item.itemId))) throw err('INVALID_INPUT', 400, 'A selected Item is already part of the template');
    const selectedItemIds = new Set(composition.canonicalItems.map(item => item.itemId));
    const items = catalog.dataset.roadmaps
      .filter(roadmap => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))
      .flatMap(roadmap => roadmap.placements.filter(placement => selectedItemIds.has(placement.itemId))
        .map(placement => ({ roadmap, placement })))
      .sort((a, b) =>
        (a.roadmap.status === 'SUPPORTED' ? 0 : 1) - (b.roadmap.status === 'SUPPORTED' ? 0 : 1)
        || a.roadmap.id.localeCompare(b.roadmap.id)
        || a.placement.order - b.placement.order
        || a.placement.id.localeCompare(b.placement.id));
    const originByItem = new Map<string, { roadmap: Roadmap; placement: Roadmap['placements'][number] }>();
    for (const candidate of items) if (!originByItem.has(candidate.placement.itemId)) originByItem.set(candidate.placement.itemId, candidate);
    let groupId = document.groups[0]?.id;
    if (!groupId && (composition.canonicalItems.length || composition.unsupportedSkills.length)) {
      groupId = randomUUID();
      document.groups.push({ id: groupId, title: 'Mục tiêu bổ sung', order: document.groups.length });
    }
    let order = document.placements.length;
    for (const item of composition.canonicalItems) {
      const candidate = originByItem.get(item.itemId);
      if (!candidate) throw err('MATCH_SOURCE_CHANGED', 409, 'The mapped catalog content changed; rerun matching before applying suggestions');
      const ref = { kind: 'CANONICAL' as const, itemId: item.itemId };
      document.placements.push({ id: personalPlacementId(ref), ref, groupId: groupId!, order: order++, importance: item.importance,
        context: item.intent === 'REVIEW' ? 'Mục tiêu cá nhân: Ôn tập.' : '', origin: personalOrigin(candidate.roadmap, candidate.placement.id) });
    }
    for (const skill of composition.unsupportedSkills) {
      const id = skill.id.toLowerCase();
      document.privateItems.push({ id, title: skill.label, description: '', purpose: 'UNSUPPORTED_SKILL' });
      const ref = { kind: 'PRIVATE' as const, privateItemId: id };
      document.placements.push({ id: personalPlacementId(ref), ref, groupId: groupId!, order: order++, importance: skill.importance,
        context: skill.intent === 'REVIEW' ? 'Mục tiêu cá nhân: Ôn tập.' : '' });
    }
    return document;
  }
  private requireActor(actor: string) { if (!actor || actor.length > 200) throw err('UNAUTHENTICATED', 401, 'The request could not be completed'); }
  private requireAdmin(actor: string, role: string) { this.requireActor(actor); if (role.trim().toUpperCase() !== 'ADMIN') throw err('FORBIDDEN', 403, 'Admin role is required'); }
  private requirePlanId(id: string) { if (!PERSONAL_UUID.test(id)) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed'); }
  private validatePreviewInput(value: unknown): asserts value is PersonalRoadmapPreviewInput {
    if (!object(value) || typeof value.mode !== 'string') throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.mode === 'BLANK' && exact(value, ['mode'])) return;
    if (value.mode === 'SKILLS' && isCareerSkillSelections(value.skills)) {
      if (exact(value, ['mode', 'skills'])) return;
      if (exact(value, ['mode', 'skills', 'title', 'careerDraft']) && typeof value.title === 'string' && careerNativeDraftSchema.safeParse(value.careerDraft).success) return;
    }
    if (value.mode === 'CLONE' && exact(value, ['mode', 'sourceRoadmapId', 'selectedChoices', 'originatingTurnId']) && typeof value.sourceRoadmapId === 'string' &&
      (value.originatingTurnId === undefined || typeof value.originatingTurnId === 'string' && PERSONAL_UUID.test(value.originatingTurnId)) &&
      (value.selectedChoices === undefined || object(value.selectedChoices) && Object.entries(value.selectedChoices).every(([key, val]) => !!key && typeof val === 'string'))) return;
    throw err('INVALID_INPUT', 400, 'The request could not be completed');
  }
  private parseCreate(value: unknown): PersonalRoadmapCreateInput {
    if (object(value) && value.mode === 'SKILLS') {
      if (!exact(value, ['commandId', 'title', 'mode', 'skills', 'sourceFingerprint', 'careerDraft', 'draftFingerprint'])
        || typeof value.commandId !== 'string' || typeof value.title !== 'string' || !isCareerSkillSelections(value.skills)
        || typeof value.sourceFingerprint !== 'string' || !/^[a-f0-9]{64}$/u.test(value.sourceFingerprint)
        || (value.careerDraft === undefined ? value.draftFingerprint !== undefined : !careerNativeDraftSchema.safeParse(value.careerDraft).success
          || typeof value.draftFingerprint !== 'string' || !/^[a-f0-9]{64}$/u.test(value.draftFingerprint))) throw err('INVALID_INPUT', 400, 'Invalid skill composition');
      return value as unknown as PersonalRoadmapCreateInput;
    }
    if (!object(value) || !exact(value, ['commandId', 'title', 'mode', 'sourceRoadmapId', 'selectedChoices', 'sourceFingerprint', 'expectedMapping', 'composition', 'proposalId']) || typeof value.commandId !== 'string' || typeof value.title !== 'string' || !['BLANK','CLONE'].includes(String(value.mode))) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const mapping = parseExpectedMapping(value.expectedMapping);
    if (mapping && value.mode !== 'CLONE') throw err('INVALID_INPUT', 400, 'Expected mapping requires a clone source');
    const composition = value.composition === undefined ? undefined : parseCreateComposition(value.composition);
    if (composition && (value.mode !== 'CLONE' || !mapping || mapping.itemIds.length !== composition.canonicalItems.length
      || mapping.itemIds.some(itemId => !composition.canonicalItems.some(item => item.itemId === itemId)))) throw err('INVALID_INPUT', 400, 'Career composition must match its expected mapping');
    if (value.mode === 'CLONE' && (typeof value.sourceRoadmapId !== 'string' || typeof value.sourceFingerprint !== 'string' || typeof value.proposalId !== 'string' || !PERSONAL_UUID.test(value.proposalId)
      || value.selectedChoices !== undefined && (!object(value.selectedChoices) || Object.entries(value.selectedChoices).some(([key, choice]) => !key || typeof choice !== 'string')))) throw err('INVALID_INPUT', 400, 'Invalid clone choices or source fingerprint');
    if (value.mode === 'BLANK' && ['sourceRoadmapId','sourceFingerprint','selectedChoices'].some(k => value[k] !== undefined)) throw err('INVALID_INPUT', 400, 'Blank plans cannot include source data');
    if (value.mode !== 'CLONE' && value.proposalId !== undefined) throw err('INVALID_INPUT', 400, 'Proposal requires a clone source');
    return { ...value, ...(composition ? { composition } : {}) } as unknown as PersonalRoadmapCreateInput;
  }
  private parseSave(value: unknown): PersonalRoadmapSaveInput {
    if (!object(value) || !exact(value, ['commandId', 'expectedRevision', 'title', 'document', 'originRequests', 'placementReplacements', 'expectedMapping']) || typeof value.commandId !== 'string' || !Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 1 || typeof value.title !== 'string' || value.originRequests !== undefined && (!Array.isArray(value.originRequests) || value.originRequests.some(r => !object(r) || !exact(r, ['placementId', 'roadmapId', 'sourcePlacementId']) || Object.values(r).some(v => typeof v !== 'string')))) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.placementReplacements !== undefined && (!Array.isArray(value.placementReplacements) || value.placementReplacements.length > 100
      || value.placementReplacements.some(replacement => !object(replacement) || !exact(replacement, ['fromPlacementId', 'toPlacementId'])
        || ['fromPlacementId', 'toPlacementId'].some(key => typeof replacement[key] !== 'string' || !replacement[key] || replacement[key].length > 160))
      || new Set(value.placementReplacements.map(replacement => replacement.fromPlacementId)).size !== value.placementReplacements.length
      || new Set(value.placementReplacements.map(replacement => replacement.toPlacementId)).size !== value.placementReplacements.length)) throw err('INVALID_INPUT', 400, 'Invalid replacement mapping');
    parseExpectedMapping(value.expectedMapping);
    return value as unknown as PersonalRoadmapSaveInput;
  }

  private async assertExpectedMapping(catalog: Row, baseRoadmapId: string, expected?: PersonalRoadmapExpectedMapping, scope: 'CREATE' | 'SAVE' = 'CREATE'): Promise<void> {
    if (!expected) return;
    try {
      if (await careerCatalogFingerprint(catalog.dataset, baseRoadmapId, expected.itemIds, scope) === expected.fingerprint) return;
    } catch {}
    throw err('MATCH_SOURCE_CHANGED', 409, 'The request could not be completed');
  }
  private parseProgress(value: unknown): PersonalRoadmapProgressInput {
    if (!object(value) || !exact(value, ['commandId', 'expectedPlanRevision', 'expectedProgressRevision', 'statusChange', 'cursorPlacementId', 'choiceChanges', 'placementContext']) || typeof value.commandId !== 'string' || !Number.isSafeInteger(value.expectedPlanRevision) || Number(value.expectedPlanRevision) < 1 || !Number.isSafeInteger(value.expectedProgressRevision) || Number(value.expectedProgressRevision) < 0) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const hasIntent = value.statusChange !== undefined || value.cursorPlacementId !== undefined || value.choiceChanges !== undefined || value.placementContext !== undefined;
    if (!hasIntent) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.statusChange !== undefined && (!object(value.statusChange) || !exact(value.statusChange, ['placementId','status']) || typeof value.statusChange.placementId !== 'string' || !statuses.has(value.statusChange.status as RoadmapProgressStatus))) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.cursorPlacementId !== undefined && value.cursorPlacementId !== null && typeof value.cursorPlacementId !== 'string') throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.choiceChanges !== undefined && (!object(value.choiceChanges) || Object.keys(value.choiceChanges).length === 0 || Object.values(value.choiceChanges).some(v => v !== null && typeof v !== 'string'))) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.placementContext !== undefined && (!object(value.placementContext) || !exact(value.placementContext, ['placementId','skipped','note']) || typeof value.placementContext.placementId !== 'string' || value.placementContext.skipped !== undefined && typeof value.placementContext.skipped !== 'boolean' || value.placementContext.note !== undefined && (typeof value.placementContext.note !== 'string' || value.placementContext.note.length > 5000) || value.placementContext.skipped === undefined && value.placementContext.note === undefined)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    return value as unknown as PersonalRoadmapProgressInput;
  }
}
function exact(value: Record<string, unknown>, allowed: string[]): boolean { return Object.keys(value).every(key => allowed.includes(key)); }
