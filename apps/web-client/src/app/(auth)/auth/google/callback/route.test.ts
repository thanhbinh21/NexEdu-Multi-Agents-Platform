import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const authSessionMocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@/lib/auth/server-session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/server-session')>();
  return { ...actual, refreshAuthSession: authSessionMocks.refresh };
});

import { GET } from './route';

describe('Google handoff callback recovery', () => {
  const fetchMock = vi.fn();
  const currentAccessToken = () => `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url')}.signature`;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    authSessionMocks.refresh.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(['failure', 'login', 'link', 'reauth'] as const)('uses the configured public origin for %s behind the production proxy', async (flow) => {
    vi.stubEnv('APP_ORIGIN', 'https://nexedu.click');
    vi.stubEnv('NODE_ENV', 'production');
    const data = flow === 'link'
      ? { linked: true, returnTo: '/profile?tab=security' }
      : flow === 'reauth'
        ? { reauthTicket: 'server-only-proof', expiresAt: new Date(Date.now() + 300_000).toISOString() }
        : { accessToken: 'access', refreshToken: 'refresh', session: { persistence: 'session', expiresAt: new Date(Date.now() + 3600_000).toISOString() }, user: { role: 'LEARNER' } };
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true, data }) });
    const query = new URLSearchParams();
    if (flow !== 'failure') query.set('handoff', 'single-use-handoff');
    if (flow === 'link') query.set('oauthLink', '1');
    if (flow === 'reauth') query.set('oauthReauth', '1');
    const request = new NextRequest(`https://0.0.0.0:3000/auth/google/callback?${query}`, {
      headers: { cookie: `accessToken=${currentAccessToken()}`, 'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'http' },
    });
    const response = await GET(request);
    const destination = new URL(response.headers.get('location')!);
    expect(destination.origin).toBe('https://nexedu.click');
    expect(destination.pathname).toBe(flow === 'failure' ? '/login' : flow === 'login' ? '/dashboard' : '/profile');
    expect(response.headers.get('set-cookie')).toContain('HttpOnly; Secure; SameSite=Lax');
    expect(destination.href).not.toContain('single-use-handoff');
    expect(destination.href).not.toContain('server-only-proof');
  });

  it('returns a failed Register handoff to Register with its safe continuation', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ success: false }) });
    const query = new URLSearchParams({
      handoff: 'spent-handoff',
      oauthCookieName: 'oauth_google_pkce_state-1',
      oauthOrigin: 'REGISTER',
      returnTo: '/roadmaps/java?view=graph',
    });

    const response = await GET(new NextRequest(`http://localhost:3000/auth/google/callback?${query}`));
    const destination = new URL(response.headers.get('location')!);

    expect(destination.pathname).toBe('/register');
    expect(destination.searchParams.get('oauthError')).toBe('callback_failed');
    expect(destination.searchParams.get('returnTo')).toBe('/roadmaps/java?view=graph');
    expect(response.headers.get('set-cookie')).toContain('oauth_google_pkce_state-1=');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'error', signal: expect.any(AbortSignal) });
  });

  it('returns failed Google linking to the existing security panel', async () => {
    fetchMock.mockRejectedValue(new Error('owner unavailable'));
    const query = new URLSearchParams({ handoff: 'spent-handoff', oauthLink: '1' });

    const response = await GET(new NextRequest(`http://localhost:3000/auth/google/callback?${query}`));
    const destination = new URL(response.headers.get('location')!);

    expect(destination.pathname).toBe('/profile');
    expect(destination.searchParams.get('tab')).toBe('security');
    expect(destination.searchParams.get('oauthError')).toBe('google_link_failed');
  });

  it('rejects an unsafe continuation during recovery', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ success: false }) });
    const query = new URLSearchParams({
      handoff: 'spent-handoff', oauthOrigin: 'REGISTER', returnTo: '//attacker.example',
    });

    const response = await GET(new NextRequest(`http://localhost:3000/auth/google/callback?${query}`));
    const destination = new URL(response.headers.get('location')!);

    expect(destination.origin).toBe('http://localhost:3000');
    expect(destination.pathname).toBe('/register');
    expect(destination.searchParams.has('returnTo')).toBe(false);
  });

  it('preserves an Admin review return path only for an Admin Google session', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          session: { persistence: 'session', expiresAt: new Date(Date.now() + 60 * 60_000).toISOString() },
          returnTo: '/admin/instructor-requests/request_123',
          user: { role: 'LEARNER', name: 'Learner' },
        },
      }),
    });
    const query = new URLSearchParams({ handoff: 'accepted-handoff' });

    const response = await GET(new NextRequest(`http://localhost:3000/auth/google/callback?${query}`));
    const destination = new URL(response.headers.get('location')!);
    const cookies = response.headers.get('set-cookie') || '';

    expect(destination.pathname).toBe('/dashboard');
    expect(cookies).toContain('refreshToken=refresh-token');
    expect(cookies).toContain('SameSite=Lax');
    expect(cookies).not.toContain('authPersistence=persistent');
    expect(cookies).not.toMatch(/refreshToken=refresh-token; Path=\/; Max-Age=/);
  });

  it('exchanges Google reauthentication with the existing access cookie and stores its proof HttpOnly', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { reauthTicket: 'server-only-reauth', expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() } }),
    });
    const query = new URLSearchParams({ handoff: 'reauth-handoff', oauthReauth: '1' });
    const accessToken = currentAccessToken();
    const request = new NextRequest(`http://localhost:3000/auth/google/callback?${query}`, {
      headers: { cookie: `accessToken=${accessToken}; refreshToken=current-refresh` },
    });

    const response = await GET(request);
    const destination = new URL(response.headers.get('location')!);

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `Bearer ${accessToken}` }),
    }));
    expect(destination.pathname).toBe('/profile');
    expect(destination.searchParams.get('oauthStatus')).toBe('google_reauthenticated');
    expect(response.headers.get('set-cookie')).toContain('authReauth=server-only-reauth');
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    expect(destination.href).not.toContain('server-only-reauth');
  });

  it('does not replace the current session when a protected Google LINK handoff completes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { linked: true, returnTo: '/profile?tab=security' } }),
    });
    const query = new URLSearchParams({ handoff: 'link-handoff', oauthLink: '1' });
    const accessToken = currentAccessToken();
    const request = new NextRequest(`http://localhost:3000/auth/google/callback?${query}`, {
      headers: { cookie: `accessToken=${accessToken}; refreshToken=current-refresh` },
    });

    const response = await GET(request);
    const destination = new URL(response.headers.get('location')!);
    const cookies = response.headers.get('set-cookie') || '';

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `Bearer ${accessToken}` }),
    }));
    expect(destination.searchParams.get('oauthStatus')).toBe('google_linked');
    expect(cookies).not.toContain(`accessToken=${accessToken}`);
    expect(cookies).not.toContain('refreshToken=');
  });

  it('does not refresh an expired access cookie from the Google LINK callback', async () => {
    authSessionMocks.refresh.mockResolvedValue('rotated-access-token');
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { linked: true, returnTo: '/profile?tab=security' } }),
    });
    const expiredToken = `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 })).toString('base64url')}.signature`;
    const query = new URLSearchParams({ handoff: 'link-handoff', oauthLink: '1' });
    const request = new NextRequest(`http://localhost:3000/auth/google/callback?${query}`, {
      headers: { cookie: `accessToken=${expiredToken}; refreshToken=current-refresh` },
    });

    const response = await GET(request);

    expect(authSessionMocks.refresh).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(new URL(response.headers.get('location')!).searchParams.get('oauthError')).toBe('google_link_failed');
    expect(response.headers.get('set-cookie')).not.toContain('accessToken=');
    expect(response.headers.get('set-cookie')).not.toContain('refreshToken=');
  });
});
