import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDevelopmentLoopbackWebAppUrl, isPublicHttpsWebAppUrl, validateAuthServiceEnv, validatePlatformNotificationEnv, validatePaymentServiceEnv } from '../src/index.js';

const base = {
  DATABASE_URL: 'postgresql://user:password@example.test/db',
  REDIS_URL: 'redis://example.test:6379',
  JWT_SECRET: 'a-development-only-jwt-secret-that-is-longer-than-32-characters',
  INTERNAL_SERVICE_SECRET: 'development-only-internal-secret',
  AUTH_OTP_SECRET: 'development-only-otp-secret-at-least-32-characters',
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

  it('logs a stable validation code without exposing environment field names', () => {
    stubAuthEnv({ DATABASE_URL: undefined });
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      expect(() => validateAuthServiceEnv()).toThrow('ENV_VALIDATION_FAILED');
      expect(diagnostic.mock.calls).toEqual([[JSON.stringify({ errorCode: 'ENV_VALIDATION_FAILED' })]]);
      expect(JSON.stringify(diagnostic.mock.calls)).not.toContain('DATABASE_URL');
      expect(JSON.stringify(diagnostic.mock.calls)).not.toContain('postgresql');
    } finally {
      diagnostic.mockRestore();
    }
  });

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

  it('requires an independent OTP HMAC secret of at least 32 characters', () => {
    stubAuthEnv({ AUTH_OTP_SECRET: 'too-short' });
    expect(() => validateAuthServiceEnv()).toThrow();
    stubAuthEnv({ AUTH_OTP_SECRET: undefined });
    expect(() => validateAuthServiceEnv()).toThrow();
  });

  it('refuses reusing the JWT or internal service secret for OTP HMAC', () => {
    stubAuthEnv({ AUTH_OTP_SECRET: base.JWT_SECRET });
    expect(() => validateAuthServiceEnv()).toThrow('distinct');
    stubAuthEnv({ INTERNAL_SERVICE_SECRET: base.AUTH_OTP_SECRET });
    expect(() => validateAuthServiceEnv()).toThrow('distinct');
  });

  it('bounds configured access JWT lifetimes to 1 second through 15 minutes', () => {
    for (const value of ['1h', '901s', '16m', '0s', '900']) {
      stubAuthEnv({ JWT_ACCESS_EXPIRY: value });
      expect(() => validateAuthServiceEnv(), value).toThrow();
    }
    for (const value of ['1s', '900s', '15m']) {
      stubAuthEnv({ JWT_ACCESS_EXPIRY: value });
      expect(validateAuthServiceEnv().JWT_ACCESS_EXPIRY).toBe(value);
    }
  });
});

