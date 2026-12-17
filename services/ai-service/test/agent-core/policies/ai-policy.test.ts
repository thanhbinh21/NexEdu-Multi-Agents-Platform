import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  AI_POLICY,
  GROQ_MODEL,
  invalidAiEnvironmentKeys,
  isMultiAgentV1Enabled,
  isResearchV2Enabled,
  loadAiPolicy,
  loadGroqProfile,
  loadVibiQualificationProfile,
  resolveAgentRouting,
} from '../../../src/agent-core/policies/ai-policy.js';
import { AiProviderRegistry, sanitizeCapabilityProfile } from '../../../src/infrastructure/llm/provider-registry.js';

afterEach(() => vi.unstubAllEnvs());

function groqFreeTierBinding(key: string, accountAlias: string, model = GROQ_MODEL) {
  const keyFingerprint = createHash('sha256').update(key).digest('hex');
  return createHash('sha256').update(JSON.stringify([accountAlias, model, keyFingerprint])).digest('hex');
}

function configuredEnv() {
  return {
    NODE_ENV: 'development',
    CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
    GROQ_API_KEY: 'fixture-groq-key',
    NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-test-groq',
    NEXEDU_GROQ_ZDR_VERIFIED: 'true',
    NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
    NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: groqFreeTierBinding('fixture-groq-key', 'nexedu-test-groq'),
    NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL,
    NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
    DEEPSEEK_API_KEY: 'fixture-deepseek-key',
    DEEPSEEK_BASE_URL: 'https://api.deepseek.example/v1',
    DEEPSEEK_MODEL: 'deepseek-v4-flash',
    DEEPSEEK_ACCOUNT_ALIAS: 'nexedu-deepseek-test',
    NEXEDU_OPERATOR_ENABLED: 'true',
    NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion,
    NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
  };
}

