import { createHash } from 'node:crypto';
import { z } from 'zod';

export const inferenceFallbackV1Schema = z.object({
  version: z.literal(1), workflowAttempt: z.literal(1), switchConsumed: z.literal(true),
  activeProvider: z.enum(['openrouter', 'groq']),
  sourceRequestId: z.string().uuid(), backupRootRequestId: z.string().uuid(), activeRequestId: z.string().uuid(),
  sourceRevision: z.number().int().positive(), claimedAt: z.string().datetime(),
  reasonCode: z.enum(['PROVIDER_UNAVAILABLE', 'PROVIDER_QUOTA', 'PROVIDER_TRANSPORT_UNCERTAIN']),
  state: z.enum(['RUNNING', 'COMPLETED', 'FAILED']),
  sourceRequestIds: z.array(z.string().uuid()).min(1).max(32),
  backupRequestIds: z.array(z.string().uuid()).min(1).max(32),
}).strict().superRefine((claim, ctx) => {
  const source = new Set(claim.sourceRequestIds);
  const backup = new Set(claim.backupRequestIds);
  if (!source.has(claim.sourceRequestId) || !backup.has(claim.backupRootRequestId) || !backup.has(claim.activeRequestId)
    || source.size !== claim.sourceRequestIds.length || backup.size !== claim.backupRequestIds.length
    || claim.backupRequestIds.some(id => source.has(id))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid inference lineage' });
  }
});
export type InferenceFallbackV1 = z.infer<typeof inferenceFallbackV1Schema>;

type FallbackEvidence = {
  failure?: { provider: string; origin: string; category: string; httpStatus?: number;
    phase?: 'COUNT_TOKENS' | 'GENERATE'; dispatchCertainty?: 'NOT_SENT' | 'SENT' | 'UNKNOWN' };
  switchConsumed: boolean; restartSafe: boolean; routeAuthorized: boolean; budgetReady: boolean; sourceHasResult: boolean;
};

export function classifyInferenceFallback(evidence: FallbackEvidence): 'ELIGIBLE' | 'BLOCKED' {
  const failure = evidence.failure;
  if (!failure || failure.provider !== 'gemini' || evidence.switchConsumed
    || !evidence.restartSafe || !evidence.routeAuthorized || !evidence.budgetReady || evidence.sourceHasResult) return 'BLOCKED';
  if (failure.origin === 'LOCAL_RUNTIME' && failure.category === 'LOCAL_DEADLINE_EXCEEDED'
    && failure.phase !== undefined && failure.dispatchCertainty === 'UNKNOWN') return 'ELIGIBLE';
  if (failure.origin !== 'PROVIDER') return 'BLOCKED';
  const transient = failure.category === 'TRANSIENT_SERVER_ERROR' && failure.httpStatus !== undefined
    && failure.httpStatus >= 500 && failure.httpStatus < 600;
  const projectRouteUnavailable = failure.dispatchCertainty === 'NOT_SENT'
    && (failure.category === 'AUTH_FAILED' && [401, 403].includes(failure.httpStatus ?? 0)
      || failure.category === 'RATE_LIMIT_EXCEEDED' && failure.httpStatus === 429
      || ['DAILY_QUOTA_EXCEEDED', 'PROVIDER_HOLD', 'PROVIDER_UNAVAILABLE'].includes(failure.category));
  const uncertainCount = failure.phase === 'COUNT_TOKENS'
    && ['SENT', 'UNKNOWN'].includes(failure.dispatchCertainty ?? '')
    && (transient || ['TRANSPORT_FAILURE', 'TIMEOUT', 'PROVIDER_UNAVAILABLE'].includes(failure.category));
  return projectRouteUnavailable || uncertainCount || transient
    || ['RATE_LIMIT_EXCEEDED', 'DAILY_QUOTA_EXCEEDED', 'TRANSPORT_FAILURE', 'PROVIDER_HOLD', 'PROVIDER_UNAVAILABLE'].includes(failure.category)
    ? 'ELIGIBLE' : 'BLOCKED';
}

export function deriveFallbackCapabilityRequestId(lane: 'COMPANION' | 'OPERATOR', logicalTaskId: string,
  phase: string, decisionIndex: number): string {
  if (!logicalTaskId || !phase || !Number.isSafeInteger(decisionIndex) || decisionIndex < 1) throw new TypeError('INVALID_INFERENCE_ID');
  const digest = createHash('sha256').update(JSON.stringify(['nexedu.independent-inference.v1', lane, logicalTaskId, 1, phase, decisionIndex])).digest().subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x80;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
