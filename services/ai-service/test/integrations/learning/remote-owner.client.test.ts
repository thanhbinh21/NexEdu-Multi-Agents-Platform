import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken } from '../../../../../packages/nestjs-common/src/http/service-auth.js';
import { createInternalToken } from '../../../../../packages/nestjs-common/src/governance.js';
import { RemoteOwnerClient } from '../../../src/integrations/learning/remote-owner.client.js';

const key = {
  keyId: 'ai-service', issuer: 'ai-service', audience: 'learning-service', secret: 'service-auth-test-secret-with-at-least-32-bytes',
  scopes: ['agent-owner:readback'], purposes: ['agent-owner:readback'],
};
const taskId = '11111111-1111-4111-8111-111111111111';
const commandId = '22222222-2222-4222-8222-222222222222';

describe('RemoteOwnerClient', () => {
  it('uses only cancellation authority for an exact composed child and rejects a substituted acknowledgement', async () => {
    const cancelKey = { ...key, scopes: ['agent-owner:invalidate'], purposes: ['agent-owner:invalidate'] };
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([cancelKey]));
    const body = { actorId: 'learner-1', parentTurnId: commandId, conversationId: commandId, requestId: commandId };
    const invalidation = { taskId, requestId: commandId, expectedTaskRevision: 2, controlEpoch: 3, action: 'CANCEL' };
    const ownerAck = { taskId, requestId: commandId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL', status: 'CANCELLED', replayed: false };
    let substituted = false;
    vi.stubGlobal('fetch', vi.fn(async (_input: unknown, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [cancelKey], {
        method: 'POST', path: `/internal/agent-owner/tasks/${taskId}/companion-cancel`, body, requestId: commandId, purpose: 'agent-owner:invalidate',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, data: {
        invalidation, ownerAck: { ...ownerAck, taskId: substituted ? commandId : taskId },
      } }), { status: 200 });
    }));
    const client = new RemoteOwnerClient();
    await expect(client.cancelCompositionChild('learner-1', taskId, commandId, commandId, commandId, { traceId: 'trace-1' })).resolves.toEqual({ ownerAck, invalidation });
    substituted = true;
    await expect(client.cancelCompositionChild('learner-1', taskId, commandId, commandId, commandId, { traceId: 'trace-1' })).rejects.toMatchObject({ code: 'INTEGRITY_FAILURE' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('reads only the actor-bound original clone with the scoped context signature', async () => {
    const readKey = { ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] };
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([readKey]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [readKey], {
        method: 'POST', path: `/internal/agent-owner/roadmap-proposals/${taskId}/read`,
        body: { actorId: 'learner-1' }, requestId: headers.get('x-request-id')!, purpose: 'agent-owner:context',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, data: null, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);
    await expect(new RemoteOwnerClient().findCloneProposalForTurn('learner-1', taskId, { traceId: 'trace-1' })).resolves.toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('signs the exact readback path and accepts only the owner envelope', async () => {
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'owner-internal-test-secret');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(headers.get('x-internal-call')).toBe('ai-service');
      expect(headers.get('x-internal-secret')).toBe('owner-internal-test-secret');
      expect(headers.get('x-internal-token')).toBe(createInternalToken('ai-service', 'owner-internal-test-secret'));
      const request = { method: 'GET', path: `/internal/agent-owner/tasks/${taskId}/commands/${commandId}/readback`,
        requestId: taskId, purpose: 'agent-owner:readback' };
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [key], request)).not.toBeNull();
      expect(headers.get('x-request-id')).toBe(taskId);
      expect(headers.get('x-request-deadline')).toBeTruthy();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok',
        data: { kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    const result = await new RemoteOwnerClient().readback({ traceId: 'trace-1' }, taskId, commandId);

    expect(result).toEqual({ kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('logs only allowlisted owner-read origin metadata when Learning is unavailable', async () => {
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('private learning endpoint details'); }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(new RemoteOwnerClient().readback({ traceId: 'trace-learning-1' }, taskId, commandId))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', status: 503 });

    expect(warn).toHaveBeenCalledWith('[AiAgentDependency] read failed', expect.objectContaining({
      code: 'AGENT_OWNER_READ_FAILED', origin: 'NETWORK', hop: 'AI_TO_LEARNING', operation: 'OWNER_READBACK', phase: 'FETCH',
      requestId: taskId, traceId: 'trace-learning-1', certainty: 'NOT_APPLICABLE',
    }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private learning endpoint details');
  });

  it('uses the dedicated clone cancellation scope and stable request id', async () => {
    const requestId = '33333333-3333-4333-8333-333333333333';
    const cancelKey = { ...key, scopes: ['agent-owner:clone-cancel'], purposes: ['agent-owner:clone-cancel'] };
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([cancelKey]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [cancelKey], {
        method: 'POST', path: `/internal/agent-owner/roadmap-proposals/${taskId}/cancel`,
        body: { actorId: 'learner-1', requestId }, requestId, purpose: 'agent-owner:clone-cancel',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: { status: 'CANCELLED' }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    await expect(new RemoteOwnerClient().cancelCloneProposalForTurn('learner-1', taskId, requestId, { traceId: 'trace-1' }))
      .resolves.toEqual({ status: 'CANCELLED' });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('signs writer permit lifecycle calls with the execute authority and exact request identity', async () => {
    const permitId = '33333333-3333-4333-8333-333333333333';
    const requests = [
      { method: 'POST', path: `/internal/agent-owner/tasks/${taskId}/writer/activate`, requestId: '44444444-4444-4444-8444-444444444444',
        body: { taskId, requestId: '44444444-4444-4444-8444-444444444444', writerGeneration: 2, leaseToken: 3, permitId,
          leaseExpiresAt: '2026-11-02T12:00:00.000Z' }, action: 'ACTIVE' },
      { method: 'POST', path: `/internal/agent-owner/tasks/${taskId}/writer/renew`, requestId: '55555555-5555-4555-8555-555555555555',
        body: { taskId, requestId: '55555555-5555-4555-8555-555555555555', writerGeneration: 2, leaseToken: 3, permitId,
          leaseExpiresAt: '2026-11-02T12:00:00.000Z' }, action: 'ACTIVE' },
      { method: 'POST', path: `/internal/agent-owner/tasks/${taskId}/writer/revoke`, requestId: '66666666-6666-4666-8666-666666666666',
        body: { taskId, requestId: '66666666-6666-4666-8666-666666666666', writerGeneration: 2, leaseToken: 3, permitId }, action: 'REVOKED' },
    ];
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: ['agent-owner:execute'], purposes: ['agent-owner:execute'] }]));
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const request = requests.find(row => row.path === path)!;
      expect(verifyServiceAuthToken(new Headers(init?.headers).get('x-service-auth') ?? '', [
        { ...key, scopes: ['agent-owner:execute'], purposes: ['agent-owner:execute'] },
      ], { method: request.method, path, body: request.body, requestId: request.requestId, purpose: 'agent-owner:execute' })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
        taskId, requestId: request.requestId, status: request.action, writerGeneration: 2, leaseToken: 3, permitId,
        expiresAt: '2026-11-02T12:00:00.000Z', replayed: false,
      }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);
    const client = new RemoteOwnerClient();

    await client.activateWriter(requests[0]!.body as any, { traceId: 'trace-1' });
    await client.renewWriter(requests[1]!.body as any, { traceId: 'trace-1' });
    await client.revokeWriter(requests[2]!.body as any, { traceId: 'trace-1' });

    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('signs dispatch resolution under execute authority and parses only the strict result', async () => {
    const permitId = '33333333-3333-4333-8333-333333333333';
    const input = { taskId, commandId, operationId: '44444444-4444-4444-8444-444444444444', proposalRevision: 1,
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), controlEpoch: 2,
      writerPermit: { taskId, writerGeneration: 2, leaseToken: 3, permitId, expiresAt: '2026-11-02T12:00:00.000Z' } };
    const path = `/internal/agent-owner/tasks/${taskId}/commands/${commandId}/resolve-dispatch`;
    const executeKey = { ...key, scopes: ['agent-owner:execute'], purposes: ['agent-owner:execute'] };
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([executeKey]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [executeKey], {
        method: 'POST', path, body: input, requestId: commandId, purpose: 'agent-owner:execute',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
        kind: 'NO_EFFECT_FENCED', taskId, commandId, expectedWriterPermit: input.writerPermit,
        fencedThrough: { writerGeneration: 2, leaseToken: 3 },
      }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    await expect(new RemoteOwnerClient().resolveDispatch(input, { traceId: 'trace-1' })).resolves.toMatchObject({
      kind: 'NO_EFFECT_FENCED', commandId, fencedThrough: { writerGeneration: 2, leaseToken: 3 },
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('maps malformed owner responses to a stable failure without forwarding raw text', async () => {
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('database password leaked', { status: 503 })));

    await expect(new RemoteOwnerClient().readback({ traceId: 'trace-1' }, taskId, commandId))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', status: 503 });
  });

  it('signs read-only context resolution with the authenticated actor and exact references', async () => {
    const actorId = 'nexedu-canonical-student-free';
    const refs = [{ kind: 'MY_ROADMAP' as const, id: commandId }];
    const body = { actorId, refs };
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const requestId = headers.get('x-request-id') ?? '';
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/u);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }], {
        method: 'POST', path: '/internal/agent-owner/contexts/resolve', body, requestId, purpose: 'agent-owner:context',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: { contexts: [] }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    await expect(new RemoteOwnerClient().resolveContext(body, { traceId: 'trace-1' })).resolves.toEqual({ contexts: [] });
  });

  it('signs queryUserRoadmaps and parses roadmaps list from owner envelope', async () => {
    const actorId = 'nexedu-canonical-student-free';
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }]));
    const mockRoadmaps = [{ id: '5748d044-4b56-41c4-b057-63e92dde44ac', title: 'Golang Backend', status: 'ACTIVE', revision: 2, itemCount: 5, updatedAt: '2026-10-31T00:00:00.000Z' }];
    const fetcher = vi.fn(async () => {
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: { roadmaps: mockRoadmaps }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    const result = await new RemoteOwnerClient().queryUserRoadmaps(actorId, { traceId: 'trace-1' });
    expect(result).toEqual({ roadmaps: mockRoadmaps });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('keeps legacy roadmap reads usable when an owner has more than fifty plans', async () => {
    const actorId = 'nexedu-canonical-student-free';
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }]));
    const roadmaps = Array.from({ length: 51 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      title: `Plan ${index + 1}`, status: 'ACTIVE', revision: 1, itemCount: 0, updatedAt: '2026-10-31T00:00:00.000Z',
    }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, message: 'ok',
      data: { roadmaps }, trace_id: 'trace-1' }), { status: 200 })));

    await expect(new RemoteOwnerClient().queryUserRoadmaps(actorId, { traceId: 'trace-1' }))
      .resolves.toEqual({ roadmaps });
  });

  it('signs the exact v1 owner filter and parses the status-discriminated page', async () => {
    const actorId = 'nexedu-canonical-student-free';
    const roadmapId = '5748d044-4b56-41c4-b057-63e92dde44ac';
    const query = { version: 1 as const, query: 'Docker', status: 'ACTIVE' as const, limit: 10 };
    const body = { actorId, query };
    const page = { version: 1, status: 'OK', data: [{ id: roadmapId, type: 'MY_ROADMAP', scope: 'OWNED', title: 'Docker',
      status: 'ACTIVE', revisionOrFingerprint: 3, matchedItems: [] }],
      provenance: { owner: 'LEARNING', entityRefs: [{ kind: 'MY_ROADMAP', id: roadmapId }], revisionOrFingerprint: 'a'.repeat(64),
        fetchedAt: '2026-11-04T00:00:00.000Z', exportDisposition: 'OWNER_SCOPED_READ' }, omissions: [], complete: true };
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }], {
        method: 'POST', path: '/internal/agent-owner/roadmaps/query', body, requestId: headers.get('x-request-id') ?? '', purpose: 'agent-owner:context',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: page, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    await expect(new RemoteOwnerClient().queryUserRoadmaps(actorId, { traceId: 'trace-1' }, undefined, query))
      .resolves.toMatchObject({ status: 'OK', data: [{ id: roadmapId, title: 'Docker' }], complete: true });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('rejects malformed roadmap summaries and owner detail fields outside the public projection', async () => {
    const actorId = 'nexedu-canonical-student-free';
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: ['agent-owner:context'], purposes: ['agent-owner:context'] }]));
    const roadmapId = '5748d044-4b56-41c4-b057-63e92dde44ac';
    const summary = { id: roadmapId, title: 'Backend Developer', status: 'ACTIVE', revision: 4, itemCount: 2, updatedAt: '2026-10-31T00:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, message: 'ok',
      data: { roadmaps: [{ ...summary, itemCount: 'two' }] }, trace_id: 'trace-1' }), { status: 200 })));

    await expect(new RemoteOwnerClient().queryUserRoadmaps(actorId, { traceId: 'trace-1' }))
      .rejects.toMatchObject({ code: 'INTEGRITY_FAILURE' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
      id: roadmapId, title: 'Backend Developer', status: 'ACTIVE', revision: 4,
      groups: [{ title: 'Foundations', order: 1 }],
      items: [{ itemId: 'skill.http', title: 'HTTP', summary: 'Protocol basics', groupTitle: 'Foundations', order: 1, prerequisites: [] }],
      privateItems: [{ id: 'private-secret', title: 'private note' }],
    }, trace_id: 'trace-1' }), { status: 200 })));

    await expect(new RemoteOwnerClient().getUserRoadmapDetail(actorId, roadmapId, { traceId: 'trace-1' }))
      .rejects.toMatchObject({ code: 'INTEGRITY_FAILURE' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
      id: roadmapId, title: 'Backend Developer', status: 'ACTIVE', revision: 4,
      groups: [{ title: 'Foundations', order: 1 }],
      items: [{ itemId: 'skill.http', title: 'HTTP', summary: 'Protocol basics', groupTitle: 'Foundations', order: 1,
        prerequisites: [{ itemId: 'skill.networking', title: 'Networking basics' }] }],
    }, trace_id: 'trace-1' }), { status: 200 })));

    await expect(new RemoteOwnerClient().getUserRoadmapDetail(actorId, roadmapId, { traceId: 'trace-1' })).resolves.toMatchObject({
      id: roadmapId, items: [{ itemId: 'skill.http', prerequisites: [{ itemId: 'skill.networking' }] }],
    });
  });
});
