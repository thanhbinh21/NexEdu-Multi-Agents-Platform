import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { GeminiQuotaStoreUnavailableError, RedisGeminiQuotaStore, type GeminiQuotaAdmission } from '../../../src/infrastructure/llm/gemini-quota.store.js';

const base = (attemptId: string): GeminiQuotaAdmission => ({
  attemptId, projectId: 'fixture-project', model: 'gemini-3.5-flash-lite', limits: { rpm: 2, tpm: 250_000, rpd: 20 },
  reservedTokens: 10, nowMs: Date.UTC(2026, 9, 30, 12, 34, 0),
  recover: async () => ({ minuteRequests: 1, minuteTokens: 10, dayRequests: 3, cooldownUntil: 0, attemptIds: [randomUUID()] }),
});

describe('central Gemini quota recovery', () => {
  it('alternates independent project selections across store instances and reuses a request assignment', async () => {
    const values = new Map<string, string>();
    const evalScript = vi.fn(async (_script: string, { keys, arguments: args }: { keys: string[]; arguments: string[] }) => {
      const [cursorKey, assignmentKey] = keys;
      const candidateCount = Number(args[0]);
      const assigned = values.get(assignmentKey!);
      if (assigned !== undefined) return Number(assigned);
      const next = Number(values.get(cursorKey!) ?? '0') + 1;
      const index = (next - 1) % candidateCount;
      values.set(cursorKey!, String(next));
      values.set(assignmentKey!, String(index));
      return index;
    });
    const getClient = () => ({ eval: evalScript });
    const firstProcess = new RedisGeminiQuotaStore(getClient);
    const secondProcess = new RedisGeminiQuotaStore(getClient);

    const first = await firstProcess.selectProjectIndex('route-v1', 'course-service', 'request-1', 2);
    const replay = await secondProcess.selectProjectIndex('route-v1', 'course-service', 'request-1', 2);
    const second = await secondProcess.selectProjectIndex('route-v1', 'course-service', 'request-2', 2);
    const third = await firstProcess.selectProjectIndex('route-v1', 'course-service', 'request-3', 2);
    const fourth = await secondProcess.selectProjectIndex('route-v1', 'course-service', 'request-4', 2);

    expect([first, replay, second, third, fourth]).toEqual([0, 0, 1, 0, 1]);
    expect(evalScript).toHaveBeenCalledTimes(5);
    expect([...values.entries()].filter(([key]) => key.endsWith(':cursor')).map(([, value]) => value)).toEqual(['4']);
  });

  it('does not require Redis for a single configured project', async () => {
    const store = new RedisGeminiQuotaStore(() => null);

    await expect(store.selectProjectIndex('route-v1', 'course-service', 'request-1', 1)).resolves.toBe(0);
  });

  it('fails closed when a multi-project selection cannot use shared Redis', async () => {
    const store = new RedisGeminiQuotaStore(() => null);

    await expect(store.selectProjectIndex('route-v1', 'course-service', 'request-1', 2))
      .rejects.toBeInstanceOf(GeminiQuotaStoreUnavailableError);
  });

  it('projects known pool exhaustion from Redis counters without reserving a call', async () => {
    const evalScript = vi.fn(async () => JSON.stringify({ minuteRequests: 0, minuteTokens: 250_000, dayRequests: 1, cooldownUntil: 0 }));
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));

    await expect(store.inspectCapacity({ projectId: 'fixture-project', model: 'gemini-3.5-flash-lite',
      limits: { rpm: 2, tpm: 250_000, rpd: 20 }, nowMs: Date.UTC(2026, 9, 30, 12, 34, 0), recover: async () => null }))
      .resolves.toEqual({ available: false, reason: 'TPM_EXCEEDED' });

    expect(evalScript).toHaveBeenCalledOnce();
    expect(String(evalScript.mock.calls[0]?.[0])).toContain('inspect');
  });

  it('fails closed when missing Redis counters have no trusted recovery checkpoint', async () => {
    const evalScript = vi.fn(async () => JSON.stringify({ minuteRequests: null, minuteTokens: null, dayRequests: null, cooldownUntil: 0 }));
    const recover = vi.fn(async () => null);
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));

    await expect(store.inspectCapacity({ projectId: 'fixture-project', model: 'gemini-3.5-flash-lite',
      limits: { rpm: 2, tpm: 250_000, rpd: 20 }, nowMs: Date.UTC(2026, 9, 30, 12, 34, 0), recover }))
      .resolves.toEqual({ available: false, reason: 'UNAVAILABLE' });
    expect(recover).toHaveBeenCalledOnce();
    expect(evalScript).toHaveBeenCalledOnce();
  });

  it('uses trusted journal floors to distinguish known daily exhaustion from recovery uncertainty', async () => {
    const evalScript = vi.fn(async () => JSON.stringify({ minuteRequests: null, minuteTokens: null, dayRequests: null, cooldownUntil: 0 }));
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));
    const input = base(randomUUID());
    input.recover = async () => ({ minuteRequests: 0, minuteTokens: 0, dayRequests: 20, cooldownUntil: 0, attemptIds: [randomUUID()] });

    await expect(store.inspectCapacity(input)).resolves.toEqual({ available: false, reason: 'RPD_EXCEEDED' });
  });

  it.each([
    [{ minuteRequests: 0, minuteTokens: 0, dayRequests: 20, cooldownUntil: 0 }, 'RPD_EXCEEDED'],
    [{ minuteRequests: 2, minuteTokens: 0, dayRequests: 0, cooldownUntil: 0 }, 'RPM_EXCEEDED'],
    [{ minuteRequests: 0, minuteTokens: 0, dayRequests: 0, cooldownUntil: Date.UTC(2026, 9, 30, 12, 34, 1) }, 'COOLDOWN'],
  ] as const)('classifies pool status %s', async (snapshot, reason) => {
    const evalScript = vi.fn(async () => JSON.stringify(snapshot));
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));

    await expect(store.inspectCapacity({ projectId: 'fixture-project', model: 'gemini-3.5-flash-lite',
      limits: { rpm: 2, tpm: 250_000, rpd: 20 }, nowMs: Date.UTC(2026, 9, 30, 12, 34, 0), recover: async () => null }))
      .resolves.toEqual({ available: false, reason });
  });

  it('uses the shared atomic pair cooldown to hold only independent new admissions', async () => {
    const nowMs = Date.UTC(2026, 9, 30, 12, 34, 0);
    let cooldownUntil = 0;
    const evalScript = vi.fn(async (script: string, { arguments: args }: { keys: string[]; arguments: string[] }) => {
      if (script.includes('requestedUntil')) {
        cooldownUntil = Math.max(cooldownUntil, Number(args[0]) + Number(args[1]));
        return cooldownUntil;
      }
      return JSON.stringify({ minuteRequests: 0, minuteTokens: 0, dayRequests: 0, cooldownUntil });
    });
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalScript }));
    const model = 'gemini-3.5-flash-lite';

    await store.recordCooldown('fixture-project', model, nowMs, 30_000);
    await store.recordCooldown('fixture-project', model, nowMs + 1_000, 1_000);
    const capacity = await store.inspectCapacity({ projectId: 'fixture-project', model,
      limits: { rpm: 2, tpm: 250_000, rpd: 20 }, nowMs: nowMs + 10_000, recover: async () => null });

    expect(capacity).toEqual({ available: false, reason: 'COOLDOWN' });
    const cooldownCalls = evalScript.mock.calls.filter(([script]) => script.includes('requestedUntil'));
    expect(cooldownCalls).toHaveLength(2);
    expect(cooldownCalls[0]?.[1].keys).toEqual(cooldownCalls[1]?.[1].keys);
    expect(cooldownUntil).toBe(nowMs + 30_000);
  });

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

  it('shares quota keys for a verified bucket within one project and isolates another project', async () => {
    const admittedKeys: string[] = [];
    const store = new RedisGeminiQuotaStore(() => ({ eval: vi.fn(async (_script: string, { keys }: { keys: string[] }) => {
      admittedKeys.push(keys[0]!);
      return 1;
    }) }));
    const admission = (projectId: string, model: GeminiQuotaAdmission['model'], attemptId: string) => ({
      ...base(attemptId), projectId, model, quotaBucketId: 'agent-shared-bucket-v1',
    }) as GeminiQuotaAdmission & { quotaBucketId: string };

    await store.reserveCall(admission('project-a', 'gemini-3.8-flash', randomUUID()));
    await store.reserveCall(admission('project-a', 'gemini-3.6-flash', randomUUID()));
    await store.reserveCall(admission('project-b', 'gemini-3.6-flash', randomUUID()));

    expect(admittedKeys[0]).toBe(admittedKeys[1]);
    expect(admittedKeys[2]).not.toBe(admittedKeys[0]);
  });
});
