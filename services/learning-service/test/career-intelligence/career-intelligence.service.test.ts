import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';

const { getPublicRoadmapCatalog, importPublicJdUrl } = vi.hoisted(() => ({ getPublicRoadmapCatalog: vi.fn(), importPublicJdUrl: vi.fn() }));
vi.mock('../../src/roadmap/course-roadmap-client.js', () => ({ getPublicRoadmapCatalog }));
vi.mock('../../src/career-intelligence/public-jd-import.js', () => ({ importPublicJdUrl }));

import { CareerIntelligenceService } from '../../src/career-intelligence/career-intelligence.service.js';

const dataset = {
  id: 'catalog',
  items: [{ id: 'sql', title: 'SQL', aliases: [], tags: [], content: {
    scope: 'SQL fundamentals', inScope: ['SQL basics'], outOfScope: [], outcomes: [{ id: 'outcome', description: 'SQL basics' }], coreIdeas: [], sourceIds: [],
  }, provenance: { derivation: 'NEXEDU_AUTHORED', topic: 'SQL', sourceIds: [], accessedAt: '2026-01-01', sourceRevision: '1', editorId: 'editor' } }],
  roadmaps: [{ id: 'backend', slug: 'backend', title: 'Backend', description: 'Backend', kind: 'SKILL_BASED', status: 'SUPPORTED',
    scope: { audience: 'Learner', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], choiceSets: [], branches: [],
    placements: [{ id: 'placement', itemId: 'sql', groupId: 'main', order: 0, importance: 'REQUIRED', context: '' }], relations: [], links: [], coverageManifest: { requirements: [], benchmarks: [] } }],
  sources: [], resources: [], itemResourceMappings: [],
};

function prisma() {
  const tx = {
    $queryRaw: vi.fn(async () => [{ id: 'reserved' }]),
    $executeRaw: vi.fn(async () => 1),
    careerAiUsageReceipt: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: 'receipt' })),
      update: vi.fn(async () => ({ id: 'receipt' })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  const $transaction = vi.fn(async (run: (client: typeof tx) => unknown, _options?: { maxWait?: number; timeout?: number }) => run(tx));
  return { ...tx, $transaction, tx };
}

function configureGroq() {
  vi.stubEnv('CAREER_AI_ENABLED', 'true');
  vi.stubEnv('CAREER_AI_PROVIDER', 'groq');
  vi.stubEnv('CAREER_AI_MODEL', 'openai/gpt-oss-120b');
  vi.stubEnv('CAREER_AI_CONSENT_TERMS_VERSION', 'groq-career-v1');
  vi.stubEnv('CAREER_AI_CONSENT_DISCLOSURE', 'Groq processes this reviewed text; sent data cannot be recalled.');
  vi.stubEnv('CAREER_AI_INPUT_USD_PER_1M_TOKENS', '0.15');
  vi.stubEnv('CAREER_AI_OUTPUT_USD_PER_1M_TOKENS', '0.60');
  vi.stubEnv('GROQ_API_KEY', 'mock-key');
}

