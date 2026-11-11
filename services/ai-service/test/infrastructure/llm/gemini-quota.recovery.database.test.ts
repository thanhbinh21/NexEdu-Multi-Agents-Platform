import { randomUUID, createHash } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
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
  const require = createRequire(import.meta.url);
  const tsxCli = require.resolve('tsx/cli');
  const processWorker = fileURLToPath(new URL('./fixtures/gemini-quota-admission.worker.ts', import.meta.url));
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
    const nowMs = Math.floor(Date.now() / 60_000) * 60_000 + 10_000;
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

  it.skipIf(process.env.RUN_PROCESS_TESTS !== 'true')('coordinates and restores quota admission across real Node processes', async () => {
    const runId = randomUUID();
    const processProjectId = `g1-process-${runId.replaceAll('-', '').slice(0, 16)}`;
    const processPool = geminiQuotaPoolKey(processProjectId, model);
    const nowMs = Math.ceil(Date.now() / 60_000) * 60_000 + 500;
    const window = geminiQuotaWindow(nowMs);
    const processRequests = [randomUUID(), randomUUID(), randomUUID()].map(requestId => ({ requestId,
      rowId: undefined as string | undefined, attemptId: randomUUID() }));
    const redisBase = `nexedu:learning-operator:gemini-quota:v1:{${processPool}}`;
    const redisKeys = [`${redisBase}:minute:${window.minuteWindow}:requests`, `${redisBase}:minute:${window.minuteWindow}:tokens`,
      `${redisBase}:pacific-day:${window.pacificDay}:requests`, `${redisBase}:cooldown`,
      ...processRequests.map(entry => `${redisBase}:attempt:${entry.attemptId}`)];
    const marker = `G1_PROCESS_FIXTURE_${runId}`;
    let previousCheckpoint: unknown;
    let checkpointEntryExisted = false;
    let generation = 0;
    const childEnv: NodeJS.ProcessEnv = {};
    for (const name of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA',
      'DATABASE_URL_AI', 'DIRECT_URL_AI', 'CACHE_REDIS_URL', 'NODE_ENV']) {
      if (process.env[name]) childEnv[name] = process.env[name];
    }
    childEnv.RUN_PROCESS_TESTS = 'true';
    childEnv.RUN_DATABASE_TESTS = 'true';
    childEnv.RUN_REDIS_TESTS = 'true';
    expect(childEnv.DATABASE_URL_AI).toBeTruthy();
    expect(childEnv.CACHE_REDIS_URL).toBeTruthy();

    const activeWorkers = new Set<ChildProcess>();
    const waitForWorkerClose = (child: ChildProcess, timeoutMs: number) => new Promise<boolean>(resolve => {
      if (!activeWorkers.has(child)) { resolve(true); return; }
      const timer = setTimeout(() => { child.removeListener('close', onClose); resolve(false); }, timeoutMs);
      const onClose = () => { clearTimeout(timer); resolve(true); };
      child.once('close', onClose);
    });
    const terminateWorkers = async () => Promise.all([...activeWorkers].map(async child => {
      try { child.kill(); } catch { /* best effort before the bounded close wait */ }
      if (await waitForWorkerClose(child, 5_000)) return undefined;
      try { child.kill('SIGKILL'); } catch { /* best effort before the final bounded close wait */ }
      return await waitForWorkerClose(child, 5_000) ? undefined : child.pid ?? -1;
    }));
    const runWorker = (request: typeof processRequests[number]) => new Promise<any>((resolve, reject) => {
      const child = spawn(process.execPath, [tsxCli, processWorker, JSON.stringify({
        projectId: processProjectId, pool: processPool, model, nowMs, window, generation,
        attemptId: request.attemptId, requestRowId: request.rowId, limits: { rpm: 1, tpm: 1_000, rpd: 20 }, reservedTokens: 5,
      })], { cwd: process.cwd(), env: childEnv, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      activeWorkers.add(child);
      let stdout = '';
      let timedOut = false;
      let startFailed = false;
      let settled = false;
      let forceKillTimer: NodeJS.Timeout | undefined;
      let terminalTimer: NodeJS.Timeout | undefined;
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
      child.stderr.resume();
      const timer = setTimeout(() => {
        timedOut = true;
        try { child.kill(); } catch { /* close handler records the bounded outcome */ }
        forceKillTimer = setTimeout(() => {
          try { child.kill('SIGKILL'); } catch { /* final termination attempt */ }
        }, 5_000);
        terminalTimer = setTimeout(() => {
          if (!settled) { settled = true; reject(new Error('quota worker did not stop')); }
        }, 10_000);
      }, 20_000);
      child.once('error', () => { startFailed = true; });
      child.once('close', code => {
        clearTimeout(timer);
        clearTimeout(forceKillTimer);
        clearTimeout(terminalTimer);
        activeWorkers.delete(child);
        if (settled) return;
        settled = true;
        if (timedOut) { reject(new Error('quota worker timed out')); return; }
        if (startFailed) { reject(new Error('quota worker failed to start')); return; }
        if (code !== 0) { reject(new Error('quota worker failed')); return; }
        try { resolve(JSON.parse(stdout.trim().split(/\r?\n/u).at(-1)!)); }
        catch { reject(new Error('quota worker returned invalid result')); }
      });
    });

    try {
      await prisma!.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
        if (!authority) throw new Error('AI runtime authority row is missing');
        generation = authority.generation;
        const checkpoint = authority.quotaCheckpoint as { version?: number; pools?: Record<string, unknown> };
        checkpointEntryExisted = Boolean(checkpoint.pools && Object.hasOwn(checkpoint.pools, processPool));
        previousCheckpoint = checkpoint.pools?.[processPool];
        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { quotaCheckpoint: {
          ...checkpoint, version: 1, pools: { ...(checkpoint.pools ?? {}), [processPool]: {
            pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0, minuteRequests: 0, minuteTokens: 0,
            source: 'CUTOVER', generation, capturedAt: marker,
          } },
        } as never } });
      });
      const inserts = await Promise.allSettled(processRequests.map(async entry => {
        const row = await prisma!.aiProviderRequest.create({ data: { callerService: `${callerService}-process`, requestId: entry.requestId,
          inputHash: createHash('sha256').update(`${runId}:${entry.requestId}`).digest('hex'), capability: 'creator-metadata',
          purpose: 'creator-metadata', profileVersion: 'g1-process-test-v1', policyVersion: 'g1-process-test-v1',
          provider: 'gemini', projectId: processProjectId, model, deadlineAt: new Date(nowMs + 60_000),
          status: 'RUNNING', dispatchGeneration: generation } });
        entry.rowId = row.id;
        return row.id;
      }));
      const failedInsert = inserts.find(result => result.status === 'rejected');
      if (failedInsert?.status === 'rejected') throw failedInsert.reason;
      await client!.del(redisKeys);

      const results = await Promise.allSettled([runWorker(processRequests[0]!), runWorker(processRequests[1]!)]);
      const failedWorker = results.find(result => result.status === 'rejected');
      if (failedWorker?.status === 'rejected') throw failedWorker.reason;
      const [first, second] = results.map(result => result.status === 'fulfilled' ? result.value : undefined);
      expect([first.result, second.result].sort((a, b) => Number(a.reserved) - Number(b.reserved))).toEqual([
        { reserved: false, reason: 'RPM_EXCEEDED' }, { reserved: true },
      ]);
      const counters = await client!.mGet(redisKeys.slice(0, 3));
      expect(counters).toEqual(['1', '5', '1']);
      const attempts = await prisma!.aiProviderAttempt.findMany({ where: { quotaPool: processPool }, select: { attemptId: true, dispatchState: true } });
      expect(attempts).toHaveLength(1);
      expect(attempts[0]?.dispatchState).toBe('RESERVED');

      await client!.del(redisKeys);
      const restored = await runWorker(processRequests[2]!);
      expect(restored.result).toEqual({ reserved: false, reason: 'RPM_EXCEEDED' });
      expect(await client!.mGet(redisKeys.slice(0, 3))).toEqual(['1', '5', '1']);
    } finally {
      const lingeringWorkers = (await terminateWorkers()).filter((pid): pid is number => pid !== undefined);
      if (lingeringWorkers.length) {
        process.stdout.write(`${JSON.stringify({ evidence: 'G1_QUOTA_PROCESS_FIXTURE_CLEANUP', runId,
          requestIds: processRequests.map(entry => entry.requestId), attemptIds: processRequests.map(entry => entry.attemptId),
          rowIds: processRequests.map(entry => entry.rowId).filter(Boolean), workers: 'NOT_STOPPED', workerPids: lingeringWorkers,
          requests: 'RETAINED', checkpoint: 'RETAINED', redisKeys: 'RETAINED' })}\n`);
        throw new Error(`G1_QUOTA_PROCESS_WORKERS_NOT_STOPPED_${runId}`);
      }
      const rowIds = processRequests.map(entry => entry.rowId).filter((id): id is string => Boolean(id));
      const requestIds = processRequests.map(entry => entry.requestId);
      const cleanRows = async () => {
        const [ownedRows] = await Promise.allSettled([prisma!.aiProviderRequest.findMany({
          where: { callerService: `${callerService}-process`, requestId: { in: requestIds } }, select: { id: true, requestId: true },
        })]);
        const recovered = ownedRows?.status === 'fulfilled' ? ownedRows.value : [];
        const exactRowIds = [...new Set([...rowIds, ...recovered.map(row => row.id)])];
        const [attempts] = await Promise.allSettled(exactRowIds.length ? [
          prisma!.aiProviderAttempt.deleteMany({ where: { requestRowId: { in: exactRowIds } } }),
        ] : []);
        const [requests] = await Promise.allSettled([prisma!.aiProviderRequest.deleteMany({
          where: { callerService: `${callerService}-process`, requestId: { in: requestIds } },
        })]);
        const [remaining] = await Promise.allSettled([prisma!.aiProviderRequest.findMany({
          where: { callerService: `${callerService}-process`, requestId: { in: requestIds } }, select: { id: true, requestId: true },
        })]);
        const remainingRows = remaining?.status === 'fulfilled' ? remaining.value : undefined;
        return {
          rowIds: exactRowIds,
          requestIds: remainingRows?.map(row => row.requestId) ?? requestIds,
          attempts: attempts?.status === 'fulfilled' ? 'DELETED' : remainingRows?.length === 0 ? 'ABSENCE_VERIFIED' : 'FAILED',
          requests: remainingRows?.length === 0 ? (requests?.status === 'fulfilled' ? 'DELETED' : 'ABSENCE_VERIFIED') : 'FAILED',
          requestReadback: remaining?.status === 'fulfilled' ? 'COMPLETE' : 'FAILED',
        };
      };
      const restoreCheckpoint = async () => {
        return prisma!.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
          const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
          if (!authority) throw new Error('AI runtime authority row is missing');
          const checkpoint = authority.quotaCheckpoint as { version?: number; pools?: Record<string, unknown> };
          const pools = { ...(checkpoint.pools ?? {}) };
          const current = pools[processPool] as { capturedAt?: unknown } | undefined;
          if (current?.capturedAt !== marker) return 'NO_OWNED_MARKER';
          if (checkpointEntryExisted) pools[processPool] = previousCheckpoint;
          else delete pools[processPool];
          await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { quotaCheckpoint: { ...checkpoint, pools } as never } });
          return 'RESTORED';
        });
      };
      const [rows, checkpoint, redis] = await Promise.allSettled([
        cleanRows(), restoreCheckpoint(), client!.del(redisKeys).then(() => 'DELETED'),
      ]);
      const rowCleanup = rows.status === 'fulfilled' ? rows.value
        : { rowIds, requestIds, attempts: 'FAILED', requests: 'FAILED', requestReadback: 'FAILED' };
      const checkpointCleanup = checkpoint.status === 'fulfilled' ? checkpoint.value : 'FAILED';
      const redisCleanup = redis.status === 'fulfilled' ? redis.value : 'FAILED';
      process.stdout.write(`${JSON.stringify({ evidence: 'G1_QUOTA_PROCESS_FIXTURE_CLEANUP', runId,
        requestIds: processRequests.map(entry => entry.requestId), attemptIds: processRequests.map(entry => entry.attemptId),
        rowIds: rowCleanup.rowIds, remainingRequestIds: rowCleanup.requestIds,
        attempts: rowCleanup.attempts, requests: rowCleanup.requests, requestReadback: rowCleanup.requestReadback,
        checkpoint: checkpointCleanup, redisKeys: redisCleanup })}\n`);
      if (rowCleanup.attempts === 'FAILED' || rowCleanup.requests === 'FAILED'
        || checkpointCleanup === 'FAILED' || redisCleanup === 'FAILED') {
        throw new Error(`G1_QUOTA_PROCESS_FIXTURE_CLEANUP_FAILED_${runId}`);
      }
    }
  }, 90_000);

  it('closes the shared Redis connection when the quota owner is destroyed', async () => {
    const store = new RedisGeminiQuotaStore();
    await store.onModuleDestroy();
    expect(await store.isAvailable()).toBe(false);
    await initCache(process.env.CACHE_REDIS_URL!);
    client = getCacheClient();
    expect(client).toBeTruthy();
  }, 30_000);
});
