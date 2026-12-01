import { describe, expect, it, vi } from 'vitest';
import type { OwnerPrepareRequest } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { OperatorRunnerService } from '../../src/learning-operator/operator-runner.service.js';
import { OwnerDispatchNotStartedError, RemoteOperatorWriteBoundary } from '../../src/learning-operator/remote-operator-write.boundary.js';

describe('Operator append preparation', () => {
  it('reconciles the original Owner receipt and readback without executing again', async () => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const ack = { commandId, planId: '11111111-1111-4111-8111-111111111111', revision: 2,
      ownerEpoch: 1, proofLocator: 'f'.repeat(64), replayed: true };
    const owner = { receipt: vi.fn(async () => ({ status: 'COMMITTED' as const, commandId, ownerEpoch: 1,
      proofLocator: ack.proofLocator, ack })), readback: vi.fn(async () => ({ kind: 'COMPLETE' as const,
      reason: 'OWNER_READBACK_VERIFIED', planId: ack.planId, committedRevision: 2, currentRevision: 2 })), execute: vi.fn() };
    const prisma: any = { learningOperatorOperation: { findFirst: vi.fn(async () => ({ id: operationId, commandId })) } };
    const boundary = new RemoteOperatorWriteBoundary(prisma, owner as any);
    const actor = { userId: 'learner', userRole: 'learner', traceId: 'trace-recovery' };

    await expect(boundary.reconcile(actor, taskId, operationId)).resolves.toMatchObject({
      receipt: { status: 'COMMITTED', commandId, ack }, readback: { kind: 'COMPLETE', planId: ack.planId },
    });
    expect(owner.receipt).toHaveBeenCalledWith(taskId, commandId, { traceId: actor.traceId });
    expect(owner.execute).not.toHaveBeenCalled();
  });

  it('preserves a committed receipt when readback is temporarily unavailable', async () => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const ack = { commandId, planId: '11111111-1111-4111-8111-111111111111', revision: 2,
      ownerEpoch: 1, proofLocator: 'f'.repeat(64), replayed: true };
    const owner = { receipt: vi.fn(async () => ({ status: 'COMMITTED' as const, commandId, ownerEpoch: 1,
      proofLocator: ack.proofLocator, ack })), readback: vi.fn(async () => { throw new Error('internal endpoint'); }), execute: vi.fn() };
    const boundary = new RemoteOperatorWriteBoundary({ learningOperatorOperation: {
      findFirst: vi.fn(async () => ({ id: operationId, commandId })),
    } } as any, owner as any);

    await expect(boundary.reconcile({ userId: 'learner', userRole: 'learner', traceId: 'trace-recovery' }, taskId, operationId))
      .resolves.toMatchObject({ receipt: { status: 'COMMITTED', ack }, readback: { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' } });
    expect(owner.execute).not.toHaveBeenCalled();
  });

  it.each(['PRE_DISPATCH_DB_FAILED', 'OWNER_ACTIVATION_FAILED', 'OWNER_ACK_LOST', 'RESULT_PERSIST_FAILED', 'LEASE_LOST_BEFORE_OWNER', 'LEASE_LOST_AFTER_OWNER_ACK'])('keeps %s recoverable under the original command without another write', async failure => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const task = { id: taskId, ownerId: 'learner', currentOperationId: operationId, status: 'APPLY_QUEUED',
      leaseToken: 1, workerSlot: 1, writerGeneration: 1, leaseUntil: new Date(Date.now() + 60_000),
      expiresAt: new Date(Date.now() + 60_000), recoveryRevision: 1, controls: { ownerControlEpoch: 1 } };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, status: 'CONFIRMED',
      commandId: '44444444-4444-4444-8444-444444444444', proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) };
    const prisma: any = { $queryRaw: vi.fn(), aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      learningOperatorTask: { findFirst: vi.fn(async () => task), findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => Object.assign(task, data)) },
      aiAgentJobOutbox: { upsert: vi.fn(async ({ create }) => create), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn(async ({ data }) => {
        if (failure === 'RESULT_PERSIST_FAILED' && data.status === 'COMMITTED') throw new Error('persistence unavailable');
        return Object.assign(operation, data);
      }),
        updateMany: vi.fn(async ({ where, data }) => {
          if (where.status && operation.status !== where.status) return { count: 0 };
          const taskWhere = where.task?.is ?? where.task;
          if (taskWhere && Object.entries(taskWhere).some(([key, value]) => task[key] !== value)) return { count: 0 };
          if (failure === 'RESULT_PERSIST_FAILED' && data.status === 'COMMITTED') throw new Error('persistence unavailable');
          Object.assign(operation, data);
          return { count: 1 };
        }) } };
    let transactionCount = 0;
    prisma.$transaction = vi.fn(async run => {
      if (failure === 'PRE_DISPATCH_DB_FAILED') throw new Error('database unavailable before dispatch');
      const result = await run(prisma);
      transactionCount += 1;
      if (failure === 'LEASE_LOST_BEFORE_OWNER' && transactionCount === 1) {
        task.leaseToken = 2;
        task.workerSlot = 2;
      }
      return result;
    });
    let dispatchedState: string | undefined;
    const permit = { taskId, writerGeneration: 1, leaseToken: 1, permitId: '55555555-5555-4555-8555-555555555555',
      expiresAt: new Date(Date.now() + 20_000).toISOString() };
    const owner = {
      activateWriter: vi.fn(async (input: any) => {
        if (failure === 'OWNER_ACTIVATION_FAILED') throw new Error('activation unavailable');
        return { ...permit, taskId: input.taskId, writerGeneration: input.writerGeneration,
          leaseToken: input.leaseToken, permitId: input.permitId, status: 'ACTIVE' as const, requestId: input.requestId, replayed: false };
      }),
      renewWriter: vi.fn(async (input: any) => ({ ...permit, taskId: input.taskId, writerGeneration: input.writerGeneration,
        leaseToken: input.leaseToken, permitId: input.permitId, status: 'ACTIVE' as const, requestId: input.requestId, replayed: false })),
      revokeWriter: vi.fn(async (input: any) => ({ ...permit, taskId: input.taskId, writerGeneration: input.writerGeneration,
        leaseToken: input.leaseToken, permitId: input.permitId, status: 'REVOKED' as const, requestId: input.requestId, replayed: false })),
      execute: vi.fn(async () => {
      expect(prisma.aiAgentJobOutbox.upsert).toHaveBeenCalledTimes(1);
      dispatchedState = operation.status;
      if (failure === 'OWNER_ACK_LOST') throw new Error('lost acknowledgement');
      if (failure === 'LEASE_LOST_AFTER_OWNER_ACK') {
        task.leaseToken = 2;
        task.workerSlot = 2;
      }
      return { commandId: operation.commandId, planId: '11111111-1111-4111-8111-111111111111', proofLocator: 'f'.repeat(64) };
    }),
      readback: vi.fn(async () => ({ kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
        planId: '11111111-1111-4111-8111-111111111111', committedRevision: 2, currentRevision: 2 })) };
    const boundary = new RemoteOperatorWriteBoundary(prisma, owner as any);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'technical-fixture' };
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const execution = boundary.execute(actor, taskId, operationId, lease as any);
    if (failure === 'PRE_DISPATCH_DB_FAILED') {
      await expect(execution).rejects.toBeInstanceOf(OwnerDispatchNotStartedError);
      expect(owner.execute).not.toHaveBeenCalled();
      expect(operation.status).toBe('CONFIRMED');
      prisma.$transaction.mockImplementation(async run => run(prisma));
      await boundary.execute(actor, taskId, operationId, lease as any);
      expect(owner.execute).toHaveBeenCalledTimes(1);
      expect(operation.status).toBe('COMMITTED');
      return;
    }
    if (failure === 'OWNER_ACTIVATION_FAILED') {
      await expect(execution).rejects.toBeInstanceOf(OwnerDispatchNotStartedError);
      expect(owner.activateWriter).toHaveBeenCalledOnce();
      expect(owner.execute).not.toHaveBeenCalled();
      expect(operation.status).toBe('APPLYING');
      expect(prisma.learningOperatorOperation.updateMany.mock.calls.some(([input]: [any]) => input.data.status === 'CONFIRMED')).toBe(false);
      expect(prisma.aiAgentJobOutbox.updateMany).not.toHaveBeenCalled();
      return;
    }
    if (failure === 'LEASE_LOST_BEFORE_OWNER') {
      await expect(execution).rejects.toBeInstanceOf(OwnerDispatchNotStartedError);
      expect(owner.execute).not.toHaveBeenCalled();
      expect(operation.status).toBe('APPLYING');
      return;
    }
    if (failure === 'LEASE_LOST_AFTER_OWNER_ACK') {
      await expect(execution).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
      expect(owner.execute).toHaveBeenCalledOnce();
      expect(prisma.learningOperatorOperation.update).not.toHaveBeenCalled();
      expect(operation).toMatchObject({ status: 'APPLYING' });
      expect(prisma.learningOperatorOperation.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
        where: expect.objectContaining({ task: expect.objectContaining({ leaseToken: 1, writerGeneration: 1, currentOperationId: operationId }) }),
      }));
      return;
    }
    await expect(execution).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(dispatchedState).toBe('APPLYING');
    expect(operation.status).toBe('UNKNOWN');
    expect(prisma.aiAgentJobOutbox.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({
      dedupeKey: `owner-reconcile:${taskId}:${operationId}:2`,
      job: expect.objectContaining({ kind: 'RECONCILE_OWNER', taskId, operationId, recoveryRevision: 2,
        ownerRequest: expect.objectContaining({ taskId, operationId, commandId: operation.commandId,
          writerPermit: expect.objectContaining({ permitId: expect.any(String), writerGeneration: 1, leaseToken: 1 }) }) }),
    }) }));
    await expect(boundary.verify(actor, taskId, operationId)).resolves.toMatchObject({ kind: 'COMPLETE' });
    expect(owner.execute).toHaveBeenCalledTimes(1);
  });

  it('does not let a stale lease revoke or clear the replacement writer permit', async () => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    const operationA = '33333333-3333-4333-8333-333333333331';
    const operationB = '33333333-3333-4333-8333-333333333332';
    const commandA = '44444444-4444-4444-8444-444444444441';
    const commandB = '44444444-4444-4444-8444-444444444442';
    const actor = { userId: 'learner', userRole: 'learner', traceId: 'takeover-test' };
    const leaseA = { taskId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const leaseB = { taskId, ownerId: actor.userId, leaseToken: 2, workerSlot: 2, writerGeneration: 2 };
    const task: any = { id: taskId, ownerId: actor.userId, currentOperationId: operationA, status: 'APPLY_QUEUED',
      leaseToken: 1, workerSlot: 1, writerGeneration: 1, leaseUntil: new Date(Date.now() + 60_000),
      expiresAt: new Date(Date.now() + 60_000), recoveryRevision: 0, controls: { ownerControlEpoch: 1 } };
    const operations: Record<string, any> = {
      [operationA]: { id: operationA, taskId, ownerId: actor.userId, status: 'CONFIRMED', commandId: commandA,
        proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) },
      [operationB]: { id: operationB, taskId, ownerId: actor.userId, status: 'CONFIRMED', commandId: commandB,
        proposalRevision: 1, recipeHash: 'c'.repeat(64), effectiveHash: 'd'.repeat(64) },
    };
    let startA!: () => void;
    let startB!: () => void;
    let rejectA!: (error: Error) => void;
    let resolveB!: (ack: any) => void;
    const startedA = new Promise<void>(resolve => { startA = resolve; });
    const startedB = new Promise<void>(resolve => { startB = resolve; });
    const resultA = new Promise<any>((_resolve, reject) => { rejectA = reject; });
    const resultB = new Promise<any>(resolve => { resolveB = resolve; });
    const owner = {
      activateWriter: vi.fn(async (input: any) => ({ ...input, status: 'ACTIVE', expiresAt: input.leaseExpiresAt, replayed: false })),
      execute: vi.fn((request: any) => {
        if (request.writerPermit.writerGeneration === 1) { startA(); return resultA; }
        startB(); return resultB;
      }),
      revokeWriter: vi.fn(async (input: any) => ({ ...input, status: 'REVOKED', expiresAt: new Date(Date.now() + 60_000).toISOString(), replayed: false })),
      renewWriter: vi.fn(async (input: any) => ({ ...input, status: 'ACTIVE', expiresAt: input.leaseExpiresAt, replayed: false })),
    };
    const prisma: any = {
      learningOperatorTask: {
        findFirst: vi.fn(async () => task), findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => Object.assign(task, data)),
      },
      learningOperatorOperation: {
        findFirst: vi.fn(async ({ where }: any) => operations[where.id] ?? null),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const operation = operations[where.id];
          const taskBinding = where.task;
          if (!operation || where.status && operation.status !== where.status || taskBinding
            && Object.entries(taskBinding).some(([key, value]) => task[key] !== value)) return { count: 0 };
          Object.assign(operation, data);
          return { count: 1 };
        }),
      },
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: task.writerGeneration, state: 'ACTIVE' })) },
      aiAgentJobOutbox: { upsert: vi.fn(async ({ create }) => create), updateMany: vi.fn(async () => ({ count: 1 })) },
      $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [task]),
    };
    prisma.$transaction = vi.fn(async (run: any) => run(prisma));
    const boundary = new RemoteOperatorWriteBoundary(prisma, owner as any);

    const executionA = boundary.execute(actor, taskId, operationA, leaseA as any);
    await startedA;
    Object.assign(task, { currentOperationId: operationB, leaseToken: 2, workerSlot: 2, writerGeneration: 2 });
    const executionB = boundary.execute(actor, taskId, operationB, leaseB as any);
    await startedB;

    rejectA(new Error('old worker lost its acknowledgement'));
    await expect(executionA).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(owner.revokeWriter).toHaveBeenCalledWith(expect.objectContaining({ writerGeneration: 1, leaseToken: 1 }), { traceId: actor.traceId });
    expect(owner.revokeWriter).not.toHaveBeenCalledWith(expect.objectContaining({ writerGeneration: 2, leaseToken: 2 }), { traceId: actor.traceId });

    await boundary.renewWriter(actor, leaseB as any);
    expect(owner.renewWriter).toHaveBeenCalledWith(expect.objectContaining({ writerGeneration: 2, leaseToken: 2 }), { traceId: actor.traceId });
    resolveB({ commandId: commandB, planId: '11111111-1111-4111-8111-111111111111', proofLocator: 'f'.repeat(64) });
    await executionB;
  });

  it('prepares a delta for the exact target revision without executing a native write or another model decision', async () => {
    const append = { planId: '11111111-1111-4111-8111-111111111111', expectedRevision: 7, skillRoadmapId: 'roadmap.docker' };
    const task = { id: '22222222-2222-4222-8222-222222222222', ownerId: 'learner', kind: 'GOAL_TO_SKILLS',
      payload: { goal: 'Thêm Docker', append }, controls: { ownerControlEpoch: 3 },
      leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), status: 'RUNNING' };
    const prepared = { operationId: '33333333-3333-4333-8333-333333333333', proposalRevision: 1,
      commandId: '44444444-4444-4444-8444-444444444444', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
      sourceFingerprint: 'c'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      preview: { kind: 'ADD_SKILL', planId: append.planId, title: 'Backend', revision: 7,
        skillRoadmapId: append.skillRoadmapId, skillTitle: 'Docker', addedItems: [{ itemId: 'docker.basics', title: 'Docker', groupTitle: 'Containers' }], skippedExistingCount: 0 } };
    const tx = { $queryRaw: vi.fn(async () => [task]), learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn() },
      learningOperatorOperation: { create: vi.fn(async (args) => ({ id: prepared.operationId, ...args.data })) } };
    const tasks = { prisma: { $transaction: vi.fn(async (run) => run(tx)), learningOperatorOperation: { count: vi.fn(async () => 0) } }, updateLease: vi.fn() };
    const owner = { prepare: vi.fn(async (request: OwnerPrepareRequest) => ({ ...prepared,
      taskId: request.taskId, operationId: request.operationId, controlEpoch: request.expectedControlEpoch,
      commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe),
    })), execute: vi.fn() };
    const provider = { decide: vi.fn() };
    const runner = new OperatorRunnerService(tasks as any, {} as any, provider as any, {} as any, owner as any, async () => {});
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'technical-fixture' };
    const lease = { taskId: task.id, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1 };
    await (runner as any).prepareAppend(actor, task, lease);
    expect(owner.prepare).toHaveBeenCalledWith(expect.objectContaining({ expectedControlEpoch: 3,
      recipe: expect.objectContaining({ mode: 'ADD_SKILL', ...append }) }), { traceId: actor.traceId });
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, { checkpoint: expect.objectContaining({
      pendingOwnerPrepare: expect.objectContaining({ request: owner.prepare.mock.calls[0]?.[0], requestHash: expect.any(String) }),
    }) });
    expect(tasks.updateLease.mock.invocationCallOrder[0]).toBeLessThan(owner.prepare.mock.invocationCallOrder[0]!);
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      planId: append.planId, projection: expect.objectContaining({ append: prepared.preview }),
    }) }));
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'WAITING_CONFIRMATION' }), true);
    expect(owner.execute).not.toHaveBeenCalled();
    expect(provider.decide).not.toHaveBeenCalled();
  });
});
