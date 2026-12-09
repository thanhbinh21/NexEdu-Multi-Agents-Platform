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
      AUTH_EMAIL_MODE: 'resend', RESEND_API_KEY: 're_test_placeholder_key',
      RESEND_FROM: 'NexEdu <onboarding@resend.dev>',
      EMAIL_DEV_REDIRECT: 'dev-mailbox@gmail.com',
      WEB_APP_URL: 'http://localhost:3000',
      ...overrides,
    })) vi.stubEnv(key, value);
  }

  it('requires complete Resend configuration and dev redirect in resend mode', () => {
    stubMailEnv();
    expect(validatePlatformNotificationEnv().AUTH_EMAIL_MODE).toBe('resend');
    for (const key of ['RESEND_API_KEY', 'RESEND_FROM', 'EMAIL_DEV_REDIRECT', 'WEB_APP_URL']) {
      stubMailEnv({ [key]: undefined });
      expect(() => validatePlatformNotificationEnv(), key).toThrow();
    }
    stubMailEnv({ AUTH_EMAIL_MODE: undefined });
    expect(() => validatePlatformNotificationEnv()).toThrow();
  });

  it('permits explicit mock delivery only outside production', () => {
    stubMailEnv({ AUTH_EMAIL_MODE: 'mock', RESEND_API_KEY: undefined, EMAIL_DEV_REDIRECT: '', AUTH_DEV_EMAIL_REDIRECT: '   ' });
    expect(validatePlatformNotificationEnv().AUTH_EMAIL_MODE).toBe('mock');
    stubMailEnv({ AUTH_EMAIL_MODE: 'mock', NODE_ENV: 'production' });
    expect(() => validatePlatformNotificationEnv()).toThrow();
  });

  it('permits development email redirect only outside production', () => {
    stubMailEnv({ EMAIL_DEV_REDIRECT: '   ', AUTH_DEV_EMAIL_REDIRECT: 'dev-mailbox@gmail.com' });
    expect(validatePlatformNotificationEnv().AUTH_DEV_EMAIL_REDIRECT).toBe('dev-mailbox@gmail.com');
    stubMailEnv({ EMAIL_DEV_REDIRECT: 'dev-mailbox@gmail.com' });
    expect(validatePlatformNotificationEnv().EMAIL_DEV_REDIRECT).toBe('dev-mailbox@gmail.com');
    stubMailEnv({ EMAIL_DEV_REDIRECT: 'dev-mailbox@gmail.com', NODE_ENV: 'production', RESEND_FROM: 'NexEdu <no-reply@nexedu.vn>' });
    expect(() => validatePlatformNotificationEnv()).toThrow('forbidden in production');
  });

  it('rejects resend.dev sandbox sender in production and accepts a verified production domain', () => {
    stubMailEnv({ NODE_ENV: 'production', EMAIL_DEV_REDIRECT: undefined, RESEND_FROM: 'NexEdu <onboarding@resend.dev>' });
    expect(() => validatePlatformNotificationEnv()).toThrow('verified production domain');

    stubMailEnv({ NODE_ENV: 'production', EMAIL_DEV_REDIRECT: undefined, RESEND_FROM: 'NexEdu <no-reply@nexedu.vn>', WEB_APP_URL: 'https://app.nexedu.vn' });
    expect(validatePlatformNotificationEnv().RESEND_FROM).toBe('NexEdu <no-reply@nexedu.vn>');
  });

  it('allows HTTP-only validation outside production when KAFKA_BROKER is unset, and requires Kafka in production', () => {
    stubMailEnv({ NODE_ENV: 'development', KAFKA_BROKER: undefined });
    expect(validatePlatformNotificationEnv().AUTH_EMAIL_MODE).toBe('resend');
    stubMailEnv({ NODE_ENV: 'production', EMAIL_DEV_REDIRECT: undefined, RESEND_FROM: 'NexEdu <no-reply@nexedu.vn>', KAFKA_BROKER: undefined });
    expect(() => validatePlatformNotificationEnv()).toThrow();
  });

  it('refuses nonzero Development delivery fault injection in production', () => {
    stubMailEnv({ NODE_ENV: 'production', EMAIL_DEV_REDIRECT: undefined, RESEND_FROM: 'NexEdu <no-reply@nexedu.vn>', DEMO_NOTIFICATION_FAIL_ATTEMPTS: '1' });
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

  it('accepts only a confirmed sandbox SePay configuration for production Test Mode', () => {
    const sandboxConfig = {
      NODE_ENV: 'production',
      SEPAY_ACCOUNT_NUMBER: 'sandbox-account',
      SEPAY_BANK_ACCOUNT: 'sandbox-account',
      SEPAY_BANK_NAME: 'Test bank',
      SEPAY_ACCOUNT_NAME: 'Test account',
      SEPAY_WEBHOOK_MODE: 'test',
      SEPAY_TEST_WEBHOOK_SECRET: 'test-only-secret',
      SEPAY_API_URL: 'https://userapi-sandbox.sepay.vn/v2',
      SEPAY_API_TOKEN: 'test-only-token',
      SEPAY_SANDBOX_ACCOUNT: 'sandbox-account',
      SEPAY_SANDBOX_CONFIRMED: 'true',
    };

    stubPaymentEnv(sandboxConfig);
    expect(validatePaymentServiceEnv().SEPAY_WEBHOOK_MODE).toBe('test');
    stubPaymentEnv({ ...sandboxConfig, SEPAY_SANDBOX_CONFIRMED: 'false' });
    expect(() => validatePaymentServiceEnv()).toThrow('confirmed SePay sandbox configuration');
    stubPaymentEnv({ ...sandboxConfig, SEPAY_SANDBOX_ACCOUNT: 'different-account' });
    expect(() => validatePaymentServiceEnv()).toThrow('confirmed SePay sandbox configuration');
    stubPaymentEnv({ ...sandboxConfig, SEPAY_API_URL: 'https://userapi.sepay.vn/v2' });
    expect(() => validatePaymentServiceEnv()).toThrow('confirmed SePay sandbox configuration');
  });

  it('continues requiring a complete Live SePay configuration for production Live Mode', () => {
    stubPaymentEnv({
      NODE_ENV: 'production',
      SEPAY_ACCOUNT_NUMBER: 'live-account',
      SEPAY_BANK_NAME: 'Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU',
      SEPAY_WEBHOOK_MODE: 'live',
      SEPAY_WEBHOOK_SECRET: 'live-only-secret',
      SEPAY_API_URL: 'https://userapi.sepay.vn/v2',
      SEPAY_API_TOKEN: 'live-only-token',
    });

    expect(validatePaymentServiceEnv().SEPAY_WEBHOOK_MODE).toBe('live');
  });

  it('requires complete Live provider configuration outside development', () => {
    stubPaymentEnv({ NODE_ENV: 'production' });
    expect(() => validatePaymentServiceEnv()).toThrow('complete Live SePay configuration');
  });
});
