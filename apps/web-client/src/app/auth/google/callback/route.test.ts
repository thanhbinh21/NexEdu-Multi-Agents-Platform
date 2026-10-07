import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

describe('Google handoff callback recovery', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns a failed Register handoff to Register with its safe continuation', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ success: false }) });
    const query = new URLSearchParams({
      handoff: 'spent-handoff',
      oauthCookieName: 'oauth_google_pkce_state-1',
      oauthOrigin: 'REGISTER',
      returnTo: '/learning-packs/java?catalogVersion=2',
    });

    const response = await GET(new NextRequest(`http://localhost:3000/auth/google/callback?${query}`));
    const destination = new URL(response.headers.get('location')!);

    expect(destination.pathname).toBe('/register');
    expect(destination.searchParams.get('oauthError')).toBe('callback_failed');
    expect(destination.searchParams.get('returnTo')).toBe('/learning-packs/java?catalogVersion=2');
    expect(response.headers.get('set-cookie')).toContain('oauth_google_pkce_state-1=');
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
          returnTo: '/admin/instructor-requests/request_123',
          user: { role: 'LEARNER', name: 'Learner' },
        },
      }),
    });
    const query = new URLSearchParams({ handoff: 'accepted-handoff' });

    const response = await GET(new NextRequest(`http://localhost:3000/auth/google/callback?${query}`));
    const destination = new URL(response.headers.get('location')!);

    expect(destination.pathname).toBe('/dashboard');
  });
});
