import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  values: new Map<string, string>(),
  get: vi.fn((name: string) => {
    const value = session.values.get(name);
    return value === undefined ? undefined : { value };
  }),
  set: vi.fn((name: string, value: string, _options?: Record<string, unknown>) => {
    void _options;
    if (['accessToken', 'refreshToken', 'userName', 'userUsername', 'userAvatar', 'userAvatarOwnerId', 'authPersistence', 'authRegistration', 'authEmailVerification', 'authReauth'].includes(name)) {
      if (value) session.values.set(name, value);
      else session.values.delete(name);
    }
  }),
}));
const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('next/headers', () => ({
  cookies: async () => session,
  headers: async () => new Headers({ origin: 'http://localhost:3000', host: 'localhost:3000' }),
}));
vi.mock('@/lib/schemas/auth.schema', () => ({
  loginSchema: { parse: (value: unknown) => value },
  registerSchema: { parse: (value: unknown) => value },
  newPasswordSchema: { safeParse: (value: unknown) => ({ success: true, data: value }) },
}));
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));
vi.mock('@/lib/return-intent', () => ({ normalizeReturnIntent: vi.fn() }));

import {
  logoutAction,
  registerAction,
  requestEmailVerificationAction,
  resendAccountEmailVerificationAction,
  restoreSessionAction,
  verifyAccountEmailAction,
  verifyRegistrationEmailAction,
} from './auth';
import { callApi } from '@/lib/server/api-client';

describe('logout recovery', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    callApiMock.mockReset();
    session.values.clear();
  });

  it('clears the browser session when the Auth owner cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('owner unavailable')));
    session.values.set('accessToken', 'development-test-token');
    session.values.set('userAvatar', 'https://images.example.test/old-account.png');
    expect(await logoutAction()).toEqual({ success: true, serverRevoked: false });
    for (const name of ['accessToken', 'refreshToken', 'userName', 'userUsername', 'userAvatar', 'userAvatarOwnerId', 'authPersistence', 'authRegistration', 'authEmailVerification', 'authReauth']) {
      expect(session.set).toHaveBeenCalledWith(name, '', expect.objectContaining({ maxAge: 0 }));
    }
  });

  it('refreshes an expired access token before asking the owner to revoke refresh sessions', async () => {
    const expiredPayload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 })).toString('base64url');
    session.values.set('accessToken', `header.${expiredPayload}.signature`);
    session.values.set('refreshToken', 'current-refresh');
    const refreshedToken = 'header.refreshed.signature';
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      void _init;
      return String(input).endsWith('/auth/refresh')
        ? new Response(JSON.stringify({ success: true, data: {
          accessToken: refreshedToken,
          refreshToken: 'rotated-refresh',
          session: { persistence: 'session', expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
        } }))
        : new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(logoutAction()).resolves.toEqual({ success: true, serverRevoked: true });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ Authorization: `Bearer ${refreshedToken}` });
  });
});

