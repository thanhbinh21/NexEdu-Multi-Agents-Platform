import { z } from 'zod';
import type {
  RoadmapGroup,
  RoadmapImportance,
  RoadmapItemView,
  RoadmapOrderingRelation,
  RoadmapProgressStatus,
} from './roadmap.js';
import { orderedRoadmapGroups } from './roadmap.js';
import type { PersonalCreatorResourceSelection } from './creator-resource.js';
import type { CareerSkillComposition, CareerSkillSelection } from './career-skill-composition.js';
import { validatePersonalResourceSelections } from './creator-resource.js';

export type { PersonalCreatorResourceSelection };

const careerDraftId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{0,159}$/u);
const uniqueCareerIds = (max: number) => z.array(careerDraftId).max(max).refine((ids) => new Set(ids).size === ids.length);
const careerSourceSchema = z.object({ version: z.literal(2), sourceKinds: z.array(z.enum(['CV', 'JD'])).max(2)
  .refine((kinds) => new Set(kinds).size === kinds.length) }).strict();
export const careerNativeDraftSchema = careerSourceSchema.extend({
  itemPreferences: z.record(careerDraftId, uniqueCareerIds(20)).refine((value) => Object.keys(value).length <= 100).optional(),
  scopeReferences: z.record(careerDraftId, z.array(z.object({
    terms: z.array(z.string().max(40).regex(/^[\p{L}\p{N}]{3,40}$/u)).max(20).refine((terms) => new Set(terms).size === terms.length),
    unmapped: z.boolean(), level: z.enum(['BASIC', 'ADVANCED']).optional(),
  }).strict()).min(1).max(8)).refine((value) => Object.keys(value).length <= 100).optional(),
  reviewSkillIds: uniqueCareerIds(100).optional(),
  sectionOrder: uniqueCareerIds(100).optional(),
  placementOrder: uniqueCareerIds(500).optional(),
  removedPlacements: uniqueCareerIds(500).optional(),
  placeholderNotes: z.record(careerDraftId, z.string().max(5000)).refine((value) => Object.keys(value).length <= 100).optional(),
  stageSuggestions: z.array(z.object({
    title: z.string().trim().min(1).max(100),
    skillLabels: z.array(z.string().trim().min(1).max(100)).min(1).max(100),
  }).strict()).max(8).optional(),
}).strict();
export type CareerNativeDraft = z.infer<typeof careerNativeDraftSchema>;

export type PersonalItemRef =
  | { kind: 'CANONICAL'; itemId: string }
  | { kind: 'PRIVATE'; privateItemId: string };

export interface PersonalPrivateItem {
  id: string;
  title: string;
  description: string;
  link?: { kind: 'EXTERNAL'; url: string } | { kind: 'HISTORICAL'; path: string };
  purpose?: 'UNSUPPORTED_SKILL';
}

export interface PersonalPlacementOrigin {
  roadmapId: string;
  placementId: string;
  prerequisites: { itemId: string; reason: string }[];
}

export interface PersonalPlacement {
  id: string;
  ref: PersonalItemRef;
  groupId: string;
  order: number;
  importance: RoadmapImportance;
  context: string;
  branchId?: string;
  choiceMembership?: { choiceSetId: string; candidateId: string };
  origin?: PersonalPlacementOrigin;
}

export type PersonalRoadmapRelation = Omit<RoadmapOrderingRelation, 'type'> & {
  type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE';
};

export type PersonalChoiceCandidate =
  | { id: string; kind: 'ITEM'; placementId: string }
  | { id: string; kind: 'BRANCH'; branchId: string };

export interface PersonalRoadmapDocument {
  planNote: string;
  groups: RoadmapGroup[];
  placements: PersonalPlacement[];
  relations: PersonalRoadmapRelation[];
  branches: { id: string; title: string; choiceSetId: string }[];
  choiceSets: { id: string; title: string; required: boolean; candidates: PersonalChoiceCandidate[] }[];
  privateItems: PersonalPrivateItem[];
  resourceSelections?: PersonalCreatorResourceSelection[];
  /** Source-free skill coverage at creation; canonical learning content remains shared. */
  skillSources?: { id: string; label: string; support: 'FULL_ROADMAP' | 'ITEM_ONLY' | 'UNSUPPORTED' | 'AMBIGUOUS'; roadmapId?: string; itemIds: string[] }[];
  careerSource?: z.infer<typeof careerSourceSchema>;
  legacyImport?: {
    kind: 'GOAL_PERSONAL_PATH' | 'KNOWLEDGE_PATH';
    sourceId: string;
    sourceFingerprint: string;
    rows: { legacyRefKey: string; placementId?: string }[];
  };
}

export interface PersonalRoadmapProgress {
  /** Statuses in API views are keyed by stable personal placement ID. */
  statuses?: Record<string, RoadmapProgressStatus>;
  cursorPlacementId?: string | null;
  selectedChoices: Record<string, string>;
  skippedPlacementIds: string[];
  notes?: Record<string, string>;
}

/** Persisted aggregate learningState shape; canonical statuses remain in shared R3 progress rows. */
export interface PersonalRoadmapLearningState {
  cursorPlacementId: string | null;
  selectedChoices: Record<string, string>;
  skippedPlacementIds: string[];
  notes: Record<string, string>;
  privateStatuses: Record<string, RoadmapProgressStatus>;
}

export interface PersonalResolution {
  itemId: string;
  state: 'AVAILABLE' | 'UNAVAILABLE' | 'UNVERIFIED';
  title?: string;
}

export interface PersonalRoadmapWarning {
  reason: string;
  placementId?: string;
  relatedId?: string;
}

export interface PersonalRoadmapValidationError {
  path: string;
  reason: string;
}

export interface PersonalRoadmapValidationResult {
  errors: PersonalRoadmapValidationError[];
  warnings: PersonalRoadmapWarning[];
}

export interface PersonalRoadmapProgressSummary {
  requiredTotal: number;
  requiredCompleted: number;
  recommendedTotal: number;
  recommendedCompleted: number;
  optionalTotal: number;
  optionalCompleted: number;
  skippedRequired: number;
  unavailableRequired: number;
  unresolvedRequiredChoices: string[];
  percent: number | null;
}

export interface PersonalRoadmapPreview {
  mode: 'BLANK' | 'CLONE' | 'SKILLS';
  title: string;
  document: PersonalRoadmapDocument;
  initialSelectedChoices: Record<string, string>;
  sourceRoadmapId?: string;
  sourceFingerprint?: string;
  draftFingerprint?: string;
  proposalId?: string;
  warnings: PersonalRoadmapWarning[];
  skillComposition?: CareerSkillComposition;
}

