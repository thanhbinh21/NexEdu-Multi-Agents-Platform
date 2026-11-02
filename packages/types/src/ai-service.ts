import { z } from 'zod';
import { authUserIdSchema } from './ai-owner.js';

export const AI_REQUEST_MAX_BYTES = 512 * 1024;
const uuid = z.string().uuid();
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const safeName = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._:-]*$/u);
const safeVersion = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._:-]*(?:@[a-f0-9]{32})?$/u);
const boundedJsonObject = z.record(z.unknown()).superRefine((value, context) => {
  try {
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > AI_REQUEST_MAX_BYTES) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Input exceeds byte limit' });
    }
  } catch {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Input must be JSON serializable' });
  }
});

export const aiCapabilitySchema = z.enum([
  'creator-metadata', 'creator-metadata-titles', 'career-intelligence', 'draft-assistance', 'companion-text', 'operator-decision',
]);
export type AiCapability = z.infer<typeof aiCapabilitySchema>;
export const aiCapabilityPurposeSchema = aiCapabilitySchema;
export type AiCapabilityPurpose = AiCapability;

export const aiActorContextSchema = z.object({
  actorId: authUserIdSchema.optional(),
  actorRole: z.enum(['learner', 'creator', 'admin']).optional(),
  callerService: safeName,
  scopes: z.array(safeName).max(16),
  traceId: z.string().min(1).max(128),
}).strict();
export type AiActorContext = z.infer<typeof aiActorContextSchema>;

export const aiCapabilityRequestSchema = z.object({
  requestId: uuid,
  purpose: aiCapabilityPurposeSchema,
  resource: z.object({
    kind: z.enum(['COURSE', 'CAREER_PROFILE', 'COMPANION_CONVERSATION', 'COMPANION_TURN', 'OPERATOR_TASK', 'DRAFT_PROPOSAL']),
    id: z.string().trim().min(1).max(160),
    revision: z.number().int().positive().optional(),
  }).strict().optional(),
  provenance: z.object({
    source: z.enum(['LEARNING_FACADE', 'COURSE_FACADE', 'SYSTEM']),
    requestId: uuid.optional(),
    taskId: uuid.optional(),
    conversationId: uuid.optional(),
    turnId: uuid.optional(),
  }).strict(),
  inputHash: hash,
  inputSchema: safeName,
  dataPolicy: z.enum(['GENERAL', 'LOCAL_ONLY']),
  consent: z.object({ termsVersion: safeVersion, profileVersion: safeVersion, accepted: z.literal(true) }).strict(),
  input: boundedJsonObject,
  options: z.object({ maxOutputTokens: z.number().int().min(1).max(12_000) }).strict(),
  deadlineAt: z.string().datetime({ offset: true }),
}).strict();
export type AiCapabilityRequest = z.infer<typeof aiCapabilityRequestSchema>;

export const aiRequestStatusSchema = z.enum(['NOT_SENT', 'PENDING', 'RUNNING', 'SETTLED', 'FAILED', 'UNKNOWN']);
export type AiRequestStatus = z.infer<typeof aiRequestStatusSchema>;
export const aiRequestReasonSchema = z.enum([
  'INVALID_INPUT', 'FORBIDDEN', 'CONSENT_STALE', 'POLICY_DENIED', 'QUOTA_EXCEEDED', 'EXPIRED', 'UNAVAILABLE',
  'SOURCE_UNAVAILABLE', 'NO_MATCHING_SKILL', 'UNSUPPORTED_COVERAGE', 'UNKNOWN_OUTCOME', 'INTEGRITY_FAILURE',
]);
export type AiRequestReason = z.infer<typeof aiRequestReasonSchema>;

export const aiRequestViewSchema = z.object({
  requestId: uuid,
  status: aiRequestStatusSchema,
  reason: aiRequestReasonSchema.optional(),
  usage: z.object({ inputTokens: z.number().int().nonnegative(), outputTokens: z.number().int().nonnegative() }).strict().optional(),
  result: boundedJsonObject.optional(),
  expiresAt: z.string().datetime({ offset: true }),
}).strict();
export type AiRequestView = z.infer<typeof aiRequestViewSchema>;
