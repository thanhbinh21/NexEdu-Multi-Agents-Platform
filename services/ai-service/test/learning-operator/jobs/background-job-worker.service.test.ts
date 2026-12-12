import { describe, expect, it, vi } from 'vitest';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';
import { QualificationCallBudget } from '../../../src/capabilities/qualification-call-budget.js';
import { deriveOperatorCapabilityRequestId } from '../../../src/learning-operator/providers/ai-decision.provider.js';
import { deriveCompanionCapabilityRequestId } from '../../../src/learning-companion/providers/ai-companion.provider.js';
import { deriveFallbackCapabilityRequestId, type InferenceFallbackV1 } from '../../../src/infrastructure/llm/inference-fallback.js';
import { parseQualificationCaseSummary } from '../../../src/qualification/corpus.js';

const job = { schemaVersion: 2, jobId: '11111111-1111-4111-8111-111111111111', kind: 'RUN_OPERATOR',
  targetId: '22222222-2222-4222-8222-222222222222', targetRevision: 3, deliveryRevision: 1,
  writerGeneration: 4, profileVersion: 'profile-v1', expiresAt: '2026-11-12T00:00:00.000Z' };
const envelope = { event_id: `${job.jobId}:1`, event_type: 'ai.background.jobs.v2', schema_version: 1,
  timestamp: '2026-11-11T00:00:00.000Z', trace_id: 'worker-test', correlation_id: job.targetId, data: job };
const lease = { taskId: job.targetId, ownerId: '33333333-3333-4333-8333-333333333333', leaseToken: 9,
  workerSlot: 1, writerGeneration: job.writerGeneration };

it('dispatches each v4 locator only to the unified child handler and acknowledges old deliveries', async () => {
  for (const kind of ['RUN_CHILD', 'JOIN_CHILD']) {
    const data = { ...job, schemaVersion: 4, workflowEpoch: 3, kind };
    const fixture = workerFixture();
    Object.assign(fixture.outbox, { schemaVersion: 4, status: 'V4', job: data });
    const handle = vi.fn();
    Object.assign(fixture.worker, { childTasks: { handle } });
    const message = JSON.stringify({ ...envelope, data });
    const source = { topic: envelope.event_type, partition: 0, offset: '4' };
    expect(await fixture.worker.handle(message, source)).toBe('ACK');
    expect(handle).toHaveBeenCalledTimes(1);
    fixture.outbox.deliveryRevision++;
    expect(await fixture.worker.handle(message, source)).toBe('ACK');
    expect(handle).toHaveBeenCalledTimes(1);
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
  }
});

function workerFixture(recovery?: { afterRun: (job: unknown, lease: unknown) => Promise<'HANDLED' | 'NOOP' | 'HOLD'> },
  role: 'api' | 'dispatcher' | 'worker' | 'combined' = 'api',
  consumerFactory?: (groupId: string) => Promise<any>, qualificationRuntime?: any) {
  const outbox = { id: job.jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 1, deliveryState: 'DELIVERED',
    nextAttemptAt: new Date(0), executionAttempts: 0, retryCount: 0, boundLeaseToken: null, boundWriterGeneration: null, job: { ...job } };
  const tx = { aiAgentJobOutbox: { findUnique: vi.fn(async () => outbox), update: vi.fn(async ({ data }: any) => Object.assign(outbox, data)),
    updateMany: vi.fn(async () => ({ count: 1 })) }, aiJobQuarantine: { createMany: vi.fn(async () => ({ count: 1 })) },
    learningOperatorTask: { findUnique: vi.fn(async () => null), findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 1 })) },
    learningOperatorUsageAttempt: { count: vi.fn(async () => 0) },
    learningOperatorOperation: { findUnique: vi.fn(async () => null) },
    learningCompanionTurn: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    learningCompanionConversation: { findUnique: vi.fn(async () => null) },
    aiProviderRequest: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: job.writerGeneration })) },
    $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1) };
  const prisma = { ...tx, $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
  const tasks = { policy: { leaseMs: 30_000, maxSlots: 2 }, claim: vi.fn(async () => {
    Object.assign(outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken, boundWriterGeneration: lease.writerGeneration });
    return lease;
  }), deferBackgroundClaim: vi.fn(async () => true),
    startBackgroundExecution: vi.fn(async () => { outbox.executionAttempts++; return { started: true }; }) };
  const companion = { claim: vi.fn(), deferBackgroundClaim: vi.fn(), startBackgroundExecution: vi.fn(),
    config: { leaseMs: 30_000, maxSlots: 2 }, runClaimed: vi.fn(async () => undefined) };
  const operatorRunner = { runClaimed: vi.fn(async () => undefined) };
  const permits = { reserve: vi.fn(async () => false), renew: vi.fn(async () => true), release: vi.fn(async () => undefined) };
  return { outbox, tx, tasks, companion, operatorRunner, permits,
    worker: new BackgroundJobWorkerService(prisma as never, tasks as never, companion as never, operatorRunner as never,
      permits as never, recovery as never, role, consumerFactory as never, qualificationRuntime) };
}

function liveRuntime() {
  const manifest = { version: 1, runId: '99999999-9999-4999-8999-999999999999', actorId: lease.ownerId, mode: 'LIVE',
    requestIds: { conversationCreate: '88888888-8888-4888-8888-888888888888',
      companion: ['77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666'],
      operator: '55555555-5555-4555-8555-555555555555' },
    resources: { taskId: job.targetId }, limits: { maxPhysicalCalls: 1, maxOperatorCalls: 1, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1 }, allowance: { id: 'approved-test-allowance', maxPhysicalCalls: 1 } };
  return { mode: 'LIVE', manifest, budget: new QualificationCallBudget(manifest.limits) };
}