export type PersonalRoadmapPreviewInput =
  | { mode: 'BLANK' }
  | { mode: 'SKILLS'; skills: CareerSkillSelection[]; title?: string; careerDraft?: CareerNativeDraft }
  | { mode: 'CLONE'; sourceRoadmapId: string; selectedChoices?: Record<string, string>; originatingTurnId?: string };

export interface PersonalRoadmapCommandAck {
  planId: string;
  revision: number;
  progressRevision?: number;
  commandId: string;
  replayed: boolean;
}

export const personalRoadmapCommandAckSchema = z.object({
  planId: z.string().uuid(),
  revision: z.number().int().min(1).max(2_147_483_647),
  progressRevision: z.number().int().min(0).max(2_147_483_647).optional(),
  commandId: z.string().uuid(),
  replayed: z.boolean(),
}).strict();

const cloneProposalBase = {
  proposalId: z.string().uuid(),
  expiresAt: z.string().datetime({ offset: true }),
  originatingTurnId: z.string().uuid().optional(),
  sourceRoadmapId: z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).optional(),
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
  selectedChoices: z.record(z.string().min(1).max(160), z.string().min(1).max(160)).optional(),
  previewStatus: z.enum(['CURRENT', 'STALE', 'UNAVAILABLE']).optional(),
  preview: z.object({
    title: z.string().min(1).max(200),
    document: z.object({
      planNote: z.string(), groups: z.array(z.unknown()), placements: z.array(z.unknown()), relations: z.array(z.unknown()),
      branches: z.array(z.unknown()), choiceSets: z.array(z.unknown()), privateItems: z.array(z.unknown()),
      resourceSelections: z.array(z.unknown()).optional(), skillSources: z.array(z.unknown()).optional(), legacyImport: z.unknown().optional(),
    }).passthrough(),
    initialSelectedChoices: z.record(z.string().min(1).max(160), z.string().min(1).max(160)),
    previewHash: z.string().regex(/^[a-f0-9]{64}$/u),
  }).strict().optional(),
};
const cloneProposalReceiptSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('COMMITTED'), ack: personalRoadmapCommandAckSchema }).strict(),
  z.object({ status: z.literal('UNKNOWN') }).strict(),
]);
export const personalRoadmapCloneProposalViewSchema = z.union([
  z.object({ ...cloneProposalBase, status: z.literal('READY') }).strict(),
  z.object({ ...cloneProposalBase, status: z.literal('CANCELLED') }).strict(),
  z.object({ ...cloneProposalBase, status: z.literal('EXPIRED') }).strict(),
  z.object({ ...cloneProposalBase, status: z.literal('CONFIRMED'), planId: z.string().uuid().optional(), receipt: cloneProposalReceiptSchema,
    readback: z.object({ kind: z.enum(['COMPLETE', 'APPLIED_THEN_CHANGED', 'UNKNOWN']),
      committedRevision: z.number().int().positive(), currentRevision: z.number().int().positive().optional() }).strict().optional(),
  }).strict(),
]).superRefine((proposal, context) => {
  if (proposal.status === 'CONFIRMED' && proposal.receipt.status === 'COMMITTED'
    && (!proposal.planId || proposal.receipt.ack.planId !== proposal.planId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['receipt', 'ack', 'planId'], message: 'A committed proposal receipt must match its plan' });
  }
  if (proposal.status === 'CONFIRMED' && proposal.readback
    && (proposal.receipt.status !== 'COMMITTED' || proposal.readback.committedRevision !== proposal.receipt.ack.revision
      || proposal.readback.kind === 'COMPLETE' && proposal.readback.currentRevision !== proposal.receipt.ack.revision)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['readback'], message: 'Readback must match the original committed receipt' });
  }
  if (proposal.preview && (proposal.previewStatus !== 'CURRENT' || !proposal.sourceRoadmapId || !proposal.sourceFingerprint
    || !proposal.originatingTurnId || !proposal.selectedChoices)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['preview'], message: 'A restored preview must retain its complete source binding' });
  }
  if (proposal.previewStatus === 'CURRENT' && (!proposal.preview || !proposal.sourceRoadmapId || !proposal.sourceFingerprint
    || !proposal.originatingTurnId || !proposal.selectedChoices)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['previewStatus'], message: 'A current preview requires its complete source binding' });
  }
  if (proposal.previewStatus !== 'CURRENT' && proposal.preview) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['preview'], message: 'Stale or unavailable previews cannot be restored' });
  }
});
export type PersonalRoadmapCloneProposalView = z.infer<typeof personalRoadmapCloneProposalViewSchema>;

