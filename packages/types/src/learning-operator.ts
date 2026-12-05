import { z } from 'zod';
import type { OwnerItemPruning } from './ai-owner.js';
import { ownerComposedRoadmapInputV3Schema, ownerEditOperationV1Schema, ownerEditRecipeInputV1Schema,
  ownerItemActionInputV2Schema, ownerRoadmapActionOperationSchema, ownerStructureEditInputV3Schema,
  type OwnerComposedRoadmapInputV3, type OwnerStructureEditChangeV3 } from './owner-edit.js';
import { agentAvailabilityStateSchema, aiHarnessReasonSchema, backupConsentProfileSchema, type AiHarnessObservation, type AiHarnessProjection,
  type AiPendingActionV1 } from './ai-harness.js';

import type { PersonalRoadmapDocument, PersonalRoadmapEditPreviewV1, PersonalRoadmapItemActionPreviewV2 } from './personal-roadmap.js';

export const operatorReasonSchema = aiHarnessReasonSchema;
export type OperatorReason = z.infer<typeof operatorReasonSchema>;

export const operatorTaskKindSchema = z.enum(['GOAL_TO_SKILLS', 'ARCHIVE_CREATED_PLAN', 'EDIT_OWNED_ROADMAP']);
export type OperatorTaskKind = z.infer<typeof operatorTaskKindSchema>;
export const operatorExecutionModeSchema = z.enum(['OPERATOR', 'DETERMINISTIC', 'AI_WORKFLOW']);
export type OperatorExecutionMode = z.infer<typeof operatorExecutionModeSchema>;
export const operatorTaskStatusSchema = z.enum([
  'QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING',
  'COMPLETED', 'PARTIAL', 'FAILED', 'UNKNOWN', 'CANCELLED', 'EXPIRED',
]);
export type OperatorTaskStatus = z.infer<typeof operatorTaskStatusSchema>;
export const operatorOperationStatusSchema = z.enum(['DRAFT', 'CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN', 'REJECTED', 'REVOKED']);
export type OperatorOperationStatus = z.infer<typeof operatorOperationStatusSchema>;

export const operatorTaskControlContextSchema = z.object({
  taskId: z.string().uuid(), revision: z.number().int().positive(), status: z.string(), ownerControlEpoch: z.number().int().positive(),
  operationId: z.string().uuid().nullable(), proposalRevision: z.number().int().positive().nullable(), operationStatus: z.string().nullable(),
  compositionBinding: z.object({ parentTurnId: z.string().uuid(), conversationId: z.string().uuid() }).strict().optional(),
}).strict();

export const operatorCapabilitiesSchema = z.object({
  enabled: z.boolean(),
  availabilityState: agentAvailabilityStateSchema.optional(),
  availabilityReason: z.string().trim().min(1).max(120).optional(),
  createAuthorized: z.boolean().optional(),
  supportedKinds: z.array(z.enum(['GOAL_TO_SKILLS', 'EDIT_OWNED_ROADMAP', 'ARCHIVE_CREATED_PLAN'])).optional(),
  allowApply: z.boolean(), providerEnabled: z.boolean(), provider: z.string().min(1).max(40), model: z.string().max(120).nullable(),
  profileVersion: z.string().min(1).max(120), policyVersion: z.string().min(1).max(120), manifestVersion: z.string().min(1).max(120),
  termsVersion: z.string().max(120).nullable(), disclosure: z.string().max(600).nullable(),
  backupConsentProfile: backupConsentProfileSchema.optional(),
  fallback: z.object({ automatic: z.boolean(), candidate: z.string().min(1).max(40), activation: z.string().min(1).max(100) }).strict().optional(),
  executionMode: z.string().min(1).max(40), evalBatchId: z.string().min(1).max(120).optional(),
  bounds: z.object({ skills: z.number().int().positive(), calls: z.number().int().positive(), tools: z.number().int().positive(),
    activeMs: z.number().int().positive() }).strict(),
}).strict();
export type OperatorCapabilities = z.infer<typeof operatorCapabilitiesSchema>;

