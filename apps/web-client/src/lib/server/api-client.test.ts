import { afterEach, describe, expect, it, vi } from 'vitest';

const cookieJar = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    get: vi.fn((name: string) => {
      const value = values.get(name);
      return value === undefined ? undefined : { value };
    }),
    set: vi.fn((name: string, value: string, options: Record<string, unknown>) => {
      if (options.maxAge === 0 || !value) values.delete(name);
      else values.set(name, value);
    }),
  };
});
vi.mock('next/headers', () => ({ cookies: async () => cookieJar }));

import { callApi } from './api-client';
import { refreshAuthSession } from '@/lib/auth/server-session';

it('normalizes a timeout while reading the response body into a recoverable API error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200, text: async () => { throw new DOMException('Body timeout', 'TimeoutError'); } }));
  await expect(callApi('/course/api/public/roadmaps')).resolves.toMatchObject({ success: false, code: 503, data: null });
});

const unavailableMessage = 'Dịch vụ đang tạm thời không khả dụng. Vui lòng thử lại.';

afterEach(() => {
  vi.unstubAllGlobals();
  cookieJar.values.clear();
  vi.clearAllMocks();
});

function accessToken(expiresInSeconds = 600) {
  const payload = Buffer.from(JSON.stringify({
    userId: 'session-user', role: 'LEARNER', exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
  })).toString('base64url');
  return `header.${payload}.signature`;
}

describe('callApi response contract', () => {
  it('normalizes a gateway JSON error that is not an ApiResponse envelope', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: 'An invalid response was received from the upstream server', request_id: 'gateway-request' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(callApi('/course/api/public/learning-paths')).resolves.toEqual({
      success: false,
      code: 502,
      message: unavailableMessage,
      data: null,
      trace_id: '',
    });
  });

  it.each([
    { status: 502, body: 'An invalid response was received from the upstream server' },
    { status: 503, body: '<html>upstream unavailable</html>' },
  ])('normalizes a non-JSON gateway body and keeps HTTP $status', async ({ status, body }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));

    await expect(callApi('/course/api/public/learning-paths')).resolves.toEqual({
      success: false,
      code: status,
      message: unavailableMessage,
      data: null,
      trace_id: '',
    });
  });

  it('preserves a valid owner ApiResponse error and its domain message', async () => {
    const domainError = {
      success: false,
      code: 409,
      message: 'Bản nháp đã thay đổi ở tab khác.',
      data: null,
      trace_id: 'trace-123',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify(domainError),
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(callApi('/course/api/instructor/courses/1', { method: 'GET' })).resolves.toEqual(domainError);
  });
});

describe('refresh cookie persistence', () => {
  it('keeps a session refresh cookie non-persistent when the owner rotates it', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'old-refresh-session');
    const responses = [
      new Response('{}', { status: 401 }),
      new Response(JSON.stringify({
        success: true,
        code: 200,
        message: 'OK',
        data: { accessToken: accessToken(), refreshToken: 'new-refresh', session: { persistence: 'session', expiresAt: '2026-10-28T00:00:00.000Z' } },
        trace_id: '',
      })),
      new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {}, trace_id: '' })),
    ];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await callApi('/profile', { method: 'GET' }, true);

    const refreshWrite = cookieJar.set.mock.calls.find(([name, value]) => name === 'refreshToken' && value === 'new-refresh');
    expect(refreshWrite?.[2]).not.toHaveProperty('maxAge');
  });

  it('limits a remembered refresh cookie to the owner absolute deadline', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'old-refresh-persistent');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const responses = [
      new Response('{}', { status: 401 }),
      new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {
        accessToken: accessToken(), refreshToken: 'new-refresh', session: { persistence: 'persistent', expiresAt },
      }, trace_id: '' })),
      new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {}, trace_id: '' })),
    ];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await callApi('/profile', { method: 'GET' }, true);

    const refreshWrite = cookieJar.set.mock.calls.find(([name, value]) => name === 'refreshToken' && value === 'new-refresh');
    expect(refreshWrite?.[2].maxAge).toBeGreaterThan(0);
    expect(refreshWrite?.[2].maxAge).toBeLessThanOrEqual(60 * 60);
  });

  it.each([409, 503])('preserves the old cookie when refresh returns transient HTTP %s', async (status) => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'old-refresh');
    const responses = [new Response('{}', { status: 401 }), new Response('{}', { status })];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    const result = await callApi('/profile', { method: 'GET' }, true);

    expect(result.code).toBe(503);
    expect(cookieJar.values.get('refreshToken')).toBe('old-refresh');
    expect(cookieJar.set).not.toHaveBeenCalledWith('refreshToken', '', expect.objectContaining({ maxAge: 0 }));
  });

  it('clears cookies only when the Auth owner confirms the session is invalid', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'revoked-refresh');
    const responses = [
      new Response('{}', { status: 401 }),
      new Response(JSON.stringify({ success: false, code: 401, data: { reason: 'SESSION_INVALID' } }), { status: 401 }),
    ];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await callApi('/profile', { method: 'GET' }, true);

    expect(cookieJar.values.has('refreshToken')).toBe(false);
  });

  it('preserves cookies when an auth rejection lacks a definitive invalid-session reason', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'possibly-current-refresh');
    const responses = [new Response('{}', { status: 401 }), new Response('{}', { status: 401 })];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    const result = await callApi('/profile', { method: 'GET' }, true);

    expect(result.code).toBe(503);
    expect(cookieJar.values.get('refreshToken')).toBe('possibly-current-refresh');
  });

  it('coalesces concurrent refreshes for the same refresh token', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'shared-refresh');
    let refreshCalls = 0;
    let finishRefresh!: (response: Response) => void;
    const refreshResponse = new Promise<Response>((resolve) => { finishRefresh = resolve; });
    let resourceCalls = 0;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return refreshResponse;
      }
      resourceCalls += 1;
      return resourceCalls <= 2
        ? new Response('{}', { status: 401 })
        : new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {}, trace_id: '' }));
    }));

    const requests = Promise.all([
      callApi('/profile/one', { method: 'GET' }, true),
      callApi('/profile/two', { method: 'GET' }, true),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const observedRefreshCalls = refreshCalls;
    finishRefresh(new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'OK',
      data: { accessToken: accessToken(601), refreshToken: 'rotated-refresh', session: { persistence: 'session', expiresAt: '2026-10-28T00:00:00.000Z' } },
      trace_id: '',
    })));
    await requests;

    expect(observedRefreshCalls).toBe(1);
    expect(cookieJar.set.mock.calls.filter(([name, value]) => name === 'refreshToken' && value === 'rotated-refresh')).toHaveLength(2);
  });

  it('reuses the recent winner for a stale cookie snapshot in the same Web process', async () => {
    const oldRefreshToken = 'stale-cookie-snapshot-refresh';
    cookieJar.values.set('refreshToken', oldRefreshToken);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {
      accessToken: accessToken(601),
      refreshToken: 'winner-refresh-token',
      session: { persistence: 'session', expiresAt: '2026-10-28T00:00:00.000Z' },
    }, trace_id: '' })));
    vi.stubGlobal('fetch', fetchMock);

    await refreshAuthSession();
    cookieJar.values.set('refreshToken', oldRefreshToken);
    await refreshAuthSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cookieJar.values.get('refreshToken')).toBe('winner-refresh-token');
  });
});