describe('Auth email environment validation', () => {
  afterEach(() => vi.unstubAllEnvs());

  function stubMailEnv(overrides: Record<string, string | undefined> = {}) {
    for (const [key, value] of Object.entries({
      ...base, NODE_ENV: 'development', KAFKA_BROKER: 'localhost:9092',
      AUTH_EMAIL_MODE: 'smtp', SMTP_HOST: 'smtp.resend.com', SMTP_PORT: '465',
      SMTP_USER: 'resend', SMTP_PASS: 'fixture-smtp-password',
      SMTP_FROM: 'NexEdu <onboarding@resend.dev>', WEB_APP_URL: 'http://localhost:3000',
      ...overrides,
    })) vi.stubEnv(key, value);
  }

  it('requires complete delivery configuration in SMTP mode', () => {
    stubMailEnv();
    expect(validatePlatformNotificationEnv().AUTH_EMAIL_MODE).toBe('smtp');
    for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'WEB_APP_URL']) {
      stubMailEnv({ [key]: undefined });
      expect(() => validatePlatformNotificationEnv(), key).toThrow();
    }
    stubMailEnv({ SMTP_PORT: '0' });
    expect(() => validatePlatformNotificationEnv()).toThrow();
    stubMailEnv({ AUTH_EMAIL_MODE: undefined });
    expect(() => validatePlatformNotificationEnv()).toThrow();
  });

  it('permits explicit mock delivery only outside production', () => {
    stubMailEnv({ AUTH_EMAIL_MODE: 'mock', SMTP_PASS: undefined });
    expect(validatePlatformNotificationEnv().AUTH_EMAIL_MODE).toBe('mock');
    stubMailEnv({ AUTH_EMAIL_MODE: 'mock', NODE_ENV: 'production' });
    expect(() => validatePlatformNotificationEnv()).toThrow();
  });

  it('permits development email redirect only outside production', () => {
    stubMailEnv({ AUTH_DEV_EMAIL_REDIRECT: 'dev-mailbox@example.test' });
    expect(validatePlatformNotificationEnv().AUTH_DEV_EMAIL_REDIRECT).toBe('dev-mailbox@example.test');
    stubMailEnv({ AUTH_DEV_EMAIL_REDIRECT: 'dev-mailbox@example.test', NODE_ENV: 'production' });
    expect(() => validatePlatformNotificationEnv()).toThrow('forbidden in production');
  });

  it('allows a partial Creator Gmail sender configuration without preventing Notification startup', () => {
    stubMailEnv({ CREATOR_GMAIL_USER: 'creator-sender@gmail.com', CREATOR_GMAIL_APP_PASSWORD: undefined });

    expect(validatePlatformNotificationEnv()).toMatchObject({ CREATOR_GMAIL_USER: 'creator-sender@gmail.com' });
  });

  it('requires Kafka only for the enabled Notification consumer lane', () => {
    stubMailEnv({ KAFKA_BROKER: undefined, PLATFORM_NOTIFICATION_EVENTS_ENABLED: 'false' });
    expect(validatePlatformNotificationEnv().AUTH_EMAIL_MODE).toBe('smtp');
    vi.stubEnv('PLATFORM_NOTIFICATION_EVENTS_ENABLED', 'true');
    expect(() => validatePlatformNotificationEnv()).toThrow();
  });

  it('refuses nonzero Development delivery fault injection in production', () => {
    stubMailEnv({ NODE_ENV: 'production', DEMO_NOTIFICATION_FAIL_ATTEMPTS: '1' });
    expect(() => validatePlatformNotificationEnv()).toThrow('fault injection is forbidden');
  });

  it('distinguishes public HTTPS Creator URLs from development-only loopback URLs', () => {
    expect(isPublicHttpsWebAppUrl('https://app.nexedu.com')).toBe(true);
    expect(isPublicHttpsWebAppUrl('http://app.nexedu.com')).toBe(false);
    expect(isPublicHttpsWebAppUrl('https://localhost:3000')).toBe(false);
    expect(isDevelopmentLoopbackWebAppUrl('http://localhost:3000', 'development')).toBe(true);
    expect(isDevelopmentLoopbackWebAppUrl('http://127.0.0.1:3000', 'test')).toBe(true);
    expect(isDevelopmentLoopbackWebAppUrl('http://localhost:3000', 'production')).toBe(false);
    expect(isDevelopmentLoopbackWebAppUrl('http://app.nexedu.com', 'development')).toBe(false);
  });
});

describe('Payment service environment validation', () => {
  afterEach(() => vi.unstubAllEnvs());

  function stubPaymentEnv(overrides: Record<string, string | undefined> = {}) {
    for (const [key, value] of Object.entries({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://user:password@example.test/payment',
      KAFKA_BROKER: 'localhost:9092',
      INTERNAL_SERVICE_SECRET: 'development-only-internal-secret',
      SEPAY_ACCOUNT_NUMBER: undefined,
      SEPAY_BANK_ACCOUNT: undefined,
      SEPAY_BANK_NAME: undefined,
      SEPAY_ACCOUNT_NAME: undefined,
      SEPAY_WEBHOOK_MODE: undefined,
      SEPAY_TEST_WEBHOOK_SECRET: undefined,
      SEPAY_WEBHOOK_SECRET: undefined,
      SEPAY_API_URL: undefined,
      SEPAY_API_TOKEN: undefined,
      SEPAY_SANDBOX_ACCOUNT: undefined,
      SEPAY_SANDBOX_CONFIRMED: undefined,
      ...overrides,
    })) vi.stubEnv(key, value);
  }

  it('allows local service startup while SePay Test Mode is not configured', () => {
    stubPaymentEnv();
    expect(validatePaymentServiceEnv().NODE_ENV).toBe('development');
  });

  it('accepts isolated Test Mode credentials without requiring the Live webhook secret', () => {
    stubPaymentEnv({
      SEPAY_ACCOUNT_NUMBER: 'test-account',
      SEPAY_BANK_NAME: 'Test bank',
      SEPAY_ACCOUNT_NAME: 'Test account',
      SEPAY_WEBHOOK_MODE: 'test',
      SEPAY_TEST_WEBHOOK_SECRET: 'test-only-secret',
      SEPAY_API_URL: 'https://userapi-sandbox.sepay.vn/v2',
      SEPAY_API_TOKEN: 'test-only-token',
      SEPAY_SANDBOX_ACCOUNT: 'test-account',
      SEPAY_SANDBOX_CONFIRMED: 'true',
    });

    expect(validatePaymentServiceEnv().SEPAY_WEBHOOK_MODE).toBe('test');
  });

  it('requires complete Live provider configuration outside development', () => {
    stubPaymentEnv({ NODE_ENV: 'production' });
    expect(() => validatePaymentServiceEnv()).toThrow('complete Live SePay configuration');
  });
});
