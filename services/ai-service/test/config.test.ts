import { describe, expect, it } from 'vitest';
import { applyLocalEnvDefaults, canConsumeAiJobs, canDispatchAiJobs, canRunAiInlinePumps,
  applyAiDevelopmentDefaults, applyProviderDispatchForRole, resolveAiProcessRole, resolveAiServiceConfig } from '../src/config.js';

const databaseUrl = (host: string) => `postgresql://user:password@${host}/neondb?sslmode=require&schema=public`;

describe('AI service runtime configuration', () => {
  it('uses the accepted text-first profile consistently in development roles without overriding explicit switches', () => {
    for (const AI_PROCESS_ROLE of ['api', 'dispatcher', 'worker', 'combined']) {
      const env: NodeJS.ProcessEnv = { NODE_ENV: 'development', AI_PROCESS_ROLE };
      applyAiDevelopmentDefaults(env);
      expect(env.NEXEDU_RESEARCH_QUALITY_ENABLED).toBe('true');
    }
    const env = { NODE_ENV: 'development', NEXEDU_RESEARCH_QUALITY_ENABLED: 'false' };
    applyAiDevelopmentDefaults(env);
    expect(env.NEXEDU_RESEARCH_QUALITY_ENABLED).toBe('false');
  });
  it('selects one role and restricts combined execution to development', () => {
    expect(resolveAiProcessRole({})).toBe('api');
    expect(resolveAiProcessRole({ AI_PROCESS_ROLE: 'dispatcher' })).toBe('dispatcher');
    expect(resolveAiProcessRole({ AI_PROCESS_ROLE: 'worker' })).toBe('worker');
    expect(resolveAiProcessRole({ AI_PROCESS_ROLE: 'combined', NODE_ENV: 'development' })).toBe('combined');
    expect(() => resolveAiProcessRole({ AI_PROCESS_ROLE: 'combined', NODE_ENV: 'production' })).toThrow('AI_COMBINED_ROLE_DEVELOPMENT_ONLY');
    expect(() => resolveAiProcessRole({ AI_PROCESS_ROLE: 'unexpected' })).toThrow('INVALID_AI_PROCESS_ROLE');
    expect(canRunAiInlinePumps('api')).toBe(false);
    expect(canRunAiInlinePumps('combined')).toBe(true);
    expect(canDispatchAiJobs('worker')).toBe(false);
    expect(canConsumeAiJobs('dispatcher')).toBe(false);
  });

  it('does not let a local env file override the selected process role or forced provider-off value', () => {
    const env: NodeJS.ProcessEnv = { AI_PROCESS_ROLE: 'worker', AI_PROVIDER_DISPATCH_ENABLED: 'false' };
    applyLocalEnvDefaults('AI_PROCESS_ROLE=combined\nAI_PROVIDER_DISPATCH_ENABLED=true\nLOCAL_DEFAULT=loaded', env);
    expect(env).toEqual({ AI_PROCESS_ROLE: 'worker', AI_PROVIDER_DISPATCH_ENABLED: 'false', LOCAL_DEFAULT: 'loaded' });
  });

  it('fills stable local service URL defaults while preserving explicit overrides', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'development', COURSE_SERVICE_URL: 'http://catalog.test' };
    applyAiDevelopmentDefaults(env);
    expect(env).toMatchObject({
      AUTH_SERVICE_URL: 'http://localhost:3001',
      COURSE_SERVICE_URL: 'http://catalog.test',
      LEARNING_SERVICE_URL: 'http://localhost:3006',
      PLATFORM_SERVICE_URL: 'http://localhost:3004',
    });
  });

  it('does not add local service URL defaults outside Development', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'test' };
    applyAiDevelopmentDefaults(env);
    expect(env).toEqual({ NODE_ENV: 'test' });
  });

  it('preserves an explicit provider dispatch stop for API and workers while fencing dispatchers off', () => {
    for (const role of ['api', 'worker'] as const) {
      const env: NodeJS.ProcessEnv = { AI_PROVIDER_DISPATCH_ENABLED: 'false' };
      applyProviderDispatchForRole(role, env);
      expect(env.AI_PROVIDER_DISPATCH_ENABLED).toBe('false');
    }
    const dispatcherEnv: NodeJS.ProcessEnv = { AI_PROVIDER_DISPATCH_ENABLED: 'true' };
    applyProviderDispatchForRole('dispatcher', dispatcherEnv);
    expect(dispatcherEnv.AI_PROVIDER_DISPATCH_ENABLED).toBe('false');
  });

  it('requires owner-specific URLs and refuses generic database fallback', () => {
    expect(() => resolveAiServiceConfig({
      DATABASE_URL: databaseUrl('ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech'),
      DIRECT_URL: databaseUrl('ep-red-resonance-a1s78pyx.ap-southeast-1.aws.neon.tech'),
    })).toThrow(/DATABASE_URL_AI.*DIRECT_URL_AI/);
  });

  it('requires pooled and direct URLs to identify the same AI database', () => {
    expect(() => resolveAiServiceConfig({
      DATABASE_URL_AI: databaseUrl('ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech'),
      DIRECT_URL_AI: databaseUrl('ep-delicate-recipe-aofisngl.ap-southeast-1.aws.neon.tech'),
    })).toThrow(/same AI database target/);
  });

  it('reports provider route configuration without trusting a caller toggle as dispatch authority', () => {
    const config = resolveAiServiceConfig({
      DATABASE_URL_AI: databaseUrl('ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech'),
      DIRECT_URL_AI: databaseUrl('ep-red-resonance-a1s78pyx.ap-southeast-1.aws.neon.tech'),
      AI_PROVIDER_DISPATCH_ENABLED: 'true',
    });
    expect(config).toMatchObject({ port: 3007, providerDispatchConfigured: false });
  });
});
