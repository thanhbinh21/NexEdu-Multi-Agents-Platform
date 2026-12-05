import { z } from 'zod';

const uuid = z.string().uuid();

export const backupConsentProfileSchema = z.object({
  provider: z.enum(['groq', 'deepseek', 'openrouter', 'openai-compatible']).optional(),
  model: z.string().min(1).max(160).optional(),
  profileVersion: z.string().min(34).max(120).regex(/^[a-z0-9][a-z0-9._:-]*@[a-f0-9]{32}$/u),
  termsVersion: z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._:-]*$/u),
  disclosure: z.string().trim().min(1).max(600),
}).strict();
export type BackupConsentProfile = z.infer<typeof backupConsentProfileSchema>;

export const aiHarnessReasonSchema = z.enum([
  'INVALID_INPUT', 'FORBIDDEN', 'CONSENT_STALE', 'POLICY_DENIED', 'QUOTA_EXCEEDED', 'EXPIRED', 'UNAVAILABLE',
  'SOURCE_UNAVAILABLE', 'NO_MATCHING_SKILL', 'UNSUPPORTED_COVERAGE', 'PROVIDER_RESPONSE_INVALID', 'UNKNOWN_OUTCOME', 'INTEGRITY_FAILURE',
  'OUTSIDE_SCOPE', 'BUSY', 'STALE_TASK', 'STALE_PROPOSAL', 'ALREADY_PRESENT',
]);
export type AiHarnessReason = z.infer<typeof aiHarnessReasonSchema>;

export const aiHarnessStateSchema = z.enum(['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'EXECUTING', 'VERIFYING',
  'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED', 'UNKNOWN']);
export type AiHarnessState = z.infer<typeof aiHarnessStateSchema>;

export const agentAvailabilityStateSchema = z.enum([
  'SAFE_OFF',
  'INFERENCE_READY',
  'CREATE_READY',
  'DEGRADED_CAPACITY',
  'SESSION_EXPIRED',
]);
export type AgentAvailabilityState = z.infer<typeof agentAvailabilityStateSchema>;

export const aiHarnessObservationSchema = z.object({
  status: z.enum(['data', 'empty', 'needs-input', 'unsupported', 'unavailable', 'retryable', 'conflict', 'denied']),
  sourceRefs: z.array(z.string().min(1).max(200)).max(20),
  truncated: z.boolean(),
}).strict();
export type AiHarnessObservation = z.infer<typeof aiHarnessObservationSchema>;

export const aiHarnessProjectionSchema = z.object({
  version: z.literal(1),
  runId: uuid,
  requestId: uuid.optional(),
  phase: z.enum(['PROVIDER', 'CHAT', 'CONTEXT', 'OPERATOR', 'OWNER_PREPARE', 'OWNER_EXECUTE', 'OWNER_VERIFY']),
  state: aiHarnessStateSchema,
  availability: z.enum(['AVAILABLE', 'UNAVAILABLE', 'QUOTA_EXCEEDED', 'UNKNOWN']),
  dispatchCertainty: z.enum(['NOT_SENT', 'SENT', 'UNKNOWN']),
  inferenceRecovery: z.object({
    mode: z.literal('BACKUP'),
    state: z.enum(['RUNNING', 'COMPLETED', 'FAILED']),
  }).strict().optional(),
  reason: aiHarnessReasonSchema.optional(),
  observation: aiHarnessObservationSchema.optional(),
  resultStatus: z.enum(['NONE', 'ANSWER', 'PREVIEW', 'OWNER_VERIFIED', 'OWNER_UNVERIFIED', 'UNKNOWN', 'FAILED']),
}).strict().superRefine((projection, context) => {
  if (projection.state === 'UNKNOWN' && projection.resultStatus === 'OWNER_VERIFIED') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['resultStatus'], message: 'Unknown execution cannot project a verified owner result' });
  }
  if (projection.resultStatus === 'OWNER_VERIFIED' && projection.state !== 'COMPLETED') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['state'], message: 'Verified owner results require completed execution' });
  }
});
export type AiHarnessProjection = z.infer<typeof aiHarnessProjectionSchema>;

const pendingActionTargetRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('MY_ROADMAP'), id: uuid, revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional() }).strict(),
  z.object({ kind: z.enum(['PUBLIC_ROADMAP', 'SKILL_ROADMAP']),
    id: z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u), fingerprint: z.string().regex(/^[a-f0-9]{64}$/u).optional() }).strict(),
]);

