import { describe, expect, it } from 'vitest';
import { buildGoogleSessionCookieHeaders } from './google-auth-cookie';

describe('buildGoogleSessionCookieHeaders', () => {
  it('expires host and shared-domain cookies before writing the new session', () => {
    const headers = buildGoogleSessionCookieHeaders({
      domain: '.nexedu.example',
      secure: true,
      cookies: [{ name: 'accessToken', value: 'new-token', maxAge: 900 }],
    });

    expect(headers).toHaveLength(3);
    expect(headers[0]).toContain('accessToken=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect(headers[0]).not.toContain('Domain=');
    expect(headers[1]).toContain('accessToken=; Path=/; Domain=.nexedu.example; Max-Age=0');
    expect(headers[2]).toContain('accessToken=new-token; Path=/; Domain=.nexedu.example; Max-Age=900');
    expect(headers.every((header) => header.includes('HttpOnly') && header.includes('Secure') && header.includes('SameSite=None'))).toBe(true);
  });

  it('writes only a host cookie when no shared domain is configured', () => {
    const headers = buildGoogleSessionCookieHeaders({
      secure: false,
      cookies: [{ name: 'refreshToken', value: 'refresh-value', maxAge: 3600 }],
    });

    expect(headers).toHaveLength(2);
    expect(headers[1]).toContain('refreshToken=refresh-value; Path=/; Max-Age=3600');
    expect(headers[1]).not.toContain('Domain=');
    expect(headers[1]).toContain('SameSite=Lax');
  });
});