const uuid = z.string().uuid();
const safeCatalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
const hash = z.string().regex(/^[a-f0-9]{64}$/u);

export const searchSkillsArgsSchema = z.object({ query: z.string().trim().min(2).max(200), page: z.number().int().min(1), limit: z.number().int().min(1).max(8) }).strict();
export const readSkillArgsSchema = z.object({ roadmapId: safeCatalogId, page: z.number().int().min(1).optional(), limit: z.number().int().min(1).max(8).optional() }).strict();
export const readItemArgsSchema = z.object({ itemId: safeCatalogId }).strict();
export const previewSkillsArgsSchema = z.object({ roadmapIds: z.array(safeCatalogId).min(1).max(3).refine(ids => new Set(ids).size === ids.length),
  title: z.string().trim().min(1).max(200).optional(), excludedCanonicalItemIds: z.array(safeCatalogId).max(100).optional() }).strict();
const editPlan = { planId: uuid, expectedRevision: z.number().int().min(1).max(2_147_483_647) };
export const roadmapActionIntentV2Schema = ownerItemActionInputV2Schema;
export type RoadmapActionIntentV2 = z.infer<typeof roadmapActionIntentV2Schema>;
export const prepareRemovePlacementsArgsSchema = z.object({ ...editPlan,
  placementIds: z.array(z.string().min(1).max(160)).min(1).max(20).refine(ids => new Set(ids).size === ids.length) }).strict();
export const prepareRenameTitleArgsSchema = z.object({ ...editPlan,
  title: z.string().trim().min(1).max(200).refine(value => !/[\u0000-\u001f\u007f-\u009f]/u.test(value)) }).strict();
export const prepareReorderPlacementsArgsSchema = z.object({ ...editPlan, groupId: z.string().min(1).max(160),
  placementIdsInOrder: z.array(z.string().min(1).max(160)).min(1).max(500).refine(ids => new Set(ids).size === ids.length) }).strict();

export const operatorReasonClaimSchema = z.object({ text: z.string().trim().min(1).max(500), sourceRefs: z.array(z.string().min(1).max(200)).min(1).max(20), locators: z.array(z.string().min(1).max(200)).max(20).optional() }).strict();
export type OperatorReasonClaim = z.infer<typeof operatorReasonClaimSchema>;
export const operatorDecisionSchema = z.union([
  z.object({ kind: z.literal('tool'), name: z.literal('search_skills'), args: searchSkillsArgsSchema }).strict(),
  z.object({ kind: z.literal('tool'), name: z.literal('read_skill'), args: readSkillArgsSchema }).strict(),
  z.object({ kind: z.literal('tool'), name: z.literal('read_item'), args: readItemArgsSchema }).strict(),
  z.object({ kind: z.literal('tool'), name: z.literal('preview_skills'), args: previewSkillsArgsSchema }).strict(),
  z.object({ kind: z.literal('tool'), name: z.literal('prepare_remove_placements'), args: prepareRemovePlacementsArgsSchema }).strict(),
  z.object({ kind: z.literal('tool'), name: z.literal('prepare_rename_title'), args: prepareRenameTitleArgsSchema }).strict(),
  z.object({ kind: z.literal('tool'), name: z.literal('prepare_reorder_placements'), args: prepareReorderPlacementsArgsSchema }).strict(),
  z.object({ kind: z.literal('present'), candidateId: z.string().min(1).max(200), reasonClaims: z.array(operatorReasonClaimSchema).max(20) }).strict(),
  z.object({ kind: z.literal('ask'), question: z.string().trim().min(1).max(500) }).strict(),
  z.object({ kind: z.literal('reply'), text: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ kind: z.literal('stop'), reason: operatorReasonSchema }).strict(),
]);
export type OperatorDecision = z.infer<typeof operatorDecisionSchema>;
export const operatorToolCallSchema = z.union([
  z.object({ name: z.literal('search_skills'), args: searchSkillsArgsSchema }).strict(),
  z.object({ name: z.literal('read_skill'), args: readSkillArgsSchema }).strict(),
  z.object({ name: z.literal('read_item'), args: readItemArgsSchema }).strict(),
  z.object({ name: z.literal('preview_skills'), args: previewSkillsArgsSchema }).strict(),
  z.object({ name: z.literal('prepare_remove_placements'), args: prepareRemovePlacementsArgsSchema }).strict(),
  z.object({ name: z.literal('prepare_rename_title'), args: prepareRenameTitleArgsSchema }).strict(),
  z.object({ name: z.literal('prepare_reorder_placements'), args: prepareReorderPlacementsArgsSchema }).strict(),
]);
export type OperatorToolCall = z.infer<typeof operatorToolCallSchema>;