describe('AI-owned provider policy', () => {
  it('uses service feature switches without per-user research allowlists', () => {
    const env = { NODE_ENV: 'development', NEXEDU_RESEARCH_GRAPH_ENABLED: 'true', NEXEDU_RESEARCH_GRAPH_ACTORS: 'legacy-actor' };
    expect(isResearchV2Enabled('any-actor', env)).toBe(true);
    expect(isResearchV2Enabled('legacy-actor', env)).toBe(true);
    expect(isResearchV2Enabled('any-actor', { ...env, NODE_ENV: 'production' })).toBe(true);
    expect(isResearchV2Enabled('any-actor', { ...env, NEXEDU_RESEARCH_V2_ENABLED: 'false' })).toBe(false);
    expect(isResearchV2Enabled('any-actor', { ...env, NEXEDU_RESEARCH_GRAPH_ENABLED: 'false' })).toBe(false);
  });

  it('routes Development capabilities via OpenAI-compatible & DeepSeek without Gemini dependency', () => {
    const env = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      GROQ_API_KEY: 'fixture-only',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-test-groq',
      NEXEDU_GROQ_ZDR_VERIFIED: 'true',
      NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: groqFreeTierBinding('fixture-only', 'nexedu-test-groq'),
      NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL,
      NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
      VIBI_API_KEY: 'fixture-only',
      VIBI_BASE_URL: 'https://vibi.top/v1',
      VIBI_MODEL: 'deepseek-v4-flash',
      NEXEDU_OPERATOR_ENABLED: 'true',
      NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion,
      NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
    };
    const policy = loadAiPolicy(env, true);
    expect(policy.profiles.filter(profile => profile.enabled).map(profile => [profile.capability, profile.provider]))
      .toEqual([
        ['creator-metadata', 'deepseek'], ['creator-metadata-titles', 'deepseek'],
        ['career-intelligence', 'deepseek'], ['companion-text', 'deepseek'],
        ['operator-decision', 'deepseek'], ['research-text', 'deepseek'],
      ]);
    expect(policy.capabilityCandidates['companion-text'][1]).toMatchObject({ provider: 'groq', reasoningEffort: 'medium' });
    expect(policy.operator.provider).toMatchObject({ id: 'deepseek', model: 'deepseek-v4-flash', termsVersion: 'deepseek-authorized-processing-v1' });
    expect(policy.capabilityCandidates['research-text'][0]).toMatchObject({
      provider: 'deepseek',
      freeTier: false,
      logicalModelId: 'deepseek-v4-flash',
      endpoint: 'https://vibi.top/v1/chat/completions',
    });
    const customModel = loadAiPolicy({ ...env, VIBI_MODEL: 'qwen3.8-flash' }, true);
    expect(customModel.capabilityCandidates['research-text'].find(profile => profile.provider === 'deepseek')?.model).toBe('qwen3.8-flash');
    expect(loadAiPolicy({ ...env, VIBI_BASE_URL: 'https://example.com/v1' }, true)
      .capabilityCandidates['research-text'].find(profile => profile.provider === 'deepseek')?.endpoint)
      .toBe('https://example.com/v1/chat/completions');
    expect(loadAiPolicy({ ...env, AI_PROVIDER_DISPATCH_ENABLED: 'false' }, true).profiles.every(profile => !profile.enabled)).toBe(true);
    // Gemini is decommissioned: even if legacy Gemini ENVs are passed, no active Gemini route is emitted.
    const withLegacyGemini = loadAiPolicy({
      ...env,
      NEXEDU_GEMINI_ENABLED: 'true',
      GEMINI_API_KEY: 'legacy-key',
    }, true);
    expect(withLegacyGemini.profiles.some(profile => profile.provider === 'gemini')).toBe(false);
  });

  it('allows configured Groq and portable DeepSeek routing without free-tier or zero-price qualification flags', () => {
    const env = {
      ...configuredEnv(),
      NEXEDU_COMPANION_ENABLED: 'true',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
      CAREER_AI_ENABLED: 'true',
    };
    const policy = loadAiPolicy(env, true);
    const research = policy.capabilityCandidates['research-text'];
    expect(research.map(profile => profile.provider)).toEqual(['deepseek', 'groq']);
    expect(research[0]).toMatchObject({
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      logicalModelId: 'deepseek-v4-flash',
      endpoint: 'https://api.deepseek.example/v1/chat/completions',
      gatewayId: expect.stringMatching(/^deepseek-/u),
      accountAlias: 'nexedu-deepseek-test',
      enabled: true,
    });
    expect(policy.capabilityCandidates['companion-text'].map(profile => profile.provider)).toEqual(['deepseek', 'groq']);
    expect(policy.capabilityCandidates['career-intelligence'].map(profile => profile.provider)).toEqual(['deepseek', 'groq']);
  });

  it.each(['ANALYSIS', 'ROADMAP_GENERATION'] as const)('keeps DeepSeek first for career %s', operation => {
    for (const [name, value] of Object.entries(configuredEnv())) vi.stubEnv(name, value);
    const routes = new AiProviderRegistry().getCapabilityCandidates('career-intelligence', true, operation);
    expect(routes.map(route => route.provider)).toEqual(['deepseek', 'groq']);
  });

  it('rebinds a logical DeepSeek route across public gateways without changing its account identity', () => {
    const base = configuredEnv();
    const routeA = loadAiPolicy({
      ...base,
      DEEPSEEK_BASE_URL: 'https://gateway-a.example.net/openai/v1',
      DEEPSEEK_MODEL: 'upstream/model-a',
      DEEPSEEK_ACCOUNT_ALIAS: 'same-account',
    }, true).capabilityCandidates['research-text'].find(route => route.provider === 'deepseek')!;
    const routeB = loadAiPolicy({
      ...base,
      DEEPSEEK_API_KEY: 'gateway-key-b',
      DEEPSEEK_BASE_URL: 'https://gateway-b.example.net/compatible/v1',
      DEEPSEEK_MODEL: 'upstream/model-b',
      DEEPSEEK_ACCOUNT_ALIAS: 'same-account',
    }, true).capabilityCandidates['research-text'].find(route => route.provider === 'deepseek')!;
    expect(routeA).toMatchObject({
      logicalModelId: 'deepseek-v4-flash',
      accountAlias: 'same-account',
      model: 'upstream/model-a',
      endpoint: 'https://gateway-a.example.net/openai/v1/chat/completions',
    });
    expect(routeB).toMatchObject({
      logicalModelId: routeA.logicalModelId,
      accountAlias: routeA.accountAlias,
      model: 'upstream/model-b',
      endpoint: 'https://gateway-b.example.net/compatible/v1/chat/completions',
    });
    expect(routeB.routeVersion).not.toBe(routeA.routeVersion);
  });

  it('binds Vibi to qualification and requires account-specific token prices and limits', () => {
    const env = {
      ...configuredEnv(),
      VIBI_API_KEY: 'fixture-only',
      AI_QUALIFICATION_MODE: 'VIBI',
      NEXEDU_VIBI_PROFILE_JSON: JSON.stringify({
        accountAlias: 'vibi-dev',
        termsVersion: 'vibi-synthetic-v1',
        rpm: 10,
        tpm: 20000,
        rpd: 100,
        tpd: 200000,
        models: {
          'deepseek-v4-flash': {
            contextTokens: 32000,
            maxOutputTokens: 4096,
            inputMicrosPerMillion: 300000,
            outputMicrosPerMillion: 1200000,
          },
        },
      }),
    };
    const base = loadAiPolicy(env, true).capabilityCandidates['creator-metadata'][0]!;
    const caps = {
      accountAlias: 'vibi-dev',
      termsVersion: 'vibi-synthetic-v1',
      maxInputTokensPerCall: 4000,
      maxOutputTokensPerCall: 2000,
      maxUsdMicros: 10000,
    };
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, env)).toMatchObject({
      provider: 'vibi',
      eligibilityState: 'QUALIFICATION_ONLY',
      freeTier: false,
      maxInputTokens: 4000,
      maxOutputTokens: Math.min(base.maxOutputTokens, 2000),
      limits: { rpm: 10, tpm: 20000, rpd: 100 },
      pricing: { inputMicrosPerMillion: 300000n, outputMicrosPerMillion: 1200000n },
    });
    expect(loadVibiQualificationProfile(base, 'qwen3.8-flash', caps, env)).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', { ...caps, accountAlias: 'another' }, env)).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, { ...env, VIBI_API_KEY: '' })).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, { ...env, AI_QUALIFICATION_MODE: undefined })).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, { ...env, AI_PROVIDER_DISPATCH_ENABLED: 'false' })).toBeUndefined();
  });

  it('keeps Groq qualification isolated from serving and binds new export consent to the verified key', () => {
    const env = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      GROQ_API_KEY: 'groq-test-key',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-test-groq',
      NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: groqFreeTierBinding('groq-test-key', 'nexedu-test-groq'),
      NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL,
    };
    const unverifiedPolicy = loadAiPolicy(env, true);
    const base = unverifiedPolicy.capabilityCandidates['creator-metadata'][0]!;
    expect(loadGroqProfile(base, GROQ_MODEL, true, 'QUALIFICATION_ONLY', env)).toMatchObject({
      model: GROQ_MODEL,
      eligibilityState: 'QUALIFICATION_ONLY',
      maxInputTokens: 2_000,
    });
    expect(loadGroqProfile(base, GROQ_MODEL, true, 'SERVING', env)).toBeUndefined();

    const verifiedEnv = { ...env, NEXEDU_GROQ_ZDR_VERIFIED: 'true' };
    const current = loadAiPolicy(verifiedEnv, true).capabilityCandidates['creator-metadata'][0]!;
    expect(current).toMatchObject({ provider: 'groq', model: GROQ_MODEL, configured: true });
    const rotated = loadAiPolicy({ ...verifiedEnv, GROQ_API_KEY: 'rotated-test-key' }, true).capabilityCandidates['creator-metadata'][0]!;
    expect(rotated.provider).not.toBe('groq');
    const renamedAccount = loadAiPolicy({ ...verifiedEnv, NEXEDU_GROQ_ACCOUNT_ALIAS: 'another-groq-account' }, true)
      .capabilityCandidates['creator-metadata'][0]!;
    expect(renamedAccount.provider).not.toBe('groq');
    expect(loadGroqProfile(base, GROQ_MODEL, true, 'QUALIFICATION_ONLY', {
      ...verifiedEnv, NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: undefined,
    })).toBeUndefined();
    expect(loadGroqProfile(base, 'unapproved/model', true, 'QUALIFICATION_ONLY', env)).toBeUndefined();

    const researchBase = { ...base, capability: 'research-text' as const, configured: true };
    expect(loadGroqProfile(researchBase, GROQ_MODEL, true, 'SERVING', verifiedEnv)).toBeUndefined();
    expect(loadGroqProfile(researchBase, GROQ_MODEL, true, 'QUALIFICATION_ONLY', verifiedEnv)).toBeDefined();
    expect(loadGroqProfile(researchBase, GROQ_MODEL, true, 'SERVING', {
      ...verifiedEnv,
      NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
    })).toBeDefined();
  });

  it('reports the legacy profile reason in controlled routing diagnostics when routing v1 is off', () => {
    const env = { ...configuredEnv(), NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED: 'false' };
    const registry = new AiProviderRegistry();

    expect(registry.getAgentRoutingStatus(env)).toEqual({ enabled: false, reasonCode: 'AGENT_ROUTING_LEGACY_PROFILE_ACTIVE' });
    const profiles = registry.getAgentRoutingProfiles(false, env);
    expect(profiles.length).toBeGreaterThan(0);
    expect(profiles.every(profile => !profile.agentRoutingEnabled
      && profile.routingOffReason === 'AGENT_ROUTING_LEGACY_PROFILE_ACTIVE')).toBe(true);
  });

  it('keeps capability model routes fixed and does not expose provider credentials in profile output', () => {
    const policy = loadAiPolicy({ ...configuredEnv(), CAREER_AI_ENABLED: 'true' }, true);
    for (const capability of ['creator-metadata', 'creator-metadata-titles', 'career-intelligence', 'operator-decision', 'companion-text', 'research-text'] as const) {
      expect(policy.capabilityCandidates[capability]).toMatchObject([
        { provider: 'deepseek', model: 'deepseek-v4-flash', enabled: true },
        { provider: 'groq', model: GROQ_MODEL, enabled: true },
      ]);
    }
    expect(policy.profiles.find(profile => profile.capability === 'draft-assistance')).toMatchObject({ provider: 'disabled', enabled: false, model: null });
  });

  it('resolves the approved companion route to its AI-owned profile with PROVIDER mode', () => {
    const env = {
      ...configuredEnv(),
      NEXEDU_COMPANION_ENABLED: 'true',
      NEXEDU_COMPANION_PROVIDER: 'groq',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
    };
    const policy = loadAiPolicy(env, true);
    expect(policy.companion).toMatchObject({ enabled: true, providerEnabled: true, mode: 'ACTIVE' });
    const profile = policy.profiles.find(candidate => candidate.capability === 'companion-text');
    expect(profile).toMatchObject({ capability: 'companion-text', provider: 'deepseek', model: 'deepseek-v4-flash', configured: true, enabled: true });
  });

  it('honors an explicit provider dispatch kill switch across capabilities and Agent flags', () => {
    const env = {
      ...configuredEnv(),
      AI_PROVIDER_DISPATCH_ENABLED: 'false',
      NEXEDU_COMPANION_ENABLED: 'true',
      NEXEDU_COMPANION_PROVIDER: 'groq',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
    };
    const policy = loadAiPolicy(env, true);

    expect(policy.profiles.every((profile) => !profile.enabled)).toBe(true);
    expect(policy.operator.providerEnabled).toBe(false);
    expect(policy.companion).toMatchObject({ enabled: false, providerEnabled: false, mode: 'OFF' });
  });

  it('keeps the internal provider capability profile available to the API and worker roles', () => {
    const env = {
      ...configuredEnv(),
      AI_PROCESS_ROLE: 'api',
      AI_PROVIDER_DISPATCH_ENABLED: 'true',
      NEXEDU_COMPANION_ENABLED: 'true',
      NEXEDU_COMPANION_PROVIDER: 'groq',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
    };
    const apiPolicy = loadAiPolicy(env, true);
    const workerPolicy = loadAiPolicy({ ...env, AI_PROCESS_ROLE: 'worker' }, true);

    expect(apiPolicy.operator).toMatchObject({
      enabled: true,
      providerEnabled: true,
      profileVersion: workerPolicy.operator.profileVersion,
    });
    expect(apiPolicy.companion).toMatchObject({
      enabled: true,
      providerEnabled: true,
      mode: 'ACTIVE',
      profileVersion: workerPolicy.companion.profileVersion,
    });
    expect(apiPolicy.profiles.filter(profile => profile.capability === 'companion-text' || profile.capability === 'operator-decision')
      .map(profile => profile.enabled)).toEqual(workerPolicy.profiles
      .filter(profile => profile.capability === 'companion-text' || profile.capability === 'operator-decision')
      .map(profile => profile.enabled));
    expect(apiPolicy.profiles.some(profile => profile.capability === 'companion-text' && profile.enabled)).toBe(true);
  });

  it('defaults provider dispatch off outside development while retaining approved development defaults', () => {
    const policy = loadAiPolicy({ ...configuredEnv(), NODE_ENV: 'production', CAREER_AI_ENABLED: 'true' }, true);

    expect(policy.profiles.every((profile) => !profile.enabled)).toBe(true);
    expect(policy.operator.providerEnabled).toBe(false);
    expect(policy.companion.enabled).toBe(false);
  });

  it('publishes a safe capability profile without the provider key or account identifier', () => {
    const env = configuredEnv();
    const profile = loadAiPolicy(env, true).profiles.find((candidate) => candidate.capability === 'creator-metadata')!;
    const safe = sanitizeCapabilityProfile(profile);

    expect(safe).toMatchObject({ capability: 'creator-metadata', configured: true, enabled: true, model: 'deepseek-v4-flash' });
    expect(JSON.stringify(safe)).not.toContain('fixture-deepseek-key');
    expect(JSON.stringify(safe)).not.toContain('nexedu-deepseek-test');
    expect(JSON.stringify(safe)).not.toContain('fixture-groq-key');
    expect(JSON.stringify(safe)).not.toContain('nexedu-test-groq');
  });

  it('fails closed on unapproved operator policy overrides without disabling other approved capabilities', () => {
    const env = { ...configuredEnv(), NEXEDU_OPERATOR_MODEL: 'unapproved-model' };
    const policy = loadAiPolicy(env, true);

    expect(policy.operator.providerEnabled).toBe(false);
    expect(policy.profiles.find(profile => profile.capability === 'operator-decision')?.enabled).toBe(true);
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata')?.enabled).toBe(true);
  });

  it('routes bounded and composed requirements to their fixed groups, with missing requirements lightweight', () => {
    const route = (requirements?: Parameters<typeof resolveAgentRouting>[0]) => resolveAgentRouting(requirements);

    expect(route()).toMatchObject({ version: 1, group: 'LIGHTWEIGHT', reason: 'SINGLE_STEP' });
    expect(route({
      version: 1, mode: 'SINGLE_STEP', sourceCount: 1, requiresSynthesis: false,
      unresolvedReferent: false, reasoning: 'STANDARD',
    })).toMatchObject({ group: 'LIGHTWEIGHT', reason: 'SINGLE_STEP' });
    expect(route({
      version: 1, mode: 'SINGLE_STEP', sourceCount: 2, requiresSynthesis: true,
      unresolvedReferent: false, reasoning: 'STANDARD',
    })).toMatchObject({ group: 'ADVANCED', reason: 'MULTI_SOURCE' });
    expect(route({
      version: 1, mode: 'COMPOSED', sourceCount: 1, requiresSynthesis: false,
      unresolvedReferent: false, reasoning: 'STANDARD',
    })).toMatchObject({ group: 'ADVANCED', reason: 'COMPOSED' });
    expect(route({
      version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
      unresolvedReferent: true, reasoning: 'STANDARD',
    })).toMatchObject({ group: 'ADVANCED', reason: 'ENTITY_RESOLUTION' });
    expect(route({
      version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
      unresolvedReferent: false, reasoning: 'COMPLEX',
    })).toMatchObject({ group: 'ADVANCED', reason: 'COMPLEX_REASONING' });
  });

  it('enables Multi-Agent V1 globally without actor allowlists and rejects legacy actor-allowlist env keys', () => {
    expect(isMultiAgentV1Enabled({
      NEXEDU_MULTI_AGENT_V1_ENABLED: 'true',
      NEXEDU_RESEARCH_ENABLED: 'true',
      NEXEDU_MULTI_AGENT_V1_ACTORS: 'only-one-actor',
    })).toBe(true);
    expect(isMultiAgentV1Enabled({
      NEXEDU_MULTI_AGENT_V1_ENABLED: 'false',
      NEXEDU_RESEARCH_ENABLED: 'true',
    })).toBe(false);
    expect(invalidAiEnvironmentKeys({
      ...configuredEnv(),
      NEXEDU_OPERATOR_ALLOWED_ACTORS: 'learner-1',
      NEXEDU_COMPANION_ALLOWED_ACTORS: 'learner-1',
    })).toEqual(expect.arrayContaining(['NEXEDU_COMPANION_ALLOWED_ACTORS', 'NEXEDU_OPERATOR_ALLOWED_ACTORS']));
  });
});

it('requires live dispatch and explicit approval for production roadmap confirmation', () => {
  const env = { ...configuredEnv(), NODE_ENV: 'production', AI_PROVIDER_DISPATCH_ENABLED: 'true',
    NEXEDU_OPERATOR_ALLOW_APPLY: 'true' };
  expect(loadAiPolicy(env, true).operator.allowApply).toBe(true);
  // OperatorModule loads configuration before runtime authority is checked.
  const startup = loadAiPolicy(env);
  expect(startup.capabilityCandidates['operator-decision'][0]?.enabled).toBe(false);
  expect(startup.operator.allowApply).toBe(true);
  for (const key of ['AI_PROVIDER_DISPATCH_ENABLED', 'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED', 'NEXEDU_OPERATOR_ALLOW_APPLY']) {
    expect(loadAiPolicy({ ...env, [key]: 'false' }, true).operator.allowApply).toBe(false);
    expect(loadAiPolicy({ ...env, [key]: 'false' }).operator.allowApply).toBe(false);
  }
});