function providerResponse(content: unknown) {
  return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(content) } }],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('CareerIntelligenceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicRoadmapCatalog.mockResolvedValue({ dataset });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.useRealTimers(); });

  it('keeps public JD URL import disabled unless explicitly enabled', async () => {
    vi.stubEnv('CAREER_JD_URL_ENABLED', 'false');
    const service = new CareerIntelligenceService(prisma() as never);

    await expect(service.importJd('learner-1', 'https://jobs.example.test/role'))
      .rejects.toMatchObject({ code: 'JD_URL_IMPORT_DISABLED_PASTE_TEXT', statusCode: 503 });
    expect(importPublicJdUrl).not.toHaveBeenCalled();
  });

  it('keeps deterministic analysis available and never dispatches without a versioned consent grant', async () => {
    configureGroq();
    vi.stubGlobal('fetch', vi.fn());
    const service = new CareerIntelligenceService(prisma() as never);

    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, consent: true, commandId: 'request-1',
    });

    expect(result.provider).toMatchObject({ requested: true, used: false, status: 'FALLBACK', reason: 'AI_CONSENT_REQUIRED' });
    expect(result.requirements.map((requirement) => requirement.label)).toEqual(['SQL']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects duplicate CV, JD, or goal source kinds before catalog retrieval', async () => {
    const service = new CareerIntelligenceService(prisma() as never);

    await expect(service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'CV', text: 'SQL' }, { kind: 'CV', text: 'Java' }],
    })).rejects.toMatchObject({ code: 'DUPLICATE_CAREER_SOURCE_KIND', statusCode: 400 });
    expect(getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('rejects a reused request ID when the provider consent or policy changes', async () => {
    configureGroq();
    vi.stubGlobal('fetch', vi.fn(async () => providerResponse({ mentions: [
      { sourceIndex: 0, start: 9, end: 12, label: 'SQL', priority: 'MUST', negated: false, alternativeGroup: null, scope: null, ambiguityReason: null },
    ] })));
    const database = prisma();
    const receipt = { id: 'receipt', status: 'RESERVED', reservedUsdMicros: 80_000n, requestHash: '' };
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(receipt as never);
    const service = new CareerIntelligenceService(database as never);
    const input = {
      sources: [{ kind: 'JD' as const, text: 'Required SQL.' }], useAi: true, commandId: 'request-policy-change',
      consent: { accepted: true as const, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    };

    const first = await service.analyzeCareerSources('learner-1', input);
    expect(first.provider.status).toBe('USED');
    receipt.requestHash = database.tx.careerAiUsageReceipt.create.mock.calls[0]![0].data.requestHash;
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(receipt as never);
    vi.stubEnv('CAREER_AI_MODEL', 'openai/gpt-oss-120b-v2');
    vi.stubEnv('CAREER_AI_CONSENT_TERMS_VERSION', 'groq-career-v2');

    const second = await service.analyzeCareerSources('learner-1', {
      ...input,
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b-v2', termsVersion: 'groq-career-v2' },
    });

    expect(second.provider.reason).toBe('AI_REQUEST_ID_CONFLICT');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('uses local deterministic extraction when the public catalog is unavailable', async () => {
    configureGroq();
    vi.stubGlobal('fetch', vi.fn());
    getPublicRoadmapCatalog.mockRejectedValueOnce(new Error('catalog unavailable'));
    const service = new CareerIntelligenceService(prisma() as never);

    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'request-catalog-down',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ requested: true, used: false, status: 'FALLBACK', reason: 'AI_CATALOG_UNAVAILABLE' });
    expect(result.requirements.map((requirement) => requirement.label)).toEqual(['SQL']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('redacts reviewed PII, validates exact evidence spans, and reserves then settles one bounded Groq call', async () => {
    configureGroq();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => providerResponse({ mentions: [
      { sourceIndex: 0, start: 'Contact me at user@example.com. Required '.length, end: 'Contact me at user@example.com. Required SQL'.length,
        label: 'SQL', priority: 'MUST', negated: false, alternativeGroup: null, scope: null, ambiguityReason: null },
    ] }));
    vi.stubGlobal('fetch', fetchMock);
    const database = prisma();
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'receipt', status: 'RESERVED', reservedUsdMicros: 80_000n } as never);
    const service = new CareerIntelligenceService(database as never);
    const text = 'Contact me at user@example.com. Required SQL.';
    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text }], useAi: true, commandId: 'request-2',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ requested: true, used: true, status: 'USED' });
    expect(result.requirements[0]).toMatchObject({ label: 'SQL', sourceText: 'SQL', confirmed: false, start: text.indexOf('SQL') });
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
    expect(JSON.stringify(body)).not.toContain('user@example.com');
    expect(body.max_completion_tokens).toBe(2000);
    expect(body.reasoning_effort).toBe('low');
    expect(database.tx.careerAiUsageReceipt.create).toHaveBeenCalledOnce();
    expect(database.tx.careerAiUsageReceipt.update).toHaveBeenCalledOnce();
    const cleanupQueries = database.tx.$executeRaw.mock.calls.slice(0, 2);
    expect(cleanupQueries.map(([parts]) => Array.from(parts).join(''))).toEqual([
      expect.stringContaining('created_at <'),
      expect.stringContaining('day <'),
    ]);
    expect(cleanupQueries.map((call) => call.at(-1))).toEqual([100, 100]);
  });

  it('returns only bounded redacted context for a negative CV claim without changing its meaning', async () => {
    configureGroq();
    const text = 'No experience with SQL; contact user@example.com for details.';
    const start = text.indexOf('SQL');
    vi.stubGlobal('fetch', vi.fn(async () => providerResponse({ mentions: [
      { sourceIndex: 0, start, end: start + 3, label: 'SQL', priority: 'UNSPECIFIED', negated: false, alternativeGroup: null, scope: null, ambiguityReason: null },
    ] })));
    const database = prisma();
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'receipt', status: 'RESERVED', reservedUsdMicros: 80_000n } as never);
    const service = new CareerIntelligenceService(database as never);

    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'CV', text }], useAi: true, commandId: 'negative-cv-context',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.requirements[0]).toMatchObject({
      label: 'SQL', negated: false, evidenceState: 'UNKNOWN', evidenceContext: 'No experience with SQL',
    });
    expect(result.requirements[0]?.evidenceContext).not.toContain('user@example.com');
  });

  it('cleans expired usage at startup while idle using UTC expiry cutoffs and one batch per table', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-16T09:30:00.000Z'));
    const database = prisma();
    const service = new CareerIntelligenceService(database as never);

    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);

    expect(database.$transaction).toHaveBeenCalledOnce();
    expect(database.$transaction.mock.calls[0]?.[1]?.timeout).toBeGreaterThan(0);
    expect(database.tx.$executeRaw).toHaveBeenCalledTimes(2);
    const [receipts, dailyUsage] = database.tx.$executeRaw.mock.calls;
    expect(Array.from(receipts![0]).join('')).toContain('created_at <');
    expect(receipts![1]).toEqual(new Date('2026-09-16T09:30:00.000Z'));
    expect(receipts!.at(-1)).toBe(100);
    expect(Array.from(dailyUsage![0]).join('')).toContain('day <');
    expect(dailyUsage![1]).toEqual(new Date('2026-09-16T00:00:00.000Z'));
    expect(dailyUsage!.at(-1)).toBe(100);

    service.onModuleDestroy();
  });

  it('does not overlap a cleanup run and drains at most one batch per periodic tick', async () => {
    vi.useFakeTimers();
    let releaseFirstRun!: () => void;
    let finishFirstRun!: () => void;
    const firstRunBlocked = new Promise<void>((resolve) => { releaseFirstRun = resolve; });
    const firstRunFinished = new Promise<void>((resolve) => { finishFirstRun = resolve; });
    const database = prisma();
    database.$transaction.mockImplementation(async (run) => {
      if (database.$transaction.mock.calls.length === 1) await firstRunBlocked;
      const result = await run(database.tx);
      if (database.$transaction.mock.calls.length === 1) finishFirstRun();
      return result;
    });
    const service = new CareerIntelligenceService(database as never);

    service.onModuleInit();
    expect(database.$transaction).toHaveBeenCalledOnce();
    await vi.advanceTimersToNextTimerAsync();
    expect(database.$transaction).toHaveBeenCalledOnce();

    releaseFirstRun();
    await firstRunFinished;
    await vi.advanceTimersToNextTimerAsync();
    await vi.advanceTimersByTimeAsync(0);

    expect(database.$transaction).toHaveBeenCalledTimes(2);
    expect(database.tx.$executeRaw).toHaveBeenCalledTimes(4);
    service.onModuleDestroy();
  });

  it('logs cleanup failures without error details and retries on the next tick', async () => {
    vi.useFakeTimers();
    const database = prisma();
    database.$transaction.mockRejectedValueOnce(new Error('user@example.com database details'));
    const loggerError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const service = new CareerIntelligenceService(database as never);

    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);
    expect(loggerError).toHaveBeenCalledWith('Career AI usage cleanup failed.');
    expect(JSON.stringify(loggerError.mock.calls)).not.toContain('user@example.com');

    await vi.advanceTimersToNextTimerAsync();
    await vi.advanceTimersByTimeAsync(0);

    expect(database.$transaction).toHaveBeenCalledTimes(2);
    expect(database.tx.$executeRaw).toHaveBeenCalledTimes(2);
    service.onModuleDestroy();
  });

  it('clears the periodic cleanup timer when the module shuts down', async () => {
    vi.useFakeTimers();
    const database = prisma();
    const service = new CareerIntelligenceService(database as never);

    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);

    service.onModuleDestroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the reservation and returns deterministic fallback when analysis reaches its deadline before settlement', async () => {
    configureGroq();
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => {
      vi.setSystemTime(Date.now() + 10_000);
      return providerResponse({ mentions: [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    const database = prisma();
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null);
    const service = new CareerIntelligenceService(database as never);

    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'request-late-settlement',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ used: false, status: 'FALLBACK', reason: 'AI_DEADLINE_EXCEEDED' });
    expect(database.$transaction).toHaveBeenCalledOnce();
    expect(database.tx.careerAiUsageReceipt.update).not.toHaveBeenCalled();
  });

  it('bounds settlement transactions by the remaining deadline and retains an uncertain reservation on timeout', async () => {
    configureGroq();
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => {
      vi.setSystemTime(Date.now() + 8_000);
      return providerResponse({ mentions: [] });
    }));
    const database = prisma();
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null);
    database.$transaction.mockImplementationOnce(async (run: (client: typeof database.tx) => unknown) => run(database.tx));
    database.$transaction.mockImplementationOnce(async (_run: (client: typeof database.tx) => unknown, options?: { maxWait?: number; timeout?: number }) => {
      expect(options?.maxWait).toBeGreaterThan(0);
      expect(options?.maxWait).toBeLessThanOrEqual(2_000);
      expect(options?.timeout).toBeGreaterThan(0);
      expect(options?.timeout).toBeLessThanOrEqual(2_000);
      vi.setSystemTime(Date.now() + 2_000);
      throw new Error('transaction timeout');
    });
    const service = new CareerIntelligenceService(database as never);

    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'request-settlement-timeout',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ used: false, status: 'FALLBACK', reason: 'AI_DEADLINE_EXCEEDED' });
    expect(database.tx.careerAiUsageReceipt.update).not.toHaveBeenCalled();
    expect(database.tx.careerAiUsageReceipt.updateMany).not.toHaveBeenCalled();
  });

  it('falls back when the provider invents a span that does not match the reviewed source', async () => {
    configureGroq();
    vi.stubGlobal('fetch', vi.fn(async () => providerResponse({ mentions: [
      { sourceIndex: 0, start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, alternativeGroup: null, scope: null, ambiguityReason: null },
    ] })));
    const service = new CareerIntelligenceService(prisma() as never);
    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'request-3',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ used: false, status: 'FALLBACK', reason: 'AI_PROVIDER_INVALID_OUTPUT' });
    expect(result.requirements.map((requirement) => requirement.label)).toEqual(['SQL']);
  });

  it('falls back to deterministic extraction with AI_EMPTY_OUTPUT_FALLBACK when AI returns valid empty mentions', async () => {
    configureGroq();
    vi.stubGlobal('fetch', vi.fn(async () => providerResponse({ mentions: [] })));
    const database = prisma();
    const receipt = { id: 'receipt-empty', status: 'RESERVED', reservedUsdMicros: 80_000n, requestHash: '' };
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(receipt as never);
    const service = new CareerIntelligenceService(database as never);
    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL and Docker.' }], useAi: true, commandId: 'request-empty-ai',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ used: false, status: 'FALLBACK', reason: 'AI_EMPTY_OUTPUT_FALLBACK' });
    expect(result.requirements.map((r) => r.label)).toEqual(['SQL', 'Docker']);
    expect(database.tx.careerAiUsageReceipt.create).toHaveBeenCalledOnce();
    expect(database.tx.careerAiUsageReceipt.update).toHaveBeenCalledOnce();
  });

  it('reports empty AI extraction as fallback while accounting for its provider cost', async () => {
    configureGroq();
    vi.stubGlobal('fetch', vi.fn(async () => providerResponse({ mentions: [] })));
    const database = prisma();
    const receipt = { id: 'receipt-both-empty', status: 'RESERVED', reservedUsdMicros: 80_000n };
    database.tx.careerAiUsageReceipt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(receipt as never);
    const service = new CareerIntelligenceService(database as never);
    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'General communication and teamwork.' }], useAi: true, commandId: 'request-both-empty',
      consent: { accepted: true, provider: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-career-v1' },
    });

    expect(result.provider).toMatchObject({ used: false, status: 'FALLBACK', reason: 'AI_EMPTY_OUTPUT_FALLBACK' });
    expect(result.requirements).toEqual([]);
    expect(database.tx.careerAiUsageReceipt.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: receipt.id },
      data: expect.objectContaining({ status: 'SUCCEEDED', actualUsdMicros: 45n, outcome: 'EMPTY_OUTPUT' }),
    }));
  });
});
