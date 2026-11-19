import { createHash, randomUUID } from 'node:crypto';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { AiCapabilityRequest } from '@lms/types';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { GeminiProviderError } from '../../src/infrastructure/llm/gemini-transport.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI capability request persistence in the owner database', () => {
  const caller = 'wp05-ai-database-test';
  const requestId = randomUUID();
  const resultRequestId = randomUUID();
  const input = { prompt: 'Write a short title', schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } };
  const request: AiCapabilityRequest = {
    requestId, purpose: 'creator-metadata', resource: { kind: 'COURSE', id: randomUUID() },
    provenance: { source: 'COURSE_FACADE', requestId }, inputHash: serviceBodyHash(input), inputSchema: 'gemini.text.v1',
    dataPolicy: 'GENERAL', consent: { accepted: true, termsVersion: 'disabled-test-v1', profileVersion: 'disabled-test-v1' },
    input, options: { maxOutputTokens: 64 }, deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
  const responseRequestId = randomUUID();
  const responseRequest: AiCapabilityRequest = { ...request, requestId: responseRequestId,
    resource: { kind: 'COURSE', id: randomUUID() }, provenance: { source: 'COURSE_FACADE', requestId: responseRequestId },
    consent: { accepted: true, termsVersion: 'fixture-v1', profileVersion: 'fixture-v1' } };

  let prisma: PrismaService | undefined;
  let databasePort: PrismaService;
  let service: AiCapabilityService;

  beforeAll(() => {
    prisma = new PrismaService();
    const authority = { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) };
    const transactionProxy = (tx: object) => new Proxy(tx, { get(target, property, receiver) {
      return property === 'aiRuntimeAuthority' ? authority : Reflect.get(target, property, receiver);
    } });
    databasePort = new Proxy(prisma, { get(target, property, receiver) {
      if (property === 'aiRuntimeAuthority') return authority;
      if (property === '$transaction') return (operation: (tx: unknown) => unknown, options?: unknown) =>
        target.$transaction((tx) => operation(transactionProxy(tx)) as never, options as never);
      const value = Reflect.get(target, property, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    } }) as PrismaService;
    const profile = { capability: 'creator-metadata', enabled: false, configured: false, provider: 'disabled', model: null,
      projectId: null, apiKey: null, routeVersion: null, profileVersion: 'disabled-test-v1', termsVersion: 'disabled-test-v1',
      policyVersion: 'disabled-test-v1', requiredScope: 'ai:metadata:generate', timeoutMs: 30_000, maxPromptBytes: 24_000,
      maxSchemaBytes: 16_000, maxInputTokens: 0, maxOutputTokens: 0, limits: null,
      pricing: { version: 'disabled-test-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
        actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n }, disclosure: '' };
    const registry = { getCapabilityProfile: vi.fn(() => profile), getCapabilityCandidates: vi.fn(() => [profile]), prepare: vi.fn(), extract: vi.fn() };
    const transport = { countTokens: vi.fn(async () => { throw new Error('must not call provider'); }),
      generate: vi.fn(async () => { throw new Error('must not call provider'); }) };
    service = new AiCapabilityService(databasePort, registry as any, {} as any, transport as any);
  });

  afterAll(async () => {
    if (!prisma) return;
    const requestIds = [requestId, responseRequestId, resultRequestId];
    const rows = await prisma.aiProviderRequest.findMany({ where: { callerService: caller, requestId: { in: requestIds } }, select: { id: true } });
    await prisma.aiProviderAttempt.deleteMany({ where: { requestRowId: { in: rows.map((row) => row.id) } } });
    await prisma.aiProviderRequest.deleteMany({ where: { callerService: caller, requestId: { in: requestIds } } });
    await prisma.$disconnect();
  });

  function waitForLock(ready: Promise<void>, holder: Promise<unknown>): Promise<void> {
    return Promise.race([ready, holder.then(() => {
      throw new Error('Lock holder completed before acquiring the row lock');
    }, error => Promise.reject(error))]);
  }

  it('keeps dispatch fencing atomic across a six-second authority lock without calling a provider', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const authority = await prisma!.aiRuntimeAuthority.findUniqueOrThrow({ where: { id: 'ai' } });
    const rowId = randomUUID(), attemptId = randomUUID();
    const rollback = new Error('ROLLBACK_DISPATCH_PROBE');
    let locked!: () => void;
    const ready = new Promise<void>(resolve => { locked = resolve; });
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const holder = prisma!.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      locked(); await held;
    }, { timeout: 20_000 });
    const timer = setTimeout(release, 6_500);
    const port = { $transaction: (work: (tx: unknown) => Promise<unknown>, options: unknown) => prisma!.$transaction(async tx => {
      await tx.aiProviderRequest.create({ data: { id: rowId, callerService: caller, requestId: randomUUID(), inputHash: 'a'.repeat(64),
        capability: 'operator-decision', purpose: 'operator-decision', profileVersion: 'rollback-no-provider', policyVersion: 'rollback-no-provider',
        deadlineAt: new Date(Date.now() + 60_000), dispatchGeneration: authority.generation } });
      await tx.aiProviderAttempt.create({ data: { id: attemptId, requestRowId: rowId, attemptNumber: 1, attemptId: randomUUID(),
        phase: 'GENERATE', dispatchState: 'RESERVED', policyVersion: 'rollback-no-provider', deadlineAt: new Date(Date.now() + 60_000) } });
      await work(tx);
      throw rollback;
    }, options as never) };
    try {
      await waitForLock(ready, holder);
      await expect((AiCapabilityService.prototype as any).markDispatched.call({ prisma: port }, { id: rowId }, { id: attemptId }, authority.generation))
        .rejects.toBe(rollback);
    } finally { clearTimeout(timer); release(); await holder; }
    expect(await prisma!.aiProviderRequest.findUnique({ where: { id: rowId } })).toBeNull();
    expect(await prisma!.aiProviderAttempt.findUnique({ where: { id: attemptId } })).toBeNull();
  }, 30_000);

  it('persists a settled provider result after a six-second request-row lock without calling a provider', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const rowId = randomUUID();
    await prisma!.aiProviderRequest.create({ data: { id: rowId, callerService: caller, requestId: resultRequestId,
      inputHash: 'a'.repeat(64), capability: 'companion-text', purpose: 'companion-text', profileVersion: 'result-write-test',
      policyVersion: 'result-write-test', deadlineAt: new Date(Date.now() + 60_000), status: 'RUNNING', dispatchGeneration: 1 } });
    let locked!: () => void;
    const ready = new Promise<void>(resolve => { locked = resolve; });
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const holder = prisma!.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ai_provider_requests WHERE id = ${rowId} FOR UPDATE`;
      locked(); await held;
    }, { timeout: 20_000 });
    const timer = setTimeout(release, 6_500);
    try {
      await waitForLock(ready, holder);
      await (AiCapabilityService.prototype as any).writeRequestResult.call({ prisma: databasePort }, rowId, 1, 'SETTLED', {
        payload: { functionCall: { name: 'answer_learning', args: { blocks: [] } } }, usage: { inputTokens: 4, outputTokens: 2 },
      }, new Date(Date.now() + 60_000));
    } finally {
      clearTimeout(timer); release(); await holder;
    }
    const row = await prisma!.aiProviderRequest.findUnique({ where: { id: rowId } });
    expect(row).toMatchObject({ status: 'SETTLED', result: { payload: { functionCall: { name: 'answer_learning' } },
      usage: { inputTokens: 4, outputTokens: 2 } } });
  }, 30_000);

  it('persists one caller/request row across concurrent submits and rejects a changed payload', async () => {
    const scopes = ['ai:metadata:generate'];
    await Promise.all([service.submitCapability(caller, request, scopes), service.submitCapability(caller, request, scopes)]);

    const rows = await prisma!.aiProviderRequest.findMany({ where: { callerService: caller, requestId }, include: { attempts: true } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('FAILED');
    expect(rows[0]!.attempts).toHaveLength(0);
    const replay = await service.submitCapability(caller, { ...request, deadlineAt: new Date(0).toISOString() }, scopes);
    expect(replay).toMatchObject({ requestId, status: 'FAILED', reason: 'UNAVAILABLE' });

    const changedInput = { ...input, prompt: 'A different title' };
    await expect(service.submitCapability(caller, { ...request, input: changedInput, inputHash: serviceBodyHash(changedInput) }, scopes))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
  });

  it('claims one independent inference in a real transaction and retains the original synthetic UNKNOWN accounting', async () => {
    const taskId = randomUUID(), sourceRequestId = randomUUID(), ownerId = `fallback-${randomUUID()}`;
    const rollback = new Error('ROLLBACK_INDEPENDENT_INFERENCE_PROBE');
    const backup = { accepted: true, profileVersion: 'backup-route-v1', termsVersion: 'backup-terms' };
    const previousFlag = process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED;
    process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED = 'true';
    try {
      await expect(prisma!.$transaction(async tx => {
        const authority = await tx.aiRuntimeAuthority.findUniqueOrThrow({ where: { id: 'ai' } });
        expect(authority.state).toBe('ACTIVE');
        expect(await tx.learningOperatorTask.count({ where: { workerSlot: 1 } })).toBe(0);
        const expires = new Date(Date.now() + 60_000);
        await tx.learningOperatorTask.create({ data: { id: taskId, ownerId, requestId: randomUUID(), requestHash: 'a'.repeat(64),
          kind: 'GOAL_TO_SKILLS', status: 'RUNNING', writerGeneration: authority.generation,
          leaseToken: 1, workerSlot: 1, leaseUntil: expires, expiresAt: expires, workingExpiresAt: expires, metadataExpiresAt: expires,
          decisionCount: 1, toolCount: 2, consentVersion: 'primary-terms', profileVersion: 'primary-v1',
          manifestVersion: 'fixture', policyVersion: 'fixture', payload: { goal: 'Learn SQL', backupConsent: backup },
          checkpoint: { pendingAiRequestId: sourceRequestId, context: {}, observations: [] } } });
        const source = await tx.aiProviderRequest.create({ data: { callerService: 'ai-service', requestId: sourceRequestId,
          inputHash: 'a'.repeat(64), provider: 'gemini', capability: 'operator-decision', purpose: 'operator-decision',
          profileVersion: 'primary-v1', policyVersion: 'fixture', status: 'UNKNOWN', deadlineAt: expires,
          dispatchGeneration: authority.generation,
          ownerResourceRef: `OPERATOR_TASK:${createHash('sha256').update(taskId).digest('hex')}:1` } });
        await tx.aiProviderAttempt.create({ data: { requestRowId: source.id, attemptNumber: 1, attemptId: randomUUID(),
          phase: 'GENERATE', dispatchState: 'UNKNOWN', policyVersion: 'fixture', reservedUsdMicros: 4n, deadlineAt: expires,
          outcome: 'SYNTHETIC_NOT_DISPATCHED_TRANSACTION_PROBE' } });
        await tx.learningOperatorUsageAttempt.create({ data: { taskId, requestId: sourceRequestId, attemptNumber: 1,
          profileVersion: 'primary-v1', pricingVersion: 'fixture', dispatchDay: new Date(),
          reservedUsdMicros: 4n, status: 'UNKNOWN', deadlineAt: expires } });
        const service = new OperatorTaskService({ $transaction: (work: any) => work(tx) } as any,
          { maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 } as any, async () => {}, async () => ({
            attemptIds: [], reservedUsdMicros: '4', actualUsdMicros: '0', dispatchCertainty: 'UNKNOWN', generateDispatchState: 'UNKNOWN',
            providerFailure: { provider: 'gemini', phase: 'GENERATE', category: 'TRANSIENT_SERVER_ERROR', errorOrigin: 'PROVIDER', providerStatus: 503 },
          }));
        const lease = { taskId, ownerId, writerGeneration: authority.generation, leaseToken: 1, workerSlot: 1 };
        const first = await service.claimInferenceFallback(lease, sourceRequestId, backup);
        expect(first?.switchConsumed).toBe(true);
        expect(await service.claimInferenceFallback(lease, sourceRequestId, backup)).toBeUndefined();
        expect(await tx.aiProviderAttempt.findFirst({ where: { requestRowId: source.id } }))
          .toMatchObject({ dispatchState: 'UNKNOWN', reservedUsdMicros: 4n, observedUsdMicros: null });
        expect(await tx.learningOperatorTask.findUnique({ where: { id: taskId } })).toMatchObject({ decisionCount: 2, toolCount: 2 });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
      expect(await prisma!.learningOperatorTask.findUnique({ where: { id: taskId } })).toBeNull();
      expect(await prisma!.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService: 'ai-service', requestId: sourceRequestId } } })).toBeNull();
    } finally {
      if (previousFlag === undefined) delete process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED;
      else process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED = previousFlag;
    }
  }, 35_000);

  it('persists provider HTTP status and SENT certainty while keeping a failed request non-replayable', async () => {
    const profile = { capability: 'creator-metadata', enabled: true, configured: true, provider: 'gemini',
      model: 'gemini-3.5-flash-lite', projectId: 'wp05-synthetic-project', apiKey: 'fixture-only', routeVersion: 'fixture-v1',
      profileVersion: 'fixture-v1', termsVersion: 'fixture-v1', policyVersion: 'fixture-v1', requiredScope: 'ai:metadata:generate',
      timeoutMs: 30_000, maxPromptBytes: 24_000, maxSchemaBytes: 16_000, maxInputTokens: 4_000, maxOutputTokens: 64,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 },
      pricing: { version: 'fixture-v1', inputMicrosPerMillion: 1n, outputMicrosPerMillion: 1n, requestMicros: 0n,
        actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 1_000_000n, globalDailyUsdMicros: 1_000_000n }, disclosure: '' };
    const registry = { getCapabilityCandidates: vi.fn(() => [profile]), getCapabilityProfile: vi.fn(() => profile),
      prepare: vi.fn(() => ({ generationBody: '{}', countTokensBody: '{}', maxOutputTokens: 64 })), extract: vi.fn() };
    const quota = { inspectCapacity: vi.fn(async () => ({ available: true })), reserveCall: vi.fn(async () => ({ reserved: true })),
      recordCooldown: vi.fn(async () => {}) };
    const transport = { countTokens: vi.fn(async (_profile, _body, _deadline, _signal, beforeFetch) => {
      await beforeFetch();
      throw new GeminiProviderError('COUNT_TOKENS', 503, undefined, 'TRANSIENT_SERVER_ERROR', undefined, [], undefined, undefined, 'SENT'); }),
      generate: vi.fn() };
    const responseService = new AiCapabilityService(databasePort, registry as any, quota as any, transport as any);
    const scopes = ['ai:metadata:generate'];

    const liveResponseRequest: AiCapabilityRequest = { ...responseRequest, deadlineAt: new Date(Date.now() + 30_000).toISOString() };
    const first = await responseService.submitCapability(caller, liveResponseRequest, scopes);
    const replay = await responseService.submitCapability(caller, liveResponseRequest, scopes);
    const row = await prisma!.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService: caller,
      requestId: responseRequestId } }, include: { attempts: true } });
    const count = row!.attempts.find(attempt => attempt.phase === 'COUNT_TOKENS')!;
    const projection = await responseService.getUsageProjection(caller, responseRequestId);

    expect(first).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE', harness: { dispatchCertainty: 'SENT' } });
    expect(replay).toEqual(first);
    expect(row?.attempts).toHaveLength(2);
    expect(count.dispatchState).toBe('UNKNOWN');
    expect(count.outcome).toMatch(new RegExp(`^COUNT_TOKENS_TRANSIENT_SERVER_ERROR_503\\|COOLDOWN_UNTIL=\\d+\\|ORIGIN=GEMINI\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=503\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${responseRequestId}\\|ATTEMPT_ID=${count.attemptId}\\|CERTAINTY=SENT$`, 'u'));
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT', generateDispatchState: 'NOT_SENT',
      providerFailure: { phase: 'COUNT_TOKENS', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 } });
    expect(transport.countTokens).toHaveBeenCalledOnce();
    expect(transport.generate).not.toHaveBeenCalled();
  }, 30_000);
});
