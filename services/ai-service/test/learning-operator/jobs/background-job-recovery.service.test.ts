import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { BackgroundJobRecoveryService } from '../../../src/learning-operator/jobs/background-job-recovery.service.js';
import { CompanionService } from '../../../src/learning-companion/companion.service.js';

const jobId = '11111111-1111-4111-8111-111111111111';
const targetId = '22222222-2222-4222-8222-222222222222';
const actorId = '33333333-3333-4333-8333-333333333333';

function fixture() {
  const row: any = { id: jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 3, deliveryState: 'DEAD_LETTER',
    executionAttempts: 3, lastErrorCode: 'EXECUTION_ATTEMPTS_EXHAUSTED', activeDeadlineAt: null,
    job: { schemaVersion: 2, jobId, kind: 'RUN_OPERATOR', targetId, targetRevision: 4, deliveryRevision: 1,
      writerGeneration: 5, profileVersion: 'profile-v1', expiresAt: new Date(Date.now() + 60_000).toISOString() } };
  const task: any = { id: targetId, ownerId: actorId, status: 'PARTIAL', outcome: { reason: 'WORKER_ATTEMPTS_EXHAUSTED' },
    currentOperationId: null, backgroundRevision: 4, writerGeneration: 5, profileVersion: 'profile-v1',
    policyVersion: 'policy-v1', expiresAt: new Date(Date.now() + 60_000), workingExpiresAt: new Date(Date.now() + 60_000), checkpoint: { observations: [] },
    workerSlot: null, leaseToken: 10, leaseUntil: null, activeUsedMs: 0 };
  let audit: any;
  const replayFind = vi.fn(async () => audit ?? null);
  const tx: any = {
    $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => []),
    aiBackgroundJobReplay: { findFirst: replayFind, create: vi.fn(async ({ data }: any) => { audit = data; return data; }) },
    aiAgentJobOutbox: { findUnique: vi.fn(async () => row), findMany: vi.fn(async () => [row]), update: vi.fn(async ({ data }: any) => {
      const { deliveryRevision, ...rest } = data;
      Object.assign(row, rest);
      if (deliveryRevision?.increment) row.deliveryRevision += deliveryRevision.increment;
      return row;
    }), updateMany: vi.fn(async ({ data }: any) => {
      const { deliveryRevision, ...rest } = data;
      Object.assign(row, rest);
      if (deliveryRevision?.increment) row.deliveryRevision += deliveryRevision.increment;
      return { count: 1 };
    }) },
    learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async ({ data }: any) => {
      const { leaseToken, ...rest } = data;
      Object.assign(task, rest);
      if (leaseToken?.increment) task.leaseToken += leaseToken.increment;
      return { count: 1 };
    }) },
    learningOperatorUsageAttempt: { findMany: vi.fn(async () => []) },
    learningOperatorOperation: { findUnique: vi.fn(async () => null) },
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: 5 })) },
  };
  const prisma = { ...tx, $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
  const auth = { verifyAdminActor: vi.fn(async () => ({ actorId, role: 'ADMIN', active: true as const })) };
  const capabilities = { getUsageProjection: vi.fn() };
  const tasks = { policy: { enabled: true, providerEnabled: true, version: 'policy-v1', profileVersion: 'profile-v1',
    allowedActors: [actorId], maxActiveMs: 120_000 } };
  const companion: any = { config: {} };
  return { row, task, tx, prisma, auth, capabilities, companion,
    service: new BackgroundJobRecoveryService(prisma as never, auth as never, capabilities as never, tasks as never, companion as never) };
}

const input = { expectedDeliveryRevision: 3, reason: 'ADMIN_REPLAY_NOT_SENT', idempotencyKey: 'replay-key-0001' };
const lease = { taskId: targetId, ownerId: actorId, leaseToken: 9, workerSlot: 1, writerGeneration: 5 };

function failedOperatorFixture(executionAttempts = 1) {
  const f = fixture();
  Object.assign(f.row, { deliveryState: 'CLAIMED', deliveryRevision: 3, executionAttempts,
    boundLeaseToken: lease.leaseToken, boundWriterGeneration: lease.writerGeneration });
  Object.assign(f.task, { status: 'PARTIAL', outcome: { reason: 'SOURCE_UNAVAILABLE' }, leaseToken: lease.leaseToken,
    workerSlot: null, leaseUntil: null });
  return f;
}

function failedCompanionFixture(executionAttempts = 1, status: 'FAILED' | 'RUNNING' = 'FAILED',
  deliveryState = status === 'RUNNING' ? 'CLAIMED' : 'DEAD_LETTER') {
  const f = fixture();
  const companionTargetId = '55555555-5555-4555-8555-555555555555';
  const companionJob = { ...f.row.job, kind: 'RUN_COMPANION', targetId: companionTargetId };
  const now = Date.now();
  const conversationId = '77777777-7777-4777-8777-777777777777';
  const turn: any = { id: companionTargetId, ownerId: actorId, conversationId, status, reason: status === 'FAILED' ? 'SOURCE_UNAVAILABLE' : null,
    dispatchState: 'NOT_SENT', usageJournal: null, backgroundRevision: 4, writerGeneration: 5,
    payloadExpiresAt: new Date(now + 60_000), revision: 2, workerSlot: status === 'RUNNING' ? 1 : null,
    leaseToken: lease.leaseToken, leaseUntil: status === 'RUNNING' ? new Date(now - 100) : null,
    conversation: { id: conversationId, ownerId: actorId, status: 'ACTIVE', profileVersion: 'profile-v1', payloadExpiresAt: new Date(now + 60_000) } };
  Object.assign(f.row, { job: companionJob, deliveryState,
    executionAttempts, deliveryRevision: 3, boundLeaseToken: lease.leaseToken, boundWriterGeneration: 5,
    lastErrorCode: status === 'FAILED' ? 'EXECUTION_ATTEMPTS_EXHAUSTED' : null });
  const companionTurns = { findUnique: vi.fn(async () => turn), updateMany: vi.fn(async ({ data }: any) => {
    const { leaseToken, revision, ...rest } = data;
    Object.assign(turn, rest);
    if (leaseToken?.increment) turn.leaseToken += leaseToken.increment;
    if (revision?.increment) turn.revision += revision.increment;
    return { count: 1 };
  }) };
  f.tx.learningCompanionTurn = companionTurns;
  f.prisma.learningCompanionTurn = companionTurns;
  Object.assign(f.companion, { config: { enabled: true, mode: 'GEMINI', profileVersion: 'profile-v1' },
    getBackgroundDispatchProof: vi.fn(async () => ({ snapshotHash: serviceBodyHash(turn.usageJournal ?? null), dispatchState: turn.dispatchState })) });
  return { ...f, turn, companionJob, companionLease: { turnId: companionTargetId, conversationId, ownerId: actorId,
    leaseToken: lease.leaseToken, workerSlot: 1, writerGeneration: lease.writerGeneration } };
}

