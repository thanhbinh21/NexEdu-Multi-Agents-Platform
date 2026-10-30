import { describe, expect, it, vi } from 'vitest';
import { OperatorController } from '../../src/learning-operator/operator.controller.js';
import { AgentRuntimeError } from '../../src/agent/agent-runtime.error.js';

describe('OperatorController (AI Service)', () => {
  const dummyPrisma = {
    learningOperatorOperation: { findFirst: vi.fn(async () => null) },
  } as any;
  const dummyTasks = {
    policy: { enabled: true, version: 'test-v1' },
    start: vi.fn(async () => ({
      id: 'task-1', taskRevision: 1, kind: 'GOAL_TO_SKILLS', status: 'QUEUED',
      executionMode: 'OPERATOR', acceptedAt: new Date(), reservedUsdMicros: 0n,
      actualUsdMicros: 0n, decisionCount: 0, toolCount: 0,
    })),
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
    const res = controller.capabilities({ headers: { 'x-trace-id': 'trace-1' } } as any);
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: { enabled: true, version: 'test-v1' },
      trace_id: 'trace-1',
    });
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
