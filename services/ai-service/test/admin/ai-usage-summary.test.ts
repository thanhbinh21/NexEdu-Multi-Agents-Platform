import { describe, expect, it, vi } from 'vitest';
import { readAiUsageSummary, readHistoricalAiUsageSummary, summarizeAiUsage, usageRange } from '../../src/admin/ai-usage-summary.js';
import { AdminAiController, projectAdminRuntimeReadResults, projectUnifiedRuntimeWorkload } from '../../src/admin/admin-ai.controller.js';

const attempt = (values = {}) => ({ phase: 'GENERATE', dispatchState: 'SETTLED', observedInputTokens: 10, observedOutputTokens: 3, ...values });
const request = (values = {}) => ({ id: 'a', requestId: 'request-a', callerService: 'ai-service', capability: 'research-text', provider: 'vibi',
  model: 'deepseek-v4-flash', purpose: null, status: 'SETTLED', routingSnapshot: null, attempts: [attempt()], ...values });

describe('actual AI usage summary', () => {
  it('projects Unified roles independently and marks failed sources unknown', () => {
    const projection = projectUnifiedRuntimeWorkload({
      runRows: [{ purpose: 'MAIN', status: 'RUNNING', count: 1 }, { purpose: 'UNEXPECTED', status: 'PRIVATE', count: 99 }],
      studyRows: null,
      analysisRows: [{ status: 'QUEUED', count: 2 }],
      conversationCount: null,
      from: '2026-11-21T00:00:00.000Z',
      asOf: '2026-11-28T00:00:00.000Z',
    });

    expect(projection).toMatchObject({
      conversationCount: null,
      partial: true,
      roles: {
        MAIN: { runs: { statuses: { RUNNING: 1 }, total: 1 }, work: null },
        STUDY: { work: { statuses: null, total: null } },
        ANALYSIS: { work: { statuses: { QUEUED: 2 }, total: 2 } },
      },
    });
    expect(JSON.stringify(projection)).not.toContain('PRIVATE');
    expect(JSON.stringify(projection)).not.toContain('UNEXPECTED');
  });
  it('keeps successful runtime metrics when legacy capability or task counters fail', () => {
    const workload = projectUnifiedRuntimeWorkload({ runRows: [], studyRows: [], analysisRows: [], conversationCount: 0,
      from: '2026-11-21T00:00:00.000Z', asOf: '2026-11-28T00:00:00.000Z' });
    const projection = projectAdminRuntimeReadResults({
      capabilities: { status: 'rejected', reason: new Error('private detail') },
      activeTasks: { status: 'rejected', reason: new Error('private detail') },
      heldUnknownAttempts: { status: 'fulfilled', value: 2 },
      unifiedRoutes: { status: 'rejected', reason: new Error('private detail') },
      unified: { status: 'fulfilled', value: workload },
    });

    expect(projection).toMatchObject({ providerDispatchEnabled: null, capabilities: null, activeTasks: null,
      heldUnknownAttempts: 2, unifiedRoutes: null, unified: workload });
    expect(JSON.stringify(projection)).not.toContain('private detail');
  });
  it('reports missing image accounting as unknown and keeps specialized outcomes truthful', () => {
    const summary = summarizeAiUsage([request({ capability: 'creator-path-thumbnail', status: 'THUMBNAIL_SETTLED', attempts: [] })]);
    expect(summary).toMatchObject({ succeeded: 1, inputTokens: null, outputTokens: null, physicalGenerateAttempts: null, unmeteredRequests: 1 });
  });
  it('distinguishes Career roadmap generation from analysis using the persisted operation', () => {
    expect(summarizeAiUsage([request({ capability: 'career-intelligence', routingSnapshot: { operation: 'ROADMAP_GENERATION' } })]).groups[0]?.capability)
      .toBe('career-roadmap-generation');
  });
  it('separates persisted Unified purposes and keeps legacy purpose unattributed', () => {
    const summary = summarizeAiUsage([
      request({ capability: 'companion-text', purpose: 'MAIN' }),
      request({ id: 'b', requestId: 'request-b', capability: 'companion-text', purpose: 'STUDY' }),
      request({ id: 'c', requestId: 'request-c', capability: 'companion-text', purpose: 'legacy-value' }),
    ]);

    expect(summary.groups.map((group) => group.purpose)).toEqual(['MAIN', 'STUDY', 'UNATTRIBUTED']);
    expect(summary.groups.reduce((sum, group) => sum + group.logicalRequests, 0)).toBe(summary.logicalRequests);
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
  it('counts physical GENERATE UNKNOWN attempts separately from request outcomes', () => {
    const summary = summarizeAiUsage([request({ status: 'FAILED', attempts: [
      attempt({ dispatchState: 'UNKNOWN', observedInputTokens: null, observedOutputTokens: null }),
      attempt({ phase: 'COUNT_TOKENS', dispatchState: 'UNKNOWN', observedInputTokens: null, observedOutputTokens: null }),
    ] })]);

    expect(summary.failed).toBe(1);
    expect(summary.unknown).toBe(0);
    expect(summary.physicalUnknownAttempts).toBe(1);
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
        physicalUnknownAttempts: 0,
        succeeded: 1, failed: 0, pending: 0, unknown: 0 } },
      { identity: { day: '2026-11-28', userKey: 'u_0123456789abcdef', capability: 'research-text', purpose: 'MAIN',
        logicalModel: 'deepseek-v4-flash', model: 'deepseek-v4-flash' }, counters: { providerRequests: 1, logicalRequests: 1,
        physicalGenerateAttempts: 1, countTokenAttempts: 0, knownInputTokens: 10, knownOutputTokens: 3,
        usageKnownAttempts: 1, usageUnknownAttempts: 0, unmeteredRequests: 0, physicalUnknownAttempts: 0,
        succeeded: 1, failed: 0, pending: 0, unknown: 0 } },
    ]) };
    const result = await readAiUsageSummary(db as never, usageRange('2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z'), {});
    expect((db.$queryRaw.mock.calls[0]?.[0] as { sql?: string }).sql).toContain('purpose');
    expect((db.$queryRaw.mock.calls[0]?.[0] as { sql?: string }).sql).toContain('physicalUnknownAttempts');
    expect(result.groups[0]).toMatchObject({ day: '2026-11-28', userKey: 'u_0123456789abcdef', capability: 'research-text', purpose: 'MAIN',
      logicalModel: 'deepseek-v4-flash', model: 'deepseek-v4-flash', logicalRequests: 1, inputTokens: 10, outputTokens: 3, incomplete: false });
    expect(result.groups[0]).not.toHaveProperty('email');
  });
  it('reports imported history separately from current accounting', async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValue([]) };
    const range = usageRange('2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z');
    await readAiUsageSummary(db as never, range, {});
    const sql = (db.$queryRaw.mock.calls[0]?.[0] as { sql?: string }).sql ?? '';
    expect(sql).toContain('FROM ai_provider_requests');
    expect(sql).not.toContain('ai_historical_usage_requests');
    await readHistoricalAiUsageSummary(db as never, range, {});
    const historicalSql = (db.$queryRaw.mock.calls[1]?.[0] as { sql?: string }).sql ?? '';
    expect(historicalSql).toContain('ai_historical_usage_requests');
    expect(historicalSql).toContain('ai_historical_usage_attempts');
    expect(historicalSql).toContain('observed_usd_micros');
    expect(historicalSql).toContain("'provider', r.provider");
    expect(historicalSql).toContain('costMissingAttempts');
    expect(historicalSql).toContain('costKnownAttempts');
    expect(historicalSql).toContain('reportedLatencyCount');
    expect(historicalSql).not.toContain('ai_provider_daily_usage');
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