function releasedUnknownCompanionFixture() {
  const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
  Object.assign(f.turn, { status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', dispatchState: 'SENT', leaseToken: lease.leaseToken + 1,
    workerSlot: null, leaseUntil: null });
  f.companion.getBackgroundDispatchProof = vi.fn(async () => ({
    snapshotHash: serviceBodyHash(f.turn.usageJournal ?? null), dispatchState: 'SENT',
  }));
  return f;
}

describe('BackgroundJobRecoveryService replay', () => {
  it.each(['outside-window', 'different-actor', 'matching'] as const)('scopes stale recovery to a Development session (%s)', async scenario => {
    const f = failedOperatorFixture();
    const now = new Date();
    const startsAt = now.getTime() - 60_000;
    Object.assign(f.task, { acceptedAt: new Date(startsAt + (scenario === 'outside-window' ? -1 : 1)),
      ownerId: scenario === 'different-actor' ? 'other' : actorId });

    const result = await f.service.sweepStaleBindings(now, 100, undefined, {
      startsAt, allows: (id: string) => id === actorId,
    });

    expect(result.requeued).toBe(scenario === 'matching' ? 1 : 0);
    expect(f.row.deliveryState).toBe(scenario === 'matching' ? 'RETRY_WAIT' : 'CLAIMED');
  });

  it('requires current Admin proof before reading or mutating the outbox', async () => {
    const f = fixture();
    f.auth.verifyAdminActor.mockRejectedValueOnce(new Error('denied'));
    await expect(f.service.replay(jobId, input, 'bearer-token', 'trace-replay')).rejects.toThrow();
    expect(f.prisma.$transaction).not.toHaveBeenCalled();
    expect(f.tx.aiAgentJobOutbox.updateMany).not.toHaveBeenCalled();
  });

  it('replays one proven NOT_SENT dead letter without changing logical identity or deadline', async () => {
    const f = fixture();
    const result = await f.service.replay(jobId, input, 'bearer-token', 'trace-replay');
    expect(result).toMatchObject({ jobId, targetId, targetRevision: 4, deliveryRevision: 4, status: 'RETRY_WAIT' });
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, executionAttempts: 0,
      activeDeadlineAt: null, lastErrorCode: 'ADMIN_REPLAY_REQUESTED' });
    expect(f.task).toMatchObject({ status: 'QUEUED', backgroundRevision: 4, writerGeneration: 5, profileVersion: 'profile-v1' });
    expect(f.tx.aiBackgroundJobReplay.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      jobId, actorId, fromRevision: 3, toRevision: 4, reasonCode: input.reason, idempotencyKey: input.idempotencyKey,
    }) });
  });

  it('uses the current pending request proof instead of a settled historical request', async () => {
    const f = fixture();
    const oldRequestId = '44444444-4444-4444-8444-444444444444';
    const pendingRequestId = '55555555-5555-4555-8555-555555555555';
    Object.assign(f.task, { checkpoint: { pendingAiRequestId: pendingRequestId } });
    f.tx.learningOperatorUsageAttempt.findMany.mockResolvedValue([
      { requestId: oldRequestId, status: 'SETTLED', outcome: 'SETTLED' },
      { requestId: pendingRequestId, status: 'UNKNOWN', outcome: 'DISPATCH_UNKNOWN' },
    ] as never);
    f.tx.learningOperatorUsageAttempt.updateMany = vi.fn(async () => ({ count: 1 }));
    f.capabilities.getUsageProjection.mockImplementation(async (_service: string, requestId: string) => ({
      dispatchCertainty: requestId === pendingRequestId ? 'NOT_SENT' : 'SENT',
    }) as never);

    await expect(f.service.replay(jobId, input, 'bearer-token', 'trace-replay')).resolves.toMatchObject({ status: 'RETRY_WAIT' });
    expect(f.capabilities.getUsageProjection).toHaveBeenCalledOnce();
    expect(f.capabilities.getUsageProjection).toHaveBeenCalledWith('ai-service', pendingRequestId);
    expect(f.tx.learningOperatorUsageAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      requestId: { in: [pendingRequestId] },
    }) }));
    expect(f.row.deliveryState).toBe('RETRY_WAIT');
  });

  it('returns the prior locator for an identical idempotent request and conflicts on actor reuse', async () => {
    const f = fixture();
    const original = await f.service.replay(jobId, input, 'bearer-token', 'trace-replay');
    expect(f.tx.aiBackgroundJobReplay.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      actorId, jobId, requestHash: expect.any(String), fromRevision: 3, toRevision: 4,
    }) });
    const repeated = await f.service.replay(jobId, input, 'bearer-token', 'trace-replay');
    expect(repeated).toEqual(original);
    expect(f.tx.aiAgentJobOutbox.updateMany).toHaveBeenCalledOnce();

    f.auth.verifyAdminActor.mockResolvedValueOnce({ actorId: 'another-admin', role: 'ADMIN', active: true } as never);
    await expect(f.service.replay(jobId, input, 'other-bearer', 'trace-replay')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(f.tx.aiAgentJobOutbox.updateMany).toHaveBeenCalledOnce();
  });

  it('rejects Operator replay after the working deadline even when the task deadline is still open', async () => {
    const f = fixture();
    f.task.workingExpiresAt = new Date(Date.now() - 1000);
    await expect(f.service.replay(jobId, input, 'bearer-token', 'trace-replay')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(f.tx.aiAgentJobOutbox.updateMany).not.toHaveBeenCalled();
  });

  it('replays a Companion dead letter after matching its dispatch proof and owner snapshot', async () => {
    const f = failedCompanionFixture(3);
    const result = await f.service.replay(jobId, input, 'bearer-token', 'trace-replay');
    expect(result).toMatchObject({ jobId, targetId: f.turn.id, status: 'RETRY_WAIT' });
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4 });
    expect(f.turn).toMatchObject({ status: 'QUEUED', dispatchState: 'NOT_SENT', backgroundRevision: 4, writerGeneration: 5 });

    const changedProof = failedCompanionFixture(3);
    changedProof.companion.getBackgroundDispatchProof = vi.fn()
      .mockResolvedValueOnce({ snapshotHash: serviceBodyHash(changedProof.turn.usageJournal), dispatchState: 'NOT_SENT' })
      .mockResolvedValueOnce({ snapshotHash: serviceBodyHash(changedProof.turn.usageJournal), dispatchState: 'UNKNOWN' });
    await expect(changedProof.service.replay(jobId, input, 'bearer-token', 'trace-replay')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(changedProof.tx.aiAgentJobOutbox.updateMany).not.toHaveBeenCalled();
  });

  it('requeues a stale Companion binding and releases its expired worker slot', async () => {
    const f = failedCompanionFixture(1, 'RUNNING');
    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 1 });
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4 });
    expect(f.turn).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseUntil: null, leaseToken: 10 });
  });

  it('holds a Companion afterRun handoff when its conversation profile no longer matches the job', async () => {
    const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
    f.turn.conversation.profileVersion = 'profile-v2';

    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never))
      .resolves.toBe('HOLD');

    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.turn.status).toBe('FAILED');
  });

  it('holds stale Companion sweep recovery when its conversation profile no longer matches the job', async () => {
    const f = failedCompanionFixture(1, 'RUNNING');
    f.turn.conversation.profileVersion = 'profile-v2';

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ held: 1, requeued: 0 });

    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.turn).toMatchObject({ status: 'RUNNING', workerSlot: 1 });
  });

  it('does not sweep a stale Companion retry after its dispatch proof changes', async () => {
    const f = failedCompanionFixture(1, 'RUNNING');
    f.companion.getBackgroundDispatchProof = vi.fn()
      .mockResolvedValueOnce({ snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'NOT_SENT' })
      .mockResolvedValueOnce({ snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'UNKNOWN' });
    await f.service.sweepStaleBindings(new Date(), 1);
    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.turn).toMatchObject({ status: 'RUNNING', workerSlot: 1 });
  });

  it('requeues a stale binding only after safe proof and preserves the attempt budget', async () => {
    const f = fixture();
    const now = new Date();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now.getTime());
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 10, boundWriterGeneration: 5, executionAttempts: 1 });
    Object.assign(f.task, { status: 'RUNNING', outcome: null, workerSlot: 1, leaseUntil: new Date(now.getTime() - 100),
      segmentStartedAt: new Date(now.getTime() - 1000) });

    try {
      await expect(f.service.sweepStaleBindings(now, 1)).resolves.toEqual({ requeued: 1, deadLettered: 0, held: 0, completed: 0 });
    } finally { clock.mockRestore(); }
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, executionAttempts: 1,
      lastErrorCode: 'EXECUTION_NOT_SENT_RETRY' });
    expect(f.task).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseUntil: null, leaseToken: 11 });
    expect(f.task.activeUsedMs).toBe(900);
  });

  it('completes an uncertain stale binding without publishing another delivery', async () => {
    const f = fixture();
    const now = new Date();
    const requestId = '44444444-4444-4444-8444-444444444444';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 10, boundWriterGeneration: 5, executionAttempts: 1 });
    Object.assign(f.task, { status: 'RUNNING', outcome: null, workerSlot: 1, leaseUntil: new Date(now.getTime() - 100),
      segmentStartedAt: new Date(now.getTime() - 1000) });
    f.tx.learningOperatorUsageAttempt.findMany.mockResolvedValue([{ requestId, status: 'PENDING', outcome: null }] as never);
    f.capabilities.getUsageProjection.mockResolvedValue({ dispatchCertainty: 'UNKNOWN' } as never);

    await expect(f.service.sweepStaleBindings(now, 1)).resolves.toEqual({ requeued: 0, deadLettered: 0, held: 0, completed: 1 });
    expect(f.row).toMatchObject({ deliveryState: 'COMPLETE', deliveryRevision: 3, lastErrorCode: 'UNKNOWN_OUTCOME' });
    expect(f.task.status).toBe('UNKNOWN');
  });

  it('holds an old generation at its original expiry and does not rewrite the target generation', async () => {
    const f = fixture();
    const now = new Date();
    const originalExpiry = new Date(Date.now() + 60_000);
    f.row.job.expiresAt = originalExpiry.toISOString();
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 10, boundWriterGeneration: 5, executionAttempts: 1 });
    Object.assign(f.task, { status: 'RUNNING', outcome: null, expiresAt: originalExpiry, workerSlot: 1,
      leaseUntil: new Date(now.getTime() - 100), segmentStartedAt: new Date(now.getTime() - 1000) });
    f.tx.aiRuntimeAuthority.findUnique.mockResolvedValue({ state: 'ACTIVE', generation: 6 } as never);

    await expect(f.service.sweepStaleBindings(now, 1)).resolves.toEqual({ requeued: 0, deadLettered: 0, held: 1, completed: 0 });
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
      nextAttemptAt: originalExpiry });
    expect(f.task).toMatchObject({ writerGeneration: 5, status: 'QUEUED' });
  });

  it('selects an expired generation hold and releases its target before dispatch can complete it', async () => {
    const f = fixture();
    const now = new Date();
    const expiredAt = new Date(now.getTime() - 1_000);
    Object.assign(f.row, { deliveryState: 'RETRY_WAIT', nextAttemptAt: expiredAt,
      lastErrorCode: 'GENERATION_RECOVERY_REQUIRED', boundLeaseToken: null, boundWriterGeneration: null });
    f.row.job.expiresAt = expiredAt.toISOString();
    Object.assign(f.task, { status: 'RUNNING', outcome: null, expiresAt: expiredAt, workingExpiresAt: expiredAt,
      workerSlot: 1, leaseUntil: new Date(now.getTime() + 60_000), segmentStartedAt: new Date(now.getTime() - 1_000) });
    f.tx.aiRuntimeAuthority.findUnique.mockResolvedValue({ state: 'ACTIVE', generation: 6 } as never);

    await expect(f.service.sweepStaleBindings(now, 1)).resolves.toMatchObject({ completed: 1 });

    expect(f.prisma.aiAgentJobOutbox.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      OR: expect.arrayContaining([expect.objectContaining({ deliveryState: 'RETRY_WAIT',
        lastErrorCode: 'GENERATION_RECOVERY_REQUIRED', nextAttemptAt: { lte: now } })]),
    }) }));
    expect(f.row).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'TARGET_EXPIRED' });
    expect(f.task).toMatchObject({ status: 'EXPIRED', workerSlot: null, leaseUntil: null });
  });

  it('sends the third stale NOT_SENT execution directly to the pending DLQ', async () => {
    const f = fixture();
    const now = new Date();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now.getTime());
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 10, boundWriterGeneration: 5, executionAttempts: 3 });
    Object.assign(f.task, { status: 'RUNNING', outcome: null, workerSlot: 1, leaseUntil: new Date(now.getTime() - 100),
      segmentStartedAt: new Date(now.getTime() - 1000) });

    try { await expect(f.service.sweepStaleBindings(now, 1)).resolves.toMatchObject({ deadLettered: 1 }); }
    finally { clock.mockRestore(); }
    expect(f.row).toMatchObject({ deliveryState: 'DEAD_LETTER', deliveryRevision: 3, executionAttempts: 3,
      deadLetteredAt: null, lastErrorCode: 'EXECUTION_ATTEMPTS_EXHAUSTED' });
    expect(f.task).toMatchObject({ status: 'PARTIAL', outcome: { reason: 'WORKER_ATTEMPTS_EXHAUSTED' }, workerSlot: null });
    expect(f.task.activeUsedMs).toBe(900);

    const companion = failedCompanionFixture(3, 'RUNNING');
    await expect(companion.service.sweepStaleBindings(now, 1)).resolves.toMatchObject({ deadLettered: 1 });
    expect(companion.row).toMatchObject({ deliveryState: 'DEAD_LETTER', deliveryRevision: 3,
      deadLetteredAt: null, lastErrorCode: 'EXECUTION_ATTEMPTS_EXHAUSTED' });
    expect(companion.turn).toMatchObject({ status: 'FAILED', reason: 'SOURCE_UNAVAILABLE', workerSlot: null });
  });

  it('does not exhaust a target whose lease was renewed after inspection', async () => {
    const now = new Date();
    const operator = fixture();
    Object.assign(operator.row, { deliveryState: 'CLAIMED', boundLeaseToken: 10, boundWriterGeneration: 5, executionAttempts: 3 });
    Object.assign(operator.task, { status: 'RUNNING', outcome: null, workerSlot: 1, leaseUntil: new Date(now.getTime() - 100),
      segmentStartedAt: new Date(now.getTime() - 1000) });
    const operatorObservedLease = operator.task.leaseUntil;
    const operatorRenewedLease = new Date(now.getTime() + 60_000);
    operator.tx.learningOperatorTask.updateMany.mockImplementationOnce(async ({ where, data }: any) => {
      operator.task.leaseUntil = operatorRenewedLease;
      const matches = Object.entries(where).every(([key, value]: [string, any]) =>
        value instanceof Date ? operator.task[key]?.getTime() === value.getTime() : operator.task[key] === value);
      if (!matches) return { count: 0 };
      Object.assign(operator.task, data);
      return { count: 1 };
    });

    await expect(operator.service.sweepStaleBindings(now, 1)).resolves.toMatchObject({ deadLettered: 0 });
    expect(operator.tx.learningOperatorTask.updateMany).toHaveBeenCalledWith({ where: expect.objectContaining({
      status: 'RUNNING', leaseUntil: operatorObservedLease,
    }), data: expect.any(Object) });
    expect(operator.row).toMatchObject({ deliveryState: 'CLAIMED' });
    expect(operator.task).toMatchObject({ status: 'RUNNING', workerSlot: 1, leaseUntil: operatorRenewedLease });

    const companion = failedCompanionFixture(3, 'RUNNING');
    const companionObservedLease = companion.turn.leaseUntil;
    const companionRenewedLease = new Date(now.getTime() + 60_000);
    companion.tx.learningCompanionTurn.updateMany.mockImplementationOnce(async ({ where, data }: any) => {
      companion.turn.leaseUntil = companionRenewedLease;
      const matches = Object.entries(where).every(([key, value]: [string, any]) =>
        value instanceof Date ? companion.turn[key]?.getTime() === value.getTime() : companion.turn[key] === value);
      if (!matches) return { count: 0 };
      Object.assign(companion.turn, data);
      return { count: 1 };
    });

    await expect(companion.service.sweepStaleBindings(now, 1)).resolves.toMatchObject({ deadLettered: 0 });
    expect(companion.tx.learningCompanionTurn.updateMany).toHaveBeenCalledWith({ where: expect.objectContaining({
      status: 'RUNNING', leaseUntil: companionObservedLease,
    }), data: expect.any(Object) });
    expect(companion.row).toMatchObject({ deliveryState: 'CLAIMED' });
    expect(companion.turn).toMatchObject({ status: 'RUNNING', workerSlot: 1, leaseUntil: companionRenewedLease });
  });

  it('completes a claimed Companion outbox after the shared stale-lease sweep records UNKNOWN', async () => {
    const f = failedCompanionFixture(1, 'RUNNING');
    Object.assign(f.turn, { status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', dispatchState: 'UNKNOWN', leaseToken: 10,
      workerSlot: null, leaseUntil: null, usageJournal: { phase: 'UNKNOWN' } });
    f.companion.getBackgroundDispatchProof = vi.fn(async () => ({ snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'UNKNOWN' }));

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ completed: 1 });

    expect(f.row).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME', boundLeaseToken: null });
    expect(f.turn).toMatchObject({ status: 'UNKNOWN', leaseToken: 10, workerSlot: null, leaseUntil: null });
  });

  it('releases a claimed Companion outbox after the shared stale-lease sweep safely requeues NOT_SENT', async () => {
    const f = failedCompanionFixture(1, 'RUNNING');
    Object.assign(f.turn, { status: 'QUEUED', reason: null, leaseToken: 10, workerSlot: null, leaseUntil: null });

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 1 });

    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, boundLeaseToken: null });
    expect(f.turn).toMatchObject({ status: 'QUEUED', dispatchState: 'NOT_SENT', leaseToken: 10, workerSlot: null });
  });

  it('completes a claimed Operator outbox after the shared stale-lease sweep records UNKNOWN', async () => {
    const f = fixture();
    const requestId = '44444444-4444-4444-8444-444444444444';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 1 });
    Object.assign(f.task, { status: 'UNKNOWN', outcome: { reason: 'UNKNOWN_OUTCOME' }, checkpoint: { pendingAiRequestId: requestId },
      workerSlot: null, leaseToken: 10, leaseUntil: null, segmentStartedAt: null });
    f.tx.learningOperatorUsageAttempt.findMany.mockResolvedValue([{ requestId, status: 'UNKNOWN', outcome: null }] as never);
    f.capabilities.getUsageProjection.mockResolvedValue({ dispatchCertainty: 'UNKNOWN' } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ completed: 1 });

    expect(f.row).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME', boundLeaseToken: null });
    expect(f.task).toMatchObject({ status: 'UNKNOWN', leaseToken: 10, workerSlot: null, leaseUntil: null });
  });

  it('releases a claimed Operator outbox after the shared stale-lease sweep safely requeues NOT_SENT', async () => {
    const f = fixture();
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 1 });
    Object.assign(f.task, { status: 'QUEUED', outcome: null, checkpoint: { observations: [] }, workerSlot: null,
      leaseToken: 10, leaseUntil: null, segmentStartedAt: null });

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 1 });

    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, boundLeaseToken: null });
    expect(f.task).toMatchObject({ status: 'QUEUED', leaseToken: 10, workerSlot: null });
    expect(f.capabilities.getUsageProjection).not.toHaveBeenCalled();
  });

  it('holds an Operator stale release when a newer lease token replaced the claimed token', async () => {
    const f = fixture();
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 1 });
    Object.assign(f.task, { status: 'QUEUED', outcome: null, checkpoint: { observations: [] }, workerSlot: null,
      leaseToken: 11, leaseUntil: null, segmentStartedAt: null });

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ held: 0, requeued: 0, completed: 0 });
    expect(f.row.deliveryState).toBe('CLAIMED');
  });

  it('requeues a committed Operator stale release so the existing runner can perform its readback', async () => {
    const f = fixture();
    const operationId = '88888888-8888-4888-8888-888888888888';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 3 });
    Object.assign(f.task, { status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' }, currentOperationId: operationId,
      workerSlot: null, leaseToken: 10, leaseUntil: null, segmentStartedAt: null });
    f.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: operationId, taskId: f.task.id, ownerId: f.task.ownerId,
      status: 'COMMITTED', receiptKey: 'receipt-1' } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 1 });

    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, executionAttempts: 3,
      lastErrorCode: 'OWNER_COMMITTED_REQUIRES_READBACK', boundLeaseToken: null });
    expect(f.task).toMatchObject({ status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' },
      currentOperationId: operationId, leaseToken: 10, workerSlot: null });
  });

  it('does not requeue a released committed lease when its operation owner is foreign', async () => {
    const f = fixture();
    const operationId = '88888888-8888-4888-8888-888888888888';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 3 });
    Object.assign(f.task, { status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' }, currentOperationId: operationId,
      workerSlot: null, leaseToken: 10, leaseUntil: null, segmentStartedAt: null });
    f.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: operationId, taskId: f.task.id, ownerId: actorId + '-foreign',
      status: 'COMMITTED', receiptKey: 'receipt-1' } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 0, completed: 0 });

    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    expect(f.task).toMatchObject({ status: 'VERIFYING', currentOperationId: operationId, leaseToken: 10, workerSlot: null });
  });

  it('does not requeue a released committed lease under a different authority generation', async () => {
    const f = fixture();
    const operationId = '88888888-8888-4888-8888-888888888888';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    Object.assign(f.task, { status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' }, currentOperationId: operationId,
      workerSlot: null, leaseToken: 10, leaseUntil: null, segmentStartedAt: null });
    f.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: operationId, taskId: f.task.id, ownerId: f.task.ownerId,
      status: 'COMMITTED', receiptKey: 'receipt-1' } as never);
    f.tx.aiRuntimeAuthority.findUnique.mockResolvedValue({ state: 'ACTIVE', generation: 6 } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 0, completed: 0 });

    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    expect(f.task).toMatchObject({ status: 'VERIFYING', currentOperationId: operationId, leaseToken: 10, workerSlot: null });
  });

  it('releases an expired committed Operator lease and requeues only for its existing readback', async () => {
    const f = fixture();
    const operationId = '88888888-8888-4888-8888-888888888888';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 3 });
    Object.assign(f.task, { status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' }, currentOperationId: operationId,
      workerSlot: 1, leaseToken: 9, leaseUntil: new Date(Date.now() - 100), segmentStartedAt: new Date(Date.now() - 1_000) });
    f.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: operationId, taskId: f.task.id, ownerId: f.task.ownerId,
      status: 'COMMITTED', receiptKey: 'receipt-1' } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 1 });

    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, executionAttempts: 3,
      lastErrorCode: 'OWNER_COMMITTED_REQUIRES_READBACK', boundLeaseToken: null });
    expect(f.task).toMatchObject({ status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' },
      currentOperationId: operationId, leaseToken: 10, workerSlot: null, leaseUntil: null });
  });

  it('does not requeue an active committed readback under a different authority generation', async () => {
    const f = fixture();
    const operationId = '88888888-8888-4888-8888-888888888888';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    Object.assign(f.task, { status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' }, currentOperationId: operationId,
      workerSlot: 1, leaseToken: 9, leaseUntil: new Date(Date.now() - 100) });
    f.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: operationId, taskId: f.task.id, ownerId: f.task.ownerId,
      status: 'COMMITTED', receiptKey: 'receipt-1' } as never);
    f.tx.aiRuntimeAuthority.findUnique.mockResolvedValue({ state: 'ACTIVE', generation: 6 } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 0, completed: 0 });

    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    expect(f.task).toMatchObject({ status: 'VERIFYING', currentOperationId: operationId, leaseToken: 9, workerSlot: 1 });
  });

  it('does not release an active committed lease for an operation owned by another task actor', async () => {
    const f = fixture();
    const operationId = '88888888-8888-4888-8888-888888888888';
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    Object.assign(f.task, { status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED' }, currentOperationId: operationId,
      workerSlot: 1, leaseToken: 9, leaseUntil: new Date(Date.now() - 100) });
    f.tx.learningOperatorOperation.findUnique.mockResolvedValue({ id: operationId, taskId: f.task.id, ownerId: actorId + '-foreign',
      status: 'COMMITTED', receiptKey: 'receipt-1' } as never);

    await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toMatchObject({ requeued: 0, completed: 0 });

    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    expect(f.task).toMatchObject({ status: 'VERIFYING', currentOperationId: operationId, leaseToken: 9, workerSlot: 1 });
  });

  it('continues to later pages when the first recovery page is unresolved', async () => {
    const f = fixture();
    const now = new Date();
    const laterRow: any = { ...f.row, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      job: { ...f.row.job, jobId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, deliveryState: 'CLAIMED',
      deliveryRevision: 3, executionAttempts: 1, boundLeaseToken: 11, boundWriterGeneration: 5 };
    const rows = [f.row, laterRow];
    f.row.deliveryState = 'CLAIMED';
    f.row.executionAttempts = 1;
    f.row.boundLeaseToken = 10;
    f.row.boundWriterGeneration = 5;
    const candidates = vi.fn(async ({ where, take }: any) => {
      const selected = rows.filter(candidate => !where.id?.gt || candidate.id > where.id.gt)
        .filter(candidate => !where.id?.lte || candidate.id <= where.id.lte);
      return selected.slice(0, take);
    });
    f.prisma.aiAgentJobOutbox.findMany = candidates;
    f.tx.aiAgentJobOutbox.findUnique = vi.fn(async ({ where }: any) => rows.find(candidate => candidate.id === where.id) ?? null);
    f.tx.aiAgentJobOutbox.update = vi.fn(async ({ where, data }: any) => {
      const row = rows.find(candidate => candidate.id === where.id)!;
      const { deliveryRevision, ...rest } = data;
      Object.assign(row, rest);
      if (deliveryRevision?.increment) row.deliveryRevision += deliveryRevision.increment;
      return row;
    });
    const requestId = '66666666-6666-4666-8666-666666666666';
    f.tx.learningOperatorUsageAttempt.findMany.mockResolvedValueOnce([{ requestId, status: 'PENDING', outcome: null }] as never);
    f.capabilities.getUsageProjection.mockRejectedValueOnce(new Error('projection unavailable'));
    f.capabilities.getUsageProjection.mockResolvedValueOnce({ dispatchCertainty: 'NOT_SENT' } as never);
    Object.assign(f.task, { status: 'RUNNING', outcome: null, workerSlot: 1, leaseUntil: new Date(now.getTime() - 100),
      leaseToken: 11, segmentStartedAt: new Date(now.getTime() - 1000), checkpoint: { observations: [], pendingAiRequestId: requestId } });

    await f.service.sweepStaleBindings(now, 1);
    const later = await f.service.sweepStaleBindings(now, 1);
    expect(later.requeued).toBe(1);
    expect(candidates.mock.calls[1]?.[0]).toMatchObject({ where: { id: { gt: f.row.id } } });
    expect(laterRow).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4 });
  });
});

