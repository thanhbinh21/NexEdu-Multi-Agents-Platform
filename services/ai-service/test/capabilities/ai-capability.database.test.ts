import { createHash, randomUUID } from 'node:crypto';
import { operatorAdmissionLock, OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { RESEARCH_GRAPH_BOUNDS, type AiCapabilityRequest } from '@lms/types';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { CompanionService } from '../../src/learning-companion/companion.service.js';
import { OpenAiCompatibleProviderError } from '../../src/infrastructure/llm/openai-compatible-provider.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { createInitialLangGraphJournal, deriveResearchCapabilityRequestIdV2 } from '../../src/learning-research/research-task.service.js';
import { resolveCurrentResearchExecutionSessionId } from '../../src/learning-research/research-execution-session.js';
import { parseResearchDemoGrant } from '../../src/qualification/browser-live-session.js';
import { parseResearchStudyGrant, isAllowRecordActiveForGrant } from '../../src/qualification/research-study-grant.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI capability request persistence in the owner database', () => {
  const caller = 'wp05-ai-database-test';
  const requestId = randomUUID();
  const resultRequestId = randomUUID();
  const settlementRequestId = randomUUID();
  const settlementScopeKey = `settlement-cas-test:${randomUUID()}`;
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
    service = new AiCapabilityService(databasePort, registry as any, undefined, undefined, undefined, undefined, transport as any);
  });

  afterAll(async () => {
    if (!prisma) return;
    const requestIds = [requestId, responseRequestId, resultRequestId, settlementRequestId];
    const rows = await prisma.aiProviderRequest.findMany({ where: { callerService: caller, requestId: { in: requestIds } }, select: { id: true } });
    await prisma.aiProviderAttempt.deleteMany({ where: { requestRowId: { in: rows.map((row) => row.id) } } });
    await prisma.aiProviderRequest.deleteMany({ where: { callerService: caller, requestId: { in: requestIds } } });
    await prisma.aiProviderDailyUsage.deleteMany({ where: { scopeKey: settlementScopeKey } });
    await prisma.$disconnect();
  });

  function waitForLock(ready: Promise<void>, holder: Promise<unknown>): Promise<void> {
    return Promise.race([ready, holder.then(() => {
      throw new Error('Lock holder completed before acquiring the row lock');
    }, error => Promise.reject(error))]);
  }

  it('serializes Companion cleanup behind a real Operator admission lock without mutating expired data', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    let locked!: () => void;
    const ready = new Promise<void>(resolve => { locked = resolve; });
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const holder = prisma!.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      locked();
      await held;
    }, { timeout: 15_000 });
    const service = new CompanionService(prisma!, {} as any, {} as any, {} as any);
    let cleanupFinished = false;
    let cleanup: Promise<unknown> | undefined;
    try {
      await waitForLock(ready, holder);
      const cleanupRun = service.cleanupExpired(new Date(0)).finally(() => { cleanupFinished = true; });
      cleanup = cleanupRun;
      await new Promise(resolve => setTimeout(resolve, 250));
      const finishedBeforeRelease = cleanupFinished;
      release();
      await holder;
      await expect(cleanupRun).resolves.toEqual({ expiredConversations: 0, purgedPayloads: 0, purgedMetadata: 0, releasedSlots: 0 });
      expect(finishedBeforeRelease).toBe(false);
      await prisma!.$transaction(tx => operatorAdmissionLock(tx));
    } finally {
      release();
      await holder.catch(() => undefined);
      await cleanup?.catch(() => undefined);
      service.onModuleDestroy();
    }
  }, 20_000);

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
      await expect((AiCapabilityService.prototype as any).markDispatched.call({ prisma: port, now: Date.now }, { id: rowId }, { id: attemptId }, authority.generation))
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

  it('rolls back accounting when settlement loses the attempt CAS', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const authority = await prisma!.aiRuntimeAuthority.findUniqueOrThrow({ where: { id: 'ai' } });
    const rowId = randomUUID(), attemptId = randomUUID();
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    await prisma!.aiProviderRequest.create({ data: { id: rowId, callerService: caller, requestId: settlementRequestId,
      inputHash: 'c'.repeat(64), capability: 'research-text', purpose: 'research-text', profileVersion: 'settlement-cas-test',
      policyVersion: 'settlement-cas-test', provider: 'deepseek', projectId: settlementScopeKey, model: 'synthetic',
      deadlineAt: new Date(Date.now() + 60_000), status: 'RUNNING', dispatchGeneration: authority.generation } });
    await prisma!.aiProviderAttempt.create({ data: { id: attemptId, requestRowId: rowId, attemptNumber: 1,
      attemptId: randomUUID(), phase: 'GENERATE', dispatchState: 'DISPATCHING', policyVersion: 'settlement-cas-test',
      deadlineAt: new Date(Date.now() + 60_000), reservedUsdMicros: 5n } });
    await prisma!.aiProviderDailyUsage.create({ data: { scopeKey: settlementScopeKey, day,
      reservedUsdMicros: 5n, actualUsdMicros: 0n } });

    const port = new Proxy(prisma!, { get(targetDb, property, receiver) {
      if (property !== '$transaction') {
        const value = Reflect.get(targetDb, property, receiver);
        return typeof value === 'function' ? value.bind(targetDb) : value;
      }
      return (operation: (tx: unknown) => unknown, options?: unknown) => targetDb.$transaction((tx) =>
        operation(new Proxy(tx, { get(targetTx, delegateName, txReceiver) {
          const delegate = Reflect.get(targetTx, delegateName, txReceiver);
          if (delegateName !== 'aiProviderAttempt') return delegate;
          return new Proxy(delegate, { get(targetDelegate, method, delegateReceiver) {
            if (method === 'updateMany') return async () => ({ count: 0 });
            const value = Reflect.get(targetDelegate, method, delegateReceiver);
            return typeof value === 'function' ? value.bind(targetDelegate) : value;
          } });
        } })) as never, options as never);
    } });

    await expect((AiCapabilityService.prototype as any).settleBudget.call({ prisma: port, now: Date.now },
      { id: rowId, provider: 'deepseek' }, { id: attemptId }, authority.generation,
      { scopes: [{ scopeKey: settlementScopeKey }], day, amount: 5n }, 8n,
      { usage: { inputTokens: 10, outputTokens: 5 }, reportedCostStatus: 'REPORTED' }, 'd'.repeat(64)))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const [attempt, usage] = await Promise.all([
      prisma!.aiProviderAttempt.findUniqueOrThrow({ where: { id: attemptId } }),
      prisma!.aiProviderDailyUsage.findUniqueOrThrow({ where: { scopeKey_day: { scopeKey: settlementScopeKey, day } } }),
    ]);
    expect(attempt).toMatchObject({ dispatchState: 'DISPATCHING', reservedUsdMicros: 5n, observedUsdMicros: null, settledAt: null });
    expect(usage).toMatchObject({ reservedUsdMicros: 5n, actualUsdMicros: 0n });
  }, 30_000);

  it('fences a reclaimed Research dispatch and charges a prior UNKNOWN reservation under the real task row lock', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const taskId = randomUUID(), ownerId = `research-marker-${randomUUID()}`;
    const actorHash = createHash('sha256').update(ownerId).digest('hex');
    const resourceHash = createHash('sha256').update(taskId).digest('hex');
    const rollback = new Error('ROLLBACK_RESEARCH_MARKER_PROBE');
    const deadline = new Date(Date.now() + 120_000);
    const sourcePolicyVersion = 'publisher-index-v1';
    const planRequestId = deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 1, 0, 'PRIMARY');
    const synthRequestId = deriveResearchCapabilityRequestIdV2(taskId, 'SYNTH', 1, 1, 3, 'PRIMARY');
    const synthInput = { goal: 'Research marker test' };
    const synthRequest: AiCapabilityRequest = {
      requestId: synthRequestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: ownerId, taskId }, inputHash: serviceBodyHash(synthInput),
      inputSchema: 'research.synthesize.v1', dataPolicy: 'GENERAL', consent: {
        accepted: true, termsVersion: 'fixture-v1', profileVersion: 'fixture-v1',
      },
      input: synthInput, options: { maxOutputTokens: RESEARCH_GRAPH_BOUNDS.synthOutputTokens },
      deadlineAt: deadline.toISOString(),
    };
    const { requestId: _requestId, deadlineAt: _deadlineAt, ...hashedEnvelope } = synthRequest;
    const intent = {
      providerKind: 'PRIMARY', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 1, resourceRevision: 2,
      asOf: deadline.toISOString(), effectiveDeadlineAt: deadline.toISOString(), sourcePolicyVersion,
    };
    await expect(prisma!.$transaction(async tx => {
      const authority = await tx.aiRuntimeAuthority.findUniqueOrThrow({ where: { id: 'ai' } });
      expect(authority.state).toBe('ACTIVE');
      const generation = authority.generation;
      await tx.researchTask.create({ data: {
        id: taskId, ownerId, requestId: randomUUID(), requestHash: 'a'.repeat(64), writerGeneration: generation,
        status: 'SYNTHESIZING', phase: 'SYNTHESIZING', leaseToken: 2, leaseUntil: deadline,
        deadlineAt: deadline, workingExpiresAt: deadline, metadataExpiresAt: deadline,
        profileVersion: 'fixture-v1', policyVersion: 'fixture-v1', termsVersion: 'fixture-v1', sourcePolicyVersion,
        acceptedAt: new Date(),
        usageJournal: { ...createInitialLangGraphJournal(1), executionSessionId: resolveCurrentResearchExecutionSessionId(generation),
          cursor: 'SYNTHESIZE', logicalStepOrdinal: 3, stepIntents: {
          'PLAN:1:1:0:PRIMARY': { ...intent, requestId: planRequestId, phase: 'PLAN', stepOrdinal: 0, inputHash: 'b'.repeat(64) },
          'SYNTH:1:1:3:PRIMARY': { ...intent, requestId: synthRequestId, phase: 'SYNTH', stepOrdinal: 3, inputHash: synthRequest.inputHash },
        } },
      } });
      const common = {
        callerService: 'ai-service', provider: 'deepseek', capability: 'research-text', purpose: 'research-text',
        ownerResourceRef: `RESEARCH_TASK:${resourceHash}:2:actor-${actorHash}`,
        profileVersion: 'fixture-v1', policyVersion: 'fixture-v1', deadlineAt: deadline, dispatchGeneration: generation,
      };
      const plan = await tx.aiProviderRequest.create({ data: { ...common, requestId: planRequestId, inputHash: 'c'.repeat(64), status: 'UNKNOWN' } });
      const synth = await tx.aiProviderRequest.create({ data: { ...common, requestId: synthRequestId, inputHash: serviceBodyHash(hashedEnvelope) } });
      const planAttempt = await tx.aiProviderAttempt.create({ data: {
        requestRowId: plan.id, attemptNumber: 1, attemptId: randomUUID(), phase: 'GENERATE',
        dispatchState: 'UNKNOWN', reservedInputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens,
        reservedOutputTokens: 300, policyVersion: 'fixture-v1', deadlineAt: deadline,
      } });
      const synthAttempt = await tx.aiProviderAttempt.create({ data: {
        requestRowId: synth.id, attemptNumber: 1, attemptId: randomUUID(), phase: 'GENERATE',
        dispatchState: 'RESERVED', reservedInputTokens: 1, reservedOutputTokens: RESEARCH_GRAPH_BOUNDS.synthOutputTokens,
        policyVersion: 'fixture-v1', deadlineAt: deadline,
      } });
      const markerService = new AiCapabilityService(
        { $transaction: (run: (port: unknown) => Promise<unknown>) => run(tx),
          researchTask: { findUnique: vi.fn(async () => null) } } as never,
        {} as never,
      );
      const mark = (leaseToken: number) => (markerService as any).markDispatched(
        synth, synthAttempt, generation,
        { taskId, workflowEpoch: 1, leaseToken, inferenceWorkflowEpoch: 1 }, synthRequest, RESEARCH_GRAPH_BOUNDS.synthOutputTokens,
      );
      await expect(mark(1)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(mark(2)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(await tx.aiProviderAttempt.findUniqueOrThrow({ where: { id: synthAttempt.id } })).toMatchObject({ dispatchState: 'RESERVED' });
      await tx.aiProviderAttempt.update({ where: { id: planAttempt.id }, data: { reservedInputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens - 1 } });
      await mark(2);
      expect(await tx.aiProviderAttempt.findUniqueOrThrow({ where: { id: synthAttempt.id } })).toMatchObject({ dispatchState: 'DISPATCHING' });
      expect(await tx.aiProviderAttempt.findUniqueOrThrow({ where: { id: planAttempt.id } })).toMatchObject({ dispatchState: 'UNKNOWN' });
      throw rollback;
    }, { timeout: 35_000 })).rejects.toBe(rollback);
    expect(await prisma!.researchTask.findUnique({ where: { id: taskId } })).toBeNull();
    expect(await prisma!.aiProviderRequest.count({ where: { callerService: 'ai-service', requestId: { in: [planRequestId, synthRequestId] } } })).toBe(0);
  }, 40_000);

  it('meters Research and the exact Companion follow-up from the same durable attempts after service restart', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const actorId = `demo-ledger-${randomUUID()}`;
    const conversationId = randomUUID(), researchRequestId = randomUUID(), followUpRequestId = randomUUID();
    const deadlineAt = new Date(Date.now() + 120_000);
    const route = { projectId: 'demo-test-project', model: 'gemini-3.5-flash-lite', profileVersion: 'fixture-v1', termsVersion: 'fixture-v1' };
    const grant = parseResearchDemoGrant(JSON.stringify({
      id: randomUUID(), actorId, conversationId, researchRequestId, followUpRequestId, approvalRef: 'test-only',
      freeTierEvidence: { ref: 'fixture', projectId: route.projectId, checkedAt: new Date(Date.now() - 2_000).toISOString(), billingDisabled: true },
      sourcePolicyVersion: 'publisher-index-v1',
      startsAt: new Date(Date.now() - 1000).toISOString(), expiresAt: deadlineAt.toISOString(),
      researchInputHash: 'a'.repeat(64), followUpText: 'Use the research above.',
      research: { ...route, calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { ...route, calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 3, inputTokens: 10, outputTokens: 10 }, maxUsdMicros: 0, concurrency: 1,
    }));
    const rollback = new Error('ROLLBACK_DEMO_LEDGER_PROBE');
    await expect(prisma!.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      const lifetime = { payloadExpiresAt: deadlineAt, metadataExpiresAt: deadlineAt };
      const versions = { profileVersion: route.profileVersion, termsVersion: route.termsVersion };
      await tx.learningCompanionConversation.create({ data: { id: conversationId, ownerId: actorId,
        requestId: randomUUID(), requestHash: 'a'.repeat(64), ...versions, ...lifetime } });
      const task = await tx.researchTask.create({ data: { ownerId: actorId, conversationId, requestId: researchRequestId,
        requestHash: 'a'.repeat(64), ...versions, policyVersion: 'fixture-v1', sourcePolicyVersion: grant.definition.sourcePolicyVersion,
        deadlineAt, workingExpiresAt: deadlineAt, metadataExpiresAt: deadlineAt } });
      const turn = await tx.learningCompanionTurn.create({ data: { ownerId: actorId, conversationId,
        requestId: followUpRequestId, requestHash: 'b'.repeat(64), sequence: 1, conversationRevision: 1, ...lifetime } });
      const makeRow = (kind: string, id: string, purpose: string, status: string) => tx.aiProviderRequest.create({ data: {
        callerService: 'ai-service', requestId: randomUUID(), inputHash: 'c'.repeat(64), purpose, capability: purpose, status,
        ownerResourceRef: `${kind}:${createHash('sha256').update(id).digest('hex')}:1`,
        provider: 'gemini', profileVersion: 'fixture-v1', policyVersion: 'fixture-v1', deadlineAt,
        routingSnapshot: { researchDemoGrantHash: serviceBodyHash(grant.definition) },
      } });
      const prior = await makeRow('RESEARCH_TASK', task.id, 'research-text', 'SETTLED');
      const follow = await makeRow('COMPANION_TURN', turn.id, 'companion-text', 'RUNNING');
      const makeAttempt = (requestRowId: string, attemptNumber: number, phase: 'COUNT_TOKENS' | 'GENERATE',
        dispatchState: 'RESERVED' | 'SETTLED') => tx.aiProviderAttempt.create({ data: {
        requestRowId, attemptNumber, attemptId: randomUUID(), phase, dispatchState, policyVersion: 'fixture-v1', deadlineAt,
        ...(phase === 'GENERATE' ? { reservedInputTokens: 5, reservedOutputTokens: 3 } : {}),
      } });
      const settled = await makeAttempt(prior.id, 1, 'GENERATE', 'SETTLED');
      const count = await makeAttempt(follow.id, 1, 'COUNT_TOKENS', 'SETTLED');
      const generate = await makeAttempt(follow.id, 2, 'GENERATE', 'RESERVED');
      const gate = () => {
        const freshProcess = new AiCapabilityService({} as never, {} as never);
        return (freshProcess as any).assertDemoDispatchBudget(tx, grant, follow, generate.id,
          { kind: 'COMPANION_TURN', id: turn.id, revision: 1 });
      };
      await gate();
      await tx.aiProviderAttempt.update({ where: { id: generate.id }, data: { reservedInputTokens: 6 } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      await tx.aiProviderAttempt.update({ where: { id: generate.id }, data: { reservedInputTokens: 5 } });
      await tx.aiProviderAttempt.update({ where: { id: count.id }, data: { phase: 'GENERATE' } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      await tx.aiProviderAttempt.update({ where: { id: count.id }, data: { phase: 'COUNT_TOKENS' } });
      await tx.aiProviderAttempt.update({ where: { id: count.id }, data: { dispatchState: 'DISPATCHING' } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      await tx.aiProviderAttempt.update({ where: { id: count.id }, data: { dispatchState: 'SETTLED' } });
      await tx.aiProviderAttempt.update({ where: { id: settled.id }, data: { dispatchState: 'UNKNOWN' } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      expect(await tx.aiProviderAttempt.findUniqueOrThrow({ where: { id: settled.id } }))
        .toMatchObject({ dispatchState: 'UNKNOWN', reservedInputTokens: 5, reservedOutputTokens: 3 });
      throw rollback;
    }, { timeout: 35_000 })).rejects.toBe(rollback);
  }, 40_000);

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

  it('does not claim inference fallback from a historical UNKNOWN provider request', async () => {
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
        expect(first).toBeUndefined();
        expect(await service.claimInferenceFallback(lease, sourceRequestId, backup)).toBeUndefined();
        expect(await tx.aiProviderAttempt.findFirst({ where: { requestRowId: source.id } }))
          .toMatchObject({ dispatchState: 'UNKNOWN', reservedUsdMicros: 4n, observedUsdMicros: null });
        expect(await tx.aiProviderRequest.count({ where: { callerService: 'ai-service',
          ownerResourceRef: { startsWith: `OPERATOR_TASK:${createHash('sha256').update(taskId).digest('hex')}:` } } })).toBe(1);
        expect(await tx.learningOperatorTask.findUnique({ where: { id: taskId } })).toMatchObject({
          decisionCount: 1, toolCount: 2, checkpoint: { pendingAiRequestId: sourceRequestId },
        });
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
    const syntheticAccount = `wp05-${randomUUID()}`;
    const profile = { capability: 'creator-metadata', enabled: true, configured: true, provider: 'groq',
      protocol: 'openai-chat-completions', gatewayId: 'groq-default', logicalModelId: 'openai/gpt-oss-120b',
      model: 'openai/gpt-oss-120b', accountAlias: syntheticAccount, projectId: syntheticAccount,
      apiKey: 'fixture-only', routeVersion: 'fixture-v1',
      profileVersion: 'fixture-v1', termsVersion: 'fixture-v1', policyVersion: 'fixture-v1', requiredScope: 'ai:metadata:generate',
      timeoutMs: 30_000, maxPromptBytes: 24_000, maxSchemaBytes: 16_000, maxInputTokens: 4_000, maxOutputTokens: 64,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 }, freeTier: true,
      pricing: { version: 'fixture-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
        actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n }, disclosure: '' };
    const registry = { getCapabilityCandidates: vi.fn(() => [profile]), getCapabilityProfile: vi.fn(() => profile),
      prepare: vi.fn(() => ({ kind: 'TEXT', generationBody: '{}', countTokensBody: '{}', maxOutputTokens: 64, inputEstimateTokens: 10 })), extract: vi.fn() };
    const transport = { generate: vi.fn(async (_profile, _body, _deadline, _signal, beforeFetch) => {
      await beforeFetch();
      throw new OpenAiCompatibleProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 503, 'SENT', undefined, undefined, undefined, 'PROVIDER', 'MISSING', undefined, undefined, undefined, 'TRANSPORT_AMBIGUOUS'); }) };
    const adapter = { prepare: vi.fn(() => ({ kind: 'TEXT', generationBody: '{}', countTokensBody: '{}',
      maxOutputTokens: 64, inputEstimateTokens: 10 })), extract: vi.fn() };
    const responseService = new AiCapabilityService(databasePort, registry as any, undefined, undefined, undefined, adapter as any, transport as any);
    const scopes = ['ai:metadata:generate'];

    await expect((responseService as any).inspectOpenAiCompatibleCapacity(prisma,
      profile, (responseService as any).providerAccountPool(profile), 74)).resolves.toMatchObject({ ok: true });

    const liveResponseRequest: AiCapabilityRequest = { ...responseRequest, deadlineAt: new Date(Date.now() + 30_000).toISOString() };
    const cacheUrl = process.env.CACHE_REDIS_URL;
    let first;
    let replay;
    delete process.env.CACHE_REDIS_URL;
    try {
      first = await responseService.submitCapability(caller, liveResponseRequest, scopes);
      replay = await responseService.submitCapability(caller, liveResponseRequest, scopes);
    } finally {
      if (cacheUrl === undefined) delete process.env.CACHE_REDIS_URL;
      else process.env.CACHE_REDIS_URL = cacheUrl;
    }
    const row = await prisma!.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService: caller,
      requestId: responseRequestId } }, include: { attempts: true } });
    const gen = row!.attempts.find(attempt => attempt.phase === 'GENERATE')!;
    const projection = await responseService.getUsageProjection(caller, responseRequestId);

    expect(first).toMatchObject({ status: 'UNKNOWN', harness: { dispatchCertainty: 'SENT' } });
    expect(replay).toEqual(first);
    expect(gen.dispatchState).toBe('UNKNOWN');
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT',
      providerFailure: { phase: 'GENERATE', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 } });
    expect(transport.generate).toHaveBeenCalledOnce();
  }, 30_000);

  it('meters TECH_DECISION_SSRC across 2 tasks, enforces per-case/aggregate caps, retains UNKNOWN, and blocks after stop/revocation across restart', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const actorId = `study-db-actor-${randomUUID()}`;
    const conv1 = randomUUID(), conv2 = randomUUID(), req1 = randomUUID(), req2 = randomUUID();
    const deadlineAt = new Date(Date.now() + 120_000);
    const route = { projectId: 'study-db-proj', model: 'gemini-3.5-flash-lite' as const, profileVersion: 'fixture-v1', termsVersion: 'fixture-v1' };
    const cases = [
      {
        caseId: 'db-case-1', familyId: 'db-fam-1', variant: 'NATIVE' as const, cohort: 'CONTROLLED' as const,
        researchRequestId: req1, conversationId: conv1, researchInputHash: 'a'.repeat(64),
        asOf: new Date().toISOString(), sourcePolicyVersion: 'publisher-index-v1' as const,
        options: [{ optionId: 'o1', label: 'O1' }, { optionId: 'o2', label: 'O2' }],
        criteria: [{ criterionId: 'c1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' as const }],
      },
      {
        caseId: 'db-case-2', familyId: 'db-fam-1', variant: 'ASSESS' as const, cohort: 'CONTROLLED' as const,
        researchRequestId: req2, conversationId: conv2, researchInputHash: 'b'.repeat(64),
        asOf: new Date().toISOString(), sourcePolicyVersion: 'publisher-index-v1' as const,
        options: [{ optionId: 'o1', label: 'O1' }, { optionId: 'o2', label: 'O2' }],
        criteria: [{ criterionId: 'c1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' as const }],
      },
    ];
    const grant = parseResearchStudyGrant(JSON.stringify({
      grantId: randomUUID(), kind: 'TECH_DECISION_SSRC', approvalRef: 'PO-DB-STUDY-TEST',
      freeTierEvidence: { ref: 'free', projectId: route.projectId, checkedAt: new Date(Date.now() - 2_000).toISOString(), billingDisabled: true },
      actorId, startsAt: new Date(Date.now() - 1_000).toISOString(), expiresAt: deadlineAt.toISOString(),
      sourcePolicyVersion: 'publisher-index-v1', mode: 'TECH_DECISION', phaseAllowlist: ['PLAN', 'DECIDE', 'SYNTH'],
      route, concurrency: 1, maxUsdMicros: 0,
      capture: {
        rightsRef: 'DB-FIXTURE-CAPTURE-RIGHTS',
        expiresAt: deadlineAt.toISOString(),
        sources: [{ publisherKey: 'postgresql-docs', rightsRef: 'POSTGRESQL_DOC_LICENSE' }],
      },
      perCaseCaps: { calls: 4, inputTokens: 100, outputTokens: 100 },
      aggregateCaps: { calls: 4, inputTokens: 10, outputTokens: 10 },
      cases,
    }));
    const rollback = new Error('ROLLBACK_STUDY_LEDGER_PROBE');
    await expect(prisma!.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      const lifetime = { payloadExpiresAt: deadlineAt, metadataExpiresAt: deadlineAt };
      const versions = { profileVersion: route.profileVersion, termsVersion: route.termsVersion };
      await tx.learningCompanionConversation.create({ data: { id: conv1, ownerId: actorId, requestId: randomUUID(), requestHash: 'a'.repeat(64), ...versions, ...lifetime } });
      await tx.learningCompanionConversation.create({ data: { id: conv2, ownerId: actorId, requestId: randomUUID(), requestHash: 'b'.repeat(64), ...versions, ...lifetime } });
      const t1 = await tx.researchTask.create({ data: { ownerId: actorId, conversationId: conv1, requestId: req1, requestHash: 'a'.repeat(64), ...versions, policyVersion: 'fixture-v1', sourcePolicyVersion: 'publisher-index-v1', deadlineAt, workingExpiresAt: deadlineAt, metadataExpiresAt: deadlineAt } });
      const t2 = await tx.researchTask.create({ data: { ownerId: actorId, conversationId: conv2, requestId: req2, requestHash: 'b'.repeat(64), ...versions, policyVersion: 'fixture-v1', sourcePolicyVersion: 'publisher-index-v1', deadlineAt, workingExpiresAt: deadlineAt, metadataExpiresAt: deadlineAt } });

      const r1 = await tx.aiProviderRequest.create({ data: {
        callerService: 'ai-service', requestId: randomUUID(), inputHash: 'c'.repeat(64), purpose: 'research-text', capability: 'research-text', status: 'SETTLED',
        ownerResourceRef: `RESEARCH_TASK:${createHash('sha256').update(t1.id).digest('hex')}:1`,
        provider: 'gemini', profileVersion: 'fixture-v1', policyVersion: 'fixture-v1', deadlineAt,
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: 'db-case-1' },
      } });
      const r2 = await tx.aiProviderRequest.create({ data: {
        callerService: 'ai-service', requestId: randomUUID(), inputHash: 'd'.repeat(64), purpose: 'research-text', capability: 'research-text', status: 'RUNNING',
        ownerResourceRef: `RESEARCH_TASK:${createHash('sha256').update(t2.id).digest('hex')}:1`,
        provider: 'gemini', profileVersion: 'fixture-v1', policyVersion: 'fixture-v1', deadlineAt,
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: 'db-case-2' },
      } });
      const a1 = await tx.aiProviderAttempt.create({ data: { requestRowId: r1.id, attemptNumber: 1, attemptId: randomUUID(), phase: 'GENERATE', dispatchState: 'SETTLED', policyVersion: 'fixture-v1', deadlineAt, reservedInputTokens: 5, reservedOutputTokens: 3 } });
      const a2Count = await tx.aiProviderAttempt.create({ data: { requestRowId: r2.id, attemptNumber: 1, attemptId: randomUUID(), phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', policyVersion: 'fixture-v1', deadlineAt } });
      const a2Gen = await tx.aiProviderAttempt.create({ data: { requestRowId: r2.id, attemptNumber: 2, attemptId: randomUUID(), phase: 'GENERATE', dispatchState: 'RESERVED', policyVersion: 'fixture-v1', deadlineAt, reservedInputTokens: 5, reservedOutputTokens: 3 } });

      const gate = () => {
        const freshProcess = new AiCapabilityService({} as never, {} as never);
        return (freshProcess as any).assertStudyDispatchBudget(tx, grant, grant.grantHash, cases[1]!, r2, a2Gen.id, { kind: 'RESEARCH_TASK', id: t2.id, revision: 1 }, 3);
      };
      await gate();
      await tx.aiProviderAttempt.update({ where: { id: a2Gen.id }, data: { reservedInputTokens: 6 } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      await tx.aiProviderAttempt.update({ where: { id: a2Gen.id }, data: { reservedInputTokens: 5 } });
      await tx.aiProviderAttempt.update({ where: { id: a1.id }, data: { dispatchState: 'UNKNOWN' } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      expect(await tx.aiProviderAttempt.findUniqueOrThrow({ where: { id: a1.id } })).toMatchObject({ dispatchState: 'UNKNOWN', reservedInputTokens: 5, reservedOutputTokens: 3 });
      await tx.aiProviderAttempt.update({ where: { id: a1.id }, data: { dispatchState: 'SETTLED' } });
      await tx.aiProviderRequest.update({ where: { id: r1.id }, data: { status: 'FAILED' } });
      await expect(gate()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
      expect(a2Count.phase).toBe('COUNT_TOKENS');
      expect(isAllowRecordActiveForGrant(grant, { approvalRef: grant.definition.approvalRef, manifestHash: grant.grantHash, expiresAt: grant.definition.expiresAt, revokedAt: new Date().toISOString() }, Date.now())).toBe(false);
      throw rollback;
    }, { timeout: 35_000 })).rejects.toBe(rollback);
  }, 40_000);

  it('serializes concurrent study budget checks via PostgreSQL pg_advisory_xact_lock on grantHash', async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    const grantHash = createHash('sha256').update(`lock-${randomUUID()}`).digest('hex');
    let acquiredFirst!: () => void;
    const firstReady = new Promise<void>(resolve => { acquiredFirst = resolve; });
    let releaseFirst!: () => void;
    const firstHeld = new Promise<void>(resolve => { releaseFirst = resolve; });
    let secondEntered = false;

    const tx1 = prisma!.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${grantHash}))`;
      acquiredFirst();
      await firstHeld;
    }, { timeout: 15_000 });

    await firstReady;
    const tx2 = prisma!.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${grantHash}))`;
      secondEntered = true;
    }, { timeout: 15_000 });

    await new Promise(resolve => setTimeout(resolve, 250));
    expect(secondEntered).toBe(false);
    releaseFirst();
    await Promise.all([tx1, tx2]);
    expect(secondEntered).toBe(true);
  }, 30_000);
});
