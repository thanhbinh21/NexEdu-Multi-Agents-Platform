import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { defer, firstValueFrom } from 'rxjs';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { createInternalToken, verifyServiceAuthToken } from '../../../../../packages/nestjs-common/src/index.js';
import { AgentRuntimeError } from '../../../src/agent-core/agent-runtime.error.js';
import { AdminActorClient } from '../../../src/integrations/auth/admin-actor.client.js';

const accessToken = 'sensitive-admin-access-token';
const actorId = 'nexedu-canonical-admin';
const internalSecret = 'test-only-internal-service-secret';
const serviceKey = {
  keyId: 'ai-service-auth-admin-actor', issuer: 'ai-service', audience: 'auth-service',
  secret: 'service-auth-admin-actor-test-secret-at-least-32-bytes',
  scopes: ['auth:admin-actor:verify'], purposes: ['auth-admin-actor-verify'],
};

function configure(key = serviceKey) {
  vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test');
  vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
  vi.stubEnv('INTERNAL_SERVICE_SECRET', internalSecret);
}

function proof(data: unknown = { actorId, role: 'ADMIN', active: true }, status = 200) {
  return new Response(JSON.stringify({ success: true, code: status, message: 'ok', data, trace_id: 'trace-admin-verify' }), { status });
}

function runWithParentDeadline(deadlineAtMs: number, work: () => Promise<unknown>) {
  const request = Object.assign(new EventEmitter(), { path: '/api/internal/admin-actors/verify', method: 'POST', headers: {},
    serviceAuth: { deadlineAtMs }, aborted: false });
  const response = Object.assign(new EventEmitter(), { writableFinished: false });
  const execution = { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as any;
  const tracker = new DrainTracker();
  const result = firstValueFrom(new DrainInterceptor(tracker).intercept(execution, { handle: () => defer(work) }));
  return { request, response, result };
}

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('AdminActorClient', () => {
  it('sends an exactly bound signed request with internal caller proof and checks the expected actor', async () => {
    configure();
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      expect(String(input)).toBe('http://auth.test/internal/admin-actors/verify');
      const headers = new Headers(init?.headers);
      const requestId = headers.get('x-request-id') ?? '';
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/u);
      expect(headers.get('x-internal-call')).toBe('ai-service');
      expect(headers.get('x-internal-secret')).toBe(internalSecret);
      expect(headers.get('x-internal-token')).toBe(createInternalToken('ai-service', internalSecret));
      const body = JSON.parse(String(init?.body));
      expect(body).toEqual({ accessToken });
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [serviceKey], {
        method: 'POST', path: '/internal/admin-actors/verify', body, requestId, purpose: 'auth-admin-actor-verify', deadlineAtMs: 1_008_000,
      }, 1_000_000)).toMatchObject({ deadlineAtMs: 1_008_000 });
      expect(headers.get('x-request-deadline')).toBe(new Date(1_008_000).toISOString());
      return proof();
    });
    vi.stubGlobal('fetch', fetcher);

    await expect(new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify')).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('returns only the verified Admin identity for replay auditing', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => proof()));
    await expect(new AdminActorClient().verifyAdminActor(accessToken, 'trace-admin-verify'))
      .resolves.toEqual({ actorId, role: 'ADMIN', active: true });
  });

  it('signs the capped child deadline and aborts the bounded request when its parent disconnects', async () => {
    configure();
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    let signal: AbortSignal | undefined;
    const fetcher = vi.fn((_input: string | URL | Request, init?: RequestInit) => {
      signal = init?.signal as AbortSignal;
      const headers = new Headers(init?.headers);
      const requestId = headers.get('x-request-id') ?? '';
      const body = JSON.parse(String(init?.body));
      expect(headers.get('x-request-deadline')).toBe(new Date(1_004_750).toISOString());
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [serviceKey], {
        method: 'POST', path: '/internal/admin-actors/verify', body, requestId, purpose: 'auth-admin-actor-verify', deadlineAtMs: 1_004_750,
      }, 1_000_000)).toMatchObject({ deadlineAtMs: 1_004_750 });
      return new Promise<Response>((_resolve, reject) => signal!.addEventListener('abort', () => reject(new Error('socket closed')), { once: true }));
    });
    vi.stubGlobal('fetch', fetcher);
    const { response, result } = runWithParentDeadline(1_005_000,
      () => new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'));
    const settled = result.catch((error: unknown) => error);
    while (!signal) await Promise.resolve();

    response.emit('close');

    await expect(settled).resolves.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(signal?.aborted).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('does not send the Auth request when the signed parent deadline has expired', async () => {
    configure();
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const fetcher = vi.fn(async () => proof());
    vi.stubGlobal('fetch', fetcher);
    const { response, result } = runWithParentDeadline(999_999,
      () => new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'));

    await expect(result).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(fetcher).not.toHaveBeenCalled();
    response.emit('finish');
  });

  it('fails closed without the required service scope or internal secret and does not send a request', async () => {
    configure({ ...serviceKey, scopes: ['auth:user:read'] });
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    await expect(new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(fetcher).not.toHaveBeenCalled();

    configure();
    vi.stubEnv('INTERNAL_SERVICE_SECRET', '');
    await expect(new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(fetcher).not.toHaveBeenCalled();

    configure();
    vi.stubEnv('AUTH_SERVICE_URL', '');
    await expect(new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ['Auth denial', () => proof(null, 403), 'FORBIDDEN', 403],
    ['non-Admin proof', () => proof({ actorId, role: 'LEARNER', active: true }), 'FORBIDDEN', 403],
    ['inactive proof', () => proof({ actorId, role: 'ADMIN', active: false }), 'FORBIDDEN', 403],
    ['actor mismatch', () => proof({ actorId: 'another-admin', role: 'ADMIN', active: true }), 'FORBIDDEN', 403],
    ['proof with extra fields', () => proof({ actorId, role: 'ADMIN', active: true, email: 'private@example.test' }), 'FORBIDDEN', 403],
  ])('denies %s', async (_name, response, code, statusCode) => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => response()));

    await expect(new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'))
      .rejects.toMatchObject({ code, statusCode });
  });

  it('maps Auth outages to a safe failure and only logs allowlisted metadata', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('private auth endpoint details'); }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(new AdminActorClient().assertAdminActor(accessToken, actorId, 'trace-admin-verify'))
      .rejects.toBeInstanceOf(AgentRuntimeError);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(accessToken);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private auth endpoint details');
  });
});
