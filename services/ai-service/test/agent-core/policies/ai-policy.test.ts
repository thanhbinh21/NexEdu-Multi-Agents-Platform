import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_POLICY, loadAiPolicy } from '../../../src/agent-core/policies/ai-policy.js';
import { AiProviderRegistry, sanitizeCapabilityProfile } from '../../../src/infrastructure/llm/provider-registry.js';

afterEach(() => vi.unstubAllEnvs());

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
  it('returns canonical equivalent project candidates without a Companion project preference', () => {
    const projects = [
      { projectId: 'nexedu-project-b', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: true, verified: true, authorized: true, freeTier: true },
      { projectId: 'nexedu-project-a', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true },
    ];
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('CACHE_REDIS_URL', 'redis://127.0.0.1:6379');
    vi.stubEnv('NEXEDU_GEMINI_PROJECTS_JSON', JSON.stringify(projects));
    vi.stubEnv('GEMINI_API_KEY', 'not-a-real-key-a');
    vi.stubEnv('GEMINI_API_KEY_2', 'not-a-real-key-b');
    vi.stubEnv('NEXEDU_OPERATOR_ENABLED', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_APPROVED_POLICY', AI_POLICY.operator.approvalVersion);
    vi.stubEnv('NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED', 'true');
    vi.stubEnv('NEXEDU_COMPANION_ENABLED', 'true');
    vi.stubEnv('NEXEDU_COMPANION_PROVIDER', 'gemini');
    vi.stubEnv('NEXEDU_COMPANION_APPROVED_POLICY', AI_POLICY.companion.approvalVersion);
    vi.stubEnv('NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED', 'true');
    vi.stubEnv('NEXEDU_COMPANION_GEMINI_PROJECT_ID', 'nexedu-project-b');

    const registry = new AiProviderRegistry();
    const operatorCandidates = registry.getCapabilityCandidates('operator-decision', true);
    expect(operatorCandidates.map(profile => ({ projectId: profile.projectId, model: profile.model, termsVersion: profile.termsVersion })))
      .toEqual([
        { projectId: 'nexedu-project-a', model: 'gemini-3.5-flash-lite', termsVersion: 'gemini-terms-v1' },
        { projectId: 'nexedu-project-b', model: 'gemini-3.5-flash-lite', termsVersion: 'gemini-terms-v1' },
      ]);
    expect(new Set(operatorCandidates.map(profile => profile.profileVersion)).size).toBe(1);
    expect(registry.getCapabilityCandidates('companion-text', true).map(profile => profile.projectId))
      .toEqual(['nexedu-project-a', 'nexedu-project-b']);
    expect(new Set(registry.getCapabilityCandidates('companion-text', true).map(profile => profile.profileVersion)).size).toBe(1);
    const policy = loadAiPolicy({
      NODE_ENV: 'development', CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects), GEMINI_API_KEY: 'not-a-real-key-a', GEMINI_API_KEY_2: 'not-a-real-key-b',
      NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_PROVIDER: 'gemini',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true', NEXEDU_COMPANION_GEMINI_PROJECT_ID: 'nexedu-project-b',
    }, true);
    expect(policy.companion.profileVersion).toBe(policy.capabilityCandidates['companion-text'][0]?.profileVersion);
  });

  it('keeps capability model routes fixed and does not expose provider credentials in profile output', () => {
    const policy = loadAiPolicy(configuredEnv(), true);
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata')).toMatchObject({ model: 'gemini-3.5-flash-lite', enabled: true });
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata-titles')).toMatchObject({ model: 'gemini-3.1-flash-lite', enabled: true });
    expect(policy.profiles.find(profile => profile.capability === 'operator-decision')).toMatchObject({ model: 'gemini-3.5-flash-lite', enabled: true });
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
