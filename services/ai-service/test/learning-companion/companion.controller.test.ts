import { describe, expect, it, vi } from 'vitest';
import { companionCapabilitiesSchema } from '@lms/types';
import { CompanionController } from '../../src/learning-companion/companion.controller.js';
import { AgentRuntimeError } from '../../src/agent-core/agent-runtime.error.js';

describe('CompanionController (AI Service)', () => {
  const capabilities = {
    enabled: true,
    mode: 'READ_ONLY',
    reason: 'READY',
    termsVersion: 'terms-v1',
    profileVersion: 'profile-v1',
    features: { history: true, actions: true, context: true, practice: false, images: false, memory: false },
    bounds: {
      textChars: 4000, requestBytes: 16384, answerChars: 12000, answerTokens: 3000, historyMessages: 16,
      inputTokens: 12000, passages: 6, contextRefs: 5, supportingCards: 3, relatedCards: 3, turnTimeoutMs: 90000,
      retrievalTimeoutMs: 3000, turnsPerActorDay: null, turnsPerProfileDay: null, payloadRetentionDays: 7, metadataRetentionDays: 30,
    },
  };
  const dummyCompanion = {
    capabilities: vi.fn(() => capabilities),
    resolveContexts: vi.fn(async () => ({ contexts: [], rejected: [] })),
    listConversations: vi.fn(async () => ({ items: [], nextCursor: null })),
    createConversation: vi.fn(async () => ({ id: 'conv-1', revision: 1 })),
    updateConversationConsent: vi.fn(async () => ({ conversationId: 'conv-1', revision: 1 })),
    getConversation: vi.fn(async () => ({ id: 'conv-1', turns: [] })),
    deleteConversation: vi.fn(async () => ({ id: 'conv-1', status: 'DELETED' })),
    createTurn: vi.fn(async () => ({ id: 'turn-1', status: 'QUEUED' })),
    getTurn: vi.fn(async () => ({ id: 'turn-1', status: 'COMPLETED' })),
    getTurnByRequest: vi.fn(async () => ({ turnId: 'turn-1', revision: 2 })),
    cancelTurn: vi.fn(async () => ({ id: 'turn-1', status: 'CANCELLED' })),
    prepareRoadmapAction: vi.fn(async () => ({ taskId: 'task-1', requestId: 'req-1' })),
    selectComposedAction: vi.fn(async () => ({ action: { lane: 'NATIVE_CLONE', sourceRoadmapId: 'data-engineering' } })),
    bindAdmittedRoadmapAction: vi.fn(async () => ({ taskId: 'task-1', accepted: true })),
    recoverRoadmapAction: vi.fn(async () => ({ taskId: 'task-1', recovered: true })),
    revealCompanionPractice: vi.fn(async () => ({ revealed: true })),
    authorizeAttachment: vi.fn(async () => ({ allowed: true })),
  } as any;

  const controller = new CompanionController(dummyCompanion);

  it('looks up only the original request in the authenticated conversation', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } };
    expect(await controller.getTurnByRequest(conversationId, req, { requestId })).toMatchObject({ success: true });
    expect(dummyCompanion.getTurnByRequest).toHaveBeenCalledExactlyOnceWith(
      { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, conversationId, requestId);
    await expect(controller.getTurnByRequest(conversationId, req, { requestId, ownerId: 'foreign' })).rejects.toBeDefined();
    expect(dummyCompanion.getTurnByRequest).toHaveBeenCalledOnce();
  });

  it('validates exact composition selection and forwards only the authenticated actor', async () => {
    const body = { action: 'SELECT_COMPOSED_ACTION', requestId: '33333333-3333-4333-8333-333333333333', expectedRevision: 2,
      selection: { originTurnId: '22222222-2222-4222-8222-222222222222', expectedTurnRevision: 2,
        compositionRevision: 1, displayedSetFingerprint: 'a'.repeat(64), ref: { kind: 'PUBLIC_ROADMAP', id: 'data-engineering' } },
      operation: 'CLONE' };
    const response = await controller.selectComposedAction('11111111-1111-4111-8111-111111111111',
      { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } }, body);
    expect(response.code).toBe(200);
    expect(dummyCompanion.selectComposedAction).toHaveBeenCalledWith(
      { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, '11111111-1111-4111-8111-111111111111', body);
  });

  it('resolves up to five local context refs using the authenticated actor and rejects a sixth', async () => {
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } };
    const refs = ['roadmap.java', 'roadmap.python', 'roadmap.sql', 'roadmap.react', 'roadmap.node']
      .map((id) => ({ kind: 'SKILL_ROADMAP' as const, id }));
    const body = { refs };
    const res = await controller.resolveContexts(req, body);
    expect(res).toMatchObject({ success: true, data: { contexts: [], rejected: [] } });
    expect(dummyCompanion.resolveContexts).toHaveBeenCalledExactlyOnceWith(
      { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, refs);
    await expect(controller.resolveContexts(req, { refs: [...refs, { kind: 'SKILL_ROADMAP', id: 'roadmap.go' }] })).rejects.toBeDefined();
    expect(dummyCompanion.resolveContexts).toHaveBeenCalledOnce();
  });

  it('returns companion capabilities', async () => {
    const res = await controller.capabilities({ headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any);
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: capabilities,
      trace_id: 'trace-1',
    });
    expect(companionCapabilitiesSchema.parse(res.data)).toEqual(capabilities);
    expect(dummyCompanion.capabilities).toHaveBeenCalledWith({ userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' });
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
        scope: 'CHAT_ONLY',
      },
    };

    const res = await controller.createConversation(req, body);
    expect(res.success).toBe(true);
    expect(res.code).toBe(201);
    expect(res.data).toEqual({ id: 'conv-1', revision: 1 });
  });

  it('validates and forwards the versioned shared consent scope', async () => {
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any;
    const body = { expectedRevision: 1, consent: {
      termsVersion: 'companion-free-general-20261024-v1', profileVersion: 'companion-general-live-dev-v1', accepted: true,
      scope: 'CHAT_AND_ROADMAP_SUGGESTIONS',
      operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true },
    } };
    await expect(controller.updateConversationConsent('conv-1', req, body)).resolves.toMatchObject({ success: true, code: 200 });
    expect(dummyCompanion.updateConversationConsent).toHaveBeenCalledWith(
      { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, 'conv-1', body);
    await expect(controller.updateConversationConsent('conv-1', req, { ...body, consent: { ...body.consent, scope: 'UNKNOWN' } }))
      .rejects.toBeDefined();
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
          message: 'Không tìm thấy thông tin được yêu cầu.',
          data: { reason: 'NOT_FOUND' },
          trace_id: 'trace-1',
        },
        status: 404,
      });
  });

  it('redacts unknown AgentRuntimeError codes while preserving their failure status', async () => {
    const failingCompanion = {
      ...dummyCompanion,
      getConversation: vi.fn(async () => {
        throw new AgentRuntimeError('INTERNAL_DB_ERROR', 503);
      }),
    };
    const failingController = new CompanionController(failingCompanion);
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } } as any;

    await expect(failingController.getConversation('conv-1', req))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 503,
          message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.',
          data: { reason: 'UNAVAILABLE' },
          trace_id: 'trace-1',
        },
        status: 503,
      });
  });

  it('maps unknown errors to safe fallback without leaking architecture names or raw error codes', async () => {
    const failingCompanion = {
      ...dummyCompanion,
      getConversation: vi.fn(async () => {
        const error = new Error('Database connection failed to ep-red-resonance');
        (error as any).code = 'toString';
        throw error;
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
          code: 503,
          message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.',
          data: { reason: 'UNAVAILABLE' },
          trace_id: 'trace-1',
        },
        status: 503,
      });
  });
});
