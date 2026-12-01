import crypto from 'node:crypto';
import type { RoadmapPremiumResourceSelector } from './roadmap.js';
import { CreatorContentDocumentSchema } from './creator-content.js';

export type CreatorResourceSelector = RoadmapPremiumResourceSelector;

export type CreatorSubmissionStatus =
  | 'SUBMITTED'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'APPROVED'
  | 'WITHDRAWN'
  | 'PUBLISHED';

export interface CreatorCommand {
  commandId: string;
  expectedRevision: number;
}

export interface CreatorCommandAck {
  commandId: string;
  subjectId: string;
  revision: number;
  status: string;
  replayed: boolean;
  courseVersionId?: string;
  catalogRevision?: number;
}

export interface CreatorItemMappingInput {
  source: CreatorResourceSelector;
  targetItemId: string;
  outcomeIds: string[];
  context: string;
  additionalValue?: string;
  rightsBasis: string;
  expectedCatalogRevision?: number;
}

export interface CreatorItemMappingDto {
  id: string;
  courseId: string;
  courseVersionId: string;
  creatorId: string;
  source: CreatorResourceSelector;
  targetItemId: string;
  targetKind: 'ITEM';
  coverage: 'CONTEXT';
  context: string;
  outcomeIds: string[];
  additionalValue?: string | null;
  rightsBasis?: string | null;
  editorIds: string[];
  revision: number;
  status: 'PROPOSED' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'WITHDRAWN';
  reviewReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateCreatorItemMappingInput {
  commandId: string;
  expectedRevision: number;
  expectedCatalogRevision: number;
  context: string;
  additionalValue?: string;
  outcomeIds: string[];
  rightsBasis: string;
}

export interface WithdrawCreatorItemMappingInput {
  commandId: string;
  expectedRevision: number;
  expectedCatalogRevision: number;
  reason?: string;
}

export interface ReviewCreatorItemMappingInput {
  commandId: string;
  expectedRevision: number;
  expectedCatalogRevision: number;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
  reason?: string;
}

export type CreatorAccessStatus =
  | 'GUEST'
  | 'FREE'
  | 'ACTIVE'
  | 'NOT_ENROLLED'
  | 'REVOKED'
  | 'VERSION_MISMATCH'
  | 'UNVERIFIED';

export type CreatorAvailability =
  | 'AVAILABLE'
  | 'SALE_STOPPED'
  | 'WITHDRAWN'
  | 'SERVING_UNAVAILABLE'
  | 'HISTORICAL_UNAVAILABLE'
  | 'UNVERIFIED';

export interface CreatorResourcePublicView {
  resourceId: string;
  courseId: string;
  courseSlug: string;
  creatorId: string;
  creatorName: string;
  selector: CreatorResourceSelector;
  title: string;
  language: string;
  level: string;
  priceVnd: number;
  accessTier: 'FREE' | 'PREMIUM';
  availability: CreatorAvailability;
  previewAvailable: boolean;
  sourceTitle: string;
  rightsSummary: string;
}

export interface CreatorResourceItemContext {
  itemId: string;
  resourceId: string;
  supports: string;
  outcomeIds: string[];
  additionalValue?: string;
}

export interface CreatorResourceAccessView {
  courseId: string;
  selector: CreatorResourceSelector;
  access: CreatorAccessStatus;
  availability: CreatorAvailability;
  enrolledVersionId: string | null;
  reasonCode: string | null;
  action:
    | 'READ_FREE'
    | 'OPEN'
    | 'LOGIN'
    | 'ENROLL_FREE'
    | 'PURCHASE'
    | 'OPEN_PINNED_VERSION'
    | 'CONTACT_SUPPORT'
    | 'RETRY'
    | 'NONE';
  href: string | null;
}

export interface CourseReviewSubmissionDto {
  id: string;
  courseId: string;
  courseVersionId: string;
  submittedBy: string;
  editorIds: string[];
  draftRevision: number;
  sourceFingerprint: string;
  publishInput: Record<string, unknown>;
  revision: number;
  status: CreatorSubmissionStatus;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  versionNumber?: number;
  courseTitle?: string;
}

export interface CreatorWorkflowCommandDto {
  id: string;
  actorId: string;
  commandId: string;
  operation: string;
  subjectType: string;
  subjectId: string;
  courseId: string;
  requestHash: string;
  fromState: Record<string, unknown>;
  toState: Record<string, unknown>;
  reason: string | null;
  sourceFingerprint: string | null;
  result: Record<string, unknown>;
  traceId: string | null;
  createdAt: string;
}

export interface CourseVersionResourceManifest {
  courseId: string;
  courseVersionId: string;
  versionNumber: number;
  publicationStatus: string;
  publishedAt: string | null;
  slug: string;
  priceVnd: number;
  saleStatus: string;
  servingStatus: string;
  discoveryStatus: string;
  newSelectable: boolean;
  retainedDeliverable: boolean;
  selectionReason: string | null;
  sections: Array<{
    sectionVersionId: string;
    lessonVersionIds: string[];
  }>;
  lessons: Array<{
    lessonVersionId: string;
    sectionVersionId: string;
    type: string;
    isFree: boolean;
  }>;
  resources: Array<{
    resourceKey: string;
    kind: string;
    title: string;
  }>;
}

export interface PersonalCreatorResourceSelection {
  id: string;
  placementId: string;
  resourceId: string;
  courseId: string;
  selector: CreatorResourceSelector;
}

export class CreatorContractError extends Error {
  constructor(readonly code: string, message?: string) {
    super(message ? `${code}: ${message}` : code);
  }
}

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STABLE_ID_REGEX = /^[a-z0-9][a-z0-9._-]{1,119}$/;

export function normalizeCreatorResourceSelector(value: unknown): CreatorResourceSelector {
  if (!record(value)) {
    throw new CreatorContractError('SELECTOR_INVALID', 'Selector must be an object');
  }
  const kind = value.kind;
  if (kind !== 'SECTION' && kind !== 'LESSON' && kind !== 'RESOURCE') {
    throw new CreatorContractError('SELECTOR_INVALID', 'Invalid selector kind');
  }
  if (typeof value.courseVersionId !== 'string' || !UUID_REGEX.test(value.courseVersionId)) {
    throw new CreatorContractError('SELECTOR_INVALID', 'Invalid courseVersionId');
  }

  if (kind === 'SECTION') {
    if (typeof value.sectionVersionId !== 'string' || !UUID_REGEX.test(value.sectionVersionId)) {
      throw new CreatorContractError('SELECTOR_INVALID', 'Invalid sectionVersionId');
    }
    const extra = Object.keys(value).filter((k) => !['kind', 'courseVersionId', 'sectionVersionId'].includes(k));
    if (extra.length > 0) throw new CreatorContractError('SELECTOR_INVALID', 'Extra fields on SECTION selector');
    return { kind: 'SECTION', courseVersionId: value.courseVersionId, sectionVersionId: value.sectionVersionId };
  }

  if (kind === 'LESSON') {
    if (typeof value.lessonVersionId !== 'string' || !UUID_REGEX.test(value.lessonVersionId)) {
      throw new CreatorContractError('SELECTOR_INVALID', 'Invalid lessonVersionId');
    }
    const extra = Object.keys(value).filter((k) => !['kind', 'courseVersionId', 'lessonVersionId'].includes(k));
    if (extra.length > 0) throw new CreatorContractError('SELECTOR_INVALID', 'Extra fields on LESSON selector');
    return { kind: 'LESSON', courseVersionId: value.courseVersionId, lessonVersionId: value.lessonVersionId };
  }

  // RESOURCE
  if (typeof value.resourceKey !== 'string' || !value.resourceKey.trim() || value.resourceKey.length > 120) {
    throw new CreatorContractError('SELECTOR_INVALID', 'Invalid resourceKey');
  }
  const extra = Object.keys(value).filter((k) => !['kind', 'courseVersionId', 'resourceKey'].includes(k));
  if (extra.length > 0) throw new CreatorContractError('SELECTOR_INVALID', 'Extra fields on RESOURCE selector');
  return { kind: 'RESOURCE', courseVersionId: value.courseVersionId, resourceKey: value.resourceKey };
}

export function creatorSelectorKey(selector: CreatorResourceSelector): string {
  const norm = normalizeCreatorResourceSelector(selector);
  const target = norm.kind === 'SECTION'
    ? norm.sectionVersionId
    : norm.kind === 'LESSON'
      ? norm.lessonVersionId
      : norm.resourceKey;
  const identity = JSON.stringify([norm.courseVersionId, norm.kind, target]);
  return crypto.createHash('sha256').update(identity).digest('hex');
}

export function creatorResourceId(sourceKey: string): string {
  const hash = crypto.createHash('sha256').update(sourceKey).digest('hex');
  return `creator-resource.${hash}`;
}

export function creatorSourceId(sourceKey: string): string {
  const hash = crypto.createHash('sha256').update(sourceKey).digest('hex');
  return `creator-source.${hash}`;
}

export function parseCreatorItemMappingInput(value: unknown): CreatorItemMappingInput {
  if (!record(value)) {
    throw new CreatorContractError('MAPPING_INPUT_INVALID', 'Input must be an object');
  }
  const allowed = ['source', 'targetItemId', 'outcomeIds', 'context', 'additionalValue', 'rightsBasis', 'expectedCatalogRevision'];
  const unknown = Object.keys(value).filter((k) => !allowed.includes(k));
  if (unknown.length > 0) {
    throw new CreatorContractError('MAPPING_INPUT_INVALID', `Unknown fields: ${unknown.join(', ')}`);
  }

  const source = normalizeCreatorResourceSelector(value.source);

  if (typeof value.targetItemId !== 'string' || !STABLE_ID_REGEX.test(value.targetItemId)) {
    throw new CreatorContractError('TARGET_ITEM_INVALID', 'Invalid targetItemId');
  }

  if (
    !Array.isArray(value.outcomeIds) ||
    value.outcomeIds.length === 0 ||
    value.outcomeIds.length > 50 ||
    value.outcomeIds.some((id) => typeof id !== 'string' || !STABLE_ID_REGEX.test(id)) ||
    new Set(value.outcomeIds).size !== value.outcomeIds.length
  ) {
    throw new CreatorContractError('OUTCOME_IDS_INVALID', 'Invalid outcomeIds');
  }

  const context = typeof value.context === 'string' ? value.context.trim() : '';
  if (context.length < 5 || context.length > 1000) {
    throw new CreatorContractError('CONTEXT_INVALID', 'Context must be between 5 and 1000 characters');
  }

  let additionalValue: string | undefined = undefined;
  if (value.additionalValue !== undefined && value.additionalValue !== null) {
    if (typeof value.additionalValue !== 'string' || value.additionalValue.trim().length < 5 || value.additionalValue.trim().length > 2000) {
      throw new CreatorContractError('ADDITIONAL_VALUE_INVALID', 'Additional value must be between 5 and 2000 characters');
    }
    additionalValue = value.additionalValue.trim();
  }

  const rightsBasis = typeof value.rightsBasis === 'string' ? value.rightsBasis.trim() : '';
  if (rightsBasis.length < 5 || rightsBasis.length > 2000) {
    throw new CreatorContractError('RIGHTS_BASIS_INVALID', 'Rights basis must be between 5 and 2000 characters');
  }

  let expectedCatalogRevision: number | undefined = undefined;
  if (value.expectedCatalogRevision !== undefined && value.expectedCatalogRevision !== null) {
    if (typeof value.expectedCatalogRevision !== 'number' || !Number.isSafeInteger(value.expectedCatalogRevision) || value.expectedCatalogRevision < 0) {
      throw new CreatorContractError('MAPPING_INPUT_INVALID', 'Invalid expectedCatalogRevision');
    }
    expectedCatalogRevision = value.expectedCatalogRevision;
  }

  return {
    source,
    targetItemId: value.targetItemId,
    outcomeIds: value.outcomeIds,
    context,
    additionalValue,
    rightsBasis,
    ...(expectedCatalogRevision !== undefined ? { expectedCatalogRevision } : {}),
  };
}

export function validatePersonalResourceSelections(
  selections: unknown,
  validPlacementIds?: Set<string>
): Array<{ path: string; reason: string }> {
  const errors: Array<{ path: string; reason: string }> = [];
  if (!Array.isArray(selections)) {
    errors.push({ path: 'resourceSelections', reason: 'EXPECTED_ARRAY' });
    return errors;
  }
  if (selections.length > 200) {
    errors.push({ path: 'resourceSelections', reason: 'LIMIT_EXCEEDED' });
  }

  const seenIds = new Set<string>();
  const countsPerPlacement = new Map<string, number>();
  const seenPlacementSourceKeys = new Set<string>();

  selections.forEach((sel, i) => {
    const path = `resourceSelections[${i}]`;
    if (!record(sel)) {
      errors.push({ path, reason: 'INVALID_SELECTION' });
      return;
    }
    const keys = Object.keys(sel);
    if (!['id', 'placementId', 'resourceId', 'courseId', 'selector'].every((k) => keys.includes(k)) || keys.length > 5) {
      errors.push({ path, reason: 'INVALID_FIELDS' });
      return;
    }
    if (typeof sel.id !== 'string' || !sel.id.trim() || sel.id.length > 120) {
      errors.push({ path: `${path}.id`, reason: 'INVALID_ID' });
    } else {
      if (seenIds.has(sel.id)) {
        errors.push({ path: `${path}.id`, reason: 'DUPLICATE_ID' });
      }
      seenIds.add(sel.id);
    }

    if (typeof sel.placementId !== 'string' || (validPlacementIds && !validPlacementIds.has(sel.placementId))) {
      errors.push({ path: `${path}.placementId`, reason: 'UNKNOWN_PLACEMENT' });
    } else {
      const count = (countsPerPlacement.get(sel.placementId) ?? 0) + 1;
      countsPerPlacement.set(sel.placementId, count);
      if (count > 20) {
        errors.push({ path: `${path}.placementId`, reason: 'PLACEMENT_LIMIT_EXCEEDED' });
      }
    }

    if (typeof sel.resourceId !== 'string' || !STABLE_ID_REGEX.test(sel.resourceId)) {
      errors.push({ path: `${path}.resourceId`, reason: 'INVALID_RESOURCE_ID' });
    }

    if (typeof sel.courseId !== 'string' || !UUID_REGEX.test(sel.courseId)) {
      errors.push({ path: `${path}.courseId`, reason: 'INVALID_COURSE_ID' });
    }

    try {
      const selector = normalizeCreatorResourceSelector(sel.selector);
      const sKey = creatorSelectorKey(selector);
      const pair = `${sel.placementId}:${sKey}`;
      if (seenPlacementSourceKeys.has(pair)) {
        errors.push({ path, reason: 'DUPLICATE_PLACEMENT_RESOURCE' });
      }
      seenPlacementSourceKeys.add(pair);
    } catch {
      errors.push({ path: `${path}.selector`, reason: 'INVALID_SELECTOR' });
    }
  });

  return errors;
}
export type CreatorResourceKind = 'COURSE' | 'SKILL' | 'CONTENT';

export const CreatorResourceKindSchema = {
  parse(value: unknown): CreatorResourceKind {
    if (value === 'COURSE' || value === 'SKILL' || value === 'CONTENT') return value;
    throw new CreatorContractError('CREATOR_RESOURCE_KIND_INVALID');
  },
};

export type CreatorSkillImportCommand = {
  commandId: string;
  expectedRevision: number;
  replaceExisting: boolean;
} & (
  | { sourceKind?: 'SKILL'; sourceSkillId: string; sourceVersionId: string }
  | { sourceKind: 'CONTENT'; sourceContentId: string; expectedSourceRevision: number }
);

export const CreatorSkillImportCommandSchema = {
  parse(value: unknown): CreatorSkillImportCommand {
    if (!record(value)) throw new CreatorContractError('SKILL_IMPORT_COMMAND_INVALID');
    const allowed = ['commandId', 'expectedRevision', 'sourceKind', 'sourceSkillId', 'sourceVersionId', 'sourceContentId', 'expectedSourceRevision', 'replaceExisting'];
    if (Object.keys(value).some((key) => !allowed.includes(key))) throw new CreatorContractError('SKILL_IMPORT_COMMAND_INVALID');
    if (typeof value.commandId !== 'string' || !UUID_REGEX.test(value.commandId)
      || typeof value.expectedRevision !== 'number' || !Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 0
      || (value.replaceExisting !== undefined && typeof value.replaceExisting !== 'boolean')) {
      throw new CreatorContractError('SKILL_IMPORT_COMMAND_INVALID');
    }
    const base = {
      commandId: value.commandId,
      expectedRevision: value.expectedRevision,
      replaceExisting: value.replaceExisting === true,
    };
    if (value.sourceKind === 'CONTENT'
      && typeof value.sourceContentId === 'string' && !!value.sourceContentId.trim() && value.sourceContentId.length <= 100
      && typeof value.expectedSourceRevision === 'number' && Number.isSafeInteger(value.expectedSourceRevision) && value.expectedSourceRevision >= 0
      && value.sourceSkillId === undefined && value.sourceVersionId === undefined) {
      return { ...base, sourceKind: 'CONTENT', sourceContentId: value.sourceContentId, expectedSourceRevision: value.expectedSourceRevision };
    }
    if ((value.sourceKind === undefined || value.sourceKind === 'SKILL')
      && typeof value.sourceSkillId === 'string' && !!value.sourceSkillId.trim() && value.sourceSkillId.length <= 100
      && typeof value.sourceVersionId === 'string' && !!value.sourceVersionId.trim() && value.sourceVersionId.length <= 100
      && value.sourceContentId === undefined && value.expectedSourceRevision === undefined) {
      return { ...base, sourceKind: 'SKILL', sourceSkillId: value.sourceSkillId, sourceVersionId: value.sourceVersionId };
    }
    throw new CreatorContractError('SKILL_IMPORT_COMMAND_INVALID');
  },
};

export interface CreatorSkillCompositionEntry {
  sourceKind?: 'SKILL' | 'CONTENT';
  sourceSkillId: string;
  sourceSkillTitle: string;
  sourceVersionId: string;
  sourceVersionNumber: number;
  sourceDraftRevision?: number;
  sourceFingerprint: string;
  sourceContentDocument?: import('./creator-content.js').CreatorContentDocument;
  targetSectionKeys: string[];
  targetLessonKeys: string[];
}

export interface CreatorSkillComposition {
  schemaVersion: 1;
  imports: CreatorSkillCompositionEntry[];
}

function isCreatorSkillCompositionEntry(value: unknown): value is CreatorSkillCompositionEntry {
  if (!record(value)) return false;
  const isContent = value.sourceKind === 'CONTENT';
  if (value.sourceKind !== undefined && value.sourceKind !== 'SKILL' && !isContent) return false;
  if (isContent && (!Number.isSafeInteger(value.sourceDraftRevision) || Number(value.sourceDraftRevision) < 0
    || !CreatorContentDocumentSchema.safeParse(value.sourceContentDocument).success)) return false;
  return typeof value.sourceSkillId === 'string' && value.sourceSkillId.length > 0 && value.sourceSkillId.length <= 100
    && typeof value.sourceSkillTitle === 'string' && value.sourceSkillTitle.trim().length > 0 && value.sourceSkillTitle.length <= 160
    && typeof value.sourceVersionId === 'string' && value.sourceVersionId.length > 0 && value.sourceVersionId.length <= 100
    && typeof value.sourceVersionNumber === 'number' && Number.isSafeInteger(value.sourceVersionNumber) && value.sourceVersionNumber > 0
    && typeof value.sourceFingerprint === 'string' && value.sourceFingerprint.length > 0 && value.sourceFingerprint.length <= 128
    && Array.isArray(value.targetSectionKeys) && value.targetSectionKeys.length > 0 && value.targetSectionKeys.length <= 100
    && value.targetSectionKeys.every((key) => typeof key === 'string' && key.length > 0 && key.length <= 100)
    && Array.isArray(value.targetLessonKeys) && value.targetLessonKeys.length > 0 && value.targetLessonKeys.length <= 1000
    && value.targetLessonKeys.every((key) => typeof key === 'string' && key.length > 0 && key.length <= 100);
}

export const CreatorSkillCompositionSchema = {
  parse(value: unknown): CreatorSkillComposition {
    const result = this.safeParse(value);
    if (!result.success) throw new CreatorContractError('SKILL_COMPOSITION_INVALID');
    return result.data;
  },
  safeParse(value: unknown): { success: true; data: CreatorSkillComposition } | { success: false } {
    if (!record(value) || Object.keys(value).some((key) => !['schemaVersion', 'imports'].includes(key))
      || value.schemaVersion !== 1 || !Array.isArray(value.imports) || value.imports.length > 100
      || !value.imports.every(isCreatorSkillCompositionEntry)
      || new Set(value.imports.map((entry) => (entry as CreatorSkillCompositionEntry).sourceSkillId)).size !== value.imports.length) {
      return { success: false };
    }
    return { success: true, data: value as unknown as CreatorSkillComposition };
  },
};

export interface CreatorSkillImportResult extends Record<string, unknown> {
  courseId: string;
  draftRevision: number;
  sourceSkillId: string;
  sourceVersionId: string;
  importedLessonCount: number;
  sections: Array<{
    id: string;
    title: string;
    order: number;
    lessons: Array<{
      id: string;
      title: string;
      order: number;
      duration: number;
      sourceType: 'UPLOAD' | 'YOUTUBE';
      videoUrl: string | null;
      mediaAssetId: string | null;
      content: string | null;
      isFree: boolean;
    }>;
  }>;
}
