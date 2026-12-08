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
      retrievalTimeoutMs: 3000, turnsPerActorDay: null, turnsPerProfileDay: null, payloadRetentionDays: 365, metadataRetentionDays: 365,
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

  it('accepts a Unified turn binding while forwarding only the Gateway actor', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const body = {
      requestId: '33333333-3333-4333-8333-333333333333', expectedRevision: 3, goal: 'Learn Postgres safely',
      unifiedTurnId: '22222222-2222-4222-8222-222222222222',
      operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true },
    };
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-1' } };

    await expect(controller.prepareRoadmapAction(conversationId, req, body)).resolves.toMatchObject({ success: true, code: 200 });
    expect(dummyCompanion.prepareRoadmapAction).toHaveBeenCalledWith(
      { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, conversationId, body);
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

  it('routes unified history, tasks, sessions, artifacts, and preferences with safe validation', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const sessionId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const artifactId = '44444444-4444-4444-8444-444444444444';
    const preferenceId = '55555555-5555-4555-8555-555555555555';
    const taskId = '66666666-6666-4666-8666-666666666666';
    const req = { headers: { 'x-user-id': 'learner-1', 'x-user-role': 'learner', 'x-trace-id': 'trace-u' } } as any;

    const companion = { ...dummyCompanion, notifyJobEnqueued: vi.fn() };
    const workspace = {
      history: vi.fn(async () => ({ schemaVersion: 1, items: [], nextCursor: null })),
      tasks: vi.fn(async () => ({ schemaVersion: 1, items: [], nextCursor: null })),
      artifact: vi.fn(async () => ({ schemaVersion: 1, id: artifactId, status: 'AVAILABLE' })),
      deleteArtifact: vi.fn(async () => ({ schemaVersion: 1, id: artifactId, status: 'DELETED' })),
      preferences: vi.fn(async () => ({ schemaVersion: 1, items: [] })),
      confirmPreference: vi.fn(async () => ({ schemaVersion: 1, items: [] })),
      forgetPreference: vi.fn(async () => ({ schemaVersion: 1, deleted: true })),
    } as any;
    const study = {
      start: vi.fn(async () => ({ id: sessionId, revision: 1 })),
      get: vi.fn(async () => ({ id: sessionId, revision: 1 })),
      respond: vi.fn(async () => ({ id: sessionId, revision: 2 })),
      hint: vi.fn(async () => ({ id: sessionId, revision: 2 })),
      reveal: vi.fn(async () => ({ id: sessionId, revision: 2 })),
      cancel: vi.fn(async () => ({ id: sessionId, status: 'CANCELLED' })),
    } as any;
    const children = {
      get: vi.fn(async () => ({ id: taskId, status: 'RUNNING' })),
      cancel: vi.fn(async () => ({ id: taskId, status: 'CANCELLED' })),
    } as any;
    const unifiedController = new CompanionController(companion, workspace, study, children);

    await expect(unifiedController.getUnifiedHistory(req, { limit: '10', kind: 'CONVERSATION' })).resolves.toMatchObject({ success: true, code: 200 });
    expect(workspace.history).toHaveBeenCalledWith({ userId: 'learner-1', userRole: 'learner', traceId: 'trace-u' },
      { schemaVersion: 1, limit: 10, kind: 'CONVERSATION' });
    await expect(unifiedController.getUnifiedHistory(req, { ownerId: 'foreign' })).rejects.toMatchObject({ status: 400, response: { data: { reason: 'INVALID_INPUT' } } });

    await expect(unifiedController.getUnifiedTasks(req, { limit: '5' })).resolves.toMatchObject({ success: true, code: 200 });
    await expect(unifiedController.startStudySession(conversationId, req, { schemaVersion: 1, requestId, expectedRevision: 1, goal: 'Ôn SQL' }))
      .resolves.toMatchObject({ success: true, code: 202 });
    expect(companion.notifyJobEnqueued).toHaveBeenCalledTimes(1);
    await expect(unifiedController.respondStudySession(conversationId, sessionId, req, { schemaVersion: 1, requestId, expectedRevision: 1, response: 'SELECT JOIN' }))
      .resolves.toMatchObject({ success: true, code: 202 });
    expect(companion.notifyJobEnqueued).toHaveBeenCalledTimes(2);
    await expect(unifiedController.hintStudySession(conversationId, sessionId, req, { schemaVersion: 1, requestId, expectedRevision: 1 }))
      .resolves.toMatchObject({ success: true, code: 202 });
    await expect(unifiedController.revealStudySession(conversationId, sessionId, req, { schemaVersion: 1, requestId, expectedRevision: 1 }))
      .resolves.toMatchObject({ success: true, code: 202 });
    await expect(unifiedController.cancelStudySession(conversationId, sessionId, req, { schemaVersion: 1, requestId, expectedRevision: 1 }))
      .resolves.toMatchObject({ success: true, code: 200 });
    await expect(unifiedController.getStudySession(conversationId, sessionId, req)).resolves.toMatchObject({ success: true, code: 200 });

    await expect(unifiedController.getUnifiedTask(conversationId, taskId, req)).resolves.toMatchObject({ success: true, code: 200 });
    await expect(unifiedController.cancelUnifiedTask(conversationId, taskId, req, { schemaVersion: 1, requestId, expectedRevision: 1 }))
      .resolves.toMatchObject({ success: true, code: 200 });

    await expect(unifiedController.getUnifiedArtifact(conversationId, artifactId, req)).resolves.toMatchObject({ success: true, code: 200 });
    await expect(unifiedController.deleteUnifiedArtifact(conversationId, artifactId, req, { schemaVersion: 1, requestId, expectedRevision: 1 }))
      .resolves.toMatchObject({ success: true, code: 200 });

    await expect(unifiedController.getPreferences(req)).resolves.toMatchObject({ success: true, code: 200 });
    await expect(unifiedController.confirmPreference(req, { schemaVersion: 1, requestId, expectedRevision: 0, confirmed: true,
      preference: { kind: 'AVAILABILITY', value: 20 } })).resolves.toMatchObject({ success: true, code: 200 });
    await expect(unifiedController.forgetPreference(preferenceId, req, { schemaVersion: 1, requestId, expectedRevision: 1 }))
      .resolves.toMatchObject({ success: true, code: 200 });
  });
});
