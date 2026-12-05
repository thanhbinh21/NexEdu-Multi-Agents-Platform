import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { ownerCommandEnvironment, webRuntimeEnvironment, serviceOrchestrationEnvironment } from '../../scripts/lib/runtime-environment.mjs';

describe('runtime environment ownership', () => {
  it('restricts referenced canonical inference keys to executing AI processes', () => {
    const env = { NEXEDU_AI_PRIMARY_API_KEY_ENV:'NEXEDU_AI_SECRET_GATEWAY', NEXEDU_AI_SECRET_GATEWAY:'fixture' };
    expect(ownerCommandEnvironment('learning',env)).toEqual({});
    expect(ownerCommandEnvironment('ai',{...env,AI_PROCESS_ROLE:'dispatcher'})).not.toHaveProperty('NEXEDU_AI_SECRET_GATEWAY');
    expect(ownerCommandEnvironment('ai',{...env,AI_PROCESS_ROLE:'worker'})).toHaveProperty('NEXEDU_AI_SECRET_GATEWAY','fixture');
    expect(webRuntimeEnvironment(env)).toEqual({});
  });
  it('keeps Resend redirect configuration inside Platform Service', () => {
    const env = { RESEND_FROM: 'NexEdu <onboarding@resend.dev>', EMAIL_DEV_REDIRECT: 'dev-mailbox@gmail.com' };
    expect(ownerCommandEnvironment('platform', env)).toEqual(env);
    expect(ownerCommandEnvironment('auth', env)).toEqual({});
    expect(webRuntimeEnvironment(env)).toEqual({});
  });

  it('keeps OTP signing and Resend delivery config with the owning services', () => {
    const env = { AUTH_OTP_SECRET: 'otp-fixture', AUTH_EMAIL_MODE: 'resend', RESEND_API_KEY: 'mail-fixture' };
    expect(ownerCommandEnvironment('auth', env)).toEqual({ AUTH_OTP_SECRET: env.AUTH_OTP_SECRET });
    expect(ownerCommandEnvironment('platform', env)).toEqual({ AUTH_EMAIL_MODE: 'resend', RESEND_API_KEY: env.RESEND_API_KEY });
    for (const owner of ['course', 'learning', 'payment']) expect(ownerCommandEnvironment(owner, env)).toEqual({});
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
    expect(ownerCommandEnvironment('platform', env)).toEqual({});
    expect(ownerCommandEnvironment('learning', env)).toEqual({});
    expect(ownerCommandEnvironment('payment', env)).toEqual({});
    expect(ownerCommandEnvironment('ai', env)).toEqual({ CACHE_REDIS_URL: env.CACHE_REDIS_URL });
  });

  it('keeps Agent policy and provider credentials inside AI Service', () => {
    const env = { GEMINI_API_KEY: 'fixture-one', GEMINI_API_KEY_2: 'fixture-two',
      GEMINI_API_KEY_3: 'fixture-three', NEXEDU_GEMINI_PROJECTS_JSON: '[]',
      NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true', NEXEDU_OPERATOR_APPROVED_POLICY: 'approved-policy-fixture',
      NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false', NEXEDU_COMPANION_ENABLED: 'false' };
    expect(ownerCommandEnvironment('learning', env)).toEqual({ NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
      NEXEDU_OPERATOR_APPROVED_POLICY: 'approved-policy-fixture' });
    expect(ownerCommandEnvironment('ai', env)).toEqual({
      NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
      NEXEDU_OPERATOR_APPROVED_POLICY: 'approved-policy-fixture', NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false',
      NEXEDU_COMPANION_ENABLED: 'false',
    });
    for (const owner of ['auth', 'course', 'payment', 'platform']) {
      expect(ownerCommandEnvironment(owner, env)).toEqual({});
    }
  });

  it('keeps the Career AI gate with both callers while centralizing provider credentials in AI', () => {
    const env = { GEMINI_API_KEY: 'gemini-fixture', GROQ_API_KEY: 'groq-fixture', OPENAI_API_KEY: 'retired-fixture', DEEPGRAM_API_KEY: 'transcription-fixture',
      GOOGLE_CLIENT_SECRET: 'auth-fixture', RESEND_API_KEY: 'notification-fixture', TRANSCRIPT_WORKER_ENABLED: 'false', COURSE_METADATA_FREE_TIER_CONFIRMED: 'false', CAREER_JD_URL_ENABLED: 'true' };
    expect(ownerCommandEnvironment('learning', env)).toEqual({ CAREER_JD_URL_ENABLED: 'true' });
    expect(ownerCommandEnvironment('ai', env).CAREER_JD_URL_ENABLED).toBe('true');
    expect(ownerCommandEnvironment('ai', env)).toEqual({ GROQ_API_KEY: env.GROQ_API_KEY, CAREER_JD_URL_ENABLED: 'true',
      DEEPGRAM_API_KEY: env.DEEPGRAM_API_KEY, TRANSCRIPT_WORKER_ENABLED: 'false' });
    expect(ownerCommandEnvironment('course', env)).toEqual({ COURSE_METADATA_FREE_TIER_CONFIRMED: 'false', CAREER_JD_URL_ENABLED: 'true' });
  });

  it('keeps AI provider credentials and database target isolated from Learning', () => {
    const env = {
      GEMINI_API_KEY: 'fixture-key',
      NEXEDU_GEMINI_PROJECTS_JSON: '[]',
      GROQ_API_KEY: 'fixture-groq-key',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'fixture-account',
      NEXEDU_AI_HYDROGEN_ROUTING: 'true',
      OPENROUTER_API_KEY: 'fixture-openrouter-key',
      NEXEDU_OPENROUTER_MODEL: 'inclusionai/ling-3.2-flash:free',
      NEXEDU_INFERENCE_FALLBACK_POLICY: 'fixture-policy',
      DATABASE_URL_AI: 'ai-db-fixture',
    };
    const learningEnv = ownerCommandEnvironment('learning', env);
    expect(learningEnv).toEqual({});
    expect(ownerCommandEnvironment('ai', env)).toEqual({
      GROQ_API_KEY: env.GROQ_API_KEY,
      NEXEDU_GROQ_ACCOUNT_ALIAS: env.NEXEDU_GROQ_ACCOUNT_ALIAS,
      NEXEDU_AI_HYDROGEN_ROUTING: 'true',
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
      AI_TRANSCRIPTION_API_KEY: 'synthetic-fixture', AI_TRANSCRIPTION_GEMINI_API_KEY: 'legacy-fixture', AI_TRANSCRIPTION_ENABLED: 'false',
      COURSE_TRANSCRIPTION_GEMINI_API_KEY: 'retired-fixture', COURSE_TRANSCRIPTION_ENABLED: 'false',
      COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS: '3600',
    };
    expect(ownerCommandEnvironment('ai', env)).toEqual({ AI_TRANSCRIPTION_API_KEY: env.AI_TRANSCRIPTION_API_KEY,
      AI_TRANSCRIPTION_GEMINI_API_KEY: env.AI_TRANSCRIPTION_GEMINI_API_KEY,
      AI_TRANSCRIPTION_ENABLED: env.AI_TRANSCRIPTION_ENABLED });
    expect(ownerCommandEnvironment('course', env)).toEqual({ COURSE_TRANSCRIPTION_ENABLED: env.COURSE_TRANSCRIPTION_ENABLED,
      COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS: env.COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS });
    for (const owner of ['learning', 'auth', 'media', 'payment', 'notification']) expect(ownerCommandEnvironment(owner, env)).toEqual({});
    expect(webRuntimeEnvironment(env)).toEqual({});
  });

  it('keeps AI outbound service-auth signing secrets inside the AI process', () => {
    const env = { AI_SERVICE_AUTH_SECRET_LEARNING: 'learning-fixture', AI_SERVICE_AUTH_SECRET_AUTH_ELIGIBILITY: 'auth-fixture' };
    expect(ownerCommandEnvironment('ai', env)).toEqual(env);
    for (const owner of ['auth', 'course', 'learning', 'media', 'notification', 'payment']) {
      expect(ownerCommandEnvironment(owner, env)).toEqual({});
    }
  });

  it('passes shared service-client signer keys only to current callers', () => {
    const env = { SERVICE_CLIENT_AUTH_KEYS: 'service-client-signer-fixture' };
    for (const owner of ['ai', 'learning', 'course']) {
      expect(ownerCommandEnvironment(owner, env)).toEqual(env);
    }
    for (const owner of ['auth', 'media', 'notification', 'payment']) {
      expect(ownerCommandEnvironment(owner, env)).toEqual({});
    }
  });
});