describe('BackgroundJobRecoveryService post-run handoff', () => {
  it('requeues a normal-return NOT_SENT failure with the same logical job and attempt budget', async () => {
    const f = failedOperatorFixture();
    const result = await f.service.afterRun({ ...f.row.job, deliveryRevision: 3 }, lease as never);
    expect(result).toBe('HANDLED');
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, executionAttempts: 1,
      lastErrorCode: 'EXECUTION_NOT_SENT_RETRY', activeDeadlineAt: null });
    expect(f.row.job).toMatchObject({ jobId, targetId, targetRevision: 4, writerGeneration: 5 });
    expect(f.task).toMatchObject({ status: 'QUEUED', backgroundRevision: 4, writerGeneration: 5 });
    expect(f.row.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 29_000);
    expect(f.row.nextAttemptAt.getTime()).toBeLessThanOrEqual(Date.now() + 30_000);
  });

  it('dead letters the third proven NOT_SENT execution without resetting its budget', async () => {
    const f = failedOperatorFixture(3);
    const result = await f.service.afterRun({ ...f.row.job, deliveryRevision: 3 }, lease as never);
    expect(result).toBe('HANDLED');
    expect(f.row).toMatchObject({ deliveryState: 'DEAD_LETTER', deliveryRevision: 3, executionAttempts: 3,
      deadLetteredAt: null, lastErrorCode: 'EXECUTION_ATTEMPTS_EXHAUSTED' });
    expect(f.task).toMatchObject({ status: 'PARTIAL', outcome: { reason: 'WORKER_ATTEMPTS_EXHAUSTED' } });
  });

  it('does not let an afterRun handoff overwrite a lease renewed after inspection', async () => {
    const f = failedOperatorFixture();
    Object.assign(f.task, { status: 'PARTIAL', outcome: { reason: 'SOURCE_UNAVAILABLE' }, leaseToken: 9,
      workerSlot: null, leaseUntil: null, segmentStartedAt: null });
    f.tx.learningOperatorTask.findUnique.mockResolvedValueOnce(f.task).mockImplementationOnce(async () => {
      Object.assign(f.task, { status: 'RUNNING', leaseToken: 10, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000) });
      return f.task;
    });

    await expect(f.service.afterRun({ ...f.row.job, deliveryRevision: 3 }, { leaseToken: 9, writerGeneration: 5 } as never))
      .resolves.toBe('HOLD');
    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', boundLeaseToken: 9 });
    expect(f.task).toMatchObject({ status: 'RUNNING', leaseToken: 10, workerSlot: 1 });
  });

  it('completes UNKNOWN without retrying and leaves a successful waiting-user result to normal completion', async () => {
    const unknown = failedOperatorFixture();
    const requestId = '44444444-4444-4444-8444-444444444444';
    unknown.tx.learningOperatorUsageAttempt.findMany.mockResolvedValue([{ requestId, status: 'PENDING', outcome: null }] as never);
    unknown.capabilities.getUsageProjection.mockResolvedValue({ dispatchCertainty: 'UNKNOWN' } as never);
    await expect(unknown.service.afterRun({ ...unknown.row.job, deliveryRevision: 3 }, lease as never)).resolves.toBe('HANDLED');
    expect(unknown.row).toMatchObject({ deliveryState: 'COMPLETE', deliveryRevision: 3, executionAttempts: 1,
      lastErrorCode: 'UNKNOWN_OUTCOME' });

    const waiting = failedOperatorFixture();
    Object.assign(waiting.task, { status: 'WAITING_INPUT', outcome: null });
    await expect(waiting.service.afterRun({ ...waiting.row.job, deliveryRevision: 3 }, lease as never)).resolves.toBe('NOOP');
    expect(waiting.row.deliveryState).toBe('CLAIMED');

    const completed = failedOperatorFixture();
    Object.assign(completed.task, { status: 'COMPLETED', outcome: null });
    await expect(completed.service.afterRun({ ...completed.row.job, deliveryRevision: 3 }, lease as never)).resolves.toBe('NOOP');
    expect(completed.row.deliveryState).toBe('CLAIMED');
  });

  it('uses only the active fallback request for recovery proof while retaining the source UNKNOWN', async () => {
    const f = failedOperatorFixture();
    const sourceRequestId = '44444444-4444-4444-8444-444444444444';
    const backupRequestId = '55555555-5555-4555-8555-555555555555';
    Object.assign(f.task, { status: 'RUNNING', outcome: null, workerSlot: 1, leaseToken: 10,
      leaseUntil: new Date(Date.now() - 100),
      payload: { backupConsent: { accepted: true, profileVersion: 'backup-profile-v1', termsVersion: 'backup-terms-v1' } },
      checkpoint: { pendingAiRequestId: backupRequestId,
        inferenceFallback: { version: 1, workflowAttempt: 1, switchConsumed: true, activeProvider: 'openrouter',
          sourceRequestId, backupRootRequestId: backupRequestId, activeRequestId: backupRequestId, sourceRevision: 3,
          claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'RUNNING',
          sourceRequestIds: [sourceRequestId], backupRequestIds: [backupRequestId] },
        inferenceSourceBinding: { requestId: sourceRequestId, inputHash: 'a'.repeat(64), ownerDispatchAtSwitch: 'NOT_SENT',
          profileVersion: 'profile-v1', backupProfileVersion: 'backup-profile-v1', backupTermsVersion: 'backup-terms-v1' } } });
    f.tx.learningOperatorUsageAttempt.findMany.mockResolvedValue([
      { requestId: sourceRequestId, status: 'UNKNOWN', outcome: 'CENTRAL_OUTCOME_UNKNOWN' },
      { requestId: backupRequestId, status: 'UNKNOWN', outcome: 'CENTRAL_OUTCOME_UNKNOWN' },
    ] as never);
    f.capabilities.getUsageProjection.mockImplementation(async (_service: string, requestId: string) => ({
      dispatchCertainty: requestId === backupRequestId ? 'NOT_SENT' : 'UNKNOWN',
    }) as never);

    const inspection = await (f.service as any).inspect(f.row.job, f.prisma, f.row, new Date());

    expect(inspection).toMatchObject({ action: 'RETRY', providerDispatchState: 'NOT_SENT', notSentAttemptIds: [backupRequestId] });
    expect(f.capabilities.getUsageProjection).toHaveBeenCalledOnce();
    expect(f.capabilities.getUsageProjection).toHaveBeenCalledWith('ai-service', backupRequestId);
    expect(f.tx.learningOperatorUsageAttempt.findMany).toHaveBeenCalledOnce();
  });

  it.each([
    ['pending Owner prepare', { pendingOwnerPrepare: { request: { operationId: '55555555-5555-4555-8555-555555555555' } } }, null],
    ['uncertain Owner operation', { observations: [] }, '66666666-6666-4666-8666-666666666666'],
  ] as const)('holds the third worker attempt with %s instead of dead-lettering', async (_label, checkpoint, currentOperationId) => {
    const f = failedOperatorFixture(3);
    Object.assign(f.task, { status: 'RUNNING', outcome: null, checkpoint, currentOperationId,
      workerSlot: 1, leaseToken: 9, leaseUntil: new Date(Date.now() + 60_000) });

    await expect(f.service.afterRun({ ...f.row.job, deliveryRevision: 3 }, { ...lease, leaseToken: 9, workerSlot: 1 } as never))
      .resolves.toBe('HOLD');
    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', executionAttempts: 3 });
    expect(f.task).toMatchObject({ status: 'RUNNING', workerSlot: 1, currentOperationId });
  });

  it('lets the worker complete a successfully settled Companion without treating SENT as an unresolved failure', async () => {
    const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
    Object.assign(f.turn, { status: 'COMPLETED', reason: null, dispatchState: 'SENT', leaseToken: f.turn.leaseToken + 1 });
    f.companion.getBackgroundDispatchProof = vi.fn(async () => ({
      snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'SENT',
    }));

    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never))
      .resolves.toBe('NOOP');
    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.turn).toMatchObject({ status: 'COMPLETED', dispatchState: 'SENT' });
  });

  it.each(['COMPLETED', 'UNKNOWN'] as const)(
    'closes a released Companion delivery after a worker crash while preserving its %s turn', async status => {
      const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
      Object.assign(f.turn, { status, reason: status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : null,
        dispatchState: 'SENT', leaseToken: lease.leaseToken + 1, usageJournal: { entries: [{ status }] } });
      f.companion.getBackgroundDispatchProof.mockImplementation(async () => ({
        snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'SENT',
      }));
      const originalTurn = structuredClone(f.turn);

      await expect(f.service.sweepStaleBindings(new Date(), 1)).resolves.toEqual({
        requeued: 0, deadLettered: 0, held: 0, completed: 1,
      });
      expect(f.row).toMatchObject({ deliveryState: 'COMPLETE', deliveryRevision: 3, executionAttempts: 1,
        lastErrorCode: status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : null, boundLeaseToken: null, boundWriterGeneration: null });
      expect(f.turn).toEqual(originalTurn);
      expect(f.tx.learningCompanionTurn.updateMany).not.toHaveBeenCalled();
    },
  );

  it('limits explicit Companion closure to the selected IDs and never recovers a runnable target', async () => {
    const f = failedCompanionFixture(1, 'RUNNING', 'CLAIMED');
    await expect(f.service.sweepStaleBindings(new Date(), 1, [jobId])).resolves.toMatchObject({
      requeued: 0, deadLettered: 0, completed: 0,
    });
    expect(f.tx.aiAgentJobOutbox.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: [jobId] } }),
    }));
    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.tx.learningCompanionTurn.updateMany).not.toHaveBeenCalled();
  });

  it('lets a completed original Operator readback reach outbox completion without recovery redispatch', async () => {
    const f = fixture();
    Object.assign(f.row, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken, boundWriterGeneration: lease.writerGeneration });
    Object.assign(f.task, { status: 'COMPLETED', leaseToken: lease.leaseToken, workerSlot: null, leaseUntil: null,
      currentOperationId: '88888888-8888-4888-8888-888888888888' });
    await expect(f.service.afterRun({ ...f.row.job, deliveryRevision: f.row.deliveryRevision }, lease as never)).resolves.toBe('NOOP');
    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.task.status).toBe('COMPLETED');
  });

  it.each([
    { leaseToken: 11 }, { workerSlot: 2 }, { writerGeneration: 6 }, { backgroundRevision: 5 },
  ])('holds a settled Companion when its released lease fence changes: %j', async patch => {
    const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
    Object.assign(f.turn, { status: 'COMPLETED', reason: null, dispatchState: 'SENT', leaseToken: f.turn.leaseToken + 1 }, patch);
    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never))
      .resolves.toBe('HOLD');
    expect(f.row.deliveryState).toBe('CLAIMED');
  });

  it('preserves a terminal Unified failure instead of retrying just the turn with a closed run', async () => {
    const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
    f.turn.conversation.engineVersion = 'UNIFIED_V1';
    f.turn.reason = 'UNAVAILABLE';
    f.turn.leaseToken += 1;
    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never))
      .resolves.toBe('NOOP');
    expect(f.turn).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE' });
  });

  it('reconciles a Companion normal-return NOT_SENT failure against the same dispatch snapshot', async () => {
    const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
    f.turn.leaseToken += 1;
    const result = await f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never);
    expect(result).toBe('HANDLED');
    expect(f.row).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 4, executionAttempts: 1,
      lastErrorCode: 'EXECUTION_NOT_SENT_RETRY' });
    expect(f.turn).toMatchObject({ status: 'QUEUED', backgroundRevision: 4, writerGeneration: 5 });
  });

  it('holds a Companion handoff when dispatch proof changes after inspection', async () => {
    const f = failedCompanionFixture(1, 'FAILED', 'CLAIMED');
    f.companion.getBackgroundDispatchProof = vi.fn()
      .mockResolvedValueOnce({ snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'NOT_SENT' })
      .mockResolvedValueOnce({ snapshotHash: serviceBodyHash(f.turn.usageJournal), dispatchState: 'UNKNOWN' });
    const result = await f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never);
    expect(result).toBe('HOLD');
    expect(f.row.deliveryState).toBe('CLAIMED');
    expect(f.turn.status).toBe('FAILED');
  });

  it('completes a Companion UNKNOWN result after its runner releases the lease', async () => {
    const f = releasedUnknownCompanionFixture();

    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never)).resolves.toBe('HANDLED');

    expect(f.row).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME', boundLeaseToken: null });
    expect(f.turn).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', dispatchState: 'SENT', leaseToken: lease.leaseToken + 1,
      workerSlot: null, leaseUntil: null });
  });

  it.each([
    ['a later lease token', { leaseToken: lease.leaseToken + 2 }],
    ['a running worker slot', { workerSlot: 2 }],
    ['a newer writer generation', { writerGeneration: 6 }],
    ['a newer target revision', { backgroundRevision: 5 }],
  ])('does not complete Companion UNKNOWN after %s', async (_label, targetChanges) => {
    const f = releasedUnknownCompanionFixture();
    Object.assign(f.turn, targetChanges);

    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never)).resolves.toBe('HOLD');
    expect(f.row).toMatchObject({ deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken });
  });

  it('does not complete Companion UNKNOWN after the outbox binding changes', async () => {
    const f = releasedUnknownCompanionFixture();
    f.row.boundLeaseToken = lease.leaseToken + 1;

    await expect(f.service.afterRun({ ...f.companionJob, deliveryRevision: 3 } as never, f.companionLease as never)).resolves.toBe('HOLD');
    expect(f.row.deliveryState).toBe('CLAIMED');
  });
});

