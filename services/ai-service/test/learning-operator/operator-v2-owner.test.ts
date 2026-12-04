import { describe, expect, it, vi } from 'vitest';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../../src/learning-operator/operator-runner.service.js';
import { OperatorTools, stableOwnerCommandId, stableOwnerOperationId } from '../../src/learning-operator/operator-tools.js';

const taskId = '11111111-1111-4111-8111-111111111111';
const planId = '22222222-2222-4222-8222-222222222222';
const ownerId = 'learner-1';
const requestId = '33333333-3333-4333-8333-333333333333';
const recipeInput = { schemaVersion: 2 as const, mode: 'ITEM_REMOVE' as const, planId, expectedRevision: 4,
  placementIds: ['placement.backend'] };
const startInput = { requestId, kind: 'EDIT_OWNED_ROADMAP' as const, operations: ['ITEM_REMOVE' as const], recipe: recipeInput,
  consent: { accepted: true as const, profileVersion: 'profile-v1', termsVersion: 'terms-v1' } };

function outbox() {
  let row: any;
  return { createMany: vi.fn(async ({ data }: any) => { row = { ...data, deliveryRevision: 1 }; return { count: 1 }; }),
    findUnique: vi.fn(async () => row) };
}

function taskServiceHarness(task: Record<string, any>, operation?: Record<string, any>) {
  const jobs = outbox();
  const tx = {
    $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]),
    $executeRaw: vi.fn(async () => 1),
    aiAgentJobOutbox: jobs,
    learningOperatorTask: {
      findUnique: vi.fn(async () => task),
      update: vi.fn(async ({ data }: any) => {
        Object.assign(task, data, {
          ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}),
          ...(data.backgroundRevision?.increment ? { backgroundRevision: task.backgroundRevision + data.backgroundRevision.increment } : {}),
        });
        return task;
      }),
    },
    learningOperatorOperation: {
      findFirst: vi.fn(async () => operation ?? null),
      update: vi.fn(async ({ data }: any) => { Object.assign(operation, data); return operation; }),
    },
    learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
    learningCompanionTurn: { findFirst: vi.fn(async () => null) },
  };
  const prisma = { learningOperatorTask: { findFirst: vi.fn(async () => task) },
    $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
  const service = new OperatorTaskService(prisma as never, { enabled: true, allowApply: true, providerEnabled: true,
    version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
    provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' }, workingTtlMs: 60_000 } as never);
  return { service, task, operation, tx, jobs };
}

describe('V2 Personal Roadmap item task boundary', () => {
  it('runs an admitted direct V2 recipe through fresh Owner read, prepare, and the waiting-confirmation state', async () => {
    const operationId = stableOwnerOperationId(taskId, 1);
    const lease = { taskId, ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1, traceId: 'v2-run' };
    const task: Record<string, any> = { id: taskId, ownerId, taskRevision: 1, backgroundRevision: 1, writerGeneration: 1,
      leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      workingExpiresAt: new Date(Date.now() + 60_000), metadataExpiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      kind: 'EDIT_OWNED_ROADMAP', status: 'RUNNING', executionMode: 'OPERATOR', currentOperationId: null,
      controls: { ownerControlEpoch: 3, ownerEditOperations: ['ITEM_REMOVE'] }, payload: startInput, checkpoint: null,
      decisionCount: 0, toolCount: 0, activeUsedMs: 0, segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const operation = { id: operationId };
    const tx = { $queryRaw: vi.fn(async () => []), learningOperatorTask: {
      findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }: any) => { Object.assign(task, data); return task; }),
    }, learningOperatorOperation: { create: vi.fn(async ({ data }: any) => { Object.assign(operation, data); return operation; }) } };
    const tasks = { policy: { enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1',
      manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12,
      maxActiveMs: 120_000, maxSlots: 1, provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      get: vi.fn(async () => task), updateLease: vi.fn(async (_lease: unknown, data: Record<string, any>) => {
        Object.assign(task, data, { ...(data.toolCount?.increment ? { toolCount: task.toolCount + data.toolCount.increment } : {}),
          ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
      }),
      prisma: { learningOperatorOperation: { count: vi.fn(async () => 0) }, $transaction: vi.fn(async (work: any) => work(tx)) } };
    const page = { version: 1, status: 'OK', data: [{ placementId: 'placement.backend',
      group: { id: 'group.backend', title: 'Backend', order: 0 }, itemRef: { kind: 'ITEM', id: 'item.backend' },
      itemTitle: 'Backend basics', itemSummary: '', order: 0, importance: 'REQUIRED', relations: [] }], omissions: [], complete: true,
      provenance: { owner: 'LEARNING', entityRefs: [{ kind: 'MY_ROADMAP', id: planId }], revisionOrFingerprint: 'a'.repeat(64),
        roadmapRevision: 4, fetchedAt: new Date().toISOString(), exportDisposition: 'OWNER_SCOPED_READ' } };
    const owner = { getUserRoadmapReadPage: vi.fn(async () => page), prepare: vi.fn(async (request: any) => ({
      taskId, operationId: request.operationId, proposalRevision: request.proposalRevision,
      controlEpoch: request.expectedControlEpoch, commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe),
      effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      preview: { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'My Roadmap', status: 'ACTIVE', revision: 4,
        operation: { kind: 'ITEM_REMOVE', noOp: false } },
    })) };
    const tools = new OperatorTools(owner as never, {} as never, []);
    const provider = { decide: vi.fn() };
    const boundary = { execute: vi.fn(), renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.runClaimed(lease, new AbortController().signal);

    expect(provider.decide).not.toHaveBeenCalled();
    expect(owner.getUserRoadmapReadPage).toHaveBeenCalledOnce();
    expect(owner.prepare).toHaveBeenCalledOnce();
    expect(owner.prepare.mock.calls[0]?.[0]).toMatchObject({ taskId, operationId,
      recipe: { schemaVersion: 2, mode: 'ITEM_REMOVE', planId, expectedRevision: 4,
        commandId: stableOwnerCommandId(taskId, 1) } });
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledOnce();
    expect(task).toMatchObject({ status: 'WAITING_CONFIRMATION', currentOperationId: operationId });
    expect(boundary.execute).not.toHaveBeenCalled();
  });

  it('resumes only a pinned V2 Owner prepare with its exact admitted recipe and target', async () => {
    const operationId = stableOwnerOperationId(taskId, 1);
    const request = { taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { commandId: stableOwnerCommandId(taskId, 1), ...recipeInput } };
    const pendingOwnerPrepare = { request, requestHash: serviceBodyHash(request), args: { kind: 'V2_RECIPE', recipe: recipeInput } };
    const now = new Date(Date.now() + 60_000);
    const task: Record<string, any> = { id: taskId, ownerId, taskRevision: 4, backgroundRevision: 0, writerGeneration: 1,
      kind: 'EDIT_OWNED_ROADMAP', status: 'PARTIAL', currentOperationId: null, outcome: { reason: 'UNKNOWN_OUTCOME' },
      controls: { ownerControlEpoch: 3, ownerEditOperations: ['ITEM_REMOVE'] }, payload: startInput,
      checkpoint: { context: { taskId, ownerControlEpoch: 3, nextProposalRevision: 1,
        editTarget: { planId, expectedRevision: 4 } }, observations: [], pendingOwnerPrepare },
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1',
      expiresAt: now, workingExpiresAt: now, decisionCount: 1, toolCount: 1, activeUsedMs: 0 };
    const h = taskServiceHarness(task);
    const actor = { userId: ownerId, userRole: 'learner', traceId: 'v2-recovery' };

    const resumed = await h.service.recover(actor, taskId, { requestId: '44444444-4444-4444-8444-444444444444',
      expectedTaskRevision: 4 }, vi.fn());

    expect(resumed).toMatchObject({ action: 'RESUMED', task: { status: 'QUEUED' } });
    expect(h.jobs.createMany).toHaveBeenCalledOnce();
    expect(task.checkpoint.pendingOwnerPrepare).toEqual(pendingOwnerPrepare);

    const tamperedTask = { ...task, status: 'PARTIAL', taskRevision: 4, backgroundRevision: 0,
      checkpoint: { ...task.checkpoint, pendingOwnerPrepare: { ...pendingOwnerPrepare, requestHash: '0'.repeat(64) } } };
    const tampered = taskServiceHarness(tamperedTask);
    await expect(tampered.service.recover(actor, taskId, { requestId: '55555555-5555-4555-8555-555555555555',
      expectedTaskRevision: 4 }, vi.fn())).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(tampered.jobs.createMany).not.toHaveBeenCalled();

    const mismatchCases = [
      { label: 'unadmitted operation', input: { ...startInput, operations: ['ITEM_UPDATE' as const],
        recipe: { schemaVersion: 2 as const, mode: 'ITEM_UPDATE' as const, planId, expectedRevision: 4,
          placementId: 'placement.backend', context: 'Review later' } } },
      { label: 'different target plan', input: { ...startInput,
        recipe: { ...recipeInput, planId: '77777777-7777-4777-8777-777777777777' } } },
      { label: 'stale target revision', input: { ...startInput, recipe: { ...recipeInput, expectedRevision: 5 } } },
    ];
    for (const [index, mismatch] of mismatchCases.entries()) {
      const mismatchedRequest = { taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
        recipe: { commandId: stableOwnerCommandId(taskId, 1), ...mismatch.input.recipe } };
      const mismatchedPending = { request: mismatchedRequest, requestHash: serviceBodyHash(mismatchedRequest),
        args: { kind: 'V2_RECIPE', recipe: mismatch.input.recipe } };
      const mismatchedTask = { ...task, status: 'PARTIAL', taskRevision: 4, backgroundRevision: 0, payload: mismatch.input,
        checkpoint: { ...task.checkpoint, context: { ...task.checkpoint.context,
          editTarget: { planId, expectedRevision: 4 } }, pendingOwnerPrepare: mismatchedPending } };
      const rejected = taskServiceHarness(mismatchedTask);
      await expect(rejected.service.recover(actor, taskId, { requestId: `88888888-8888-4888-8888-88888888888${index}`,
        expectedTaskRevision: 4 }, vi.fn()), mismatch.label).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
      expect(rejected.jobs.createMany).not.toHaveBeenCalled();
    }
  });

  it('confirms a prepared V2 recipe only with the exact Owner grant for its operation', async () => {
    const operationId = stableOwnerOperationId(taskId, 1);
    const commandId = stableOwnerCommandId(taskId, 1);
    const confirmRequestId = '66666666-6666-4666-8666-666666666666';
    const recipe = { commandId, ...recipeInput };
    const operation = { id: operationId, taskId, ownerId, status: 'DRAFT', proposalRevision: 1, commandId,
      recipeHash: serviceBodyHash(recipe), effectiveHash: 'a'.repeat(64), payload: recipe };
    const task: Record<string, any> = { id: taskId, ownerId, taskRevision: 7, backgroundRevision: 0, writerGeneration: 1,
      kind: 'EDIT_OWNED_ROADMAP', status: 'WAITING_CONFIRMATION', currentOperationId: operationId,
      controls: { ownerControlEpoch: 3 }, payload: startInput, expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), profileVersion: 'profile-v1' };
    const h = taskServiceHarness(task, operation);

    await h.service.control({ userId: ownerId, userRole: 'learner', traceId: 'v2-confirm' }, taskId, confirmRequestId, {
      expectedTaskRevision: 7, operationId, proposalRevision: 1, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash,
    }, 'confirm', { taskId, requestId: confirmRequestId, operationId, proposalRevision: 1, controlEpoch: 3,
      expiresAt: new Date(Date.now() + 30_000).toISOString(), replayed: false });

    expect(operation).toMatchObject({ status: 'CONFIRMED', grantFence: 3 });
    expect(task).toMatchObject({ status: 'APPLY_QUEUED', currentOperationId: operationId });
    expect(h.jobs.createMany).toHaveBeenCalledOnce();
  });

  it('starts an admitted companion-bound EDIT_OWNED_ROADMAP task only when the ACTION_HANDOFF recipe matches', async () => {
    const conversationId = '44444444-4444-4444-8444-444444444444';
    const turnId = '55555555-5555-4555-8555-555555555555';
    const boundTaskId = deriveAgentTaskId(ownerId, requestId);
    const future = new Date(Date.now() + 60_000);
    const requestHash = serviceBodyHash({ actorId: ownerId, conversationId, recipeInput });
    const makeService = (handoffRecipe: unknown) => {
      const jobs = outbox();
      let createdTask: any = null;
      const tx = {
        $queryRaw: vi.fn(async (sql: any) => {
          const text = Array.isArray(sql?.strings) ? sql.strings.join(' ') : String(sql);
          if (text.includes('globalTasks')) return [{ globalTasks: 0, globalTurns: 0, actorTasks: 0, actorTurns: 0 }];
          return [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }];
        }),
        $executeRaw: vi.fn(async () => 1),
        aiAgentJobOutbox: jobs,
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
        learningCompanionConversation: { findUnique: vi.fn(async () => ({ id: conversationId, ownerId, status: 'ACTIVE', payloadExpiresAt: future })) },
        learningCompanionTurn: { findFirst: vi.fn(async () => ({ id: turnId, status: 'COMPLETED', payloadExpiresAt: future,
          input: { kind: 'ACTION_HANDOFF', goal: 'Remove item', actionBinding: { phase: 'PREPARED', kind: 'EDIT_OWNED_ROADMAP',
            requestHash, operatorRequestId: requestId, recipe: handoffRecipe } } })) },
        learningOperatorTask: {
          findUnique: vi.fn(async () => null),
          findMany: vi.fn(async () => []),
          findFirst: vi.fn(async () => null),
          create: vi.fn(async ({ data }: any) => { createdTask = data; return data; }),
        },
        learningOperatorOperation: { findFirst: vi.fn(async () => null) },
        learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
      };
      const prisma = { $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
      const service = new OperatorTaskService(prisma as never, { enabled: true, allowApply: true, providerEnabled: true,
        version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', maxLiveTasks: 8, maxActorTasks: 4,
        taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000,
        provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } } as never);
      return { service, getCreated: () => createdTask, jobs };
    };
    const admission = { taskId: boundTaskId, requestId, status: 'QUEUED' as const, controlEpoch: 1,
      expiresAt: future.toISOString(), replayed: false, operations: ['ITEM_REMOVE' as const] };
    const binding = { conversationId, turnId, requestHash };

    await expect(makeService({ ...recipeInput, expectedRevision: 99 }).service.start(
      { userId: ownerId, userRole: 'learner', traceId: 'v2-bind-mismatch' }, startInput, binding, admission,
    )).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const ok = makeService(recipeInput);
    const view = await ok.service.start(
      { userId: ownerId, userRole: 'learner', traceId: 'v2-bind-ok' }, startInput, binding, admission,
    );
    expect(view.id).toBe(boundTaskId);
    expect(ok.getCreated()).toMatchObject({ id: boundTaskId, kind: 'EDIT_OWNED_ROADMAP' });
    expect(ok.jobs.createMany).toHaveBeenCalledOnce();
  });
});