it('keeps report-only history nested outside current usage totals', async () => {
  const counter = (requests: number) => ({ providerRequests: requests, logicalRequests: requests,
    physicalGenerateAttempts: requests, countTokenAttempts: 0, knownInputTokens: 9, knownOutputTokens: 4,
    pricedAttempts: 0, estimatedUsdMicros: 0, physicalUnknownAttempts: 0, usageKnownAttempts: requests,
    usageUnknownAttempts: 0, unmeteredRequests: 0, succeeded: requests, failed: 0, pending: 0, unknown: 0 });
  const prisma = { $queryRaw: vi.fn().mockImplementation((query: { sql?: string }) => Promise.resolve([
    { identity: {}, counters: counter(query.sql?.includes('ai_historical_usage_requests') ? 120 : 3) },
  ])) };
  const auth = { assertAdminActor: vi.fn().mockResolvedValue(undefined) };
  const controller = new AdminAiController(prisma as never, {} as never, auth as never);
  const status = vi.fn();
  const result = await controller.getUsage(undefined, undefined, {
    headers: { authorization: 'Bearer fixture', 'x-user-id': 'admin-fixture', 'x-trace-id': 'trace-usage' },
  }, { status }, 'summary', '2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z') as {
    data: { providerRequests: number; historical: { source: string; accountingAuthority: string; providerRequests: number } };
  };

  expect(status).toHaveBeenCalledWith(200);
  expect(result.data.providerRequests).toBe(3);
  expect(result.data.historical).toMatchObject({ source: 'NEON_AI_REPORT_ONLY', accountingAuthority: 'REPORT_ONLY', providerRequests: 120 });
});

