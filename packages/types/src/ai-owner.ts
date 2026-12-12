import { z } from 'zod';
import {
  agentReadCursorV1Schema, companionReadCallsV1Schema,
} from './companion-read-contract.js';
export {
  agentOwnedRoadmapDetailArgsV1Schema, agentOwnedRoadmapReadArgsV1Schema,
  agentOwnedRoadmapReadQueryV1Schema, agentPublicRoadmapDetailArgsV1Schema, agentPublicRoadmapReadArgsV1Schema,
  agentPublicRoadmapReadQueryV1Schema, agentRoadmapDetailArgsV1Schema, agentRoadmapDetailQueryV1Schema,
  agentRoadmapReadQueryV1Schema, agentReadCursorV1Schema, companionReadCallV1Schema, companionReadCallsV1Schema,
} from './companion-read-contract.js';
export type {
  AgentOwnedRoadmapDetailArgsV1, AgentOwnedRoadmapReadArgsV1, AgentOwnedRoadmapReadQueryV1,
  AgentPublicRoadmapDetailArgsV1, AgentPublicRoadmapReadArgsV1, AgentPublicRoadmapReadQueryV1,
  AgentRoadmapDetailArgsV1, AgentRoadmapDetailQueryV1, AgentRoadmapReadQueryV1, CompanionReadCallV1, CompanionReadCallsV1,
} from './companion-read-contract.js';
import { validatePersonalRoadmapDocument } from './personal-roadmap.js';
import { companionContextRefsSchema, companionGenerationInputSchema, companionReadEntityRefV1Schema,
  companionOwnedRoadmapReadSummaryV1Schema, companionPublicRoadmapReadSummaryV1Schema, companionReadAnswerV1Schema,
  companionRoadmapReadSummaryV1Schema, resolvedCompanionContextSchema } from './learning-companion.js';
import { validateRoadmapDataset, type RoadmapDataset } from './roadmap.js';
import { OWNER_ITEM_ACTION_MAX_PLACEMENTS, ownerComposedRoadmapGroupV3Schema, ownerComposedRoadmapItemV3Schema,
  ownerComposedRoadmapRecipeV3BaseSchema, ownerEditRecipeV1Schema, ownerItemActionV2Schema,
  ownerRoadmapActionOperationSchema, ownerStructureEditChangeV3Schema, ownerStructureEditRecipeV3BaseSchema,
  ownerStructureEditRecipeV3Schema, validateComposedRoadmapRecipeV3Fields } from './owner-edit.js';
export { OWNER_ITEM_ACTION_MAX_PLACEMENTS, ownerComposedRoadmapGroupV3Schema, ownerComposedRoadmapInputV3Schema,
  ownerComposedRoadmapItemV3Schema, ownerComposedRoadmapRecipeV3BaseSchema, ownerEditOperationV1Schema,
  ownerEditRecipeInputV1Schema, ownerEditRecipeV1Schema, ownerItemActionInputV2Schema, ownerItemActionV2Schema,
  ownerRoadmapActionOperationSchema, ownerStructureEditChangeV3Schema, ownerStructureEditInputV3Schema,
  ownerStructureEditRecipeV3Schema, validateComposedRoadmapRecipeV3Fields, validateStructureEditChanges } from './owner-edit.js';
import { validateStructureEditChanges } from './owner-edit.js';
export type { OwnerComposedRoadmapInputV3, OwnerEditOperationV1, OwnerEditRecipeInputV1, OwnerEditRecipeV1,
  OwnerItemActionInputV2, OwnerItemActionV2, OwnerRoadmapActionOperation, OwnerStructureEditChangeV3,
  OwnerStructureEditInputV3, OwnerStructureEditRecipeV3 } from './owner-edit.js';

const uuid = z.string().uuid();
export const authUserIdSchema = z.string().min(1).max(120);
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const revision = z.number().int().min(1).max(2_147_483_647);
const epoch = revision;
const catalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
const boundedLabel = z.string().trim().min(1).max(200);
const isoDateTime = z.string().datetime({ offset: true });
const consentSchema = z.object({ termsVersion: boundedLabel, profileVersion: boundedLabel, accepted: z.literal(true) }).strict();

const careerSkillSelectionSchema = z.object({
  id: catalogId,
  label: z.string().min(1).max(200).refine((value) => value.trim() === value && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)),
  priority: z.enum(['MUST', 'NICE', 'UNSPECIFIED']),
  catalogRef: z.object({ kind: z.enum(['ROADMAP', 'ITEM']), id: catalogId }).strict().optional(),
}).strict();
const skillsRecipeSchema = z.object({
  commandId: uuid,
  title: boundedLabel,
  mode: z.literal('SKILLS'),
  skills: z.array(careerSkillSelectionSchema).min(1).max(3).refine((skills) => new Set(skills.map((skill) => skill.id)).size === skills.length, 'Skill IDs must be unique'),
  excludedCanonicalItemIds: z.array(catalogId).max(100).optional(),
  sourceFingerprint: hash,
}).strict();
const addSkillRecipeSchema = z.object({
  commandId: uuid,
  mode: z.literal('ADD_SKILL'),
  planId: uuid,
  expectedRevision: revision,
  skillRoadmapId: catalogId,
}).strict();
const archiveRecipeSchema = z.object({
  commandId: uuid,
  mode: z.literal('ARCHIVE'),
  planId: uuid,
  expectedRevision: revision,
}).strict();
export const ownerComposedRoadmapRecipeV3Schema = ownerComposedRoadmapRecipeV3BaseSchema.superRefine(validateComposedRoadmapRecipeV3Fields);
export type OwnerComposedRoadmapRecipeV3 = z.infer<typeof ownerComposedRoadmapRecipeV3Schema>;

