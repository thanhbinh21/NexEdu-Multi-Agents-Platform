import { describe, expect, it, vi } from 'vitest';
import { operatorError, operatorRequestHash, maskOperatorGoal, OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../../src/learning-operator/operator-runner.service.js';
import { operatorTaskView } from '../../src/learning-operator/operator-task-view.js';

describe('AI Operator task helpers', () => {
  it('uses the shared canonical hash and keeps safe error codes stable', () => {
    expect(operatorRequestHash({ b: 2, a: 1 })).toBe('43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777');
    expect(operatorError('UNKNOWN_OUTCOME').code).toBe('UNKNOWN_OUTCOME');
    expect(operatorError('UNKNOWN_OUTCOME').statusCode).toBe(409);
  });

  it('masks sensitive goal text before it enters persisted operator summaries', () => {
    expect(maskOperatorGoal('use email person@example.com with api_key=superSecret')).toBe('use email [email] with [credential]');
  });

  it('fails closed before persistence when the Learning owner admission task id does not match the actor/request pair', async () => {
    const transaction = vi.fn();
    const service = new OperatorTaskService({ $transaction: transaction } as never, {} as never);
    const input = { requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21', kind: 'GOAL_TO_SKILLS', goal: 'Learn TypeScript',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };

    await expect(service.start({ userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-1' }, input,
      undefined, { taskId: '11111111-1111-4111-8111-111111111111', requestId: input.requestId, status: 'QUEUED',
        controlEpoch: 1, expiresAt: '2026-10-30T12:00:00.000Z', replayed: false }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('persists the owner fence epoch with accepted proposal feedback and requires its matching invalidation ack', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision: 1, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: operationId,
      controls: { ownerControlEpoch: 4 }, payload: { goal: 'Learn SQL', messages: [] }, checkpoint: { observations: [] },
      decisionCount: 1, toolCount: 1, reservedUsdMicros: 0n, actualUsdMicros: 0n };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: 'DRAFT',
      payload: { title: 'SQL', skills: [] }, projection: {} };
    let persisted: Record<string, unknown> | undefined;
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => { persisted = data; return { ...task, ...data }; }) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn(async () => operation), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId, expectedTaskRevision: 1, text: 'Use a shorter title' };
    const invalidation = { taskId, requestId, expectedTaskRevision: 1, operationId, proposalRevision: 1, action: 'FEEDBACK', controlEpoch: 4 };
    const ownerAck = { taskId, requestId, action: 'FEEDBACK', status: 'INVALIDATED', expectedTaskRevision: 1, controlEpoch: 5, replayed: false };

    await expect(service.control(actor, taskId, requestId, input, 'message')).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(tx.learningOperatorTask.update).not.toHaveBeenCalled();
    await service.control(actor, taskId, requestId, input, 'message', ownerAck, invalidation);
    expect(persisted?.controls).toMatchObject({ ownerControlEpoch: 5, [requestId]: { hash: expect.any(String) } });
    expect(tx.learningOperatorOperation.update).toHaveBeenCalledWith({ where: { id: operationId }, data: { status: 'REJECTED' } });
  });

  it('reconciles a cancel that wins at the owner after AI accepted the matching confirmation', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision: 2, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'APPLY_QUEUED', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: operationId, controls: { ownerControlEpoch: 4 },
      payload: { goal: 'Learn SQL', messages: [] }, checkpoint: { observations: [] }, decisionCount: 1, toolCount: 1,
      reservedUsdMicros: 0n, actualUsdMicros: 0n };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: 'CONFIRMED', payload: {}, projection: {} };
    let persisted: Record<string, unknown> | undefined;
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => { persisted = data; return { ...task, ...data }; }) },
      learningOperatorOperation: { findUnique: vi.fn(async () => operation), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId, expectedTaskRevision: 1 };
    const invalidation = { taskId, requestId, expectedTaskRevision: 1, action: 'CANCEL', controlEpoch: 4 };
    const ownerAck = { taskId, requestId, action: 'CANCEL', status: 'CANCELLED', expectedTaskRevision: 1, controlEpoch: 5, replayed: false };

    await service.control(actor, taskId, requestId, input, 'cancel', ownerAck, invalidation);

    expect(persisted).toMatchObject({ status: 'CANCELLED', controls: { ownerControlEpoch: 5, __cancel: { hash: expect.any(String), requestId } } });
    expect(tx.learningOperatorOperation.updateMany).toHaveBeenCalledWith({
      where: { id: operationId, status: { not: 'COMMITTED' } }, data: { status: 'REVOKED' },
    });
  });

  it.each([
    { operationStatus: 'APPLYING', ackStatus: 'COMMITTED', controlEpoch: 4 },
    { operationStatus: 'APPLYING', ackStatus: 'INVALIDATED', controlEpoch: 5 },
    { operationStatus: 'UNKNOWN', ackStatus: 'INVALIDATED', controlEpoch: 5 },
  ] as const)('keeps an owner $ackStatus $operationStatus write recoverable after cancellation', async ({ operationStatus, ackStatus, controlEpoch }) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const recoveryRequestId = '44444444-4444-4444-8444-444444444444';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 2, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'APPLY_QUEUED', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: operationId, controls: { ownerControlEpoch: 4 },
      payload: { goal: 'Learn SQL', messages: [] }, checkpoint: { observations: [] }, decisionCount: 1, toolCount: 1,
      reservedUsdMicros: 0n, actualUsdMicros: 0n, leaseToken: 2, workerSlot: 1 };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: operationStatus,
      commandId: '55555555-5555-4555-8555-555555555555', payload: {}, projection: {} };
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => {
          Object.assign(task, data, {
            ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}),
            ...(data.leaseToken?.increment ? { leaseToken: task.leaseToken + data.leaseToken.increment } : {}),
          });
          return task;
        }),
      },
      learningOperatorOperation: {
        findUnique: vi.fn(async () => operation),
        findFirst: vi.fn(async () => operation),
        update: vi.fn(async ({ data }) => { Object.assign(operation, data); return operation; }),
        updateMany: vi.fn(async ({ where, data }) => {
          if (where.status?.not && operation.status === where.status.not) return { count: 0 };
          Object.assign(operation, data);
          return { count: 1 };
        }),
      },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({
      $transaction: vi.fn(async work => work(tx as never)),
      learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
    } as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId, expectedTaskRevision: 2 };
    const invalidation = { taskId, requestId, expectedTaskRevision: 2, action: 'CANCEL', controlEpoch: 4 };
    const ownerAck = { taskId, requestId, action: 'CANCEL', status: ackStatus, expectedTaskRevision: 2, controlEpoch, replayed: false };

    await service.control(actor, taskId, requestId, input, 'cancel', ownerAck, invalidation);

    expect(task).toMatchObject({ status: 'PARTIAL', currentOperationId: operationId, outcome: { status: 'APPLIED_UNVERIFIED' } });
    expect(operation.status).toBe(operationStatus);

    const readback = vi.fn(async () => ({ kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
      planId: '66666666-6666-4666-8666-666666666666', committedRevision: 3, currentRevision: 3 }));
    await service.recover(actor, taskId, { requestId: recoveryRequestId, expectedTaskRevision: task.taskRevision }, readback);
    expect(readback).toHaveBeenCalledWith(operationId);
    expect(operation.status).toBe('COMMITTED');
    expect(task.status).toBe('COMPLETED');
  });

  it('projects an archive as the desired ARCHIVED state while keeping the owner preview ACTIVE', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceTaskId = '22222222-2222-4222-8222-222222222222';
    const sourceOperationId = '33333333-3333-4333-8333-333333333333';
    const operationId = '44444444-4444-4444-8444-444444444444';
    const ownerId = 'learner-1';
    const task = { id: taskId, ownerId, taskRevision: 1, writerGeneration: 2, kind: 'ARCHIVE_CREATED_PLAN', status: 'RUNNING',
      executionMode: 'OPERATOR', leaseToken: 7, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000),
      expiresAt: new Date(Date.now() + 60_000), payload: { sourceTaskId }, controls: { ownerControlEpoch: 3 } };
    const source = { id: sourceTaskId, currentOperationId: sourceOperationId };
    const original = { id: sourceOperationId, receiptKey: 'receipt-1', status: 'COMMITTED', kind: 'GOAL_TO_SKILLS', commandId: 'command-1' };
    const ownerPreview = { kind: 'ARCHIVE', planId: '55555555-5555-4555-8555-555555555555', title: 'My roadmap', revision: 9,
      status: 'ACTIVE', changesSinceCreate: { documentChanged: false, localStateChanged: false,
        learningProgressChanged: false, titleChanged: false } };
    const tx = {
      $queryRaw: vi.fn(async () => []),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => ({ ...task, ...data })) },
      learningOperatorOperation: { create: vi.fn(async ({ data }) => data) },
    };
    const prisma = {
      learningOperatorOperation: { findUnique: vi.fn(async () => original), create: tx.learningOperatorOperation.create },
      $transaction: vi.fn(async work => work(tx as never)),
    };
    const tasks = { prisma, get: vi.fn(async () => source), updateLease: vi.fn(async () => task) };
    const owner = {
      receipt: vi.fn(async () => ({ status: 'COMMITTED', ack: { planId: ownerPreview.planId, revision: 9 } })),
      prepare: vi.fn(async () => ({ operationId, commandId: 'command-2', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
        sourceFingerprint: 'c'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: ownerPreview })),
    };
    const runner = new OperatorRunnerService(tasks as never, {} as never, {} as never, {} as never, owner as never, async () => {});
    const actor = { userId: ownerId, userRole: 'learner', traceId: 'trace-1' };
    const lease = { taskId, ownerId, leaseToken: 7, workerSlot: 1, writerGeneration: 2, executionMode: 'OPERATOR' };

    await (runner as any).prepareArchive(actor, task, lease);

    expect(ownerPreview.status).toBe('ACTIVE');
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ projection: expect.objectContaining({ status: 'ARCHIVED' }) }),
    }));
  });

  it('normalizes only legacy ACTIVE archive snapshots while rejecting other persisted statuses', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceTaskId = '22222222-2222-4222-8222-222222222222';
    const operation = { id: '33333333-3333-4333-8333-333333333333', proposalRevision: 1, status: 'DRAFT',
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: { mode: 'ARCHIVE' },
      projection: { planId: '44444444-4444-4444-8444-444444444444', title: 'My roadmap', revision: 2, status: 'ACTIVE',
        changesSinceCreate: { documentChanged: false, localStateChanged: false, learningProgressChanged: false, titleChanged: false } } };
    const task = { id: taskId, taskRevision: 3, kind: 'ARCHIVE_CREATED_PLAN', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
      acceptedAt: new Date(), payload: { sourceTaskId }, checkpoint: null, reservedUsdMicros: 0n, actualUsdMicros: 0n,
      decisionCount: 0, toolCount: 0, outcome: null };

    const view = operatorTaskView(task as never, operation as never);
    expect(view.proposal).toMatchObject({ status: 'ARCHIVED', archive: {
      sourceTaskId, status: 'ARCHIVED', planId: operation.projection.planId, revision: 2,
    } });
    expect(() => operatorTaskView(task as never, { ...operation, projection: { ...operation.projection, status: 'DELETED' } } as never))
      .toThrow(expect.objectContaining({ code: 'INTEGRITY_FAILURE' }));
  });
});
