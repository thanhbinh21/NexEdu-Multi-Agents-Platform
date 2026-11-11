import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AgentJobOutboxService } from '../../../src/learning-operator/jobs/agent-job-outbox.service.js';
import { completeOwnerReconcile, enqueueOwnerReconcile, ownerReconcileDedupeKey, retryOwnerReconcile } from '../../../src/learning-operator/jobs/agent-job-outbox.js';
import { OperatorTaskService } from '../../../src/learning-operator/operator-task.service.js';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { AI_AGENT_JOBS_RETRY } from '@lms/kafka-client';

const row = {
  schemaVersion: 1,
  id: '11111111-1111-4111-8111-111111111111', dedupeKey: 'owner-reconcile:22222222-2222-4222-8222-222222222222:33333333-3333-4333-8333-333333333333:2',
  job: { kind: 'RECONCILE_OWNER', taskId: '22222222-2222-4222-8222-222222222222',
    operationId: '33333333-3333-4333-8333-333333333333', recoveryRevision: 2,
    ownerRequest: { taskId: '22222222-2222-4222-8222-222222222222',
      commandId: '44444444-4444-4444-8444-444444444444', operationId: '33333333-3333-4333-8333-333333333333',
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), controlEpoch: 3,
      writerPermit: { taskId: '22222222-2222-4222-8222-222222222222', writerGeneration: 2, leaseToken: 4,
        permitId: '55555555-5555-4555-8555-555555555555', expiresAt: '2026-11-02T12:00:00.000Z' } } },
  status: 'PENDING', retryCount: 0, nextAttemptAt: new Date(), traceId: 'trace-fixture', causationId: '33333333-3333-4333-8333-333333333333',
};

