import { describe, expect, it } from 'vitest';
import { mapHistoricalUsageAttempt, mapHistoricalUsageRequest } from '../../scripts/development/ai-usage-history.mjs';

describe('AI report-only usage history projection', () => {
  it('keeps measured values and exact zero versus NULL cost without copying request payloads', () => {
    const request = mapHistoricalUsageRequest({
      id: 'source-request-1', request_id: 'request-1', caller_service: 'learning-service',
      capability: 'research-text', purpose: 'ANALYSIS', provider: 'deepseek', model: 'deepseek-v4-flash',
      status: 'FAILED', created_at: new Date('2026-12-01T12:00:00Z'), updated_at: new Date('2026-12-01T12:00:04Z'),
      routing_snapshot: { logicalModelId: 'deepseek-v4-flash', userPrompt: 'private prompt' },
      owner_resource_ref: 'private-owner', result: { answer: 'private answer' }, latency_ms: null,
    });
    const zeroCost = mapHistoricalUsageAttempt({
      id: 'source-attempt-1', request_row_id: 'source-request-1', attempt_number: 1,
      attempt_id: 'attempt-1', phase: 'GENERATE', dispatch_state: 'SETTLED',
      observed_input_tokens: 32, observed_output_tokens: 11, observed_usd_micros: 0,
      outcome: 'completed', provider_request_id: 'provider-request-1',
      created_at: new Date('2026-12-01T12:00:01Z'), settled_at: new Date('2026-12-01T12:00:04Z'), latency_ms: null,
    });
    const unknownCost = mapHistoricalUsageAttempt({
      id: 'source-attempt-2', request_row_id: 'source-request-1', attempt_number: 2,
      attempt_id: 'attempt-2', phase: 'GENERATE', dispatch_state: 'UNKNOWN',
      observed_input_tokens: null, observed_output_tokens: null, observed_usd_micros: null,
      outcome: null, provider_request_id: null,
      created_at: new Date('2026-12-01T12:00:02Z'), settled_at: null, latency_ms: null,
    });

    expect(request).toMatchObject({ id: 'source-request-1', requestId: 'request-1', provider: 'deepseek',
      model: 'deepseek-v4-flash', status: 'FAILED', latencyMs: null });
    expect(request.routingSnapshot).toEqual({ logicalModelId: 'deepseek-v4-flash' });
    expect(request).not.toHaveProperty('ownerResourceRef');
    expect(JSON.stringify(request)).not.toContain('private');
    expect(zeroCost).toMatchObject({ observedInputTokens: 32, observedOutputTokens: 11, observedUsdMicros: 0n, latencyMs: null });
    expect(unknownCost).toMatchObject({ observedInputTokens: null, observedOutputTokens: null, observedUsdMicros: null,
      dispatchState: 'UNKNOWN', settledAt: null });
    expect(request.sourceHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('retains a latency value only when the source explicitly provides one', () => {
    const row = mapHistoricalUsageAttempt({ id: 'attempt-3', request_row_id: 'source-request-1', attempt_number: 3,
      attempt_id: 'attempt-3', phase: 'GENERATE', dispatch_state: 'SETTLED', observed_input_tokens: 1,
      observed_output_tokens: 2, observed_usd_micros: null, outcome: 'completed', provider_request_id: null,
      created_at: new Date('2026-12-01T12:00:00Z'), settled_at: new Date('2026-12-01T12:00:03Z'), latency_ms: 987 });
    expect(row.latencyMs).toBe(987);
  });
});
