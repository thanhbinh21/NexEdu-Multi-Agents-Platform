import { describe, expect, it } from 'vitest';
import { AI_POLICY, loadAiPolicy } from '../../src/ai/ai-policy.js';
import { sanitizeCapabilityProfile } from '../../src/ai/provider-registry.js';

function configuredEnv() {
  return {
    NODE_ENV: 'development', CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
    NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([{ projectId: 'nexedu-test', apiKeyEnv: 'GEMINI_API_KEY', enabled: true,
      verified: true, authorized: true, freeTier: true }]),
    GEMINI_API_KEY: 'not-a-real-key',
    NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion,
    NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
  };
}

describe('AI-owned provider policy', () => {
  it('keeps capability model routes fixed and does not expose provider credentials in profile output', () => {
    const policy = loadAiPolicy(configuredEnv(), true);
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata')).toMatchObject({ model: 'gemini-3.5-flash-lite', enabled: true });
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata-titles')).toMatchObject({ model: 'gemini-3.1-flash-lite', enabled: true });
    expect(policy.profiles.find(profile => profile.capability === 'operator-decision')).toMatchObject({ model: 'gemini-3.8-flash', enabled: true });
    expect(policy.profiles.find(profile => profile.capability === 'companion-text')).toMatchObject({ model: 'gemini-3.5-flash-lite', enabled: false });
    expect(policy.profiles.find(profile => profile.capability === 'draft-assistance')).toMatchObject({ provider: 'disabled', enabled: false, model: null });
  });

  it('resolves the approved companion route to its AI-owned profile', () => {
    const env = { ...configuredEnv(), NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_PROVIDER: 'gemini',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion, NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true' };
    const profile = loadAiPolicy(env, true).profiles.find(candidate => candidate.capability === 'companion-text');
    expect(profile).toMatchObject({ capability: 'companion-text', model: 'gemini-3.5-flash-lite', configured: true, enabled: true });
  });

  it('honors an explicit provider dispatch kill switch across capabilities and Agent flags', () => {
    const env = { ...configuredEnv(), AI_PROVIDER_DISPATCH_ENABLED: 'false',
      NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_PROVIDER: 'gemini',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true' };
    const policy = loadAiPolicy(env, true);

    expect(policy.profiles.every((profile) => !profile.enabled)).toBe(true);
    expect(policy.operator.providerEnabled).toBe(false);
    expect(policy.companion).toMatchObject({ enabled: false, providerEnabled: false, mode: 'OFF' });
  });

  it('defaults provider dispatch off outside development while retaining approved development defaults', () => {
    const policy = loadAiPolicy({ ...configuredEnv(), NODE_ENV: 'production', CAREER_AI_ENABLED: 'true' }, true);

    expect(policy.profiles.every((profile) => !profile.enabled)).toBe(true);
    expect(policy.operator.providerEnabled).toBe(false);
    expect(policy.companion.enabled).toBe(false);
  });

  it('publishes a safe capability profile without the provider key or project identifier', () => {
    const env = configuredEnv();
    const profile = loadAiPolicy(env, true).profiles.find((candidate) => candidate.capability === 'creator-metadata')!;
    const safe = sanitizeCapabilityProfile(profile);

    expect(safe).toMatchObject({ capability: 'creator-metadata', configured: true, enabled: true, model: 'gemini-3.5-flash-lite' });
    expect(JSON.stringify(safe)).not.toContain('not-a-real-key');
    expect(JSON.stringify(safe)).not.toContain('nexedu-test');
  });

  it('fails closed on unapproved operator policy overrides without disabling other approved capabilities', () => {
    const env = { ...configuredEnv(), NEXEDU_OPERATOR_MODEL: 'gemini-3.5-flash-lite' };
    const policy = loadAiPolicy(env, true);

    expect(policy.operator.providerEnabled).toBe(false);
    expect(policy.profiles.find(profile => profile.capability === 'operator-decision')?.enabled).toBe(false);
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata')?.enabled).toBe(true);
  });
});
