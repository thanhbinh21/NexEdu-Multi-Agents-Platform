import { describe, expect, it } from 'vitest';
import { AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL } from '@lms/types';
import { invalidAiEnvironmentKeys, loadOpenRouterCapabilityProfile } from '../../../src/agent-core/policies/ai-policy.js';

const baselineEnv = () => {
  const now = Date.now();
  return {
    NODE_ENV: 'development', AI_PROVIDER_DISPATCH_ENABLED: 'true', CACHE_REDIS_URL: 'redis://localhost:6379',
    OPENROUTER_API_KEY: 'not-a-real-key', NEXEDU_OPENROUTER_PROFILE_APPROVED: 'true',
    NEXEDU_OPENROUTER_TERMS_APPROVED: 'true', NEXEDU_OPENROUTER_DATA_EXPORT_APPROVED: 'true',
    NEXEDU_OPENROUTER_ZERO_PRICE_APPROVED: 'true', NEXEDU_OPENROUTER_ZDR_APPROVED: 'true',
    NEXEDU_OPENROUTER_QUALIFIED: 'false', NEXEDU_OPENROUTER_MODEL: 'particle-ai/particle-1:free',
    NEXEDU_OPENROUTER_ENDPOINT: 'https://openrouter.ai/api/v1/chat/completions',
    NEXEDU_OPENROUTER_ENDPOINT_TAG: 'particle-ai/us', NEXEDU_OPENROUTER_ACCOUNT_ALIAS: 'approved-account',
    NEXEDU_OPENROUTER_PROFILE_VERSION: 'agent-openrouter-public-dev-v1',
    NEXEDU_OPENROUTER_TERMS_VERSION: 'agent-openrouter-public-zdr-v1', NEXEDU_OPENROUTER_RPM: '20', NEXEDU_OPENROUTER_RPD: '50',
    NEXEDU_OPENROUTER_QUOTA_BASELINE_JSON: JSON.stringify({ version: 1, accountAlias: 'approved-account', windowId: 'bind-run-1',
      startAt: new Date(now - 60_000).toISOString(), endAt: new Date(now + 44 * 60_000).toISOString(),
      snapshotAt: new Date(now - 1_000).toISOString(), requestsUsed: 7, requestsRemaining: 43, limit: 50 }),
  };
};

describe('OpenRouter profile gate', () => {
  it('loads the pinned operational route without reusing the evaluation limit or window', () => {
    const env = { ...baselineEnv(), NEXEDU_OPENROUTER_ACCOUNT_ALIAS: 'nexedu-dev-openrouter',
      NEXEDU_OPENROUTER_TERMS_VERSION: 'agent-openrouter-public-zdr-20261117-v1',
      NEXEDU_OPENROUTER_OPERATIONAL_BINDING: 'a'.repeat(64),
      NEXEDU_OPENROUTER_QUALIFIED: 'true', NEXEDU_INFERENCE_FALLBACK_ENABLED: 'true',
      NEXEDU_OPENROUTER_RPD: '36', NEXEDU_OPENROUTER_QUOTA_BASELINE_JSON: '' };
    const authorization = AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id;
    expect(loadOpenRouterCapabilityProfile('companion-text', env, true, false, authorization)).toMatchObject({
      enabled: true, provider: 'openrouter', operationalOpenRouter: { rpm: 20, accountBinding: 'a'.repeat(64) },
    });
    expect(loadOpenRouterCapabilityProfile('companion-text', { ...env, NEXEDU_OPENROUTER_ZDR_APPROVED: 'false' }, true, false, authorization).enabled).toBe(false);
    expect(loadOpenRouterCapabilityProfile('operator-decision', { ...env, NEXEDU_OPENROUTER_MODEL: 'inclusionai/ling-3.2-flash:free', NEXEDU_OPENROUTER_ENDPOINT_TAG: 'antdigital/fp8' }, true, false, authorization).enabled).toBe(false);
    expect(loadOpenRouterCapabilityProfile('operator-decision', { ...env, NEXEDU_OPENROUTER_MODEL: 'other/route:free' }, true, false, authorization).enabled).toBe(false);
    expect(loadOpenRouterCapabilityProfile('operator-decision', env, true, false, 'unapproved').enabled).toBe(false);
  });

  it('treats empty template settings as absent and never selects a default profile', () => {
    const env = { NODE_ENV: 'development', OPENROUTER_API_KEY: '', NEXEDU_OPENROUTER_MODEL: '',
      NEXEDU_OPENROUTER_ENDPOINT: '', NEXEDU_OPENROUTER_RPD: '' };
    expect(invalidAiEnvironmentKeys(env)).toEqual([]);
    const profile = loadOpenRouterCapabilityProfile('companion-text', env, true);
    expect(profile).toMatchObject({ provider: 'disabled', enabled: false, configured: false, model: null });
  });

  it('keeps an unqualified profile unavailable outside a matching qualification dispatch', () => {
    const env = baselineEnv();
    expect(loadOpenRouterCapabilityProfile('companion-text', env, true)).toMatchObject({ enabled: false, configured: false });
    expect(loadOpenRouterCapabilityProfile('companion-text', env, false, true)).toMatchObject({ enabled: false, configured: false });
  });

  it('admits only the finite configured profile into the qualification-only state', () => {
    const env = baselineEnv();
    const profile = loadOpenRouterCapabilityProfile('companion-text', env, true, true);
    expect(profile).toMatchObject({ provider: 'openrouter', enabled: true, configured: true,
      eligibilityState: 'QUALIFICATION_ONLY', model: 'particle-ai/particle-1:free', endpointTag: 'particle-ai/us',
      openRouterLimits: { rpm: 20, rpd: 50 } });
    expect(loadOpenRouterCapabilityProfile('operator-decision', env, true, true).policyVersion).toBe('part2-development-fixture-v1');
  });

  it('admits an explicit local allowance without pretending to know provider account usage', () => {
    const env = baselineEnv(); const startAt = new Date(Date.now() - 30 * 60_000).toISOString();
    const window = { version: 1, basis: 'LOCAL_ALLOWANCE', accountAlias: 'approved-account', windowId: 'local-bind-1',
      startAt, snapshotAt: startAt, endAt: new Date(Date.parse(startAt) + 45 * 60_000).toISOString(),
      requestsUsed: 0, requestsRemaining: 36, limit: 36 };
    env.NEXEDU_OPENROUTER_RPD = '36';
    env.NEXEDU_OPENROUTER_QUOTA_BASELINE_JSON = JSON.stringify(window);
    expect(loadOpenRouterCapabilityProfile('companion-text', env, true, true)).toMatchObject({ enabled: true,
      openRouterLimits: { dailyWindow: { basis: 'LOCAL_ALLOWANCE', baselineRequests: 0, limit: 36 } } });
    for (const invalid of [{ ...window, limit: 50, requestsRemaining: 50 },
      { ...window, requestsUsed: 1, requestsRemaining: 35 }, { ...window, basis: 'GUESS_FROM_ZERO_USD' }]) {
      env.NEXEDU_OPENROUTER_QUOTA_BASELINE_JSON = JSON.stringify(invalid);
      expect(loadOpenRouterCapabilityProfile('companion-text', env, true, true).enabled).toBe(false);
    }
  });
});
