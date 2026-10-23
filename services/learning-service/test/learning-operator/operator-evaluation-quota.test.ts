import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { QuotaGuard, validateQuotaConfig } from '../../scripts/learning-operator-quota.js';

const proof = {
  observedAt: '2026-10-21T00:00:00.000Z', source: 'PO_DIRECT_GROQ_CONSOLE_CONFIRMATION', plan: 'Free', monthlyUsd: 0,
  organization: 'Personal', project: 'Default Project', inheritsOrganizationLimits: true, model: 'openai/gpt-oss-120b',
  limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
};
const proofBytes = Buffer.from(JSON.stringify(proof));
const config = {
  schemaVersion: 1, provider: 'groq', model: 'openai/gpt-oss-120b', freeTierVerified: true, paidUsd: 0,
  proofPath: 'groq-console-confirmation.json', proofSha256: createHash('sha256').update(proofBytes).digest('hex'),
  maxRequests: 3, batchTokenBudget: 200000, maxInputTokens: 131072, maxOutputTokens: 2000,
  rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000, minRequestIntervalMs: 2100, logPath: 'provider-usage.jsonl',
} as const;

describe('Groq quota enforcement preloader', () => {
  it('requires a hash-bound free plan proof and exact provider/model/limit match', () => {
    expect(() => validateQuotaConfig(config, proofBytes)).not.toThrow();
    expect(() => validateQuotaConfig({ ...config, paidUsd: 1 }, proofBytes)).toThrow(/free|paid/i);
    expect(() => validateQuotaConfig({ ...config, proofSha256: '0'.repeat(64) }, proofBytes)).toThrow(/proof|hash/i);
    expect(() => validateQuotaConfig({ ...config, model: 'openai/gpt-oss-20b' }, proofBytes)).toThrow(/model/i);
    expect(() => validateQuotaConfig({ ...config, tpm: 8001 }, proofBytes)).toThrow(/quota|limit/i);
    expect(() => validateQuotaConfig({ ...config, maxOutputTokens: 1_024 }, proofBytes)).not.toThrow();
    expect(() => validateQuotaConfig({ ...config, maxOutputTokens: 2_001 }, proofBytes)).toThrow(/quota|token/i);
    expect(() => validateQuotaConfig({ ...config, priorJournalPaths: [{ path: 'prior.jsonl', sha256: '0'.repeat(64) }] }, proofBytes)).not.toThrow();
    expect(() => validateQuotaConfig({ ...config, priorJournalPaths: [{ path: 'prior.jsonl', sha256: 'bad' }] }, proofBytes)).toThrow(/quota|token/i);
  });

  it('reserves input plus output bounds, releases only measured usage, and halts on unknown usage', async () => {
    const guard = new QuotaGuard(config, { now: () => 10_000, wait: async () => undefined });
    const first = await guard.reserve(undefined, 1000);
    expect(guard.snapshot().reservedTokens).toBe(133072);
    await expect(guard.reserve()).rejects.toThrow(/in.flight/i);
    await guard.settle(first, { status: 200, usage: { prompt_tokens: 1000, completion_tokens: 250, total_tokens: 1250 } });
    expect(guard.snapshot().usedTokens).toBe(1250);
    const second = await guard.reserve(undefined, 1000);
    await guard.settle(second, { status: 200 });
    expect(guard.snapshot().halted).toBe(true);
    expect(guard.snapshot().reservedTokens).toBe(133072);
    await expect(guard.reserve()).rejects.toThrow(/halt/i);
  });

  it('reports an oversized TPM estimate as a typed denial before dispatch', async () => {
    const guard = new QuotaGuard(config, { now: () => 10_000, wait: async () => undefined });
    const error = await guard.reserve(undefined, 7_000, 21_000).catch(value => value as Error & {
      code?: string; dispatchState?: string; quota?: Record<string, unknown>;
    });

    expect(error).toMatchObject({
      code: 'NEXEDU_LOCAL_QUOTA_DENIAL',
      dispatchState: 'NOT_DISPATCHED',
      quota: { predicate: 'PER_REQUEST_TPM', requestBytes: 21_000, estimatedInputTokens: 7_000, estimatedTpmTokens: 9_000 },
    });
    expect(guard.snapshot()).toMatchObject({ calls: 0, reservedTokens: 0, halted: false });
  });

  it('waits within the existing call window for rolling TPM headroom', async () => {
    let now = 10_000;
    const waits: number[] = [];
    const journal: Record<string, unknown>[] = [];
    const guard = new QuotaGuard(config, {
      now: () => now,
      wait: async ms => { waits.push(ms); now += ms; },
      writeJournal: async row => { journal.push(row); },
    });
    const first = await guard.reserve(undefined, 1_000);
    await guard.settle(first, { status: 200, usage: { prompt_tokens: 6_000, completion_tokens: 1_000, total_tokens: 7_000 } });
    now += 50_000;

    const next = await guard.reserve(undefined, 1_000);

    expect(waits).toContain(10_000);
    expect(next.estimatedTpmTokens).toBe(3_000);
    expect(guard.snapshot()).toMatchObject({ calls: 2, halted: false });
    expect(journal.filter(row => row.event === 'RESERVE')).toHaveLength(2);
  });

  it('returns a typed local denial when rolling TPM cannot recover within 15 seconds', async () => {
    let now = 10_000;
    const guard = new QuotaGuard(config, { now: () => now, wait: async ms => { now += ms; } });
    const first = await guard.reserve(undefined, 1_000);
    await guard.settle(first, { status: 200, usage: { prompt_tokens: 6_000, completion_tokens: 1_000, total_tokens: 7_000 } });

    const error = await guard.reserve(undefined, 1_000, 3_000).catch(value => value as Error & {
      code?: string; dispatchState?: string; quota?: Record<string, unknown>;
    });

    expect(error).toMatchObject({
      code: 'NEXEDU_LOCAL_QUOTA_DENIAL',
      dispatchState: 'NOT_DISPATCHED',
      quota: { predicate: 'ROLLING_TPM_WAIT', requestBytes: 3_000, estimatedInputTokens: 1_000, estimatedTpmTokens: 3_000 },
    });
    expect(guard.snapshot()).toMatchObject({ calls: 1, reservedTokens: 0, halted: false });
  });

  it('uses the requested output cap instead of the profile maximum for rolling TPM admission', async () => {
    let now = 10_000;
    const guard = new QuotaGuard({ ...config, maxOutputTokens: 2_000 }, {
      now: () => now, wait: async ms => { now += ms; },
    });
    const first = await guard.reserve(undefined, 2_142, 6_426, 1_024);
    await guard.settle(first, { status: 200, usage: { prompt_tokens: 4_000, completion_tokens: 599, total_tokens: 4_599 } });

    const next = await guard.reserve(undefined, 2_142, 6_426, 1_024);

    expect(next.estimatedTpmTokens).toBe(3_166);
    expect(guard.snapshot()).toMatchObject({ calls: 2, usedTokens: 4_599, halted: false });
  });

  it('fails closed without replacing a local denial when its DENY journal write fails', async () => {
    const guard = new QuotaGuard(config, { now: () => 10_000, wait: async () => undefined,
      writeJournal: async () => { throw new Error('journal unavailable'); } });
    const denial = await guard.reserve(undefined, 7_000, 21_000).catch(value => value as Error & {
      code?: string; dispatchState?: string; quota?: Record<string, unknown>;
    });

    await expect(guard.recordDenial(denial as never)).resolves.toBeUndefined();
    expect(denial).toMatchObject({ code: 'NEXEDU_LOCAL_QUOTA_DENIAL', dispatchState: 'NOT_DISPATCHED' });
    expect(guard.snapshot()).toMatchObject({ halted: true, haltReason: 'JOURNAL_FAILURE', calls: 0, reservedTokens: 0 });
    const blocked = await guard.reserve().catch(value => value as Error & { code?: string; dispatchState?: string; quota?: Record<string, unknown> });
    expect(blocked).toMatchObject({ code: 'NEXEDU_LOCAL_QUOTA_DENIAL', dispatchState: 'NOT_DISPATCHED', quota: { predicate: 'GUARD_HALTED' } });
  });

  it('keeps cancellation during quota admission typed as not dispatched', async () => {
    const controller = new AbortController();
    let now = 10_000;
    const guard = new QuotaGuard(config, { now: () => now, wait: async (_ms, signal) => {
      now += 2_100;
      controller.abort();
      if (signal?.aborted) throw new DOMException('The operation was aborted', 'AbortError');
    } });
    const first = await guard.reserve(undefined, 1_000);
    await guard.settle(first, { status: 200, usage: { prompt_tokens: 1_000, completion_tokens: 0, total_tokens: 1_000 } });
    const error = await guard.reserve(controller.signal, 1_000, 3_000).catch(value => value as Error & {
      code?: string; dispatchState?: string; quota?: Record<string, unknown>;
    });

    expect(error).toMatchObject({
      code: 'NEXEDU_LOCAL_QUOTA_DENIAL',
      dispatchState: 'NOT_DISPATCHED',
      quota: { predicate: 'ADMISSION_ABORTED', requestBytes: 3_000, estimatedInputTokens: 1_000, estimatedTpmTokens: 3_000 },
    });
    expect(guard.snapshot()).toMatchObject({ calls: 1, reservedTokens: 0, halted: false });
  });

  it('replays durable usage so restarting the process cannot reset request and token totals', async () => {
    const journal: Record<string, unknown>[] = [];
    const options = { now: () => 10_000, wait: async () => undefined, writeJournal: async (row: Record<string, unknown>) => { journal.push(row); } };
    const beforeRestart = new QuotaGuard(config, options);
    const reservation = await beforeRestart.reserve(undefined, 1000);
    await beforeRestart.settle(reservation, { status: 200, usage: { prompt_tokens: 700, completion_tokens: 200, total_tokens: 900 } });
    const afterRestart = new QuotaGuard(config, options);
    afterRestart.restore(journal as never[]);
    expect(afterRestart.snapshot().calls).toBe(1);
    expect(afterRestart.snapshot().usedTokens).toBe(900);
  });

  it('carries same-day smoke calls and actual tokens into the next evaluation budget', () => {
    const at = Date.parse('2026-10-22T06:00:00.000Z');
    const usage = [[888, 56, 944], [988, 53, 1041], [1395, 69, 1464], [1383, 111, 1494]];
    const rows = usage.flatMap(([promptTokens, completionTokens, totalTokens], index) => [
      { event: 'RESERVE', schemaVersion: 1, id: `smoke-${index}`, model: config.model, batchTokens: 133072, at: at + index * 2 },
      { event: 'SETTLE', schemaVersion: 1, id: `smoke-${index}`, model: config.model, promptTokens, completionTokens, totalTokens, at: at + index * 2 + 1 },
    ]);
    const guard = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => at + 10 });
    guard.restore(rows as never[], '2026-10-22');

    expect(guard.snapshot()).toMatchObject({ calls: 4, usedTokens: 4943, reservedTokens: 0,
      remainingRequests: 296, remainingBatchTokens: 195057, halted: false });
  });

  it('replays the smoke baseline exactly once after an evaluation restart', async () => {
    const at = Date.parse('2026-10-22T06:00:00.000Z');
    const usage = [[888, 56, 944], [988, 53, 1041], [1395, 69, 1464], [1383, 111, 1494]];
    const smokeRows = usage.flatMap(([promptTokens, completionTokens, totalTokens], index) => [
      { event: 'RESERVE', schemaVersion: 1, id: `smoke-${index}`, model: config.model, batchTokens: 133072, at: at + index * 2 },
      { event: 'SETTLE', schemaVersion: 1, id: `smoke-${index}`, model: config.model, promptTokens, completionTokens, totalTokens, at: at + index * 2 + 1 },
    ]);
    const currentRows: Record<string, unknown>[] = [];
    const beforeRestart = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => at + 10_000,
      wait: async () => undefined, writeJournal: async row => { currentRows.push(row); } });
    beforeRestart.restore(smokeRows as never[], '2026-10-22');
    const reservation = await beforeRestart.reserve(undefined, 500);
    await beforeRestart.settle(reservation, { status: 200, usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 } });

    const afterRestart = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => at + 20_000 });
    afterRestart.restore([...smokeRows, ...currentRows] as never[], '2026-10-22');

    expect(afterRestart.snapshot()).toMatchObject({ calls: 5, usedTokens: 5043, reservedTokens: 0,
      remainingRequests: 295, remainingBatchTokens: 194957, halted: false });
  });

  it('does not charge older UTC-day activity to TPM and halts on an unresolved current-day call', async () => {
    const priorDay = Date.parse('2026-10-21T23:59:59.000Z');
    const today = Date.parse('2026-10-22T00:00:01.000Z');
    const settledYesterday = [
      { event: 'RESERVE', schemaVersion: 1, id: 'yesterday', model: config.model, batchTokens: 133072, at: priorDay },
      { event: 'SETTLE', schemaVersion: 1, id: 'yesterday', model: config.model, promptTokens: 700, completionTokens: 200, totalTokens: 900, at: priorDay },
    ];
    const dayRate = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => today + 1, wait: async () => undefined });
    dayRate.restore(settledYesterday as never[], '2026-10-22');
    expect(dayRate.snapshot()).toMatchObject({ calls: 1, usedTokens: 900, remainingBatchTokens: 199100 });
    await dayRate.reserve(undefined, 6_000, 18_000, 2_000);

    const guard = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => today + 1 });
    guard.restore([
      ...settledYesterday,
      { event: 'RESERVE', schemaVersion: 1, id: 'today', model: config.model, batchTokens: 133072, at: today },
    ] as never[], '2026-10-22');

    expect(guard.snapshot()).toMatchObject({ calls: 2, usedTokens: 900, reservedTokens: 133072,
      remainingRequests: 298, remainingBatchTokens: 66028, halted: true, haltReason: 'INTERRUPTED_PROVIDER_REQUEST' });
  });

  it('keeps unresolved reservations and HALT failures across UTC-day rollover', () => {
    const yesterday = Date.parse('2026-10-21T23:59:59.000Z');
    const today = Date.parse('2026-10-22T00:00:01.000Z');
    const reserve = { event: 'RESERVE', schemaVersion: 1, id: 'unknown', model: config.model, batchTokens: 133072, at: yesterday };
    const unknown = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => today });
    unknown.restore([reserve] as never[], '2026-10-22');
    expect(unknown.snapshot()).toMatchObject({ calls: 1, reservedTokens: 133072, halted: true,
      haltReason: 'INTERRUPTED_PROVIDER_REQUEST' });

    const halted = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => today });
    halted.restore([{ event: 'HALT', schemaVersion: 1, model: config.model, reason: 'USAGE_UNKNOWN_OR_OUT_OF_BOUNDS', at: yesterday }] as never[], '2026-10-22');
    expect(halted.snapshot()).toMatchObject({ calls: 0, usedTokens: 0, halted: true,
      haltReason: 'USAGE_UNKNOWN_OR_OUT_OF_BOUNDS' });
  });

  it('pairs a prior-day reservation with its current-day settlement before bucketing usage', () => {
    const yesterday = Date.parse('2026-10-21T23:59:59.000Z');
    const today = Date.parse('2026-10-22T00:00:01.000Z');
    const guard = new QuotaGuard({ ...config, maxRequests: 300 }, { now: () => today + 1 });
    guard.restore([
      { event: 'RESERVE', schemaVersion: 1, id: 'cross-midnight', model: config.model, batchTokens: 133072, at: yesterday },
      { event: 'SETTLE', schemaVersion: 1, id: 'cross-midnight', model: config.model,
        promptTokens: 700, completionTokens: 200, totalTokens: 900, at: today },
    ] as never[], '2026-10-22');

    expect(guard.snapshot()).toMatchObject({ calls: 1, usedTokens: 900, reservedTokens: 0,
      remainingRequests: 299, remainingBatchTokens: 199100, halted: false });
  });
});
