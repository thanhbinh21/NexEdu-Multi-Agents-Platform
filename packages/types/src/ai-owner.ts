import { z } from 'zod';
import { validatePersonalRoadmapDocument } from './personal-roadmap.js';
import { companionContextRefSchema, resolvedCompanionContextSchema } from './learning-companion.js';
import { validateRoadmapDataset, type RoadmapDataset } from './roadmap.js';

const uuid = z.string().uuid();
export const authUserIdSchema = z.string().min(1).max(120);
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const revision = z.number().int().min(1).max(2_147_483_647);
const epoch = revision;
const catalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u);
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
export const ownerRecipeSchema = z.discriminatedUnion('mode', [skillsRecipeSchema, addSkillRecipeSchema, archiveRecipeSchema]);
export type OwnerRecipe = z.infer<typeof ownerRecipeSchema>;

const ownerAdmissionRequestBaseSchema = z.discriminatedUnion('kind', [
  z.object({
    taskId: uuid, requestId: uuid, requestHash: hash, kind: z.literal('GOAL_TO_SKILLS'),
    consent: consentSchema, profileVersion: boundedLabel,
  }).strict(),
  z.object({ taskId: uuid, requestId: uuid, requestHash: hash, kind: z.literal('ARCHIVE_CREATED_PLAN'), sourceTaskId: uuid }).strict(),
]);
export const ownerAdmissionRequestSchema = ownerAdmissionRequestBaseSchema.superRefine((value, context) => {
  if (value.kind === 'GOAL_TO_SKILLS' && value.consent.profileVersion !== value.profileVersion) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['profileVersion'], message: 'Profile version must match accepted consent' });
  }
});
export type OwnerAdmissionRequest = z.infer<typeof ownerAdmissionRequestSchema>;

export const ownerAdmissionSchema = z.object({
  taskId: uuid, requestId: uuid, status: z.literal('QUEUED'), controlEpoch: epoch, expiresAt: isoDateTime, replayed: z.boolean(),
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
const skillsPreviewSchema = z.object({
  kind: z.literal('SKILLS'), title: boundedLabel,
  document: z.unknown().refine((value) => validatePersonalRoadmapDocument(value).errors.length === 0),
  publicSources: z.object({ roadmapIds: z.array(catalogId).max(100), itemIds: z.array(catalogId).max(1500) }).strict(),
  impacts: z.array(careerOutcomeSchema).max(100), gaps: z.array(careerOutcomeSchema).max(100),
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
export const ownerPreparedProposalSchema = z.object({
  taskId: uuid, operationId: uuid, proposalRevision: revision, controlEpoch: epoch, commandId: uuid,
  sourceFingerprint: hash, recipeHash: hash, effectiveHash: hash, documentHash: hash, initStateHash: hash,
  expiresAt: isoDateTime, preview: z.discriminatedUnion('kind', [skillsPreviewSchema, addSkillPreviewSchema, archivePreviewSchema]),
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
  actorId: authUserIdSchema, refs: z.array(companionContextRefSchema).min(1).max(3)
    .refine((refs) => new Set(refs.map((ref) => JSON.stringify(ref))).size === refs.length, 'Context references must be unique'),
}).strict();
export type OwnerResolveContextRequest = z.infer<typeof ownerResolveContextRequestSchema>;
export const ownerResolveContextResultSchema = z.object({ contexts: z.array(resolvedCompanionContextSchema).max(3) }).strict();
export type OwnerResolveContextResult = z.infer<typeof ownerResolveContextResultSchema>;

export const agentAccountEligibilitySchema = z.object({
  id: authUserIdSchema, status: z.enum(['ACTIVE', 'BANNED', 'SUSPENDED']), role: z.enum(['LEARNER', 'CREATOR', 'ADMIN']), emailVerifiedAt: isoDateTime.nullable(),
}).strict();
export type AgentAccountEligibility = z.infer<typeof agentAccountEligibilitySchema>;

export const agentPublicRoadmapSnapshotSchema = z.object({
  dataset: z.unknown().refine((value) => validateRoadmapDataset(value).length === 0), fingerprint: hash,
}).strict();
export interface AgentPublicRoadmapSnapshot { dataset: RoadmapDataset; fingerprint: string }
