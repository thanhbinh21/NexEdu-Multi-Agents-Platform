import { describe, expect, it } from 'vitest';
import { googleOAuthFailureHref, googleOAuthPkceCookieName, normalizeGoogleOAuthOrigin, sanitizeGoogleSignupDraft } from '../src/google-oauth.js';

describe('googleOAuthPkceCookieName', () => {
  it('uses the OAuth state to isolate concurrent PKCE cookies', () => {
    const first = 'A'.repeat(43);
    const second = 'B'.repeat(43);
    expect(googleOAuthPkceCookieName(first)).toBe(`oauth_google_pkce_${first}`);
    expect(googleOAuthPkceCookieName(second)).toBe(`oauth_google_pkce_${second}`);
    expect(googleOAuthPkceCookieName(first)).not.toBe(googleOAuthPkceCookieName(second));
  });

  it('rejects state values that cannot safely form a cookie name', () => {
    expect(googleOAuthPkceCookieName(`${'A'.repeat(42)}; Secure`)).toBeNull();
    expect(googleOAuthPkceCookieName(undefined)).toBeNull();
  });
});

describe('normalizeGoogleOAuthOrigin', () => {
  it('allows only Login or Register as a server-stored recovery origin', () => {
    expect(normalizeGoogleOAuthOrigin('REGISTER')).toBe('REGISTER');
    expect(normalizeGoogleOAuthOrigin('LOGIN')).toBe('LOGIN');
    expect(normalizeGoogleOAuthOrigin('https://attacker.example')).toBe('LOGIN');
    expect(normalizeGoogleOAuthOrigin(undefined)).toBe('LOGIN');
  });
});

describe('sanitizeGoogleSignupDraft', () => {
  it('retains only bounded name and normalized email fields', () => {
    expect(sanitizeGoogleSignupDraft({ name: '  Linh Nguyen  ', email: '  LINH@', password: 'must-not-persist' }))
      .toEqual({ name: '  Linh Nguyen  ', email: 'linh@' });
  });

  it('rejects malformed or oversized draft values', () => {
    expect(sanitizeGoogleSignupDraft({ name: 'N'.repeat(201), email: 'n@example.test' })).toBeNull();
    expect(sanitizeGoogleSignupDraft({ name: 'Linh', email: 'e'.repeat(321) })).toBeNull();
  });
});

describe('googleOAuthFailureHref', () => {
  it('returns Register recovery with a validated continuation and whitelisted origin', () => {
    expect(googleOAuthFailureHref('REGISTER', 'cancelled', '/learning-packs/java?catalogVersion=2'))
      .toBe('/register?oauthError=cancelled&returnTo=%2Flearning-packs%2Fjava%3FcatalogVersion%3D2');
  });

  it('rejects arbitrary callback origins and unsafe continuations', () => {
    expect(googleOAuthFailureHref('https://attacker.example', 'callback_failed', '//attacker.example'))
      .toBe('/login?oauthError=callback_failed');
  });

  it('returns a failed link callback to the current account security panel', () => {
    expect(googleOAuthFailureHref('LOGIN', 'callback_failed', null, true))
      .toBe('/profile?tab=security&oauthError=google_link_failed');
  });
});
