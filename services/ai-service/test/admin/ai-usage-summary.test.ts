import { describe, expect, it, vi } from 'vitest';
import { readAiUsageSummary, summarizeAiUsage, usageRange } from '../../src/admin/ai-usage-summary.js';
import { AdminAiController } from '../../src/admin/admin-ai.controller.js';

const attempt = (values = {}) => ({ phase: 'GENERATE', dispatchState: 'SETTLED', observedInputTokens: 10, observedOutputTokens: 3, ...values });
const request = (values = {}) => ({ id: 'a', requestId: 'request-a', callerService: 'ai-service', capability: 'research-text', provider: 'vibi',
  model: 'deepseek-v4-flash', status: 'SETTLED', routingSnapshot: null, attempts: [attempt()], ...values });

describe('actual AI usage summary', () => {
  it('reports missing image accounting as unknown and keeps specialized outcomes truthful', () => {
    const summary = summarizeAiUsage([request({ capability: 'creator-path-thumbnail', status: 'THUMBNAIL_SETTLED', attempts: [] })]);
    expect(summary).toMatchObject({ succeeded: 1, inputTokens: null, outputTokens: null, physicalGenerateAttempts: null, unmeteredRequests: 1 });
  });
  it('distinguishes Career roadmap generation from analysis using the persisted operation', () => {
    expect(summarizeAiUsage([request({ capability: 'career-intelligence', routingSnapshot: { operation: 'ROADMAP_GENERATION' } })]).groups[0]?.capability)
      .toBe('career-roadmap-generation');
  });
  it('does not turn unknown usage into zero or count COUNT_TOKENS as generation consumption', () => {
    const summary = summarizeAiUsage([request({ attempts: [attempt({ phase: 'COUNT_TOKENS', observedInputTokens: 100 }),
      attempt(), attempt({ dispatchState: 'UNKNOWN', observedInputTokens: null, observedOutputTokens: null })] })]);
    expect(summary.inputTokens).toBeNull();
    expect(summary.knownInputTokens).toBe(10);
    expect(summary.knownTotalTokens).toBe(13);
    expect(summary.estimatedCostUsdMicros).toBeNull();
    expect(summary.pricedAttempts).toBe(0);
    expect(summary.physicalGenerateAttempts).toBe(2);
    expect(summary.countTokenAttempts).toBe(1);
    expect(summary.usageUnknownAttempts).toBe(1);
    expect(summary.incomplete).toBe(true);
  });
  it('aggregates estimated cost only from attempts with positive recorded unit pricing', () => {
    const summary = summarizeAiUsage([
      request({ attempts: [attempt({ observedUsdMicros: 1200 }), attempt({ observedUsdMicros: 0 })] }),
    ]);
    expect(summary.pricedAttempts).toBe(1);
    expect(summary.unpricedAttempts).toBe(1);
    expect(summary.estimatedCostUsdMicros).toBe(1200);
  });
  it('deduplicates fallback lineage and keeps raw gateway and model groups', () => {
    const summary = summarizeAiUsage([request({ status: 'FAILED', attempts: [attempt({ observedInputTokens: 5 })] }),
      request({ id: 'b', requestId: 'request-b', provider: 'groq', model: 'openai/gpt-oss-120b', routingSnapshot: { fallbackRootRequestId: 'request-a' } })]);
    expect(summary.providerRequests).toBe(2);
    expect(summary.logicalRequests).toBe(1);
    expect(summary.succeeded).toBe(1);
    expect(summary.successRate).toBe(1);
    expect(summary.groups).toHaveLength(2);
    expect(summary.knownInputTokens).toBe(15);
  });
  it('reports no denominator as null and a proven empty range as zero tokens', () => {
    expect(summarizeAiUsage([])).toMatchObject({ successRate: null, inputTokens: 0, outputTokens: 0, logicalRequests: 0 });
    expect(summarizeAiUsage([request({ status: 'UNKNOWN' })])).toMatchObject({ successRate: null, unknown: 1 });
  });
  it('bounds dates and keeps an exclusive UTC end', () => {
    expect(usageRange('2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z').to.toISOString()).toBe('2026-11-02T00:00:00.000Z');
    expect(() => usageRange('2020-01-01', '2026-11-02')).toThrow();
    expect(() => usageRange('wrong', undefined)).toThrow();
  });
  it('returns composite user, feature, model, ICT-day rows with a privacy-safe user key', async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValue([
      { identity: {}, counters: { providerRequests: 1, logicalRequests: 1, physicalGenerateAttempts: 1, countTokenAttempts: 0,
        knownInputTokens: 10, knownOutputTokens: 3, usageKnownAttempts: 1, usageUnknownAttempts: 0, unmeteredRequests: 0,
        succeeded: 1, failed: 0, pending: 0, unknown: 0 } },
      { identity: { day: '2026-11-28', userKey: 'u_0123456789abcdef', capability: 'research-text',
        logicalModel: 'deepseek-v4-flash', model: 'deepseek-v4-flash' }, counters: { providerRequests: 1, logicalRequests: 1,
        physicalGenerateAttempts: 1, countTokenAttempts: 0, knownInputTokens: 10, knownOutputTokens: 3,
        usageKnownAttempts: 1, usageUnknownAttempts: 0, unmeteredRequests: 0, succeeded: 1, failed: 0, pending: 0, unknown: 0 } },
    ]) };
    const result = await readAiUsageSummary(db as never, usageRange('2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z'), {});
    expect(result.groups[0]).toMatchObject({ day: '2026-11-28', userKey: 'u_0123456789abcdef', capability: 'research-text',
      logicalModel: 'deepseek-v4-flash', model: 'deepseek-v4-flash', logicalRequests: 1, inputTokens: 10, outputTokens: 3, incomplete: false });
    expect(result.groups[0]).not.toHaveProperty('email');
  });
});

it('checks the current ENV Admin before reading the usage ledger', async () => {
  const prisma = { $queryRaw: vi.fn() };
  const auth = { assertAdminActor: vi.fn().mockRejectedValue({ statusCode: 403 }) };
  const controller = new AdminAiController(prisma as never, {} as never, auth as never);
  const status = vi.fn();

  const result = await controller.getUsage(undefined, undefined, {
    headers: { authorization: 'Bearer fixture', 'x-user-id': 'admin-fixture', 'x-trace-id': 'trace-usage' },
  }, { status }, 'summary');

  expect(auth.assertAdminActor).toHaveBeenCalledWith('fixture', 'admin-fixture', 'trace-usage');
  expect(status).toHaveBeenCalledWith(403);
  expect(result).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-usage' });
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});
