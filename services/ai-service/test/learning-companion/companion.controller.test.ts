import { describe, expect, it, vi } from 'vitest';
import { CompanionController } from '../../src/learning-companion/companion.controller.js';
import { AgentRuntimeError } from '../../src/agent/agent-runtime.error.js';

describe('CompanionController (AI Service)', () => {
  const dummyCompanion = {
    config: { enabled: true, mode: 'GEMINI' },
    listConversations: vi.fn(async () => ({ items: [], nextCursor: null })),
    createConversation: vi.fn(async () => ({ id: 'conv-1', revision: 1 })),
    getConversation: vi.fn(async () => ({ id: 'conv-1', turns: [] })),
    deleteConversation: vi.fn(async () => ({ id: 'conv-1', status: 'DELETED' })),
    createTurn: vi.fn(async () => ({ id: 'turn-1', status: 'QUEUED' })),
    getTurn: vi.fn(async () => ({ id: 'turn-1', status: 'COMPLETED' })),
    cancelTurn: vi.fn(async () => ({ id: 'turn-1', status: 'CANCELLED' })),
    prepareRoadmapAction: vi.fn(async () => ({ taskId: 'task-1', requestId: 'req-1' })),
    bindAdmittedRoadmapAction: vi.fn(async () => ({ taskId: 'task-1', accepted: true })),
    recoverRoadmapAction: vi.fn(async () => ({ taskId: 'task-1', recovered: true })),
    revealCompanionPractice: vi.fn(async () => ({ revealed: true })),
    authorizeAttachment: vi.fn(async () => ({ allowed: true })),
  } as any;

  const controller = new CompanionController(dummyCompanion);

  it('returns companion capabilities', () => {
    const res = controller.capabilities({ headers: { 'x-trace-id': 'trace-1' } } as any);
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: { enabled: true, mode: 'GEMINI' },
      trace_id: 'trace-1',
    });
  });

  it('creates conversation and returns accepted response', async () => {
    const req = {
      headers: {
        'x-user-id': 'learner-1',
        'x-user-role': 'learner',
        'x-trace-id': 'trace-1',
      },
    } as any;
    const body = {
      requestId: '11111111-1111-4111-8111-111111111111',
      consent: {
        termsVersion: 'companion-free-general-20261024-v1',
        profileVersion: 'companion-general-live-dev-v1',
        accepted: true,
      },
    };

    const res = await controller.createConversation(req, body);
    expect(res.success).toBe(true);
    expect(res.code).toBe(201);
    expect(res.data).toEqual({ id: 'conv-1', revision: 1 });
  });

  it('authorizes attachment with expected payload', async () => {
    const req = { headers: { 'x-trace-id': 'trace-1' } } as any;
    const res = await controller.authorizeAttachment(req, {
      ownerId: '11111111-1111-4111-8111-111111111111',
      conversationId: '22222222-2222-4222-8222-222222222222',
      operation: 'READ',
    });
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: { allowed: true },
    });
  });

  it('maps AgentRuntimeError safely without leaking internals', async () => {
    const failingCompanion = {
      ...dummyCompanion,
      getConversation: vi.fn(async () => {
        throw new AgentRuntimeError('NOT_FOUND', 404);
      }),
    };
    const failingController = new CompanionController(failingCompanion);
    const req = {
      headers: {
        'x-user-id': 'learner-1',
        'x-user-role': 'learner',
        'x-trace-id': 'trace-1',
      },
    } as any;

    await expect(failingController.getConversation('conv-1', req))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 404,
          data: { reason: 'NOT_FOUND' },
          trace_id: 'trace-1',
        },
        status: 404,
      });
  });
});
