import { describe, expect, it } from 'vitest';
import { buildGoogleOAuthAuthorizationUrl } from './google-oauth-url';

describe('buildGoogleOAuthAuthorizationUrl', () => {
  it('marks Register as its recovery origin and keeps only a safe return intent', () => {
    const url = new URL(buildGoogleOAuthAuthorizationUrl('https://gateway.example', 'register', '/learning-packs/java?catalogVersion=2'));

    expect(url.origin).toBe('https://gateway.example');
    expect(url.pathname).toBe('/auth/google');
    expect(url.searchParams.get('origin')).toBe('REGISTER');
    expect(url.searchParams.get('returnTo')).toBe('/learning-packs/java?catalogVersion=2');
  });

  it('does not label a Login attempt as Register', () => {
    const url = new URL(buildGoogleOAuthAuthorizationUrl('https://gateway.example', 'login', 'https://attacker.example'));

    expect(url.searchParams.has('origin')).toBe(false);
    expect(url.searchParams.has('returnTo')).toBe(false);
  });

  it('carries the login Remember Me choice into the OAuth start request', () => {
    const remembered = new URL(buildGoogleOAuthAuthorizationUrl('https://gateway.example', 'login', null, true));
    const temporary = new URL(buildGoogleOAuthAuthorizationUrl('https://gateway.example', 'login', null, false));

    expect(remembered.searchParams.get('rememberMe')).toBe('true');
    expect(temporary.searchParams.get('rememberMe')).toBe('false');
  });
});
