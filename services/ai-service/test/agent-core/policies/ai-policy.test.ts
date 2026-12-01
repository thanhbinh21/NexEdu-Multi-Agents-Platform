import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_POLICY, GROQ_MODEL, isResearchV2Enabled, loadAiPolicy, loadGroqProfile, loadVibiQualificationProfile, resolveAgentRouting } from '../../../src/agent-core/policies/ai-policy.js';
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
  it('uses service feature switches without per-user research allowlists', () => {
    const env = { NODE_ENV: 'development', NEXEDU_RESEARCH_GRAPH_ENABLED: 'true', NEXEDU_RESEARCH_GRAPH_ACTORS: 'legacy-actor' };
    expect(isResearchV2Enabled('any-actor', env)).toBe(true);
    expect(isResearchV2Enabled('legacy-actor', env)).toBe(true);
    expect(isResearchV2Enabled('any-actor', { ...env, NODE_ENV: 'production' })).toBe(true);
    expect(isResearchV2Enabled('any-actor', { ...env, NEXEDU_RESEARCH_V2_ENABLED: 'false' })).toBe(false);
    expect(isResearchV2Enabled('any-actor', { ...env, NEXEDU_RESEARCH_GRAPH_ENABLED: 'false' })).toBe(false);
  });

  it('cuts over Development with no dependency on enabled Gemini projects', () => {
    const env = { ...configuredEnv(), NEXEDU_GEMINI_ENABLED: 'false',
      GROQ_API_KEY: 'fixture-only', NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-test-groq',
      NEXEDU_GROQ_ZDR_VERIFIED: 'true', NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL, NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
      VIBI_API_KEY: 'fixture-only', VIBI_BASE_URL: 'https://vibi.top/v1', VIBI_MODEL: 'deepseek-v4-flash',
    };
    const policy = loadAiPolicy(env, true);
    expect(policy.profiles.filter(profile => profile.enabled).map(profile => [profile.capability, profile.provider]))
      .toEqual([
        ['creator-metadata', 'groq'], ['creator-metadata-titles', 'groq'],
        ['career-intelligence', 'groq'], ['companion-text', 'groq'],
        ['operator-decision', 'groq'], ['research-text', 'deepseek'],
      ]);
    expect(policy.operator.provider).toMatchObject({ id: 'groq', model: GROQ_MODEL, termsVersion: 'groq-zdr-general-v1' });
    expect(policy.capabilityCandidates['research-text'][0]).toMatchObject({ provider: 'deepseek', freeTier: false,
      logicalModelId: 'deepseek-v4-flash', endpoint: 'https://vibi.top/v1/chat/completions' });
    const ineligible = loadAiPolicy({ ...env, VIBI_MODEL: 'qwen3.8-flash' }, true);
    expect(ineligible.capabilityCandidates['research-text'].find(profile => profile.provider === 'deepseek')?.model).toBe('qwen3.8-flash');
    expect(loadAiPolicy({ ...env, VIBI_BASE_URL: 'https://example.com/v1' }, true)
      .capabilityCandidates['research-text'].find(profile => profile.provider === 'deepseek')?.endpoint)
      .toBe('https://example.com/v1/chat/completions');
    expect(loadAiPolicy({ ...env, AI_PROVIDER_DISPATCH_ENABLED: 'false' }, true).profiles.every(profile => !profile.enabled)).toBe(true);
    expect(loadAiPolicy({ ...env, NEXEDU_GEMINI_ENABLED: 'true' }, true).capabilityCandidates['creator-metadata'][0]?.provider).toBe('gemini');
  });
  it('allows configured Groq and portable DeepSeek routing without free-tier or zero-price qualification flags', () => {
    const env = { ...configuredEnv(), NEXEDU_GEMINI_ENABLED: 'false',
      GROQ_API_KEY: 'fixture-only', NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-test-groq', NEXEDU_GROQ_ZDR_VERIFIED: 'true',
      NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL, NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
      NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true', CAREER_AI_ENABLED: 'true',
      DEEPSEEK_API_KEY: 'fixture-only', DEEPSEEK_BASE_URL: 'https://gateway.example.net/v1/',
      DEEPSEEK_MODEL: 'vendor/deepseek-alias', DEEPSEEK_ACCOUNT_ALIAS: 'nexedu-deepseek-test' };
    const policy = loadAiPolicy(env, true);
    const research = policy.capabilityCandidates['research-text'];
    expect(research.map(profile => profile.provider)).toEqual(['deepseek', 'groq']);
    expect(research[0]).toMatchObject({ provider: 'deepseek', model: 'vendor/deepseek-alias',
      logicalModelId: 'deepseek-v4-flash', endpoint: 'https://gateway.example.net/v1/chat/completions',
      gatewayId: expect.stringMatching(/^deepseek-/u), accountAlias: 'nexedu-deepseek-test', enabled: true });
    expect(policy.capabilityCandidates['companion-text'].map(profile => profile.provider)).toEqual(['groq', 'deepseek']);
    expect(policy.capabilityCandidates['career-intelligence'].map(profile => profile.provider)).toEqual(['groq', 'deepseek']);
  });
  it('rebinds a logical DeepSeek route across public gateways without changing its account identity', () => {
    const base = { ...configuredEnv(), NODE_ENV: 'development', NEXEDU_GEMINI_ENABLED: 'false',
      GROQ_API_KEY: 'groq-key-a', NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-groq', NEXEDU_GROQ_ZDR_VERIFIED: 'true',
      NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL, DEEPSEEK_API_KEY: 'gateway-key-a',
      DEEPSEEK_BASE_URL: 'https://gateway-a.example.net/openai/v1', DEEPSEEK_MODEL: 'upstream/model-a',
      DEEPSEEK_ACCOUNT_ALIAS: 'same-account' };
    const routeA = loadAiPolicy(base, true).capabilityCandidates['research-text'].find(route => route.provider === 'deepseek')!;
    const routeB = loadAiPolicy({ ...base, DEEPSEEK_API_KEY: 'gateway-key-b',
      DEEPSEEK_BASE_URL: 'https://gateway-b.example.net/compatible/v1', DEEPSEEK_MODEL: 'upstream/model-b' }, true)
      .capabilityCandidates['research-text'].find(route => route.provider === 'deepseek')!;
    expect(routeA).toMatchObject({ logicalModelId: 'deepseek-v4-flash', accountAlias: 'same-account',
      model: 'upstream/model-a', endpoint: 'https://gateway-a.example.net/openai/v1/chat/completions' });
    expect(routeB).toMatchObject({ logicalModelId: routeA.logicalModelId, accountAlias: routeA.accountAlias,
      model: 'upstream/model-b', endpoint: 'https://gateway-b.example.net/compatible/v1/chat/completions' });
    expect(routeB.routeVersion).not.toBe(routeA.routeVersion);
  });
  it('keeps a verified Gemini project eligible when its billing tier is not free', () => {
    const env = { ...configuredEnv(), NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([{ projectId: 'nexedu-test',
      apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: false }]) };
    const policy = loadAiPolicy(env, true);
    expect(policy.capabilityCandidates['career-intelligence'][0]).toMatchObject({ provider: 'gemini', configured: true });
  });
  it('binds Vibi to qualification and requires account-specific token prices and limits', () => {
    const env = { ...configuredEnv(), VIBI_API_KEY: 'fixture-only', AI_QUALIFICATION_MODE: 'VIBI',
      NEXEDU_VIBI_PROFILE_JSON: JSON.stringify({
        accountAlias: 'vibi-dev', termsVersion: 'vibi-synthetic-v1',
        rpm: 10, tpm: 20000, rpd: 100, tpd: 200000,
        models: { 'deepseek-v4-flash': { contextTokens: 32000, maxOutputTokens: 4096,
          inputMicrosPerMillion: 300000, outputMicrosPerMillion: 1200000 } },
      }),
    };
    const base = loadAiPolicy(env, true).capabilityCandidates['creator-metadata'][0]!;
    const caps = { accountAlias: 'vibi-dev', termsVersion: 'vibi-synthetic-v1',
      maxInputTokensPerCall: 4000, maxOutputTokensPerCall: 2000, maxUsdMicros: 10000 };
    expect(base.provider).toBe('gemini');
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, env)).toMatchObject({
      provider: 'vibi', eligibilityState: 'QUALIFICATION_ONLY', freeTier: false, maxInputTokens: 4000,
      maxOutputTokens: Math.min(base.maxOutputTokens, 2000), limits: { rpm: 10, tpm: 20000, rpd: 100 },
      pricing: { inputMicrosPerMillion: 300000n, outputMicrosPerMillion: 1200000n },
    });
    expect(loadVibiQualificationProfile(base, 'qwen3.8-flash', caps, env)).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', { ...caps, accountAlias: 'another' }, env)).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, { ...env, VIBI_API_KEY: '' })).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, { ...env, AI_QUALIFICATION_MODE: undefined })).toBeUndefined();
    expect(loadVibiQualificationProfile(base, 'deepseek-v4-flash', caps, { ...env, AI_PROVIDER_DISPATCH_ENABLED: 'false' })).toBeUndefined();
  });

  it('uses Hydrogen only in manifest order and preserves explicitly verified project capacity', () => {
    const projects = [
      { projectId: 'nexedu-project-z', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true,
        modelLimits: { 'gemini-4-hydrogen': { rpm: 8, tpm: 300_000, rpd: 24 } } },
      { projectId: 'nexedu-project-a', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: true, verified: true, authorized: true, freeTier: true,
        modelLimits: { 'gemini-4-hydrogen': { rpm: 5, tpm: 250_000, rpd: 20 } } },
    ];
    const env = { ...configuredEnv(), NEXEDU_AI_HYDROGEN_ROUTING: 'true', CAREER_AI_ENABLED: 'true',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects), GEMINI_API_KEY_2: 'fixture-only-second-key' };
    const stats = loadAiPolicy(env, true);
    for (const [capability, candidates] of Object.entries(stats.capabilityCandidates)) {
      if (capability === 'draft-assistance') continue;
      expect(candidates.map(({ projectId, model }) => [projectId, model])).toEqual([
        ['nexedu-project-z', 'gemini-4-hydrogen'], ['nexedu-project-a', 'gemini-4-hydrogen'],
      ]);
      expect(candidates[0]?.limits).toEqual({ rpm: 8, tpm: 300_000, rpd: 24 });
      expect(candidates[0]?.pricing).toMatchObject({ requestMicros: 0n, inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n });
    }
    expect(loadAiPolicy(env, false).capabilityCandidates['career-intelligence'][0]).toMatchObject({ configured: true, enabled: false });
  });

  it('keeps Groq qualification isolated from serving and binds new export consent to the verified key', () => {
    const env = { ...configuredEnv(), NEXEDU_AI_HYDROGEN_ROUTING: 'true',
      GROQ_API_KEY: 'groq-test-key', NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-test-groq', NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_QUALIFIED_MODEL: GROQ_MODEL,
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([{ projectId: 'nexedu-test', apiKeyEnv: 'GEMINI_API_KEY',
        enabled: true, verified: true, authorized: true, freeTier: true, modelLimits: { 'gemini-4-hydrogen': { rpm: 5, tpm: 250_000, rpd: 20 } },
      }]),
    };
    const base = loadAiPolicy(env, true).capabilityCandidates['creator-metadata'][0]!;
    expect(base.backupModel).toBeUndefined();
    expect(loadGroqProfile(base, GROQ_MODEL, true, 'QUALIFICATION_ONLY', env)).toMatchObject({
      model: GROQ_MODEL, eligibilityState: 'QUALIFICATION_ONLY', maxInputTokens: 2_000,
    });
    expect(loadGroqProfile(base, GROQ_MODEL, true, 'SERVING', env)).toBeUndefined();
    const verified = { ...env, NEXEDU_GROQ_ZDR_VERIFIED: 'true' };
    const current = loadAiPolicy(verified, true).capabilityCandidates['creator-metadata'][0]!;
    expect(current).toMatchObject({ backupModel: GROQ_MODEL, provider: 'gemini' });
    expect(current.termsVersion).not.toBe(base.termsVersion);
    const rotated = loadAiPolicy({ ...verified, GROQ_API_KEY: 'rotated-test-key' }, true).capabilityCandidates['creator-metadata'][0]!;
    expect(rotated.termsVersion).not.toBe(current.termsVersion);
    expect(loadGroqProfile(base, 'unapproved/model', true, 'QUALIFICATION_ONLY', env)).toBeUndefined();
    const research = loadAiPolicy(verified, true).capabilityCandidates['research-text'][0]!;
    expect(loadGroqProfile(research, GROQ_MODEL, true, 'SERVING', verified)).toBeUndefined();
    expect(loadGroqProfile(research, GROQ_MODEL, true, 'QUALIFICATION_ONLY', verified)).toBeDefined();
    expect(loadGroqProfile(research, GROQ_MODEL, true, 'SERVING', {
      ...verified, NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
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
        { projectId: 'nexedu-project-a', model: 'gemini-4-hydrogen', termsVersion: 'gemini-terms-v1' },
        { projectId: 'nexedu-project-b', model: 'gemini-4-hydrogen', termsVersion: 'gemini-terms-v1' },
      ]);
    expect(new Set(operatorCandidates.map(profile => profile.profileVersion)).size).toBe(1);
    expect(registry.getCapabilityCandidates('companion-text', true).map(profile => profile.projectId))
      .toEqual(['nexedu-project-a', 'nexedu-project-b', 'nexedu-project-a', 'nexedu-project-b']);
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
    expect(policy.profiles.find(profile => profile.capability === 'companion-text')).toMatchObject({ model: 'gemini-3.5-flash-lite', enabled: true });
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

  it('keeps the internal provider capability profile available to the API and worker roles', () => {
    const env = { ...configuredEnv(), AI_PROCESS_ROLE: 'api', AI_PROVIDER_DISPATCH_ENABLED: 'true',
      NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_PROVIDER: 'gemini',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true' };
    const apiPolicy = loadAiPolicy(env, true);
    const workerPolicy = loadAiPolicy({ ...env, AI_PROCESS_ROLE: 'worker' }, true);

    expect(apiPolicy.operator).toMatchObject({ enabled: true, providerEnabled: true,
      profileVersion: workerPolicy.operator.profileVersion });
    expect(apiPolicy.companion).toMatchObject({ enabled: true, providerEnabled: true, mode: 'GEMINI',
      profileVersion: workerPolicy.companion.profileVersion });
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
    expect(policy.profiles.find(profile => profile.capability === 'operator-decision')?.enabled).toBe(true);
    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata')?.enabled).toBe(true);
  });

  it('routes bounded and composed requirements to their fixed groups, with missing requirements lightweight', () => {
    const route = (requirements?: Parameters<typeof resolveAgentRouting>[0]) => resolveAgentRouting(requirements);

    expect(route()).toMatchObject({ version: 1, group: 'LIGHTWEIGHT', reason: 'SINGLE_STEP' });
    expect(route({ version: 1, mode: 'SINGLE_STEP', sourceCount: 1, requiresSynthesis: false,
      unresolvedReferent: false, reasoning: 'STANDARD' })).toMatchObject({ group: 'LIGHTWEIGHT', reason: 'SINGLE_STEP' });
    expect(route({ version: 1, mode: 'SINGLE_STEP', sourceCount: 2, requiresSynthesis: true,
      unresolvedReferent: false, reasoning: 'STANDARD' })).toMatchObject({ group: 'ADVANCED', reason: 'MULTI_SOURCE' });
    expect(route({ version: 1, mode: 'COMPOSED', sourceCount: 1, requiresSynthesis: false,
      unresolvedReferent: false, reasoning: 'STANDARD' })).toMatchObject({ group: 'ADVANCED', reason: 'COMPOSED' });
    expect(route({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
      unresolvedReferent: true, reasoning: 'STANDARD' })).toMatchObject({ group: 'ADVANCED', reason: 'ENTITY_RESOLUTION' });
    expect(route({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
      unresolvedReferent: false, reasoning: 'COMPLEX' })).toMatchObject({ group: 'ADVANCED', reason: 'COMPLEX_REASONING' });
  });

  it('orders qualified Main models across A/B before Secondary and keeps non-pair routes off', () => {
    const modelLimits = Object.fromEntries(Object.keys(AI_POLICY.geminiModelLimits).map((model) => [model,
      { rpm: 10, tpm: 100_000, rpd: 100 }])) as Record<string, { rpm: number; tpm: number; rpd: number }>;
    const agentModelEligibility = Object.fromEntries(Object.keys(AI_POLICY.geminiModelLimits).map((model) => [model, {
      capabilities: ['COMPANION_INITIAL', 'COMPANION_READ', 'OPERATOR'], state: 'ENABLED',
      qualificationVersion: 'unit-fixture-v1', bucketId: model,
    }]));
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('CACHE_REDIS_URL', 'redis://127.0.0.1:6379');
    vi.stubEnv('NEXEDU_GEMINI_PROJECTS_JSON', JSON.stringify([
      { projectId: 'project-b', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits, agentModelEligibility },
      { projectId: 'project-a', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits, agentModelEligibility },
    ]));
    vi.stubEnv('GEMINI_API_KEY', 'not-a-real-key-a');
    vi.stubEnv('GEMINI_API_KEY_2', 'not-a-real-key-b');
    vi.stubEnv('NEXEDU_COMPANION_ENABLED', 'true');
    vi.stubEnv('NEXEDU_COMPANION_PROVIDER', 'gemini');
    vi.stubEnv('NEXEDU_COMPANION_APPROVED_POLICY', AI_POLICY.companion.approvalVersion);
    vi.stubEnv('NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_ENABLED', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_APPROVED_POLICY', AI_POLICY.operator.approvalVersion);
    vi.stubEnv('NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED', 'true');
    vi.stubEnv('NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED', 'true');

    const candidates = new AiProviderRegistry().getCapabilityCandidates('companion-text', true,
      { decision: resolveAgentRouting({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
        unresolvedReferent: false, reasoning: 'STANDARD' }), agentCapability: 'COMPANION_INITIAL', projectStartIndex: 1 });

    const summary = (profiles: typeof candidates) => profiles.map(({ model, projectId, routingGroup, enabled }) => ({ model, projectId, routingGroup, enabled }));
    expect(summary(candidates)).toEqual([
      { model: 'gemini-3.5-flash-lite', projectId: 'project-b', routingGroup: 'LIGHTWEIGHT', enabled: true },
      { model: 'gemini-3.5-flash-lite', projectId: 'project-a', routingGroup: 'LIGHTWEIGHT', enabled: true },
      { model: 'gemini-3.1-flash-lite', projectId: 'project-b', routingGroup: 'LIGHTWEIGHT', enabled: true },
      { model: 'gemini-3.1-flash-lite', projectId: 'project-a', routingGroup: 'LIGHTWEIGHT', enabled: true },
    ]);
    expect(new Set(candidates.map(profile => profile.profileVersion)).size).toBe(1);

    const advanced = new AiProviderRegistry().getCapabilityCandidates('operator-decision', true,
      { decision: resolveAgentRouting({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
        unresolvedReferent: false, reasoning: 'COMPLEX' }), agentCapability: 'OPERATOR', projectStartIndex: 1 });
    expect(summary(advanced)).toEqual([
      { model: 'gemini-3.8-flash', projectId: 'project-b', routingGroup: 'ADVANCED', enabled: true },
      { model: 'gemini-3.8-flash', projectId: 'project-a', routingGroup: 'ADVANCED', enabled: true },
      { model: 'gemini-3.6-flash', projectId: 'project-b', routingGroup: 'ADVANCED', enabled: true },
      { model: 'gemini-3.6-flash', projectId: 'project-a', routingGroup: 'ADVANCED', enabled: true },
    ]);
    expect(new Set(advanced.map(profile => profile.profileVersion)).size).toBe(1);

    const strategyCandidates = new AiProviderRegistry().getCapabilityCandidates('companion-text', true);
    expect(new Set(strategyCandidates.map(profile => profile.model))).toEqual(new Set([
      ...AI_POLICY.agentRouting.groups.LIGHTWEIGHT.models, ...AI_POLICY.agentRouting.groups.ADVANCED.models,
    ]));
    expect(strategyCandidates).toHaveLength(8);
    expect(new Set(strategyCandidates.map(profile => profile.profileVersion)).size).toBe(1);
    expect(strategyCandidates.every(profile => profile.enabled)).toBe(true);
    const operatorStrategyCandidates = new AiProviderRegistry().getCapabilityCandidates('operator-decision', true);
    expect(new Set(operatorStrategyCandidates.map(profile => profile.model))).toEqual(new Set([
      ...AI_POLICY.agentRouting.groups.LIGHTWEIGHT.models, ...AI_POLICY.agentRouting.groups.ADVANCED.models,
    ]));
    expect(operatorStrategyCandidates).toHaveLength(8);
    expect(new Set(operatorStrategyCandidates.map(profile => profile.profileVersion)).size).toBe(1);

    vi.stubEnv('GEMINI_API_KEY_3', 'not-a-real-key-c');
    vi.stubEnv('NEXEDU_GEMINI_PROJECTS_JSON', JSON.stringify([
      { projectId: 'project-b', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits, agentModelEligibility },
      { projectId: 'project-a', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits },
      { projectId: 'project-c', apiKeyEnv: 'GEMINI_API_KEY_3', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits, agentModelEligibility },
    ]));
    const withUnqualifiedProject = new AiProviderRegistry().getCapabilityCandidates('companion-text', true,
      { decision: resolveAgentRouting({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
        unresolvedReferent: false, reasoning: 'STANDARD' }), agentCapability: 'COMPANION_INITIAL', projectStartIndex: 0 });
    expect(withUnqualifiedProject.every(profile => !profile.enabled && !profile.configured)).toBe(true);
  });

  it('loads a strict three-model limit map while leaving an unqualified 3.6 pair unavailable', () => {
    const projects = [{ ...JSON.parse(configuredEnv().NEXEDU_GEMINI_PROJECTS_JSON)[0], modelLimits: {
      'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 100 },
      'gemini-3.1-flash-lite': { rpm: 10, tpm: 100_000, rpd: 100 },
      'gemini-3.8-flash': { rpm: 10, tpm: 100_000, rpd: 100 },
    } }];
    const policy = loadAiPolicy({ ...configuredEnv(), NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects) }, true);
    const advanced = new AiProviderRegistry().getCapabilityCandidates('companion-text', true,
      { decision: resolveAgentRouting({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false,
        unresolvedReferent: false, reasoning: 'COMPLEX' }), agentCapability: 'COMPANION_INITIAL', projectStartIndex: 0 });

    expect(policy.profiles.find(profile => profile.capability === 'creator-metadata')).toMatchObject({ enabled: true, model: 'gemini-3.5-flash-lite' });
    expect(advanced.find(profile => profile.model === 'gemini-3.6-flash')).toMatchObject({ enabled: false, configured: false, limits: null });
  });

  it('keeps an A/B model capability pair off when its eligibility matrix differs', () => {
    const models = Object.keys(AI_POLICY.geminiModelLimits);
    const modelLimits = Object.fromEntries(models.map(model => [model, { rpm: 10, tpm: 100_000, rpd: 100 }]));
    const eligibility = Object.fromEntries(models.map(model => [model, { capabilities: ['COMPANION_INITIAL', 'COMPANION_READ', 'OPERATOR'],
      state: 'ENABLED', qualificationVersion: 'unit-fixture-v1', bucketId: model }]));
    const secondary = { ...eligibility, 'gemini-3.8-flash': { ...eligibility['gemini-3.8-flash'], capabilities: ['COMPANION_INITIAL', 'COMPANION_READ'] } };
    const env = { ...configuredEnv(), NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED: 'true',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([
        { projectId: 'project-a', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits, agentModelEligibility: eligibility },
        { projectId: 'project-b', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: true, verified: true, authorized: true, freeTier: true, modelLimits, agentModelEligibility: secondary },
      ]), GEMINI_API_KEY_2: 'not-a-real-key-b' };
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const routing = { decision: resolveAgentRouting({ version: 1, mode: 'SINGLE_STEP', sourceCount: 0,
      requiresSynthesis: false, unresolvedReferent: false, reasoning: 'COMPLEX' }), agentCapability: 'OPERATOR' as const, projectStartIndex: 0 };
    const candidates = new AiProviderRegistry().getCapabilityCandidates('operator-decision', true, routing);

    expect(candidates.filter(profile => profile.model === 'gemini-3.8-flash').map(profile => profile.enabled)).toEqual([false, false]);
    expect(candidates.filter(profile => profile.model === 'gemini-3.6-flash').map(profile => profile.enabled)).toEqual([true, true]);
  });

  it('keeps QUALIFICATION_ONLY off normal routing and enables only its live run, actor, project, model, and version pair', () => {
    const runId = 'b3a09166-ae65-4ea3-9278-768e0ca091e4';
    const qualificationVersion = 'wr3-fixture-v1';
    const modelLimits = Object.fromEntries(Object.keys(AI_POLICY.geminiModelLimits).map((model) => [model,
      { rpm: 10, tpm: 100_000, rpd: 100 }])) as Record<string, { rpm: number; tpm: number; rpd: number }>;
    const env = {
      ...configuredEnv(), NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED: 'true',
      NEXEDU_AGENT_ROUTING_QUALIFICATION_RUN_ID: runId,
      NEXEDU_AGENT_ROUTING_QUALIFICATION_VERSION: qualificationVersion,
      NEXEDU_AGENT_ROUTING_QUALIFICATION_ACTORS: 'learner-1',
      NEXEDU_AGENT_ROUTING_QUALIFICATION_EXPIRES_AT: '2099-01-01T00:00:00.000Z',
      NEXEDU_AGENT_ROUTING_QUALIFICATION_MODEL: 'gemini-3.6-flash',
      NEXEDU_AGENT_ROUTING_QUALIFICATION_PROJECT_ID: 'project-a',
      NEXEDU_COMPANION_ENABLED: 'true', NEXEDU_COMPANION_PROVIDER: 'gemini',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(['project-a', 'project-b'].map((projectId, index) => ({
        projectId, apiKeyEnv: index ? 'GEMINI_API_KEY_2' : 'GEMINI_API_KEY', enabled: true,
        verified: true, authorized: true, freeTier: true, modelLimits,
        agentModelEligibility: { 'gemini-3.6-flash': { capabilities: ['COMPANION_INITIAL'], state: 'QUALIFICATION_ONLY',
          qualificationVersion, bucketId: 'gemini-3.6-flash' } },
      }))),
    };
    vi.stubEnv('NODE_ENV', env.NODE_ENV!);
    vi.stubEnv('CACHE_REDIS_URL', env.CACHE_REDIS_URL!);
    vi.stubEnv('NEXEDU_GEMINI_PROJECTS_JSON', env.NEXEDU_GEMINI_PROJECTS_JSON);
    vi.stubEnv('GEMINI_API_KEY', 'not-a-real-key');
    vi.stubEnv('GEMINI_API_KEY_2', 'not-a-real-key-b');
    for (const [key, value] of Object.entries(env)) if (key.startsWith('NEXEDU_')) vi.stubEnv(key, value ?? '');
    const registry = new AiProviderRegistry();
    const routing = { decision: resolveAgentRouting({ version: 1 as const, mode: 'SINGLE_STEP' as const, sourceCount: 0,
      requiresSynthesis: false, unresolvedReferent: false, reasoning: 'COMPLEX' as const }), agentCapability: 'COMPANION_INITIAL' as const,
      projectStartIndex: 0 };

    const ordinary = registry.getCapabilityCandidates('companion-text', true, routing);
    expect(ordinary.some(profile => profile.model === 'gemini-3.6-flash')).toBe(false);

    const qualification = registry.getCapabilityCandidates('companion-text', true,
      { ...routing, projectStartIndex: 1, qualificationRunId: runId, qualificationActorId: 'learner-1' } as any);
    expect(qualification.map(({ model, projectId, eligibilityState, qualificationVersion, enabled }) =>
      ({ model, projectId, eligibilityState, qualificationVersion, enabled }))).toEqual([{
      model: 'gemini-3.6-flash', projectId: 'project-a', eligibilityState: 'QUALIFICATION_ONLY', qualificationVersion, enabled: true,
    }]);

    const wrongActor = registry.getCapabilityCandidates('companion-text', true,
      { ...routing, qualificationRunId: runId, qualificationActorId: 'learner-2' } as any);
    expect(wrongActor).toEqual([]);
    vi.stubEnv('NEXEDU_AGENT_ROUTING_QUALIFICATION_EXPIRES_AT', '2000-01-01T00:00:00.000Z');
    const expiredRun = registry.getCapabilityCandidates('companion-text', true,
      { ...routing, qualificationRunId: runId, qualificationActorId: 'learner-1' } as any);
    expect(expiredRun).toEqual([]);
  });
});