it('A02: separates KNOWLEDGE_ANALYST from STUDY_COACH childTasks in runtime workload', async () => {
  const aiChildTaskGroupBy = vi.fn().mockImplementation(async ({ where }: { where: { kind?: string } }) => {
    if (where.kind === 'STUDY_COACH') return [{ status: 'RUNNING', _count: { _all: 3 } }];
    if (where.kind === 'KNOWLEDGE_ANALYST') return [{ status: 'COMPLETED', _count: { _all: 2 } }];
    return [];
  });
  const prisma = {
    aiRuntimeAuthority: { findUnique: vi.fn().mockResolvedValue(null) },
    learningOperatorTask: { count: vi.fn().mockResolvedValue(1) },
    aiProviderAttempt: { count: vi.fn().mockResolvedValue(4) },
    aiUnifiedRun: { groupBy: vi.fn().mockResolvedValue([]) },
    aiStudySession: { groupBy: vi.fn().mockResolvedValue([{ status: 'ACTIVE', _count: { _all: 5 } }]) },
    aiChildTask: { groupBy: aiChildTaskGroupBy },
    $queryRaw: vi.fn().mockResolvedValue([{ count: 2n }]),
  };
  const ai = {
    getRuntimeCapabilities: vi.fn().mockResolvedValue({ providerDispatchEnabled: true, capabilities: [] }),
    getUnifiedRuntimeRoutes: vi.fn().mockResolvedValue([]),
  };
  const auth = { assertAdminActor: vi.fn().mockResolvedValue(undefined) };
  const controller = new AdminAiController(prisma as never, ai as never, auth as never);
  vi.spyOn(controller as never, 'ensureAiReadGrant' as never).mockResolvedValue({ ok: true, userId: 'admin-1' } as never);
  const status = vi.fn();

  const res = await controller.getRuntime(
    { headers: { authorization: 'Bearer ok', 'x-user-id': 'admin-1', 'x-trace-id': 't-1' } },
    { status },
  );

  expect(status).toHaveBeenCalledWith(200);
  expect(aiChildTaskGroupBy).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ kind: 'KNOWLEDGE_ANALYST' }),
  }));
  expect(aiChildTaskGroupBy).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ kind: 'STUDY_COACH' }),
  }));
  const roles = (res as { data: { unified: { roles: Record<string, unknown> } } }).data.unified.roles;
  expect(roles.STUDY).toMatchObject({ work: { total: 5 }, childTasks: { total: 3 } });
  expect(roles.ANALYSIS).toMatchObject({ work: { total: 2 } });
});

