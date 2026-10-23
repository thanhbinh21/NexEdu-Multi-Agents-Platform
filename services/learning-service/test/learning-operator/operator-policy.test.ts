import { describe, expect, it } from 'vitest';
import { loadOperatorBudgetConfig, loadOperatorPolicy } from '../../src/learning-operator/operator-policy.js';

const configured = {
  NODE_ENV: 'development',
  NEXEDU_OPERATOR_ENABLED: 'true',
  NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
  NEXEDU_OPERATOR_PROVIDER: 'groq',
  NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
  NEXEDU_OPERATOR_MODEL: 'openai/gpt-oss-120b',
  NEXEDU_OPERATOR_API_KEY: 'test-key',
  NEXEDU_OPERATOR_PROFILE_VERSION: 'profile-v1',
  NEXEDU_OPERATOR_MANIFEST_VERSION: 'manifest-v1',
  NEXEDU_OPERATOR_TERMS_VERSION: 'terms-v1',
  NEXEDU_OPERATOR_DISCLOSURE: 'Reviewed learning context is sent to Groq.',
  NEXEDU_OPERATOR_INPUT_USD_PER_1M_TOKENS: '0.15',
  NEXEDU_OPERATOR_OUTPUT_USD_PER_1M_TOKENS: '0.60',
  NEXEDU_OPERATOR_PRICING_VERSION: 'pricing-v1',
  NEXEDU_OPERATOR_TASK_BUDGET_USD_MICROS: '1000000',
  NEXEDU_OPERATOR_ACTOR_DAILY_BUDGET_USD_MICROS: '1000000',
  NEXEDU_OPERATOR_GLOBAL_DAILY_BUDGET_USD_MICROS: '20000000',
  NEXEDU_OPERATOR_EVAL_BATCH_BUDGET_USD_MICROS: '15000000',
  NEXEDU_OPERATOR_RESERVATION_TTL_MS: '30000',
  NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION: 'utf8-bound-v1',
  NEXEDU_OPERATOR_MAX_INPUT_TOKENS: '12000',
  NEXEDU_OPERATOR_MAX_OUTPUT_TOKENS: '2000',
  NEXEDU_OPERATOR_MAX_CALLS: '8',
  NEXEDU_OPERATOR_MAX_TOOLS: '12',
  NEXEDU_OPERATOR_MAX_ACTIVE_MS: '120000',
  NEXEDU_OPERATOR_VERSION: 'policy-v1',
  NEXEDU_OPERATOR_MANIFEST_IDS: 'manifest-a,manifest-b',
  NEXEDU_OPERATOR_ALLOWED_ACTORS: 'actor-a,actor-b',
  NEXEDU_OPERATOR_CAPACITY_APPROVED: 'true',
  NEXEDU_OPERATOR_STORAGE_APPROVED: 'true',
  NEXEDU_OPERATOR_CONFIRMATION_APPROVED: 'true',
  NEXEDU_OPERATOR_MAX_LIVE_TASKS: '20',
  NEXEDU_OPERATOR_MAX_ACTOR_TASKS: '1',
  NEXEDU_OPERATOR_MAX_SLOTS: '2',
  NEXEDU_OPERATOR_TASK_TTL_MS: '86400000',
  NEXEDU_OPERATOR_WORKING_TTL_MS: '604800000',
  NEXEDU_OPERATOR_METADATA_TTL_MS: '2592000000',
  NEXEDU_OPERATOR_LEASE_MS: '30000',
};

