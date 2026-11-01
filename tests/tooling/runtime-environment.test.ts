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
      SERVICE_AUTH_KEYS: 'auth-signing-fixture', SERVICE_AUTH_AUDIENCE: 'auth-service',
      SERVICE_INTENT_KEYS: 'learning-intent-fixture', SERVICE_INTENT_AUDIENCE: 'learning-service',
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

  it('keeps AI provider credentials available to both owners during the controlled cutover window', () => {
    const env = {
      GEMINI_API_KEY: 'fixture-key',
      NEXEDU_GEMINI_PROJECTS_JSON: '[]',
      DATABASE_URL_AI: 'ai-db-fixture',
      DIRECT_URL_AI: 'ai-direct-fixture',
      DATABASE_URL: 'unscoped-db-fixture',
      DIRECT_URL: 'unscoped-direct-fixture',
      DATABASE_URL_LEARNING: 'learning-db-fixture',
    };
    expect(ownerCommandEnvironment('learning', env)).toMatchObject({
      GEMINI_API_KEY: env.GEMINI_API_KEY,
      NEXEDU_GEMINI_PROJECTS_JSON: env.NEXEDU_GEMINI_PROJECTS_JSON,
    });
    expect(ownerCommandEnvironment('ai', env)).toMatchObject({
      GEMINI_API_KEY: env.GEMINI_API_KEY,
      NEXEDU_GEMINI_PROJECTS_JSON: env.NEXEDU_GEMINI_PROJECTS_JSON,
      DATABASE_URL_AI: env.DATABASE_URL_AI,
    });
    expect(ownerCommandEnvironment('ai', env).DIRECT_URL_AI).toBeUndefined();
    expect(ownerCommandEnvironment('ai', env).DATABASE_URL_LEARNING).toBeUndefined();
    expect(ownerCommandEnvironment('ai', env).DATABASE_URL).toBeUndefined();
    expect(ownerCommandEnvironment('ai', env).DIRECT_URL).toBeUndefined();
  });

  it('does not forward an owner direct URL from the parent environment to the AI runtime', () => {
    const env = ownerCommandEnvironment('ai', {
      DATABASE_URL_AI: 'runtime-pooler-fixture',
      DIRECT_URL_AI: 'owner-direct-fixture',
      DATABASE_URL: 'generic-fixture',
      DIRECT_URL: 'generic-direct-fixture',
      DATABASE_URL_LEARNING: 'learning-fixture',
    });
    expect(env).toEqual({ DATABASE_URL_AI: 'runtime-pooler-fixture' });
  });

  it('keeps generic service signing keys out of owner and orchestration environments', () => {
    const env = {
      SERVICE_AUTH_KEYS: 'auth-fixture', SERVICE_AUTH_AUDIENCE: 'auth-service',
      SERVICE_INTENT_KEYS: 'learning-fixture', SERVICE_INTENT_AUDIENCE: 'learning-service',
    };
    for (const owner of ['ai', 'learning', 'course', 'auth']) {
      expect(ownerCommandEnvironment(owner, env)).toEqual({});
    }
    expect(serviceOrchestrationEnvironment(env)).toEqual({});
  });

  it('allows the AI owner to receive the shared quota Redis URL', () => {
    const env = { CACHE_REDIS_URL: 'redis-fixture' };
    expect(ownerCommandEnvironment('ai', env)).toEqual(env);
    expect(ownerCommandEnvironment('auth', env)).toEqual({});
  });

  it('keeps Creator transcription provider credentials in AI Service only', () => {
    const env = {
      AI_TRANSCRIPTION_GEMINI_API_KEY: 'synthetic-fixture', AI_TRANSCRIPTION_ENABLED: 'false',
      COURSE_TRANSCRIPTION_GEMINI_API_KEY: 'retired-fixture', COURSE_TRANSCRIPTION_ENABLED: 'false',
      COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS: '3600',
    };
    expect(ownerCommandEnvironment('ai', env)).toEqual({ AI_TRANSCRIPTION_GEMINI_API_KEY: env.AI_TRANSCRIPTION_GEMINI_API_KEY,
      AI_TRANSCRIPTION_ENABLED: env.AI_TRANSCRIPTION_ENABLED });
    expect(ownerCommandEnvironment('course', env)).toEqual({ COURSE_TRANSCRIPTION_ENABLED: env.COURSE_TRANSCRIPTION_ENABLED,
      COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS: env.COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS });
    for (const owner of ['learning', 'auth', 'media', 'payment', 'notification']) expect(ownerCommandEnvironment(owner, env)).toEqual({});
    expect(webRuntimeEnvironment(env)).toEqual({});
  });
});