const pendingActionShared = {
  version: z.literal(1),
  origin: z.object({ conversationId: uuid, turnId: uuid }).strict(),
  targetRefs: z.array(pendingActionTargetRefSchema).max(20),
  expiresAt: z.string().datetime({ offset: true }),
  state: aiHarnessStateSchema,
  reason: aiHarnessReasonSchema.optional(),
  verification: z.object({
    status: z.enum(['VERIFIED', 'APPLIED_THEN_CHANGED', 'APPLIED_UNVERIFIED', 'UNKNOWN']),
    receiptRef: z.string().min(1).max(200).optional(),
    proofRef: z.string().min(1).max(200).optional(),
    appliedRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  }).strict().optional(),
};

const ownerRoadmapEditOperations = ['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS',
  'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE'] as const;
const ownerItemActionOperations = ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE'] as const;

export const aiPendingActionV1Schema = z.discriminatedUnion('lane', [
  z.object({ ...pendingActionShared, lane: z.literal('OPERATOR'), operation: z.enum([
    'CREATE', 'APPEND', ...ownerRoadmapEditOperations,
  ]),
    taskId: uuid, taskRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), operationId: uuid,
    proposalRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), recipeHash: z.string().regex(/^[a-f0-9]{64}$/u),
    effectiveHash: z.string().regex(/^[a-f0-9]{64}$/u), planId: uuid.optional(), expectedRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional() }).strict(),
  z.object({ ...pendingActionShared, lane: z.literal('NATIVE_CLONE'), operation: z.literal('CLONE'), proposalId: uuid,
    proposalRequestId: uuid, commandId: uuid.optional(), sourceRoadmapId: z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u),
    sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/u), previewHash: z.string().regex(/^[a-f0-9]{64}$/u).optional() }).strict(),
]).superRefine((action, context) => {
  if (action.lane === 'NATIVE_CLONE' && action.proposalRequestId !== action.origin.turnId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['proposalRequestId'], message: 'Clone proposal must match its originating turn' });
  }
  if (action.lane === 'OPERATOR' && (action.planId === undefined) !== (action.expectedRevision === undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedRevision'], message: 'Plan target and expected revision must be paired' });
  }
  if (action.lane === 'OPERATOR' && ownerRoadmapEditOperations.includes(action.operation as typeof ownerRoadmapEditOperations[number])
    && (action.planId === undefined || action.expectedRevision === undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['planId'], message: 'Roadmap edits require their exact plan and revision' });
  }
  if (action.lane === 'OPERATOR' && ownerRoadmapEditOperations.includes(action.operation as typeof ownerRoadmapEditOperations[number])) {
    const roadmapRefs = action.targetRefs.filter((ref) => ref.kind === 'MY_ROADMAP');
    if (roadmapRefs.length !== 1 || roadmapRefs[0]?.id !== action.planId || roadmapRefs[0]?.revision !== action.expectedRevision) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['targetRefs'], message: 'Roadmap edits require one exact target reference' });
    }
  }
  if (action.lane === 'OPERATOR' && ownerItemActionOperations.includes(action.operation as typeof ownerItemActionOperations[number])
    && (action.targetRefs.length !== 1 || action.targetRefs[0]?.kind !== 'MY_ROADMAP'
      || action.targetRefs[0].id !== action.planId || action.targetRefs[0].revision !== action.expectedRevision)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['targetRefs'], message: 'V2 item actions require one exact owner roadmap target' });
  }
  if (action.lane === 'OPERATOR' && action.operation === 'CREATE' && action.planId !== undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['planId'], message: 'Create actions cannot carry an existing plan target' });
  }
  if (action.lane === 'OPERATOR' && action.operation === 'APPEND' && action.planId === undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['planId'], message: 'Append actions require their exact plan target' });
  }
  if (action.state === 'UNKNOWN' && action.verification?.status === 'VERIFIED') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['verification', 'status'], message: 'Unknown actions cannot be verified' });
  }
  if (action.verification?.status === 'VERIFIED' && action.state !== 'COMPLETED') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['state'], message: 'Verified actions require completed state' });
  }
  if (action.verification && action.verification.status !== 'UNKNOWN'
    && !action.verification.receiptRef && !action.verification.proofRef) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['verification'], message: 'Owner outcome requires a receipt or proof locator' });
  }
  if (action.verification?.status === 'UNKNOWN' && action.state !== 'UNKNOWN') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['state'], message: 'Unknown owner outcome requires unknown state' });
  }
  if (action.state === 'COMPLETED' && action.verification?.status !== 'VERIFIED') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['verification'], message: 'Completed actions require owner verification' });
  }
});
export type AiPendingActionV1 = z.infer<typeof aiPendingActionV1Schema>;
