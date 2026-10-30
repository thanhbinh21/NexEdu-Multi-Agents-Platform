import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import type { AiCapabilityRequest } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AiCapabilityService } from '../../src/ai/ai-capability.service.js';
import { geminiQuotaPoolKey, geminiQuotaWindow } from '../../src/ai/gemini-quota.store.js';

function memoryPrisma() {
  const requests: Array<Record<string, any>> = [];
  const attempts: Array<Record<string, any>> = [];
  const usage: Array<Record<string, any>> = [];
  const prisma: any = {
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })),
      update: vi.fn(async () => ({})),
    },
    learningOperatorTask: { findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, ownerId: 'operator-owner-1' })) },
    learningCompanionTurn: { findUnique: vi.fn(async () => ({ ownerId: 'operator-owner-1', conversationId: 'conversation-1',
      conversation: { ownerId: 'operator-owner-1' } })) },
    aiProviderRequest: {
      create: vi.fn(async ({ data }: any) => {
        if (requests.some(row => row.callerService === data.callerService && row.requestId === data.requestId)) throw { code: 'P2002' };
        const row = { id: randomUUID(), status: 'ADMITTED', dispatchGeneration: 1, attempts: [], ...data };
        requests.push(row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: any) => requests.find(row => row.id === where.id
        || row.callerService === where.callerService_requestId?.callerService && row.requestId === where.callerService_requestId?.requestId) ?? null),
      findMany: vi.fn(async ({ where, take }: any) => requests.filter((row) => row.resultExpiresAt && row.resultExpiresAt <= where.resultExpiresAt.lte
        && row.result !== null && row.result !== undefined).sort((a, b) => a.resultExpiresAt.getTime() - b.resultExpiresAt.getTime())
        .slice(0, take).map(({ id }) => ({ id }))),
      update: vi.fn(async ({ where, data }: any) => {
        const row = requests.find(candidate => candidate.id === where.id);
        if (!row) throw new Error('missing request');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const matching = requests.filter((row) => (!where.id || typeof where.id === 'string' && row.id === where.id
          || Array.isArray(where.id?.in) && where.id.in.includes(row.id))
          && (where.dispatchGeneration === undefined || row.dispatchGeneration === where.dispatchGeneration)
          && (!where.resultExpiresAt?.lte || row.resultExpiresAt && row.resultExpiresAt <= where.resultExpiresAt.lte)
          && (where.result?.not === undefined || row.result !== null && row.result !== undefined));
        for (const row of matching) Object.assign(row, { ...data, ...(data.resultRef === null ? { result: null } : {}) });
        return { count: matching.length };
      }),
    },
    aiProviderAttempt: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: randomUUID(), ...data };
        attempts.push(row);
        return row;
      }),
      count: vi.fn(async ({ where }: any) => attempts.filter(row => row.requestRowId === where.requestRowId).length),
      findMany: vi.fn(async ({ where }: any) => attempts.filter((row) => {
        if (where.requestRowId && row.requestRowId !== where.requestRowId) return false;
        if (where.quotaPool && row.quotaPool !== where.quotaPool) return false;
        if (where.quotaPacificDay && row.quotaPacificDay !== where.quotaPacificDay) return false;
        if (where.dispatchState?.in && !where.dispatchState.in.includes(row.dispatchState)) return false;
        if (where.OR && !where.OR.some((condition: any) => Object.entries(condition).every(([key, value]) => key === 'dispatchState'
          ? typeof value === 'object' ? value.in.includes(row.dispatchState) : row.dispatchState === value
          : row[key] === value))) return false;
        return true;
      })),
      update: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find(candidate => candidate.id === where.id);
        if (!row) throw new Error('missing attempt');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find(candidate => candidate.id === where.id);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderDailyUsage: {
      upsert: vi.fn(async ({ where, create }: any) => {
        let row = usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey && candidate.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) { row = { reservedUsdMicros: 0n, actualUsdMicros: 0n, ...create }; usage.push(row); }
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey && candidate.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) throw new Error('missing daily usage');
        for (const [key, value] of Object.entries(data)) {
          const change = value as { increment?: bigint; decrement?: bigint };
          if (change?.increment !== undefined) row[key] += change.increment;
          else if (change?.decrement !== undefined) row[key] -= change.decrement;
          else row[key] = value;
        }
        return row;
      }),
    },
    $transaction: vi.fn(async (operation: (tx: any) => unknown) => operation(prisma)),
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 1),
  };
  return { prisma, requests, attempts, usage };
}