const consentSchema = z.object({ termsVersion: z.string().trim().min(1).max(100), profileVersion: z.string().trim().min(1).max(100), accepted: z.literal(true) }).strict();
const editOperationsSchema = z.array(ownerRoadmapActionOperationSchema).min(1).max(4).refine(operations => new Set(operations).size === operations.length);
const editTargetSchema = z.object({ planId: uuid, expectedRevision: z.number().int().positive().max(2_147_483_647) }).strict();
export { ownerComposedRoadmapInputV3Schema };
export type { OwnerComposedRoadmapInputV3 };

export const startOperatorTaskInputSchema = z.union([
  z.object({ requestId: uuid, kind: z.literal('GOAL_TO_SKILLS'), goal: z.string().trim().min(1).max(4000), consent: consentSchema,
    selectedSkillRoadmapIds: z.array(safeCatalogId).min(1).max(3).refine(ids => new Set(ids).size === ids.length).optional(),
    compositionDraft: ownerComposedRoadmapInputV3Schema.optional(),
    backupConsent: consentSchema.optional(),
    append: z.object({ planId: uuid, expectedRevision: z.number().int().positive().max(2_147_483_647), skillRoadmapId: safeCatalogId }).strict().optional() }).strict(),
  z.object({ requestId: uuid, kind: z.literal('ARCHIVE_CREATED_PLAN'), sourceTaskId: uuid }).strict(),
  z.object({ requestId: uuid, kind: z.literal('EDIT_OWNED_ROADMAP'),
    operations: editOperationsSchema,
    recipe: ownerEditRecipeInputV1Schema, consent: consentSchema }).strict(),
  z.object({ requestId: uuid, kind: z.literal('EDIT_OWNED_ROADMAP'), operations: editOperationsSchema,
    recipe: ownerItemActionInputV2Schema, consent: consentSchema }).strict(),
  z.object({ requestId: uuid, kind: z.literal('EDIT_OWNED_ROADMAP'), operations: editOperationsSchema,
    recipe: ownerStructureEditInputV3Schema, consent: consentSchema }).strict(),
  z.object({ requestId: uuid, kind: z.literal('EDIT_OWNED_ROADMAP'), operations: editOperationsSchema,
    goal: z.string().trim().min(2).max(4000), target: editTargetSchema, consent: consentSchema }).strict(),
]).superRefine((value, context) => {
  if (value.kind === 'EDIT_OWNED_ROADMAP' && 'recipe' in value) {
    if (!value.operations.includes(value.recipe.mode)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['operations'], message: 'Recipe operation must be admitted' });
    }
    if ('schemaVersion' in value.recipe && (value.operations.length !== 1 || value.operations[0] !== value.recipe.mode)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['operations'], message: 'V2/V3 recipes require their exact single operation' });
    }
  }
});
export type StartOperatorTaskInput = z.infer<typeof startOperatorTaskInputSchema>;