describe('AI agent recovery outbox', () => {
  it('uses the Owner dispatch barrier and records a fenced no-effect result without replaying the write', async () => {
    const noEffect = { kind: 'NO_EFFECT_FENCED' as const, taskId: row.job.taskId,
      commandId: row.job.ownerRequest.commandId, expectedWriterPermit: row.job.ownerRequest.writerPermit,
      fencedThrough: { writerGeneration: 2, leaseToken: 4 } };
    const prisma = {
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ id: row.id, status: 'PUBLISHED', job: row.job })) },
      learningOperatorTask: { findUnique: vi.fn(async () => ({ ownerId: 'learner', currentOperationId: row.job.operationId, recoveryRevision: 2 })) },
      learningOperatorOperation: { findFirst: vi.fn(async () => ({ id: row.job.operationId,
        commandId: row.job.ownerRequest.commandId, proposalRevision: row.job.ownerRequest.proposalRevision,
        recipeHash: row.job.ownerRequest.recipeHash, effectiveHash: row.job.ownerRequest.effectiveHash,
        grantFence: row.job.ownerRequest.controlEpoch })) },
    };
    const tasks = { recordOwnerNoEffectFence: vi.fn(async () => 'FENCED') };
    const boundary = { resolveDispatch: vi.fn(async () => noEffect) };
    const service = new AgentJobOutboxService(prisma as never, tasks as never, boundary as never) as any;

    await expect(service.handleJob(row.job, 'trace-recovery')).resolves.toBeUndefined();

    expect(boundary.resolveDispatch).toHaveBeenCalledWith({ userId: 'learner', userRole: 'learner', traceId: 'trace-recovery' }, row.job.ownerRequest);
    expect(tasks.recordOwnerNoEffectFence).toHaveBeenCalledWith(row.job, noEffect);
    expect(boundary.resolveDispatch).toHaveBeenCalledTimes(1);
  });

  it('ignores Kafka Owner credentials that differ from the durable outbox request', async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const prisma = {
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ id: row.id, status: 'PUBLISHED', job: row.job })), updateMany },
      learningOperatorTask: { findUnique: vi.fn(async () => ({ ownerId: 'learner', currentOperationId: row.job.operationId, recoveryRevision: 2 })) },
      learningOperatorOperation: { findFirst: vi.fn(async () => ({ id: row.job.operationId,
        commandId: row.job.ownerRequest.commandId, proposalRevision: row.job.ownerRequest.proposalRevision,
        recipeHash: row.job.ownerRequest.recipeHash, effectiveHash: row.job.ownerRequest.effectiveHash,
        grantFence: row.job.ownerRequest.controlEpoch })) },
    };
    const boundary = { resolveDispatch: vi.fn(async () => ({ kind: 'UNRESOLVED' })) };
    const service = new AgentJobOutboxService(prisma as never, {} as never, boundary as never) as any;
    const forged = { ...row.job, ownerRequest: { ...row.job.ownerRequest,
      writerPermit: { ...row.job.ownerRequest.writerPermit, permitId: '66666666-6666-4666-8666-666666666666' } } };

    await expect(service.handleJob(forged, 'trace-forged')).resolves.toBeUndefined();

    expect(boundary.resolveDispatch).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { schemaVersion: 1, id: row.id, status: 'PUBLISHED' }, data: { lastErrorCode: 'KAFKA_JOB_MISMATCH' },
    }));
  });

  it.each([
    ['commandId', { commandId: '66666666-6666-4666-8666-666666666666' }],
    ['proposalRevision', { proposalRevision: 2 }],
    ['recipeHash', { recipeHash: 'c'.repeat(64) }],
    ['effectiveHash', { effectiveHash: 'd'.repeat(64) }],
    ['controlEpoch', { grantFence: row.job.ownerRequest.controlEpoch + 1 }],
  ])('quarantines an outbox request whose operation %s binding changed', async (_field, mismatch) => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const operation = { id: row.job.operationId, commandId: row.job.ownerRequest.commandId,
      proposalRevision: row.job.ownerRequest.proposalRevision, recipeHash: row.job.ownerRequest.recipeHash,
      effectiveHash: row.job.ownerRequest.effectiveHash, grantFence: row.job.ownerRequest.controlEpoch, ...mismatch };
    const prisma = {
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ id: row.id, status: 'PUBLISHED', job: row.job })) },
      learningOperatorTask: { findUnique: vi.fn(async () => ({ ownerId: 'learner', currentOperationId: row.job.operationId, recoveryRevision: 2 })) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
      $transaction: vi.fn(async work => work({ aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany } } as never)),
    };
    const boundary = { resolveDispatch: vi.fn(async () => ({ kind: 'UNRESOLVED' })) };
    const service = new AgentJobOutboxService(prisma as never, {} as never, boundary as never) as any;

    await expect(service.handleJob(row.job, 'trace-recovery')).resolves.toBeUndefined();

    expect(boundary.resolveDispatch).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'FAILED', lastErrorCode: 'RECOVERY_COMMAND_BINDING_MISMATCH' }),
    }));
  });

  it('persists consumer failures as bounded AI outbox retries before acknowledging Kafka', async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const prisma = {
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ id: row.id, status: 'PUBLISHED', job: row.job })) },
      learningOperatorTask: { findUnique: vi.fn(async () => ({ ownerId: 'learner', currentOperationId: row.job.operationId, recoveryRevision: 2 })) },
      learningOperatorOperation: { findFirst: vi.fn(async () => ({ id: row.job.operationId,
        commandId: row.job.ownerRequest.commandId, proposalRevision: row.job.ownerRequest.proposalRevision,
        recipeHash: row.job.ownerRequest.recipeHash, effectiveHash: row.job.ownerRequest.effectiveHash,
        grantFence: row.job.ownerRequest.controlEpoch })) },
      $transaction: vi.fn(async work => work({ aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany } } as never)),
    };
    const boundary = { resolveDispatch: vi.fn(async () => { throw new Error('private Owner response must not be retained'); }) };
    const service = new AgentJobOutboxService(prisma as never, {} as never, boundary as never) as any;

    await expect(service.handleJob(row.job, 'trace-recovery')).resolves.toBeUndefined();

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { schemaVersion: 1, dedupeKey: row.dedupeKey, status: { in: ['PENDING', 'PROCESSING', 'PUBLISHED'] } },
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'OWNER_RECONCILIATION_FAILED' }),
    }));
    expect(JSON.stringify(updateMany.mock.calls)).not.toContain('private Owner response');
  });

  it('publishes the durable original-command locator with its stable event id', async () => {
    const send = vi.fn(async () => undefined);
    const prisma = { aiAgentJobOutbox: { updateMany: vi.fn(async () => ({ count: 1 })) } };
    const service = new AgentJobOutboxService(prisma as never, {} as never, {} as never) as any;
    service.producer = { send };

    await service.publishOne(row);

    expect(send).toHaveBeenCalledOnce();
    const message = send.mock.calls[0][0].messages[0];
    expect(message.key).toBe(row.job.taskId);
    expect(JSON.parse(message.value)).toMatchObject({ event_id: row.id, event_type: 'ai.agent.jobs.v1', data: row.job });
    expect(prisma.aiAgentJobOutbox.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { schemaVersion: 1, id: row.id, status: 'PROCESSING', claimToken: expect.any(String) },
      data: expect.objectContaining({ status: 'PUBLISHED', retryCount: { increment: 1 } }),
    }));
  });

  it('requeues Kafka publish failures with a safe reason and no payload details', async () => {
    const prisma = { aiAgentJobOutbox: { updateMany: vi.fn(async () => ({ count: 1 })) } };
    const service = new AgentJobOutboxService(prisma as never, {} as never, {} as never) as any;
    service.producer = { send: vi.fn(async () => { throw new Error('broker credentials must not persist'); }), disconnect: vi.fn(async () => {}) };

    await service.publishOne(row);

    expect(prisma.aiAgentJobOutbox.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { schemaVersion: 1, id: row.id, status: 'PROCESSING', claimToken: expect.any(String) },
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'KAFKA_PUBLISH_FAILED' }),
    }));
    expect(JSON.stringify(prisma.aiAgentJobOutbox.updateMany.mock.calls)).not.toContain('broker credentials');
  });

  it('quarantines exhausted delivery until an explicit user recheck requeues it', async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const send = vi.fn(async () => undefined);
    const service = new AgentJobOutboxService({ aiAgentJobOutbox: { updateMany } } as never, {} as never, {} as never) as any;
    service.producer = { send };

    await service.publishOne({ ...row, status: 'PUBLISHED', retryCount: AI_AGENT_JOBS_RETRY.retryChain.length + 1 });

    expect(send).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { schemaVersion: 1, id: row.id, status: 'PUBLISHED', retryCount: AI_AGENT_JOBS_RETRY.retryChain.length + 1 },
      data: expect.objectContaining({ status: 'FAILED', lastErrorCode: 'RECOVERY_RETRY_EXHAUSTED' }),
    }));

    const requeue = vi.fn(async () => ({ count: 1 }));
    await retryOwnerReconcile({ aiAgentJobOutbox: { updateMany: requeue } } as never, row.job, 'OWNER_EVIDENCE_UNRESOLVED', true);
    expect(requeue).toHaveBeenCalledWith(expect.objectContaining({
      where: { schemaVersion: 1, dedupeKey: row.dedupeKey, status: 'FAILED', lastErrorCode: 'RECOVERY_RETRY_EXHAUSTED' },
      data: expect.objectContaining({ status: 'PENDING', retryCount: 0, lastErrorCode: 'USER_REQUESTED_RECHECK' }),
    }));
  });

  it('backs off Owner reconciliation retries with capped exponential jitter', async () => {
    const before = Date.now();
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const findUnique = vi.fn(async () => ({ retryCount: 2 }));
    await retryOwnerReconcile({ aiAgentJobOutbox: { findUnique, updateMany } } as never, row.job, 'OWNER_EVIDENCE_UNRESOLVED');
    const retry = updateMany.mock.calls[0]?.[0].data.nextAttemptAt as Date;
    const delay = retry.getTime() - before;
    expect(findUnique).toHaveBeenCalledWith({ where: { dedupeKey: row.dedupeKey, schemaVersion: 1 }, select: { retryCount: true } });
    expect(delay).toBeGreaterThanOrEqual(20_000);
    expect(delay).toBeLessThanOrEqual(30_100);
  });

  it('restores the original Owner proof and completes the task only with matching receipt and readback', async () => {
    const task = { id: row.job.taskId, ownerId: 'learner', currentOperationId: row.job.operationId,
      recoveryRevision: 2, taskRevision: 3, status: 'PARTIAL', leaseToken: 4, workerSlot: null,
      leaseUntil: null, activeUsedMs: 0, payload: null };
    const operation: Record<string, any> = { id: row.job.operationId, taskId: row.job.taskId, ownerId: 'learner',
      commandId: '44444444-4444-4444-8444-444444444444', status: 'UNKNOWN', proof: null, receiptKey: null, planId: null, grantFence: 1 };
    const tx = {
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async ({ data }) => {
        Object.assign(task, data, { taskRevision: task.taskRevision + data.taskRevision.increment });
        return { count: 1 };
      }), update: vi.fn(async ({ data }) => Object.assign(task, data)) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn(async ({ data }) => Object.assign(operation, data)) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    const tasks = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never,
      { maxActiveMs: 120_000 } as never);
    const proofLocator = 'f'.repeat(64);
    const evidence = { receipt: { status: 'COMMITTED' as const, commandId: operation.commandId, ownerEpoch: 1, proofLocator,
      ack: { planId: '55555555-5555-4555-8555-555555555555', revision: 4, commandId: operation.commandId,
        replayed: true, ownerEpoch: 1, proofLocator } },
      readback: { kind: 'COMPLETE' as const, reason: 'OWNER_READBACK_VERIFIED', planId: '55555555-5555-4555-8555-555555555555',
        committedRevision: 4, currentRevision: 4 } };

    await expect(tasks.reconcileOwnerOperationJob(row.job, evidence)).resolves.toBe('VERIFIED');
    expect(operation).toMatchObject({ status: 'COMMITTED', proof: evidence.receipt.ack, receiptKey: proofLocator });
    expect(task).toMatchObject({ status: 'COMPLETED', outcome: evidence.readback });
    expect(tx.aiAgentJobOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'COMPLETED' }),
    }));
  });

  it('stores a verified no-effect fence as PARTIAL and keeps the same command explicitly recoverable', async () => {
    const task = { id: row.job.taskId, ownerId: 'learner', currentOperationId: row.job.operationId,
      recoveryRevision: 2, taskRevision: 3, status: 'APPLY_QUEUED', leaseToken: 4, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 30_000), heartbeatAt: new Date(), segmentStartedAt: null,
      activeUsedMs: 0, payload: null, controls: { ownerControlEpoch: 3 } };
    const targetPlanId = '55555555-5555-4555-8555-555555555555';
    const operation = { id: row.job.operationId, taskId: row.job.taskId, ownerId: task.ownerId,
      commandId: row.job.ownerRequest.commandId, proposalRevision: row.job.ownerRequest.proposalRevision,
      recipeHash: row.job.ownerRequest.recipeHash, effectiveHash: row.job.ownerRequest.effectiveHash,
      status: 'APPLYING', proof: null, receiptKey: null, planId: targetPlanId };
    const tx = {
      $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async ({ data }) => {
        Object.assign(task, data, { taskRevision: task.taskRevision + data.taskRevision.increment,
          leaseToken: task.leaseToken + data.leaseToken.increment }); return { count: 1 };
      }) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), updateMany: vi.fn(async ({ data }) => {
        Object.assign(operation, data); return { count: 1 };
      }) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    const tasks = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never,
      { maxActiveMs: 120_000 } as never);
    const resolution = { kind: 'NO_EFFECT_FENCED' as const, taskId: row.job.taskId,
      commandId: row.job.ownerRequest.commandId, expectedWriterPermit: row.job.ownerRequest.writerPermit,
      fencedThrough: { writerGeneration: 2, leaseToken: 4 } };

    await expect(tasks.recordOwnerNoEffectFence(row.job, resolution)).resolves.toBe('FENCED');

    expect(operation).toMatchObject({ status: 'CONFIRMED', proof: null, receiptKey: null, planId: targetPlanId });
    expect(task).toMatchObject({ status: 'PARTIAL', taskRevision: 4, leaseToken: 5, workerSlot: null,
      leaseUntil: null, outcome: resolution });
    expect(tx.aiAgentJobOutbox.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'COMPLETED' }),
    }));
  });

  it('safe-stops on unknown Owner evidence and retries readback without replaying a write', async () => {
    const task = { id: row.job.taskId, ownerId: 'learner', currentOperationId: row.job.operationId,
      recoveryRevision: 2, taskRevision: 3, status: 'APPLY_QUEUED', leaseToken: 4, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 30_000), activeUsedMs: 0, payload: null };
    const operation = { id: row.job.operationId, taskId: row.job.taskId, ownerId: 'learner',
      commandId: '44444444-4444-4444-8444-444444444444', status: 'APPLYING', proof: null };
    const tx = {
      $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async ({ data }) => {
        Object.assign(task, data, { taskRevision: task.taskRevision + data.taskRevision.increment,
          leaseToken: task.leaseToken + (data.leaseToken?.increment ?? 0) }); return { count: 1 };
      }), update: vi.fn(async ({ data }) => Object.assign(task, data)) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    const tasks = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {} as never);

    await expect(tasks.reconcileOwnerOperationJob(row.job, { receipt: { status: 'UNKNOWN', commandId: operation.commandId },
      readback: { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' } })).resolves.toBe('UNRESOLVED');
    expect(task).toMatchObject({ status: 'PARTIAL', workerSlot: null, leaseUntil: null, leaseToken: 5 });
    expect(operation).toMatchObject({ status: 'APPLYING', proof: null });
    expect(tx.aiAgentJobOutbox.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'OWNER_EVIDENCE_UNRESOLVED' }),
    }));
  });

  it('quarantines a committed receipt whose owner epoch differs from the original grant', async () => {
    const task = { id: row.job.taskId, ownerId: 'learner', currentOperationId: row.job.operationId,
      recoveryRevision: 2, taskRevision: 3, status: 'PARTIAL', leaseToken: 4, workerSlot: null, leaseUntil: null };
    const operation: Record<string, any> = { id: row.job.operationId, taskId: row.job.taskId, ownerId: task.ownerId,
      commandId: '44444444-4444-4444-8444-444444444444', grantFence: 2, status: 'UNKNOWN', proof: null };
    const tx = {
      $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async ({ data }) => {
        Object.assign(task, data, { taskRevision: task.taskRevision + data.taskRevision.increment }); return { count: 1 };
      }), update: vi.fn(async ({ data }) => Object.assign(task, data)) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn(async ({ data }) => Object.assign(operation, data)) },
      aiAgentJobOutbox: { updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    const tasks = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {} as never);
    const proofLocator = 'f'.repeat(64);

    await expect(tasks.reconcileOwnerOperationJob(row.job, { receipt: { status: 'COMMITTED', commandId: operation.commandId,
      ownerEpoch: 1, proofLocator, ack: { planId: '55555555-5555-4555-8555-555555555555', revision: 4,
        commandId: operation.commandId, replayed: true, ownerEpoch: 1, proofLocator } },
      readback: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId: '55555555-5555-4555-8555-555555555555',
        committedRevision: 4, currentRevision: 4 } })).resolves.toBe('QUARANTINED');
    expect(operation).toMatchObject({ status: 'UNKNOWN', proof: null });
    expect(task).toMatchObject({ status: 'PARTIAL' });
    expect(tx.aiAgentJobOutbox.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'FAILED', lastErrorCode: 'RECOVERY_INTEGRITY_FAILURE' }),
    }));
  });
});

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI owner recovery outbox database', () => {
  it('rolls back, deduplicates concurrent enqueue, and completes the same durable obligation', async () => {
    const prisma = new PrismaService();
    const taskId = randomUUID();
    const operationId = randomUUID();
    const job = { kind: 'RECONCILE_OWNER' as const, taskId, operationId, recoveryRevision: 2,
      ownerRequest: { taskId, operationId, commandId: randomUUID(), proposalRevision: 1,
        recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), controlEpoch: 1,
        writerPermit: { taskId, writerGeneration: 1, leaseToken: 1, permitId: randomUUID(),
          expiresAt: new Date(Date.now() + 60_000).toISOString() } } };
    const dedupeKey = ownerReconcileDedupeKey(job.taskId, job.operationId, job.recoveryRevision);
    try {
      await expect(prisma.$transaction(async tx => {
        await enqueueOwnerReconcile(tx, { ...job, traceId: 'database-fixture' });
        throw new Error('rollback fixture');
      })).rejects.toThrow('rollback fixture');
      expect(await prisma.aiAgentJobOutbox.findUnique({ where: { dedupeKey } })).toBeNull();

      await Promise.all([1, 2].map(() => prisma.$transaction(tx =>
        enqueueOwnerReconcile(tx, { ...job, traceId: 'database-fixture' }))));
      expect(await prisma.aiAgentJobOutbox.count({ where: { dedupeKey } })).toBe(1);
      await prisma.$transaction(tx => completeOwnerReconcile(tx, job));
      expect(await prisma.aiAgentJobOutbox.findUnique({ where: { dedupeKey } })).toMatchObject({
        status: 'COMPLETED', job,
      });
    } finally {
      await prisma.aiAgentJobOutbox.deleteMany({ where: { dedupeKey } });
      await prisma.$disconnect();
    }
  });
});
