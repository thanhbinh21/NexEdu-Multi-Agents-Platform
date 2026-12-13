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
  getAuthSecurityHistoryAction,
  getAuthSessionsAction,
  logoutAction,
  loginAction,
  registerAction,
  revokeAuthSessionAction,
  revokeAllAuthSessionsAction,
  requestEmailVerificationAction,
  resendAccountEmailVerificationAction,
  restoreSessionAction,
  verifyAccountEmailAction,
  verifyRegistrationEmailAction,
  validateCreatorInvitationAction,
} from './auth';
import { callApi } from '@/lib/server/api-client';

describe('logout recovery', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    callApiMock.mockReset();
    session.values.clear();
  });

  it('reports an unavailable sign-in without blaming credentials or exposing backend diagnostics', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: false, code: 500,
      message: 'Prisma private-database-detail', data: null }, { status: 500 })));
    const result = await loginAction({ email: 'learner@example.test', password: 'test-password', rememberMe: false });
    expect(result).toEqual({ success: false, code: 500, message: 'Không thể đăng nhập lúc này. Vui lòng thử lại.' });
    expect(session.set).not.toHaveBeenCalled();
  });

  it('sets persistent 7-day refresh cookie and caps accessTokenExpiresAt to cookie window when rememberMe is true', async () => {
    const sevenDaysExp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
    const accessPayload = Buffer.from(JSON.stringify({ exp: sevenDaysExp })).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        user: { id: 'user-1', email: 'user@example.test', name: 'Example User', role: 'LEARNER' },
        accessToken: `header.${accessPayload}.signature`,
        refreshToken: 'persistent-refresh-token',
        session: { persistence: 'persistent', expiresAt },
      },
    }), { status: 200 })));

    const result = await loginAction({ email: 'user@example.test', password: 'test-password', rememberMe: true });

    expect(result.success).toBe(true);
    expect(result.accessTokenExpiresAt).toBeDefined();
    expect(result.accessTokenExpiresAt!).toBeLessThanOrEqual(Date.now() + 15 * 60 * 1000 + 2_000);
    const refreshSet = session.set.mock.calls.find(([name, value]) => name === 'refreshToken' && value === 'persistent-refresh-token');
    expect(refreshSet?.[2]?.maxAge).toBeGreaterThan(6 * 24 * 60 * 60);
    const accessSet = session.set.mock.calls.find(([name, value]) => name === 'accessToken' && value === `header.${accessPayload}.signature`);
    expect(accessSet?.[2]?.maxAge).toBeLessThanOrEqual(15 * 60);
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

  it('does not rotate credentials from a protected Auth read after access expiry', async () => {
    const expiredPayload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 })).toString('base64url');
    session.values.set('accessToken', `header.${expiredPayload}.signature`);
    session.values.set('refreshToken', 'protected-read-refresh');
    const refreshedPayload = Buffer.from(JSON.stringify({ userId: 'session-user', role: 'LEARNER', exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => String(input).endsWith('/auth/refresh')
      ? new Response(JSON.stringify({ success: true, data: {
        accessToken: `header.${refreshedPayload}.signature`,
        refreshToken: 'rotated-refresh',
        session: { persistence: 'session', expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
      } }))
      : new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: { items: [], nextCursor: null }, trace_id: '' })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAuthSessionsAction()).resolves.toMatchObject({ success: false, code: 401 });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(session.values.get('refreshToken')).toBe('protected-read-refresh');
    expect(session.set).not.toHaveBeenCalled();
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

  it('validates a Creator invitation with the OTP and keeps its registration ticket HttpOnly', async () => {
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        email: 'creator@example.test',
        challengeTicket: 'server-only-creator-registration-ticket-1234567890',
        expiresAt,
      },
    }), { status: 200 })));

    const result = await validateCreatorInvitationAction(
      'A'.repeat(64),
      '001234',
    );

    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toEqual({
      code: 'a'.repeat(64), otp: '001234',
    });
    expect(result).toMatchObject({ success: true, data: { email: 'creator@example.test', expiresAt } });
    expect(result).not.toHaveProperty('challengeTicket');
    expect(session.values.get('authRegistration')).toBe('server-only-creator-registration-ticket-1234567890');
    const ticketOptions = session.set.mock.calls.find(([name, value]) => name === 'authRegistration' && value === 'server-only-creator-registration-ticket-1234567890')?.[2];
    expect(ticketOptions).toMatchObject({ httpOnly: true, sameSite: 'lax' });
    expect(ticketOptions?.maxAge).toBeGreaterThan(0);
    expect(ticketOptions?.maxAge).toBeLessThanOrEqual(15 * 60);
  });

  it('registers a Creator directly into an authenticated session and clears the invitation ticket', async () => {
    const accessPayload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    session.values.set('authRegistration', 'server-only-creator-ticket');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        user: { id: 'creator-1', email: 'creator@example.test', name: 'Example Creator', role: 'CREATOR' },
        accessToken: `header.${accessPayload}.signature`,
        refreshToken: 'server-only-refresh-token',
        session: { persistence: 'session', expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
      },
    }), { status: 200 })));

    const result = await registerAction({
      name: 'Example Creator', email: 'creator@example.test', password: 'long-enough-password',
      confirmPassword: 'long-enough-password', accountType: 'CREATOR',
    });

    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toMatchObject({
      accountType: 'CREATOR', creatorInvitationTicket: 'server-only-creator-ticket',
    });
    expect(result).toMatchObject({ success: true, code: 200, user: { id: 'creator-1', role: 'CREATOR' } });
    expect(result).not.toHaveProperty('verificationRequired');
    expect(session.values.get('accessToken')).toBe(`header.${accessPayload}.signature`);
    expect(session.values.has('authRegistration')).toBe(false);
  });

  it('maps an expired Creator ticket to recovery guidance without exposing backend text', async () => {
    session.values.set('authRegistration', 'expired-creator-ticket');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false,
      code: 403,
      message: 'private auth-service implementation detail',
      data: { reason: 'VERIFICATION_INVALID_OR_EXPIRED' },
    }), { status: 403 })));

    const result = await registerAction({
      name: 'Example Creator', email: 'creator@example.test', password: 'long-enough-password',
      confirmPassword: 'long-enough-password', accountType: 'CREATOR',
    });

    expect(result).toMatchObject({ success: false, code: 403 });
    expect(result.message).toMatch(/hết hạn|cấp lại/i);
    expect(result.message).not.toContain('private auth-service');
    expect(session.values.has('authRegistration')).toBe(false);
  });

  it('does not accept a pending 202 response for Creator registration', async () => {
    session.values.set('authRegistration', 'server-only-creator-ticket');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 202,
      data: {
        verificationRequired: true,
        challengeTicket: 'server-only-creator-ticket',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        resendAvailableAt: new Date(Date.now() + 30_000).toISOString(),
      },
    }), { status: 202 })));

    const result = await registerAction({
      name: 'Example Creator', email: 'creator@example.test', password: 'long-enough-password',
      confirmPassword: 'long-enough-password', accountType: 'CREATOR',
    });

    expect(result).toMatchObject({ success: false, code: 202 });
    expect(result).not.toHaveProperty('verificationRequired');
    expect(session.values.has('accessToken')).toBe(false);
    expect(session.values.get('authRegistration')).toBe('server-only-creator-ticket');
  });

  it('treats Creator invitation service failures as retryable without exposing backend text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false,
      code: 503,
      message: 'private gateway or provider diagnostic',
      data: { reason: 'SERVICE_UNAVAILABLE' },
    }), { status: 503 })));

    const result = await validateCreatorInvitationAction('a'.repeat(64), '012345');

    expect(result).toMatchObject({ success: false, code: 503 });
    expect(result.message).toMatch(/thử lại sau/i);
    expect(result.message).not.toContain('private gateway');
  });

  it('keeps Auth invalid-invitation responses at HTTP 400 and maps their reason safely', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false,
      code: 400,
      message: 'private Auth implementation detail',
      data: { reason: 'VERIFICATION_INVALID_OR_EXPIRED' },
    }), { status: 400 })));

    const result = await validateCreatorInvitationAction('a'.repeat(64), '001234');

    expect(result).toMatchObject({ success: false, code: 400 });
    expect(result.message).toMatch(/không hợp lệ hoặc đã hết hạn/i);
    expect(result.message).not.toContain('private Auth');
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

  it('binds a leading-zero account code to the requesting session and keeps the ticket HttpOnly', async () => {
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
    const [start, verify] = vi.mocked(fetch).mock.calls;
    const authorization = new Headers(start[1]?.headers).get('Authorization');
    expect(authorization).toBe('Bearer ' + session.values.get('accessToken'));
    expect(new Headers(verify[1]?.headers).get('Authorization')).toBe(authorization);
    const verifyBody = JSON.parse(verify[1]?.body as string);
    expect(verifyBody).toEqual({ challengeTicket: 'server-only-email-ticket', code: '000123' });
    expect(session.values.has('authEmailVerification')).toBe(false);
  });

  it('does not submit an account ticket anonymously when the session is missing', async () => {
    session.values.set('authEmailVerification', 'server-only-email-ticket');
    vi.stubGlobal('fetch', vi.fn());
    await expect(verifyAccountEmailAction('000123')).resolves.toMatchObject({ success: false, code: 401 });
    await expect(resendAccountEmailVerificationAction()).resolves.toMatchObject({ success: false, code: 401 });
    expect(fetch).not.toHaveBeenCalled();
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
    expect(new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers).get('Authorization'))
      .toBe('Bearer ' + session.values.get('accessToken'));
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(body).toEqual({ challengeTicket: 'server-only-email-ticket' });
  });
});