export const respondOperatorTaskInputSchema = z.object({ requestId: uuid, expectedTaskRevision: z.number().int().positive(), answer: z.string().trim().min(1).max(4000) }).strict();
export type RespondOperatorTaskInput = z.infer<typeof respondOperatorTaskInputSchema>;
export const sendOperatorMessageInputSchema = z.object({ requestId: uuid, expectedTaskRevision: z.number().int().positive(), text: z.string().trim().min(1).max(4000) }).strict();
export type SendOperatorMessageInput = z.infer<typeof sendOperatorMessageInputSchema>;
export interface OperatorTaskMessage { id: string; role: 'user' | 'assistant'; text: string; createdAt: string }
export const reviseOperatorProposalInputSchema = z.object({
  requestId: uuid,
  expectedTaskRevision: z.number().int().positive(),
  title: z.string().trim().min(1).max(200).optional(),
  skillRoadmapIds: z.array(safeCatalogId).min(1).max(3).refine(ids => new Set(ids).size === ids.length).optional(),
  compositionDraft: ownerComposedRoadmapInputV3Schema.optional(),
}).strict();
export type ReviseOperatorProposalInput = z.infer<typeof reviseOperatorProposalInputSchema>;
export const confirmOperatorTaskInputSchema = z.object({ requestId: uuid, expectedTaskRevision: z.number().int().positive(), operationId: uuid, proposalRevision: z.number().int().positive(), recipeHash: hash, effectiveHash: hash }).strict();
export type ConfirmOperatorTaskInput = z.infer<typeof confirmOperatorTaskInputSchema>;
export const cancelOperatorTaskInputSchema = z.object({ requestId: uuid, expectedTaskRevision: z.number().int().positive() }).strict();
export type CancelOperatorTaskInput = z.infer<typeof cancelOperatorTaskInputSchema>;
export const recoverOperatorTaskInputSchema = z.object({ requestId: uuid, expectedTaskRevision: z.number().int().positive() }).strict();
export type RecoverOperatorTaskInput = z.infer<typeof recoverOperatorTaskInputSchema>;

export interface OperatorActor { userId: string; userRole: string; traceId: string }
export interface OperatorPolicy { enabled: boolean; reason?: OperatorReason; [key: string]: unknown }

export interface OperatorTaskView {
  taskId: string;
  revision: number;
  kind: OperatorTaskKind;
  status: OperatorTaskStatus;
  executionMode: OperatorExecutionMode;
  reviewedGoal?: string;
  evalBatchId?: string;
  question?: string;
  conversation?: Array<{ question: string; answer: string }>;
  messages?: OperatorTaskMessage[];
  proposal?: {
    operationId: string; revision: number; planRevision?: number; recipeHash: string; effectiveHash: string;
    operationStatus: OperatorOperationStatus; title?: string; status?: string; sourceRoadmapId?: string | null;
    document?: PersonalRoadmapDocument; skillRoadmapIds: string[]; reasonClaims?: OperatorReasonClaim[]; itemPruning?: OwnerItemPruning;
    append?: { planId: string; title: string; revision: number; skillRoadmapId: string; skillTitle: string;
      addedItems: { itemId: string; title: string; groupTitle: string }[]; skippedExistingCount: number };
    archive?: {
      sourceTaskId: string; planId: string; title: string; revision: number; status: 'ARCHIVED';
      changesSinceCreate: { documentChanged: boolean; localStateChanged: boolean; learningProgressChanged: boolean; titleChanged: boolean };
    };
    edit?: PersonalRoadmapEditPreviewV1 | PersonalRoadmapItemActionPreviewV2;
    composition?: {
      title: string;
      document: PersonalRoadmapDocument;
      publicSources: { roadmapIds: string[]; itemIds: string[] };
      warnings: Array<{ code: string; reason: string; placementId?: string; relatedId?: string }>;
      coverage: { requestedItems: number; includedItems: number; sourceRoadmapCount: number; preservedRelations: number };
    };
    structureEdit?: {
      planId: string;
      title: string;
      sourceRevision: number;
      sourceDocumentHash: string;
      resultingDocument: PersonalRoadmapDocument;
      resultingDocumentHash: string;
      previewHash: string;
      changes: OwnerStructureEditChangeV3[];
      warnings?: Array<{ code: string; reason: string }>;
    };
  };
  budget: { reservedUsdMicros: string; actualUsdMicros: string };
  counters: { decisions: number; tools: number };
  outcome?: OperatorTaskOutcome;
  pendingAction?: AiPendingActionV1;
  harness?: AiHarnessProjection;
  toolTrace: Array<{ name: string; status: string; sourceRefs: string[] }>;
  evaluationEvidence?: {
    question?: string;
    conversation: Array<{ question: string; answer: string }>;
    toolCalls: Array<{ name: string; args?: Record<string, unknown>; observation: OperatorObservation }>;
  };
}

