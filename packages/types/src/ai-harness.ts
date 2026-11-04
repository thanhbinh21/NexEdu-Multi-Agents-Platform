import { z } from 'zod';

const uuid = z.string().uuid();

export const aiHarnessReasonSchema = z.enum([
  'INVALID_INPUT', 'FORBIDDEN', 'CONSENT_STALE', 'POLICY_DENIED', 'QUOTA_EXCEEDED', 'EXPIRED', 'UNAVAILABLE',
  'SOURCE_UNAVAILABLE', 'NO_MATCHING_SKILL', 'UNSUPPORTED_COVERAGE', 'UNKNOWN_OUTCOME', 'INTEGRITY_FAILURE',
  'OUTSIDE_SCOPE', 'BUSY', 'STALE_TASK', 'STALE_PROPOSAL', 'ALREADY_PRESENT',
]);
export type AiHarnessReason = z.infer<typeof aiHarnessReasonSchema>;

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
  state: z.enum(['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'EXECUTING', 'VERIFYING',
    'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED', 'UNKNOWN']),
  availability: z.enum(['AVAILABLE', 'UNAVAILABLE', 'QUOTA_EXCEEDED', 'UNKNOWN']),
  dispatchCertainty: z.enum(['NOT_SENT', 'SENT', 'UNKNOWN']),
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