describe('security session actions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    session.values.clear();
  });

  function authenticate() {
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    session.values.set('accessToken', `header.${payload}.signature`);
  }

  it('loads private session and history pages without caching them', async () => {
    authenticate();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { items: [], nextCursor: 'next sessions' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { items: [], nextCursor: null } })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAuthSessionsAction('cursor /+', 25)).resolves.toMatchObject({
      success: true,
      data: { items: [], nextCursor: 'next sessions' },
    });
    await expect(getAuthSecurityHistoryAction('history cursor', 10)).resolves.toMatchObject({
      success: true,
      data: { items: [], nextCursor: null },
    });

    const sessionsUrl = new URL(String(fetchMock.mock.calls[0][0]));
    const historyUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(sessionsUrl.pathname).toBe('/auth/sessions');
    expect(sessionsUrl.searchParams.get('cursor')).toBe('cursor /+');
    expect(sessionsUrl.searchParams.get('limit')).toBe('25');
    expect(historyUrl.pathname).toBe('/auth/security/history');
    expect(historyUrl.searchParams.get('cursor')).toBe('history cursor');
    expect(historyUrl.searchParams.get('limit')).toBe('10');
    expect(fetchMock.mock.calls.every(([, init]) => init?.cache === 'no-store')).toBe(true);
    expect(fetchMock.mock.calls.every(([, init]) => (init?.headers as Record<string, string>).Authorization === `Bearer ${session.values.get('accessToken')}`)).toBe(true);
  });

  it('keeps reauth proof server-only and clears the browser session after revoke-all', async () => {
    authenticate();
    session.values.set('refreshToken', 'server-only-refresh');
    session.values.set('authReauth', 'server-only-reauth');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      revoked: true,
      currentSessionRevoked: true,
      accessResidualSeconds: 900,
    } })));
    vi.stubGlobal('fetch', fetchMock);

    const result = await revokeAllAuthSessionsAction();

    expect(result).toMatchObject({ success: true, data: {
      revoked: true,
      currentSessionRevoked: true,
      accessResidualSeconds: 900,
    } });
    expect(result).not.toHaveProperty('reauthTicket');
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:8000/auth/sessions/revoke-all');
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({ reauthTicket: 'server-only-reauth' });
    expect(session.values.has('authReauth')).toBe(false);
    expect(session.values.has('accessToken')).toBe(false);
    expect(session.values.has('refreshToken')).toBe(false);
  });

  it('does not clear the current login when another session is revoked', async () => {
    authenticate();
    session.values.set('refreshToken', 'current-refresh');
    session.values.set('authReauth', 'server-only-reauth');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      revoked: true,
      currentSessionRevoked: false,
      accessResidualSeconds: 900,
    } }))));

    await expect(revokeAuthSessionAction('session-123')).resolves.toMatchObject({
      success: true,
      data: { currentSessionRevoked: false },
    });

    expect(session.values.get('accessToken')).toBeTruthy();
    expect(session.values.get('refreshToken')).toBe('current-refresh');
    expect(session.values.has('authReauth')).toBe(false);
  });

  it('rejects invalid session ids and page sizes before contacting Auth', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(revokeAuthSessionAction('../logout')).resolves.toMatchObject({ success: false, code: 400 });
    await expect(getAuthSessionsAction(null, 51)).resolves.toMatchObject({ success: false, code: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
