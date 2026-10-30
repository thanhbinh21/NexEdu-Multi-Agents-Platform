import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken } from '../../../../packages/nestjs-common/src/http/service-auth.js';
import { AgentAccountClient } from '../../src/auth/agent-account.client.js';

const key = { keyId: 'ai-service', issuer: 'ai-service', audience: 'auth-service', secret: 'service-auth-test-secret-with-at-least-32-bytes',
  scopes: ['auth:agent-eligibility:read'], purposes: ['auth-agent-eligibility-read'] };
const userId = '11111111-1111-4111-8111-111111111111';

describe('AgentAccountClient', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('checks the current narrow Auth eligibility record with a per-caller signature', async () => {
    vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [key], {
        method: 'GET', path: `/internal/agent-accounts/${userId}`, requestId: userId, purpose: 'auth-agent-eligibility-read',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
        id: userId, status: 'ACTIVE', role: 'LEARNER', emailVerifiedAt: '2026-10-30T00:00:00.000Z',
      }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    await expect(new AgentAccountClient().assertActive({ userId, userRole: 'learner', traceId: 'trace-1' })).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('rejects an account that is not an active verified learner', async () => {
    vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
      id: userId, status: 'ACTIVE', role: 'LEARNER', emailVerifiedAt: null,
    }, trace_id: 'trace-1' }), { status: 200 })));

    await expect(new AgentAccountClient().assertActive({ userId, userRole: 'learner', traceId: 'trace-1' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });
});
