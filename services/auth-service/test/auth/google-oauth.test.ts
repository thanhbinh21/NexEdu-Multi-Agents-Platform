import { createHmac, createSign, generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createGoogleAuthorizationRequest,
  verifyGoogleIdToken,
} from '../../src/auth/google-oauth.js';

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

function signedGoogleToken(payload: Record<string, unknown>, privateKey: ReturnType<typeof generateKeyPairSync>['privateKey']): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' }));
  const body = base64url(JSON.stringify(payload));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  signer.end();
  return `${header}.${body}.${signer.sign(privateKey).toString('base64url')}`;
}

describe('Google OAuth protocol helpers', () => {
  const now = new Date('2026-08-20T00:00:00.000Z');

  it('creates an authorization URL with independent state, nonce and PKCE values', () => {
    const request = createGoogleAuthorizationRequest({
      clientId: 'client-id.apps.googleusercontent.com',
      redirectUrl: 'http://localhost:8000/auth/google/callback',
    });

    const url = new URL(request.authorizationUrl);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe(request.state);
    expect(url.searchParams.get('nonce')).toBe(request.nonce);
    expect(request.state).not.toBe(request.nonce);
    expect(request.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
  });

  it('verifies a Google RS256 token and rejects a nonce mismatch', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = publicKey.export({ format: 'jwk' });
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ keys: [{ ...jwk, kid: 'test-kid', alg: 'RS256', use: 'sig' }] }),
    });
    const token = signedGoogleToken({
      iss: 'https://accounts.google.com',
      aud: 'client-id.apps.googleusercontent.com',
      exp: Math.floor(now.getTime() / 1000) + 600,
      iat: Math.floor(now.getTime() / 1000) - 60,
      sub: 'google-subject-1',
      email: 'learner@example.test',
      email_verified: true,
      name: 'Learner',
      nonce: 'expected-nonce',
    }, privateKey);

    await expect(verifyGoogleIdToken(token, {
      clientId: 'client-id.apps.googleusercontent.com',
      expectedNonce: 'expected-nonce',
      now,
      fetcher,
    })).resolves.toMatchObject({ sub: 'google-subject-1', email: 'learner@example.test' });

    await expect(verifyGoogleIdToken(token, {
      clientId: 'client-id.apps.googleusercontent.com',
      expectedNonce: 'other-nonce',
      now,
      fetcher,
    })).rejects.toThrow('Google ID token nonce mismatch');
  });

  it('rejects a token with an invalid signature before trusting its claims', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = publicKey.export({ format: 'jwk' });
    const token = signedGoogleToken({
      iss: 'accounts.google.com', aud: 'client-id.apps.googleusercontent.com',
      exp: Math.floor(now.getTime() / 1000) + 600, iat: Math.floor(now.getTime() / 1000) - 60,
      sub: 'google-subject-1', email: 'learner@example.test', email_verified: true, nonce: 'nonce',
    }, other.privateKey);

    await expect(verifyGoogleIdToken(token, {
      clientId: 'client-id.apps.googleusercontent.com', expectedNonce: 'nonce', now,
      fetcher: vi.fn().mockResolvedValue({ ok: true, json: async () => ({ keys: [{ ...jwk, kid: 'test-kid' }] }) }),
    })).rejects.toThrow('Google ID token signature is invalid');
  });
});
