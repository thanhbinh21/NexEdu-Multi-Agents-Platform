import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInternalToken } from '@lms/nestjs-common';
import { assertActiveLearningActor, resolveAgentOwnerActor } from '../../src/common/auth/active-account.guard.js';

const internalSecret = 'test-only-learning-auth-internal-secret';

function accountResponse(id = 'admin-1') {
  return new Response(JSON.stringify({ success: true, code: 200, data: {
    id, role: 'ADMIN', status: 'ACTIVE',
  } }), { status: 200 });
}

function expectLearningAccountCall(fetchMock: ReturnType<typeof vi.fn>, traceId = 'trace-admin') {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe('http://auth.test/internal/users/admin-1');
  const headers = new Headers(init.headers);
  expect(headers.get('x-internal-call')).toBe('learning-service');
  expect(headers.get('x-internal-secret')).toBe(internalSecret);
  expect(headers.get('x-internal-token')).toBe(createInternalToken('learning-service', internalSecret));
  expect(headers.get('x-trace-id')).toBe(traceId);
  expect(headers.get('x-service-auth')).toBeNull();
}

describe('Learning to Auth account transport', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test');
    vi.stubEnv('INTERNAL_SERVICE_SECRET', internalSecret);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('checks current Admin identity through the scoped internal route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(accountResponse());
    vi.stubGlobal('fetch', fetchMock);

    await expect(assertActiveLearningActor({ userId: 'admin-1', userRole: 'ADMIN', traceId: 'trace-admin' }))
      .resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledOnce();
    expectLearningAccountCall(fetchMock);
  });

  it('resolves the current owner role through the same internal route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(accountResponse());
    vi.stubGlobal('fetch', fetchMock);

    await expect(resolveAgentOwnerActor({ userId: 'admin-1', userRole: 'learner', traceId: 'trace-admin' }))
      .resolves.toEqual({ userId: 'admin-1', userRole: 'admin', traceId: 'trace-admin' });

    expect(fetchMock).toHaveBeenCalledOnce();
    expectLearningAccountCall(fetchMock);
  });

  it('maps an account denial to a safe Vietnamese response with its trace ID', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);

    let thrown: unknown;
    try {
      await assertActiveLearningActor({ userId: 'admin-1', userRole: 'ADMIN', traceId: 'trace-admin-denied' });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({ status: 403 });
    expect(thrown instanceof Error && 'getResponse' in thrown && typeof thrown.getResponse === 'function'
      ? thrown.getResponse() : null).toMatchObject({
      success: false, code: 403, message: 'Tài khoản chưa được cấp quyền truy cập.', data: null, trace_id: 'trace-admin-denied',
    });
  });

  it('keeps the general account lookup on the existing internal user route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: {
      id: 'learner-1', role: 'LEARNER', status: 'ACTIVE',
    } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(assertActiveLearningActor({ userId: 'learner-1', userRole: 'LEARNER', traceId: 'trace-learner' }))
      .resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://auth.test/internal/users/learner-1');
    const headers = new Headers(init.headers);
    expect(headers.get('x-internal-call')).toBe('learning-service');
    expect(headers.get('x-internal-secret')).toBe(internalSecret);
    expect(headers.get('x-service-auth')).toBeNull();
  });
});
