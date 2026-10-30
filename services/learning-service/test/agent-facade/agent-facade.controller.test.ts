import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LearningCompanionFacadeController,
  LearningOperatorFacadeController,
} from '../../src/agent-facade/agent-facade.controller.js';

describe('AgentFacade Controllers (Learning Service)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const dummyAi = {
    request: vi.fn(async (opts) => {
      if (opts.path.includes('/actions/roadmap/prepare')) {
        return {
          actorId: '00000000-0000-4000-8000-000000000001',
          conversationId: '11111111-1111-4111-8111-111111111111',
          turnId: '22222222-2222-4222-8222-222222222222',
          requestId: '33333333-3333-4333-8333-333333333333',
          taskId: '44444444-4444-4444-8444-444444444444',
          taskRequestHash: 'a'.repeat(64),
          consent: { termsVersion: 'terms-v1', profileVersion: 'prof-v1', accepted: true },
        };
      }
      if (opts.path.includes('/actions/roadmap/bind')) {
        return { actionId: 'action-1', accepted: true };
      }
      if (opts.path.includes('/capabilities')) {
        return { enabled: true };
      }
      if (opts.path.includes('/tasks')) {
        return { taskId: opts.body?.input?.requestId ? '33333333-3333-4333-8333-333333333333' : 'task-loaded', status: 'QUEUED' };
      }
      if (opts.path.includes('/conversations') && opts.method === 'POST') {
        return { id: 'conv-1', revision: 1 };
      }
      return { ok: true };
    }),
  } as any;

  const dummyOwners = {
    admit: vi.fn(async (_intent, input) => ({
      taskId: input.taskId,
      requestId: input.requestId,
      status: 'QUEUED',
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    })),
    confirm: vi.fn(async () => ({
      taskId: '33333333-3333-4333-8333-333333333333',
      commandId: 'cmd-1',
      planId: 'plan-1',
      operationId: '44444444-4444-4444-8444-444444444444',
      proposalRevision: 1,
      recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64),
      ownerEpoch: 1,
      status: 'CONFIRMED',
    })),
    invalidate: vi.fn(async () => ({
      taskId: '33333333-3333-4333-8333-333333333333',
      action: 'CANCEL',
      ownerEpoch: 1,
    })),
  } as any;

  const operatorController = new LearningOperatorFacadeController(dummyAi, dummyOwners);
  const companionController = new LearningCompanionFacadeController(dummyAi, dummyOwners);

  const mockRes = () => {
    const res: any = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    return res;
  };

  const actorHeaders = {
    'x-user-id': '00000000-0000-4000-8000-000000000001',
    'x-user-role': 'learner',
    'x-trace-id': 'trace-1',
  };

  it('operator capabilities forwards to AI service', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    await operatorController.capabilities(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: { enabled: true },
      trace_id: 'trace-1',
    }));
  });

  it('operator start creates owner admission then forwards to AI service', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const body = {
      requestId: '11111111-1111-4111-8111-111111111111',
      kind: 'GOAL_TO_SKILLS',
      goal: 'Learn Docker',
      consent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };
    await operatorController.start(req, res, body);
    expect(dummyOwners.admit).toHaveBeenCalledOnce();
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks',
      method: 'POST',
      body: expect.objectContaining({
        rawAdmission: expect.objectContaining({ status: 'QUEUED' }),
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('operator confirm validates owner grant then forwards to AI service', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const body = {
      requestId: '22222222-2222-4222-8222-222222222222',
      expectedTaskRevision: 1,
      operationId: '44444444-4444-4444-8444-444444444444',
      proposalRevision: 1,
      recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64),
    };
    await operatorController.confirm('33333333-3333-4333-8333-333333333333', req, res, body);
    expect(dummyOwners.confirm).toHaveBeenCalledOnce();
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks/33333333-3333-4333-8333-333333333333/confirm',
      body: expect.objectContaining({
        ownerAck: expect.objectContaining({ status: 'CONFIRMED' }),
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('companion roadmap action prepares on AI, admits on owner, then binds on AI', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const body = {
      requestId: '22222222-2222-4222-8222-222222222222',
      expectedRevision: 1,
      goal: 'Learn Kubernetes',
      operatorConsent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };
    await companionController.roadmapAction('11111111-1111-4111-8111-111111111111', req, res, body);
    expect(dummyOwners.admit).toHaveBeenCalledOnce();
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-companion/conversations/11111111-1111-4111-8111-111111111111/actions/roadmap/prepare',
    }));
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-companion/conversations/11111111-1111-4111-8111-111111111111/actions/roadmap/bind',
      body: expect.objectContaining({
        rawAdmission: expect.objectContaining({ status: 'QUEUED' }),
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(201);
  });
});