describe('Companion background execution exhaustion', () => {
  it('does not dead-letter an exhausted claimed turn when dispatch state is uncertain', async () => {
    const now = new Date();
    const companionJob = { schemaVersion: 2, jobId, kind: 'RUN_COMPANION' as const, targetId,
      targetRevision: 4, deliveryRevision: 3, writerGeneration: 5, profileVersion: 'profile-v1',
      expiresAt: new Date(now.getTime() + 60_000).toISOString() };
    const turn: any = { id: targetId, ownerId: actorId, conversationId: '55555555-5555-4555-8555-555555555555',
      status: 'RUNNING', backgroundRevision: 4, writerGeneration: 5, payloadExpiresAt: new Date(now.getTime() + 60_000),
      leaseToken: 9, workerSlot: 1, leaseUntil: new Date(now.getTime() + 30_000), heartbeatAt: now, dispatchState: 'SENT',
      usageJournal: { phase: 'SENT' } };
    const conversation = { status: 'ACTIVE', profileVersion: 'profile-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) };
    const row: any = { id: jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 3, deliveryState: 'CLAIMED',
      boundLeaseToken: 9, boundWriterGeneration: 5, executionAttempts: 3, job: companionJob };
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 5, state: 'ACTIVE' }]),
      learningCompanionTurn: { findUnique: vi.fn(async () => turn), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningCompanionConversation: { findUnique: vi.fn(async () => conversation) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => row), update: vi.fn() } };
    const service = new CompanionService({ $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) } as never,
      { enabled: true, mode: 'GEMINI', profileVersion: 'profile-v1', termsVersion: 'terms-v1', leaseMs: 30_000,
        turnTimeoutMs: 30_000 } as never, {} as never, {} as never);

    await expect(service.startBackgroundExecution({ turnId: targetId, conversationId: turn.conversationId, ownerId: actorId,
      leaseToken: 9, workerSlot: 1, writerGeneration: 5 }, companionJob)).resolves.toEqual({ started: false, exhausted: true });
    expect(tx.learningCompanionTurn.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', dispatchState: 'UNKNOWN', usageJournal: { phase: 'UNKNOWN' },
    }) }));
    expect(tx.aiAgentJobOutbox.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME',
    }) }));
  });

  it('retries a stale claimed Operator task that crashed before writing any checkpoint, while holding missing checkpoints after work started', async () => {
    const now = new Date();
    const fresh = failedOperatorFixture(1);
    Object.assign(fresh.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    Object.assign(fresh.task, { status: 'RUNNING', outcome: null, checkpoint: null, decisionCount: 0, toolCount: 0,
      workerSlot: 1, leaseToken: 9, leaseUntil: new Date(now.getTime() - 10_000) });
    expect(await (fresh.service as any).inspect(fresh.row.job, fresh.prisma, fresh.row, now)).toMatchObject({ action: 'RETRY', checkpointSafe: true });

    const partial = failedOperatorFixture(1);
    Object.assign(partial.row, { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 5 });
    Object.assign(partial.task, { status: 'RUNNING', outcome: null, checkpoint: null, decisionCount: 1, toolCount: 0,
      workerSlot: 1, leaseToken: 9, leaseUntil: new Date(now.getTime() - 10_000) });
    expect(await (partial.service as any).inspect(partial.row.job, partial.prisma, partial.row, now)).toMatchObject({ action: 'HOLD_UNRESOLVED', checkpointSafe: false });
  });

  it('locks ai_runtime_authorities before research_tasks and ai_agent_job_outbox when rebinding a stranded JOIN_RESEARCH sweep', async () => {
    const now = new Date();
    const joinJobId = '99999999-9999-4999-8999-999999999991';
    const researchTaskId = '88888888-8888-4888-8888-888888888881';
    const conversationId = '77777777-7777-4777-8777-777777777771';
    const joinJob = {
      schemaVersion: 3 as const,
      jobId: joinJobId,
      kind: 'JOIN_RESEARCH' as const,
      targetId: researchTaskId,
      targetRevision: 3,
      deliveryRevision: 1,
      writerGeneration: 4,
      workflowEpoch: 1,
      profileVersion: 'research-deepseek-v1',
      expiresAt: new Date(now.getTime() + 60_000).toISOString(),
    };
    const outboxRow: any = {
      id: joinJobId,
      schemaVersion: 3,
      status: 'V3',
      deliveryState: 'CLAIMED',
      deliveryRevision: 1,
      boundLeaseToken: 1,
      boundWriterGeneration: 4,
      traceId: 'trace-rebind-lock',
      job: joinJob,
    };
    const lockOrder: string[] = [];
    const createdJobs: any[] = [];
    const tx: any = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        lockOrder.push(strings.join('?'));
        return [];
      }),
      aiRuntimeAuthority: {
        findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: 5 })),
      },
      researchTask: {
        findUnique: vi.fn(async () => ({
          id: researchTaskId,
          ownerId: actorId,
          requestId: '66666666-6666-4666-8666-666666666661',
          conversationId,
          parentRequestId: '55555555-5555-4555-8555-555555555551',
          status: 'COMPLETED',
          handoffStatus: 'PENDING',
          workflowEpoch: 1,
          revision: 3,
          writerGeneration: 4,
          profileVersion: 'research-deepseek-v1',
          resultHash: 'a'.repeat(64),
          deliveryUntil: new Date(now.getTime() + 60_000),
          workingExpiresAt: new Date(now.getTime() + 60_000),
        })),
      },
      learningCompanionConversation: {
        findUnique: vi.fn(async () => ({
          id: conversationId,
          ownerId: actorId,
          status: 'ACTIVE',
          payloadExpiresAt: new Date(now.getTime() + 60_000),
        })),
      },
      aiAgentJobOutbox: {
        findMany: vi.fn(async () => [outboxRow]),
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.id === joinJobId) return outboxRow;
          if (where.dedupeKey) return createdJobs.find((item) => item.dedupeKey === where.dedupeKey) ?? null;
          return null;
        }),
        createMany: vi.fn(async ({ data }: any) => {
          const items = Array.isArray(data) ? data : [data];
          for (const item of items) {
            createdJobs.push({ deliveryRevision: 1, ...item });
          }
          return { count: items.length };
        }),
        update: vi.fn(async ({ data }: any) => {
          Object.assign(outboxRow, data);
          return outboxRow;
        }),
      },
    };
    const prisma = { ...tx, $transaction: vi.fn(async (work: (client: any) => Promise<unknown>) => work(tx)) };
    const service = new BackgroundJobRecoveryService(prisma as never, {} as never, {} as never, {} as never, {} as never);

    const counts = await service.sweepStaleResearchBindings(now, 10);

    expect(counts.requeued).toBe(1);
    expect(createdJobs).toHaveLength(1);
    const authorityLockIdx = lockOrder.findIndex((sql) => sql.includes('ai_runtime_authorities'));
    const taskLockIdx = lockOrder.findIndex((sql) => sql.includes('research_tasks'));
    const outboxLockIdx = lockOrder.findIndex((sql) => sql.includes('ai_agent_job_outbox'));
    expect(authorityLockIdx).toBe(0);
    expect(taskLockIdx).toBeGreaterThan(authorityLockIdx);
    expect(outboxLockIdx).toBeGreaterThan(taskLockIdx);
    expect(lockOrder.slice(outboxLockIdx + 1).some((sql) => sql.includes('ai_runtime_authorities') || sql.includes('research_tasks'))).toBe(false);
  });
});
