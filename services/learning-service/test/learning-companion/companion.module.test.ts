import { describe, expect, it } from 'vitest';
import { AI_POLICY } from '../../src/modules/agent-owner/policies/ai-policy.js';
import { loadCompanionConfig } from '../../src/modules/agent-owner/companion/companion.module.js';

const project = (projectId: string, apiKeyEnv: string) => ({ projectId, apiKeyEnv,
  enabled: true, verified: true, authorized: true, freeTier: true,
  modelLimits: Object.fromEntries(AI_POLICY.geminiModels.map(model => [model, { rpm: 10, tpm: 100000, rpd: 1000 }])),
});
const geminiEnv = (overrides: Record<string, string | undefined> = {}) => ({
  NODE_ENV: 'development', CACHE_REDIS_URL: 'redis://localhost:6379',
  NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_PROVIDER: 'gemini',
  NEXEDU_COMPANION_APPROVED_POLICY: 'companion-general-v1',
  NEXEDU_COMPANION_ALLOWED_ACTORS: 'learner-test-1',
  NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
  NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([project('companion-project', 'GEMINI_API_KEY')]),
  GEMINI_API_KEY: 'fixture-key', ...overrides,
});
const scriptedEnv = (overrides: Record<string, string | undefined> = {}) => ({
  ...geminiEnv(), NEXEDU_COMPANION_PROVIDER: 'scripted', NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED: 'true', ...overrides,
});

describe('Learning Companion runtime gates', () => {
  it('uses the approved policy without Operator switches, retention or budget ENV', () => {
    const config = loadCompanionConfig(geminiEnv());
    expect(config.runtime).toMatchObject({ enabled: true, mode: 'GEMINI',
      payloadRetentionMs: 604800000, metadataRetentionMs: 2592000000,
      maxSlots: 2, maxLiveJobs: 20, turnsPerActorDay: null, turnsPerProfileDay: null,
      turnTimeoutMs: 90000, retrievalTimeoutMs: 3000 });
    expect(config.provider).toMatchObject({ mode: 'gemini', maxProtocolBytes: 48000, maxImageProtocolBytes: 8388608 });
    expect(config.gemini?.maxProtocolBytes).toBe(8388608);
    expect(config.runtime.imagePolicy?.enabled).toBe(false);
    expect(config.budget?.maxActorDailyUsdMicros).toBe(1000000n);
  });

  it('is off by default and requires the exact reviewed policy approval', () => {
    expect(loadCompanionConfig({ NODE_ENV: 'development' }).runtime).toMatchObject({ enabled: false, mode: 'OFF' });
    for (const profile of [undefined, '', 'unreviewed-policy']) {
      expect(loadCompanionConfig(geminiEnv({ NEXEDU_COMPANION_APPROVED_POLICY: profile })).runtime)
        .toMatchObject({ enabled: false, mode: 'OFF', reason: 'POLICY_NOT_APPROVED' });
    }
    expect(loadCompanionConfig(geminiEnv({ NEXEDU_COMPANION_APPROVED_POLICY: undefined,
      NEXEDU_COMPANION_PROFILE_VERSION: 'companion-general-live-dev-v1' })).runtime.enabled).toBe(false);
  });

  it('does not require a manual actor list for approved Gemini Text/Core', () => {
    expect(loadCompanionConfig(geminiEnv({ NEXEDU_COMPANION_ALLOWED_ACTORS: undefined })).runtime)
      .toMatchObject({ enabled: true, mode: 'GEMINI', allowedActors: [] });
  });

  it.each(['POLICY_APPROVED', 'BUDGET_APPROVED', 'RETENTION_APPROVED', 'PAYLOAD_RETENTION_DAYS',
    'METADATA_RETENTION_DAYS', 'POLICY_VERSION', 'TERMS_VERSION', 'TURNS_PER_ACTOR_DAY', 'TURNS_PER_PROFILE_DAY'])
    ('does not silently ignore retired %s configuration', suffix => {
      expect(loadCompanionConfig(geminiEnv({ ['NEXEDU_COMPANION_' + suffix]: 'false' })).runtime.enabled).toBe(false);
    });

  it.each([{ NODE_ENV: 'production' },
    { NEXEDU_COMPANION_ENABLED: 'false' }, { NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'false' },
    { NEXEDU_COMPANION_PROVIDER: 'disabled' }, { CACHE_REDIS_URL: '' }])
    ('keeps provider operation off for %j', override => {
      const config = loadCompanionConfig(geminiEnv(override));
      expect(config.runtime.enabled).toBe(false);
      expect(config.gemini).toBeUndefined();
    });

  it('enables scripted fixtures only through explicit development-only gates', () => {
    expect(loadCompanionConfig(scriptedEnv()).runtime).toMatchObject({ enabled: true, mode: 'SCRIPTED' });
    for (const override of [{ NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED: undefined }, { NODE_ENV: 'production' }]) {
      expect(loadCompanionConfig(scriptedEnv(override)).runtime.enabled).toBe(false);
    }
    expect(loadCompanionConfig(scriptedEnv()).gemini).toBeUndefined();
  });

  it('selects Project 2 or 3 and the requested qualified model without rotating quota keys', () => {
    const env = geminiEnv({
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([project('companion-project', 'GEMINI_API_KEY'),
        project('companion-project-two', 'GEMINI_API_KEY_2'), project('companion-project-three', 'GEMINI_API_KEY_3')]),
      GEMINI_API_KEY_2: 'fixture-key-two', GEMINI_API_KEY_3: 'fixture-key-three',
      NEXEDU_COMPANION_GEMINI_PROJECT_ID: 'companion-project-two',
    });
    const config = loadCompanionConfig(env);
    expect(config.gemini?.route.projects.map(p => p.projectId)).toEqual(['companion-project-two']);
    expect(config.gemini?.route.chain).toEqual(['gemini-3.5-flash-lite']);
    expect(config.gemini?.apiKey).toBe('fixture-key-two');
    expect(loadCompanionConfig({ ...env, NEXEDU_COMPANION_GEMINI_PROJECT_ID: 'companion-project-three' }).gemini?.apiKey)
      .toBe('fixture-key-three');
    expect(loadCompanionConfig({ ...env, NEXEDU_COMPANION_GEMINI_PROJECT_ID: 'missing-project' }).runtime.enabled).toBe(false);
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'unapproved-model']) {
      expect(loadCompanionConfig({ ...env, NEXEDU_COMPANION_GEMINI_MODEL: model }).runtime.enabled).toBe(false);
    }
  });

  it('cannot widen the approved GENERAL-only source use through stale ENV', () => {
    expect(loadCompanionConfig(geminiEnv()).runtime.enabled).toBe(true);
    expect(loadCompanionConfig(geminiEnv({ COMPANION_APPROVED_SOURCE_USE_BASES: '[]' })).runtime.enabled).toBe(true);
    expect(loadCompanionConfig(geminiEnv({ COMPANION_APPROVED_SOURCE_USE_BASES: '["LICENSED_REUSE"]' })).runtime.enabled).toBe(false);
  });
});
