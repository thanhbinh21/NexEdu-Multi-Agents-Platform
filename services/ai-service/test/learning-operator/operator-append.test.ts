import { describe, expect, it, vi } from 'vitest';
import { OperatorRunnerService } from '../../src/learning-operator/operator-runner.service.js';
import { OwnerDispatchNotStartedError, RemoteOperatorWriteBoundary } from '../../src/learning-operator/remote-operator-write.boundary.js';

describe('Operator append preparation', () => {
  it.each(['PRE_DISPATCH_DB_FAILED', 'OWNER_ACK_LOST', 'RESULT_PERSIST_FAILED'])('keeps %s recoverable under the original command without another write', async failure => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const task = { id: taskId, ownerId: 'learner', currentOperationId: operationId, status: 'APPLY_QUEUED',
      leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), controls: { ownerControlEpoch: 1 } };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, status: 'CONFIRMED',
      commandId: '44444444-4444-4444-8444-444444444444', proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) };
    const prisma: any = { $queryRaw: vi.fn(), learningOperatorTask: { findFirst: vi.fn(async () => task), findUnique: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn(async ({ data }) => {
        if (failure === 'RESULT_PERSIST_FAILED' && data.status === 'COMMITTED') throw new Error('persistence unavailable');
        return Object.assign(operation, data);
      }),
        updateMany: vi.fn(async ({ data }) => { Object.assign(operation, data); return { count: 1 }; }) } };
    prisma.$transaction = vi.fn(async run => {
      if (failure === 'PRE_DISPATCH_DB_FAILED') throw new Error('database unavailable before dispatch');
      return run(prisma);
    });
    let dispatchedState: string | undefined;
    const owner = { execute: vi.fn(async () => {
      dispatchedState = operation.status;
      if (failure === 'OWNER_ACK_LOST') throw new Error('lost acknowledgement');
      return { commandId: operation.commandId, planId: '11111111-1111-4111-8111-111111111111', proofLocator: 'f'.repeat(64) };
    }),
      readback: vi.fn(async () => ({ kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
        planId: '11111111-1111-4111-8111-111111111111', committedRevision: 2, currentRevision: 2 })) };
    const boundary = new RemoteOperatorWriteBoundary(prisma, owner as any);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'technical-fixture' };
    const execution = boundary.execute(actor, taskId, operationId, { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1 } as any);
    if (failure === 'PRE_DISPATCH_DB_FAILED') {
      await expect(execution).rejects.toBeInstanceOf(OwnerDispatchNotStartedError);
      expect(owner.execute).not.toHaveBeenCalled();
      expect(operation.status).toBe('CONFIRMED');
      prisma.$transaction.mockImplementation(async run => run(prisma));
      await boundary.execute(actor, taskId, operationId, { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1 } as any);
      expect(owner.execute).toHaveBeenCalledTimes(1);
      expect(operation.status).toBe('COMMITTED');
      return;
    }
    await expect(execution).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(dispatchedState).toBe('APPLYING');
    expect(operation.status).toBe('UNKNOWN');
    await expect(boundary.verify(actor, taskId, operationId)).resolves.toMatchObject({ kind: 'COMPLETE' });
    expect(owner.execute).toHaveBeenCalledTimes(1);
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
    const owner = { prepare: vi.fn(async () => prepared), execute: vi.fn() };
    const provider = { decide: vi.fn() };
    const runner = new OperatorRunnerService(tasks as any, {} as any, provider as any, {} as any, owner as any, async () => {});
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'technical-fixture' };
    const lease = { taskId: task.id, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1 };
    await (runner as any).prepareAppend(actor, task, lease);
    expect(owner.prepare).toHaveBeenCalledWith(expect.objectContaining({ expectedControlEpoch: 3,
      recipe: expect.objectContaining({ mode: 'ADD_SKILL', ...append }) }), { traceId: actor.traceId });
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      planId: append.planId, projection: expect.objectContaining({ append: prepared.preview }),
    }) }));
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'WAITING_CONFIRMATION' }), true);
    expect(owner.execute).not.toHaveBeenCalled();
    expect(provider.decide).not.toHaveBeenCalled();
  });
});
