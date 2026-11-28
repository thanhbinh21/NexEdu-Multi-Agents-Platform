import { describe, expect, it } from 'vitest';
import { classifyInferenceFallback, deriveFallbackCapabilityRequestId, inferenceFallbackV1Schema } from '../../../src/infrastructure/llm/inference-fallback.js';

const evidence = {
  failure: { provider: 'gemini', origin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', httpStatus: 503, dispatchCertainty: 'NOT_SENT' as const },
  switchConsumed: false, restartSafe: true, routeAuthorized: true, budgetReady: true, sourceHasResult: false,
};

describe('one-way independent inference policy', () => {
  it('allows only proven provider failures under all restart gates', () => {
    expect(classifyInferenceFallback(evidence)).toBe('ELIGIBLE');
    for (const category of ['RATE_LIMIT_EXCEEDED', 'DAILY_QUOTA_EXCEEDED', 'TRANSPORT_FAILURE', 'PROVIDER_HOLD', 'PROVIDER_UNAVAILABLE']) {
      expect(classifyInferenceFallback({ ...evidence, failure: { ...evidence.failure, category, httpStatus: undefined } })).toBe('ELIGIBLE');
    }
    for (const flag of ['restartSafe', 'routeAuthorized', 'budgetReady']) {
      expect(classifyInferenceFallback({ ...evidence, [flag]: false })).toBe('BLOCKED');
    }
    for (const flag of ['switchConsumed', 'sourceHasResult']) {
      expect(classifyInferenceFallback({ ...evidence, [flag]: true })).toBe('BLOCKED');
    }
  });

  it('denies internal 503, unknown origin, backup failures and caller/lease/validation errors', () => {
    for (const failure of [
      { ...evidence.failure, origin: 'LOCAL' }, { ...evidence.failure, provider: 'openrouter' },
      { ...evidence.failure, origin: 'UNKNOWN' }, undefined,
      ...['CALLER_ABORTED', 'LOCAL_DEADLINE_EXCEEDED', 'TASK_LEASE_RENEWAL_FAILED', 'OWNER_WRITER_RENEWAL_FAILED',
        'MALFORMED_RESPONSE', 'BAD_REQUEST', 'AUTH_FAILED', 'UNKNOWN', 'QUOTA_EXCEEDED'].map(category => ({ ...evidence.failure, category })),
    ]) expect(classifyInferenceFallback({ ...evidence, failure })).toBe('BLOCKED');
  });

  it('allows authorized providers only before dispatch and never replays SENT or UNKNOWN including COUNT', () => {
    expect(classifyInferenceFallback({ ...evidence, failure: { provider: 'gemini', origin: 'PROVIDER', category: 'AUTH_FAILED',
      httpStatus: 403, phase: 'GENERATE', dispatchCertainty: 'NOT_SENT' } })).toBe('ELIGIBLE');
    expect(classifyInferenceFallback({ ...evidence, failure: { provider: 'gemini', origin: 'PROVIDER', category: 'RATE_LIMIT_EXCEEDED',
      httpStatus: 429, phase: 'GENERATE', dispatchCertainty: 'NOT_SENT' } })).toBe('ELIGIBLE');
    expect(classifyInferenceFallback({ ...evidence, failure: { provider: 'gemini', origin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR',
      httpStatus: 503, phase: 'COUNT_TOKENS', dispatchCertainty: 'UNKNOWN' } })).toBe('BLOCKED');
    expect(classifyInferenceFallback({ ...evidence, failure: { provider: 'gemini', origin: 'LOCAL_RUNTIME', category: 'LOCAL_DEADLINE_EXCEEDED',
      phase: 'GENERATE', dispatchCertainty: 'UNKNOWN' } })).toBe('BLOCKED');
    for (const provider of ['groq', 'deepseek']) {
      expect(classifyInferenceFallback({ ...evidence, failure: { ...evidence.failure, provider } })).toBe('ELIGIBLE');
      for (const dispatchCertainty of ['SENT', 'UNKNOWN', undefined] as const) {
        expect(classifyInferenceFallback({ ...evidence, failure: { ...evidence.failure, provider, dispatchCertainty } })).toBe('BLOCKED');
      }
    }
    for (const failure of [
      { provider: 'gemini', origin: 'PROVIDER', category: 'AUTH_FAILED', httpStatus: 403, phase: 'GENERATE', dispatchCertainty: 'SENT' },
      { provider: 'deepseek', origin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', httpStatus: 503, phase: 'GENERATE', dispatchCertainty: 'SENT' },
    ]) expect(classifyInferenceFallback({ ...evidence, failure })).toBe('BLOCKED');
  });

  it('derives stable independent IDs bound to lane, task, phase and decision', () => {
    const id = deriveFallbackCapabilityRequestId('COMPANION', 'turn-1', 'DECIDE', 1);
    expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u);
    expect(deriveFallbackCapabilityRequestId('COMPANION', 'turn-1', 'DECIDE', 1)).toBe(id);
    expect(deriveFallbackCapabilityRequestId('OPERATOR', 'turn-1', 'DECIDE', 1)).not.toBe(id);
    expect(deriveFallbackCapabilityRequestId('COMPANION', 'turn-2', 'DECIDE', 1)).not.toBe(id);
    expect(deriveFallbackCapabilityRequestId('COMPANION', 'turn-1', 'SYNTHESIZE', 1)).not.toBe(id);
    expect(deriveFallbackCapabilityRequestId('COMPANION', 'turn-1', 'DECIDE', 2)).not.toBe(id);
    expect(() => deriveFallbackCapabilityRequestId('COMPANION', 'turn-1', 'DECIDE', 0)).toThrow();
  });

  it('retains both branches in a strict non-payload claim and rejects invalid identities', () => {
    const sourceRequestId = '00000000-0000-4000-8000-000000000001';
    const backupRootRequestId = deriveFallbackCapabilityRequestId('COMPANION', 'turn-1', 'DECIDE', 1);
    const claim = { version: 1, workflowAttempt: 1, switchConsumed: true, activeProvider: 'openrouter',
      sourceRequestId, backupRootRequestId, activeRequestId: backupRootRequestId,
      sourceRevision: 1, claimedAt: '2026-11-17T01:00:00.000Z', reasonCode: 'PROVIDER_UNAVAILABLE',
      state: 'RUNNING', sourceRequestIds: [sourceRequestId], backupRequestIds: [backupRootRequestId] };
    expect(inferenceFallbackV1Schema.safeParse(claim).success).toBe(true);
    expect(inferenceFallbackV1Schema.safeParse({ ...claim, activeProvider: 'groq' }).success).toBe(true);
    expect(inferenceFallbackV1Schema.safeParse({ ...claim, activeProvider: 'deepseek' }).success).toBe(true);
    expect(inferenceFallbackV1Schema.safeParse({ ...claim, backupRootRequestId: sourceRequestId }).success).toBe(false);
    expect(inferenceFallbackV1Schema.safeParse({ ...claim, backupRequestIds: [sourceRequestId] }).success).toBe(false);
    expect(inferenceFallbackV1Schema.safeParse({ ...claim, prompt: 'must not be retained here' }).success).toBe(false);
    expect(inferenceFallbackV1Schema.safeParse({ ...claim, switchConsumed: false }).success).toBe(false);
  });
});
