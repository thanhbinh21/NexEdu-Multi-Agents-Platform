import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { ownerCommandEnvironment, webRuntimeEnvironment, serviceOrchestrationEnvironment } from '../../scripts/lib/runtime-environment.mjs';

describe('runtime environment ownership', () => {
  it('keeps OTP signing and SMTP delivery config with the owning services', () => {
    const env = { AUTH_OTP_SECRET: 'otp-fixture', AUTH_EMAIL_MODE: 'smtp', SMTP_PASS: 'mail-fixture' };
    expect(ownerCommandEnvironment('auth', env)).toEqual({ AUTH_OTP_SECRET: env.AUTH_OTP_SECRET });
    expect(ownerCommandEnvironment('notification', env)).toEqual({ AUTH_EMAIL_MODE: 'smtp', SMTP_PASS: env.SMTP_PASS });
    for (const owner of ['course', 'learning', 'payment', 'media']) expect(ownerCommandEnvironment(owner, env)).toEqual({});
    expect(webRuntimeEnvironment(env)).toEqual({});
  });

  it('keeps only Web and platform config in the actual child process', () => {
    const env = webRuntimeEnvironment({ ...process.env,
      GATEWAY_URL: 'http://localhost:8000', NEXT_PUBLIC_GATEWAY_URL: 'http://localhost:8000',
      AUTH_COOKIE_DOMAIN: 'localhost', DATABASE_URL: 'db-fixture', E2E_PASSWORD: 'test-fixture',
      SEPAY_API_TOKEN: 'payment-fixture', NEXT_PUBLIC_DATABASE_URL: 'bad-public-fixture',
    });
    const child = spawnSync(process.execPath, ['-e', 'console.log(JSON.stringify({gateway:process.env.GATEWAY_URL,publicGateway:process.env.NEXT_PUBLIC_GATEWAY_URL,domain:process.env.AUTH_COOKIE_DOMAIN,hasSecrets:["DATABASE_URL","E2E_PASSWORD","SEPAY_API_TOKEN","NEXT_PUBLIC_DATABASE_URL"].some(k=>process.env[k]!==undefined)}))'], { env, encoding: 'utf8' });
    expect(child.status, child.stderr).toBe(0);
    expect(JSON.parse(child.stdout)).toEqual({ gateway: 'http://localhost:8000', publicGateway: 'http://localhost:8000', domain: 'localhost', hasSecrets: false });
  });

  it('lets service-local files supply runtime databases while retaining shared shell overrides', () => {
    expect(serviceOrchestrationEnvironment({
      PATH: 'system-path', INTERNAL_SERVICE_SECRET: 'shared-fixture', NODE_ENV: 'development',
      DATABASE_URL: 'generic', DIRECT_URL: 'generic-direct', DIRECT_URL_COURSE: 'foreign',
      DATABASE_URL_COMMUNITY: 'obsolete', DATABASE_URL_COURSE_v2: 'staging',
    })).toEqual({ PATH: 'system-path', INTERNAL_SERVICE_SECRET: 'shared-fixture', NODE_ENV: 'development' });
  });

  it('does not forward session, cache or gateway signing credentials to unrelated owners', () => {
    const env = { REDIS_URL: 'auth-session-fixture', CACHE_REDIS_URL: 'course-media-cache-fixture', JWT_SECRET: 'auth-signing-fixture', KONG_JWT_SECRET: 'gateway-fixture' };
    expect(ownerCommandEnvironment('auth', env)).toEqual({ REDIS_URL: env.REDIS_URL, JWT_SECRET: env.JWT_SECRET });
    expect(ownerCommandEnvironment('course', env)).toEqual({ CACHE_REDIS_URL: env.CACHE_REDIS_URL });
    expect(ownerCommandEnvironment('media', env)).toEqual({});
    expect(ownerCommandEnvironment('learning', env)).toEqual({ CACHE_REDIS_URL: env.CACHE_REDIS_URL });
    expect(ownerCommandEnvironment('payment', env)).toEqual({});
  });

  it('keeps the shared Gemini registry and every project credential with Learning', () => {
    const env = { GEMINI_API_KEY: 'fixture-one', GEMINI_API_KEY_2: 'fixture-two',
      GEMINI_API_KEY_3: 'fixture-three', NEXEDU_GEMINI_PROJECTS_JSON: '[]',
      NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false', NEXEDU_COMPANION_ENABLED: 'false' };
    expect(ownerCommandEnvironment('learning', env)).toEqual(env);
    for (const owner of ['auth', 'course', 'payment', 'media', 'notification']) {
      expect(ownerCommandEnvironment(owner, env)).toEqual({});
    }
  });

  it('rejects retired provider credentials while preserving the owner feature gates', () => {
    const env = { GEMINI_API_KEY: 'learning-fixture', GROQ_API_KEY: 'retired-fixture', OPENAI_API_KEY: 'retired-fixture', DEEPGRAM_API_KEY: 'retired-fixture',
      GOOGLE_CLIENT_SECRET: 'auth-fixture', SMTP_PASS: 'notification-fixture', TRANSCRIPT_WORKER_ENABLED: 'false', COURSE_METADATA_FREE_TIER_CONFIRMED: 'false' };
    expect(ownerCommandEnvironment('learning', env)).toEqual({ GEMINI_API_KEY: env.GEMINI_API_KEY });
    expect(ownerCommandEnvironment('course', env)).toEqual({ COURSE_METADATA_FREE_TIER_CONFIRMED: 'false' });
  });
  it('keeps dedicated Creator STT credentials in Course only', () => {
    const env = { COURSE_TRANSCRIPTION_GEMINI_API_KEY: 'synthetic-fixture', COURSE_TRANSCRIPTION_ENABLED: 'false' };
    expect(ownerCommandEnvironment('course', env)).toEqual(env);
    for (const owner of ['learning', 'auth', 'media', 'payment', 'notification']) expect(ownerCommandEnvironment(owner, env)).toEqual({});
    expect(webRuntimeEnvironment(env)).toEqual({});
  });
});
