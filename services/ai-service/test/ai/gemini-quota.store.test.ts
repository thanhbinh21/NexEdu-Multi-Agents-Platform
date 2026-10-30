import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { GeminiQuotaStoreUnavailableError, RedisGeminiQuotaStore, type GeminiQuotaAdmission } from '../../src/ai/gemini-quota.store.js';

const base = (attemptId: string): GeminiQuotaAdmission => ({
  attemptId, projectId: 'fixture-project', model: 'gemini-3.5-flash-lite', limits: { rpm: 2, tpm: 250_000, rpd: 20 },
  reservedTokens: 10, nowMs: Date.UTC(2026, 9, 30, 12, 34, 0),
  recover: async () => ({ minuteRequests: 1, minuteTokens: 10, dayRequests: 3, cooldownUntil: 0, attemptIds: [randomUUID()] }),
});

describe('central Gemini quota recovery', () => {
  it('restores durable floors and attempt markers before retrying an admission', async () => {
    const priorAttemptId = randomUUID();
    const results = [-99, 1, -3];
    const evalScript = vi.fn(async (_script: string, _options: { keys: string[]; arguments: string[] }) => results.shift());
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));
    const input = base(randomUUID());
    input.recover = async () => ({ minuteRequests: 2, minuteTokens: 90, dayRequests: 5, cooldownUntil: 0, attemptIds: [priorAttemptId] });

    await expect(store.reserveCall(input)).resolves.toEqual({ reserved: false, reason: 'RPM_EXCEEDED' });

    expect(evalScript).toHaveBeenCalledTimes(3);
    const [restoreScript, restoreOptions] = evalScript.mock.calls[1]!;
    expect(String(restoreScript)).toContain('restoreFloor');
    expect(restoreOptions.keys).toContainEqual(expect.stringMatching(new RegExp(`:attempt:${priorAttemptId}$`)));
    expect(restoreOptions.arguments).toContain('5');
    expect(restoreOptions.arguments).toContain('90');
  });

  it('fails closed if Redis counters disappear without a verified checkpoint', async () => {
    const evalScript = vi.fn(async (_script: string, _options: { keys: string[]; arguments: string[] }) => -99);
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));
    const input = base(randomUUID());
    input.recover = async () => null;

    await expect(store.reserveCall(input)).rejects.toBeInstanceOf(GeminiQuotaStoreUnavailableError);
    expect(evalScript).toHaveBeenCalledTimes(1);
  });
});
