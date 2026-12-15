import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_ERROR_MESSAGE } from '@lms/types';
import {
  LearningCompanionFacadeController,
  LearningOperatorFacadeController,
} from '../../src/modules/agent-owner/facade/agent-facade.controller.js';
import { AgentAiClientError } from '../../src/modules/agent-owner/clients/ai-service-client.js';
import { PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { CompanionQualificationBindings, parseAgentQualificationPolicy } from '../../src/modules/agent-owner/facade/qualification-guard.js';

describe('AgentFacade Controllers (Learning Service)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const dummyAi = {
    request: vi.fn(async (opts) => {
      if (opts.path.includes('/actions/roadmap/prepare') || opts.path.includes('/actions/roadmap/recover')) {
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
      if (opts.path.endsWith('/control-context')) {
        return { taskId: '33333333-3333-4333-8333-333333333333', revision: 1, status: 'WAITING_CONFIRMATION',
          ownerControlEpoch: 4, operationId: '44444444-4444-4444-8444-444444444444', proposalRevision: 1, operationStatus: 'DRAFT' };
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
    confirm: vi.fn(async (_intent, input) => ({
      taskId: input.taskId,
      requestId: input.requestId,
      commandId: 'cmd-1',
      planId: 'plan-1',
      operationId: input.operationId,
      proposalRevision: input.proposalRevision,
      controlEpoch: input.controlEpoch,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      replayed: false,
    })),
    invalidate: vi.fn(async (_intent, input) => ({ taskId: input.taskId, requestId: input.requestId, action: input.action,
      status: input.action === 'CANCEL' ? 'CANCELLED' : 'INVALIDATED', expectedTaskRevision: input.expectedTaskRevision,
      controlEpoch: input.controlEpoch + 1, replayed: false })),
    findCancellationReceipt: vi.fn(async () => null),
    findCloneProposalForTurn: vi.fn(async () => null),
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

  it.each(['NO_CHANGES', 'INTERNAL_STORAGE_ERROR'])('maps owner %s to safe copy while preserving failure status', async code => {
    dummyOwners.admit.mockRejectedValueOnce(new PersonalRoadmapError(code, 409, 'private database diagnostic'));
    await expect(operatorController.start({ headers: actorHeaders } as any, mockRes(), {
      requestId: '22222222-2222-4222-8222-222222222222', kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
      consent: { termsVersion: 'operator-v4', profileVersion: 'public-goal-v2', accepted: true },
    })).rejects.toMatchObject({ status: 409, response: { code: 409, trace_id: 'trace-1',
      data: { reason: code === 'NO_CHANGES' ? 'NO_CHANGES' : 'UNAVAILABLE' },
      message: code === 'NO_CHANGES' ? 'Nội dung đã giống đề xuất. Không cần lưu thay đổi.'
        : DEFAULT_AGENT_ERROR_MESSAGE } });
  });

  it('exposes account consent only under Companion and binds it to the signed-in actor', async () => {
    const req = { headers: actorHeaders } as any;
    const input = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true };
    await expect(companionController.acceptAccountConsent(req, mockRes(), { ...input, ownerId: 'other' }))
      .rejects.toMatchObject({ status: 400 });
    expect(dummyAi.request).not.toHaveBeenCalled();
    await companionController.acceptAccountConsent(req, mockRes(), input);
    await companionController.revokeAccountConsent(req, mockRes());
    const target = { path: '/internal/learning-companion/consent', actor: expect.objectContaining({ userId: actorHeaders['x-user-id'] }) };
    expect(dummyAi.request).toHaveBeenNthCalledWith(1, expect.objectContaining({ ...target, method: 'POST', body: input }));
    expect(dummyAi.request).toHaveBeenNthCalledWith(2, expect.objectContaining({ ...target, method: 'DELETE' }));
    expect(operatorController).not.toHaveProperty('acceptAccountConsent');
    expect(operatorController).not.toHaveProperty('revokeAccountConsent');
  });

  it('operator capabilities forwards to AI service', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    await operatorController.capabilities(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ enabled: true, createAuthorized: false }),
      trace_id: 'trace-1',
    }));
  });

  it('exposes only the versioned operational Owner action kinds for normal Development use', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const operationalOwnerActions = { version: 1, approvalRef: 'PO-unified-ai-core-development-owner-actions-2026-12-04',
      operations: ['APPEND', 'RENAME_TITLE', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'] };
    dummyAi.request.mockResolvedValueOnce({ enabled: true, allowApply: true, createAuthorized: true,
      availabilityState: 'CREATE_READY' });
    const operationalOwners = { ...dummyOwners, policy: { enabled: true, allowApply: true, developmentCreateGrant: {
      operational: true, startsAt: '2026-11-20T08:00:00.000Z', expiresAt: null, operationalOwnerActions,
    } }, hasDevelopmentCreateAllowance: vi.fn(async () => true) };
    await new LearningOperatorFacadeController(dummyAi, operationalOwners as any).capabilities(req, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      allowApply: true, createAuthorized: true, availabilityState: 'CREATE_READY',
      supportedKinds: ['GOAL_TO_SKILLS', 'EDIT_OWNED_ROADMAP'],
    }) }));
  });

  it('intersects AI allowApply with Learning owner policy and downgrades CREATE_READY to INFERENCE_READY when create is not authorized', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    dummyAi.request.mockResolvedValueOnce({
      enabled: true,
      allowApply: true,
      providerEnabled: true,
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      profileVersion: 'p1',
      policyVersion: 'v1',
      manifestVersion: 'm1',
      termsVersion: 't1',
      disclosure: 'Public goal only',
      executionMode: 'OPERATOR',
      bounds: { skills: 3, calls: 8, tools: 12, activeMs: 120_000 },
      availabilityState: 'CREATE_READY',
      createAuthorized: true,
    });
    const restrictedOwners = {
      ...dummyOwners,
      policy: { enabled: true, allowApply: false },
      hasDevelopmentCreateAllowance: vi.fn(async () => false),
    };
    const restrictedController = new LearningOperatorFacadeController(dummyAi, restrictedOwners as any);
    await restrictedController.capabilities(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        allowApply: false,
        createAuthorized: false,
        availabilityState: 'INFERENCE_READY',
      }),
    }));

    dummyAi.request.mockResolvedValueOnce({
      enabled: false,
      allowApply: true,
      availabilityState: 'DEGRADED_CAPACITY',
      availabilityReason: 'WORKER_UNAVAILABLE',
    });
    const enabledOwners = {
      ...dummyOwners,
      policy: { enabled: true, allowApply: true },
      hasDevelopmentCreateAllowance: vi.fn(async () => true),
    };
    const degradedRes = mockRes();
    await new LearningOperatorFacadeController(dummyAi, enabledOwners as any).capabilities(req, degradedRes);
    expect(degradedRes.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        enabled: false,
        allowApply: false,
        createAuthorized: false,
        availabilityState: 'DEGRADED_CAPACITY',
      }),
    }));
  });

  it('forwards selectedSkillRoadmapIds from prepared companion roadmap handoff into owner admission', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const requestId = '33333333-3333-4333-8333-333333333333';
    dummyAi.request.mockResolvedValueOnce({
      actorId: actorHeaders['x-user-id'],
      conversationId: '11111111-1111-4111-8111-111111111111',
      turnId: '22222222-2222-4222-8222-222222222222',
      requestId,
      taskId: '44444444-4444-4444-8444-444444444444',
      taskRequestHash: 'a'.repeat(64),
      consent: { termsVersion: 'terms-v1', profileVersion: 'prof-v1', accepted: true },
      selectedSkillRoadmapIds: ['skill.sql', 'skill.postgres'],
    }).mockResolvedValueOnce({ conversationId: '11111111-1111-4111-8111-111111111111', turnId: '22222222-2222-4222-8222-222222222222', taskId: '44444444-4444-4444-8444-444444444444', revision: 2 });

    await companionController.roadmapAction('11111111-1111-4111-8111-111111111111', req, res, {
      requestId,
      expectedRevision: 1,
      goal: 'Học SQL phân tích dữ liệu',
      selectedSkillRoadmapIds: ['skill.sql', 'skill.postgres'],
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'prof-v1', accepted: true },
    });
    expect(dummyOwners.admit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      selectedSkillRoadmapIds: ['skill.sql', 'skill.postgres'],
    }));
  });

  it('records only successful Companion admission IDs for the configured actor and request IDs', async () => {
    const createRequestId = '11111111-1111-4111-8111-111111111111';
    const turnRequestId = '22222222-2222-4222-8222-222222222222';
    const conversationId = '33333333-3333-4333-8333-333333333333';
    const turnId = '44444444-4444-4444-8444-444444444444';
    const policy = parseAgentQualificationPolicy(JSON.stringify({ mode: 'INFERENCE_ONLY', runId: 'run', actorId: actorHeaders['x-user-id'],
      requestIds: [createRequestId], taskIds: ['55555555-5555-4555-8555-555555555555'], routes: [
        { method: 'POST', path: '/api/learning-companion/conversations' },
      ], companion: { createRequestId, turnRequestIds: [turnRequestId] } }));
    const bindings = new CompanionQualificationBindings(policy);
    const ai = { request: vi.fn().mockResolvedValueOnce({ conversationId, revision: 1 })
      .mockResolvedValueOnce({ turnId, status: 'QUEUED' }) } as any;
    const controller = new LearningCompanionFacadeController(ai, dummyOwners, bindings);
    const create = mockRes();
    await controller.createConversation({ headers: actorHeaders } as any, create, { requestId: createRequestId,
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } });
    expect(bindings.hasConversation(actorHeaders['x-user-id'], conversationId)).toBe(true);
    const turn = mockRes();
    await controller.createTurn(conversationId, { headers: actorHeaders } as any, turn,
      { requestId: turnRequestId, expectedRevision: 1, text: 'Hello' });
    expect(bindings.hasTurn(actorHeaders['x-user-id'], conversationId, turnId)).toBe(true);

    const rejectedBindings = new CompanionQualificationBindings(policy);
    const rejected = new LearningCompanionFacadeController({ request: vi.fn().mockRejectedValue(new Error('upstream failed')) } as any,
      dummyOwners, rejectedBindings);
    const failed = mockRes();
    await expect(rejected.createConversation({ headers: actorHeaders } as any, failed, { requestId: createRequestId,
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } })).rejects.toBeDefined();
    expect(rejectedBindings.hasConversation(actorHeaders['x-user-id'], conversationId)).toBe(false);
  });

  it('operator start checks AI availability before Owner admission then forwards to AI service', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const body = {
      requestId: '11111111-1111-4111-8111-111111111111',
      kind: 'GOAL_TO_SKILLS',
      goal: 'Learn Docker',
      selectedSkillRoadmapIds: ['skill.sql', 'skill.python'],
      consent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };
    await operatorController.start(req, res, body);
    const preflight = dummyAi.request.mock.calls.findIndex(([call]) => call.path === '/internal/learning-operator/tasks/admission');
    const admission = dummyOwners.admit.mock.invocationCallOrder[0];
    expect(preflight).toBeGreaterThanOrEqual(0);
    expect(dummyAi.request.mock.invocationCallOrder[preflight]).toBeLessThan(admission);
    expect(dummyOwners.admit).toHaveBeenCalledOnce();
    expect(dummyOwners.admit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      selectedSkillRoadmapIds: ['skill.sql', 'skill.python'],
    }));
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks',
      method: 'POST',
      body: expect.objectContaining({
        input: expect.objectContaining({ selectedSkillRoadmapIds: ['skill.sql', 'skill.python'] }),
        rawAdmission: expect.objectContaining({ status: 'QUEUED' }),
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(202);
  });

  it('loads a bounded active task index from AI independently of inference capability', async () => {
    const list = { items: [{ taskId: '11111111-1111-4111-8111-111111111111', kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
      revision: 2, acceptedAt: '2026-11-18T10:00:00.000Z', updatedAt: '2026-11-18T10:00:00.000Z', expiresAt: '2026-11-19T10:00:00.000Z' }] };
    dummyAi.request.mockResolvedValueOnce(list);
    const res = mockRes();
    await operatorController.getTasks({ headers: actorHeaders } as any, res, { active: 'true', cursor: 'cursor' });
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({ method: 'GET',
      path: '/internal/learning-operator/tasks?active=true&cursor=cursor', purpose: 'ai:operator:use', scope: 'ai:operator:use' }));
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: list, trace_id: 'trace-1' }));
    await expect(operatorController.getTasks({ headers: actorHeaders } as any, mockRes(), { active: 'true', requestId: 'foreign' })).rejects.toMatchObject({ status: 400 });
  });

  it('does not create an Owner admission when AI preflight rejects new work', async () => {
    dummyAi.request.mockImplementationOnce(async (call: any) => {
      if (call.path === '/internal/learning-operator/tasks/admission') {
        throw new AgentAiClientError('UNAVAILABLE', 503);
      }
      return { ok: true };
    });
    const res = mockRes();
    const body = {
      requestId: '11111111-1111-4111-8111-111111111112',
      kind: 'GOAL_TO_SKILLS',
      goal: 'Learn Docker',
      consent: { termsVersion: 'operator-gemini-development-v1', profileVersion: 'part2-gemini-free-v1', accepted: true },
    };
    await expect(operatorController.start({ headers: actorHeaders } as any, res, body)).rejects.toMatchObject({ status: 503 });
    expect(dummyOwners.admit).not.toHaveBeenCalled();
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
    expect(dummyOwners.confirm).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'agent-owner:confirm' }),
      expect.objectContaining({ taskId: '33333333-3333-4333-8333-333333333333', controlEpoch: 4 }));
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks/33333333-3333-4333-8333-333333333333/confirm',
      body: expect.objectContaining({
        ownerAck: expect.objectContaining({ controlEpoch: 4 }),
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(202);
  });

  it('operator cancel invalidates the owner task at the current fence epoch', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const body = { requestId: '22222222-2222-4222-8222-222222222224', expectedTaskRevision: 1 };
    await operatorController.cancel('33333333-3333-4333-8333-333333333333', req, res, body);
    expect(dummyOwners.invalidate).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'agent-owner:invalidate' }),
      expect.objectContaining({ taskId: '33333333-3333-4333-8333-333333333333', requestId: body.requestId,
        expectedTaskRevision: 1, action: 'CANCEL', controlEpoch: 4 }));
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks/33333333-3333-4333-8333-333333333333/cancel',
      body: expect.objectContaining({ input: body, ownerAck: expect.objectContaining({ status: 'CANCELLED', controlEpoch: 5 }) }),
    }));
    expect(res.status).toHaveBeenCalledWith(202);
  });

  it('operator feedback invalidates the current owner proposal with its fence epoch before requeueing AI', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const body = { requestId: '22222222-2222-4222-8222-222222222223', expectedTaskRevision: 1, text: 'Use a shorter title' };
    await operatorController.messages('33333333-3333-4333-8333-333333333333', req, res, body);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET', path: '/internal/learning-operator/tasks/33333333-3333-4333-8333-333333333333/control-context',
    }));
    expect(dummyOwners.invalidate).toHaveBeenCalledWith(expect.objectContaining({
      actorId: actorHeaders['x-user-id'], purpose: 'agent-owner:invalidate',
    }), expect.objectContaining({ taskId: '33333333-3333-4333-8333-333333333333', requestId: body.requestId,
      expectedTaskRevision: 1, operationId: '44444444-4444-4444-8444-444444444444', proposalRevision: 1,
      action: 'FEEDBACK', controlEpoch: 4 }));
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks/33333333-3333-4333-8333-333333333333/messages',
      timeoutMs: 30_000,
      body: expect.objectContaining({ input: body, ownerAck: expect.objectContaining({ status: 'INVALIDATED', controlEpoch: 5 }) }),
    }));
    expect(res.status).toHaveBeenCalledWith(202);
  });

  it('admits only the requested edit operations with current consent before starting the task', async () => {
    const res = mockRes();
    const body = { requestId: '22222222-2222-4222-8222-222222222222', kind: 'EDIT_OWNED_ROADMAP',
      operations: ['RENAME_TITLE'], recipe: { mode: 'RENAME_TITLE', planId: '55555555-5555-4555-8555-555555555555',
        expectedRevision: 1, title: 'Java Backend' },
      consent: { termsVersion: 'operator-v4', profileVersion: 'public-goal-v2', accepted: true } };
    await operatorController.start({ headers: actorHeaders } as any, res, body);
    expect(dummyOwners.admit).toHaveBeenCalledWith(expect.objectContaining({ actorId: actorHeaders['x-user-id'] }),
      expect.objectContaining({ kind: 'EDIT_OWNED_ROADMAP', operations: ['RENAME_TITLE'],
        profileVersion: 'public-goal-v2', consent: body.consent }));
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-operator/tasks/admission', body: { input: body },
    }));
    expect(res.status).toHaveBeenCalledWith(202);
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
    expect(res.status).toHaveBeenCalledWith(202);
  });

  it('replays the same PREPARE body through AI prepare, Owner admit, and AI bind', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const body = {
      requestId: '22222222-2222-4222-8222-222222222222',
      expectedRevision: 1,
      goal: 'Learn Kubernetes',
      operatorConsent: { termsVersion: 'operator-gemini-development-v1', profileVersion: 'part2-gemini-free-v1', accepted: true },
    };
    const defaultAiRequest = dummyAi.request.getMockImplementation();
    dummyAi.request.mockImplementation(async (options: any) => options.path.endsWith('/prepare')
      ? { actorId: actorHeaders['x-user-id'], conversationId, turnId: '33333333-3333-4333-8333-333333333333',
          requestId: options.body.requestId, taskId: '44444444-4444-4444-8444-444444444444', taskRequestHash: 'a'.repeat(64),
          consent: { termsVersion: 'operator-gemini-development-v1', profileVersion: 'part2-gemini-free-v1', accepted: true } }
      : { actionId: 'action-1', accepted: true });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = mockRes();
      await companionController.roadmapAction(conversationId, { headers: actorHeaders } as any, res, body);
      expect(res.status).toHaveBeenCalledWith(202);
    }

    const calls = dummyAi.request.mock.calls.map(([options]) => options as any);
    const prepares = calls.filter(({ path }) => path.endsWith('/actions/roadmap/prepare'));
    const binds = calls.filter(({ path }) => path.endsWith('/actions/roadmap/bind'));
    expect(prepares).toHaveLength(2);
    expect(prepares.map(({ requestId, body: forwarded }) => ({ requestId, body: forwarded })))
      .toEqual([{ requestId: body.requestId, body }, { requestId: body.requestId, body }]);
    expect(dummyOwners.admit).toHaveBeenCalledTimes(2);
    const admissionInputs = dummyOwners.admit.mock.calls.map(([, input]) => input);
    expect(admissionInputs[0]).toEqual(admissionInputs[1]);
    expect(binds).toHaveLength(2);
    expect(binds.map(({ requestId, body: forwarded }) => ({ requestId, body: forwarded })))
      .toEqual([
        { requestId: body.requestId, body: expect.objectContaining({ requestId: body.requestId }) },
        { requestId: body.requestId, body: expect.objectContaining({ requestId: body.requestId }) },
      ]);
    if (defaultAiRequest) dummyAi.request.mockImplementation(defaultAiRequest);
  });

  it('routes exact composed CLONE selection without admitting an Operator write', async () => {
    const res = mockRes();
    dummyAi.request.mockResolvedValueOnce({ composition: { revision: 2 }, action: {
      lane: 'NATIVE_CLONE', originatingTurnId: '22222222-2222-4222-8222-222222222222', sourceRoadmapId: 'data-engineering',
      sourceFingerprint: 'a'.repeat(64),
    } });
    const body = {
      action: 'SELECT_COMPOSED_ACTION', requestId: '33333333-3333-4333-8333-333333333333', expectedRevision: 2,
      selection: { originTurnId: '22222222-2222-4222-8222-222222222222', expectedTurnRevision: 2,
        compositionRevision: 1, displayedSetFingerprint: 'a'.repeat(64), ref: { kind: 'PUBLIC_ROADMAP', id: 'data-engineering' } },
      operation: 'CLONE',
    };
    await companionController.roadmapAction('11111111-1111-4111-8111-111111111111', { headers: actorHeaders } as any, res, body);
    expect(dummyAi.request).toHaveBeenCalledOnce();
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-companion/conversations/11111111-1111-4111-8111-111111111111/actions/roadmap/select',
      body, actor: expect.objectContaining({ userId: actorHeaders['x-user-id'] }),
    }));
    expect(dummyOwners.admit).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('resumes PREPARED recovery through owner admission and AI binding without replacement', async () => {
    const req = { headers: actorHeaders } as any;
    const res = mockRes();
    const requestId = '33333333-3333-4333-8333-333333333333';
    await companionController.roadmapAction('11111111-1111-4111-8111-111111111111', req, res, {
      requestId, recovery: true,
    });
    expect(dummyOwners.admit).toHaveBeenCalledOnce();
    expect(dummyAi.request).toHaveBeenLastCalledWith(expect.objectContaining({
      path: '/internal/learning-companion/conversations/11111111-1111-4111-8111-111111111111/actions/roadmap/bind',
      body: expect.objectContaining({ requestId }),
    }));
    expect(res.status).toHaveBeenCalledWith(202);
  });

  it('admits a composed APPEND target before binding and returns the prepared selection shape', async () => {
    const prepared = { actorId: actorHeaders['x-user-id'], conversationId: '11111111-1111-4111-8111-111111111111',
      turnId: '22222222-2222-4222-8222-222222222222', requestId: '33333333-3333-4333-8333-333333333333',
      taskId: '44444444-4444-4444-8444-444444444444', taskRequestHash: 'a'.repeat(64),
      consent: { termsVersion: 'terms-v1', profileVersion: 'prof-v1', accepted: true } };
    dummyAi.request.mockResolvedValueOnce({ composition: { id: prepared.turnId }, action: { lane: 'OPERATOR', prepared } });
    const res = mockRes();
    await companionController.roadmapAction(prepared.conversationId, { headers: actorHeaders } as any, res, {
      action: 'SELECT_COMPOSED_ACTION', requestId: prepared.requestId, expectedRevision: 2,
      selection: { originTurnId: prepared.turnId, expectedTurnRevision: 2, compositionRevision: 1,
        displayedSetFingerprint: 'a'.repeat(64), ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.docker' } },
      operation: 'APPEND', operatorConsent: prepared.consent,
      destination: { kind: 'APPEND', planId: '55555555-5555-4555-8555-555555555555', expectedRevision: 7 },
    });
    expect(dummyOwners.admit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ taskId: prepared.taskId,
      requestHash: prepared.taskRequestHash, kind: 'GOAL_TO_SKILLS', nativeOperation: 'APPEND',
      targetPlanId: '55555555-5555-4555-8555-555555555555' }));
    expect(dummyAi.request).toHaveBeenLastCalledWith(expect.objectContaining({ path:
      `/internal/learning-companion/conversations/${prepared.conversationId}/actions/roadmap/bind` }));
    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json.mock.calls[0][0].data).toMatchObject({ action: { lane: 'OPERATOR', prepared: { taskId: prepared.taskId } } });
  });

  it('forwards context resolution with trusted actor identity', async () => {
    const res = mockRes();
    const body = { refs: [{ kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }] };
    await companionController.resolveContexts({ headers: actorHeaders } as any, res, body);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-companion/contexts/resolve', body,
      actor: { userId: actorHeaders['x-user-id'], userRole: 'learner', traceId: 'trace-1' },
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('projects native clone pendingAction from the exact Owner by-turn preview', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const turnId = '22222222-2222-4222-8222-222222222222';
    const turn = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: '2026-11-04T00:00:00.000Z' };
    const document = { planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] };
    dummyAi.request.mockResolvedValueOnce(turn);
    dummyOwners.findCloneProposalForTurn.mockResolvedValueOnce({
      proposalId: '33333333-3333-4333-8333-333333333333', status: 'READY', expiresAt: '2026-11-04T12:00:00.000Z',
      originatingTurnId: turnId, sourceRoadmapId: 'roadmap.web', sourceFingerprint: 'a'.repeat(64), selectedChoices: {},
      previewStatus: 'CURRENT', preview: { title: 'Web', document, initialSelectedChoices: {}, previewHash: 'b'.repeat(64) },
    });
    const res = mockRes();

    await companionController.getTurn(conversationId, turnId, { headers: actorHeaders } as any, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      ...turn,
      pendingAction: expect.objectContaining({ lane: 'NATIVE_CLONE', operation: 'CLONE', proposalRequestId: turnId,
        proposalId: '33333333-3333-4333-8333-333333333333', sourceRoadmapId: 'roadmap.web', sourceFingerprint: 'a'.repeat(64),
        previewHash: 'b'.repeat(64), state: 'WAITING_CONFIRMATION',
        origin: { conversationId, turnId }, targetRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.web', fingerprint: 'a'.repeat(64) }] }),
    }) }));
  });

  it('keeps the turn available without implying absence when Owner by-turn lookup is unavailable', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const turnId = '22222222-2222-4222-8222-222222222222';
    const turn = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: '2026-11-04T00:00:00.000Z' };
    dummyAi.request.mockResolvedValueOnce(turn);
    dummyOwners.findCloneProposalForTurn.mockRejectedValueOnce(new Error('private owner failure'));
    const res = mockRes();

    await companionController.getTurn(conversationId, turnId, { headers: actorHeaders } as any, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: turn }));
  });

  it.each([
    ['CONSENT_STALE', 409, 'Database connection failed to ep-red-resonance', 'CONSENT_STALE', 'Thông tin đồng ý AI đã thay đổi. Vui lòng tải lại trước khi tiếp tục.'],
    ['INTERNAL_DB_ERROR', 503, 'Database connection failed to ep-red-resonance', 'UNAVAILABLE', DEFAULT_AGENT_ERROR_MESSAGE],
  ])('forwards only safe Agent errors for %s with the original status and trace', async (code, status, message, expectedReason, expectedMessage) => {
    const error = new AgentAiClientError(code, status);
    error.message = message;
    dummyAi.request.mockRejectedValueOnce(error);

    await expect(operatorController.capabilities({ headers: actorHeaders } as any, mockRes()))
      .rejects.toMatchObject({
        response: { success: false, code: status, message: expectedMessage, data: { reason: expectedReason }, trace_id: 'trace-1' },
        status,
      });
  });

  it('proxies GET /api/learning-companion/research/capabilities to AI service internal capabilities route', async () => {
    const payload = {
      primary: { available: true, profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1', disclosure: 'Gemini disclosure' },
      backup: { available: false, profileVersion: null, termsVersion: null, disclosure: null },
      limits: { maxGoalLength: 2000, maxSeeds: 2, maxCustomFields: 0, hardDeadlineMs: 180000 },
      approvedPublishers: [{ publisherKey: 'postgresql-docs', label: 'PostgreSQL Official Documentation', host: 'www.postgresql.org' }],
    };
    dummyAi.request.mockResolvedValueOnce(payload);
    const res = mockRes();
    await (companionController as any).researchCapabilities({ headers: actorHeaders } as any, res);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: '/internal/learning-companion/research/capabilities',
      purpose: 'ai:companion:use',
      scope: 'ai:companion:use',
      actor: { userId: actorHeaders['x-user-id'], userRole: 'learner', traceId: 'trace-1' },
    }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, code: 200, data: payload, trace_id: 'trace-1' }));
  });

  it('streams binary PDF from AI service with security headers and propagates 410 REPORT_EXPIRED', async () => {
    const convId = '11111111-1111-4111-8111-111111111111';
    const taskId = '22222222-2222-4222-8222-222222222222';
    const pdfBuffer = Buffer.from('%PDF-1.3\n%binary-test', 'ascii');
    dummyAi.requestBinary = vi.fn(async () => ({
      buffer: pdfBuffer,
      contentType: 'application/pdf',
      contentDisposition: `attachment; filename="nexedu-research-22222222.pdf"`,
    }));

    const res: any = {
      status: vi.fn().mockReturnThis(),
      setHeader: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };

    await (companionController as any).getResearchPdf(convId, taskId, { headers: actorHeaders } as any, res);

    expect(dummyAi.requestBinary).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: `/internal/learning-companion/conversations/${convId}/research/${taskId}/report.pdf`,
      purpose: 'ai:companion:use',
      scope: 'ai:companion:use',
    }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
    expect(res.setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    expect(res.setHeader).toHaveBeenCalledWith('Content-Disposition', 'attachment; filename="nexedu-research-22222222.pdf"');
    expect(res.send).toHaveBeenCalledWith(pdfBuffer);

    dummyAi.requestBinary.mockRejectedValueOnce(new AgentAiClientError('REPORT_EXPIRED', 410));
    await expect(
      (companionController as any).getResearchPdf(convId, taskId, { headers: actorHeaders } as any, res),
    ).rejects.toMatchObject({
      status: 410,
      response: expect.objectContaining({
        code: 410,
        data: { reason: 'REPORT_EXPIRED' },
      }),
    });
  });

  it('relays Multi-Agent V1 delegation list/accept/decline and allowlisted research scope with strict schema validation', async () => {
    const convId = '11111111-1111-4111-8111-111111111111';
    const delId = '22222222-2222-4222-8222-222222222222';
    const reqId = '33333333-3333-4333-8333-333333333333';

    // 1. List delegations
    dummyAi.request.mockResolvedValueOnce({ items: [], nextCursor: null });
    const listRes = mockRes();
    await (companionController as any).listDelegations(convId, { headers: actorHeaders } as any, listRes);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: `/internal/learning-companion/conversations/${convId}/delegations`,
      purpose: 'ai:companion:use',
      scope: 'ai:companion:use',
    }));
    expect(listRes.status).toHaveBeenCalledWith(200);

    // 2. Accept delegation (202)
    const acceptBody = {
      version: 1 as const,
      requestId: reqId,
      expectedRevision: 1,
      proposalHash: 'b'.repeat(64),
      consent: {
        accepted: true as const,
        purpose: 'research-text' as const,
        termsVersion: 'research-terms-v1',
        profileVersion: 'deepseek-v4-flash-v1',
        packetHash: 'a'.repeat(64),
      },
    };
    const acceptedResult = { delegation: { delegationId: delId, status: 'ACCEPTED' }, task: { taskId: reqId, status: 'QUEUED' } };
    dummyAi.request.mockResolvedValueOnce(acceptedResult);
    const acceptRes = mockRes();
    await (companionController as any).acceptDelegation(convId, delId, { headers: actorHeaders } as any, acceptRes, acceptBody);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      path: `/internal/learning-companion/conversations/${convId}/delegations/${delId}/accept`,
      requestId: reqId,
      body: acceptBody,
      purpose: 'ai:companion:use',
      scope: 'ai:companion:use',
    }));
    expect(acceptRes.status).toHaveBeenCalledWith(202);
    expect(acceptRes.json).toHaveBeenCalledWith(expect.objectContaining({ data: acceptedResult }));

    // Rejects invalid accept payload (accepted: false)
    await expect(
      (companionController as any).acceptDelegation(convId, delId, { headers: actorHeaders } as any, mockRes(), {
        ...acceptBody,
        consent: { ...acceptBody.consent, accepted: false },
      }),
    ).rejects.toMatchObject({ status: 400 });

    // 3. Decline delegation (200)
    const declineBody = { requestId: reqId, expectedRevision: 1, proposalHash: 'b'.repeat(64) };
    dummyAi.request.mockResolvedValueOnce({ delegationId: delId, status: 'DECLINED' });
    const declineRes = mockRes();
    await (companionController as any).declineDelegation(convId, delId, { headers: actorHeaders } as any, declineRes, declineBody);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      path: `/internal/learning-companion/conversations/${convId}/delegations/${delId}/decline`,
      requestId: reqId,
      body: declineBody,
    }));
    expect(declineRes.status).toHaveBeenCalledWith(200);

    // 4. Research tasks list forwards allowlisted scope=active and rejects unknown query params
    dummyAi.request.mockResolvedValueOnce({ items: [], nextCursor: null });
    const tasksRes = mockRes();
    await (companionController as any).listStandaloneResearch({ headers: actorHeaders } as any, tasksRes, { scope: 'active' });
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: '/internal/learning-research/tasks?scope=active',
    }));
    expect(tasksRes.status).toHaveBeenCalledWith(200);

    await expect(
      (companionController as any).listStandaloneResearch({ headers: actorHeaders } as any, mockRes(), { scope: 'evil' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('aligns contexts/resolve cap to 5 refs, accepts 512-char delegation cursor, and forwards research list limit', async () => {
    const fiveRefs = Array.from({ length: 5 }, (_, idx) => ({ kind: 'SKILL_ROADMAP' as const, id: `roadmap.skill.${idx}` }));
    const resFive = mockRes();
    await companionController.resolveContexts({ headers: actorHeaders } as any, resFive, { refs: fiveRefs });
    expect(resFive.status).toHaveBeenCalledWith(200);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      path: '/internal/learning-companion/contexts/resolve',
      body: { refs: fiveRefs },
    }));

    const sixRefs = [...fiveRefs, { kind: 'SKILL_ROADMAP' as const, id: 'roadmap.skill.5' }];
    await expect(
      companionController.resolveContexts({ headers: actorHeaders } as any, mockRes(), { refs: sixRefs }),
    ).rejects.toMatchObject({ status: 400 });

    const convId = '11111111-1111-4111-8111-111111111111';
    const longCursor = 'c'.repeat(512);
    dummyAi.request.mockResolvedValueOnce({ items: [], nextCursor: null });
    const delRes = mockRes();
    await (companionController as any).listDelegations(convId, { headers: actorHeaders } as any, delRes, longCursor);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: `/internal/learning-companion/conversations/${convId}/delegations?cursor=${longCursor}`,
    }));

    dummyAi.request.mockResolvedValueOnce({ items: [], nextCursor: null });
    const limitRes = mockRes();
    await (companionController as any).listStandaloneResearch(
      { headers: actorHeaders } as any,
      limitRes,
      { scope: 'active', limit: '5' },
    );
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: '/internal/learning-research/tasks?scope=active&limit=5',
    }));
  });

  it('routes unified AI history, tasks, sessions, artifacts, and preferences through facade validation', async () => {
    const convId = '11111111-1111-4111-8111-111111111111';
    const sessionId = '22222222-2222-4222-8222-222222222222';
    const reqId = '33333333-3333-4333-8333-333333333333';
    const artifactId = '44444444-4444-4444-8444-444444444444';
    const prefId = '55555555-5555-4555-8555-555555555555';
    const taskId = '66666666-6666-4666-8666-666666666666';

    const histRes = mockRes();
    await companionController.getUnifiedHistory({ headers: actorHeaders } as any, histRes, { limit: '10', kind: 'CONVERSATION' });
    expect(histRes.status).toHaveBeenCalledWith(200);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      path: '/internal/learning-companion/history?limit=10&kind=CONVERSATION',
    }));
    await expect(
      companionController.getUnifiedHistory({ headers: actorHeaders } as any, mockRes(), { ownerId: 'evil' }),
    ).rejects.toMatchObject({ status: 400 });

    const taskListRes = mockRes();
    await companionController.getUnifiedTasks({ headers: actorHeaders } as any, taskListRes, { limit: '5' });
    expect(taskListRes.status).toHaveBeenCalledWith(200);

    const startRes = mockRes();
    await companionController.startStudySession(convId, { headers: actorHeaders } as any, startRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1, goal: 'Ôn SQL',
    });
    expect(startRes.status).toHaveBeenCalledWith(202);

    const respRes = mockRes();
    await companionController.respondStudySession(convId, sessionId, { headers: actorHeaders } as any, respRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1, response: 'INNER JOIN',
    });
    expect(respRes.status).toHaveBeenCalledWith(202);

    const hintRes = mockRes();
    await companionController.hintStudySession(convId, sessionId, { headers: actorHeaders } as any, hintRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1,
    });
    expect(hintRes.status).toHaveBeenCalledWith(202);

    const revealRes = mockRes();
    await companionController.revealStudySession(convId, sessionId, { headers: actorHeaders } as any, revealRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1,
    });
    expect(revealRes.status).toHaveBeenCalledWith(202);

    const cancelSessionRes = mockRes();
    await companionController.cancelStudySession(convId, sessionId, { headers: actorHeaders } as any, cancelSessionRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1,
    });
    expect(cancelSessionRes.status).toHaveBeenCalledWith(200);

    const getTaskRes = mockRes();
    await companionController.getUnifiedTask(convId, taskId, { headers: actorHeaders } as any, getTaskRes);
    expect(getTaskRes.status).toHaveBeenCalledWith(200);

    const cancelTaskRes = mockRes();
    await companionController.cancelUnifiedTask(convId, taskId, { headers: actorHeaders } as any, cancelTaskRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1,
    });
    expect(cancelTaskRes.status).toHaveBeenCalledWith(200);

    const artRes = mockRes();
    await companionController.getUnifiedArtifact(convId, artifactId, { headers: actorHeaders } as any, artRes);
    expect(artRes.status).toHaveBeenCalledWith(200);

    const delArtRes = mockRes();
    await companionController.deleteUnifiedArtifact(convId, artifactId, { headers: actorHeaders } as any, delArtRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1,
    });
    expect(delArtRes.status).toHaveBeenCalledWith(200);
    expect(dummyAi.request).toHaveBeenCalledWith(expect.objectContaining({
      method: 'DELETE',
      path: `/internal/learning-companion/conversations/${convId}/artifacts/${artifactId}`,
      requestId: reqId,
    }));

    const prefListRes = mockRes();
    await companionController.getPreferences({ headers: actorHeaders } as any, prefListRes);
    expect(prefListRes.status).toHaveBeenCalledWith(200);

    const prefConfirmRes = mockRes();
    await companionController.confirmPreference({ headers: actorHeaders } as any, prefConfirmRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 0, confirmed: true, preference: { kind: 'AVAILABILITY', value: 20 },
    });
    expect(prefConfirmRes.status).toHaveBeenCalledWith(200);

    const prefForgetRes = mockRes();
    await companionController.forgetPreference(prefId, { headers: actorHeaders } as any, prefForgetRes, {
      schemaVersion: 1, requestId: reqId, expectedRevision: 1,
    });
    expect(prefForgetRes.status).toHaveBeenCalledWith(200);
  });

  it('admits EDIT_OWNED_ROADMAP through Owner when companion roadmapAction prepares PREPARE_ITEM_EDIT', async () => {
    const convId = '11111111-1111-4111-8111-111111111111';
    const reqId = '22222222-2222-4222-8222-222222222222';
    const turnId = '33333333-3333-4333-8333-333333333333';
    const planId = '1682db3a-7e53-4b86-b55c-11706c35e9b6';
    const commandId = 'f159aa8a-56e8-4493-844c-ce4736133e56';
    const groupId = 'bc7924e0-2983-46e6-b7d7-ae8aeefb6d26';
    const preparedEdit = {
      actorId: actorHeaders['x-user-id'],
      conversationId: convId,
      turnId,
      requestId: reqId,
      taskId: '44444444-4444-4444-8444-444444444444',
      taskRequestHash: 'b'.repeat(64),
      kind: 'EDIT_OWNED_ROADMAP' as const,
      operations: ['ITEM_ADD' as const],
      consent: { termsVersion: 'operator-v4', profileVersion: 'public-goal-v2', accepted: true },
    };
    dummyAi.request.mockResolvedValueOnce(preparedEdit).mockResolvedValueOnce({ conversationId: convId, turnId, taskId: preparedEdit.taskId, revision: 2 });

    const res = mockRes();
    await companionController.roadmapAction(convId, { headers: actorHeaders } as any, res, {
      action: 'PREPARE_ITEM_EDIT',
      requestId: reqId,
      expectedRevision: 1,
      unifiedTurnId: turnId,
      operation: 'ITEM_ADD',
      recipe: {
        schemaVersion: 2,
        planId,
        expectedRevision: 1,
        mode: 'ITEM_ADD',
        itemId: 'docker',
        sourceRoadmapId: 'roadmap.backend',
        sourcePlacementId: 'placement.docker',
        groupId,
        importance: 'RECOMMENDED',
      },
      operatorConsent: { termsVersion: 'operator-v4', profileVersion: 'public-goal-v2', accepted: true },
    });

    expect(dummyOwners.admit).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: actorHeaders['x-user-id'] }),
      expect.objectContaining({
        taskId: preparedEdit.taskId,
        requestHash: preparedEdit.taskRequestHash,
        kind: 'EDIT_OWNED_ROADMAP',
        operations: ['ITEM_ADD'],
        profileVersion: 'public-goal-v2',
      }),
    );
    expect(res.status).toHaveBeenCalledWith(202);
  });
});