const input = { prompt: 'Write a title', schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } };
function request(requestId = randomUUID()): AiCapabilityRequest {
  return {
    requestId,
    purpose: 'creator-metadata',
    resource: { kind: 'COURSE', id: randomUUID() },
    provenance: { source: 'COURSE_FACADE', requestId },
    inputHash: serviceBodyHash(input),
    inputSchema: 'gemini.text.v1',
    dataPolicy: 'GENERAL',
    consent: { accepted: true, termsVersion: 'creator-metadata-gemini-free-v1', profileVersion: 'creator-metadata-gemini-free-v1' },
    input,
    options: { maxOutputTokens: 128 },
    deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
}

function setup(overrides: { countTokens?: () => Promise<number>; generate?: () => Promise<any>; reserve?: () => Promise<any> } = {}) {
  const store = memoryPrisma();
  const quota = { reserveCall: vi.fn(overrides.reserve ?? (async () => ({ reserved: true }))), recordCooldown: vi.fn(async () => {}) };
  const transport = {
    countTokens: vi.fn(overrides.countTokens ?? (async () => 5)),
    generate: vi.fn(overrides.generate ?? (async () => ({ body: { text: '{"title":"Intro"}' }, responseHash: 'a'.repeat(64) }))),
  };
  const profiles = {
    getCapabilityProfile: vi.fn(() => ({ capability: 'creator-metadata', enabled: true, configured: true, provider: 'gemini',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', apiKey: 'not-a-real-key', routeVersion: 'route-test',
      profileVersion: 'creator-metadata-gemini-free-v1', termsVersion: 'creator-metadata-gemini-free-v1',
      maxOutputTokens: 2_000, maxInputTokens: 8_000, timeoutMs: 30_000,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 }, pricing: { version: 'gemini-free-tier-v1', inputMicrosPerMillion: 1_000n, outputMicrosPerMillion: 1_000n,
        actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 15_000_000n, globalDailyUsdMicros: 20_000_000n } })),
    prepare: vi.fn(() => ({ generationBody: '{}', countTokensBody: '{}', maxOutputTokens: 128 })),
    extract: vi.fn(() => ({ result: { text: '{"title":"Intro"}', providerCalls: 1 }, usage: { inputTokens: 5, outputTokens: 3 }, responseHash: 'a'.repeat(64) })),
  };
  const service = new AiCapabilityService(store.prisma, profiles as any, quota as any, transport as any, () => Date.now());
  return { service, ...store, quota, transport, profiles };
}

