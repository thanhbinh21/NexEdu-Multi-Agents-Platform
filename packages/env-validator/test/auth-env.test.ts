import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateAuthServiceEnv } from '../src/index.js';

const base = {
  DATABASE_URL: 'postgresql://user:password@example.test/db',
  REDIS_URL: 'redis://example.test:6379',
  JWT_SECRET: 'a-development-only-jwt-secret-that-is-longer-than-32-characters',
  INTERNAL_SERVICE_SECRET: 'development-only-internal-secret',
};

function stubAuthEnv(overrides: Record<string, string | undefined> = {}) {
  for (const [key, value] of Object.entries({
    GOOGLE_CLIENT_ID: undefined,
    GOOGLE_CLIENT_SECRET: undefined,
    GOOGLE_REDIRECT_URL: undefined,
    WEB_APP_URL: undefined,
    ...base,
    ...overrides,
  })) {
    vi.stubEnv(key, value);
  }
}

describe('Auth service environment validation', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('requires a Web callback origin when the complete Google OAuth unit is enabled', () => {
    stubAuthEnv({
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'development-google-secret',
      GOOGLE_REDIRECT_URL: 'http://localhost:8000/auth/google/callback',
      WEB_APP_URL: undefined,
    });

    expect(() => validateAuthServiceEnv()).toThrow('WEB_APP_URL is required when Google OAuth is configured');
  });

  it('accepts a complete Google OAuth configuration with the Web callback origin', () => {
    stubAuthEnv({
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'development-google-secret',
      GOOGLE_REDIRECT_URL: 'http://localhost:8000/auth/google/callback',
      WEB_APP_URL: 'http://localhost:3000',
    });

    expect(validateAuthServiceEnv()).toMatchObject({
      GOOGLE_REDIRECT_URL: 'http://localhost:8000/auth/google/callback',
      WEB_APP_URL: 'http://localhost:3000',
    });
  });

  it('keeps Google OAuth optional when none of its credentials are configured', () => {
    stubAuthEnv({ WEB_APP_URL: undefined });

    expect(validateAuthServiceEnv().GOOGLE_CLIENT_ID).toBeUndefined();
  });
});
