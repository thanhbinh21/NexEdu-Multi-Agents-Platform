import { describe, expect, it, vi } from 'vitest';
import { CompanionController } from '../../src/learning-companion/companion.controller.js';

function harness(userRole = 'learner') {
  const companion = {
    capabilities: vi.fn().mockResolvedValue({ enabled: false, mode: 'OFF' }),
    createConversation: vi.fn().mockResolvedValue({ conversationId: '00000000-0000-4000-8000-000000000001', revision: 1 }),
    listConversations: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    prepareRoadmapAction: vi.fn().mockResolvedValue({
      conversationId: '00000000-0000-4000-8000-000000000001',
      turnId: '00000000-0000-4000-8000-000000000002',
      taskId: '00000000-0000-4000-8000-000000000003',
      revision: 2,
    }),
  } as never;
  const controller = new CompanionController(companion);
  const req = { user: { userId: 'student-1', userRole }, headers: { 'x-trace-id': 'trace-companion-test' } } as never;
  let status = 0;
  let body: unknown;
  const res = { status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return value; } } as never;
  return { companion: companion as {
    capabilities: ReturnType<typeof vi.fn>;
    createConversation: ReturnType<typeof vi.fn>;
    listConversations: ReturnType<typeof vi.fn>;
    prepareRoadmapAction: ReturnType<typeof vi.fn>;
  }, controller, req, res, read: () => ({ status, body }) };
}

describe('Learning Companion controller contract', () => {
  it('returns the standard response envelope and forwards the gateway actor', async () => {
    const { companion, controller, req, res, read } = harness();
    const result = await controller.capabilities(req, res);

    expect(result).toMatchObject({ success: true, code: 200, trace_id: 'trace-companion-test', data: { enabled: false } });
    expect(read().status).toBe(200);
    expect(companion.capabilities).toHaveBeenCalledWith({ userId: 'student-1', userRole: 'learner', traceId: 'trace-companion-test' });
  });

  it('validates consent input before persistence and rejects oversized bodies', async () => {
    const first = harness();
    await first.controller.createConversation(first.req, first.res, {
      requestId: '00000000-0000-4000-8000-000000000002',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
    });
    expect(first.read().status).toBe(201);
    expect(first.companion.createConversation).toHaveBeenCalledOnce();

    const invalid = harness();
    await invalid.controller.createConversation(invalid.req, invalid.res, { requestId: 'invalid', consent: {} });
    expect(invalid.read()).toMatchObject({ status: 400, body: { success: false, data: { reason: 'INVALID_INPUT' } } });
    expect(invalid.companion.createConversation).not.toHaveBeenCalled();

    const oversized = harness();
    await oversized.controller.createConversation(oversized.req, oversized.res, { extra: 'x'.repeat(16 * 1024) });
    expect(oversized.read()).toMatchObject({ status: 413, body: { success: false, data: { reason: 'INVALID_INPUT' } } });
    expect(oversized.companion.createConversation).not.toHaveBeenCalled();
  });

  it('does not allow non-learners to call the learner API', async () => {
    const { companion, controller, req, res, read } = harness('instructor');
    await controller.capabilities(req, res);
    expect(read()).toMatchObject({ status: 403, body: { success: false, data: { reason: 'OUTSIDE_SCOPE' } } });
    expect(companion.capabilities).not.toHaveBeenCalled();
  });

  it('delegates listConversations with cursor and limit', async () => {
    const { companion, controller, req, res, read } = harness();
    await controller.listConversations('cursor-123', '10', req, res);

    expect(read().status).toBe(200);
    expect(companion.listConversations).toHaveBeenCalledWith(
      { userId: 'student-1', userRole: 'learner', traceId: 'trace-companion-test' },
      'cursor-123',
      '10',
    );
  });

  it('validates and executes prepareRoadmapAction returning 202 accepted', async () => {
    const { companion, controller, req, res, read } = harness();
    const conversationId = '00000000-0000-4000-8000-000000000001';
    await controller.prepareRoadmapAction(conversationId, req, res, {
      requestId: '00000000-0000-4000-8000-000000000002',
      expectedRevision: 1,
      goal: 'Lộ trình Backend Java',
      operatorConsent: {
        termsVersion: 'terms-v1',
        profileVersion: 'profile-v1',
        accepted: true,
      },
    });

    expect(read().status).toBe(202);
    expect(companion.prepareRoadmapAction).toHaveBeenCalledWith(
      { userId: 'student-1', userRole: 'learner', traceId: 'trace-companion-test' },
      conversationId,
      expect.objectContaining({
        requestId: '00000000-0000-4000-8000-000000000002',
        expectedRevision: 1,
        goal: 'Lộ trình Backend Java',
      }),
    );
  });
});

it('rejects client source text at the local context boundary', async () => {
  const {controller, req, res, read} = harness();
  await controller.resolveContexts(req, res, {refs: [{kind: 'ITEM', id: 'item.test'}], text: 'private'});
  expect(read().status).toBe(400);
});

it('preserves context resolver status and safe reason', async () => {
  const {CompanionContextError} = await import('../../src/learning-companion/companion-context.js');
  const {controller, req, res, read} = harness();
  (controller.companion as any).resolveContexts = vi.fn().mockRejectedValue(new CompanionContextError('INVALID_INPUT', 400));
  await controller.resolveContexts(req, res, {refs: [{kind: 'ITEM', id: 'item.test'}, {kind: 'ITEM', id: 'item.test'}]});
  expect(read().status).toBe(400);
  expect(read().body).toMatchObject({data: {reason: 'INVALID_INPUT'}});
});