describe('central AI capability requests', () => {
  beforeEach(() => vi.clearAllMocks());

  it('dispatches one counted request and one generation, then replays the durable result without dispatching again', async () => {
    const { service, transport, attempts } = setup();
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ requestId: body.requestId, status: 'SETTLED', usage: { inputTokens: 5, outputTokens: 3 }, result: { text: '{"title":"Intro"}', providerCalls: 1 } });
    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'SETTLED'], ['GENERATE', 'SETTLED']]);
  });

  it('rejects the same caller request ID with a changed input hash without a second provider call', async () => {
    const { service, transport } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const changedInput = { ...input, prompt: 'Write another title' };

    await expect(service.submitCapability('course-service', { ...body, input: changedInput, inputHash: serviceBodyHash(changedInput) }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('replays a settled result after its original deadline without extending the request', async () => {
    const { service, transport } = setup();
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', { ...body, deadlineAt: new Date(0).toISOString() }, ['ai:metadata:generate']);

    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('purges expired result payloads while preserving provider attempts and uncertain records', async () => {
    const { service, prisma, requests, attempts, usage } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const settled = requests[0]!;
    const unknown = { id: randomUUID(), callerService: 'course-service', requestId: randomUUID(), status: 'UNKNOWN',
      result: { reason: 'UNKNOWN_OUTCOME' }, resultExpiresAt: null, dispatchGeneration: 1 };
    requests.push(unknown);
    attempts.push({ id: randomUUID(), requestRowId: unknown.id, phase: 'GENERATE', dispatchState: 'UNKNOWN', reservedUsdMicros: 42n });
    const originalAttemptCount = attempts.length;
    const originalUsage = usage.map((row) => ({ reservedUsdMicros: row.reservedUsdMicros, actualUsdMicros: row.actualUsdMicros }));

    const purged = await service.purgeExpiredResults(new Date(settled.resultExpiresAt.getTime() + 1));

    expect(purged).toBe(1);
    expect(settled.status).toBe('SETTLED');
    expect(settled.result).toBeNull();
    expect(unknown.result).toEqual({ reason: 'UNKNOWN_OUTCOME' });
    expect(attempts).toHaveLength(originalAttemptCount);
    expect(usage.map((row) => ({ reservedUsdMicros: row.reservedUsdMicros, actualUsdMicros: row.actualUsdMicros }))).toEqual(originalUsage);
    expect(prisma.aiProviderRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });

  it('includes only ambiguous pre-dispatch quota reservations when rebuilding lost Redis counters', async () => {
    const { service, prisma, attempts } = setup();
    const projectId = 'quota-recovery-fixture';
    const model = 'gemini-3.5-flash-lite';
    const pool = geminiQuotaPoolKey(projectId, model);
    const window = geminiQuotaWindow(Date.now());
    const requestRowId = randomUUID();
    const pendingId = randomUUID();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: {
      version: 1, pools: { [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0,
        minuteRequests: 0, minuteTokens: 0, source: 'FRESH_DAY', generation: 0, capturedAt: new Date().toISOString() } },
    } });
    attempts.push({ id: pendingId, attemptId: pendingId, requestRowId, phase: 'GENERATE', dispatchState: 'NOT_SENT',
      outcome: 'QUOTA_PENDING', quotaPool: pool, quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay,
      reservedInputTokens: 9, reservedOutputTokens: 11, request: { dispatchGeneration: 1 } });
    attempts.push({ id: randomUUID(), attemptId: randomUUID(), requestRowId, phase: 'GENERATE', dispatchState: 'NOT_SENT',
      outcome: 'BUDGET_PENDING', quotaPool: pool, quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay,
      reservedInputTokens: 9, reservedOutputTokens: 11, request: { dispatchGeneration: 1 } });

    const recovered = await (service as any).recoverQuota(pool, window);

    expect(prisma.aiProviderAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      OR: expect.arrayContaining([expect.objectContaining({ dispatchState: 'NOT_SENT', outcome: 'QUOTA_PENDING' })]),
    }) }));
    expect(recovered).toMatchObject({ dayRequests: 1, minuteRequests: 1, minuteTokens: 20, attemptIds: [pendingId] });
  });

  it('shares the actor daily budget across operator tasks and companion turns', async () => {
    const { service, profiles, transport, prisma } = setup();
    const profile = profiles.getCapabilityProfile();
    profiles.getCapabilityProfile.mockReturnValue({ ...profile, pricing: { ...profile.pricing, actorDailyUsdMicros: 2n } });
    const firstTaskId = randomUUID();
    const makeOperatorRequest = (taskId: string) => {
      const body = request();
      return { ...body, purpose: 'operator-decision' as const,
        resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, requestId: body.requestId, taskId } };
    };
    const turnId = randomUUID();
    const companionRequestId = randomUUID();
    const conversationId = randomUUID();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'operator-owner-1', conversationId,
      conversation: { ownerId: 'operator-owner-1' } });
    const companionBody = { ...request(companionRequestId), purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: companionRequestId, conversationId, turnId } };

    const first = await service.submitCapability('ai-service', makeOperatorRequest(firstTaskId), ['ai:operator:use']);
    const second = await service.submitCapability('ai-service', companionBody, ['ai:companion:use']);

    const actorHash = createHash('sha256').update('operator-owner-1').digest('hex');
    expect(first.status).toBe('SETTLED');
    expect(second).toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(prisma.learningOperatorTask.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.learningCompanionTurn.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.aiProviderDailyUsage.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ scopeKey_day: expect.objectContaining({ scopeKey: `actor:${actorHash}:gemini-free-tier-v1` }) }),
    }));
    const turnHash = createHash('sha256').update(turnId).digest('hex');
    expect(prisma.aiProviderDailyUsage.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ scopeKey_day: expect.objectContaining({ scopeKey: `turn:${turnHash}:gemini-free-tier-v1` }) }),
    }));
  });

  it('does not accept a new request while the central writer authority is not active', async () => {
    const { service, prisma, requests, transport } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'FROZEN' });

    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(requests).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('does not retry a generation whose external outcome is unknown', async () => {
    const { service, transport, attempts } = setup({ generate: async () => { throw new Error('timeout'); } });
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' });
    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'SETTLED'], ['GENERATE', 'UNKNOWN']]);
  });

  it('keeps count UNKNOWN distinct from a generation attempt that was NOT_SENT', async () => {
    const { service, transport, attempts } = setup({ countTokens: async () => { throw new Error('network'); } });
    const result = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);

    expect(result).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' });
    expect(transport.generate).not.toHaveBeenCalled();
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'UNKNOWN'], ['GENERATE', 'NOT_SENT']]);
  });

  it('denies quota before countTokens or generation reaches the provider', async () => {
    const { service, transport, quota } = setup({ reserve: async () => ({ reserved: false, reason: 'RPD_EXCEEDED' }) });
    const result = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);

    expect(result).toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });
    expect(quota.reserveCall).toHaveBeenCalledTimes(1);
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('rejects an invalid body hash before persisting a request', async () => {
    const { service, requests, transport } = setup();
    const body = request();

    await expect(service.submitCapability('course-service', { ...body, inputHash: 'b'.repeat(64) }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    expect(requests).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it('rejects missing capability scopes and non-general data before any attempt exists', async () => {
    const { service, requests, attempts, transport } = setup();
    const body = request();

    await expect(service.submitCapability('course-service', body, [])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(service.submitCapability('course-service', { ...body, dataPolicy: 'LOCAL_ONLY' }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(requests).toHaveLength(0);
    expect(attempts).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
  });
});