export interface PersonalRoadmapListQuery {
  status?: 'ACTIVE' | 'ARCHIVED';
  origin?: 'CV_JD';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface PersonalRoadmapTitleConflict {
  suggestedTitle: string;
}

export type PersonalRoadmapOrigin = 'LIBRARY' | 'CV_JD' | 'AI_ASSISTANT' | 'MANUAL';

export interface PersonalRoadmapListEntry {
  id: string;
  title: string;
  status: 'ACTIVE' | 'ARCHIVED';
  sourceRoadmapId: string | null;
  origin?: PersonalRoadmapOrigin;
  revision: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface PersonalRoadmapListResult {
  entries: PersonalRoadmapListEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PersonalRoadmapResolutions {
  itemId: string;
  state: 'AVAILABLE' | 'UNAVAILABLE' | 'UNVERIFIED';
  title?: string;
}

export interface PersonalRoadmapView {
  id: string;
  title: string;
  status: 'ACTIVE' | 'ARCHIVED';
  revision: number;
  sourceRoadmapId: string | null;
  document: PersonalRoadmapDocument;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  progress: PersonalProgressView;
  summary: PersonalRoadmapProgressSummary;
  warnings: PersonalRoadmapWarning[];
  resolutions: PersonalRoadmapResolutions[];
  currentPrerequisites?: Record<string, string[]>;
}

export interface PersonalProgressView extends PersonalRoadmapProgress {
  planId: string;
  planRevision: number;
  progressRevision: number;
  evidenceType: 'SELF_REPORTED';
  affectsMastery: false;
}

export type PersonalRoadmapItemView = {
  kind: 'CANONICAL';
  ref: Extract<PersonalItemRef, { kind: 'CANONICAL' }>;
  view: RoadmapItemView;
} | {
  kind: 'PRIVATE';
  ref: Extract<PersonalItemRef, { kind: 'PRIVATE' }>;
  item: PersonalPrivateItem;
} | {
  kind: 'UNAVAILABLE';
  ref: Extract<PersonalItemRef, { kind: 'CANONICAL' }>;
  reason: 'RETIRED' | 'MISSING';
};

interface PersonalRoadmapCreateInputBase {
  commandId: string;
  title: string;
  skills?: CareerSkillSelection[];
  sourceRoadmapId?: string;
  selectedChoices?: Record<string, string>;
  sourceFingerprint?: string;
  expectedMapping?: PersonalRoadmapExpectedMapping;
  composition?: PersonalRoadmapCreateComposition;
}

export type PersonalRoadmapCreateInput =
  | (PersonalRoadmapCreateInputBase & { mode: 'BLANK'; proposalId?: never })
  | (PersonalRoadmapCreateInputBase & { mode: 'CLONE'; sourceRoadmapId: string; sourceFingerprint: string; proposalId: string })
  | (PersonalRoadmapCreateInputBase & { mode: 'SKILLS'; sourceFingerprint: string; skills: CareerSkillSelection[]; careerDraft?: CareerNativeDraft; draftFingerprint?: string; sourceRoadmapId?: never; selectedChoices?: never; proposalId?: never; expectedMapping?: never; composition?: never });

export interface PersonalRoadmapCreateCanonicalItem {
  itemId: string;
  importance: RoadmapImportance;
  intent: 'LEARN' | 'REVIEW';
}

export interface PersonalRoadmapCreateUnsupportedSkill {
  id: string;
  label: string;
  importance: RoadmapImportance;
  intent: 'LEARN' | 'REVIEW';
}

/** Bounded, source-text-free learner choices composed atomically with a public clone. */
export interface PersonalRoadmapCreateComposition {
  canonicalItems: PersonalRoadmapCreateCanonicalItem[];
  unsupportedSkills: PersonalRoadmapCreateUnsupportedSkill[];
}

export interface PersonalRoadmapSaveInput {
  commandId: string;
  expectedRevision: number;
  title: string;
  document: PersonalRoadmapDocument;
  originRequests?: { placementId: string; roadmapId: string; sourcePlacementId: string }[];
  placementReplacements?: { fromPlacementId: string; toPlacementId: string }[];
  expectedMapping?: PersonalRoadmapExpectedMapping;
}

export type PersonalRoadmapEditOperationV1 = 'REMOVE_PLACEMENTS' | 'RENAME_TITLE' | 'REORDER_PLACEMENTS';
export type PersonalRoadmapEditPreviewOperationV1 =
  | { kind: 'REMOVE_PLACEMENTS'; noOp: false;
      removedPlacements: { placementId: string; itemId: string; groupId: string; order: number; importance: RoadmapImportance; contextLength: number }[];
      removedRelations: { id: string; type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE'; fromPlacementId: string; toPlacementId: string }[];
      removedChoiceCandidates: { choiceSetId: string; candidateId: string }[];
      archivedResourceSelections: { selectionId: string; placementId: string; resourceId: string }[];
      orderChanges: { placementId: string; beforeOrder: number; afterOrder: number }[];
      learningRetention: { contextNotesRetained: number; existingNotesRetained: number; cursorWillBeFiltered: boolean;
        skippedPlacementsWillBeFiltered: number; selectedChoicesWillBeFiltered: number; globalCanonicalProgressPreserved: true } }
  | { kind: 'RENAME_TITLE'; noOp: boolean; beforeTitle: string; afterTitle: string }
  | { kind: 'REORDER_PLACEMENTS'; noOp: boolean; groupId: string;
      before: { placementId: string; order: number }[]; after: { placementId: string; order: number }[] };
export interface PersonalRoadmapEditPreviewV1 {
  kind: 'EDIT_OWNED_ROADMAP'; planId: string; title: string; status: 'ACTIVE'; revision: number;
  operation: PersonalRoadmapEditPreviewOperationV1;
}

export type PersonalRoadmapItemActionPreviewOperationV2 =
  | { kind: 'ITEM_ADD'; noOp: false; addedPlacement: { placementId: string; itemId: string; groupId: string; order: number; importance: RoadmapImportance; context: string } }
  | { kind: 'ITEM_REMOVE'; noOp: false; removedPlacements: { placementId: string; itemId?: string; private: boolean; groupId: string; order: number; importance: RoadmapImportance; contextLength: number }[];
      removedRelations: { id: string; type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE'; fromPlacementId: string; toPlacementId: string }[];
      removedChoiceCandidates: { choiceSetId: string; candidateId: string }[];
      archivedResourceSelections: { selectionId: string; placementId: string; resourceId: string }[];
      orderChanges: { placementId: string; beforeOrder: number; afterOrder: number }[];
      learningRetention: { contextNotesRetained: number; existingNotesRetained: number; cursorWillBeFiltered: boolean;
        skippedPlacementsWillBeFiltered: number; selectedChoicesWillBeFiltered: number; globalCanonicalProgressPreserved: true } }
  | { kind: 'ITEM_UPDATE'; noOp: boolean; placementId: string; importanceChanged: boolean; contextChanged: boolean;
      before: { importance: RoadmapImportance; contextLength: number; privateTitleChanged: boolean; privateDescriptionLength: number };
      after: { importance: RoadmapImportance; contextLength: number; privateTitleChanged: boolean; privateDescriptionLength: number;
        context?: string; privateTitle?: string; privateDescription?: string } }
  | { kind: 'ITEM_REORDER'; noOp: boolean; groupId: string;
      before: { placementId: string; order: number }[]; after: { placementId: string; order: number }[] };
export interface PersonalRoadmapItemActionPreviewV2 {
  kind: 'EDIT_OWNED_ROADMAP'; planId: string; title: string; status: 'ACTIVE'; revision: number;
  operation: PersonalRoadmapItemActionPreviewOperationV2;
}

export interface PersonalRoadmapExpectedMapping {
  itemIds: string[];
  fingerprint: string;
}

export type SkillSupportRequestStatus = 'OPEN' | 'RESOLVED' | 'CLOSED';
export type AdminSkillSupportRequestStatus = SkillSupportRequestStatus | 'IN_PROGRESS';
export type SkillSupportRequestFilterStatus = AdminSkillSupportRequestStatus | 'ALL' | 'LINKED' | 'REJECTED';
export type SkillSupportRequestSource = 'AI' | 'CV_JD' | 'CAREER' | 'MY_ROADMAP' | 'OTHER';

export interface SkillSupportRequestContext {
  planId?: string;
  placementId?: string;
  roadmapId?: string;
  roadmapTitle?: string;
}

export function normalizeSkillSupportLabel(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizePersonalRoadmapTitle(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function personalRoadmapTitlePrefix(value: string, maxLength: number): string {
  const prefix = value.slice(0, Math.max(0, maxLength));
  return /[\uD800-\uDBFF]$/.test(prefix) ? prefix.slice(0, -1) : prefix;
}

export function suggestPersonalRoadmapTitle(baseTitle: string, existingTitles: string[]): string {
  const normalizedExisting = new Set(existingTitles.map(normalizePersonalRoadmapTitle));
  const clean = baseTitle.trim();
  let counter = 1;
  while (true) {
    const suffix = ` (${counter})`;
    const candidate = `${personalRoadmapTitlePrefix(clean, 200 - suffix.length)}${suffix}`;
    if (!normalizedExisting.has(normalizePersonalRoadmapTitle(candidate))) return candidate;
    counter += 1;
  }
}

export interface SkillSupportRequestListQuery {
  status?: SkillSupportRequestFilterStatus;
  source?: SkillSupportRequestSource | 'ALL';
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminSkillSupportRequestSummary {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  linked: number;
  rejected: number;
}

export interface AdminSkillSupportRequestPage {
  entries: AdminSkillSupportRequestView[];
  total: number;
  page: number;
  pageSize: number;
  summary?: AdminSkillSupportRequestSummary;
}

export interface SkillSupportRequestInput {
  commandId: string;
  skillLabel: string;
  source?: SkillSupportRequestSource;
  context?: SkillSupportRequestContext;
}

export interface SkillSupportRequestView {
  id: string;
  label: string;
  status: SkillSupportRequestStatus;
  createdAt: string;
  updatedAt: string;
  resolvedCanonicalItemIds?: string[];
  source?: SkillSupportRequestSource | null;
  context?: SkillSupportRequestContext | null;
}

export interface AdminSkillSupportRequestView extends Omit<SkillSupportRequestView, 'status'> {
  status: AdminSkillSupportRequestStatus;
  ownerId: string;
  requesterDisplay?: string;
  adminNote?: string;
}

export interface SkillSupportRequestTriageInput {
  status: AdminSkillSupportRequestStatus | 'LINKED' | 'REJECTED';
  expectedUpdatedAt: string;
  resolvedCanonicalItemIds?: string[];
  note?: string;
  commandId?: string;
}

export interface PersonalRoadmapLifecycleInput {
  commandId: string;
  expectedRevision: number;
  title?: string;
}

export interface PersonalRoadmapProgressInput {
  commandId: string;
  expectedPlanRevision: number;
  expectedProgressRevision: number;
  statusChange?: { placementId: string; status: RoadmapProgressStatus };
  cursorPlacementId?: string | null;
  choiceChanges?: Record<string, string | null>;
  placementContext?: { placementId: string; skipped?: boolean; note?: string };
}

const CANONICAL_ID = /^[a-z0-9][a-z0-9._-]{1,119}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const own = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value: Record<string, unknown>, allowed: string[]) => Object.keys(value).every((key) => allowed.includes(key));
const safeRecordValue = (record: Record<string, unknown> | undefined, key: string) => record && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);
function safeExternalUrl(value: string): boolean {
  if (/[\u0000-\u0020\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1' || host === '[::1]') return false;
    if (host.startsWith('[')) {
      const address = host.slice(1, -1);
      if (/^(?:fc|fd|fe[89ab])/i.test(address) || address.startsWith('::')) return false;
    }
    const octets = host.split('.').map(Number);
    if (octets.length === 4 && octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
      if (octets[0] === 10 || octets[0] === 127 || octets[0] === 0 || octets[0] === 169 && octets[1] === 254 || octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31 || octets[0] === 192 && octets[1] === 168) return false;
    }
    return true;
  } catch { return false; }
}

export function personalPlacementId(ref: PersonalItemRef): string {
  if (!own(ref) || !exactKeys(ref, ref.kind === 'CANONICAL' ? ['kind', 'itemId'] : ['kind', 'privateItemId'])) throw new TypeError('INVALID_ITEM_REF');
  if (ref.kind === 'CANONICAL' && typeof ref.itemId === 'string' && CANONICAL_ID.test(ref.itemId) && !forbiddenKeys.has(ref.itemId)) return `canonical.${ref.itemId}`;
  if (ref.kind === 'PRIVATE' && typeof ref.privateItemId === 'string' && UUID.test(ref.privateItemId)) return `private.${ref.privateItemId.toLowerCase()}`;
  throw new TypeError('INVALID_ITEM_REF');
}

const MAX_BYTES = 250_000;
const MAX_PLACEMENTS = 500;
const MAX_GROUPS = 100;
const MAX_RELATIONS = 2_000;
const MAX_CHOICES = 50;
const MAX_ACTIVE_PRIVATE_ITEMS = 500;

export function validatePersonalRoadmapDocument(value: unknown): PersonalRoadmapValidationResult {
  const errors: PersonalRoadmapValidationError[] = [];
  const warnings: PersonalRoadmapWarning[] = [];
  const fail = (path: string, reason: string) => errors.push({ path, reason });
  if (!own(value)) {
    return { errors: [{ path: '$', reason: 'INVALID_DOCUMENT' }], warnings };
  }
  for (const key of Object.keys(value)) if (!['planNote', 'groups', 'placements', 'relations', 'branches', 'choiceSets', 'privateItems', 'legacyImport', 'resourceSelections', 'skillSources', 'careerSource'].includes(key)) fail(key, 'UNKNOWN_FIELD');
  if (value.careerSource !== undefined && !careerSourceSchema.safeParse(value.careerSource).success) fail('careerSource', 'INVALID_CAREER_SOURCE');
  if (value.skillSources !== undefined) {
    if (!Array.isArray(value.skillSources) || value.skillSources.length > 100) fail('skillSources', 'INVALID_SKILL_SOURCES');
    else {
      const seen = new Set<string>();
      value.skillSources.forEach((source, index) => {
        const path = `skillSources[${index}]`;
        if (!own(source) || !exactKeys(source, ['id', 'label', 'support', 'roadmapId', 'itemIds'])
          || typeof source.id !== 'string' || !CANONICAL_ID.test(source.id) || forbiddenKeys.has(source.id) || seen.has(source.id)
          || typeof source.label !== 'string' || !source.label.trim() || source.label.length > 200 || /[\u0000-\u001f\u007f]/.test(source.label)
          || !['FULL_ROADMAP', 'ITEM_ONLY', 'UNSUPPORTED', 'AMBIGUOUS'].includes(String(source.support))
          || source.roadmapId !== undefined && (typeof source.roadmapId !== 'string' || !CANONICAL_ID.test(source.roadmapId))
          || !Array.isArray(source.itemIds) || source.itemIds.length > MAX_PLACEMENTS
          || source.itemIds.some(id => typeof id !== 'string' || !CANONICAL_ID.test(id)) || new Set(source.itemIds).size !== source.itemIds.length) fail(path, 'INVALID_SKILL_SOURCE');
        if (own(source) && typeof source.id === 'string') seen.add(source.id);
      });
    }
  }
  let serialized: string;
  try { serialized = JSON.stringify(value); } catch { return { errors: [{ path: '$', reason: 'INVALID_DOCUMENT' }], warnings }; }
  if (new TextEncoder().encode(serialized).byteLength > MAX_BYTES) fail('$', 'DOCUMENT_TOO_LARGE');
  if (typeof value.planNote !== 'string' || value.planNote.length > 5000) fail('planNote', 'INVALID_TEXT');
  for (const key of ['groups', 'placements', 'relations', 'branches', 'choiceSets', 'privateItems']) if (!Array.isArray(value[key])) fail(key, 'EXPECTED_ARRAY');
  if (Array.isArray(value.groups) && value.groups.length > MAX_GROUPS) fail('groups', 'LIMIT_EXCEEDED');
  if (Array.isArray(value.placements) && value.placements.length > MAX_PLACEMENTS) fail('placements', 'LIMIT_EXCEEDED');
  if (Array.isArray(value.relations) && value.relations.length > MAX_RELATIONS) fail('relations', 'LIMIT_EXCEEDED');
  if (Array.isArray(value.choiceSets) && value.choiceSets.length > MAX_CHOICES) fail('choiceSets', 'LIMIT_EXCEEDED');
  if (Array.isArray(value.branches) && value.branches.length > 100) fail('branches', 'LIMIT_EXCEEDED');

  const ids = new Map<string, string>();
  const register = (id: unknown, path: string) => {
    if (typeof id !== 'string' || !id || id.length > 200 || forbiddenKeys.has(id)) { fail(path, 'INVALID_ID'); return; }
    if (ids.has(id)) fail(path, 'DUPLICATE_ID'); else ids.set(id, path);
  };
  const groupIds = new Set<string>();
  if (Array.isArray(value.groups)) value.groups.forEach((g, i) => {
    const path = `groups[${i}]`;
    if (!own(g) || !exactKeys(g, ['id', 'title', 'order', 'parentId'])) { fail(path, 'INVALID_GROUP'); return; }
    register(g.id, `${path}.id`); if (typeof g.id === 'string') groupIds.add(g.id);
    if (typeof g.title !== 'string' || !g.title.trim() || g.title.length > 200) fail(`${path}.title`, 'INVALID_TEXT');
    if (!Number.isSafeInteger(g.order) || (g.order as number) < 0) fail(`${path}.order`, 'INVALID_ORDER');
    if (g.parentId !== undefined && typeof g.parentId !== 'string') fail(`${path}.parentId`, 'INVALID_REFERENCE');
  });
  if (Array.isArray(value.groups)) value.groups.forEach((g, i) => { if (own(g) && typeof g.parentId === 'string' && !groupIds.has(g.parentId)) fail(`groups[${i}].parentId`, 'UNKNOWN_GROUP'); });
  if (Array.isArray(value.groups)) {
    const siblings = new Map<string, number[]>();
    value.groups.forEach((g) => { if (own(g) && typeof g.id === 'string' && Number.isSafeInteger(g.order)) { const key = typeof g.parentId === 'string' ? g.parentId : ''; siblings.set(key, [...(siblings.get(key) ?? []), g.order as number]); } });
    for (const orders of siblings.values()) if (orders.sort((a, b) => a - b).some((order, index) => order !== index)) fail('groups', 'INVALID_SIBLING_ORDER');
  }
  const parents = new Map<string, string | undefined>();
  if (Array.isArray(value.groups)) value.groups.forEach((g) => { if (own(g) && typeof g.id === 'string') parents.set(g.id, typeof g.parentId === 'string' ? g.parentId : undefined); });
  for (const id of parents.keys()) { const seen = new Set<string>(); let at: string | undefined = id; let depth = 0; while (at) { if (seen.has(at)) { fail('groups', 'GROUP_CYCLE'); break; } seen.add(at); at = parents.get(at); if (++depth > 8) { fail('groups', 'GROUP_DEPTH_EXCEEDED'); break; } } }

  const privateIds = new Set<string>();
  const unsupportedIds = new Set<string>();
  if (Array.isArray(value.privateItems)) value.privateItems.forEach(item => {
    if (own(item) && item.purpose === 'UNSUPPORTED_SKILL' && typeof item.id === 'string') unsupportedIds.add(item.id.toLowerCase());
  });
  if (Array.isArray(value.privateItems)) value.privateItems.forEach((item, i) => {
    const path = `privateItems[${i}]`;
    if (!own(item) || !exactKeys(item, ['id', 'title', 'description', 'link', 'purpose'])) { fail(path, 'INVALID_PRIVATE_ITEM'); return; }
    if (item.purpose !== undefined && item.purpose !== 'UNSUPPORTED_SKILL') fail(`${path}.purpose`, 'INVALID_PRIVATE_PURPOSE');
    register(item.id, `${path}.id`); if (typeof item.id === 'string') privateIds.add(item.id.toLowerCase());
    if (typeof item.id !== 'string' || !UUID.test(item.id)) fail(`${path}.id`, 'INVALID_PRIVATE_ID');
    if (typeof item.id === 'string' && unsupportedIds.has(item.id.toLowerCase()) && item.id !== item.id.toLowerCase()) fail(`${path}.id`, 'INVALID_UNSUPPORTED_ID');
    if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 200) fail(`${path}.title`, 'INVALID_TEXT');
    if (typeof item.description !== 'string' || item.description.length > 5000) fail(`${path}.description`, 'INVALID_TEXT');
    if (item.purpose === 'UNSUPPORTED_SKILL' && (item.description !== '' || item.link !== undefined)) fail(path, 'UNSUPPORTED_PRIVATE_CONTENT');
    if (item.link !== undefined) {
      const safeExternal = own(item.link) && item.link.kind === 'EXTERNAL' && exactKeys(item.link, ['kind', 'url']) && typeof item.link.url === 'string' && item.link.url.length <= 2048 && safeExternalUrl(item.link.url);
      // Retained references are immutable provenance; the reader does not navigate them.
      const safeHistorical = own(item.link) && item.link.kind === 'HISTORICAL' && exactKeys(item.link, ['kind', 'path']) && typeof item.link.path === 'string'
        && /^\/(?:dashboard\/knowledge-paths\/[0-9a-f-]{36}(?:\?unit=[a-z0-9._-]+)?|learn\/unit\/[0-9a-f-]{36}\?goalPlanId=[0-9a-f-]{36}&versionId=[0-9a-f-]{36})$/i.test(item.link.path);
      if (!safeExternal && !safeHistorical) fail(`${path}.link`, 'UNSAFE_LINK');
    }
  });

  const referencedPrivateIds = new Set(Array.isArray(value.placements) ? value.placements.flatMap(placement =>
    own(placement) && own(placement.ref) && placement.ref.kind === 'PRIVATE' && typeof placement.ref.privateItemId === 'string'
      ? [placement.ref.privateItemId.toLowerCase()] : []) : []);
  const activePrivateIds = new Set([...privateIds].filter(id => referencedPrivateIds.has(id)));
  if (activePrivateIds.size > MAX_ACTIVE_PRIVATE_ITEMS) fail('privateItems', 'LIMIT_EXCEEDED');

  const refs = new Set<string>(); const placements = new Map<string, Record<string, unknown>>();
  if (Array.isArray(value.placements)) value.placements.forEach((p, i) => {
    const path = `placements[${i}]`;
    if (!own(p) || !exactKeys(p, ['id', 'ref', 'groupId', 'order', 'importance', 'context', 'branchId', 'choiceMembership', 'origin'])) { fail(path, 'INVALID_PLACEMENT'); return; }
    register(p.id, `${path}.id`);
    let expected: string | undefined; let refKey: string | undefined;
    try { expected = personalPlacementId(p.ref as PersonalItemRef); refKey = expected; } catch { fail(`${path}.ref`, 'INVALID_ITEM_REF'); }
    if (expected && p.id !== expected) fail(`${path}.id`, 'PLACEMENT_ID_MISMATCH');
    if (refKey && refs.has(refKey)) fail(`${path}.ref`, 'DUPLICATE_ITEM_REF'); else if (refKey) refs.add(refKey);
    if (own(p.ref) && p.ref.kind === 'PRIVATE' && typeof p.ref.privateItemId === 'string' && !privateIds.has(p.ref.privateItemId.toLowerCase())) fail(`${path}.ref`, 'UNKNOWN_PRIVATE_ITEM');
    if (own(p.ref) && p.ref.kind === 'PRIVATE' && typeof p.ref.privateItemId === 'string' && unsupportedIds.has(p.ref.privateItemId.toLowerCase()) && p.ref.privateItemId !== p.ref.privateItemId.toLowerCase()) fail(`${path}.ref`, 'INVALID_UNSUPPORTED_ID');
    if (typeof p.groupId !== 'string' || !groupIds.has(p.groupId)) fail(`${path}.groupId`, 'UNKNOWN_GROUP');
    if (!Number.isSafeInteger(p.order) || (p.order as number) < 0) fail(`${path}.order`, 'INVALID_ORDER');
    if (typeof p.importance !== 'string' || !['REQUIRED', 'RECOMMENDED', 'OPTIONAL'].includes(p.importance)) fail(`${path}.importance`, 'INVALID_IMPORTANCE');
    if (typeof p.context !== 'string' || p.context.length > 5000) fail(`${path}.context`, 'INVALID_TEXT');
    if (p.branchId !== undefined && typeof p.branchId !== 'string') fail(`${path}.branchId`, 'INVALID_REFERENCE');
    if (own(p.choiceMembership) && !exactKeys(p.choiceMembership, ['choiceSetId', 'candidateId'])) fail(`${path}.choiceMembership`, 'INVALID_MEMBERSHIP');
    if (p.choiceMembership !== undefined && !own(p.choiceMembership)) fail(`${path}.choiceMembership`, 'INVALID_MEMBERSHIP');
    if (p.origin !== undefined) {
      const origin = p.origin;
      if (!own(origin) || !exactKeys(origin, ['roadmapId', 'placementId', 'prerequisites']) || typeof origin.roadmapId !== 'string' || !CANONICAL_ID.test(origin.roadmapId)
        || typeof origin.placementId !== 'string' || !CANONICAL_ID.test(origin.placementId) || !Array.isArray(origin.prerequisites) || origin.prerequisites.length > 500
        || origin.prerequisites.some(h => !own(h) || !exactKeys(h, ['itemId', 'reason']) || typeof h.itemId !== 'string' || !CANONICAL_ID.test(h.itemId) || typeof h.reason !== 'string' || h.reason.length > 5000)) fail(`${path}.origin`, 'INVALID_ORIGIN');
    }
    if (typeof p.id === 'string') placements.set(p.id, p);
  });
  const placementOrder = Array.isArray(value.placements) ? value.placements.map((p) => own(p) ? p.order : undefined) : [];
  if (placementOrder.some((order, index) => order !== index)) fail('placements', 'INVALID_ORDER');

  const branchIds = new Set<string>(); const choiceIds = new Set<string>(); const candidates = new Map<string, { kind: unknown; placementId?: unknown; branchId?: unknown }>();
  if (Array.isArray(value.branches)) value.branches.forEach((b, i) => {
    const path = `branches[${i}]`; if (!own(b) || !exactKeys(b, ['id', 'title', 'choiceSetId'])) { fail(path, 'INVALID_BRANCH'); return; }
    register(b.id, `${path}.id`); if (typeof b.id === 'string') branchIds.add(b.id);
    if (typeof b.title !== 'string' || !b.title.trim() || b.title.length > 200 || typeof b.choiceSetId !== 'string') fail(path, 'INVALID_BRANCH');
  });
  if (Array.isArray(value.choiceSets)) value.choiceSets.forEach((c, i) => {
    const path = `choiceSets[${i}]`; if (!own(c) || !exactKeys(c, ['id', 'title', 'required', 'candidates'])) { fail(path, 'INVALID_CHOICE_SET'); return; }
    register(c.id, `${path}.id`); if (typeof c.id === 'string') choiceIds.add(c.id);
    if (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 200 || typeof c.required !== 'boolean' || !Array.isArray(c.candidates) || c.candidates.length > 20) { fail(path, 'INVALID_CHOICE_SET'); return; }
    c.candidates.forEach((candidate, j) => {
      const cp = `${path}.candidates[${j}]`; if (!own(candidate) || !exactKeys(candidate, candidate.kind === 'ITEM' ? ['id', 'kind', 'placementId'] : ['id', 'kind', 'branchId'])) { fail(cp, 'INVALID_CANDIDATE'); return; }
      register(candidate.id, `${cp}.id`);
      if (candidate.kind !== 'ITEM' && candidate.kind !== 'BRANCH') fail(cp, 'INVALID_CANDIDATE');
      if (typeof candidate.id === 'string') candidates.set(candidate.id, candidate as { kind: unknown; placementId?: unknown; branchId?: unknown });
      if (candidate.kind === 'ITEM' && (typeof candidate.placementId !== 'string' || !placements.has(candidate.placementId))) fail(cp, 'UNKNOWN_PLACEMENT');
      if (candidate.kind === 'BRANCH' && (typeof candidate.branchId !== 'string' || !branchIds.has(candidate.branchId))) fail(cp, 'UNKNOWN_BRANCH');
    });
    if (!c.candidates.length) fail(`${path}.candidates`, 'NO_CANDIDATE_ROUTE');
  });
  if (Array.isArray(value.branches)) value.branches.forEach((b, i) => { if (own(b) && typeof b.choiceSetId === 'string' && !choiceIds.has(b.choiceSetId)) fail(`branches[${i}].choiceSetId`, 'UNKNOWN_CHOICE_SET'); });
  for (const [id, p] of placements) {
    if (typeof p.branchId === 'string' && !branchIds.has(p.branchId)) fail(`placements.${id}.branchId`, 'UNKNOWN_BRANCH');
    if (own(p.choiceMembership)) {
      const member = p.choiceMembership; const candidate = typeof member.candidateId === 'string' ? candidates.get(member.candidateId) : undefined;
      if (typeof member.choiceSetId !== 'string' || !choiceIds.has(member.choiceSetId) || !candidate) fail(`placements.${id}.choiceMembership`, 'UNKNOWN_CHOICE_CANDIDATE');
      else if (candidate.kind === 'ITEM' ? candidate.placementId !== id : candidate.branchId !== p.branchId) fail(`placements.${id}.choiceMembership`, 'CHOICE_MEMBERSHIP_MISMATCH');
      if (!Array.isArray(value.choiceSets) || !value.choiceSets.some(c => own(c) && c.id === member.choiceSetId && Array.isArray(c.candidates) && c.candidates.some(v => own(v) && v.id === member.candidateId))) fail(`placements.${id}.choiceMembership`, 'CHOICE_MEMBERSHIP_MISMATCH');
    }
    if (p.branchId !== undefined && (!own(p.choiceMembership) || !Array.isArray(value.branches) || !value.branches.some(b => own(b) && b.id === p.branchId && b.choiceSetId === (p.choiceMembership as Record<string, unknown>).choiceSetId))) fail(`placements.${id}`, 'BRANCH_MEMBERSHIP_MISMATCH');
  }
  if (Array.isArray(value.choiceSets)) for (const choice of value.choiceSets) if (own(choice) && Array.isArray(choice.candidates)) for (const candidate of choice.candidates) {
    if (own(candidate) && ![...placements.values()].some(p => own(p.choiceMembership) && p.choiceMembership.choiceSetId === choice.id && p.choiceMembership.candidateId === candidate.id)) fail('choiceSets', 'NO_CANDIDATE_ROUTE');
    if (own(candidate) && candidate.kind === 'BRANCH' && (!Array.isArray(value.branches) || !value.branches.some(b => own(b) && b.id === candidate.branchId && b.choiceSetId === choice.id))) fail('choiceSets', 'CHOICE_BRANCH_MISMATCH');
  }
  if (value.legacyImport !== undefined) {
    const legacy = value.legacyImport;
    if (!own(legacy) || !exactKeys(legacy, ['kind', 'sourceId', 'sourceFingerprint', 'rows']) || !['KNOWLEDGE_PATH', 'GOAL_PERSONAL_PATH'].includes(String(legacy.kind))
      || typeof legacy.sourceId !== 'string' || legacy.sourceId.length > 160 || typeof legacy.sourceFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(legacy.sourceFingerprint)
      || !Array.isArray(legacy.rows) || legacy.rows.length > 500 || legacy.rows.some(row => !own(row) || !exactKeys(row, ['legacyRefKey', 'placementId']) || typeof row.legacyRefKey !== 'string' || !row.legacyRefKey || row.legacyRefKey.length > 160 || row.placementId !== undefined && typeof row.placementId !== 'string')) fail('legacyImport', 'INVALID_LEGACY_PROVENANCE');
  }

  const graph = new Map<string, string[]>();
  if (Array.isArray(value.relations)) value.relations.forEach((r, i) => {
    const path = `relations[${i}]`; if (!own(r) || !exactKeys(r, ['id', 'type', 'fromPlacementId', 'toPlacementId', 'reason'])) { fail(path, 'INVALID_RELATION'); return; }
    register(r.id, `${path}.id`);
    if (!['PREREQUISITE', 'RECOMMENDED_BEFORE'].includes(String(r.type)) || typeof r.reason !== 'string' || r.reason.length > 5000 || typeof r.fromPlacementId !== 'string' || typeof r.toPlacementId !== 'string') { fail(path, 'INVALID_RELATION'); return; }
    if (!placements.has(r.fromPlacementId) || !placements.has(r.toPlacementId)) fail(path, 'UNKNOWN_PLACEMENT');
    if (r.fromPlacementId === r.toPlacementId) fail(path, 'SELF_RELATION');
    if (typeof r.fromPlacementId === 'string' && typeof r.toPlacementId === 'string') graph.set(r.fromPlacementId, [...(graph.get(r.fromPlacementId) ?? []), r.toPlacementId]);
    const from = placements.get(String(r.fromPlacementId)); const to = placements.get(String(r.toPlacementId));
    if (from && to && typeof from.order === 'number' && typeof to.order === 'number' && from.order > to.order) warnings.push({ reason: 'RELATION_REVERSES_ORDER', placementId: String(r.toPlacementId), relatedId: String(r.fromPlacementId) });
  });
  const visiting = new Set<string>(); const visited = new Set<string>();
  const visit = (id: string): boolean => { if (visiting.has(id)) return true; if (visited.has(id)) return false; visiting.add(id); for (const to of graph.get(id) ?? []) if (visit(to)) return true; visiting.delete(id); visited.add(id); return false; };
  for (const id of graph.keys()) if (visit(id)) { fail('relations', 'RELATION_CYCLE'); break; }

  if (value.resourceSelections !== undefined) {
    const validPlacementIds = new Set(placements.keys());
    const selErrors = validatePersonalResourceSelections(value.resourceSelections, validPlacementIds);
    errors.push(...selErrors);
  }

  return { errors, warnings };
}

function selectedPlacementIds(document: PersonalRoadmapDocument, choices: Record<string, string>): Set<string> {
  const selected = new Set<string>();
  const choiceSets = new Map(document.choiceSets.map((choice) => [choice.id, choice]));
  for (const placement of document.placements) {
    const membership = placement.choiceMembership;
    if (!membership) { selected.add(placement.id); continue; }
    const selection = safeRecordValue(choices, membership.choiceSetId);
    if (selection === membership.candidateId) { selected.add(placement.id); continue; }
    const choice = choiceSets.get(membership.choiceSetId);
    const candidate = choice?.candidates.find((entry) => entry.id === selection);
    if (candidate?.kind === 'BRANCH' && placement.branchId === candidate.branchId) selected.add(placement.id);
  }
  return selected;
}

export function personalRoadmapProgressSummary(document: PersonalRoadmapDocument, progress: PersonalRoadmapProgress, resolutions: PersonalResolution[] = []): PersonalRoadmapProgressSummary {
  const unresolvedRequiredChoices = document.choiceSets.filter((choice) => choice.required && !safeRecordValue(progress.selectedChoices, choice.id)).map((choice) => choice.id);
  const selected = selectedPlacementIds(document, progress.selectedChoices);
  const statusFor = (placement: PersonalPlacement): RoadmapProgressStatus | undefined => safeRecordValue(progress.statuses, placement.id) as RoadmapProgressStatus | undefined;
  const unsupported = new Set(document.privateItems.filter(item => item.purpose === 'UNSUPPORTED_SKILL').map(item => item.id));
  const count = (importance: RoadmapImportance) => document.placements.filter((p) => selected.has(p.id) && p.importance === importance
    && !(p.ref.kind === 'PRIVATE' && unsupported.has(p.ref.privateItemId)));
  const required = count('REQUIRED'); const recommended = count('RECOMMENDED'); const optional = count('OPTIONAL');
  const completed = (placements: PersonalPlacement[]) => placements.filter((p) => statusFor(p) === 'COMPLETED').length;
  const unavailable = new Set(resolutions.filter((r) => r.state === 'UNAVAILABLE').map((r) => r.itemId));
  const unresolved = unresolvedRequiredChoices.length > 0;
  const requiredCompleted = completed(required);
  return {
    requiredTotal: required.length, requiredCompleted,
    recommendedTotal: recommended.length, recommendedCompleted: completed(recommended),
    optionalTotal: optional.length, optionalCompleted: completed(optional),
    skippedRequired: required.filter((p) => progress.skippedPlacementIds.includes(p.id)).length,
    unavailableRequired: required.filter((p) => p.ref.kind === 'CANONICAL' && unavailable.has(p.ref.itemId)).length,
    unresolvedRequiredChoices,
    percent: required.length === 0 || unresolved ? null : Math.floor((requiredCompleted / required.length) * 100),
  };
}

export function personalRoadmapNextPlacement(document: PersonalRoadmapDocument, progress: PersonalRoadmapProgress, resolutions: PersonalResolution[] = []): string | null {
  const placements = new Map(document.placements.map((placement) => [placement.id, placement]));
  const unsupported = new Set(document.privateItems.filter(item => item.purpose === 'UNSUPPORTED_SKILL').map(item => item.id));
  const cursor = progress.cursorPlacementId;
  if (cursor && placements.has(cursor) && !(placements.get(cursor)!.ref.kind === 'PRIVATE' && unsupported.has((placements.get(cursor)!.ref as Extract<PersonalItemRef, { kind: 'PRIVATE' }>).privateItemId))) return cursor;
  const selected = selectedPlacementIds(document, progress.selectedChoices);
  const unavailable = new Set(resolutions.filter((r) => r.state === 'UNAVAILABLE').map((r) => r.itemId));
  const groupOrder = new Map(orderedRoadmapGroups(document.groups).map((group, index) => [group.id, index]));
  return [...document.placements].sort((a, b) => (groupOrder.get(a.groupId) ?? 0) - (groupOrder.get(b.groupId) ?? 0) || a.order - b.order).find((p) => {
    if (!selected.has(p.id) || progress.skippedPlacementIds.includes(p.id)) return false;
    if (p.ref.kind === 'PRIVATE') return !unsupported.has(p.ref.privateItemId) && safeRecordValue(progress.statuses, p.id) !== 'COMPLETED';
    return safeRecordValue(progress.statuses, p.id) !== 'COMPLETED' && !unavailable.has(p.ref.itemId);
  })?.id ?? null;
}

export function personalRoadmapWarnings(document: PersonalRoadmapDocument, progress: PersonalRoadmapProgress, resolutions: PersonalResolution[] = [], currentPrerequisites?: Record<string, string[]>): PersonalRoadmapWarning[] {
  const warnings: PersonalRoadmapWarning[] = [];
  const selected = selectedPlacementIds(document, progress.selectedChoices);
  const cursor = document.placements.find(p => p.id === progress.cursorPlacementId);
  if (cursor?.ref.kind === 'CANONICAL' && resolutions.some(r => r.itemId === (cursor.ref as Extract<PersonalItemRef, {kind:'CANONICAL'}>).itemId && r.state === 'UNAVAILABLE')) warnings.push({ reason: 'CURSOR_UNAVAILABLE', placementId: cursor.id });
  for (const choice of document.choiceSets) if (choice.required && !safeRecordValue(progress.selectedChoices, choice.id)) warnings.push({ reason: 'UNRESOLVED_REQUIRED_CHOICE', relatedId: choice.id });
  for (const placement of document.placements) {
    if (!selected.has(placement.id)) continue;
    const prerequisites = currentPrerequisites?.[placement.id] ?? placement.origin?.prerequisites.map(prerequisite => prerequisite.itemId) ?? [];
    for (const prerequisiteItemId of prerequisites) {
      const candidate = document.placements.find(candidate => candidate.ref.kind === 'CANONICAL' && candidate.ref.itemId === prerequisiteItemId);
      if (!candidate) {
        warnings.push({ reason: 'MISSING_PREREQUISITE', placementId: placement.id, relatedId: prerequisiteItemId });
      } else if (!selected.has(candidate.id)) warnings.push({ reason: 'INACTIVE_PREREQUISITE', placementId: placement.id, relatedId: candidate.id });
    }
    if (placement.ref.kind === 'CANONICAL') {
      const itemId = placement.ref.itemId;
      const resolution = resolutions.find((entry) => entry.itemId === itemId);
      if (resolution?.state === 'UNAVAILABLE') warnings.push({ reason: 'ITEM_UNAVAILABLE', placementId: placement.id, relatedId: itemId });
      if (resolution?.state === 'UNVERIFIED') warnings.push({ reason: 'ITEM_UNVERIFIED', placementId: placement.id, relatedId: itemId });
    }
  }
  for (const relation of document.relations) if (relation.type === 'PREREQUISITE' && selected.has(relation.toPlacementId) && !selected.has(relation.fromPlacementId)) warnings.push({ reason: 'INACTIVE_PREREQUISITE', placementId: relation.toPlacementId, relatedId: relation.fromPlacementId });
  return warnings;
}