/** Deterministic canonical payload hashed for COMPOSED_ROADMAP `sourceFingerprint` across Learning and AI. */
export function composedRoadmapSourcePayloadV3(
  dataset: RoadmapDataset,
  items: ReadonlyArray<Pick<z.infer<typeof ownerComposedRoadmapItemV3Schema>, 'itemId' | 'sourceRoadmapId' | 'sourcePlacementId'>>,
) {
  const publicRoadmaps = new Map(
    dataset.roadmaps
      .filter((roadmap) => roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')
      .map((roadmap) => [roadmap.id, roadmap]),
  );
  const itemsById = new Map(dataset.items.map((item) => [item.id, item]));
  const sortedRefs = [...items].sort((left, right) => left.itemId.localeCompare(right.itemId));
  return {
    kind: 'COMPOSED_ROADMAP_SOURCE_V3' as const,
    items: sortedRefs.map((ref) => {
      const roadmap = publicRoadmaps.get(ref.sourceRoadmapId);
      const placement = roadmap?.placements.find(
        (candidate) => candidate.id === ref.sourcePlacementId && candidate.itemId === ref.itemId,
      );
      const item = itemsById.get(ref.itemId);
      if (!roadmap || !placement || !item) {
        throw new TypeError(`Unavailable canonical composed source ref: ${ref.itemId}`);
      }
      const placementsById = new Map(roadmap.placements.map((candidate) => [candidate.id, candidate]));
      const prerequisites = roadmap.relations
        .filter((relation) => relation.type === 'PREREQUISITE' && relation.toPlacementId === placement.id)
        .map((relation) => ({
          itemId: placementsById.get(relation.fromPlacementId)?.itemId ?? '',
          reason: relation.reason,
        }))
        .sort((left, right) => left.itemId.localeCompare(right.itemId));
      return {
        itemId: ref.itemId,
        itemTitle: item.title,
        sourceRoadmapId: roadmap.id,
        roadmapStatus: roadmap.status,
        sourcePlacementId: placement.id,
        choiceMembership: placement.choiceMembership ?? null,
        branchId: placement.branchId ?? null,
        prerequisites,
      };
    }),
  };
}

export const ownerRecipeSchema = z.discriminatedUnion('mode', [
  skillsRecipeSchema,
  addSkillRecipeSchema,
  archiveRecipeSchema,
  ownerComposedRoadmapRecipeV3BaseSchema,
  ownerStructureEditRecipeV3BaseSchema,
  ...ownerEditRecipeV1Schema.options,
  ...ownerItemActionV2Schema.options,
]).superRefine((recipe, ctx) => {
  if (recipe.mode === 'COMPOSED_ROADMAP') {
    validateComposedRoadmapRecipeV3Fields(recipe, ctx);
  } else if (recipe.mode === 'EDIT_COMPOSED_STRUCTURE') {
    validateStructureEditChanges(recipe.changes, ctx);
  }
});
export type OwnerRecipe = z.infer<typeof ownerRecipeSchema>;

const ownerAdmissionRequestBaseSchema = z.discriminatedUnion('kind', [
  z.object({
    taskId: uuid, requestId: uuid, requestHash: hash, kind: z.literal('GOAL_TO_SKILLS'),
    consent: consentSchema, profileVersion: boundedLabel,
    selectedSkillRoadmapIds: z.array(catalogId).min(1).max(3).refine(ids => new Set(ids).size === ids.length).optional(),
    nativeOperation: z.enum(['CREATE', 'APPEND']).optional(), targetPlanId: uuid.optional(),
  }).strict(),
  z.object({ taskId: uuid, requestId: uuid, requestHash: hash, kind: z.literal('EDIT_OWNED_ROADMAP'),
    operations: z.array(ownerRoadmapActionOperationSchema).min(1).max(4).refine((operations) => new Set(operations).size === operations.length),
    consent: consentSchema, profileVersion: boundedLabel }).strict(),
  z.object({ taskId: uuid, requestId: uuid, requestHash: hash, kind: z.literal('ARCHIVE_CREATED_PLAN'), sourceTaskId: uuid }).strict(),
]);
export const ownerAdmissionRequestSchema = ownerAdmissionRequestBaseSchema.superRefine((value, context) => {
  if ((value.kind === 'GOAL_TO_SKILLS' || value.kind === 'EDIT_OWNED_ROADMAP') && value.consent.profileVersion !== value.profileVersion) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['profileVersion'], message: 'Profile version must match accepted consent' });
  }
  if (value.kind === 'GOAL_TO_SKILLS') {
    const nativeOperation = value.nativeOperation ?? 'CREATE';
    if ((nativeOperation === 'APPEND') !== Boolean(value.targetPlanId)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['targetPlanId'], message: 'APPEND requires its exact target plan' });
    }
  }
});
export type OwnerAdmissionRequest = z.infer<typeof ownerAdmissionRequestSchema>;

export const ownerAdmissionSchema = z.object({
  taskId: uuid, requestId: uuid, status: z.literal('QUEUED'), controlEpoch: epoch, expiresAt: isoDateTime, replayed: z.boolean(),
  operations: z.array(ownerRoadmapActionOperationSchema).min(1).max(4).optional(),
  nativeOperation: z.enum(['CREATE', 'APPEND']).optional(), targetPlanId: uuid.optional(),
}).strict();
export type OwnerAdmission = z.infer<typeof ownerAdmissionSchema>;

