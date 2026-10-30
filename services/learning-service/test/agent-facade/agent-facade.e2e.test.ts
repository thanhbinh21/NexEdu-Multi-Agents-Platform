import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash, deriveAgentTaskId, type VerifiedUserIntent } from '@lms/nestjs-common';
import { PersonalRoadmapError } from '../../src/roadmap/personal-roadmap-command.js';
import {
  LearningCompanionFacadeController,
  LearningOperatorFacadeController,
} from '../../src/agent-facade/agent-facade.controller.js';
import { AgentAiClient } from '../../src/agent-facade/ai-client.js';

describe('G1 WP08 End-to-End Inter-Process Integration & Safety Gates', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const traceId = 'trace-wp08-e2e';
  const actorHeaders = {
    'x-user-id': userId,
    'x-user-role': 'learner',
    'x-trace-id': traceId,
  };

  const mockRes = () => {
    const res: any = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    return res;
  };

  // Simulated AI service and Owner states
  const aiTasks = new Map<string, any>();
  const aiOperations = new Map<string, any>();
  const aiConversations = new Map<string, any>();
  const aiTurns = new Map<string, any>();
  const ownerFences = new Map<string, any>();
  const ownerCommands = new Map<string, any>();

  const mockAiClient: AgentAiClient = {
    baseUrl: 'http://ai-service:3007',
    serviceKey: vi.fn(),
    request: vi.fn(async (opts) => {
      // Operator endpoints
      if (opts.path === '/internal/learning-operator/capabilities') {
        return { enabled: true, version: 'part2-development-fixture-v1' };
      }
      if (opts.path === '/internal/learning-operator/tasks' && opts.method === 'POST') {
        const { input, rawAdmission } = opts.body;
        const taskId = rawAdmission.taskId;
        const task = {
          taskId,
          revision: 1,
          kind: input.kind,
          status: 'QUEUED',
          executionMode: 'OPERATOR',
          reviewedGoal: input.goal,
          budget: { reservedUsdMicros: '0', actualUsdMicros: '0' },
          counters: { decisions: 0, tools: 0 },
        };
        aiTasks.set(taskId, task);
        return task;
      }
      if (opts.path.startsWith('/internal/learning-operator/tasks/') && opts.path.endsWith('/confirm')) {
        const taskId = opts.path.split('/')[4]!;
        const { input, ownerAck } = opts.body;
        const task = aiTasks.get(taskId);
        if (!task) throw { status: 404, code: 'NOT_FOUND' };
        task.status = 'APPLY_QUEUED';
        task.revision += 1;
        aiOperations.set(input.operationId, { status: 'CONFIRMED', ownerAck });
        return task;
      }
      if (opts.path.startsWith('/internal/learning-operator/tasks/') && opts.path.endsWith('/cancel')) {
        const taskId = opts.path.split('/')[4]!;
        const task = aiTasks.get(taskId);
        if (!task) throw { status: 404, code: 'NOT_FOUND' };
        task.status = 'CANCELLED';
        task.revision += 1;
        return task;
      }
      // Companion endpoints
      if (opts.path === '/internal/learning-companion/conversations' && opts.method === 'POST') {
        const conv = { id: opts.body.requestId, revision: 1, status: 'ACTIVE' };
        aiConversations.set(conv.id, conv);
        return conv;
      }
      if (opts.path.includes('/actions/roadmap/prepare')) {
        const convId = opts.path.split('/')[4]!;
        const turnId = randomUUID();
        const taskId = deriveAgentTaskId(opts.actor.userId, opts.body.requestId);
        const prep = {
          actorId: opts.actor.userId,
          conversationId: convId,
          turnId,
          requestId: opts.body.requestId,
          taskId,
          taskRequestHash: serviceBodyHash(opts.body),
          consent: opts.body.operatorConsent,
        };
        aiTurns.set(turnId, { ...prep, status: 'QUEUED' });
        return prep;
      }
      if (opts.path.includes('/actions/roadmap/bind')) {
        const { requestId, rawAdmission } = opts.body;
        return { actionId: requestId, taskId: rawAdmission.taskId, accepted: true };
      }
      return { ok: true };
    }),
  } as any;

  const mockOwners = {
    admit: vi.fn(async (_intent: VerifiedUserIntent, input: any) => {
      const existing = ownerFences.get(input.taskId);
      if (existing) {
        if (existing.requestHash !== input.requestHash) {
          throw new PersonalRoadmapError('REQUEST_MISMATCH', 409);
        }
        existing.replayed = true;
        return { ...existing };
      }
      const fence = {
        taskId: input.taskId,
        requestId: input.requestId,
        requestHash: input.requestHash,
        status: 'QUEUED',
        controlEpoch: 1,
        replayed: false,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      };
      ownerFences.set(input.taskId, fence);
      return fence;
    }),
    confirm: vi.fn(async (_intent: VerifiedUserIntent, input: any) => {
      const fence = ownerFences.get(input.taskId);
      if (!fence || fence.status === 'CANCELLED') {
        throw new PersonalRoadmapError('STALE_TASK', 409);
      }
      const command = {
        taskId: input.taskId,
        commandId: randomUUID(),
        operationId: input.operationId,
        proposalRevision: input.proposalRevision,
        recipeHash: input.recipeHash,
        effectiveHash: input.effectiveHash,
        ownerEpoch: fence.controlEpoch,
        status: 'CONFIRMED',
      };
      ownerCommands.set(command.commandId, command);
      return command;
    }),
    invalidate: vi.fn(async (_intent: VerifiedUserIntent, input: any) => {
      const fence = ownerFences.get(input.taskId);
      if (fence) {
        fence.status = 'CANCELLED';
        fence.controlEpoch += 1;
      }
      return { taskId: input.taskId, action: 'CANCEL', ownerEpoch: fence?.controlEpoch ?? 1 };
    }),
  } as any;

  const operatorController = new LearningOperatorFacadeController(mockAiClient, mockOwners);
  const companionController = new LearningCompanionFacadeController(mockAiClient, mockOwners);

  it('Gate B1: Starts Agent 1 Operator task across Learning Owner and AI Service boundaries', async () => {
    const requestId = '22222222-2222-4222-8222-222222222222';
    const body = {
      requestId,
      kind: 'GOAL_TO_SKILLS',
      goal: 'Học lập trình microservices với NestJS và Kafka',
      consent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };
    const req = { headers: actorHeaders } as any;
    const res = mockRes();

    await operatorController.start(req, res, body);

    expect(res.status).toHaveBeenCalledWith(201);
    const expectedTaskId = deriveAgentTaskId(userId, requestId);
    expect(ownerFences.has(expectedTaskId)).toBe(true);
    expect(aiTasks.has(expectedTaskId)).toBe(true);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({
        taskId: expectedTaskId,
        status: 'QUEUED',
        kind: 'GOAL_TO_SKILLS',
      }),
    }));
  });

  it('Gate B2: Replay of same start request preserves exact task and returns truthful admission', async () => {
    const requestId = '22222222-2222-4222-8222-222222222222';
    const body = {
      requestId,
      kind: 'GOAL_TO_SKILLS',
      goal: 'Học lập trình microservices với NestJS và Kafka',
      consent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };
    const req = { headers: actorHeaders } as any;
    const res = mockRes();

    await operatorController.start(req, res, body);

    expect(res.status).toHaveBeenCalledWith(201);
    const expectedTaskId = deriveAgentTaskId(userId, requestId);
    expect(ownerFences.get(expectedTaskId).replayed).toBe(true);
  });

  it('Gate B3: Request ID collision with altered payload rejects closed with 409 REQUEST_MISMATCH', async () => {
    const requestId = '22222222-2222-4222-8222-222222222222';
    const alteredBody = {
      requestId,
      kind: 'GOAL_TO_SKILLS',
      goal: 'Nội dung mục tiêu hoàn toàn khác',
      consent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };
    const req = { headers: actorHeaders } as any;
    const res = mockRes();

    await expect(operatorController.start(req, res, alteredBody)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('Gate B4: Exact confirmation transitions owner fence and notifies AI Service', async () => {
    const requestId = '22222222-2222-4222-8222-222222222222';
    const taskId = deriveAgentTaskId(userId, requestId);
    const confirmBody = {
      requestId: '33333333-3333-4333-8333-333333333333',
      expectedTaskRevision: 1,
      operationId: '44444444-4444-4444-8444-444444444444',
      proposalRevision: 1,
      recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64),
    };
    const req = { headers: actorHeaders } as any;
    const res = mockRes();

    await operatorController.confirm(taskId, req, res, confirmBody);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(mockOwners.confirm).toHaveBeenCalled();
    const task = aiTasks.get(taskId);
    expect(task.status).toBe('APPLY_QUEUED');
  });

  it('Gate B5: Cancellation race revokes pending grant and prevents late execute', async () => {
    const requestId = '55555555-5555-4555-8555-555555555555';
    const taskId = deriveAgentTaskId(userId, requestId);
    ownerFences.set(taskId, {
      taskId,
      requestId,
      requestHash: 'f'.repeat(64),
      status: 'ADMITTED',
      controlEpoch: 1,
    });
    aiTasks.set(taskId, { taskId, status: 'WAITING_CONFIRMATION', revision: 1 });

    const cancelBody = {
      requestId: '66666666-6666-4666-8666-666666666666',
      expectedTaskRevision: 1,
    };
    const req = { headers: actorHeaders } as any;
    const res = mockRes();

    await operatorController.cancel(taskId, req, res, cancelBody);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(ownerFences.get(taskId).status).toBe('CANCELLED');
    expect(aiTasks.get(taskId).status).toBe('CANCELLED');

    // Attempting a late confirm on cancelled task fails closed
    const lateConfirm = {
      requestId: '77777777-7777-4777-8777-777777777777',
      expectedTaskRevision: 1,
      operationId: '88888888-8888-4888-8888-888888888888',
      proposalRevision: 1,
      recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64),
    };
    await expect(operatorController.confirm(taskId, req, res, lateConfirm)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('Gate A & B: Companion conversational turn leading to roadmap action prepare/admit/bind', async () => {
    const convReqId = '99999999-9999-4999-8999-999999999999';
    const req = { headers: actorHeaders } as any;
    const res1 = mockRes();

    // Create conversation
    await companionController.createConversation(req, res1, {
      requestId: convReqId,
      consent: {
        termsVersion: 'companion-free-general-20261024-v1',
        profileVersion: 'companion-general-live-dev-v1',
        accepted: true,
      },
    });
    expect(res1.status).toHaveBeenCalledWith(201);
    expect(aiConversations.has(convReqId)).toBe(true);

    // Roadmap action from companion
    const actionReqId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const res2 = mockRes();
    const actionBody = {
      requestId: actionReqId,
      expectedRevision: 1,
      goal: 'Học Golang backend',
      operatorConsent: {
        termsVersion: 'operator-gemini-development-v1',
        profileVersion: 'part2-gemini-free-v1',
        accepted: true,
      },
    };

    await companionController.roadmapAction(convReqId, req, res2, actionBody);

    expect(res2.status).toHaveBeenCalledWith(201);
    const expectedTaskId = deriveAgentTaskId(userId, actionReqId);
    expect(ownerFences.has(expectedTaskId)).toBe(true);
    expect(res2.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({
        accepted: true,
        taskId: expectedTaskId,
      }),
    }));
  });
});
