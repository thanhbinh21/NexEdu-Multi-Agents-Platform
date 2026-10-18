import { Injectable } from '@nestjs/common';
import { careerCatalogFingerprint, personalRoadmapProgressSummary, personalRoadmapWarnings, validatePersonalRoadmapDocument } from '@lms/types';
import type { AdminSkillSupportRequestView, PersonalItemRef, PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapCreateInput, PersonalRoadmapDocument, PersonalRoadmapExpectedMapping, PersonalRoadmapItemView, PersonalRoadmapLegacyPreview, PersonalRoadmapLegacySource, PersonalRoadmapListQuery, PersonalRoadmapListResult, PersonalRoadmapPreview, PersonalRoadmapPreviewInput, PersonalRoadmapProgressInput, PersonalRoadmapSaveInput, PersonalRoadmapView, RoadmapProgressStatus, SkillSupportRequestInput, SkillSupportRequestStatus, SkillSupportRequestTriageInput, SkillSupportRequestView } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from './course-roadmap-client.js';
import { MAX_REVISION, PERSONAL_UUID, PersonalRoadmapError, lockPersonalPlan, personalCommandHash, personalFingerprint, personalRecord, requirePersonalRevision, runPersonalCommand } from './personal-roadmap-command.js';
import { composePersonalLegacy, personalLegacyPreview, readPersonalLegacy, type PersonalLegacyKind } from './personal-roadmap-legacy.js';
import { blankPersonalDocument, clonePersonalTemplate, personalOrigin, reconcilePersonalDocument } from './personal-roadmap-structure.js';

type Row = Record<string, any>;
const statuses = new Set<RoadmapProgressStatus>(['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED']);
const json = (value: unknown) => value as Prisma.InputJsonValue;
const object = (value: unknown): value is Record<string, unknown> => personalRecord(value);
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
};
const err = (code: string, status: number, message: string) => new PersonalRoadmapError(code, status, message === 'The request could not be completed' ? DEFAULT_MESSAGES[code] ?? message : message);
function documentOf(row: Row): PersonalRoadmapDocument { return row.document as unknown as PersonalRoadmapDocument; }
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
const supportStatuses = new Set<SkillSupportRequestStatus>(['OPEN', 'RESOLVED', 'CLOSED']);
function parseExpectedMapping(value: unknown): PersonalRoadmapExpectedMapping | undefined {
  if (value === undefined) return undefined;
  if (!object(value) || !exact(value, ['itemIds', 'fingerprint']) || !Array.isArray(value.itemIds) || value.itemIds.length > 100
    || value.itemIds.some(itemId => typeof itemId !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(itemId))
    || new Set(value.itemIds).size !== value.itemIds.length || typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.fingerprint)) {
    throw err('INVALID_INPUT', 400, 'Expected mapping does not match the request contract');
  }
  return value as unknown as PersonalRoadmapExpectedMapping;
}
function normalizeSkillLabel(value: unknown): { label: string; normalizedLabel: string } {
  if (typeof value !== 'string') throw err('INVALID_INPUT', 400, 'A skill label is required');
  const label = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!label || label.length > 200 || /[\u0000-\u001f\u007f]/.test(label)) throw err('INVALID_INPUT', 400, 'A skill label must contain 1 to 200 characters');
  return { label, normalizedLabel: label.toLowerCase() };
}
function supportView(row: Row): SkillSupportRequestView {
  const resolved = Array.isArray(row.resolvedCanonicalItemIds) ? row.resolvedCanonicalItemIds.filter((id: unknown): id is string => typeof id === 'string') : [];
  return { id: row.id, label: row.label, status: row.status, createdAt: new Date(row.createdAt).toISOString(), updatedAt: new Date(row.updatedAt).toISOString(),
    ...(resolved.length ? { resolvedCanonicalItemIds: resolved } : {}) };
}
function adminSupportView(row: Row): AdminSkillSupportRequestView {
  return { ...supportView(row), ownerId: row.ownerId, ...(row.adminNote ? { adminNote: row.adminNote } : {}) };
}