export const ownerPrepareRequestSchema = z.object({
  taskId: uuid, operationId: uuid, proposalRevision: revision, expectedControlEpoch: epoch, recipe: ownerRecipeSchema,
}).strict();
export type OwnerPrepareRequest = z.infer<typeof ownerPrepareRequestSchema>;

const careerOutcomeSchema = z.object({
  skillId: catalogId, label: boundedLabel, priority: z.enum(['MUST', 'NICE', 'UNSPECIFIED']),
  status: z.enum(['FULL_ROADMAP', 'ITEM_ONLY', 'UNSUPPORTED', 'AMBIGUOUS']),
  roadmapId: catalogId.optional(), itemIds: z.array(catalogId).max(500), reason: boundedLabel,
}).strict();
export const ownerItemPruningSchema = z.object({ removedItems: z.array(z.object({ itemId: catalogId, title: boundedLabel,
  reason: z.literal('EXCLUDED_BY_REQUEST') }).strict()).max(100) }).strict();
export type OwnerItemPruning = z.infer<typeof ownerItemPruningSchema>;

const skillsPreviewSchema = z.object({
  kind: z.literal('SKILLS'), title: boundedLabel,
  document: z.unknown().refine((value) => validatePersonalRoadmapDocument(value).errors.length === 0),
  publicSources: z.object({ roadmapIds: z.array(catalogId).max(100), itemIds: z.array(catalogId).max(1500) }).strict(),
  impacts: z.array(careerOutcomeSchema).max(100), gaps: z.array(careerOutcomeSchema).max(100),
  itemPruning: ownerItemPruningSchema.optional(),
}).strict();
const addSkillPreviewSchema = z.object({
  kind: z.literal('ADD_SKILL'), planId: uuid, title: boundedLabel, revision,
  skillRoadmapId: catalogId, skillTitle: boundedLabel,
  addedItems: z.array(z.object({ itemId: catalogId, title: boundedLabel, groupTitle: boundedLabel }).strict()).min(1).max(500),
  skippedExistingCount: z.number().int().min(0).max(500),
}).strict();
const archivePreviewSchema = z.object({
  kind: z.literal('ARCHIVE'), planId: uuid, title: boundedLabel, status: z.enum(['ACTIVE', 'ARCHIVED']), revision,
  changesSinceCreate: z.object({ documentChanged: z.boolean(), localStateChanged: z.boolean(), learningProgressChanged: z.boolean(), titleChanged: z.boolean() }).strict(),
}).strict();
const editPlacementV1Schema = z.object({ placementId: z.string().min(1).max(160), itemId: catalogId, groupId: z.string().min(1).max(160),
  order: z.number().int().min(0), importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']), contextLength: z.number().int().min(0).max(5000) }).strict();
const editOrderRowV1Schema = z.object({ placementId: z.string().min(1).max(160), order: z.number().int().min(0) }).strict();
const editRoadmapPreviewV1Schema = z.object({ kind: z.literal('EDIT_OWNED_ROADMAP'), planId: uuid, title: boundedLabel, status: z.literal('ACTIVE'), revision,
  operation: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('REMOVE_PLACEMENTS'), noOp: z.literal(false), removedPlacements: z.array(editPlacementV1Schema).min(1).max(20),
      removedRelations: z.array(z.object({ id: z.string().min(1).max(160), type: z.enum(['PREREQUISITE', 'RECOMMENDED_BEFORE']),
        fromPlacementId: z.string().min(1).max(160), toPlacementId: z.string().min(1).max(160) }).strict()).max(2000),
      removedChoiceCandidates: z.array(z.object({ choiceSetId: z.string().min(1).max(160), candidateId: z.string().min(1).max(160) }).strict()).max(20),
      archivedResourceSelections: z.array(z.object({ selectionId: z.string().min(1).max(160), placementId: z.string().min(1).max(160),
        resourceId: z.string().min(1).max(160) }).strict()).max(2000),
      orderChanges: z.array(z.object({ placementId: z.string().min(1).max(160), beforeOrder: z.number().int().min(0), afterOrder: z.number().int().min(0) }).strict()).max(500),
      learningRetention: z.object({ contextNotesRetained: z.number().int().min(0).max(20), existingNotesRetained: z.number().int().min(0).max(20),
        cursorWillBeFiltered: z.boolean(), skippedPlacementsWillBeFiltered: z.number().int().min(0).max(20),
        selectedChoicesWillBeFiltered: z.number().int().min(0).max(50), globalCanonicalProgressPreserved: z.literal(true) }).strict() }).strict(),
    z.object({ kind: z.literal('RENAME_TITLE'), noOp: z.boolean(), beforeTitle: boundedLabel, afterTitle: boundedLabel }).strict(),
    z.object({ kind: z.literal('REORDER_PLACEMENTS'), noOp: z.boolean(), groupId: z.string().min(1).max(160),
      before: z.array(editOrderRowV1Schema).min(1).max(500), after: z.array(editOrderRowV1Schema).min(1).max(500) }).strict(),
    z.object({ kind: z.literal('ITEM_ADD'), noOp: z.literal(false), addedPlacement: z.object({ placementId: z.string().min(1).max(160),
      itemId: catalogId, groupId: z.string().min(1).max(160), order: z.number().int().min(0), importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']),
      context: z.string().max(5000) }).strict() }).strict(),
    z.object({ kind: z.literal('ITEM_REMOVE'), noOp: z.literal(false), removedPlacements: z.array(z.object({ placementId: z.string().min(1).max(160),
      itemId: catalogId.optional(), private: z.boolean(), groupId: z.string().min(1).max(160), order: z.number().int().min(0),
      importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']), contextLength: z.number().int().min(0).max(5000) }).strict())
      .min(1).max(OWNER_ITEM_ACTION_MAX_PLACEMENTS),
      removedRelations: z.array(z.object({ id: z.string().min(1).max(160), type: z.enum(['PREREQUISITE', 'RECOMMENDED_BEFORE']),
        fromPlacementId: z.string().min(1).max(160), toPlacementId: z.string().min(1).max(160) }).strict()).max(2000),
      removedChoiceCandidates: z.array(z.object({ choiceSetId: z.string().min(1).max(160), candidateId: z.string().min(1).max(160) }).strict()).max(20),
      archivedResourceSelections: z.array(z.object({ selectionId: z.string().min(1).max(160), placementId: z.string().min(1).max(160),
        resourceId: z.string().min(1).max(160) }).strict()).max(2000),
      orderChanges: z.array(z.object({ placementId: z.string().min(1).max(160), beforeOrder: z.number().int().min(0), afterOrder: z.number().int().min(0) }).strict()).max(500),
      learningRetention: z.object({ contextNotesRetained: z.number().int().min(0).max(20), existingNotesRetained: z.number().int().min(0).max(20),
        cursorWillBeFiltered: z.boolean(), skippedPlacementsWillBeFiltered: z.number().int().min(0).max(20),
        selectedChoicesWillBeFiltered: z.number().int().min(0).max(50), globalCanonicalProgressPreserved: z.literal(true) }).strict() }).strict(),
    z.object({ kind: z.literal('ITEM_UPDATE'), noOp: z.boolean(), placementId: z.string().min(1).max(160), importanceChanged: z.boolean(), contextChanged: z.boolean(),
      before: z.object({ importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']), contextLength: z.number().int().min(0).max(5000),
        privateTitleChanged: z.boolean(), privateDescriptionLength: z.number().int().min(0).max(5000) }).strict(),
      after: z.object({ importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']), contextLength: z.number().int().min(0).max(5000),
        privateTitleChanged: z.boolean(), privateDescriptionLength: z.number().int().min(0).max(5000), context: z.string().max(5000).optional(),
        privateTitle: boundedLabel.optional(), privateDescription: z.string().max(5000).optional() }).strict() }).strict(),
    z.object({ kind: z.literal('ITEM_REORDER'), noOp: z.boolean(), groupId: z.string().min(1).max(160),
      before: z.array(editOrderRowV1Schema).min(1).max(OWNER_ITEM_ACTION_MAX_PLACEMENTS),
      after: z.array(editOrderRowV1Schema).min(1).max(OWNER_ITEM_ACTION_MAX_PLACEMENTS) }).strict(),
  ]) }).strict();
const composedRoadmapPreviewSchema = z.object({
  kind: z.literal('COMPOSED_ROADMAP'),
  title: boundedLabel,
  document: z.unknown().refine((value) => validatePersonalRoadmapDocument(value).errors.length === 0),
  publicSources: z.object({ roadmapIds: z.array(catalogId).max(100), itemIds: z.array(catalogId).max(1500) }).strict(),
  warnings: z.array(z.object({
    code: boundedLabel,
    reason: boundedLabel,
    placementId: z.string().max(160).optional(),
    relatedId: z.string().max(160).optional(),
  }).strict()).max(100),
  coverage: z.object({
    requestedItems: z.number().int().min(1).max(60),
    includedItems: z.number().int().min(1).max(60),
    sourceRoadmapCount: z.number().int().min(1).max(100),
    preservedRelations: z.number().int().min(0).max(500),
  }).strict(),
}).strict();

const editComposedStructurePreviewSchema = z.object({
  kind: z.literal('EDIT_COMPOSED_STRUCTURE'),
  planId: uuid,
  title: boundedLabel,
  sourceRevision: revision,
  sourceDocumentHash: hash,
  resultingDocument: z.unknown().refine((value) => validatePersonalRoadmapDocument(value).errors.length === 0),
  resultingDocumentHash: hash,
  previewHash: hash,
  changes: z.array(ownerStructureEditChangeV3Schema).min(1).max(28),
  warnings: z.array(z.object({ code: boundedLabel, reason: boundedLabel }).strict()).max(50).optional(),
}).strict();

export const ownerPreparedProposalSchema = z.object({
  taskId: uuid, operationId: uuid, proposalRevision: revision, controlEpoch: epoch, commandId: uuid,
  sourceFingerprint: hash, recipeHash: hash, effectiveHash: hash, documentHash: hash, initStateHash: hash,
  expiresAt: isoDateTime, preview: z.discriminatedUnion('kind', [
    skillsPreviewSchema, addSkillPreviewSchema, archivePreviewSchema, editRoadmapPreviewV1Schema,
    composedRoadmapPreviewSchema, editComposedStructurePreviewSchema,
  ]),
}).strict();
export type OwnerPreparedProposal = z.infer<typeof ownerPreparedProposalSchema>;

export const ownerConfirmRequestSchema = z.object({
  taskId: uuid, requestId: uuid, expectedTaskRevision: revision, operationId: uuid, proposalRevision: revision,
  recipeHash: hash, effectiveHash: hash, controlEpoch: epoch,
}).strict();
export type OwnerConfirmRequest = z.infer<typeof ownerConfirmRequestSchema>;

export const ownerGrantAckSchema = z.object({
  taskId: uuid, requestId: uuid, operationId: uuid, proposalRevision: revision, controlEpoch: epoch,
  expiresAt: isoDateTime, replayed: z.boolean(),
}).strict();
export type OwnerGrantAck = z.infer<typeof ownerGrantAckSchema>;

export const ownerExecuteRequestSchema = z.object({
  taskId: uuid, commandId: uuid, operationId: uuid, proposalRevision: revision,
  recipeHash: hash, effectiveHash: hash, controlEpoch: epoch,
}).strict();
export type OwnerExecuteRequest = z.infer<typeof ownerExecuteRequestSchema>;

export const ownerWriterPermitSchema = z.object({
  taskId: uuid, writerGeneration: epoch, leaseToken: epoch, permitId: uuid, expiresAt: isoDateTime,
}).strict();
export type OwnerWriterPermit = z.infer<typeof ownerWriterPermitSchema>;

export const ownerWriterPermitActivationRequestSchema = z.object({
  taskId: uuid, requestId: uuid, writerGeneration: epoch, leaseToken: epoch, permitId: uuid, leaseExpiresAt: isoDateTime,
}).strict();
export type OwnerWriterPermitActivationRequest = z.infer<typeof ownerWriterPermitActivationRequestSchema>;

export const ownerWriterPermitRenewRequestSchema = z.object({
  taskId: uuid, requestId: uuid, writerGeneration: epoch, leaseToken: epoch, permitId: uuid, leaseExpiresAt: isoDateTime,
}).strict();
export type OwnerWriterPermitRenewRequest = z.infer<typeof ownerWriterPermitRenewRequestSchema>;

export const ownerWriterPermitRevokeRequestSchema = z.object({
  taskId: uuid, requestId: uuid, writerGeneration: epoch, leaseToken: epoch, permitId: uuid,
}).strict();
export type OwnerWriterPermitRevokeRequest = z.infer<typeof ownerWriterPermitRevokeRequestSchema>;

export const ownerWriterPermitAckSchema = z.object({
  taskId: uuid, requestId: uuid, status: z.enum(['ACTIVE', 'REVOKED']),
  writerGeneration: epoch, leaseToken: epoch, permitId: uuid, expiresAt: isoDateTime, replayed: z.boolean(),
}).strict();
export type OwnerWriterPermitAck = z.infer<typeof ownerWriterPermitAckSchema>;

export const ownerExecuteV2RequestSchema = ownerExecuteRequestSchema.extend({
  writerPermit: ownerWriterPermitSchema,
}).strict().superRefine((value, context) => {
  if (value.writerPermit.taskId !== value.taskId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['writerPermit', 'taskId'], message: 'Writer permit task must match command task' });
  }
});
export type OwnerExecuteV2Request = z.infer<typeof ownerExecuteV2RequestSchema>;

