import { afterEach, describe, expect, it, vi } from 'vitest';

const requestContext = vi.hoisted(() => ({ values: { origin: 'http://localhost:3000', host: 'localhost:3000' } as Record<string, string> }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: vi.fn(), set: vi.fn() }),
  headers: async () => new Headers(requestContext.values),
}));

import { assertSameOriginRequest, buildAuthSessionCookieEntries, getSessionRevision, sessionCookieMaxAge } from './server-session';

afterEach(() => {
  vi.restoreAllMocks();
  requestContext.values = { origin: 'http://localhost:3000', host: 'localhost:3000' };
});

describe('server session boundaries', () => {
  it('accepts a request origin matching the forwarded host and protocol', async () => {
    requestContext.values = {
      origin: 'https://nexedu.example',
      host: 'internal-web:3000',
      'x-forwarded-host': 'nexedu.example',
      'x-forwarded-proto': 'https',
    };

    await expect(assertSameOriginRequest()).resolves.toBeUndefined();
  });

  it('rejects a request origin that does not match the host', async () => {
    requestContext.values = { origin: 'https://attacker.example', host: 'nexedu.example' };

    await expect(assertSameOriginRequest()).rejects.toThrow('Same-origin request required');
  });

  it('uses the Auth absolute deadline for persistent cookies and omits Max-Age for session cookies', () => {
    const now = Date.parse('2026-10-27T00:00:00.000Z');
    expect(sessionCookieMaxAge({ persistence: 'persistent', expiresAt: '2026-10-27T01:00:00.000Z' }, now)).toBe(3600);
    expect(sessionCookieMaxAge({ persistence: 'session', expiresAt: '2026-10-28T00:00:00.000Z' }, now)).toBeUndefined();
    expect(sessionCookieMaxAge({ persistence: 'persistent', expiresAt: '2026-10-26T23:59:59.000Z' }, now)).toBe(0);
  });

  it('refuses to write cookies from missing or expired owner session metadata', () => {
    const now = Date.parse('2026-10-27T00:00:00.000Z');
    expect(() => buildAuthSessionCookieEntries({
      accessToken: 'access',
      refreshToken: 'refresh',
      session: { persistence: 'persistent', expiresAt: '2026-10-26T23:59:59.000Z' },
    }, now)).toThrow('Auth owner returned invalid session metadata');
  });

  it('returns a one-way SHA-256 marker instead of the access credential', () => {
    const marker = getSessionRevision('example-access-token');

    expect(marker).toMatch(/^[0-9a-f]{64}$/);
    expect(marker).not.toContain('example-access-token');
  });
});
