import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken } from '../../../../packages/nestjs-common/src/http/service-auth.js';
import { RemoteOwnerClient } from '../../src/owner/remote-owner.client.js';

const key = {
  keyId: 'ai-service', issuer: 'ai-service', audience: 'learning-service', secret: 'service-auth-test-secret-with-at-least-32-bytes',
  scopes: ['agent-owner:readback'], purposes: ['agent-owner:readback'],
};
const taskId = '11111111-1111-4111-8111-111111111111';
const commandId = '22222222-2222-4222-8222-222222222222';

describe('RemoteOwnerClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('signs the exact readback path and accepts only the owner envelope', async () => {
    vi.stubEnv('LEARNING_SERVICE_URL', 'http://learning.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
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
});