export const ownerReadbackOutcomeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('COMPLETE'), reason: boundedLabel, planId: uuid, committedRevision: revision, currentRevision: revision }).strict(),
  z.object({ kind: z.enum(['APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED']), reason: boundedLabel,
    planId: uuid, committedRevision: revision, currentRevision: revision }).strict(),
  z.object({ kind: z.enum(['APPLIED_UNVERIFIED', 'UNKNOWN', 'INTEGRITY_FAILURE']), reason: boundedLabel,
    planId: uuid.optional(), committedRevision: revision.optional(), currentRevision: revision.optional() }).strict(),
]);
export type OwnerReadbackOutcome = z.infer<typeof ownerReadbackOutcomeSchema>;
export const ownerReadbackResultSchema = ownerReadbackOutcomeSchema;
export type OwnerReadbackResult = OwnerReadbackOutcome;

export const ownerCommandAckSchema = z.object({
  planId: uuid, revision, progressRevision: z.number().int().min(0).max(2_147_483_647).optional(), commandId: uuid, replayed: z.boolean(),
  ownerEpoch: epoch, proofLocator: hash, readback: ownerReadbackOutcomeSchema.optional(),
}).strict();
export type OwnerCommandAck = z.infer<typeof ownerCommandAckSchema>;

export const ownerTaskLocatorSchema = z.object({ taskId: uuid, commandId: uuid }).strict();
export type OwnerTaskLocator = z.infer<typeof ownerTaskLocatorSchema>;

