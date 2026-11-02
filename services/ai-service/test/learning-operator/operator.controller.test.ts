import { describe, expect, it, vi } from 'vitest';
import { OperatorController } from '../../src/learning-operator/operator.controller.js';
import { AgentRuntimeError } from '../../src/agent/agent-runtime.error.js';

describe('OperatorController (AI Service)', () => {
  const dummyPrisma = {
    learningOperatorOperation: { findFirst: vi.fn(async () => null) },
  } as any;
  const dummyTasks = {
    policy: { enabled: true, allowApply: true, version: 'test-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], providerEnabled: true, provider: { id: 'gemini', model: 'gemini-test', profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', disclosure: 'Reviewed public goals are sent to Gemini.', apiKey: 'must-not-be-exposed' },
      maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 },
    start: vi.fn(async () => ({
      id: 'task-1', taskRevision: 1, kind: 'GOAL_TO_SKILLS', status: 'QUEUED',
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

  it('returns operator capabilities', () => {
    const res = controller.capabilities({ headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any);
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
      taskId: 'task-1',
      kind: 'GOAL_TO_SKILLS',
      status: 'QUEUED',
    });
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
          data: { reason: 'STALE_TASK' },
          trace_id: 'trace-1',
        },
        status: 409,
      });
  });
});