@Injectable()
export class PersonalRoadmapService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(actor: string, input: PersonalRoadmapPreviewInput): Promise<PersonalRoadmapPreview> {
    this.requireActor(actor); this.validatePreviewInput(input);
    if (input.mode === 'BLANK') return { mode: 'BLANK', title: 'My Roadmap', document: blankPersonalDocument(), initialSelectedChoices: {}, warnings: [] };
    if (input.mode === 'CLONE') {
      const catalog = await getPublicRoadmapCatalog(); const source = roadmapById(catalog, input.sourceRoadmapId);
      const choices = input.selectedChoices ?? {}; const clone = clonePersonalTemplate(source, choices);
      return { mode: 'CLONE', title: source.title, document: clone.document, initialSelectedChoices: clone.initialSelectedChoices,
        sourceRoadmapId: source.id, sourceFingerprint: roadmapSourceFingerprint(source, choices), warnings: [] };
    }
    const source = await this.readLegacy(actor, input.source);
    return { mode: 'LEGACY', title: source.source.title, document: blankPersonalDocument(), initialSelectedChoices: {},
      sourceFingerprint: source.sourceFingerprint, warnings: [], unmapped: source.rows };
  }

  async create(actor: string, raw: unknown): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor);
    const input = this.parseCreate(raw); const title = titleValue(input.title);
    const commandId = input.commandId;
    return runPersonalCommand(this.prisma, actor, 'CREATE', null, commandId, input, async (tx, prepared) => {
      let document: PersonalRoadmapDocument; let sourceRoadmapId: string | null = null; let initialChoices: Record<string, string> = {};
      if (input.mode === 'BLANK') document = blankPersonalDocument();
      else if (input.mode === 'CLONE') {
        if (!prepared?.catalog || !input.sourceRoadmapId) throw err('INVALID_INPUT', 400, 'The request could not be completed');
        const source = roadmapById(prepared.catalog, input.sourceRoadmapId);
        const fingerprint = roadmapSourceFingerprint(source, input.selectedChoices ?? {});
        if (fingerprint !== input.sourceFingerprint) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        await this.assertExpectedMapping(prepared.catalog, source.id, input.expectedMapping);
        const clone = clonePersonalTemplate(source, input.selectedChoices ?? {});
        document = clone.document; initialChoices = clone.initialSelectedChoices; sourceRoadmapId = source.id;
      } else {
        const legacy = input.legacy!; const current = await readPersonalLegacy(tx, actor, legacy.source);
        if (current.sourceFingerprint !== input.sourceFingerprint) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        document = composePersonalLegacy(current, legacy.mappings, legacy.includeHistoricalLinks, prepared!.visibleItems);
      }
      validateDocument(document);
      const row = await tx.personalRoadmap.create({ data: { ownerId: actor, title, sourceRoadmapId, status: 'ACTIVE', revision: 1,
        document: json(document), learningState: json({ cursorPlacementId: null, selectedChoices: initialChoices, skippedPlacementIds: [], notes: {}, privateStatuses: {} }) } });
      return { planId: row.id, revision: 1, commandId, replayed: false };
    }, async () => {
      if (input.mode === 'CLONE') return { catalog: await getPublicRoadmapCatalog(), visibleItems: new Set<string>() };
      if (input.mode === 'LEGACY') {
        const [catalog, legacy] = await Promise.all([getPublicRoadmapCatalog(), this.readLegacy(actor, input.legacy!.source)]);
        if (legacy.sourceFingerprint !== input.sourceFingerprint) throw err('SOURCE_CHANGED', 409, 'The request could not be completed');
        return { catalog, visibleItems: new Set(catalog.dataset.items.map(item => item.id)) };
      }
      return undefined;
    });
  }

  async list(actor: string, query: PersonalRoadmapListQuery = {}): Promise<PersonalRoadmapListResult> {
    this.requireActor(actor);
    const status = query.status ?? 'ACTIVE'; const page = query.page ?? 1; const pageSize = query.pageSize ?? 20;
    if (!['ACTIVE', 'ARCHIVED'].includes(status) || !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const where = { ownerId: actor, status };
    const [rows, total] = await Promise.all([this.prisma.personalRoadmap.findMany({ where, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { id: true, title: true, status: true, sourceRoadmapId: true, revision: true, createdAt: true, updatedAt: true, archivedAt: true } }), this.prisma.personalRoadmap.count({ where })]);
    return { entries: rows.map(row => this.listEntry(row)), total, page, pageSize };
  }

  async listLegacySources(actor: string): Promise<PersonalRoadmapLegacySource[]> {
    this.requireActor(actor);
    const [goals, knowledge] = await Promise.all([
      this.prisma.goalPlan.findMany({ where: { userId: actor }, orderBy: { updatedAt: 'desc' }, take: 25,
        select: { id: true, userId: true, personalPath: true, personalPathRevision: true } }),
      this.prisma.knowledgeLearningPath.findMany({ where: { ownerId: actor }, orderBy: { updatedAt: 'desc' }, take: 25,
        select: { id: true, ownerId: true, title: true, revision: true, unitRefs: true } }),
    ]);
    return [...goals.flatMap(row => row.personalPath ? [personalLegacyPreview(actor, 'GOAL_PERSONAL_PATH', row).source] : []),
      ...knowledge.map(row => personalLegacyPreview(actor, 'KNOWLEDGE_PATH', row).source)];
  }

  async requestSkillSupport(actor: string, raw: unknown): Promise<SkillSupportRequestView> {
    this.requireActor(actor);
    if (!object(raw) || !exact(raw, ['commandId', 'skillLabel']) || typeof raw.commandId !== 'string' || !PERSONAL_UUID.test(raw.commandId)) {
      throw err('INVALID_INPUT', 400, 'The request could not be completed');
    }
    const commandId = raw.commandId;
    const { label, normalizedLabel } = normalizeSkillLabel(raw.skillLabel);
    const payloadHash = personalCommandHash(actor, 'SKILL_SUPPORT_REQUEST', null, { normalizedLabel });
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
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`skill-support:${actor}`}))`;
        const current = await replay(tx as typeof this.prisma);
        if (current) return current;
        const today = new Date(); today.setUTCHours(0, 0, 0, 0);
        if (await tx.skillSupportRequestCommand.count({ where: { ownerId: actor, createdAt: { gte: today } } }) >= 100) throw err('SUPPORT_REQUEST_LIMIT', 429, 'Đã đạt giới hạn 100 yêu cầu kỹ năng trong ngày. Thử lại vào ngày mai.');
        const existing = await tx.skillSupportRequest.findFirst({ where: { ownerId: actor, normalizedLabel } });
        const request = existing ?? await tx.skillSupportRequest.create({ data: {
          ownerId: actor, commandId, payloadHash, label, normalizedLabel, status: 'OPEN',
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

  async listAdminSkillSupportRequests(actor: string, role: string, status?: string): Promise<AdminSkillSupportRequestView[]> {
    this.requireAdmin(actor, role);
    if (status !== undefined && !supportStatuses.has(status as SkillSupportRequestStatus)) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const rows = await this.prisma.skillSupportRequest.findMany({
      ...(status ? { where: { status } } : {}), orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }], take: 100,
    });
    return rows.map(adminSupportView);
  }

  async triageSkillSupportRequest(actor: string, role: string, id: string, raw: unknown): Promise<AdminSkillSupportRequestView> {
    this.requireAdmin(actor, role);
    if (!PERSONAL_UUID.test(id) || !object(raw) || !exact(raw, ['status', 'resolvedCanonicalItemIds', 'note'])
      || !supportStatuses.has(raw.status as SkillSupportRequestStatus)
      || raw.note !== undefined && (typeof raw.note !== 'string' || raw.note.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw.note))
      || raw.resolvedCanonicalItemIds !== undefined && (!Array.isArray(raw.resolvedCanonicalItemIds) || raw.resolvedCanonicalItemIds.length > 50
        || raw.resolvedCanonicalItemIds.some(itemId => typeof itemId !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,119}$/i.test(itemId))
        || new Set(raw.resolvedCanonicalItemIds).size !== raw.resolvedCanonicalItemIds.length)
      || raw.status !== 'RESOLVED' && raw.resolvedCanonicalItemIds !== undefined) throw err('INVALID_INPUT', 400, 'The request could not be completed');

    const current = await this.prisma.skillSupportRequest.findFirst({ where: { id } });
    if (!current) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
    const status = raw.status as SkillSupportRequestStatus;
    const storedItemIds = Array.isArray(current.resolvedCanonicalItemIds)
      ? current.resolvedCanonicalItemIds.filter((itemId): itemId is string => typeof itemId === 'string') : [];
    const resolvedCanonicalItemIds = status === 'RESOLVED'
      ? (raw.resolvedCanonicalItemIds as string[] | undefined ?? storedItemIds)
      : [];
    if (resolvedCanonicalItemIds.length) {
      const catalog = await getPublicRoadmapCatalog();
      const visible = new Set(catalog.dataset.items.map(item => item.id));
      if (resolvedCanonicalItemIds.some(itemId => !visible.has(itemId))) throw err('ITEM_UNAVAILABLE', 409, 'An Item is no longer publicly available');
    }
    const row = await this.prisma.skillSupportRequest.update({ where: { id }, data: {
      status, resolvedCanonicalItemIds,
      ...(raw.note === undefined ? {} : { adminNote: raw.note.trim() || null }),
    } });
    return adminSupportView(row);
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

  async save(actor: string, id: string, raw: unknown): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor); this.requirePlanId(id);
    const input = this.parseSave(raw); const title = titleValue(input.title); const document = validateDocument(input.document);
    return runPersonalCommand(this.prisma, actor, 'SAVE', id, input.commandId, input, async (tx, prepared) => {
      const current = await lockPersonalPlan(tx, actor, id); requirePersonalRevision(current.revision, input.expectedRevision);
      if (current.status !== 'ACTIVE') throw err('ARCHIVED', 409, 'The request could not be completed');
      const previous = documentOf(current);
      const withOrigins = structuredClone(document);
      const newIds = new Set(withOrigins.placements.filter(p => !previous.placements.some(old => old.id === p.id) && p.ref.kind === 'CANONICAL').map(p => p.id));
      const newItemIds = withOrigins.placements.filter(p => newIds.has(p.id) && p.ref.kind === 'CANONICAL').map(p => p.ref.kind === 'CANONICAL' ? p.ref.itemId : '');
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
      const reconciled = reconcilePersonalDocument(previous, candidateWithoutNewOrigins, visible, prepared?.catalog);
      for (const [placementId, origin] of generatedOrigins) reconciled.placements.find(p => p.id === placementId)!.origin = origin;
      const revision = current.revision + 1;
      const claimed = await tx.personalRoadmap.updateMany({ where: { id, ownerId: actor, status: 'ACTIVE', revision: input.expectedRevision }, data: { title, document: json(reconciled), revision } });
      if (claimed.count !== 1) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      return { planId: id, revision, commandId: input.commandId, replayed: false };
    }, async () => {
      const current = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor } });
      if (!current) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      const previous = documentOf(current); const oldIds = new Set(previous.placements.map(p => p.id));
      const previousSelectionIds = new Set((previous.resourceSelections ?? []).map(s => s.id));
      const hasNewSelections = (document.resourceSelections ?? []).some(s => !previousSelectionIds.has(s.id));
      const needsCatalog = document.placements.some(p => p.ref.kind === 'CANONICAL' && !oldIds.has(p.id))
        || (input.originRequests?.length ?? 0) > 0
        || hasNewSelections;
      if (!needsCatalog) return { visibleItems: null, catalog: null };
      const catalog = await getPublicRoadmapCatalog();
      return { catalog, visibleItems: new Set(catalog.dataset.items.map(item => item.id)) };
    });
  }

  async archive(actor: string, id: string, raw: unknown): Promise<PersonalRoadmapCommandAck> { return this.lifecycle(actor, id, raw, 'ARCHIVE'); }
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

  private async lifecycle(actor: string, id: string, raw: unknown, op: 'ARCHIVE' | 'RESTORE'): Promise<PersonalRoadmapCommandAck> {
    this.requireActor(actor); this.requirePlanId(id);
    if (!object(raw) || !exact(raw, ['commandId', 'expectedRevision']) || !Number.isSafeInteger(raw.expectedRevision) || Number(raw.expectedRevision) < 1) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const { commandId, expectedRevision } = raw as { commandId: string; expectedRevision: number };
    return runPersonalCommand(this.prisma, actor, op, id, commandId, raw, async (tx) => {
      const plan = await lockPersonalPlan(tx, actor, id); requirePersonalRevision(plan.revision, expectedRevision);
      const from = op === 'ARCHIVE' ? 'ACTIVE' : 'ARCHIVED'; const to = op === 'ARCHIVE' ? 'ARCHIVED' : 'ACTIVE';
      if (plan.status !== from) throw err(op === 'ARCHIVE' ? 'ALREADY_ARCHIVED' : 'ALREADY_ACTIVE', 409, op === 'ARCHIVE' ? 'The request could not be completed' : 'The request could not be completed');
      const claimed = await tx.personalRoadmap.updateMany({ where: { id, ownerId: actor, status: from, revision: expectedRevision }, data: { status: to, revision: expectedRevision + 1, archivedAt: op === 'ARCHIVE' ? new Date() : null } });
      if (claimed.count !== 1) throw err('REVISION_CONFLICT', 409, 'The request could not be completed');
      return { planId: id, revision: expectedRevision + 1, commandId, replayed: false };
    });
  }

  private async readSnapshot(actor: string, id: string, includeCatalog = false): Promise<{ plan: Row; stateRevision: number; rows: Row[]; planCursor: Row; catalog: Row | null }> {
    const snapshot = await this.prisma.$transaction(async tx => {
      const plan = await tx.personalRoadmap.findFirst({ where: { id, ownerId: actor } });
      if (!plan) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed');
      const doc = documentOf(plan); const ids: string[] = [...new Set(doc.placements.flatMap(p => p.ref.kind === 'CANONICAL' ? [p.ref.itemId] : []))];
      const [state, rows] = await Promise.all([
        tx.roadmapProgressState.findUnique({ where: { userId: actor } }),
        ids.length ? tx.roadmapItemProgress.findMany({ where: { userId: actor, itemId: { in: ids } } }) : Promise.resolve([]),
      ]);
      return { plan, stateRevision: state?.revision ?? 0, rows };
    }, { isolationLevel: 'RepeatableRead', maxWait: 10_000, timeout: 30_000 });
    let catalog: Row | null = null;
    const hasCanonical = documentOf(snapshot.plan).placements.some(placement => placement.ref.kind === 'CANONICAL');
    if (includeCatalog && hasCanonical) {
      try { catalog = await getPublicRoadmapCatalog(); } catch { catalog = null; }
    }
    const state = stateOf(snapshot.plan.learningState);
    const planCursor = { cursorPlacementId: state.cursorPlacementId, choices: state.selectedChoices, context: { skippedPlacementIds: state.skippedPlacementIds, notes: state.notes }, revision: snapshot.stateRevision };
    return { ...snapshot, planCursor, catalog };
  }

  private makeView(plan: Row, stateRevision: number, rows: Row[], cursor: Row, catalog: Row | null): PersonalRoadmapView {
    const document = documentOf(plan); const progress = this.progressView(plan, stateRevision, rows, cursor);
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
      warnings: [...personalRoadmapWarnings(document, state, resolutions), ...validatePersonalRoadmapDocument(document).warnings], resolutions };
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

  private listEntry(row: Row) { return { id: row.id, title: row.title, status: row.status, sourceRoadmapId: row.sourceRoadmapId, revision: row.revision,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), archivedAt: row.archivedAt?.toISOString() ?? null }; }
  private async ownedPlan(id: string, actor: string): Promise<Row> { const row = await this.prisma.personalRoadmap.findFirst({ where: { id, ownerId: actor } }); if (!row) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed'); return row; }
  private async readLegacy(actor: string, source: { kind: PersonalLegacyKind; id: string }): Promise<PersonalRoadmapLegacyPreview> {
    return this.prisma.$transaction(tx => readPersonalLegacy(tx, actor, source), { isolationLevel: 'RepeatableRead' });
  }
  private requireActor(actor: string) { if (!actor || actor.length > 200) throw err('UNAUTHENTICATED', 401, 'The request could not be completed'); }
  private requireAdmin(actor: string, role: string) { this.requireActor(actor); if (role.trim().toUpperCase() !== 'ADMIN') throw err('FORBIDDEN', 403, 'Admin role is required'); }
  private requirePlanId(id: string) { if (!PERSONAL_UUID.test(id)) throw err('PLAN_NOT_FOUND', 404, 'The request could not be completed'); }
  private validatePreviewInput(value: unknown): asserts value is PersonalRoadmapPreviewInput {
    if (!object(value) || typeof value.mode !== 'string') throw err('INVALID_INPUT', 400, 'The request could not be completed');
    if (value.mode === 'BLANK' && exact(value, ['mode'])) return;
    if (value.mode === 'CLONE' && exact(value, ['mode', 'sourceRoadmapId', 'selectedChoices']) && typeof value.sourceRoadmapId === 'string' &&
      (value.selectedChoices === undefined || object(value.selectedChoices) && Object.entries(value.selectedChoices).every(([key, val]) => !!key && typeof val === 'string'))) return;
    if (value.mode === 'LEGACY' && exact(value, ['mode', 'source']) && object(value.source) && exact(value.source, ['kind', 'id']) && ['GOAL_PERSONAL_PATH','KNOWLEDGE_PATH'].includes(String(value.source.kind)) && typeof value.source.id === 'string') return;
    throw err('INVALID_INPUT', 400, 'The request could not be completed');
  }
  private parseCreate(value: unknown): PersonalRoadmapCreateInput {
    if (!object(value) || !exact(value, ['commandId', 'title', 'mode', 'sourceRoadmapId', 'selectedChoices', 'sourceFingerprint', 'expectedMapping', 'legacy']) || typeof value.commandId !== 'string' || typeof value.title !== 'string' || !['BLANK','CLONE','LEGACY'].includes(String(value.mode))) throw err('INVALID_INPUT', 400, 'The request could not be completed');
    const mapping = parseExpectedMapping(value.expectedMapping);
    if (mapping && value.mode !== 'CLONE') throw err('INVALID_INPUT', 400, 'Expected mapping requires a clone source');
    if (value.mode === 'CLONE' && (typeof value.sourceRoadmapId !== 'string' || typeof value.sourceFingerprint !== 'string' || value.legacy !== undefined
      || value.selectedChoices !== undefined && (!object(value.selectedChoices) || Object.entries(value.selectedChoices).some(([key, choice]) => !key || typeof choice !== 'string')))) throw err('INVALID_INPUT', 400, 'Invalid clone choices or source fingerprint');
    if (value.mode === 'LEGACY' && (!object(value.legacy) || !exact(value.legacy, ['source', 'mappings', 'includeHistoricalLinks', 'copyNotes']) || !object(value.legacy.source)
      || !exact(value.legacy.source, ['kind', 'id']) || !['GOAL_PERSONAL_PATH', 'KNOWLEDGE_PATH'].includes(String(value.legacy.source.kind)) || typeof value.legacy.source.id !== 'string'
      || !Array.isArray(value.legacy.mappings) || !Array.isArray(value.legacy.includeHistoricalLinks) || typeof value.sourceFingerprint !== 'string'
      || value.legacy.copyNotes !== undefined && typeof value.legacy.copyNotes !== 'boolean' || value.legacy.copyNotes === true || value.sourceRoadmapId !== undefined || value.selectedChoices !== undefined)) throw err('INVALID_INPUT', 400, 'Legacy sources contain no portable user notes');
    if (value.mode === 'BLANK' && ['sourceRoadmapId','sourceFingerprint','selectedChoices','legacy'].some(k => value[k] !== undefined)) throw err('INVALID_INPUT', 400, 'Blank plans cannot include source data');
    return value as unknown as PersonalRoadmapCreateInput;
  }
  private parseSave(value: unknown): PersonalRoadmapSaveInput {
    if (!object(value) || !exact(value, ['commandId', 'expectedRevision', 'title', 'document', 'originRequests', 'expectedMapping']) || typeof value.commandId !== 'string' || !Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 1 || typeof value.title !== 'string' || value.originRequests !== undefined && (!Array.isArray(value.originRequests) || value.originRequests.some(r => !object(r) || !exact(r, ['placementId', 'roadmapId', 'sourcePlacementId']) || Object.values(r).some(v => typeof v !== 'string')))) throw err('INVALID_INPUT', 400, 'The request could not be completed');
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