export const ownerReceiptResultSchema = z.object({
  status: z.enum(['COMMITTED', 'PENDING', 'REVOKED', 'UNKNOWN', 'NOT_FOUND']),
  commandId: uuid, ownerEpoch: epoch.optional(), proofLocator: hash.optional(), ack: ownerCommandAckSchema.optional(),
}).strict().superRefine((value, context) => {
  if (value.status === 'COMMITTED' && (!value.ownerEpoch || !value.proofLocator || !value.ack)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['ack'], message: 'Committed receipts require the native acknowledgement and proof locator' });
  }
  if (value.status === 'COMMITTED' && value.ack
    && (value.ack.commandId !== value.commandId || value.ack.ownerEpoch !== value.ownerEpoch || value.ack.proofLocator !== value.proofLocator)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['ack'], message: 'Receipt acknowledgement must match its original command and proof' });
  }
  if (value.status !== 'COMMITTED' && (value.ack !== undefined || value.proofLocator !== undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['ack'], message: 'Non-committed receipts cannot disclose a command acknowledgement' });
  }
});
export type OwnerReceiptResult = z.infer<typeof ownerReceiptResultSchema>;

export const ownerRecoveryEvidenceSchema = z.object({
  receipt: ownerReceiptResultSchema,
  readback: ownerReadbackOutcomeSchema,
}).strict();
export type OwnerRecoveryEvidence = z.infer<typeof ownerRecoveryEvidenceSchema>;