describe('loadOperatorPolicy', () => {
  it('enables only an explicitly approved full-context budget profile; free fixtures cannot enable paid zero pricing', () => {
    const qualified = { ...configured, NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION: 'groq-context-window-131072-v1',
      NEXEDU_OPERATOR_MAX_INPUT_TOKENS: '131072', NEXEDU_OPERATOR_MAX_PROTOCOL_BYTES: '48000' };
    expect(loadOperatorPolicy(qualified).providerEnabled).toBe(true);
    expect(loadOperatorPolicy({ ...qualified, NEXEDU_OPERATOR_MODEL: 'openai/gpt-oss-20b' }).profileVersion)
      .not.toBe(loadOperatorPolicy(qualified).profileVersion);
    expect(loadOperatorPolicy({ ...qualified, NEXEDU_OPERATOR_TERMS_VERSION: 'changed-terms' }).profileVersion)
      .not.toBe(loadOperatorPolicy(qualified).profileVersion);
    expect(loadOperatorPolicy({ ...qualified, NEXEDU_OPERATOR_TASK_BUDGET_USD_MICROS: '50000' }).providerEnabled).toBe(false);
    const free = { ...qualified, NEXEDU_OPERATOR_INPUT_USD_PER_1M_TOKENS: '0', NEXEDU_OPERATOR_OUTPUT_USD_PER_1M_TOKENS: '0',
      NEXEDU_OPERATOR_FIXTURE_TEXT_HASHES: 'a'.repeat(64),
      NEXEDU_OPERATOR_FREE_TIER_ONLY: 'true', NEXEDU_OPERATOR_FIXTURE_INPUTS_ONLY: 'true' };
    expect(loadOperatorBudgetConfig(loadOperatorPolicy(free))).toMatchObject({ freeTierOnly: true, inputMicrosPerMillion: 0n });
    expect(loadOperatorPolicy({ ...free, NEXEDU_OPERATOR_FIXTURE_INPUTS_ONLY: 'false' }).providerEnabled).toBe(false);
    expect(loadOperatorPolicy({ ...qualified, NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false' }).providerEnabled).toBe(false);
  });
  it('rejects incomplete evaluation configuration instead of silently choosing OPERATOR', () => {
    expect(loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_EVAL_MODE: 'DETERMINISTIC' }).enabled).toBe(false);
    const policy = loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_EVAL_MODE: 'DETERMINISTIC', NEXEDU_OPERATOR_EVAL_APPROVED: 'true',
      NEXEDU_OPERATOR_EVAL_BATCH_ID: 'technical-v1', NEXEDU_OPERATOR_EVAL_BATCH_START_DAY: '2026-10-21', NEXEDU_OPERATOR_EVAL_ACTORS: 'actor-a' });
    expect(policy.enabled).toBe(true);
    expect(policy.evaluationProfile?.mode).toBe('DETERMINISTIC');
  });
  it('keeps admissions and dispatch disabled until every explicit profile and development gate is configured', () => {
    const policy = loadOperatorPolicy({});

    expect(policy.enabled).toBe(false);
    expect(policy.providerEnabled).toBe(false);
    expect(policy.allowApply).toBe(false);
    expect(policy.provider.model).toBe('');
  });

  it('rejects admission and apply approval outside development', () => {
    const policy = loadOperatorPolicy({ ...configured, NODE_ENV: 'production' });

    expect(policy.enabled).toBe(false);
    expect(policy.allowApply).toBe(false);
    expect(policy.providerEnabled).toBe(false);
  });

  it('loads explicit policy and provider metadata while keeping unqualified dispatch disabled', () => {
    const policy = loadOperatorPolicy(configured);

    expect(policy).toMatchObject({
      enabled: true,
      providerEnabled: false,
      allowApply: true,
      version: 'policy-v1',
      manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1',
      manifestIds: ['manifest-a', 'manifest-b'],
      allowedActors: ['actor-a', 'actor-b'],
      maxLiveTasks: 20,
      maxActorTasks: 1,
      maxSlots: 2,
      taskTtlMs: 86_400_000,
      workingTtlMs: 604_800_000,
      metadataTtlMs: 2_592_000_000,
      maxCalls: 8,
      maxTools: 12,
      maxActiveMs: 120_000,
      leaseMs: 30_000,
      provider: {
        id: 'disabled',
        model: 'openai/gpt-oss-120b',
        profileVersion: 'profile-v1',
        termsVersion: 'terms-v1',
        disclosure: 'Reviewed learning context is sent to Groq.',
        inputTokenBoundVersion: 'utf8-bound-v1',
        maxInputTokens: 12_000,
        maxProtocolBytes: null,
        maxOutputTokens: 2_000,
      },
    });
    expect(policy.provider.apiKey).toBe('test-key');
    expect(loadOperatorBudgetConfig(policy)).toBeUndefined();
  });

  it.each([
    ['missing key', { NEXEDU_OPERATOR_API_KEY: '' }],
    ['missing prices', { NEXEDU_OPERATOR_INPUT_USD_PER_1M_TOKENS: '' }],
    ['missing daily cap', { NEXEDU_OPERATOR_GLOBAL_DAILY_BUDGET_USD_MICROS: '' }],
    ['missing terms', { NEXEDU_OPERATOR_TERMS_VERSION: '' }],
    ['unqualified token bound', { NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION: '' }],
    ['unapproved capacity', { NEXEDU_OPERATOR_CAPACITY_APPROVED: 'false' }],
    ['unapproved storage', { NEXEDU_OPERATOR_STORAGE_APPROVED: 'false' }],
    ['unapproved confirmation', { NEXEDU_OPERATOR_CONFIRMATION_APPROVED: 'false' }],
    ['missing actor allowlist', { NEXEDU_OPERATOR_ALLOWED_ACTORS: '' }],
    ['invalid cap', { NEXEDU_OPERATOR_MAX_CALLS: '0' }],
    ['over-cap call count', { NEXEDU_OPERATOR_MAX_CALLS: '9' }],
    ['over-cap tool count', { NEXEDU_OPERATOR_MAX_TOOLS: '13' }],
    ['over-cap active time', { NEXEDU_OPERATOR_MAX_ACTIVE_MS: '120001' }],
    ['over-cap lease', { NEXEDU_OPERATOR_LEASE_MS: '30001' }],
    ['missing consent profile', { NEXEDU_OPERATOR_PROFILE_VERSION: '' }],
    ['oversized task quota', { NEXEDU_OPERATOR_MAX_LIVE_TASKS: '21' }],
  ])('disables dispatch or admissions with %s', (_name, override) => {
    const policy = loadOperatorPolicy({ ...configured, ...override });

    if (_name === 'unapproved capacity' || _name === 'unapproved storage' || _name === 'unapproved confirmation' || _name === 'missing actor allowlist' || _name === 'invalid cap') {
      expect(policy.enabled).toBe(false);
    } else {
      expect(policy.providerEnabled).toBe(false);
    }
  });

  it('keeps the provider off when the feature switch is off without removing recovery config', () => {
    const policy = loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_ENABLED: 'false' });

    expect(policy.enabled).toBe(false);
    expect(policy.providerEnabled).toBe(false);
    expect(policy.metadataTtlMs).toBe(2_592_000_000);
  });

  it('keeps provider dispatch disabled when apply is disabled and qualification is absent', () => {
    const policy = loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_ALLOW_APPLY: 'false' });

    expect(policy.enabled).toBe(true);
    expect(policy.providerEnabled).toBe(false);
    expect(policy.allowApply).toBe(false);
  });

  it('requires a supported model and output bounds within the approved reservation envelope', () => {
    expect(loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_MODEL: 'unqualified/model' }).providerEnabled).toBe(false);
    expect(loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_MAX_OUTPUT_TOKENS: '2001' }).providerEnabled).toBe(false);
  });

  it('does not produce a budget config when the provider profile is disabled', () => {
    expect(loadOperatorBudgetConfig(loadOperatorPolicy({}))).toBeUndefined();
  });

  it('loads a sanitized, consent-bound Gemini project route only from fully qualified free projects', () => {
    const project = (projectId: string, apiKeyEnv: string) => ({ projectId, apiKeyEnv, enabled: true, verified: true,
      authorized: true, freeTier: true, modelLimits: {
        'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
        'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
        'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
      } });
    const projects = [project('project-a', 'GEMINI_KEY_A'), project('project-b', 'GEMINI_KEY_B'), project('project-c', 'GEMINI_KEY_C')];
    const env = { ...configured, NEXEDU_OPERATOR_PROVIDER: 'gemini', NEXEDU_OPERATOR_MODEL: 'gemini-3.5-flash-lite',
      NEXEDU_OPERATOR_API_KEY: '', NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION: 'gemini-count-tokens-v1', NEXEDU_OPERATOR_MAX_PROTOCOL_BYTES: '48000',
      GEMINI_KEY_A: 'secret-a', GEMINI_KEY_B: 'secret-b', GEMINI_KEY_C: 'secret-c',
      NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON: JSON.stringify(projects) };
    const policy = loadOperatorPolicy(env);
    const route = policy.geminiRoute;

    expect(route).toMatchObject({
      enabled: true,
      chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
      capabilities: { provider: 'gemini', enabled: true, projectCount: 3 },
    });
    expect(route?.projects).toHaveLength(3);
    expect(JSON.stringify(route)).not.toContain('secret-');
    expect(route?.fingerprint).toMatch(/^[a-f0-9]{64}$/u);
    expect(loadOperatorPolicy({ ...env, GEMINI_KEY_A: 'rotated-secret' }).geminiRoute?.fingerprint).not.toBe(route?.fingerprint);
    expect(loadOperatorPolicy({ ...env, GEMINI_KEY_A: 'rotated-secret' }).profileVersion).not.toBe(policy.profileVersion);
    expect(loadOperatorPolicy({ ...env, NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON: JSON.stringify([project('project-a', 'GEMINI_KEY_A')]) })
      .geminiRoute?.fingerprint).not.toBe(route?.fingerprint);
    const oneUnverified = loadOperatorPolicy({ ...env, NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON: JSON.stringify(projects.map((item, i) => i === 0
      ? { ...item, verified: false } : item)) }).geminiRoute;
    expect(oneUnverified?.enabled).toBe(true);
    expect(oneUnverified?.capabilities.projectCount).toBe(2);
  });

  it('keeps Gemini routing off for missing keys, duplicate projects or duplicate key references', () => {
    const project = (projectId: string, apiKeyEnv: string) => ({ projectId, apiKeyEnv, enabled: true, verified: true,
      authorized: true, freeTier: true, modelLimits: {
        'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
        'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
        'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
      } });
    const a = project('project-a', 'GEMINI_KEY_A');
    const b = project('project-b', 'GEMINI_KEY_B');
    const policyFor = (projects: unknown[], extra: Record<string, string> = {}) => loadOperatorPolicy({ ...configured,
      NEXEDU_OPERATOR_PROVIDER: 'gemini', NEXEDU_OPERATOR_MODEL: 'gemini-3.5-flash-lite',
      NEXEDU_OPERATOR_API_KEY: '', NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION: 'gemini-count-tokens-v1', NEXEDU_OPERATOR_MAX_PROTOCOL_BYTES: '48000',
      GEMINI_KEY_A: 'secret-a', GEMINI_KEY_B: 'secret-b', ...extra,
      NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON: JSON.stringify(projects) });

    expect(policyFor([a]).geminiRoute?.enabled).toBe(true);
    expect(policyFor([a], { GEMINI_KEY_A: '' }).geminiRoute?.enabled).toBe(false);
    expect(policyFor([a, { ...b, projectId: 'PROJECT-A' }]).geminiRoute?.enabled).toBe(false);
    expect(policyFor([a, { ...b, apiKeyEnv: 'GEMINI_KEY_A' }]).geminiRoute?.enabled).toBe(false);
    expect(loadOperatorPolicy({ ...configured, NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON: JSON.stringify([a]) }).geminiRoute?.enabled).toBe(false);
    expect(policyFor([a], { NEXEDU_OPERATOR_MODEL: 'gemini-3.1-flash-lite' }).geminiRoute?.enabled).toBe(false);
  });
});