describe('verified session restore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    callApiMock.mockReset();
    session.values.clear();
  });

  it('hydrates only the Auth owner session projection and never returns a bearer token', async () => {
    session.values.set('accessToken', 'server-only-access-token');
    callApiMock.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      data: {
        user: { id: 'current-account', email: 'current@example.test', name: 'Current Account', username: null, avatar: null, role: 'LEARNER' },
        sessionRevision: 'abc123',
      },
      trace_id: 'trace-1',
    });
    const result = await restoreSessionAction();

    expect(callApi).toHaveBeenCalledWith('/auth/session', { method: 'GET' }, true);
    expect(result).toMatchObject({ success: true, user: { id: 'current-account', avatar: null }, sessionRevision: 'abc123' });
    expect(result).not.toHaveProperty('accessToken');
  });

  it('preserves cookies when the Auth owner reports a transient outage', async () => {
    session.values.set('accessToken', 'server-only-access-token');
    session.values.set('refreshToken', 'server-only-refresh-token');
    callApiMock.mockResolvedValue({
      success: false,
      code: 503,
      message: 'Authentication temporarily unavailable.',
      data: null,
      trace_id: '',
    });

    const result = await restoreSessionAction();

    expect(result).toMatchObject({ success: false, code: 503 });
    expect(session.values.get('accessToken')).toBe('server-only-access-token');
    expect(session.values.get('refreshToken')).toBe('server-only-refresh-token');
  });

  it('keeps the registration ticket HttpOnly and returns only masked registration metadata', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 202,
      message: 'Accepted',
      data: {
        verificationRequired: true,
        challengeTicket: 'server-only-ticket',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        resendAvailableAt: new Date(Date.now() + 60_000).toISOString(),
      },
    }), { status: 202 })));

    const result = await registerAction({
      name: 'Example Learner', email: 'learner@example.test', password: 'long-enough-password',
      confirmPassword: 'long-enough-password', accountType: 'LEARNER',
    });

    expect(result).toMatchObject({ success: true, verificationRequired: true, maskedEmail: 'l***@example.test' });
    expect(result).not.toHaveProperty('challengeTicket');
    expect(result).not.toHaveProperty('accessToken');
    expect(session.values.get('authRegistration')).toBe('server-only-ticket');
    const ticketCookie = session.set.mock.calls.find(([name, value]) => name === 'authRegistration' && value === 'server-only-ticket');
    expect(ticketCookie?.[2]).toMatchObject({ httpOnly: true, sameSite: 'lax' });
  });

  it('verifies with the HttpOnly ticket and keeps leading zeroes in the OTP', async () => {
    session.values.set('authRegistration', 'server-only-ticket');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'Verified',
      data: {
        user: { id: 'new-user', email: 'learner@example.test', name: 'Example Learner', role: 'LEARNER' },
        accessToken: 'server-only-access-token',
        refreshToken: 'server-only-refresh-token',
        session: { persistence: 'session', expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
      },
    }), { status: 200 })));

    const result = await verifyRegistrationEmailAction('001234');

    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toMatchObject({ challengeTicket: 'server-only-ticket', code: '001234' });
    expect(result).toMatchObject({ success: true, user: { id: 'new-user' } });
    expect(result).not.toHaveProperty('accessToken');
    expect(session.values.has('authRegistration')).toBe(false);
  });
});

describe('authenticated email verification ticket boundary', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    session.values.clear();
  });

  it('keeps the ticket in an HttpOnly cookie and adds it only in the server-side Auth request', async () => {
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    session.values.set('accessToken', `header.${payload}.signature`);
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: {
        challengeTicket: 'server-only-email-ticket',
        maskedEmail: 'l***@example.test',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        resendAvailableAt: new Date(Date.now() + 30_000).toISOString(),
      } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: {
        verified: true,
        emailVerifiedAt: '2026-10-27T12:00:00.000Z',
      } }))));

    const challenge = await requestEmailVerificationAction();
    expect(challenge.success).toBe(true);
    expect(challenge).not.toHaveProperty('challengeTicket');
    expect(session.values.get('authEmailVerification')).toBe('server-only-email-ticket');
    const cookie = session.set.mock.calls.find(([name, value]) => name === 'authEmailVerification' && value === 'server-only-email-ticket');
    expect(cookie?.[2]).toMatchObject({ httpOnly: true, sameSite: 'lax' });

    const verified = await verifyAccountEmailAction('000123');
    expect(verified).toMatchObject({
      success: true,
      data: { verified: true, emailVerifiedAt: '2026-10-27T12:00:00.000Z' },
    });
    expect(verified).not.toHaveProperty('challengeTicket');
    const verifyBody = JSON.parse(vi.mocked(fetch).mock.calls[1][1]?.body as string);
    expect(verifyBody).toEqual({ challengeTicket: 'server-only-email-ticket', code: '000123' });
    expect(session.values.has('authEmailVerification')).toBe(false);
  });

  it('resends with the server-side ticket from the HttpOnly cookie', async () => {
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    session.values.set('accessToken', `header.${payload}.signature`);
    session.values.set('authEmailVerification', 'server-only-email-ticket');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      resendAvailableAt: new Date(Date.now() + 30_000).toISOString(),
    } }))));

    await expect(resendAccountEmailVerificationAction()).resolves.toMatchObject({ success: true });
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(body).toEqual({ challengeTicket: 'server-only-email-ticket' });
  });
});