export const ownerDispatchResolutionRequestSchema = ownerExecuteV2RequestSchema;
export type OwnerDispatchResolutionRequest = OwnerExecuteV2Request;

const ownerFenceVersionSchema = z.object({ writerGeneration: epoch, leaseToken: epoch }).strict();
export const ownerDispatchResolutionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('COMMITTED'), commandId: uuid, evidence: ownerRecoveryEvidenceSchema }).strict(),
  z.object({ kind: z.literal('NO_EFFECT_FENCED'), taskId: uuid, commandId: uuid,
    expectedWriterPermit: ownerWriterPermitSchema, fencedThrough: ownerFenceVersionSchema }).strict(),
  z.object({ kind: z.literal('UNRESOLVED'), taskId: uuid, commandId: uuid }).strict(),
]).superRefine((value, context) => {
  if (value.kind === 'COMMITTED') {
    if (value.evidence.receipt.status !== 'COMMITTED' || value.evidence.receipt.commandId !== value.commandId) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['evidence', 'receipt'], message: 'Committed resolution requires the original committed receipt' });
    }
  } else if (value.kind === 'NO_EFFECT_FENCED') {
    const permit = value.expectedWriterPermit;
    if (permit.taskId !== value.taskId) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedWriterPermit', 'taskId'], message: 'Fenced permit task must match command task' });
    }
    const fenceIsNewer = value.fencedThrough.writerGeneration > permit.writerGeneration
      || value.fencedThrough.writerGeneration === permit.writerGeneration && value.fencedThrough.leaseToken >= permit.leaseToken;
    if (!fenceIsNewer) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['fencedThrough'], message: 'Fence must block the expected writer identity' });
    }
  }
});
export type OwnerDispatchResolution = z.infer<typeof ownerDispatchResolutionSchema>;

export const ownerInvalidateRequestSchema = z.object({
  taskId: uuid, requestId: uuid, expectedTaskRevision: revision,
  operationId: uuid.optional(), proposalRevision: revision.optional(),
  action: z.enum(['FEEDBACK', 'CANCEL', 'NEW_PROPOSAL']), controlEpoch: epoch,
}).strict().superRefine((value, context) => {
  if ((value.operationId === undefined) !== (value.proposalRevision === undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['proposalRevision'], message: 'Operation and proposal revision must be supplied together' });
  }
});
export type OwnerInvalidateRequest = z.infer<typeof ownerInvalidateRequestSchema>;

export const ownerControlAckSchema = z.object({
  taskId: uuid, requestId: uuid, action: z.enum(['FEEDBACK', 'CANCEL', 'NEW_PROPOSAL']),
  status: z.enum(['INVALIDATED', 'CANCELLED', 'COMMITTED']), expectedTaskRevision: revision, controlEpoch: epoch, replayed: z.boolean(),
}).strict();
export type OwnerControlAck = z.infer<typeof ownerControlAckSchema>;

export const ownerResolveContextRequestSchema = z.object({
  actorId: authUserIdSchema, refs: companionContextRefsSchema
    .refine((refs) => new Set(refs.map((ref) => JSON.stringify(ref))).size === refs.length, 'Context references must be unique'),
  includeLearningEvidence: z.boolean().optional(),
}).strict();
export type OwnerResolveContextRequest = z.infer<typeof ownerResolveContextRequestSchema>;
export const ownerResolveContextResultSchema = z.object({ contexts: z.array(resolvedCompanionContextSchema).max(5) }).strict();
export type OwnerResolveContextResult = z.infer<typeof ownerResolveContextResultSchema>;

export const agentPublicRoadmapSnapshotSchema = z.object({
  dataset: z.unknown().refine((value) => validateRoadmapDataset(value).length === 0), fingerprint: hash,
}).strict();
export interface AgentPublicRoadmapSnapshot { dataset: RoadmapDataset; fingerprint: string }

const agentReadRevisionOrFingerprint = z.union([revision, hash]);

export const agentRoadmapEntityRefV1Schema = companionReadEntityRefV1Schema;
export type AgentRoadmapEntityRefV1 = z.infer<typeof agentRoadmapEntityRefV1Schema>;

export const agentRoadmapReadSummaryV1Schema = companionRoadmapReadSummaryV1Schema;
export type AgentRoadmapReadSummaryV1 = z.infer<typeof agentRoadmapReadSummaryV1Schema>;

const detailRelationV1Schema = z.object({
  id: z.string().min(1).max(160), type: z.enum(['PREREQUISITE', 'RECOMMENDED_BEFORE']),
  fromPlacementId: z.string().min(1).max(160), toPlacementId: z.string().min(1).max(160),
}).strict();
const detailExampleV1Schema = z.object({
  title: z.string().trim().min(1).max(200),
  language: z.string().trim().min(1).max(40).optional(),
  explanation: z.string().max(600).optional(),
}).strict();
export const agentRoadmapReadDetailRowV1Schema = z.object({
  placementId: z.string().min(1).max(160),
  group: z.object({ id: z.string().min(1).max(160), title: z.string().trim().min(1).max(200),
    order: z.number().int().min(0), parentId: z.string().min(1).max(160).optional() }).strict(),
  itemRef: z.object({ kind: z.literal('ITEM'), id: catalogId }).strict(),
  itemTitle: z.string().trim().min(1).max(200), itemSummary: z.string().max(4_000),
  order: z.number().int().min(0), importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']),
  branchId: z.string().min(1).max(160).optional(),
  choiceMembership: z.object({ choiceSetId: z.string().min(1).max(160), candidateId: z.string().min(1).max(160) }).strict().optional(),
  relations: z.array(detailRelationV1Schema).max(500),
  itemExamples: z.array(detailExampleV1Schema).max(5).optional(),
}).strict();
export type AgentRoadmapReadDetailRowV1 = z.infer<typeof agentRoadmapReadDetailRowV1Schema>;