export type OperatorReadbackOutcome =
  | { kind: 'COMPLETE'; reason: string; planId: string; committedRevision: number; currentRevision: number }
  | { kind: 'APPLIED_THEN_CHANGED' | 'APPLIED_THEN_LEARNING_CHANGED'; reason: string; planId?: string; committedRevision?: number; currentRevision?: number }
  | { kind: 'APPLIED_UNVERIFIED' | 'UNKNOWN' | 'INTEGRITY_FAILURE'; reason: string; planId?: string; committedRevision?: number; currentRevision?: number };
export type OperatorTaskOutcome = OperatorReadbackOutcome | { reason: string; [key: string]: unknown }
  | { status: 'APPLIED_UNVERIFIED'; planId?: string; [key: string]: unknown };

export interface OperatorObservation extends AiHarnessObservation {
  data?: unknown;
  sourceRefs: string[];
  candidateId?: string;
  reason?: OperatorReason;
  nextPage?: number;
  truncated: boolean;
}

export interface OperatorSourceRef { id: string; kind: 'ROADMAP' | 'ITEM'; fingerprint?: string; locator?: string }
export interface OperatorCandidate { id: string; title: string; roadmapIds: string[]; recipeHash: string; effectiveHash: string }
export interface OperatorToolContext<TCandidate = unknown> {
  actorId: string;
  observedRefs: string[];
  observedSkills: Record<string, unknown>;
  observedItems: string[];
  readSkills: string[];
  candidates: Record<string, TCandidate>;
  observedSkillItems?: Record<string, string[]>;
  observedSkillSnapshots?: Record<string, string>;
}

export interface BoundedOperatorInput {
  reviewedGoal: string;
  checkpoint: unknown;
  toolSchemas: unknown[];
  sourceRefs: string[];
  policyVersion: string;
}
export interface ProviderDecisionResult {
  decision: OperatorDecision;
  usage?: { inputTokens: number; outputTokens: number };
  providerRequestId?: string;
  providerStatus: string;
  rawResponseHash: string;
  projectId?: string;
  model?: string;
  failoverChain?: string[];
}
export interface UsageAttempt {
  id: string; taskId: string; attemptNumber: number; reservedUsdMicros: bigint; pricingVersion: string;
  dispatchDay: string; deadline: Date; status: string;
}
export interface RunLease {
  taskId: string; ownerId: string; leaseToken: number; workerSlot: number; deadlineAt?: Date;
  remainingActiveMs: number; executionMode: OperatorExecutionMode;
}
export interface CleanupCounts { expiredTasks: number; purgedPayloads: number; purgedMetadata: number; releasedSlots: number }
export interface OperatorCommitProof {
  receiptKey: string; actorId: string; taskId: string; operationId: string; recipeHash: string; effectiveHash: string;
  documentHash: string; initStateHash: string; planId: string; committedRevision: number; progressRevision: number;
}
