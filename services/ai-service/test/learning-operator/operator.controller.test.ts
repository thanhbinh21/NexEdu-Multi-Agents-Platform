import { describe, expect, it, vi } from 'vitest';
import { OperatorController } from '../../src/learning-operator/operator.controller.js';
import { AgentRuntimeError } from '../../src/agent-core/agent-runtime.error.js';
import * as taskViews from '../../src/learning-operator/operator-task-view.js';

describe('OperatorController (AI Service)', () => {
  it.each([
    ['UNKNOWN', 'Yêu cầu dừng đã ghi nhận; kết quả thao tác đang được đối soát.'],
    ['PARTIAL', 'Yêu cầu dừng đã được ghi nhận. Hãy kiểm tra kết quả thao tác.'],
    ['COMPLETED', 'Yêu cầu dừng đã được ghi nhận. Hãy kiểm tra kết quả thao tác.'],
    ['CANCELLED', 'Đã hủy tác vụ Operator.'],
  ])('reports cancellation truthfully for %s', async (status, message) => {
    const task = { id: '11111111-1111-4111-8111-111111111111', status };
    const tasks = { control: vi.fn(async () => task) };
    const controller = new OperatorController({} as any, tasks as any, {} as any);
    vi.spyOn(controller as any, 'project').mockResolvedValue(task);
    const response = await controller.cancel(task.id, { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner',
      'x-trace-id': 'trace-1' } } as any, { input: { requestId: '22222222-2222-4222-8222-222222222222' } });

    expect(response).toMatchObject({ data: { status }, message });
  });

  it('exposes composed cancellation binding only when the actor-owned parent journal names this exact child', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const parentTurnId = '22222222-2222-4222-8222-222222222222';
    const conversationId = '33333333-3333-4333-8333-333333333333';
    const parent = { id: parentTurnId, conversationId, usageJournal: { recoveryLocator: { version: 1, originTurnId: parentTurnId, childTaskId: taskId } } };
    const prisma = { learningCompanionTurn: { findFirst: vi.fn(async () => parent) } };
    const tasks = { get: vi.fn(async () => ({ id: taskId, taskRevision: 2, status: 'WAITING_CONFIRMATION', currentOperationId: null,
      controls: { ownerControlEpoch: 3, compositionChild: { parentTurnId } } })) };
    const controller = new OperatorController(prisma as any, tasks as any, {} as any);
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any;
    expect(await controller.controlContext(taskId, req)).toMatchObject({ data: { compositionBinding: { parentTurnId, conversationId } } });
    expect(prisma.learningCompanionTurn.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: parentTurnId, ownerId: 'learner-1' } }));
    parent.usageJournal.recoveryLocator.childTaskId = conversationId;
    const response = await controller.controlContext(taskId, req);
    expect(response.data).not.toHaveProperty('compositionBinding');
  });

  it('passes only the same-owner persisted bound Companion origin into the action projector', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const origin = { id: '33333333-3333-4333-8333-333333333333', conversationId: '44444444-4444-4444-8444-444444444444',
      ownerId: 'learner-1', input: { kind: 'ACTION_HANDOFF', actionBinding: { phase: 'BOUND', taskId, operatorRequestId: requestId } } };
    const prisma = { learningOperatorOperation: { findFirst: vi.fn(async () => ({ id: 'op' })) },
      learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
      learningCompanionTurn: { findFirst: vi.fn(async () => origin) } };
    const task = { id: taskId, ownerId: 'learner-1', requestId, currentOperationId: 'op' };
    const project = vi.spyOn(taskViews, 'operatorTaskView').mockReturnValue({} as any);
    try {
      const controller = new OperatorController(prisma as any, { policy: {} } as any, {} as any);
      await (controller as any).project({ userId: 'learner-1' }, task);
      expect(project.mock.calls.at(-1)?.[5]).toEqual({ conversationId: origin.conversationId, turnId: origin.id });
      expect(prisma.learningCompanionTurn.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
        ownerId: 'learner-1', input: { path: ['actionBinding', 'taskId'], equals: taskId },
      }) }));
      origin.input.actionBinding.operatorRequestId = '55555555-5555-4555-8555-555555555555';
      await (controller as any).project({ userId: 'learner-1' }, task);
      expect(project.mock.calls.at(-1)?.[5]).toBeUndefined();
    } finally { project.mockRestore(); }
  });
  const dummyPrisma = {
    learningOperatorOperation: { findFirst: vi.fn(async () => null) },
    learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
  } as any;
  const dummyTasks = {
    policy: { enabled: true, allowApply: true, version: 'test-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], providerEnabled: true, provider: { id: 'gemini', model: 'gemini-test', profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', disclosure: 'Reviewed public goals are sent to Gemini.', apiKey: 'must-not-be-exposed' },
      maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 },
    start: vi.fn(async () => ({
      id: '11111111-1111-4111-8111-111111111111', taskRevision: 1, kind: 'GOAL_TO_SKILLS', status: 'QUEUED',
      executionMode: 'OPERATOR', acceptedAt: new Date(), reservedUsdMicros: 0n,
      actualUsdMicros: 0n, decisionCount: 0, toolCount: 0,
    })),
    assertStartAvailable: vi.fn(async () => undefined),
    get: vi.fn(async () => ({
      id: '11111111-1111-4111-8111-111111111111', taskRevision: 1, kind: 'GOAL_TO_SKILLS',
      status: 'QUEUED', executionMode: 'OPERATOR', acceptedAt: new Date(),
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 0,
    })),
    getByRequestId: vi.fn(async () => ({
      id: '11111111-1111-4111-8111-111111111111', taskRevision: 1, kind: 'GOAL_TO_SKILLS',
      status: 'QUEUED', executionMode: 'OPERATOR', acceptedAt: new Date(),
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 0,
    })),
    control: vi.fn(async () => ({
      id: '11111111-1111-4111-8111-111111111111', taskRevision: 2, kind: 'GOAL_TO_SKILLS',
      status: 'QUEUED', executionMode: 'OPERATOR', acceptedAt: new Date(),
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 0,
    })),
    recover: vi.fn(async () => ({
      task: {
        id: '11111111-1111-4111-8111-111111111111', taskRevision: 2, kind: 'GOAL_TO_SKILLS',
        status: 'COMPLETED', executionMode: 'OPERATOR', acceptedAt: new Date(),
        reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 0,
      },
      action: 'VERIFIED',
    })),
  } as any;
  const dummyBoundary = {
    verify: vi.fn(async () => ({ kind: 'COMPLETE' })),
  } as any;

  const controller = new OperatorController(dummyPrisma, dummyTasks, dummyBoundary);

  it('returns operator capabilities', async () => {
    const res = await controller.capabilities({ headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any);
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: { enabled: true, allowApply: true, providerEnabled: true, provider: 'gemini', model: 'gemini-test',
        profileVersion: 'profile-v1', policyVersion: 'test-v1', manifestVersion: 'manifest-v1', termsVersion: 'terms-v1',
        executionMode: 'OPERATOR', bounds: { skills: 3, calls: 8, tools: 12, activeMs: 120_000 } },
      trace_id: 'trace-1',
    });
    expect(JSON.stringify(res.data)).not.toContain('must-not-be-exposed');
  });

  it('discovers owned tasks through the active query shape even when inference is off', async () => {
    const taskList = { items: [{ taskId: '11111111-1111-4111-8111-111111111111', kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
      revision: 3, acceptedAt: '2026-11-18T10:00:00.000Z', updatedAt: '2026-11-18T10:00:00.000Z', expiresAt: '2026-11-19T10:00:00.000Z' }] };
    const listActive = vi.fn(async () => taskList);
    const tasks = { ...dummyTasks, policy: { ...dummyTasks.policy, providerEnabled: false }, listActive };
    const internalController = new OperatorController(dummyPrisma, tasks as any, dummyBoundary);
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any;

    await expect(internalController.getTasks(req, { active: 'true', cursor: 'opaque' })).resolves.toMatchObject({
      success: true, code: 200, data: taskList, trace_id: 'trace-1',
    });
    expect(listActive).toHaveBeenCalledWith(expect.objectContaining({ userId: 'learner-1' }), 'opaque');
    await expect(internalController.getTasks(req, { requestId: 'request-1', active: 'true' })).rejects.toMatchObject({ status: 400 });
    await expect(internalController.getTasks(req, { active: 'true', ownerId: 'learner-2' })).rejects.toMatchObject({ status: 400 });
  });

  it('preserves the existing requestId task lookup query contract', async () => {
    const requestId = '22222222-2222-4222-8222-222222222222';
    const getByRequestId = vi.fn(async () => ({ id: '11111111-1111-4111-8111-111111111111' }));
    const tasks = { ...dummyTasks, getByRequestId };
    const internalController = new OperatorController(dummyPrisma, tasks as any, dummyBoundary);
    vi.spyOn(internalController as any, 'project').mockResolvedValue({ taskId: '11111111-1111-4111-8111-111111111111' });
    const response = await internalController.getTasks({ headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any,
      { requestId });
    expect(response).toMatchObject({ success: true, data: { taskId: '11111111-1111-4111-8111-111111111111' }, trace_id: 'trace-1' });
    expect(getByRequestId).toHaveBeenCalledWith(expect.objectContaining({ userId: 'learner-1' }), requestId);
  });

  it('returns only the current task revision and owner proposal fence to its facade', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const tasks = { ...dummyTasks, get: vi.fn(async () => ({ ...await dummyTasks.get(), id: taskId,
      taskRevision: 7, status: 'WAITING_CONFIRMATION', currentOperationId: '22222222-2222-4222-8222-222222222222',
      controls: { ownerControlEpoch: 4 } })) };
    const prisma = { learningOperatorOperation: { findFirst: vi.fn(async () => ({ id: '22222222-2222-4222-8222-222222222222', proposalRevision: 3, status: 'DRAFT' })) } } as any;
    const internalController = new OperatorController(prisma, tasks as any, dummyBoundary);
    const response = await internalController.controlContext(taskId, { headers: {
      'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1',
    } } as any);
    expect(response).toMatchObject({ success: true, data: { taskId, revision: 7, ownerControlEpoch: 4,
      operationId: '22222222-2222-4222-8222-222222222222', proposalRevision: 3, operationStatus: 'DRAFT' } });
  });

  it('starts task and returns projected OperatorTaskView', async () => {
    const req = {
      headers: {
        'x-user-id': 'learner-1',
        'x-user-role': 'learner',
        'x-trace-id': 'trace-1',
      },
    } as any;
    const body = {
      input: { requestId: 'req-1', kind: 'GOAL_TO_SKILLS', goal: 'Learn Go' },
      rawAdmission: {
        status: 'QUEUED',
        taskId: 'task-1',
        requestId: 'req-1',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      },
    } as any;

    const res = await controller.start(req, body);
    expect(res.success).toBe(true);
    expect(res.code).toBe(201);
    expect(res.data).toMatchObject({
      taskId: '11111111-1111-4111-8111-111111111111',
      kind: 'GOAL_TO_SKILLS',
      status: 'QUEUED',
      harness: { phase: 'OPERATOR', state: 'QUEUED', availability: 'AVAILABLE', dispatchCertainty: 'NOT_SENT', resultStatus: 'NONE' },
    });
  });

  it('keeps a persisted pending request UNKNOWN when its usage-attempt projection is missing', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const tasks = { ...dummyTasks, get: vi.fn(async () => ({ ...await dummyTasks.get(), id: taskId, status: 'RUNNING',
      checkpoint: { pendingAiRequestId: requestId } })) };
    const prisma = { learningOperatorOperation: { findFirst: vi.fn(async () => null) },
      learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) } } as any;
    const internalController = new OperatorController(prisma, tasks as any, dummyBoundary);

    const response = await internalController.getTask(taskId, { headers: {
      'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1',
    } } as any);

    expect(response.data.harness).toMatchObject({ requestId, state: 'RUNNING', dispatchCertainty: 'UNKNOWN', resultStatus: 'NONE' });
  });

  it('checks Operator capacity before Learning creates its Owner admission', async () => {
    const input = { requestId: '33333333-3333-4333-8333-333333333333', kind: 'GOAL_TO_SKILLS', goal: 'Learn Go',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };
    const response = await controller.assertStartAvailable({ headers: {
      'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1',
    } } as any, { input });
    expect(dummyTasks.assertStartAvailable).toHaveBeenCalledWith(expect.objectContaining({ userId: 'learner-1' }), input);
    expect(response).toMatchObject({ success: true, code: 200, data: { available: true }, trace_id: 'trace-1' });
  });

  it('maps AgentRuntimeError to safe JSON response', async () => {
    const failingTasks = {
      ...dummyTasks,
      get: vi.fn(async () => {
        throw new AgentRuntimeError('STALE_TASK', 409);
      }),
    };
    const failingController = new OperatorController(dummyPrisma, failingTasks, dummyBoundary);
    const req = {
      headers: {
        'x-user-id': 'learner-1',
        'x-user-role': 'learner',
        'x-trace-id': 'trace-1',
      },
    } as any;

    await expect(failingController.getTask('11111111-1111-4111-8111-111111111111', req))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 409,
          message: 'Dữ liệu đã thay đổi hoặc có xung đột. Vui lòng tải lại trước khi tiếp tục.',
          data: { reason: 'STALE_TASK' },
          trace_id: 'trace-1',
        },
        status: 409,
      });
  });

  it('uses neutral retry copy for provider quota errors without changing their reason or status', async () => {
    const failingTasks = {
      ...dummyTasks,
      get: vi.fn(async () => {
        throw new AgentRuntimeError('QUOTA_EXCEEDED', 429);
      }),
    };
    const failingController = new OperatorController(dummyPrisma, failingTasks, dummyBoundary);
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any;

    await expect(failingController.getTask('11111111-1111-4111-8111-111111111111', req))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 429,
          message: 'Trợ lý đang tạm bận. Bạn có thể thử lại sau hoặc tiếp tục học trên lộ trình.',
          data: { reason: 'QUOTA_EXCEEDED' },
          trace_id: 'trace-1',
        },
        status: 429,
      });
  });

  it('redacts unknown AgentRuntimeError codes while preserving their failure status', async () => {
    const failingTasks = {
      ...dummyTasks,
      get: vi.fn(async () => {
        throw new AgentRuntimeError('INTERNAL_DB_ERROR', 503);
      }),
    };
    const failingController = new OperatorController(dummyPrisma, failingTasks, dummyBoundary);
    const req = {
      headers: {
        'x-user-id': 'learner-1',
        'x-user-role': 'learner',
        'x-trace-id': 'trace-1',
      },
    } as any;

    await expect(failingController.getTask('11111111-1111-4111-8111-111111111111', req))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 503,
          message: 'Trợ lý đang tạm bận. Bạn có thể thử lại sau hoặc tiếp tục học trên lộ trình.',
          data: { reason: 'UNAVAILABLE' },
          trace_id: 'trace-1',
        },
        status: 503,
      });
  });

  it('maps unknown errors to safe fallback without leaking architecture names or raw error codes', async () => {
    const failingTasks = {
      ...dummyTasks,
      get: vi.fn(async () => {
        const error = new Error('Database connection failed to ep-red-resonance');
        (error as any).code = 'toString';
        throw error;
      }),
    };
    const failingController = new OperatorController(dummyPrisma, failingTasks, dummyBoundary);
    const req = {
      headers: {
        'x-user-id': 'learner-1',
        'x-user-role': 'learner',
        'x-trace-id': 'trace-1',
      },
    } as any;

    await expect(failingController.getTask('11111111-1111-4111-8111-111111111111', req))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 503,
          message: 'Trợ lý đang tạm bận. Bạn có thể thử lại sau hoặc tiếp tục học trên lộ trình.',
          data: { reason: 'UNAVAILABLE' },
          trace_id: 'trace-1',
        },
        status: 503,
      });
  });
});