export const agentReadExportDispositionV1Schema = z.enum(['GENERAL', 'OWNER_SCOPED_READ', 'LOCAL_ONLY']);
export const agentReadProvenanceV1Schema = z.object({
  owner: z.enum(['COURSE', 'LEARNING']),
  entityRefs: z.array(agentRoadmapEntityRefV1Schema).max(100),
  revisionOrFingerprint: agentReadRevisionOrFingerprint,
  roadmapRevision: revision.optional(),
  fetchedAt: isoDateTime,
  exportDisposition: agentReadExportDispositionV1Schema,
}).strict();
export type AgentReadProvenanceV1 = z.infer<typeof agentReadProvenanceV1Schema>;

export const agentReadOmissionV1Schema = z.object({
  reason: z.enum(['PRIVATE_FIELDS', 'UNRESOLVED_RELATION', 'SCAN_LIMIT', 'DEADLINE']),
  count: z.number().int().min(1).max(100_000).optional(),
}).strict();
export type AgentReadOmissionV1 = z.infer<typeof agentReadOmissionV1Schema>;

export const agentReadSafeReasonV1Schema = z.enum([
  'SOURCE_UNAVAILABLE', 'POLICY_DENIED', 'NOT_FOUND_OR_UNAVAILABLE', 'SOURCE_CHANGED', 'INVALID_CURSOR', 'DEADLINE',
]);
export type AgentReadSafeReasonV1 = z.infer<typeof agentReadSafeReasonV1Schema>;

export type AgentReadPageV1<T> =
  | { version: 1; status: 'OK'; data: T[]; provenance: AgentReadProvenanceV1; omissions: AgentReadOmissionV1[]; nextCursor?: string; complete: boolean }
  | { version: 1; status: 'NO_MATCH'; data: []; provenance: AgentReadProvenanceV1; omissions: []; complete: true }
  | { version: 1; status: 'UNAVAILABLE' | 'DENIED' | 'STALE'; safeReason: AgentReadSafeReasonV1; retryable: boolean };

export function agentReadPageV1Schema<T extends z.ZodTypeAny>(entitySchema: T) {
  const emptyRows = z.array(entitySchema).length(0);
  const emptyOmissions = z.array(agentReadOmissionV1Schema).length(0);
  return z.discriminatedUnion('status', [
    z.object({ version: z.literal(1), status: z.literal('OK'), data: z.array(entitySchema).max(20),
      provenance: agentReadProvenanceV1Schema, omissions: z.array(agentReadOmissionV1Schema).max(20),
      nextCursor: agentReadCursorV1Schema.optional(), complete: z.boolean() }).strict(),
    z.object({ version: z.literal(1), status: z.literal('NO_MATCH'), data: emptyRows,
      provenance: agentReadProvenanceV1Schema, omissions: emptyOmissions, complete: z.literal(true) }).strict(),
    z.object({ version: z.literal(1), status: z.enum(['UNAVAILABLE', 'DENIED', 'STALE']),
      safeReason: agentReadSafeReasonV1Schema, retryable: z.boolean() }).strict(),
  ]).superRefine((page, context) => {
    if (page.status === 'OK' && page.complete && page.nextCursor !== undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['nextCursor'], message: 'Complete pages cannot continue' });
    }
  });
}

export const agentReadObservationCapabilityV1Schema = z.enum([
  'search_public_roadmaps', 'read_public_roadmap', 'search_owned_roadmaps', 'read_owned_roadmap',
]);
export type AgentReadObservationCapabilityV1 = z.infer<typeof agentReadObservationCapabilityV1Schema>;
const publicSummaryReadPageV1Schema = agentReadPageV1Schema(companionPublicRoadmapReadSummaryV1Schema);
const ownedSummaryReadPageV1Schema = agentReadPageV1Schema(companionOwnedRoadmapReadSummaryV1Schema);
const publicDetailReadPageV1Schema = agentReadPageV1Schema(agentRoadmapReadDetailRowV1Schema);
const ownedDetailReadPageV1Schema = agentReadPageV1Schema(agentRoadmapReadDetailRowV1Schema);
export const agentReadObservationV1Schema = z.discriminatedUnion('capability', [
  z.object({ callId: uuid, capability: z.literal('search_public_roadmaps'), version: z.literal(1), argsHash: hash,
    page: publicSummaryReadPageV1Schema }).strict(),
  z.object({ callId: uuid, capability: z.literal('search_owned_roadmaps'), version: z.literal(1), argsHash: hash,
    page: ownedSummaryReadPageV1Schema }).strict(),
  z.object({ callId: uuid, capability: z.literal('read_public_roadmap'), version: z.literal(1), argsHash: hash,
    page: publicDetailReadPageV1Schema }).strict(),
  z.object({ callId: uuid, capability: z.literal('read_owned_roadmap'), version: z.literal(1), argsHash: hash,
    page: ownedDetailReadPageV1Schema }).strict(),
]).superRefine((observation, context) => {
  const page = observation.page;
  if (page.status !== 'OK' && page.status !== 'NO_MATCH') return;
  const expectedOwner = observation.capability === 'search_owned_roadmaps' || observation.capability === 'read_owned_roadmap' ? 'LEARNING' : 'COURSE';
  const expectedDisposition = expectedOwner === 'LEARNING' ? 'OWNER_SCOPED_READ' : 'GENERAL';
  if (page.provenance.owner !== expectedOwner || page.provenance.exportDisposition !== expectedDisposition) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['page', 'provenance'], message: 'Read provenance does not match capability policy' });
  }
  if (page.status === 'NO_MATCH') return;
  const refs = new Set(page.provenance.entityRefs.map((ref) => JSON.stringify(ref)));
  for (const [index, row] of page.data.entries()) {
    const rootRef = 'type' in row
      ? { kind: row.type === 'MY_ROADMAP' ? 'MY_ROADMAP' : row.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: row.id }
      : undefined;
    if (rootRef && !refs.has(JSON.stringify(rootRef))) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['page', 'data', index], message: 'Read summary root ref must be represented in provenance' });
    }
  }
});
export type AgentReadObservationV1 = z.infer<typeof agentReadObservationV1Schema>;

