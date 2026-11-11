import { HttpException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA, MODULE_METADATA } from '@nestjs/common/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { AdminGuard } from '@lms/nestjs-common';
import { EventHistoryController } from '../../src/event-history/event-history.controller.js';
import { EventHistoryModule } from '../../src/event-history/event-history.module.js';
import { ReconciliationController } from '../../src/reconciliation/reconciliation.controller.js';
import { ReconciliationModule } from '../../src/reconciliation/reconciliation.module.js';

function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function authUserResponse(
  id: string,
  status: string,
  options: { httpStatus?: number; code?: number; success?: boolean; role?: string } = {},
): Response {
  const httpStatus = options.httpStatus ?? 200;
  return new Response(JSON.stringify({
    success: options.success ?? true,
    code: options.code ?? httpStatus,
    data: { id, status, role: options.role ?? 'CREATOR', credentialStatus: 'REVOKED' },
  }), { status: httpStatus });
}

describe('Payment ActiveAccountGuard', () => {
  let guard: ActiveAccountGuard;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    guard = new ActiveAccountGuard();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test/');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('allows an ACTIVE account even when Creator credential is revoked', async () => {
    fetchMock.mockResolvedValue(authUserResponse('creator-1', 'ACTIVE'));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-trace-id': 'trace-active-account' },
    }))).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledWith(
      'http://auth.test/internal/users/creator-1',
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0][1].headers))).toMatchObject({ 'x-internal-call': 'payment-service', 'x-trace-id': 'trace-active-account' });
  });

  it.each(['SUSPENDED', 'BANNED'])('denies a current %s account', async (status) => {
    fetchMock.mockResolvedValue(authUserResponse('creator-1', status));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-trace-id': 'trace-restricted-account' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it('denies an account that Auth confirms is missing', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 404 }));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-trace-id': 'trace-missing-account' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it('denies an ACTIVE Admin whose current Auth role has been demoted', async () => {
    fetchMock.mockResolvedValue(authUserResponse('admin-1', 'ACTIVE', { role: 'LEARNER' }));

    await expect(guard.canActivate(makeContext({
      userId: 'admin-1',
      userRole: 'ADMIN',
      user: { userId: 'admin-1', userRole: 'ADMIN' },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-demoted-admin' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it.each([401, 429, 500, 503])('treats Auth HTTP %s as unavailable authorization', async (status) => {
    fetchMock.mockResolvedValue(new Response('', { status }));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-trace-id': 'trace-auth-http-error' },
    }))).rejects.toMatchObject({ status: 503 });
  });

  it('denies an Auth permission denial as restricted account access', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      success: false, code: 403, message: 'Admin account is not authorized', data: null,
    }), { status: 403 }));

    await expect(guard.canActivate(makeContext({
      userId: 'admin-1',
      userRole: 'ADMIN',
      user: { userId: 'admin-1', userRole: 'ADMIN' },
      headers: { 'x-trace-id': 'trace-admin-allowlist-denied' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it('treats an Auth response for a different user as unavailable authorization', async () => {
    fetchMock.mockResolvedValue(authUserResponse('other-user', 'ACTIVE'));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-trace-id': 'trace-identity-mismatch' },
    }))).rejects.toMatchObject({ status: 503 });
  });

  it.each([
    ['non-success envelope', authUserResponse('creator-1', 'ACTIVE', { success: false })],
    ['HTTP/envelope code mismatch', authUserResponse('creator-1', 'ACTIVE', { code: 403 })],
    ['unknown account status', authUserResponse('creator-1', 'DELETED')],
    ['missing account status', new Response(JSON.stringify({ success: true, code: 200, data: { id: 'creator-1' } }), { status: 200 })],
  ])('fails closed for %s', async (_case, response) => {
    fetchMock.mockResolvedValue(response);

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-trace-id': 'trace-malformed-account' },
    }))).rejects.toMatchObject({ status: 503 });
  });

  it('returns 401 before calling Auth when the protected route has no gateway identity', async () => {
    let thrown: unknown;
    try {
      await guard.canActivate(makeContext({ headers: { 'x-trace-id': 'trace-no-identity' } }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 503 when Auth cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('connection failed'));

    await expect(guard.canActivate(makeContext({
      headers: { 'x-user-id': 'creator-1', 'x-trace-id': 'trace-auth-network' },
    }))).rejects.toMatchObject({ status: 503 });
  });

  it('applies current-account authorization to payment event history and reconciliation routes', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, EventHistoryController)).toEqual([AdminGuard, ActiveAccountGuard]);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, EventHistoryModule)).toContain(ActiveAccountGuard);
    expect(Reflect.getMetadata(GUARDS_METADATA, ReconciliationController)).toEqual([AdminGuard, ActiveAccountGuard]);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, ReconciliationModule)).toContain(ActiveAccountGuard);
  });
});
