import { z } from 'zod';

const positiveInt = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const AI_BACKGROUND_MAX_ENVELOPE_BYTES = 16_384;

export const aiBackgroundJobSchema = z.object({
  schemaVersion: z.literal(2),
  jobId: z.string().uuid(),
  kind: z.enum(['RUN_OPERATOR', 'RUN_COMPANION']),
  targetId: z.string().uuid(),
  targetRevision: positiveInt,
  deliveryRevision: positiveInt,
  writerGeneration: positiveInt,
  profileVersion: z.string().min(1).max(256),
  expiresAt: z.string().datetime(),
}).strict();

export type AiBackgroundJob = z.infer<typeof aiBackgroundJobSchema>;

export const aiBackgroundJobV3Schema = z.object({
  schemaVersion: z.literal(3),
  jobId: z.string().uuid(),
  kind: z.enum(['RUN_RESEARCH', 'JOIN_RESEARCH']),
  targetId: z.string().uuid(),
  targetRevision: positiveInt,
  deliveryRevision: positiveInt,
  writerGeneration: positiveInt,
  workflowEpoch: positiveInt,
  profileVersion: z.string().min(1).max(256),
  expiresAt: z.string().datetime(),
}).strict();

export type AiBackgroundJobV3 = z.infer<typeof aiBackgroundJobV3Schema>;

export const aiBackgroundJobV4Schema = aiBackgroundJobV3Schema.extend({
  schemaVersion: z.literal(4),
  kind: z.enum(['RUN_CHILD', 'JOIN_CHILD']),
}).strict();
export type AiBackgroundJobV4 = z.infer<typeof aiBackgroundJobV4Schema>;

export const aiBackgroundJobAnySchema = z.discriminatedUnion('schemaVersion', [
  aiBackgroundJobSchema,
  aiBackgroundJobV3Schema,
  aiBackgroundJobV4Schema,
]);
export type AiBackgroundJobAny = z.infer<typeof aiBackgroundJobAnySchema>;

const envelopeSchema = z.object({
  event_id: z.string().min(1),
  event_type: z.enum([
    'ai.background.jobs.v2',
    'ai.background.jobs.v2.retry-30s',
    'ai.background.jobs.v2.retry-30s-2',
    'ai.background.jobs.v2.dlq',
  ]),
  schema_version: z.literal(1).optional(),
  timestamp: z.string().datetime(),
  trace_id: z.string().min(1),
  correlation_id: z.string().optional(),
  causation_id: z.string().optional(),
  data: aiBackgroundJobAnySchema,
}).strict().refine((value) => value.event_id === `${value.data.jobId}:${value.data.deliveryRevision}`);

export type AiBackgroundJobEnvelope = z.infer<typeof envelopeSchema>;

export function parseAiBackgroundJobEnvelope(encoded: string): AiBackgroundJobEnvelope {
  if (
    encoded.length > AI_BACKGROUND_MAX_ENVELOPE_BYTES ||
    new TextEncoder().encode(encoded).byteLength > AI_BACKGROUND_MAX_ENVELOPE_BYTES
  ) {
    throw new Error('AI_BACKGROUND_ENVELOPE_TOO_LARGE');
  }
  try {
    return envelopeSchema.parse(JSON.parse(encoded));
  } catch {
    throw new Error('INVALID_AI_BACKGROUND_ENVELOPE');
  }
}