export const companionReadDecisionV1Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('READ'), calls: companionReadCallsV1Schema }).strict(),
  z.object({ kind: z.literal('ANSWER'), answer: companionReadAnswerV1Schema }).strict(),
  z.object({ kind: z.literal('CLARIFY'), message: z.string().trim().min(1).max(1_000),
    candidateRefs: z.array(agentRoadmapEntityRefV1Schema).max(20) }).strict(),
  z.object({ kind: z.literal('STOP'), reason: z.enum(['UNAVAILABLE', 'INSUFFICIENT_EVIDENCE', 'POLICY_DENIED']) }).strict(),
]);
export type CompanionReadDecisionV1 = z.infer<typeof companionReadDecisionV1Schema>;

export const companionReadDecisionInputV1Schema = z.object({
  version: z.literal(1),
  phase: z.enum(['DECIDE', 'REFINE', 'SYNTHESIZE']),
  generation: companionGenerationInputSchema,
  displayedRefs: z.array(agentRoadmapEntityRefV1Schema).max(20),
  requestedRefs: z.array(agentRoadmapEntityRefV1Schema).max(2).refine((refs) =>
    refs.every((ref) => ref.kind !== 'ITEM')
      && new Set(refs.map((ref) => JSON.stringify(ref))).size === refs.length, 'Requested refs must be unique roadmap targets').optional(),
  observations: z.array(agentReadObservationV1Schema).max(8),
  allowedTools: z.array(agentReadObservationCapabilityV1Schema).max(4)
    .refine((names) => new Set(names).size === names.length, 'Allowed tools must be unique'),
}).strict().superRefine((input, context) => {
  const baseKnownRefs = [
    ...input.displayedRefs,
    ...(input.generation.readView?.candidates.map((candidate): AgentRoadmapEntityRefV1 => candidate.type === 'MY_ROADMAP'
      ? { kind: 'MY_ROADMAP', id: candidate.id }
      : { kind: candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: candidate.id }) ?? []),
  ];
  if (input.requestedRefs && input.requestedRefs.some((ref) => !baseKnownRefs.some((known) => JSON.stringify(known) === JSON.stringify(ref)))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['requestedRefs'], message: 'Requested refs must be displayed or observed' });
  }
  if (input.requestedRefs?.length === 0 && input.allowedTools.some((name) => name.startsWith('read_'))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['allowedTools'], message: 'Unresolved requested refs cannot enable detail reads' });
  }
  for (const [index, observation] of input.observations.entries()) {
    if (observation.capability !== 'read_public_roadmap' && observation.capability !== 'read_owned_roadmap') continue;
    const page = observation.page;
    if (page.status !== 'OK' && page.status !== 'NO_MATCH') continue;
    const roots = page.provenance.entityRefs.filter((ref) => ref.kind !== 'ITEM');
    if (page.status === 'NO_MATCH' && roots.length === 0) continue;
    const knownRefs = [...baseKnownRefs, ...input.observations.slice(0, index).flatMap(({ page: previous }) =>
      previous.status === 'OK' || previous.status === 'NO_MATCH' ? previous.provenance.entityRefs : [])];
    const expectedKinds = observation.capability === 'read_owned_roadmap' ? ['MY_ROADMAP'] : ['PUBLIC_ROADMAP', 'SKILL_ROADMAP'];
    if (roots.length !== 1 || roots.some((ref) => !expectedKinds.includes(ref.kind))) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['observations', index, 'page', 'provenance', 'entityRefs'],
        message: 'Detail provenance must identify exactly one parent roadmap' });
    }
    if (roots.some((ref) => !knownRefs.some((known) => JSON.stringify(known) === JSON.stringify(ref)))) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['observations', index, 'page', 'provenance', 'entityRefs'],
        message: 'Detail parent must be an observed or displayed roadmap' });
    }
    if (input.requestedRefs !== undefined && roots.some((ref) => !input.requestedRefs!.some((requested) => JSON.stringify(requested) === JSON.stringify(ref)))) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['observations', index, 'page', 'provenance', 'entityRefs'],
        message: 'Detail parent must match a requested target' });
    }
  }
});
export type CompanionReadDecisionInputV1 = z.infer<typeof companionReadDecisionInputV1Schema>;
