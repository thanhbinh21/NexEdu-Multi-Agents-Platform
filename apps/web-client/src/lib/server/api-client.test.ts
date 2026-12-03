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

import {
  callApi,
  fetchAuthenticatedCompanionAttachment,
  fetchAuthenticatedMedia,
  uploadAuthenticatedCompanionAttachment,
  uploadAuthenticatedMedia,
} from './api-client';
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

function sessionExpiresAt() {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString();
}

describe('callApi response contract', () => {
  it('returns a localized account-switch conflict without fetching or exposing prior-account data', async () => {
    cookieJar.values.set('accessToken', accessToken());
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await callApi('/learning/api/research', { method: 'GET' }, true, undefined, 'previous-user');

    expect(result).toMatchObject({ success: false, code: 409, data: null });
    expect(result.message).toContain('Phiên đăng nhập đã thay đổi');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not rotate session cookies or retry a protected read after an owner 401', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'current-refresh');
    const unauthorized = { success: false, code: 401, message: 'Session expired', data: null, trace_id: 'trace-401' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(unauthorized), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: {
        accessToken: accessToken(), refreshToken: 'rotated-refresh', session: { persistence: 'session', expiresAt: sessionExpiresAt() },
      } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {}, trace_id: '' })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(callApi('/profile', { method: 'GET' }, true)).resolves.toEqual(unauthorized);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cookieJar.values.get('refreshToken')).toBe('current-refresh');
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it('does not refresh a protected BFF read when its access cookie is absent', async () => {
    cookieJar.values.set('refreshToken', 'missing-access-refresh');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: {
        accessToken: accessToken(), refreshToken: 'rotated-refresh', session: { persistence: 'session', expiresAt: sessionExpiresAt() },
      } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {}, trace_id: '' })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(callApi('/profile', { method: 'GET' }, true)).resolves.toMatchObject({ success: false, code: 401 });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(cookieJar.values.get('refreshToken')).toBe('missing-access-refresh');
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it('does not refresh or replay a protected media read after 401', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'media-read-refresh');
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchAuthenticatedMedia('media-1', null, new AbortController().signal);

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cookieJar.values.get('refreshToken')).toBe('media-read-refresh');
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it('does not refresh or replay a protected companion read after 401', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'companion-read-refresh');
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchAuthenticatedCompanionAttachment('conversation-1', 'attachment-1', new AbortController().signal);

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cookieJar.values.get('refreshToken')).toBe('companion-read-refresh');
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it.each(['media', 'companion'] as const)('does not refresh before a near-expiry %s upload', async (kind) => {
    cookieJar.values.set('accessToken', accessToken(30));
    cookieJar.values.set('refreshToken', `${kind}-upload-refresh`);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('http://localhost/upload', { method: 'PUT', body: 'payload' });

    const response = kind === 'media'
      ? await uploadAuthenticatedMedia('media-1', request)
      : await uploadAuthenticatedCompanionAttachment('conversation-1', 'attachment-1', request);

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cookieJar.values.get('refreshToken')).toBe(`${kind}-upload-refresh`);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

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

it('returns a safe Vietnamese upload failure when the single-use stream transport rejects', async () => {
  cookieJar.values.set('accessToken', accessToken());
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network details')));

  const response = await uploadAuthenticatedCompanionAttachment(
    'conversation-1', 'attachment-1', new Request('http://localhost/upload', { method: 'PUT', body: 'payload' }),
  );
  const body = await response.json();

  expect(response.status).toBe(503);
  expect(body).toMatchObject({ success: false, code: 503, data: null });
  expect(body.message).toContain('Tải ảnh lên chưa hoàn tất');
  expect(body.message).not.toContain('network details');
  expect(fetch).toHaveBeenCalledTimes(1);
});

describe('refresh cookie persistence', () => {
  it('keeps a session refresh cookie non-persistent when the owner rotates it', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'old-refresh-session');
    const responses = [new Response(JSON.stringify({
        success: true,
        code: 200,
        message: 'OK',
        data: { accessToken: accessToken(), refreshToken: 'new-refresh', session: { persistence: 'session', expiresAt: sessionExpiresAt() } },
        trace_id: '',
      }))];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await refreshAuthSession();

    const refreshWrite = cookieJar.set.mock.calls.find(([name, value]) => name === 'refreshToken' && value === 'new-refresh');
    expect(refreshWrite?.[2]).not.toHaveProperty('maxAge');
  });

  it('limits a remembered refresh cookie to the owner absolute deadline', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'old-refresh-persistent');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const responses = [new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {
        accessToken: accessToken(), refreshToken: 'new-refresh', session: { persistence: 'persistent', expiresAt },
      }, trace_id: '' }))];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await refreshAuthSession();

    const refreshWrite = cookieJar.set.mock.calls.find(([name, value]) => name === 'refreshToken' && value === 'new-refresh');
    expect(refreshWrite?.[2].maxAge).toBeGreaterThan(0);
    expect(refreshWrite?.[2].maxAge).toBeLessThanOrEqual(60 * 60);
  });

  it.each([409, 503])('preserves the old cookie when refresh returns transient HTTP %s', async (status) => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'old-refresh');
    const responses = [new Response('{}', { status })];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await expect(refreshAuthSession()).rejects.toThrow('Authentication temporarily unavailable');

    expect(cookieJar.values.get('refreshToken')).toBe('old-refresh');
    expect(cookieJar.set).not.toHaveBeenCalledWith('refreshToken', '', expect.objectContaining({ maxAge: 0 }));
  });

  it('clears cookies only when the Auth owner confirms the session is invalid', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'revoked-refresh');
    const responses = [new Response(JSON.stringify({ success: false, code: 401, data: { reason: 'SESSION_INVALID' } }), { status: 401 })];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await refreshAuthSession();

    expect(cookieJar.values.has('refreshToken')).toBe(false);
  });

  it('preserves cookies when an auth rejection lacks a definitive invalid-session reason', async () => {
    cookieJar.values.set('accessToken', accessToken());
    cookieJar.values.set('refreshToken', 'possibly-current-refresh');
    const responses = [new Response('{}', { status: 401 })];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => responses.shift()));

    await expect(refreshAuthSession()).rejects.toThrow('Authentication temporarily unavailable');

    expect(cookieJar.values.get('refreshToken')).toBe('possibly-current-refresh');
  });

  it('coalesces concurrent explicit session refreshes', async () => {
    cookieJar.values.set('refreshToken', 'shared-refresh');
    let refreshCalls = 0;
    let finishRefresh!: (response: Response) => void;
    const refreshResponse = new Promise<Response>((resolve) => { finishRefresh = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return refreshResponse;
      }
      throw new Error('unexpected non-refresh request');
    }));

    const requests = Promise.all([refreshAuthSession(), refreshAuthSession()]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const observedRefreshCalls = refreshCalls;
    finishRefresh(new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'OK',
      data: { accessToken: accessToken(601), refreshToken: 'rotated-refresh', session: { persistence: 'session', expiresAt: sessionExpiresAt() } },
      trace_id: '',
    })));
    const [firstToken, secondToken] = await requests;

    expect(observedRefreshCalls).toBe(1);
    expect(cookieJar.set.mock.calls.filter(([name, value]) => name === 'refreshToken' && value === 'rotated-refresh')).toHaveLength(2);
    expect(firstToken).toBeTruthy();
    expect(secondToken).toBe(firstToken);
  });

  it('reuses the recent winner for a stale cookie snapshot in the same Web process', async () => {
    const oldRefreshToken = 'stale-cookie-snapshot-refresh';
    cookieJar.values.set('refreshToken', oldRefreshToken);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: {
      accessToken: accessToken(601),
      refreshToken: 'winner-refresh-token',
      session: { persistence: 'session', expiresAt: sessionExpiresAt() },
    }, trace_id: '' })));
    vi.stubGlobal('fetch', fetchMock);

    await refreshAuthSession();
    cookieJar.values.set('refreshToken', oldRefreshToken);
    await refreshAuthSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cookieJar.values.get('refreshToken')).toBe('winner-refresh-token');
  });
});


it('redacts upstream server failure messages and data without reporting success', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    success: false, code: 503, message: 'SQL provider password=private', data: { secret: 'private' }, trace_id: 'trace-safe',
  }), { status: 503 })));
  await expect(callApi('/payment')).resolves.toEqual({ success: false, code: 503,
    message: unavailableMessage, data: null, trace_id: 'trace-safe' });
});