function liveCompanionRuntime() {
  const runtime = liveRuntime();
  runtime.manifest.resources = { conversationId: '44444444-4444-4444-8444-444444444444' };
  runtime.manifest.admissions = {
    conversation: { requestId: runtime.manifest.requestIds.conversationCreate,
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
    companion: runtime.manifest.requestIds.companion.map((requestId, index) => ({ requestId, expectedRevision: index + 1,
      text: index ? 'Explain that part' : 'Learn SQL' })),
  };
  return runtime;
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

describe('AI background job worker', () => {
  it('acks read-only Unified turns while their provider work is pending so another conversation can run', async () => {
    const fixture = workerFixture();
    const worker = fixture.worker as any;
    const baseJob = { ...job, kind: 'RUN_COMPANION' } as any;
    const jobs = [
      { ...baseJob, jobId: '11111111-1111-4111-8111-111111111111', targetId: '22222222-2222-4222-8222-222222222222' },
      { ...baseJob, jobId: '33333333-3333-4333-8333-333333333333', targetId: '44444444-4444-4444-8444-444444444444' },
    ];
    const leases = jobs.map((current, index) => ({ turnId: current.targetId,
      conversationId: index ? '66666666-6666-4666-8666-666666666666' : '55555555-5555-4555-8555-555555555555',
      ownerId: lease.ownerId, leaseToken: 9 + index, workerSlot: index + 1, writerGeneration: job.writerGeneration }));
    const turns = leases.map((current, index) => ({ id: current.turnId, ownerId: current.ownerId,
      conversationId: current.conversationId, leaseToken: current.leaseToken, writerGeneration: current.writerGeneration,
      status: 'RUNNING', input: { unified: { schemaVersion: 1, runId: `run-${index}`, purpose: 'MAIN' } },
      conversation: { engineVersion: 'UNIFIED_V1' } }));
    const pending = [deferred<void>(), deferred<void>()];
    const entered = [deferred<void>(), deferred<void>()];
    const reserveWithPolicy = vi.fn(async () => ({ acquired: true, permitValidUntil: new Date(Date.now() + 30_000) }));
    Object.assign(fixture.permits, {
      reserveWithPolicy,
      renewWithPolicy: vi.fn(async () => ({ renewed: true })),
      releaseWithPolicy: vi.fn(async () => undefined),
    });
    fixture.companion.claim.mockImplementation(async (turnId: string) => leases.find(item => item.turnId === turnId) as never);
    fixture.companion.startBackgroundExecution.mockResolvedValue({ started: true, activeDeadlineAt: new Date(Date.now() + 60_000) } as never);
    fixture.companion.runClaimed.mockImplementation(async () => {
      const callIndex = fixture.companion.runClaimed.mock.calls.length - 1;
      entered[callIndex]?.resolve();
      return pending[callIndex]?.promise;
    });
    fixture.tx.learningCompanionTurn.findUnique.mockImplementation(async ({ where }: any) => turns.find(item => item.id === where.id) as any);
    vi.spyOn(worker, 'hasLiveBinding').mockResolvedValue(false);
    vi.spyOn(worker, 'completeClaim').mockResolvedValue(true);
    const renewLease = vi.spyOn(worker, 'renewLease').mockReturnValue(async () => {});

    let firstExecution: Promise<unknown> | undefined;
    let secondExecution: Promise<unknown> | undefined;
    try {
      firstExecution = worker.executeCurrentJob(jobs[0], { deliveryRevision: 1, deliveryState: 'DELIVERED', nextAttemptAt: new Date(0) }, undefined, false, undefined, true);
      const firstAck = vi.fn();
      void firstExecution.then(firstAck);
      await entered[0].promise;
      await vi.waitFor(() => expect(firstAck).toHaveBeenCalledWith('ACK'), { timeout: 1_000, interval: 10 });

      secondExecution = worker.executeCurrentJob(jobs[1], { deliveryRevision: 1, deliveryState: 'DELIVERED', nextAttemptAt: new Date(0) }, undefined, false, undefined, true);
      const secondAck = vi.fn();
      void secondExecution.then(secondAck);
      await entered[1].promise;
      await vi.waitFor(() => expect(secondAck).toHaveBeenCalledWith('ACK'), { timeout: 1_000, interval: 10 });

      expect(reserveWithPolicy.mock.calls.map(([permit]) => permit.conversationId)).toEqual(leases.map(item => item.conversationId));
      expect(renewLease.mock.calls.map(([, , , , kafkaHeartbeat]) => kafkaHeartbeat)).toEqual([undefined, undefined]);
      expect((worker as any).activeCompanionHandles.size).toBe(2);
    } finally {
      pending[0].resolve();
      pending[1].resolve();
      await Promise.allSettled([firstExecution, secondExecution].filter(Boolean) as Promise<unknown>[]);
      await worker.onModuleDestroy();
    }
  });

  it('keeps native or unverified Companion turns actor-wide and awaited', async () => {
    const fixture = workerFixture();
    const worker = fixture.worker as any;
    const companionJob = { ...job, kind: 'RUN_COMPANION', targetId: '44444444-4444-4444-8444-444444444444' } as any;
    const companionLease = { turnId: companionJob.targetId, conversationId: '55555555-5555-4555-8555-555555555555',
      ownerId: lease.ownerId, leaseToken: 9, workerSlot: 1, writerGeneration: job.writerGeneration };
    const reserveWithPolicy = vi.fn(async () => ({ acquired: true }));
    Object.assign(fixture.permits, {
      reserveWithPolicy,
      renewWithPolicy: vi.fn(async () => ({ renewed: true })),
      releaseWithPolicy: vi.fn(async () => undefined),
    });
    fixture.companion.claim.mockResolvedValue(companionLease as never);
    fixture.companion.startBackgroundExecution.mockResolvedValue({ started: true, activeDeadlineAt: new Date(Date.now() + 60_000) } as never);
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: lease.ownerId, conversationId: companionLease.conversationId,
      leaseToken: companionLease.leaseToken, writerGeneration: companionLease.writerGeneration, status: 'RUNNING',
      input: { unified: { schemaVersion: 1, runId: 'native-run', purpose: 'MAIN' }, actionBinding: { action: 'CREATE' } },
      conversation: { engineVersion: 'UNIFIED_V1' } } as never);
    vi.spyOn(worker, 'hasLiveBinding').mockResolvedValue(false);
    vi.spyOn(worker, 'completeClaim').mockResolvedValue(true);
    vi.spyOn(worker, 'renewLease').mockReturnValue(async () => {});

    await expect(worker.executeCurrentJob(companionJob,
      { deliveryRevision: 1, deliveryState: 'DELIVERED', nextAttemptAt: new Date(0) }, undefined, false, undefined, true)).resolves.toBe('ACK');

    expect(reserveWithPolicy.mock.calls[0]?.[0]).not.toHaveProperty('conversationId');
    expect(worker.activeCompanionHandles.size).toBe(0);
  });

  it('acks a precisely deferred Companion capacity wait without completing its retryable outbox claim', async () => {
    const fixture = workerFixture();
    const companionJob = { ...job, kind: 'RUN_COMPANION', targetId: '44444444-4444-4444-8444-444444444444' } as any;
    const companionLease = { turnId: companionJob.targetId, conversationId: '55555555-5555-4555-8555-555555555555',
      ownerId: lease.ownerId, leaseToken: 9, workerSlot: 1, writerGeneration: job.writerGeneration };
    fixture.permits.reserve.mockResolvedValue(true);
    fixture.companion.claim.mockResolvedValue(companionLease as never);
    fixture.companion.startBackgroundExecution.mockResolvedValue({ started: true, activeDeadlineAt: new Date(Date.now() + 60_000) } as never);
    fixture.companion.runClaimed.mockResolvedValue('DEFERRED' as never);
    const complete = vi.spyOn(fixture.worker as any, 'completeClaim').mockResolvedValue(true);
    vi.spyOn(fixture.worker as any, 'renewLease').mockReturnValue(async () => {});

    await expect((fixture.worker as any).executeCurrentJob(companionJob, {
      deliveryRevision: 1, deliveryState: 'DELIVERED', nextAttemptAt: new Date(0),
    })).resolves.toBe('ACK');

    expect(fixture.companion.runClaimed).toHaveBeenCalledWith(companionLease, expect.any(AbortSignal), expect.any(Date), companionJob);
    expect(complete).not.toHaveBeenCalled();
    expect(fixture.permits.release).toHaveBeenCalledOnce();
  });

  it('locks runtime authority before task and outbox on Research worker state transitions', async () => {
    const fixture = workerFixture();
    const researchJob = { ...job, schemaVersion: 3, kind: 'RUN_RESEARCH', deliveryRevision: 1 } as any;
    const researchLease = { ...lease, workflowEpoch: 1 } as any;
    const locks: string[] = [];
    fixture.tx.$queryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      const sql = strings.join(' ').toLowerCase();
      if (sql.includes('ai_runtime_authorities')) locks.push(`authority:${/for\s+update/iu.test(sql)}`);
      else if (sql.includes('research_tasks')) locks.push(`task:${/for\s+update/iu.test(sql)}`);
      else if (sql.includes('ai_agent_job_outbox')) locks.push(`outbox:${/for\s+update/iu.test(sql)}`);
      return [];
    });
    const worker = fixture.worker as any;
    const transitions: Array<[string, () => Promise<unknown>]> = [
      ['defer claimed Research', () => worker.deferResearchClaim(researchLease, researchJob, 'TEST')],
      ['complete Research JOIN', () => worker.completeResearchJoin({ ...researchJob, kind: 'JOIN_RESEARCH' }, 'JOINED')],
      ['defer unclaimed Research', () => worker.deferResearchUnclaimed(researchJob, 'TEST')],
      ['complete Research claim', () => worker.completeResearchClaim(researchJob, researchLease)],
      ['recover Research after run', () => worker.recoverResearchAfterRun(researchJob, researchLease)],
      ['park Research for capacity', () => worker.parkResearchClaim(researchJob, researchLease,
        { kind: 'WAIT_CAPACITY', retryAt: new Date(), dimension: 'PROVIDER_RPM', usageJournal: {} })],
    ];

    for (const [name, transition] of transitions) {
      locks.length = 0;
      await transition();
      expect(locks, name).toEqual(['authority:true', 'task:true', 'outbox:true']);
    }
  });

  it('restores readiness when Kafka rejoins after a transient crash', async () => {
    vi.stubEnv('KAFKA_BROKER', '127.0.0.1:9092');
    const listeners = new Map<string, () => void>();
    const consumer = {
      events: { CRASH: 'crash', GROUP_JOIN: 'group_join', STOP: 'stop', DISCONNECT: 'disconnect' },
      on: (event: string, listener: () => void) => listeners.set(event, listener),
      subscribe: vi.fn(async () => undefined),
      run: vi.fn(async () => undefined),
      stop: vi.fn(async () => undefined),
      disconnect: vi.fn(async () => undefined),
    };
    const { worker } = workerFixture(undefined, 'worker', async () => consumer);
    try {
      await worker.onModuleInit();
      expect(worker.isReady()).toBe(true);
      listeners.get('crash')?.();
      expect(worker.isReady()).toBe(false);
      listeners.get('group_join')?.();
      expect(worker.isReady()).toBe(true);
    } finally {
      await worker.onModuleDestroy();
      vi.unstubAllEnvs();
    }
    listeners.get('group_join')?.();
    expect(worker.isReady()).toBe(false);
  });

  it.each(['valid', 'wrong-operation', 'unsettled', 'restart'])('allows one same-process confirmed Apply only: %s', async scenario => {
    const runtime: any = liveRuntime(); Object.assign(runtime.manifest, { scope: 'OPERATOR_ONLY', ownerApply: true, operatorDialogue: { replies: [] } });
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const operation = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', taskId: job.targetId,
      commandId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
      status: 'CONFIRMED', receiptKey: null };
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'APPLY_QUEUED', currentOperationId: operation.id,
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, decisionCount: 1, toolCount: 3, leaseToken: 2, checkpoint: {} };
    fixture.tx.learningOperatorTask.findUnique.mockImplementation(async () => task as any);
    fixture.tx.learningOperatorOperation.findUnique.mockImplementation(async () => operation as any);
    fixture.tx.learningOperatorUsageAttempt.count.mockResolvedValue(1);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
    ] } as any);
    const worker = fixture.worker as any;
    worker.qualificationRunStarted = true;
    worker.qualificationOperatorProgress = { taskId: task.id, decisions: 1, revision: job.targetRevision - 1, leaseToken: 1, status: 'WAITING_CONFIRMATION', replyIndex: 0 };
    worker.qualificationPreparedOperation = { ...operation, status: 'DRAFT' };
    fixture.permits.reserve.mockResolvedValue(true);
    fixture.operatorRunner.runClaimed.mockImplementation(async () => {
      Object.assign(task, { status: 'COMPLETED', leaseToken: lease.leaseToken, workerSlot: null, leaseUntil: null, profileVersion: job.profileVersion });
      operation.status = 'COMMITTED'; operation.receiptKey = 'receipt' as any;
    });
    if (scenario === 'wrong-operation') task.currentOperationId = job.jobId;
    if (scenario === 'unsettled') fixture.tx.aiProviderRequest.findFirst.mockResolvedValue(null);
    if (scenario === 'restart') worker.qualificationPreparedOperation = undefined;
    if (scenario !== 'valid') {
      await expect(fixture.worker.executeExactQualificationJob(job as any)).rejects.toThrow();
      expect(fixture.operatorRunner.runClaimed).not.toHaveBeenCalled();
    } else {
      await expect(fixture.worker.executeExactQualificationJob(job as any)).resolves.toBe('ACK');
      expect(task.decisionCount).toBe(1);
      await expect(fixture.worker.executeExactQualificationJob(job as any)).rejects.toThrow();
      expect(fixture.operatorRunner.runClaimed).toHaveBeenCalledOnce();
    }
  });
  it.each(['NOT_SENT', 'SENT'])('stops a resumed claim only with settled prefix and %s pending proof', async dispatchState => {
    const runtime: any = liveRuntime(); runtime.manifest.operatorDialogue = { replies: [] }; runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const { deriveOperatorCapabilityRequestId } = await import('../../../src/learning-operator/providers/ai-decision.provider.js');
    const pendingId = deriveOperatorCapabilityRequestId(job.targetId, 3);
    (fixture.worker as any).qualificationOperatorProgress = { taskId: job.targetId, decisions: 2, revision: job.targetRevision - 1,
      leaseToken: 1, status: 'WAITING_INPUT', replyIndex: 0 };
    Object.assign(fixture.outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken,
      boundWriterGeneration: lease.writerGeneration, executionAttempts: 1 });
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({ id: job.targetId, ownerId: lease.ownerId,
      requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', currentOperationId: null, status: 'RUNNING',
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, profileVersion: job.profileVersion,
      decisionCount: 3, toolCount: 2, leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, checkpoint: { pendingAiRequestId: pendingId } } as any);
    fixture.tx.learningOperatorUsageAttempt.count.mockResolvedValue(3);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() }, { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() }] } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{ status: dispatchState === 'NOT_SENT' ? 'FAILED' : 'UNKNOWN', attempts: [{ dispatchState }] }] as any);
    await expect((fixture.worker as any).terminalizeExactQualificationJob(job, lease)).resolves.toBe(dispatchState === 'NOT_SENT');
    expect(fixture.tx.learningOperatorTask.updateMany).toHaveBeenCalledTimes(dispatchState === 'NOT_SENT' ? 1 : 0);
  });
  it('continues only the same-process dialogue after settled clarification and a new background revision', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [{ requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', answer: 'SQL beginner' }] };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const task: any = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', currentOperationId: null, status: 'QUEUED', backgroundRevision: job.targetRevision,
      writerGeneration: job.writerGeneration, decisionCount: 0, toolCount: 0, activeUsedMs: 0, leaseToken: 0, checkpoint: null };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task);
    fixture.tx.learningOperatorTask.findUnique.mockImplementation(async () => ({ ...task }));
    fixture.tx.learningOperatorUsageAttempt.count.mockImplementation(async () => task.decisionCount);
    const execute = vi.spyOn(fixture.worker as any, 'executeCurrentJob').mockImplementation(async () => {
      task.decisionCount += 2; task.toolCount += 1; task.status = task.decisionCount === 2 ? 'WAITING_INPUT' : 'WAITING_CONFIRMATION';
      return 'ACK';
    });
    // Next request has no journal; previous decisions do.
    const { deriveOperatorCapabilityRequestId } = await import('../../../src/learning-operator/providers/ai-decision.provider.js');
    fixture.tx.aiProviderRequest.findFirst.mockImplementation(async ({ where }: any) => {
      const previous = Array.from({ length: task.decisionCount }, (_, index) => deriveOperatorCapabilityRequestId(task.id, index + 1));
      return typeof where.requestId === 'string' && previous.includes(where.requestId) ? ({ status: 'SETTLED', attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ] } as any) : null;
    });
    await expect(fixture.worker.executeExactQualificationJob(job as never)).resolves.toBe('ACK');
    const next = { ...job, jobId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', targetRevision: job.targetRevision + 1 };
    Object.assign(task, { status: 'QUEUED', backgroundRevision: next.targetRevision, leaseToken: 2 });
    Object.assign(fixture.outbox, { id: next.jobId, job: next, causationId: runtime.manifest.operatorDialogue.replies[0].requestId });
    await expect(fixture.worker.executeExactQualificationJob(next as never)).resolves.toBe('ACK');
    expect(execute).toHaveBeenCalledTimes(2);
    expect(task.decisionCount).toBe(4);
    const restarted = workerFixture(undefined, 'api', undefined, runtime);
    Object.assign(restarted.outbox, fixture.outbox);
    restarted.tx.learningOperatorTask.findUnique.mockResolvedValue({ ...task, status: 'QUEUED' });
    await expect(restarted.worker.executeExactQualificationJob(next as never)).rejects.toThrow();
  });
  it('continues a changed-goal dialogue only after the exact prior DRAFT is invalidated', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [], changedGoal: {
      requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', text: 'Use PostgreSQL instead' } };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const operationId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    let operationStatus = 'DRAFT';
    const task: any = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', currentOperationId: null, status: 'QUEUED', backgroundRevision: job.targetRevision,
      writerGeneration: job.writerGeneration, decisionCount: 0, toolCount: 0, activeUsedMs: 0, leaseToken: 0, checkpoint: null };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task);
    fixture.tx.learningOperatorTask.findUnique.mockImplementation(async () => ({ ...task }));
    fixture.tx.learningOperatorUsageAttempt.count.mockImplementation(async () => task.decisionCount);
    fixture.tx.learningOperatorOperation.findUnique.mockImplementation(async () => ({ id: operationId, taskId: task.id, status: operationStatus } as never));
    const execute = vi.spyOn(fixture.worker as any, 'executeCurrentJob').mockImplementation(async () => {
      task.decisionCount += 2; task.toolCount += 1; task.status = 'WAITING_CONFIRMATION'; task.currentOperationId = operationId;
      operationStatus = 'DRAFT'; return 'ACK';
    });
    const { deriveOperatorCapabilityRequestId } = await import('../../../src/learning-operator/providers/ai-decision.provider.js');
    fixture.tx.aiProviderRequest.findFirst.mockImplementation(async ({ where }: any) => {
      const previous = Array.from({ length: task.decisionCount }, (_, index) => deriveOperatorCapabilityRequestId(task.id, index + 1));
      return typeof where.requestId === 'string' && previous.includes(where.requestId) ? ({ status: 'SETTLED', attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ] } as any) : null;
    });
    await expect(fixture.worker.executeExactQualificationJob(job as never)).resolves.toBe('ACK');
    const next = { ...job, jobId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', targetRevision: job.targetRevision + 1 };
    operationStatus = 'REJECTED';
    Object.assign(task, { currentOperationId: null, status: 'QUEUED', backgroundRevision: next.targetRevision, leaseToken: 2 });
    Object.assign(fixture.outbox, { id: next.jobId, job: next, causationId: runtime.manifest.operatorDialogue.changedGoal.requestId });
    await expect(fixture.worker.executeExactQualificationJob(next as never)).resolves.toBe('ACK');
    expect(execute).toHaveBeenCalledTimes(2);
    expect(fixture.tx.learningOperatorOperation.findUnique).toHaveBeenCalledWith({ where: { id: operationId } });
  });
  it('requires every dialogue decision journal to be settled before accepting a proposal segment', async () => {
    const runtime: any = liveRuntime(); runtime.manifest.operatorDialogue = { replies: [] }; runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: lease.ownerId, kind: 'GOAL_TO_SKILLS',
      status: 'WAITING_CONFIRMATION', decisionCount: 3, toolCount: 3, activeUsedMs: 1, currentOperationId: 'operation', checkpoint: null } as any);
    const settled = { status: 'SETTLED', attempts: [{ phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() }] };
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue(settled as any);
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(true);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValueOnce(settled as any).mockResolvedValueOnce({ status: 'UNKNOWN', attempts: [] } as any);
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(false);
  });
  it('accepts and reports a pinned DeepSeek one-GENERATE settlement with explicit cost provenance', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.qualificationProvider = 'DEEPSEEK';
    runtime.manifest.usdAccountingBasis = 'GENERATION_LEDGER';
    runtime.manifest.pinnedRoute = { model: 'deepseek-v4-flash', projectId: 'deepseek-account', profileVersion: 'deepseek-v1@abc123' };
    runtime.manifest.operatorDialogue = { replies: [] };
    runtime.manifest.limits.maxOperatorCalls = 1;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const generate = { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', phase: 'GENERATE', dispatchState: 'SETTLED',
      settledAt: new Date('2026-11-12T00:00:00.000Z'), observedInputTokens: 28, observedOutputTokens: 12, observedUsdMicros: 5n,
      outcome: 'SETTLED|DEEPSEEK|COST=REPORTED|INPUT_TOKENS=28|OUTPUT_TOKENS=12|CACHED=7|REASONING=3' };
    const request = { requestId, provider: 'deepseek', status: 'SETTLED', model: runtime.manifest.pinnedRoute.model,
      projectId: runtime.manifest.pinnedRoute.projectId, profileVersion: runtime.manifest.pinnedRoute.profileVersion,
      attempts: [generate] };
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'COMPLETED', decisionCount: 1, toolCount: 1, activeUsedMs: 1,
      outcome: { kind: 'COMPLETE' }, checkpoint: {}, currentOperationId: null };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as any);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue(request as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([request] as any);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(true);
    const summary = await fixture.worker.readQualificationCaseSummary();
    expect(summary).toMatchObject({
      requestIds: [requestId], attemptIds: [generate.attemptId], settlement: 'SETTLED', physicalCalls: 1,
      inputTokens: 28, outputTokens: 12, usdMicros: 5, usdAccountingBasis: 'GENERATION_LEDGER',
      countCostUnreported: false, caseOutcome: 'SUCCESS',
      providerEvidence: {
        complete: true,
        pinnedRoute: runtime.manifest.pinnedRoute,
        requests: [{ requestId, provider: 'deepseek', status: 'SETTLED', route: runtime.manifest.pinnedRoute }],
        attempts: [{ requestId, attemptId: generate.attemptId, phase: 'GENERATE', dispatchState: 'SETTLED',
          settledAt: '2026-11-12T00:00:00.000Z', inputTokens: 28, outputTokens: 12, usdMicros: 5,
          costBasis: 'REPORTED', accountingLimitExceeded: false, cachedTokens: 7, reasoningTokens: 3 }],
      },
    });
    expect(parseQualificationCaseSummary(summary)).toMatchObject({ providerEvidence: summary.providerEvidence });
    const { providerEvidence: _newEvidence, ...legacySummary } = summary;
    expect(parseQualificationCaseSummary(legacySummary)).toMatchObject({ caseOutcome: 'SUCCESS' });
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ ...request, attempts: [{ ...generate,
      outcome: 'SETTLED|DEEPSEEK|COST=ESTIMATED|INPUT_TOKENS=28|OUTPUT_TOKENS=12' }] } as any);
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(true);
  });
  it('keeps an unknown DeepSeek request and its missing usage explicit in per-case evidence', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.qualificationProvider = 'DEEPSEEK';
    runtime.manifest.usdAccountingBasis = 'GENERATION_LEDGER';
    runtime.manifest.pinnedRoute = { model: 'deepseek-v4-flash', projectId: 'deepseek-account', profileVersion: 'deepseek-v1@abc123' };
    runtime.manifest.operatorDialogue = { replies: [] };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const unknownAttempt = { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', phase: 'GENERATE', dispatchState: 'UNKNOWN',
      settledAt: null, observedInputTokens: null, observedOutputTokens: null, observedUsdMicros: null,
      outcome: 'GENERATE_DEEPSEEK_TIMEOUT|COST=MISSING|USAGE=UNKNOWN' };
    const request = { requestId, provider: 'deepseek', status: 'UNKNOWN', model: runtime.manifest.pinnedRoute.model,
      projectId: runtime.manifest.pinnedRoute.projectId, profileVersion: runtime.manifest.pinnedRoute.profileVersion,
      attempts: [unknownAttempt] };
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', decisionCount: 1, toolCount: 1, activeUsedMs: 1,
      outcome: { reason: 'UNKNOWN_OUTCOME' }, checkpoint: {}, currentOperationId: null };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as any);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue(request as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([request] as any);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    const summary = await fixture.worker.readQualificationCaseSummary();
    expect(summary).toMatchObject({ settlement: 'UNRESOLVED', caseOutcome: 'HARNESS_FAILURE',
      providerEvidence: {
        complete: true,
        requests: [{ requestId, provider: 'deepseek', status: 'UNKNOWN', route: runtime.manifest.pinnedRoute }],
        attempts: [{ requestId, attemptId: unknownAttempt.attemptId, dispatchState: 'UNKNOWN', settledAt: null,
          inputTokens: null, outputTokens: null, usdMicros: null, costBasis: 'MISSING' }],
      },
    });
    expect(parseQualificationCaseSummary(summary)).toMatchObject({ providerEvidence: summary.providerEvidence });
  });
  it.each([
    ['provider', { provider: 'gemini' }],
    ['request status', { status: 'UNKNOWN' }],
    ['model', { model: 'deepseek-v3' }],
    ['project', { projectId: 'another-account' }],
    ['profile', { profileVersion: 'deepseek-v1@wrong' }],
    ['attempt certainty', { attempts: [{ phase: 'GENERATE', dispatchState: 'UNKNOWN', settledAt: new Date(),
      observedUsdMicros: 5, outcome: 'SETTLED|DEEPSEEK|COST=REPORTED' }] }],
    ['attempt timestamp', { attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: null,
      observedUsdMicros: 5, outcome: 'SETTLED|DEEPSEEK|COST=REPORTED' }] }],
    ['token-count phase', { attempts: [{ phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
      observedUsdMicros: 0, outcome: 'COUNTED' }] }],
    ['multiple physical phases', { attempts: [
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(), observedUsdMicros: 5,
        outcome: 'SETTLED|DEEPSEEK|COST=REPORTED' },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(), observedUsdMicros: 5,
        outcome: 'SETTLED|DEEPSEEK|COST=REPORTED' },
    ] }],
    ['unreported cost', { attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
      observedUsdMicros: null, outcome: 'SETTLED|DEEPSEEK|COST=MISSING' }] }],
    ['malformed cost', { attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
      observedUsdMicros: 5, outcome: 'SETTLED|DEEPSEEK|COST=MALFORMED' }] }],
    ['accounting limit', { attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
      observedUsdMicros: 5, outcome: 'SETTLED|DEEPSEEK|COST=REPORTED|LIMIT_EXCEEDED' }] }],
    ['wrong cost origin', { attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
      observedUsdMicros: 5, outcome: 'SETTLED|GROQ|COST=REPORTED' }] }],
  ])('rejects DeepSeek settlement with invalid %s evidence', async (_case, mutation) => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.qualificationProvider = 'DEEPSEEK';
    runtime.manifest.usdAccountingBasis = 'GENERATION_LEDGER';
    runtime.manifest.pinnedRoute = { model: 'deepseek-v4-flash', projectId: 'deepseek-account', profileVersion: 'deepseek-v1@abc123' };
    runtime.manifest.operatorDialogue = { replies: [] };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const request = { provider: 'deepseek', status: 'SETTLED', model: runtime.manifest.pinnedRoute.model,
      projectId: runtime.manifest.pinnedRoute.projectId, profileVersion: runtime.manifest.pinnedRoute.profileVersion,
      attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(), observedUsdMicros: 5,
        outcome: 'SETTLED|DEEPSEEK|COST=ESTIMATED' }], ...mutation };
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue(request as any);
    await expect((fixture.worker as any).qualificationRequestsSettled([deriveOperatorCapabilityRequestId(job.targetId, 1)], 'deepseek',
      fixture.tx, runtime.manifest.pinnedRoute)).resolves.toBe(false);
  });
  it('accepts the fault-case backup result while retaining the original Gemini request as unknown', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.qualificationFault = { caseId: 'GEMINI_503_SENT_UNKNOWN', lane: 'OPERATOR', stage: 'operator',
      requestId: deriveOperatorCapabilityRequestId(job.targetId, 1) };
    runtime.manifest.limits.maxOperatorCalls = 4;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const sourceRequestId = runtime.manifest.qualificationFault.requestId;
    const activeRequestId = deriveFallbackCapabilityRequestId('OPERATOR', job.targetId, 'DECIDE', 2);
    const claim: InferenceFallbackV1 = { version: 1, workflowAttempt: 1, switchConsumed: true, activeProvider: 'openrouter',
      sourceRequestId, backupRootRequestId: activeRequestId, activeRequestId, sourceRevision: 1,
      claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'COMPLETED',
      sourceRequestIds: [sourceRequestId], backupRequestIds: [activeRequestId] };
    const task = { id: job.targetId, ownerId: lease.ownerId, kind: 'GOAL_TO_SKILLS', status: 'COMPLETED', decisionCount: 2,
      toolCount: 2, activeUsedMs: 10, outcome: { kind: 'COMPLETE' }, checkpoint: { inferenceFallback: claim }, currentOperationId: null };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([
      { requestId: sourceRequestId, provider: 'gemini', status: 'UNKNOWN', attempts: [
        { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          settledAt: new Date(), outcome: 'COUNTED' },
        { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', phase: 'GENERATE', dispatchState: 'UNKNOWN',
          settledAt: new Date(), outcome: 'GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|CERTAINTY=UNKNOWN' },
      ] },
      { requestId: activeRequestId, provider: 'openrouter', status: 'SETTLED', attempts: [
        { attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', phase: 'GENERATE', dispatchState: 'SETTLED',
          settledAt: new Date(), outcome: 'SETTLED' },
      ] },
    ] as any);

    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(true);
    const malformed = { ...claim, sourceRequestId: '99999999-9999-4999-8999-999999999999' };
    Object.assign(task, { checkpoint: { inferenceFallback: malformed } });
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(false);
  });
  it('accepts companion fallback settlement when qualificationFault.requestId binds the admission requestId', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'COMPANION_ONLY';
    const turnId = '44444444-4444-4444-8444-444444444444';
    const admissionRequestId = runtime.manifest.requestIds.companion[0];
    runtime.manifest.qualificationFault = { caseId: 'GEMINI_503_SENT_UNKNOWN', lane: 'COMPANION', stage: 'companion:0',
      requestId: admissionRequestId };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const companionJob: any = { ...job, kind: 'RUN_COMPANION', targetId: turnId };
    const sourceRequestId = deriveCompanionCapabilityRequestId(lease.ownerId, turnId);
    const activeRequestId = deriveFallbackCapabilityRequestId('COMPANION', turnId, 'DECIDE', 1);
    const claim: InferenceFallbackV1 = { version: 1, workflowAttempt: 1, switchConsumed: true, activeProvider: 'openrouter',
      sourceRequestId, backupRootRequestId: activeRequestId, activeRequestId, sourceRevision: 2,
      claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'COMPLETED',
      sourceRequestIds: [sourceRequestId], backupRequestIds: [activeRequestId] };
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValue({ id: turnId, ownerId: lease.ownerId, requestId: admissionRequestId, status: 'COMPLETED',
      conversation: { ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.conversationCreate },
      usageJournal: { version: 3, requestId: activeRequestId, inferenceFallback: claim,
        requests: [{ phase: 'DECIDE', requestId: sourceRequestId }], backupRequests: [{ phase: 'DECIDE', requestId: activeRequestId }] } } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([
      { requestId: sourceRequestId, provider: 'gemini', status: 'UNKNOWN', attempts: [
        { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          settledAt: new Date(), outcome: 'COUNTED' },
        { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', phase: 'GENERATE', dispatchState: 'UNKNOWN',
          settledAt: new Date(), outcome: 'GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|CERTAINTY=UNKNOWN' },
      ] },
      { requestId: activeRequestId, provider: 'openrouter', status: 'SETTLED', attempts: [
        { attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', phase: 'GENERATE', dispatchState: 'SETTLED',
          settledAt: new Date(), outcome: 'SETTLED' },
      ] },
    ] as any);
    await expect((fixture.worker as any).qualificationResultSettled(companionJob, runtime.manifest)).resolves.toBe(true);
  });
  it('reports a retained Gemini source as unknown while recording the settled backup as the functional winner', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.qualificationFault = { caseId: 'GEMINI_503_SENT_UNKNOWN', lane: 'OPERATOR', stage: 'operator',
      requestId: deriveOperatorCapabilityRequestId(job.targetId, 1) };
    runtime.manifest.limits.maxPhysicalCalls = 4;
    runtime.manifest.limits.maxOperatorCalls = 4;
    runtime.manifest.allowance.maxPhysicalCalls = 4;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const sourceRequestId = runtime.manifest.qualificationFault.requestId;
    const activeRequestId = deriveFallbackCapabilityRequestId('OPERATOR', job.targetId, 'DECIDE', 2);
    const claim: InferenceFallbackV1 = { version: 1, workflowAttempt: 1, switchConsumed: true, activeProvider: 'openrouter',
      sourceRequestId, backupRootRequestId: activeRequestId, activeRequestId, sourceRevision: 1,
      claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'COMPLETED',
      sourceRequestIds: [sourceRequestId], backupRequestIds: [activeRequestId] };
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'COMPLETED', currentOperationId: null, decisionCount: 2, toolCount: 2,
      activeUsedMs: 10, outcome: { kind: 'COMPLETE' }, checkpoint: { inferenceFallback: claim } };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as any);
    const attempts = [
      { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
        settledAt: new Date(), observedInputTokens: 80, observedOutputTokens: 0, observedUsdMicros: 0, outcome: 'COUNTED' },
      { attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', phase: 'GENERATE', dispatchState: 'UNKNOWN',
        settledAt: new Date(), observedInputTokens: null, observedOutputTokens: null, observedUsdMicros: null,
        outcome: 'GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|CERTAINTY=UNKNOWN' },
      { attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', phase: 'GENERATE', dispatchState: 'SETTLED',
        settledAt: new Date(), observedInputTokens: 80, observedOutputTokens: 20, observedUsdMicros: 0, outcome: 'SETTLED' },
    ];
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([
      { requestId: sourceRequestId, provider: 'gemini', status: 'UNKNOWN', attempts: attempts.slice(0, 2) },
      { requestId: activeRequestId, provider: 'openrouter', status: 'SETTLED', attempts: attempts.slice(2) },
    ] as any);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      requestIds: [sourceRequestId, activeRequestId], attemptIds: attempts.map(attempt => attempt.attemptId),
      settlement: 'UNRESOLVED', physicalCalls: 3, inputTokens: null, outputTokens: null, usdMicros: null,
      retainedUnknownRequestIds: [sourceRequestId], activeBackupRequestId: activeRequestId, caseOutcome: 'SUCCESS',
    });
  });
  it('denies Companion execution before reading jobs in an Operator-only run', async () => {
    const runtime: any = liveCompanionRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    await expect(fixture.worker.executeExactQualificationJob({ ...job, kind: 'RUN_COMPANION' } as never))
      .rejects.toThrow('QUALIFICATION_JOB_SCOPE_DENIED');
    expect(fixture.tx.aiAgentJobOutbox.findUnique).not.toHaveBeenCalled();
  });
  it('does not scan or terminalize Companion history when stopping an Operator-only run', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    await expect(fixture.worker.stopQualificationRun()).resolves.toEqual({ stopped: 0 });
    expect(fixture.tx.learningCompanionTurn.findMany).not.toHaveBeenCalled();
    await expect((fixture.worker as any).terminalizeExactQualificationJob({ ...job, kind: 'RUN_COMPANION' })).resolves.toBe(false);
    expect(fixture.tx.$executeRaw).not.toHaveBeenCalled();
  });
  it('refuses exact qualification execution without an active LIVE manifest', async () => {
    const fixture = workerFixture();
    await expect(fixture.worker.executeExactQualificationJob(job as never)).rejects.toThrow('AI_QUALIFICATION_LIVE_REQUIRED');
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
    expect(fixture.permits.reserve).not.toHaveBeenCalled();
  });

  it('does not cancel a claimed qualification target when provider evidence is already SENT', async () => {
    const fixture = workerFixture(undefined, 'api', undefined, liveRuntime());
    Object.assign(fixture.outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken,
      boundWriterGeneration: lease.writerGeneration, executionAttempts: 1 });
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({ id: job.targetId, ownerId: lease.ownerId,
      requestId: '55555555-5555-4555-8555-555555555555', kind: 'GOAL_TO_SKILLS', currentOperationId: null,
      status: 'RUNNING', backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration,
      profileVersion: job.profileVersion, leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, checkpoint: null } as never);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{ status: 'UNKNOWN', attempts: [{ dispatchState: 'SENT' }] }] as never);

    await expect((fixture.worker as any).terminalizeExactQualificationJob(job, lease)).resolves.toBe(false);
    expect(fixture.tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();
    expect(fixture.tx.aiAgentJobOutbox.update).not.toHaveBeenCalled();
    expect(fixture.outbox.deliveryState).toBe('CLAIMED');
  });

  it('does not stop an Operator task that conflicts with an explicitly bound task ID', async () => {
    const runtime = liveRuntime();
    runtime.manifest.resources = { taskId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const queuedTask = { id: job.targetId, ownerId: lease.ownerId,
      requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', currentOperationId: null,
      status: 'QUEUED', backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration,
      profileVersion: job.profileVersion, leaseToken: 0, workerSlot: null, checkpoint: null };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(queuedTask as never);

    await expect((fixture.worker as any).terminalizeExactQualificationJob(job)).resolves.toBe(false);
    expect(fixture.tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();
    expect(fixture.tx.aiAgentJobOutbox.update).not.toHaveBeenCalled();
  });

  it.each([undefined, 'OPERATOR_ONLY'])('runs the exact LIVE Operator outbox job through the shared worker execution core (%s)', async (scope) => {
    const recovery = { afterRun: vi.fn(async () => 'NOOP' as const) };
    const runtime: any = liveRuntime();
    runtime.manifest.scope = scope;
    const fixture = workerFixture(recovery, 'api', undefined, runtime);
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: '55555555-5555-4555-8555-555555555555',
      kind: 'GOAL_TO_SKILLS', currentOperationId: null, status: 'QUEUED', backgroundRevision: job.targetRevision,
      writerGeneration: job.writerGeneration, decisionCount: 0, leaseToken: 0, checkpoint: null };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task as never);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValueOnce(task as never).mockResolvedValue({ ...task,
      status: 'WAITING_INPUT', decisionCount: 1, toolCount: 1, activeUsedMs: 0, outcome: null } as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue({
      status: 'SETTLED', attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ],
    } as never);
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.executeExactQualificationJob(job as never)).resolves.toBe('ACK');
    if (scope) expect(fixture.tx.learningCompanionTurn.findMany).not.toHaveBeenCalled();
    expect(fixture.tasks.claim).toHaveBeenCalledWith(job.targetId, expect.objectContaining(job), true);
    expect(fixture.tasks.startBackgroundExecution).toHaveBeenCalledOnce();
    expect(fixture.operatorRunner.runClaimed).toHaveBeenCalledOnce();
    expect(recovery.afterRun).not.toHaveBeenCalled();
    expect(fixture.outbox).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1 });
  });

  it('runs the exact LIVE Companion outbox job through the shared worker execution core', async () => {
    const runtime = liveCompanionRuntime();
    runtime.manifest.admissions.companion[0].contextRefs = [{ kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }];
    runtime.manifest.admissions.companion[0].contextSnapshot = [{ ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }, contentHash: 'a'.repeat(64) }];
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const companionJob = { ...job, kind: 'RUN_COMPANION' };
    Object.assign(fixture.outbox, { job: companionJob, deliveryState: 'DELIVERED' });
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const companionLease = { ...lease, conversationId };
    const turn = { id: job.targetId, ownerId: lease.ownerId, conversationId,
      requestId: '77777777-7777-4777-8777-777777777777', sequence: 1, status: 'QUEUED', dispatchState: 'NOT_SENT',
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, leaseToken: 0, usageJournal: null,
      input: { text: 'Learn SQL', contextRefs: [{ id: 'roadmap.sql', kind: 'SKILL_ROADMAP' }],
        contextSnapshot: [{ contentHash: 'a'.repeat(64), ref: { id: 'roadmap.sql', kind: 'SKILL_ROADMAP' } }] },
      conversation: { id: conversationId, ownerId: lease.ownerId, requestId: '88888888-8888-4888-8888-888888888888' } };
    const { deriveCompanionCapabilityRequestId } = await import('../../../src/learning-companion/providers/ai-companion.provider.js');
    const completedTurn = { ...turn, status: 'COMPLETED', dispatchState: 'SENT', leaseToken: lease.leaseToken + 1,
      workerSlot: null, leaseUntil: null, usageJournal: { phase: 'SENT', requestId: deriveCompanionCapabilityRequestId(turn.ownerId, turn.id) } };
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValueOnce(turn as never)
      .mockResolvedValueOnce(completedTurn as never).mockResolvedValue(completedTurn as never);
    fixture.tx.learningCompanionTurn.findMany.mockResolvedValue([{ id: turn.id, ownerId: turn.ownerId, requestId: turn.requestId }] as never);
    fixture.companion.claim.mockImplementation(async () => {
      Object.assign(fixture.outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken,
        boundWriterGeneration: lease.writerGeneration });
      return companionLease as never;
    });
    fixture.companion.startBackgroundExecution.mockResolvedValue({ started: true, activeDeadlineAt: new Date() } as never);
    fixture.permits.reserve.mockResolvedValue(true);
    const complete = vi.spyOn(fixture.worker as any, 'completeClaim').mockResolvedValue(true);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue({
      status: 'SETTLED', attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ],
    } as never);

    await expect(fixture.worker.executeExactQualificationJob(companionJob as never)).resolves.toBe('ACK');
    expect(fixture.companion.claim).toHaveBeenCalledOnce();
    expect(fixture.companion.runClaimed).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledWith(companionJob, companionLease);
  });

  it('requires settled token-count and generation evidence for Companion completion', async () => {
    const fixture = workerFixture(undefined, 'api', undefined, liveCompanionRuntime());
    const companionJob = { ...job, kind: 'RUN_COMPANION' };
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const { deriveCompanionCapabilityRequestId } = await import('../../../src/learning-companion/providers/ai-companion.provider.js');
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValue({ id: job.targetId, ownerId: lease.ownerId,
      conversationId, status: 'COMPLETED', dispatchState: 'SENT',
      usageJournal: { phase: 'SENT', requestId: deriveCompanionCapabilityRequestId(lease.ownerId, job.targetId) },
      conversation: { ownerId: lease.ownerId } } as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
    ] } as never);
    await expect((fixture.worker as any).qualificationResultSettled(companionJob, liveCompanionRuntime().manifest)).resolves.toBe(true);
  });
  it('reports central UNKNOWN as unresolved even when every captured provider attempt is settled', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [] };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', currentOperationId: null, decisionCount: 1, toolCount: 1,
      outcome: { reason: 'UNAVAILABLE' }, checkpoint: {}, activeUsedMs: 100, profileVersion: job.profileVersion };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task as never);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as never);
    fixture.tx.learningOperatorUsageAttempt.count.mockResolvedValue(0);
    const attempts = [
      { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(), observedInputTokens: 10 },
      { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', attemptId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(), observedInputTokens: 10,
        observedOutputTokens: 2, observedUsdMicros: 3 },
    ];
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'UNKNOWN', attempts } as never);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{ requestId, status: 'UNKNOWN', attempts }] as never);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      runId: runtime.manifest.runId, jobIds: [job.jobId], requestIds: [requestId],
      attemptIds: attempts.map(attempt => attempt.attemptId), settlement: 'UNRESOLVED', physicalCalls: 2,
      pendingOwnerOutcome: false, ownerEffectObserved: false, caseOutcome: 'HARNESS_FAILURE',
    });
    expect(fixture.tx.aiProviderRequest.findMany).toHaveBeenCalledWith({ where: { callerService: 'ai-service', requestId: { in: [requestId] } },
      select: { requestId: true, provider: true, status: true, attempts: { select: { attemptId: true, phase: true, dispatchState: true,
        settledAt: true, observedInputTokens: true, observedOutputTokens: true, observedUsdMicros: true, outcome: true } } } });
  });
  it.each([
    { phaseState: 'NOT_SENT', settlement: 'SETTLED', outcome: 'FUNCTIONAL_FAIL', physicalCalls: 1 },
    { phaseState: 'UNKNOWN', settlement: 'UNRESOLVED', outcome: 'HARNESS_FAILURE', physicalCalls: 2 },
  ])('distinguishes a terminal failed request from a failed request with uncertainty: $phaseState', async expected => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [] };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', currentOperationId: null, decisionCount: 1, toolCount: 1,
      outcome: { reason: 'UNSUPPORTED_COVERAGE' }, checkpoint: {}, activeUsedMs: 100, profileVersion: job.profileVersion };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task as never);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as never);
    fixture.tx.learningOperatorUsageAttempt.count.mockResolvedValue(1);
    const attempts = [
      { attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
        settledAt: new Date(), observedInputTokens: 10, observedUsdMicros: 1 },
      { attemptId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', phase: 'GENERATE', dispatchState: expected.phaseState,
        settledAt: expected.phaseState === 'NOT_SENT' ? null : new Date(), observedInputTokens: expected.phaseState === 'UNKNOWN' ? 10 : null,
        observedOutputTokens: expected.phaseState === 'UNKNOWN' ? 2 : null, observedUsdMicros: expected.phaseState === 'UNKNOWN' ? 3 : null },
    ];
    const request = { requestId, status: 'FAILED', attempts };
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([request] as never);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      settlement: expected.settlement, caseOutcome: expected.outcome, physicalCalls: expected.physicalCalls,
      requestIds: [requestId], attemptIds: attempts.map(attempt => attempt.attemptId),
    });
  });
  it('captures a prevalidated job before a settled terminal failure is thrown to the runner', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [] };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const task: any = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'QUEUED', currentOperationId: null, backgroundRevision: job.targetRevision,
      writerGeneration: job.writerGeneration, decisionCount: 0, toolCount: 0, leaseToken: 0, checkpoint: null,
      activeUsedMs: 0, profileVersion: job.profileVersion };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task);
    fixture.tx.learningOperatorTask.findUnique.mockImplementation(async () => task);
    fixture.tx.learningOperatorUsageAttempt.count.mockResolvedValue(0);
    vi.spyOn(fixture.worker as any, 'executeCurrentJob').mockImplementation(async () => {
      Object.assign(task, { status: 'PARTIAL', decisionCount: 1, toolCount: 1, outcome: { reason: 'UNSUPPORTED_COVERAGE' } });
      throw new Error('QUALIFICATION_RESULT_UNCERTAIN');
    });
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{ requestId, status: 'FAILED', attempts: [
      { attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
        settledAt: new Date(), observedInputTokens: 10, observedUsdMicros: 1 },
      { attemptId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', phase: 'GENERATE', dispatchState: 'NOT_SENT',
        settledAt: null, observedInputTokens: null, observedOutputTokens: null, observedUsdMicros: null },
    ] }] as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue({ status: 'FAILED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'NOT_SENT', settledAt: null },
    ] } as never);

    await expect(fixture.worker.executeExactQualificationJob(job as never)).rejects.toThrow('QUALIFICATION_RESULT_UNCERTAIN');
    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      jobIds: [job.jobId], requestIds: [requestId], settlement: 'SETTLED', caseOutcome: 'FUNCTIONAL_FAIL',
    });
  });
  it('keeps a nonterminal operator task unresolved despite settled provider accounting', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [] };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'RUNNING', currentOperationId: null, decisionCount: 1, toolCount: 1,
      outcome: null, checkpoint: {}, activeUsedMs: 100, profileVersion: job.profileVersion };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as never);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{ requestId, status: 'SETTLED', attempts: [
      { attemptId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
        settledAt: new Date(), observedInputTokens: 10, observedUsdMicros: 1 },
      { attemptId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', phase: 'GENERATE', dispatchState: 'SETTLED',
        settledAt: new Date(), observedInputTokens: 10, observedOutputTokens: 2, observedUsdMicros: 3 },
    ] }] as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
    ] } as never);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      settlement: 'SETTLED', caseOutcome: 'HARNESS_FAILURE',
    });
  });
  it('aggregates one final Operator task once while retaining every dialogue job ID', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [{ requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', answer: 'SQL beginner' }] };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestIds = [1, 2].map(index => deriveOperatorCapabilityRequestId(job.targetId, index));
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'WAITING_CONFIRMATION', currentOperationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      decisionCount: 2, toolCount: 3, outcome: null, checkpoint: {}, activeUsedMs: 100, profileVersion: job.profileVersion };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as never);
    fixture.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: task.currentOperationId, taskId: task.id, status: 'DRAFT' } as never);
    const attempts = requestIds.flatMap((requestId, index) => [
      { attemptId: `bbbbbbbb-bbbb-4bbb-8bbb-${String(index + 1).padStart(12, '0')}`, phase: 'COUNT_TOKENS',
        dispatchState: 'SETTLED', settledAt: new Date(), observedInputTokens: 10, observedUsdMicros: 1 },
      { attemptId: `cccccccc-cccc-4ccc-8ccc-${String(index + 1).padStart(12, '0')}`, phase: 'GENERATE',
        dispatchState: 'SETTLED', settledAt: new Date(), observedInputTokens: 10, observedOutputTokens: 2, observedUsdMicros: 3 },
    ]);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue(requestIds.map((requestId, index) => ({ requestId, status: 'SETTLED',
      attempts: attempts.slice(index * 2, index * 2 + 2) })) as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
    ] } as never);
    const secondJob = { ...job, jobId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', targetRevision: job.targetRevision + 1 };
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }, { ...secondJob, kind: 'RUN_OPERATOR' }];

    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      jobIds: [job.jobId, secondJob.jobId], requestIds, attemptIds: attempts.map(attempt => attempt.attemptId),
      settlement: 'SETTLED', caseOutcome: 'SUCCESS',
    });

    task.checkpoint = { pendingAiRequestId: requestIds[1] };
    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      jobIds: [job.jobId, secondJob.jobId], requestIds, settlement: 'UNRESOLVED', caseOutcome: 'HARNESS_FAILURE',
    });
  });
  it('stops a draft-cancel case with a still-DRAFT proposal after its final cancellation stage was skipped', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [] };
    runtime.manifest.draftCancel = { requestId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
    runtime.manifest.limits.maxOperatorCalls = 6;
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const requestId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'WAITING_CONFIRMATION', currentOperationId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      decisionCount: 1, toolCount: 2, outcome: null, checkpoint: {}, activeUsedMs: 100, profileVersion: job.profileVersion };
    const attempts = [
      { attemptId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(), observedInputTokens: 10, observedUsdMicros: 1 },
      { attemptId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(), observedInputTokens: 10,
        observedOutputTokens: 2, observedUsdMicros: 3 },
    ];
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as never);
    fixture.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: task.currentOperationId, taskId: task.id, status: 'DRAFT' } as never);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{ requestId, status: 'SETTLED', attempts }] as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts } as never);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];

    await expect(fixture.worker.readQualificationCaseSummary()).resolves.toMatchObject({
      requestIds: [requestId], attemptIds: attempts.map(attempt => attempt.attemptId), physicalCalls: 2,
      settlement: 'UNRESOLVED', pendingOwnerOutcome: true, caseOutcome: 'HARNESS_FAILURE',
    });
    expect(fixture.tx.learningOperatorOperation.update).toBeUndefined();
  });
  it('does not report zero calls when a known job cannot be read for final accounting', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.operatorDialogue = { replies: [] };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    (fixture.worker as any).qualificationJobs = [{ ...job, kind: 'RUN_OPERATOR' }];
    fixture.tx.learningOperatorTask.findUnique.mockRejectedValue(new Error('database unavailable') as never);

    await expect(fixture.worker.readQualificationCaseSummary()).rejects.toThrow('QUALIFICATION_SUMMARY_UNAVAILABLE');
  });
  it('settles every Companion public-read phase from its turn journal, without requiring a legacy request', async () => {
    const fixture = workerFixture(undefined, 'api', undefined, liveCompanionRuntime());
    const companionJob = { ...job, kind: 'RUN_COMPANION' };
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const turnId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const phases = ['DECIDE', 'REFINE', 'SYNTHESIZE'] as const;
    const { deriveCompanionReadRequestId } = await import('../../../src/learning-companion/providers/ai-companion.provider.js');
    const requestIds = phases.map(phase => deriveCompanionReadRequestId(lease.ownerId, turnId, phase));
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValue({ id: turnId, ownerId: lease.ownerId, conversationId, status: 'COMPLETED',
      dispatchState: 'SENT', usageJournal: { version: 2, requests: phases.map((phase, index) => ({ phase, requestId: requestIds[index], dispatchCertainty: 'SENT' })) },
      conversation: { ownerId: lease.ownerId } } as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ status: 'SETTLED', attempts: [
      { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
      { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
    ] } as never);
    await expect((fixture.worker as any).qualificationResultSettled(companionJob, liveCompanionRuntime().manifest)).resolves.toBe(true);
    expect(fixture.tx.aiProviderRequest.findFirst.mock.calls.map(([input]: any) => input.where.requestId)).toEqual(requestIds);
    fixture.tx.aiProviderRequest.findFirst.mockImplementation(async ({ where }: any) => where.requestId === requestIds[1]
      ? ({ status: 'UNKNOWN', attempts: [] } as any) : ({ status: 'SETTLED', attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ] } as any));
    await expect((fixture.worker as any).qualificationResultSettled(companionJob, liveCompanionRuntime().manifest)).resolves.toBe(false);
  });

  it('stops after an UNKNOWN Companion terminal instead of allowing the next stage', async () => {
    const fixture = workerFixture(undefined, 'api', undefined, liveCompanionRuntime());
    const companionJob = { ...job, kind: 'RUN_COMPANION' };
    Object.assign(fixture.outbox, { job: companionJob, deliveryState: 'DELIVERED' });
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const companionLease = { ...lease, conversationId };
    const queued = { id: job.targetId, conversationId, ownerId: lease.ownerId,
      requestId: '77777777-7777-4777-8777-777777777777', sequence: 1, status: 'QUEUED', dispatchState: 'NOT_SENT',
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, leaseToken: 0, usageJournal: null,
      input: { text: 'Learn SQL' },
      conversation: { ownerId: lease.ownerId, requestId: '88888888-8888-4888-8888-888888888888' } };
    const unknown = { ...queued, status: 'UNKNOWN', dispatchState: 'UNKNOWN', leaseToken: lease.leaseToken,
      workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000) };
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValueOnce(queued as never)
      .mockResolvedValueOnce(unknown as never).mockResolvedValue(unknown as never);
    fixture.tx.learningCompanionConversation.findUnique.mockResolvedValue({ ownerId: lease.ownerId,
      requestId: '88888888-8888-4888-8888-888888888888', profileVersion: job.profileVersion } as never);
    fixture.companion.claim.mockImplementation(async () => {
      Object.assign(fixture.outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken,
        boundWriterGeneration: lease.writerGeneration });
      return companionLease as never;
    });
    fixture.companion.startBackgroundExecution.mockResolvedValue({ started: true, activeDeadlineAt: new Date() } as never);
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.executeExactQualificationJob(companionJob as never)).rejects.toThrow('QUALIFICATION_RESULT_UNCERTAIN');
    await expect(fixture.worker.executeExactQualificationJob(companionJob as never)).rejects.toThrow('QUALIFICATION_RUN_STOPPED');
    expect(fixture.companion.runClaimed).toHaveBeenCalledOnce();
    expect(fixture.outbox.deliveryState).toBe('CLAIMED');
  });

  it('refuses a persisted provider journal on qualification process restart before claiming', async () => {
    const fixture = workerFixture(undefined, 'api', undefined, liveRuntime());
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: '55555555-5555-4555-8555-555555555555',
      kind: 'GOAL_TO_SKILLS', currentOperationId: null, status: 'QUEUED', backgroundRevision: job.targetRevision,
      writerGeneration: job.writerGeneration, decisionCount: 0, leaseToken: 0, checkpoint: null };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task as never);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({ id: 'prior-provider-request' } as never);
    await expect(fixture.worker.executeExactQualificationJob(job as never)).rejects.toThrow('QUALIFICATION_RUN_ALREADY_ATTEMPTED');
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
    expect(fixture.permits.reserve).not.toHaveBeenCalled();
  });

  it('rejects an Operator checkpoint with a pending request before restart or claim', async () => {
    const fixture = workerFixture(undefined, 'api', undefined, liveRuntime());
    const task = { id: job.targetId, ownerId: lease.ownerId, requestId: '55555555-5555-4555-8555-555555555555',
      kind: 'GOAL_TO_SKILLS', currentOperationId: null, status: 'QUEUED', backgroundRevision: job.targetRevision,
      writerGeneration: job.writerGeneration, decisionCount: 0, leaseToken: 0,
      checkpoint: { pendingAiRequestId: 'prior-pending-request' } };
    fixture.tx.learningOperatorTask.findFirst.mockResolvedValue(task as never);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue(task as never);
    await expect(fixture.worker.executeExactQualificationJob(job as never)).rejects.toThrow('QUALIFICATION_JOB_SCOPE_DENIED');
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
    expect(fixture.permits.reserve).not.toHaveBeenCalled();
  });

  it('routes a normal exact Companion envelope through the shared execution core', async () => {
    const fixture = workerFixture();
    const companionJob = { ...job, kind: 'RUN_COMPANION' };
    Object.assign(fixture.outbox, { job: companionJob, deliveryState: 'DELIVERED' });
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const companionLease = { ...lease, conversationId };
    fixture.companion.claim.mockResolvedValue(companionLease as never);
    fixture.companion.startBackgroundExecution.mockResolvedValue({ started: true, activeDeadlineAt: new Date() } as never);
    const complete = vi.spyOn(fixture.worker as any, 'completeClaim').mockResolvedValue(true);
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValue({ id: job.targetId, conversationId, ownerId: lease.ownerId,
      status: 'COMPLETED', leaseToken: lease.leaseToken + 1, workerSlot: null, leaseUntil: null,
      writerGeneration: job.writerGeneration, backgroundRevision: job.targetRevision,
      conversation: { id: conversationId, ownerId: lease.ownerId, profileVersion: job.profileVersion } } as never);
    fixture.permits.reserve.mockResolvedValue(true);
    const companionEnvelope = { ...envelope, data: companionJob };
    await expect(fixture.worker.handle(JSON.stringify(companionEnvelope), { topic: envelope.event_type, partition: 0, offset: '19' }))
      .resolves.toBe('ACK');
    expect(fixture.companion.claim).toHaveBeenCalledOnce();
    expect(fixture.companion.runClaimed).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledWith(companionJob, companionLease);
  });

  it.each([
    [{}, true], [{ leaseToken: 10 }, false], [{ workerSlot: 2 }, false], [{ writerGeneration: 5 }, false],
    [{ backgroundRevision: 4 }, false], [{ profileVersion: 'foreign' }, false], [{ ownerId: 'foreign' }, false],
  ] as const)('rechecks completed Operator fences inside the completion transaction: %j', async (patch, valid) => {
    const f = workerFixture();
    Object.assign(f.outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken, boundWriterGeneration: lease.writerGeneration });
    f.tx.learningOperatorTask.findUnique.mockResolvedValue({ id: job.targetId, ownerId: lease.ownerId,
      status: 'COMPLETED', leaseToken: lease.leaseToken, workerSlot: null, leaseUntil: null,
      writerGeneration: job.writerGeneration, backgroundRevision: job.targetRevision, profileVersion: job.profileVersion, ...patch } as never);
    await expect((f.worker as any).completeClaim(job, lease)).resolves.toBe(valid);
    expect(f.outbox.deliveryState).toBe(valid ? 'COMPLETE' : 'CLAIMED');
  });

  it.each([
    [{}, true], [{ leaseToken: 11 }, false], [{ workerSlot: 2 }, false], [{ writerGeneration: 5 }, false],
    [{ backgroundRevision: 4 }, false], [{ profileVersion: 'foreign' }, false], [{ ownerId: 'foreign' }, false],
  ] as const)('rechecks Companion terminal completion fences inside the completion transaction: %j', async (patch, valid) => {
    const fixture = workerFixture();
    const companionJob = { ...job, kind: 'RUN_COMPANION' };
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const target = { id: job.targetId, ownerId: lease.ownerId, conversationId, leaseToken: lease.leaseToken + 1,
      workerSlot: null, leaseUntil: null, status: 'COMPLETED', writerGeneration: job.writerGeneration,
      backgroundRevision: job.targetRevision, ...patch, conversation: { id: conversationId, ownerId: lease.ownerId,
        profileVersion: 'profileVersion' in patch ? patch.profileVersion : job.profileVersion } };
    Object.assign(fixture.outbox, { job: companionJob, deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken,
      boundWriterGeneration: lease.writerGeneration });
    fixture.tx.learningCompanionTurn.findUnique.mockResolvedValue(target as never);
    await expect((fixture.worker as any).completeClaim(companionJob, { ...lease, conversationId })).resolves.toBe(valid);
    expect(fixture.outbox.deliveryState).toBe(valid ? 'COMPLETE' : 'CLAIMED');
  });

  it('consumes v2 batches with manual contiguous offsets only after each job is ACKed', async () => {
    const consumer = { subscribe: vi.fn(async () => undefined), run: vi.fn(async () => undefined),
      commitOffsets: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), disconnect: vi.fn(async () => undefined) };
    const consumerFactory = vi.fn(async () => consumer);
    const previousBroker = process.env.KAFKA_BROKER;
    process.env.KAFKA_BROKER = 'unit-test-broker:9092';
    const fixture = workerFixture(undefined, 'worker', consumerFactory);
    try {
      const handle = vi.spyOn(fixture.worker, 'handle').mockResolvedValue('ACK');
      let options: any;
      consumer.run.mockImplementation(async (received: any) => { options = received; });
      await fixture.worker.onModuleInit();
      expect(options).toMatchObject({ autoCommit: false, eachBatchAutoResolve: false, partitionsConsumedConcurrently: 2 });
      expect(consumer.subscribe).toHaveBeenCalledTimes(4);
      expect(consumer.subscribe.mock.calls.map(([entry]) => entry.topic)).not.toContain('ai.background.jobs.v2.quarantine');
      const heartbeat = vi.fn(async () => undefined);
      const resolveOffset = vi.fn();
      await options.eachBatch({ batch: { topic: envelope.event_type, partition: 1, messages: [
        { offset: '12', value: Buffer.from('{}'), headers: {} }, { offset: '13', value: Buffer.from('{}'), headers: {} },
      ] }, resolveOffset, heartbeat, isRunning: () => true, isStale: () => false });
      expect(handle).toHaveBeenCalledTimes(2);
      expect(resolveOffset.mock.calls).toEqual([['12'], ['13']]);
      expect(consumer.commitOffsets.mock.calls).toEqual([
        [[{ topic: envelope.event_type, partition: 1, offset: '13' }]],
        [[{ topic: envelope.event_type, partition: 1, offset: '14' }]],
      ]);
      await fixture.worker.onModuleDestroy();
      expect(consumer.stop).toHaveBeenCalledOnce();
      expect(consumer.disconnect).toHaveBeenCalledOnce();
    } finally {
      if (previousBroker === undefined) delete process.env.KAFKA_BROKER;
      else process.env.KAFKA_BROKER = previousBroker;
    }
  });

  it('does not commit a later offset after a failed handler in the same batch', async () => {
    const consumer = { subscribe: vi.fn(async () => undefined), run: vi.fn(async () => undefined),
      commitOffsets: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), disconnect: vi.fn(async () => undefined) };
    const previousBroker = process.env.KAFKA_BROKER;
    process.env.KAFKA_BROKER = 'unit-test-broker:9092';
    const fixture = workerFixture(undefined, 'worker', async () => consumer);
    try {
      vi.spyOn(fixture.worker, 'handle').mockResolvedValueOnce('ACK').mockRejectedValueOnce(new Error('safe test failure'));
      let options: any;
      consumer.run.mockImplementation(async (received: any) => { options = received; });
      await fixture.worker.onModuleInit();
      await expect(options.eachBatch({ batch: { topic: envelope.event_type, partition: 0, messages: [
        { offset: '30', value: Buffer.from('{}'), headers: {} }, { offset: '31', value: Buffer.from('{}'), headers: {} },
      ] }, resolveOffset: vi.fn(), heartbeat: vi.fn(async () => undefined), isRunning: () => true, isStale: () => false }))
        .rejects.toThrow('safe test failure');
      expect(consumer.commitOffsets).toHaveBeenCalledOnce();
      expect(consumer.commitOffsets).toHaveBeenCalledWith([{ topic: envelope.event_type, partition: 0, offset: '31' }]);
    } finally {
      await fixture.worker.onModuleDestroy();
      if (previousBroker === undefined) delete process.env.KAFKA_BROKER;
      else process.env.KAFKA_BROKER = previousBroker;
    }
  });

  it('durably defers a claimed job when Redis capacity is full without starting an execution attempt', async () => {
    const fixture = workerFixture();
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '12' }))
      .resolves.toBe('ACK');
    expect(fixture.tasks.claim).toHaveBeenCalledWith(job.targetId, expect.objectContaining(job), false);
    expect(fixture.permits.reserve).toHaveBeenCalledOnce();
    expect(fixture.tasks.deferBackgroundClaim).toHaveBeenCalledWith(lease, expect.objectContaining(job), 'WORKER_CAPACITY_BUSY');
    expect(fixture.tasks.startBackgroundExecution).not.toHaveBeenCalled();
    expect(fixture.operatorRunner.runClaimed).not.toHaveBeenCalled();
  });

  it('runs the existing Operator adapter only after permit reserve and completes the bound outbox row durably', async () => {
    const fixture = workerFixture();
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '14' }))
      .resolves.toBe('ACK');
    expect(fixture.tasks.startBackgroundExecution).toHaveBeenCalledWith(lease, expect.objectContaining(job));
    expect(fixture.operatorRunner.runClaimed).toHaveBeenCalledOnce();
    expect(fixture.outbox).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1,
      boundLeaseToken: null, boundWriterGeneration: null });
    expect(fixture.permits.release).toHaveBeenCalledWith({ ownerId: lease.ownerId, targetId: job.targetId,
      leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration });
  });

  it('hands normal runner returns to recovery before completing the outbox claim', async () => {
    const recovery = { afterRun: vi.fn(async () => 'HANDLED' as const) };
    const fixture = workerFixture(recovery);
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '18' }))
      .resolves.toBe('ACK');
    expect(recovery.afterRun).toHaveBeenCalledWith(expect.objectContaining(job), lease);
    expect(fixture.outbox.deliveryState).toBe('CLAIMED');
  });

  it('executes an initial DELIVERED event even while its publisher repair timestamp is in the future', async () => {
    const fixture = workerFixture();
    fixture.outbox.nextAttemptAt = new Date(Date.now() + 120_000);
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '16' }))
      .resolves.toBe('ACK');
    expect(fixture.tasks.claim).toHaveBeenCalledOnce();
    expect(fixture.tasks.startBackgroundExecution).toHaveBeenCalledOnce();
    expect(fixture.operatorRunner.runClaimed).toHaveBeenCalledOnce();
    expect(fixture.outbox).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1 });
  });

  it('holds an old-generation target for explicit recovery at its original wall expiry', async () => {
    const fixture = workerFixture();
    const expiresAt = new Date(Date.now() + 60_000);
    const oldGenerationJob = { ...job, expiresAt: expiresAt.toISOString() };
    const oldGenerationEnvelope = { ...envelope, event_id: `${oldGenerationJob.jobId}:1`, data: oldGenerationJob };
    Object.assign(fixture.outbox, { job: oldGenerationJob, deliveryState: 'DELIVERED' });
    fixture.tasks.claim.mockResolvedValueOnce(null as never);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValueOnce({
      backgroundRevision: oldGenerationJob.targetRevision, writerGeneration: oldGenerationJob.writerGeneration,
      leaseToken: 0, workerSlot: null, leaseUntil: null, status: 'QUEUED', expiresAt,
      profileVersion: oldGenerationJob.profileVersion,
    } as never);
    fixture.tx.aiRuntimeAuthority.findUnique.mockResolvedValueOnce({ state: 'ACTIVE', generation: job.writerGeneration + 1 } as never);

    await expect(fixture.worker.handle(JSON.stringify(oldGenerationEnvelope),
      { topic: oldGenerationEnvelope.event_type, partition: 0, offset: '17' })).resolves.toBe('ACK');
    expect(fixture.outbox).toMatchObject({ deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
      nextAttemptAt: expiresAt, executionAttempts: 0, boundLeaseToken: null });
    expect(fixture.tasks.startBackgroundExecution).not.toHaveBeenCalled();
    expect(fixture.permits.reserve).not.toHaveBeenCalled();
    expect(fixture.operatorRunner.runClaimed).not.toHaveBeenCalled();
  });

  it('does not ACK when canonical outbox state cannot be read', async () => {
    const fixture = workerFixture();
    const databaseFailure = new Error('DATABASE_UNAVAILABLE');
    fixture.tx.aiAgentJobOutbox.findUnique.mockRejectedValueOnce(databaseFailure);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '15' }))
      .rejects.toBe(databaseFailure);
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
    expect(fixture.tx.aiJobQuarantine.createMany).not.toHaveBeenCalled();
  });

  it('quarantines oversized envelopes by hash without parsing or claiming their target', async () => {
    const fixture = workerFixture();
    const body = 'x'.repeat(16_385);
    await expect(fixture.worker.handle(body, { topic: envelope.event_type, partition: 1, offset: '13' })).resolves.toBe('ACK');
    expect(fixture.tx.aiJobQuarantine.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ sourceOffset: '13', reasonCode: 'AI_BACKGROUND_ENVELOPE_TOO_LARGE',
        payloadHash: expect.stringMatching(/^[a-f0-9]{64}$/u) }), skipDuplicates: true,
    }));
    expect(JSON.stringify(fixture.tx.aiJobQuarantine.createMany.mock.calls[0]?.[0])).not.toContain(body);
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
  });

  it('settles wpR4Study deterministic no-match (PARTIAL, 0 decisions) and settled PARTIAL failures while rejecting UNKNOWN', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.wpR4Study = true;
    runtime.manifest.limits = { maxPhysicalCalls: 72, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);

    // 4B deterministic no-match: decisionCount = 0, PARTIAL, NO_MATCHING_SKILL
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValueOnce({
      ownerId: lease.ownerId, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', decisionCount: 0, toolCount: 1, activeUsedMs: 1,
      currentOperationId: null, checkpoint: null, outcome: { reason: 'NO_MATCHING_SKILL' },
    } as any);
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(true);

    // Settled episode failure (PARTIAL, decisionCount = 1, provider request SETTLED)
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValueOnce({
      ownerId: lease.ownerId, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', decisionCount: 1, toolCount: 3, activeUsedMs: 1,
      currentOperationId: null, checkpoint: null, outcome: { reason: 'WORKFLOW_SELECTION_INCOMPLETE' },
    } as any);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValueOnce({
      status: 'SETTLED',
      attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ],
    } as any);
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(true);

    // UNKNOWN_OUTCOME stays false even in wpR4Study mode
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValueOnce({
      ownerId: lease.ownerId, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', decisionCount: 1, toolCount: 3, activeUsedMs: 1,
      currentOperationId: null, checkpoint: null, outcome: { reason: 'UNKNOWN_OUTCOME' },
    } as any);
    await expect((fixture.worker as any).qualificationResultSettled(job, runtime.manifest)).resolves.toBe(false);
  });

  it('emits WP-R4 summary fields (countTokensCalls, generateCalls, pinnedRoute, guardBreach, draftCancelled) only when wpR4Study is enabled', async () => {
    const runtime: any = liveRuntime();
    runtime.manifest.wpR4Study = true;
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.draftCancel = { requestId: '99999999-9999-4999-8999-999999999991' };
    runtime.manifest.maxDecisionInputTokens = 5_000;
    runtime.manifest.maxDecisionOutputTokens = 1_000;
    runtime.manifest.maxCountTokensCalls = 36;
    runtime.manifest.maxGenerateCalls = 36;
    runtime.manifest.pinnedRoute = { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' };
    runtime.manifest.limits = { maxPhysicalCalls: 72, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const worker = fixture.worker as any;
    const reqId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const opId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    worker.qualificationJobs = [job];
    worker.qualificationPreparedOperation = { id: opId, taskId: job.targetId, commandId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', proposalRevision: 1 };
    worker.qualificationOperatorProgress = { taskId: job.targetId, decisions: 1, revision: 1, leaseToken: 1, status: 'WAITING_CONFIRMATION', replyIndex: 0 };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({
      id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS',
      status: 'CANCELLED', backgroundRevision: 2, decisionCount: 1, toolCount: 2, activeUsedMs: 100, currentOperationId: null,
      checkpoint: null, outcome: { reason: 'CANCELLED' },
    } as any);
    fixture.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: opId, taskId: job.targetId, status: 'REJECTED' } as any);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({
      status: 'SETTLED',
      attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ],
    } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValueOnce([{
      requestId: reqId, status: 'SETTLED',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
      attempts: [
        { attemptId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
          observedInputTokens: 450, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
        { attemptId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
          reservedInputTokens: 450, observedInputTokens: 450, reservedOutputTokens: 1_000, observedOutputTokens: 80,
          observedUsdMicros: 1n, outcome: 'SETTLED' },
      ],
    }] as any);

    const summary = await fixture.worker.readQualificationCaseSummary();
    expect(summary).toMatchObject({
      runId: runtime.manifest.runId,
      settlement: 'SETTLED',
      physicalCalls: 2,
      countTokensCalls: 1,
      generateCalls: 1,
      pinnedRoute: runtime.manifest.pinnedRoute,
      guardBreach: false,
      draftCancelled: true,
      caseOutcome: 'SUCCESS',
    });

    // Detects per-decision >5k input / INPUT_TOKENS_EXCEEDED as guardBreach: true
    fixture.tx.aiProviderRequest.findMany.mockResolvedValueOnce([{
      requestId: reqId, status: 'FAILED',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
      attempts: [
        { attemptId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
          observedInputTokens: 5_001, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
        { attemptId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', phase: 'GENERATE', dispatchState: 'NOT_SENT', settledAt: null,
          reservedInputTokens: null, observedInputTokens: null, reservedOutputTokens: null, observedOutputTokens: null,
          observedUsdMicros: null, outcome: 'INPUT_TOKENS_EXCEEDED' },
      ],
    }] as any);
    const breached = await fixture.worker.readQualificationCaseSummary();
    expect(breached.guardBreach).toBe(true);
    expect(breached.countTokensCalls).toBe(1);
    expect(breached.generateCalls).toBe(0);

    // Unexpected WAITING_INPUT cleanly cancelled without draft classifies as settled FUNCTIONAL_FAIL (without draftCancelled).
    worker.qualificationPreparedOperation = undefined;
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({
      id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS',
      status: 'CANCELLED', backgroundRevision: 2, decisionCount: 1, toolCount: 0, activeUsedMs: 100, currentOperationId: null,
      checkpoint: null, outcome: null,
    } as any);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValue({
      status: 'SETTLED',
      attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ],
    } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValueOnce([{
      requestId: reqId, status: 'SETTLED',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
      attempts: [
        { attemptId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
          observedInputTokens: 450, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
        { attemptId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
          reservedInputTokens: 450, observedInputTokens: 450, reservedOutputTokens: 1_000, observedOutputTokens: 80,
          observedUsdMicros: 1n, outcome: 'SETTLED' },
      ],
    }] as any);
    const unexpectedAskSummary = await fixture.worker.readQualificationCaseSummary();
    expect(unexpectedAskSummary).toMatchObject({ settlement: 'SETTLED', caseOutcome: 'FUNCTIONAL_FAIL', guardBreach: false });
    expect((unexpectedAskSummary as any).draftCancelled).toBeUndefined();

    // Case 4B deterministic NO_MATCHING_SKILL (0 decisions, NOT_SENT) reports NOT_DISPATCHED cleanly.
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({
      id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS',
      status: 'PARTIAL', backgroundRevision: 2, decisionCount: 0, toolCount: 0, activeUsedMs: 20, currentOperationId: null,
      checkpoint: null, outcome: { reason: 'NO_MATCHING_SKILL' },
    } as any);
    const noMatchSummary = await fixture.worker.readQualificationCaseSummary();
    expect(noMatchSummary).toMatchObject({
      settlement: 'NOT_SENT', physicalCalls: 0, countTokensCalls: 0, generateCalls: 0,
      guardBreach: false, caseOutcome: 'NOT_DISPATCHED',
    });

    // Real OperatorTaskService.cancel() keeps currentOperationId pointing to REVOKED operation without bumping backgroundRevision.
    worker.qualificationPreparedOperation = { id: opId, taskId: job.targetId, commandId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', proposalRevision: 1 };
    worker.qualificationOperatorProgress = { taskId: job.targetId, decisions: 1, revision: 1, leaseToken: 1, status: 'WAITING_CONFIRMATION', replyIndex: 0 };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({
      id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS',
      status: 'CANCELLED', backgroundRevision: 1, decisionCount: 1, toolCount: 2, activeUsedMs: 100, currentOperationId: opId,
      checkpoint: null, outcome: null,
    } as any);
    fixture.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: opId, taskId: job.targetId, status: 'REVOKED' } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValueOnce([{
      requestId: reqId, status: 'SETTLED',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
      attempts: [
        { attemptId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
          observedInputTokens: 450, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
        { attemptId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
          reservedInputTokens: 450, observedInputTokens: 450, reservedOutputTokens: 1_000, observedOutputTokens: 80,
          observedUsdMicros: 1n, outcome: 'SETTLED' },
      ],
    }] as any);
    const revokedDraftSummary = await fixture.worker.readQualificationCaseSummary();
    expect(revokedDraftSummary).toMatchObject({
      settlement: 'SETTLED', draftCancelled: true, caseOutcome: 'SUCCESS',
    });

    // Unexpected WAITING_INPUT cleanly cancelled with real progress.status === 'WAITING_INPUT' and unchanged backgroundRevision.
    worker.qualificationPreparedOperation = undefined;
    worker.qualificationOperatorProgress = { taskId: job.targetId, decisions: 1, revision: 1, leaseToken: 1, status: 'WAITING_INPUT', replyIndex: 0 };
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValue({
      id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS',
      status: 'CANCELLED', backgroundRevision: 1, decisionCount: 1, toolCount: 1, activeUsedMs: 100, currentOperationId: null,
      checkpoint: null, outcome: null,
    } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValueOnce([{
      requestId: reqId, status: 'SETTLED',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
      attempts: [
        { attemptId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
          observedInputTokens: 450, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
        { attemptId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
          reservedInputTokens: 450, observedInputTokens: 450, reservedOutputTokens: 1_000, observedOutputTokens: 80,
          observedUsdMicros: 1n, outcome: 'SETTLED' },
      ],
    }] as any);
    const realUnexpectedAskSummary = await fixture.worker.readQualificationCaseSummary();
    expect(realUnexpectedAskSummary).toMatchObject({
      settlement: 'SETTLED', caseOutcome: 'FUNCTIONAL_FAIL', guardBreach: false,
    });
    expect((realUnexpectedAskSummary as any).draftCancelled).toBeUndefined();
  });

  it('tracks draftCancel operation without operatorDialogue and settles operatorDialogue draftCancel cleanly', async () => {
    // 1. Single-turn wpR4Study + draftCancel without operatorDialogue (e.g. 1A/B0):
    const runtime: any = liveRuntime();
    runtime.manifest.scope = 'OPERATOR_ONLY';
    runtime.manifest.wpR4Study = true;
    runtime.manifest.draftCancel = { requestId: '99999999-9999-4999-8999-999999999992' };
    runtime.manifest.limits = { maxPhysicalCalls: 72, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 };
    const fixture = workerFixture(undefined, 'api', undefined, runtime);
    const reqId = deriveOperatorCapabilityRequestId(job.targetId, 1);
    const opId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const operation = { id: opId, taskId: job.targetId, commandId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), status: 'DRAFT' };
    const task: any = { id: job.targetId, ownerId: lease.ownerId, requestId: runtime.manifest.requestIds.operator,
      kind: 'GOAL_TO_SKILLS', status: 'QUEUED', currentOperationId: null,
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, profileVersion: job.profileVersion,
      decisionCount: 0, toolCount: 0, leaseToken: 0, workerSlot: null, checkpoint: null, outcome: null,
      expiresAt: new Date(Date.now() + 60_000) };
    fixture.tx.learningOperatorTask.findUnique.mockImplementation(async () => task);
    fixture.tx.learningOperatorOperation.findUnique.mockImplementation(async () => operation as any);
    fixture.tx.learningOperatorUsageAttempt.count.mockResolvedValue(0);
    fixture.permits.reserve.mockResolvedValue(true);
    fixture.tx.aiProviderRequest.findFirst.mockResolvedValueOnce(null).mockResolvedValue({
      status: 'SETTLED',
      attempts: [
        { phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date() },
        { phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date() },
      ],
    } as any);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([{
      requestId: reqId, status: 'SETTLED',
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
      attempts: [
        { attemptId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
          observedInputTokens: 450, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
        { attemptId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
          reservedInputTokens: 450, observedInputTokens: 450, reservedOutputTokens: 1_000, observedOutputTokens: 80,
          observedUsdMicros: 1n, outcome: 'SETTLED' },
      ],
    }] as any);
    fixture.operatorRunner.runClaimed.mockImplementation(async () => {
      Object.assign(task, { status: 'WAITING_CONFIRMATION', decisionCount: 1, toolCount: 2,
        currentOperationId: opId, leaseToken: 1, workerSlot: null, leaseUntil: null });
    });

    await expect(fixture.worker.executeExactQualificationJob(job as any)).resolves.toBe('ACK');
    // Simulate OperatorTaskService.cancel() after WAITING_CONFIRMATION:
    task.status = 'CANCELLED';
    operation.status = 'REVOKED';
    const singleSummary = await fixture.worker.readQualificationCaseSummary();
    expect(singleSummary).toMatchObject({ settlement: 'SETTLED', draftCancelled: true, caseOutcome: 'SUCCESS' });

    // 2. Multi-turn wpR4Study with operatorDialogue + draftCancel (e.g. 2A):
    runtime.manifest.operatorDialogue = { replies: [{ requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', answer: 'SQL' }] };
    runtime.manifest.limits.maxOperatorCalls = 2;
    task.decisionCount = 2;
    (fixture.worker as any).qualificationOperatorProgress.decisions = 2;
    const reqId2 = deriveOperatorCapabilityRequestId(job.targetId, 2);
    fixture.tx.aiProviderRequest.findMany.mockResolvedValue([
      {
        requestId: reqId, status: 'SETTLED',
        model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
        attempts: [
          { attemptId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
            observedInputTokens: 450, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
          { attemptId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
            reservedInputTokens: 450, observedInputTokens: 450, reservedOutputTokens: 1_000, observedOutputTokens: 80,
            observedUsdMicros: 1n, outcome: 'SETTLED' },
        ],
      },
      {
        requestId: reqId2, status: 'SETTLED',
        model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1',
        attempts: [
          { attemptId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', settledAt: new Date(),
            observedInputTokens: 500, observedOutputTokens: 0, observedUsdMicros: 0n, outcome: 'COUNTED' },
          { attemptId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', phase: 'GENERATE', dispatchState: 'SETTLED', settledAt: new Date(),
            reservedInputTokens: 500, observedInputTokens: 500, reservedOutputTokens: 1_000, observedOutputTokens: 90,
            observedUsdMicros: 1n, outcome: 'SETTLED' },
        ],
      },
    ] as any);
    const dialogueSummary = await fixture.worker.readQualificationCaseSummary();
    expect(dialogueSummary).toMatchObject({ settlement: 'SETTLED', draftCancelled: true, caseOutcome: 'SUCCESS' });
  });

  it.each([true, false])('logs sanitized runner failure metadata when recovery fails=%s', async (recoveryFails) => {
    const fixture = workerFixture();
    const researchJobId = '99999999-9999-4999-8999-999999999995';
    const researchTaskId = '88888888-8888-4888-8888-888888888885';
    const researchJob = {
      schemaVersion: 3 as const,
      jobId: researchJobId,
      kind: 'RUN_RESEARCH' as const,
      targetId: researchTaskId,
      targetRevision: 1,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'research-deepseek-v1',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    const researchLease = {
      taskId: researchTaskId,
      ownerId: lease.ownerId,
      requestId: '77777777-7777-4777-8777-777777777775',
      conversationId: null,
      parentRequestId: null,
      leaseToken: 1,
      workerSlot: 0,
      writerGeneration: 5,
      workflowEpoch: 1,
      revision: 1,
      deadlineAt: new Date(Date.now() + 60_000),
      input: { goal: 'test', seeds: [], language: 'en', requestId: '77777777-7777-4777-8777-777777777775', consent: { accepted: true, termsVersion: 'v1', profileVersion: 'v1' } },
      policyVersion: 'v1',
      profileVersion: 'research-deepseek-v1',
      termsVersion: 'v1',
      sourcePolicyVersion: 'v1',
    };
    fixture.permits.reserve.mockResolvedValue(true);
    const researchTasks = {
      claim: vi.fn(async () => ({ kind: 'CLAIMED', lease: researchLease })),
      renewLease: vi.fn(async () => true),
      releaseLease: vi.fn(async () => undefined),
    };
    const runnerErr = recoveryFails
      ? Object.assign(new Error('BearerToken123'), { name: 'BearerToken123', code: 'BearerToken123' })
      : new Error('RESEARCH_READ_FENCED');
    const researchRunner = { runClaimed: vi.fn(async () => { throw runnerErr; }) };
    Object.assign(fixture.outbox, {
      id: researchJobId,
      schemaVersion: 3,
      status: 'V3',
      deliveryRevision: 1,
      deliveryState: 'DELIVERED',
      job: researchJob,
    });
    const prismaMock = {
      ...fixture.tx,
      $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(fixture.tx)),
    };
    const worker = new BackgroundJobWorkerService(
      prismaMock as never,
      fixture.tasks as never,
      fixture.companion as never,
      fixture.operatorRunner as never,
      fixture.permits as never,
      undefined,
      'combined',
      undefined,
      undefined,
      researchTasks as never,
      researchRunner as never,
    );
    const recoveryErr = Object.assign(new Error('secret-token-should-never-log'), { code: 'ECONNRESET' });
    const recover = vi.spyOn(worker as any, 'recoverResearchAfterRun');
    if (recoveryFails) recover.mockRejectedValueOnce(recoveryErr);
    else recover.mockResolvedValueOnce(undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const researchEnvelope = {
        event_id: `${researchJobId}:1`,
        event_type: 'ai.background.jobs.v2',
        schema_version: 1,
        timestamp: new Date().toISOString(),
        trace_id: 'trace-research-warn',
        correlation_id: researchTaskId,
        data: researchJob,
      };
      await expect(worker.handle(JSON.stringify(researchEnvelope), {
        topic: 'ai.background.jobs.v2', partition: 0, offset: '1',
      })).resolves.toBe('ACK');

      expect(warnSpy).toHaveBeenCalledWith(
        '[BackgroundJobWorkerService] Research run failed; recovery initiated',
        expect.objectContaining({
          code: 'RESEARCH_TRACKED_RUN_FAILED',
          jobId: researchJobId,
          taskId: researchTaskId,
          traceId: 'trace-research-warn',
          errorName: 'Error',
          ...(recoveryFails ? {} : { errorCode: 'RESEARCH_READ_FENCED' }),
        }),
      );
      expect(recover).toHaveBeenCalledOnce();
      expect(recover).toHaveBeenCalledWith(researchJob, researchLease);
      if (recoveryFails) expect(JSON.stringify(warnSpy.mock.calls)).not.toContain('BearerToken123');
      else expect(JSON.stringify(warnSpy.mock.calls)).toContain('RESEARCH_READ_FENCED');
      if (!recoveryFails) {
        expect(warnSpy).toHaveBeenCalledTimes(1);
        return;
      }
      expect(warnSpy).toHaveBeenCalledWith(
        '[BackgroundJobWorkerService] Research run recovery failed',
        expect.objectContaining({
          code: 'RESEARCH_TRACKED_RUN_FAILED',
          jobId: researchJobId,
          taskId: researchTaskId,
          traceId: 'trace-research-warn',
          errorName: 'Error',
          errorCode: 'ECONNRESET',
        }),
      );
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain('secret-token-should-never-log');
    } finally {
      warnSpy.mockRestore();
    }
  });
});