it('LNK-02/03/04: normalizes career-roadmap-generation filter, uses partial ILIKE model filter, and groups provenance source in historical usage SQL', async () => {
  const db = { $queryRaw: vi.fn().mockResolvedValue([
    { identity: {}, counters: { providerRequests: 2, logicalRequests: 2, physicalGenerateAttempts: 2, countTokenAttempts: 0,
      knownInputTokens: 100, knownOutputTokens: 50, pricedAttempts: 1, estimatedUsdMicros: 500, physicalUnknownAttempts: 0,
      costKnownAttempts: 1, costMissingAttempts: 1, latency_count: 0, averageLatencyMs: null, usageKnownAttempts: 2,
      usageUnknownAttempts: 0, succeeded: 2, failed: 0, pending: 0, unknown: 0 } },
    { identity: { day: '2026-12-06', capability: 'career-roadmap-generation', purpose: 'ANALYSIS', provider: 'deepseek',
      logicalModel: 'deepseek-v4', model: 'deepseek-chat', source: 'SYNTHETIC_DEMO_REPORT_ONLY' },
      counters: { providerRequests: 2, logicalRequests: 2, physicalGenerateAttempts: 2, countTokenAttempts: 0,
      knownInputTokens: 100, knownOutputTokens: 50, pricedAttempts: 1, estimatedUsdMicros: 500, physicalUnknownAttempts: 0,
      costKnownAttempts: 1, costMissingAttempts: 1, reportedLatencyCount: 1, averageLatencyMs: 320, usageKnownAttempts: 2,
      usageUnknownAttempts: 0, succeeded: 2, failed: 0, pending: 0, unknown: 0 } },
  ]) };
  const range = usageRange('2026-11-28T00:00:00Z', '2026-12-06T00:00:00Z');
  const result = await readHistoricalAiUsageSummary(db as never, range, {
    capability: 'career-roadmap-generation',
    model: 'deep_seek',
  });
  const call = db.$queryRaw.mock.calls[0]?.[0] as { sql?: string; values?: unknown[] };
  const sql = call.sql ?? '';
  expect(sql).toMatch(/CASE WHEN r\.capability = 'career-intelligence'[\s\S]*THEN 'career-roadmap-generation' ELSE r\.capability END\)\s*=\s*\?/u);
  expect(sql).toContain("ESCAPE '!'");
  expect(sql).toContain("'source', r.source");
  expect(call.values).toContain('%deep!_seek%');
  expect(result.sources).toEqual(['SYNTHETIC_DEMO_REPORT_ONLY']);
});

it('LNK-04: returns complete empty historical fields and NONE source when 0 historical rows match', async () => {
  const db = { $queryRaw: vi.fn().mockResolvedValue([]) };
  const range = usageRange('2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z');
  const emptySummary = await readHistoricalAiUsageSummary(db as never, range, {});
  expect(emptySummary).toMatchObject({
    providerRequests: 0,
    costKnownAttempts: 0,
    costMissingAttempts: 0,
    observedCostUsdMicros: null,
    reportedLatencyCount: 0,
    averageLatencyMs: null,
    sources: [],
  });

  const controller = new AdminAiController({ $queryRaw: vi.fn().mockResolvedValue([]) } as never, {} as never,
    { assertAdminActor: vi.fn().mockResolvedValue(undefined) } as never);
  const status = vi.fn();
  const res = await controller.getUsage(undefined, undefined, {
    headers: { authorization: 'Bearer fixture', 'x-user-id': 'admin-fixture', 'x-trace-id': 't-empty' },
  }, { status }, 'summary', '2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z') as { data: { historical: { source: string } } };
  expect(status).toHaveBeenCalledWith(200);
  expect(res.data.historical.source).toBe('NONE');
});
