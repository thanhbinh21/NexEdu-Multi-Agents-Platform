import { randomUUID, createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeCache, getCacheClient, initCache } from '@lms/cache';
import { geminiProjectSelectionRedisKeys, geminiQuotaPoolKey, geminiQuotaWindow, RedisGeminiQuotaStore,
  type GeminiQuotaAdmission } from '../../../src/infrastructure/llm/gemini-quota.store.js';
import { AiCapabilityService } from '../../../src/capabilities/ai-capability.service.js';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';

const enabled = process.env.RUN_DATABASE_TESTS === 'true' && process.env.RUN_REDIS_TESTS === 'true' && Boolean(process.env.CACHE_REDIS_URL?.trim());

describe.skipIf(!enabled)('durable Redis quota recovery with the AI owner database', () => {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 14);
  const projectId = `wp05-fixture-${suffix}`;
  const model = 'gemini-3.5-flash-lite' as const;
  const pool = geminiQuotaPoolKey(projectId, model);
  const callerService = 'wp05-quota-recovery-test';
  const requestId = randomUUID();
  const attemptIds = [randomUUID(), randomUUID()];
  let prisma: PrismaService | undefined;
  let client: ReturnType<typeof getCacheClient>;
  let originalPoolCheckpoint: unknown;
  let hadOriginalPoolCheckpoint = false;
  let checkpointChanged = false;
  let requestRowId: string | undefined;
  let cleanupKeys: string[] = [];
  let routeCleanupKeys: string[] = [];

  beforeAll(async () => {
    await initCache(process.env.CACHE_REDIS_URL!);
    client = getCacheClient();
    if (!client) throw new Error('Fixture Redis is unavailable');
    prisma = new PrismaService();
    const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
    if (!authority) throw new Error('AI runtime authority row is missing');
    const checkpoint = authority.quotaCheckpoint as { pools?: Record<string, unknown> };
    hadOriginalPoolCheckpoint = Boolean(checkpoint.pools && Object.hasOwn(checkpoint.pools, pool));
    originalPoolCheckpoint = checkpoint.pools?.[pool];
  });

  afterAll(async () => {
    if (prisma && requestRowId) {
      await prisma.aiProviderAttempt.deleteMany({ where: { requestRowId } });
      await prisma.aiProviderRequest.deleteMany({ where: { id: requestRowId, callerService, requestId } });
    }
    if (prisma && checkpointChanged) {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
        if (authority) {
          const checkpoint = authority.quotaCheckpoint as { version?: number; pools?: Record<string, unknown> };
          const pools = { ...(checkpoint.pools ?? {}) };
          if (hadOriginalPoolCheckpoint) pools[pool] = originalPoolCheckpoint;
          else delete pools[pool];
          await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { quotaCheckpoint: { ...checkpoint, pools } as never } });
        }
      });
    }
    if (prisma) await prisma.$disconnect();
    if (client && routeCleanupKeys.length) await client.del(routeCleanupKeys);
    if (client && cleanupKeys.length) await client.del(cleanupKeys);
    await closeCache();
  });

  it('distributes independent selections evenly across Redis instances and reuses a request assignment', async () => {
    const routeIdentity = `wp05-route-${suffix}`;
    const routeRequestIds = Array.from({ length: 4 }, () => randomUUID());
    const routeKeys = routeRequestIds.map(id => geminiProjectSelectionRedisKeys(routeIdentity, callerService, id));
    routeCleanupKeys = [...new Set(routeKeys.flat())];
    await client.del(routeCleanupKeys);
    const firstProcess = new RedisGeminiQuotaStore();
    const secondProcess = new RedisGeminiQuotaStore();

    const selections = await Promise.all(routeRequestIds.map((id, index) =>
      (index % 2 ? secondProcess : firstProcess).selectProjectIndex(routeIdentity, callerService, id, 2)));
    const replay = await secondProcess.selectProjectIndex(routeIdentity, callerService, routeRequestIds[0]!, 2);

    expect([...selections].sort()).toEqual([0, 0, 1, 1]);
    expect(replay).toBe(selections[0]);
    expect(await client.get(routeKeys[0]![0]!)).toBe('4');
  });

  it('applies the atomic cooldown to new admissions for the same project/model pair', async () => {
    const nowMs = Math.floor(Date.now() / 60_000) * 60_000 + 10_000;
    const window = geminiQuotaWindow(nowMs);
    const attemptId = randomUUID();
    const keyBase = `nexedu:learning-operator:gemini-quota:v1:{${pool}}`;
    const keys = [`${keyBase}:minute:${window.minuteWindow}:requests`, `${keyBase}:minute:${window.minuteWindow}:tokens`,
      `${keyBase}:pacific-day:${window.pacificDay}:requests`, `${keyBase}:cooldown`, `${keyBase}:attempt:${attemptId}`];
    await client!.del(keys);
    const store = new RedisGeminiQuotaStore();
    const admission = (attemptId: string, at: number): GeminiQuotaAdmission => ({ attemptId, projectId, model,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 }, reservedTokens: 5, nowMs: at,
      recover: async () => ({ minuteRequests: 0, minuteTokens: 0, dayRequests: 0, cooldownUntil: 0, attemptIds: [] }) });

    try {
      await expect(store.reserveCall(admission(attemptId, nowMs))).resolves.toEqual({ reserved: true });
      expect(await client!.get(keys[0]!)).toBe('1');
      await store.recordCooldown(projectId, model, nowMs, 30_000);
      await expect(store.inspectCapacity({ projectId, model, limits: { rpm: 15, tpm: 250_000, rpd: 500 },
        nowMs, recover: async () => null })).resolves.toEqual({ available: false, reason: 'COOLDOWN' });
    } finally {
      await client!.del(keys);
    }
  });

  it('restores fixture counters from AI attempt floors across independent store instances', async () => {
    const nowMs = Date.now();
    const window = geminiQuotaWindow(nowMs);
    const poolId = createHash('sha256').update(`${projectId}\0${model}`).digest('hex');
    const keyBase = `nexedu:learning-operator:gemini-quota:v1:{${poolId}}`;
    const minuteKeys = [`${keyBase}:minute:${window.minuteWindow}:requests`, `${keyBase}:minute:${window.minuteWindow}:tokens`];
    const dayKey = `${keyBase}:pacific-day:${window.pacificDay}:requests`;
    const cooldownKey = `${keyBase}:cooldown`;
    cleanupKeys = [...minuteKeys, dayKey, cooldownKey, ...attemptIds.map((id) => `${keyBase}:attempt:${id}`)];
    await client.del(cleanupKeys);

    let currentGeneration = 1;
    await prisma!.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
      if (!authority) throw new Error('AI runtime authority row is missing');
      currentGeneration = authority.generation;
      const checkpoint = authority.quotaCheckpoint as { version?: number; pools?: Record<string, unknown> };
      await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { quotaCheckpoint: {
        ...checkpoint, version: 1, pools: { ...(checkpoint.pools ?? {}), [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow,
          dayRequests: 0, minuteRequests: 0, minuteTokens: 0, source: 'CUTOVER', generation: authority.generation, capturedAt: new Date().toISOString() } },
      } as never } });
    });
    checkpointChanged = true;

    const request = await prisma!.aiProviderRequest.create({ data: { callerService, requestId, inputHash: 'a'.repeat(64),
      capability: 'creator-metadata', purpose: 'creator-metadata', profileVersion: 'fixture-v1', policyVersion: 'fixture-v1',
      provider: 'gemini', projectId, model, deadlineAt: new Date(nowMs + 60_000), status: 'RUNNING', dispatchGeneration: currentGeneration } });
    requestRowId = request.id;

    const registry = { getCapabilityProfile: () => ({}) };
    const service = new AiCapabilityService(prisma!, registry as any, {} as any, {} as any);
    const recovery = async () => (service as any).recoverQuota(pool, window);
    const limits = { rpm: 2, tpm: 250_000, rpd: 20 };
    const makeAdmission = (attemptId: string): GeminiQuotaAdmission => ({ attemptId, projectId, model, limits, reservedTokens: 5, nowMs, recover: recovery });
    const firstStore = new RedisGeminiQuotaStore();
    const secondStore = new RedisGeminiQuotaStore();

    for (let i = 0; i < attemptIds.length; i += 1) {
      await expect((i === 0 ? firstStore : secondStore).reserveCall(makeAdmission(attemptIds[i]!))).resolves.toEqual({ reserved: true });
      await prisma!.aiProviderAttempt.create({ data: { requestRowId: request.id, attemptNumber: i + 1, attemptId: attemptIds[i]!,
        phase: 'GENERATE', dispatchState: 'SETTLED', reservationId: attemptIds[i]!, quotaPool: pool,
        quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay, policyVersion: 'fixture-v1',
        reservedInputTokens: 5, reservedOutputTokens: 5, deadlineAt: new Date(nowMs + 60_000), outcome: 'SETTLED', settledAt: new Date(nowMs) } });
    }

    // Delete only this random fixture pool's Redis keys, then require DB-ledger recovery to restore its exact floors.
    await client!.del(cleanupKeys);
    const restartedStore = new RedisGeminiQuotaStore();
    await expect(restartedStore.reserveCall(makeAdmission(randomUUID()))).resolves.toEqual({ reserved: false, reason: 'RPM_EXCEEDED' });
    const anotherRestart = new RedisGeminiQuotaStore();
    await expect(anotherRestart.reserveCall(makeAdmission(randomUUID()))).resolves.toEqual({ reserved: false, reason: 'RPM_EXCEEDED' });
    expect(await client!.get(minuteKeys[0]!)).toBe('2');
    expect(await client!.get(minuteKeys[1]!)).toBe('10');
    expect(await client!.get(dayKey)).toBe('2');
  });
});
