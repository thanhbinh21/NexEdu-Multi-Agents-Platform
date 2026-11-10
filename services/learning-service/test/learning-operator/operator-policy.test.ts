import { describe, expect, it } from 'vitest';
import { loadOperatorBudgetConfig, loadOperatorPolicy } from '../../src/agent-owner/learning-operator/operator-policy.js';
import { operatorActorAllowed } from '../../src/agent-owner/learning-operator/operator-task.service.js';

const compactEnv = () => ({
  NODE_ENV: 'development',
  NEXEDU_OPERATOR_ENABLED: 'true',
  NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
  NEXEDU_OPERATOR_APPROVED_POLICY: 'operator-gemini-development-v1',
  NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
  NEXEDU_OPERATOR_ALLOWED_ACTORS: 'actor-a',
  GEMINI_API_KEY: 'test-key',
  NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([{
    projectId: 'project-a', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true,
    modelLimits: Object.fromEntries(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash']
      .map(model => [model, { rpm: 10, tpm: 100000, rpd: 1000 }])),
  }]),
});

const publicCatalogEnv = () => ({ ...compactEnv(),
  NEXEDU_OPERATOR_APPROVED_POLICY: 'operator-public-goal-catalog-gemini-3.5-flash-lite-development-v1',
});

describe('approved AI policy configuration', () => {
  it('never resolves a provider key from another secret namespace', () => {
    const env = compactEnv();
    const project = JSON.parse(env.NEXEDU_GEMINI_PROJECTS_JSON)[0];
    for (const apiKeyEnv of ['INTERNAL_SERVICE_SECRET', 'DATABASE_URL', 'GROQ_API_KEY']) {
      expect(loadOperatorPolicy({ ...env, [apiKeyEnv]: 'withheld-fixture',
        NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([{ ...project, apiKeyEnv }]) }).providerEnabled).toBe(false);
    }
  });
  it('loads the approved bounded policy without per-constant ENV declarations', () => {
    const policy = loadOperatorPolicy(compactEnv());
    expect(policy).toMatchObject({ enabled: true, providerEnabled: true, allowApply: true,
      maxCalls: 8, maxTools: 12, maxSlots: 2, maxActorTasks: 1,
      taskTtlMs: 86400000, workingTtlMs: 604800000, metadataTtlMs: 2592000000,
      provider: { id: 'gemini', model: 'gemini-3.8-flash', maxProtocolBytes: 48000 },
    });
    expect(loadOperatorBudgetConfig(policy)).toMatchObject({ maxTaskUsdMicros: 1000000n,
      maxActorDailyUsdMicros: 1000000n, maxGlobalDailyUsdMicros: 20000000n });
  });

  it.each(['NEXEDU_OPERATOR_ENABLED', 'NEXEDU_OPERATOR_APPROVED_POLICY',
    'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED'])
    ('does not grant provider operation without %s', key => {
      expect(loadOperatorPolicy({ ...compactEnv(), [key]: undefined }).providerEnabled).toBe(false);
    });

  it('enables approved Gemini without a fixed actor list', () => {
    const policy = loadOperatorPolicy({ ...publicCatalogEnv(), NEXEDU_OPERATOR_ALLOWED_ACTORS: undefined });
    expect(policy)
      .toMatchObject({ enabled: true, providerEnabled: true, allowedActors: [] });
    expect(operatorActorAllowed(policy, 'new-verified-learner')).toBe(true);
    expect(operatorActorAllowed({ ...policy, providerEnabled: false }, 'new-verified-learner')).toBe(false);
    expect(operatorActorAllowed({ ...policy, allowedActors: ['new-verified-learner'], evaluationProfile: { mode: 'AI_WORKFLOW', batchId: 'bounded',
      batchStartDay: new Date(), profileVersion: policy.profileVersion, allowedActors: ['fixture-only'] } }, 'new-verified-learner')).toBe(false);
  });

  it('does not ignore retired revoked approvals or silently switch to a fixture batch', () => {
    for (const override of [{ NEXEDU_OPERATOR_STORAGE_APPROVED: 'false' },
      { NEXEDU_OPERATOR_EVAL_MODE: 'DETERMINISTIC' }, { NEXEDU_OPERATOR_MAX_CALLS: '999' }]) {
      expect(loadOperatorPolicy({ ...compactEnv(), ...override }).enabled).toBe(false);
    }
  });

  it('never treats an old consent profile label as the new policy approval', () => {
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_APPROVED_POLICY: undefined,
      NEXEDU_OPERATOR_PROFILE_VERSION: 'part2-gemini-free-v1' }).enabled).toBe(false);
  });
});

describe('loadOperatorPolicy', () => {
  it('keeps admissions, provider calls and apply off by default or outside development', () => {
    expect(loadOperatorPolicy({})).toMatchObject({ enabled: false, providerEnabled: false, allowApply: false });
    expect(loadOperatorPolicy({ ...compactEnv(), NODE_ENV: 'production' }))
      .toMatchObject({ enabled: false, providerEnabled: false, allowApply: false });
  });

  it('keeps read/recovery limits when disabled and separates apply from inference approval', () => {
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_ENABLED: 'false' }))
      .toMatchObject({ enabled: false, providerEnabled: false, metadataTtlMs: 2592000000 });
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_ALLOW_APPLY: 'false' }))
      .toMatchObject({ enabled: true, providerEnabled: true, allowApply: false });
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false' }))
      .toMatchObject({ enabled: true, providerEnabled: false, allowApply: true });
  });

  it.each(['CAPACITY_APPROVED', 'STORAGE_APPROVED', 'CONFIRMATION_APPROVED', 'MODEL',
    'MANIFEST_IDS', 'MAX_CALLS', 'MAX_OUTPUT_TOKENS', 'INPUT_TOKEN_BOUND_VERSION', 'TERMS_VERSION',
    'INPUT_USD_PER_1M_TOKENS', 'GLOBAL_DAILY_BUDGET_USD_MICROS', 'API_KEY', 'EVAL_MODE'])
    ('rejects the retired %s setting instead of silently ignoring its old gate', suffix => {
      const policy = loadOperatorPolicy({ ...compactEnv(), ['NEXEDU_OPERATOR_' + suffix]: 'false' });
      expect(policy).toMatchObject({ enabled: false, providerEnabled: false, allowApply: false });
    });

  it('requires the exact approved profile', () => {
    for (const override of [{ NEXEDU_OPERATOR_APPROVED_POLICY: 'unreviewed-policy' }]) {
      expect(loadOperatorPolicy({ ...compactEnv(), ...override }).enabled).toBe(false);
    }
  });

  it('keeps reservation validation and versioned terms in code', () => {
    const policy = loadOperatorPolicy(compactEnv());
    expect(policy.provider).toMatchObject({ termsVersion: 'gemini-terms-v1',
      inputTokenBoundVersion: 'gemini-count-tokens-v1', maxInputTokens: 1000000 });
    expect(policy.budget).toMatchObject({ freeTierOnly: false, inputMicrosPerMillion: '1000', outputMicrosPerMillion: '1000' });
    expect(loadOperatorBudgetConfig({ ...policy, budget: { ...policy.budget, maxTaskUsdMicros: '1' } })).toBeUndefined();
    expect(loadOperatorBudgetConfig({ ...policy, providerEnabled: false })).toBeUndefined();
    expect(loadOperatorBudgetConfig(loadOperatorPolicy({}))).toBeUndefined();
  });

  it('assigns the advanced model to Operator without changing consent/security gates', () => {
    expect(loadOperatorPolicy(compactEnv()).provider.model).toBe('gemini-3.8-flash');
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false' }).providerEnabled).toBe(false);
  });

  it('selects the separately approved public Goal/Catalog profile and binds its consent fingerprint', () => {
    const advanced = loadOperatorPolicy(compactEnv());
    const publicCatalog = loadOperatorPolicy(publicCatalogEnv());
    expect(publicCatalog).toMatchObject({ enabled: true, providerEnabled: true,
      maxCalls: advanced.maxCalls, maxTools: advanced.maxTools, maxSlots: advanced.maxSlots,
      provider: { model: 'gemini-3.5-flash-lite' },
    });
    expect(publicCatalog.profileVersion).not.toBe(advanced.profileVersion);
    expect(publicCatalog.profileVersion.length).toBeLessThanOrEqual(60);
    expect(publicCatalog.provider.profileVersion).toBe(publicCatalog.profileVersion);
    expect(publicCatalog.provider.termsVersion).not.toBe(advanced.provider.termsVersion);
    expect(loadOperatorPolicy({ ...publicCatalogEnv(), NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'false' }).providerEnabled)
      .toBe(false);
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_APPROVED_POLICY: undefined }).providerEnabled).toBe(false);
  });

  it('loads a sanitized, consent-bound Gemini project route only from fully qualified free projects', () => {
    const project = (projectId: string, apiKeyEnv: string) => ({ projectId, apiKeyEnv, enabled: true, verified: true,
      authorized: true, freeTier: true, modelLimits: {
        'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
        'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
        'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
      } });
    const projects = [project('project-a', 'GEMINI_API_KEY'), project('project-b', 'GEMINI_API_KEY_2'), project('project-c', 'GEMINI_API_KEY_3')];
    const env = { ...compactEnv(),
      GEMINI_API_KEY: 'secret-a', GEMINI_API_KEY_2: 'secret-b', GEMINI_API_KEY_3: 'secret-c',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects) };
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
    expect(loadOperatorPolicy({ ...env, GEMINI_API_KEY: 'rotated-secret' }).geminiRoute?.fingerprint).not.toBe(route?.fingerprint);
    expect(loadOperatorPolicy({ ...env, GEMINI_API_KEY: 'rotated-secret' }).profileVersion).not.toBe(policy.profileVersion);
    expect(loadOperatorPolicy({ ...env, NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([project('project-a', 'GEMINI_API_KEY')]) })
      .geminiRoute?.fingerprint).not.toBe(route?.fingerprint);
    const oneUnverified = loadOperatorPolicy({ ...env, NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects.map((item, i) => i === 0
      ? { ...item, verified: false } : item)) }).geminiRoute;
    expect(oneUnverified?.enabled).toBe(true);
    expect(oneUnverified?.capabilities.projectCount).toBe(2);
  });

  it('accepts Google project numbers without weakening unique project identity checks', () => {
    const env = compactEnv();
    const primary = JSON.parse(env.NEXEDU_GEMINI_PROJECTS_JSON)[0];
    const routeFor = (ids: string[]) => loadOperatorPolicy({ ...env, GEMINI_API_KEY_2: 'second-fixture-key',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(ids.map((projectId, i) => ({ ...primary, projectId,
        apiKeyEnv: i === 0 ? 'GEMINI_API_KEY' : 'GEMINI_API_KEY_2' }))) });
    expect(routeFor(['505456473201', '415316540602']).geminiRoute?.projects).toHaveLength(2);
    expect(routeFor(['505456473201', '505456473201']).providerEnabled).toBe(false);
    for (const invalid of ['0', '000000000000', 'projects/505456473201', '505456473201/other']) {
      expect(routeFor([invalid]).providerEnabled).toBe(false);
    }
  });

  it('inherits shared quotas and keeps an unkeyed pending project outside the active route and consent fingerprint', () => {
    const active = { projectId: 'project-a', apiKeyEnv: 'GEMINI_API_KEY', enabled: true, verified: true, authorized: true, freeTier: true };
    const pending = { projectId: 'project-b', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: false, verified: false, authorized: false, freeTier: false };
    const policyFor = (projects: unknown[], extra = {}) => loadOperatorPolicy({ ...compactEnv(), ...extra,
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects) });
    const single = policyFor([active]);
    expect(single.providerEnabled).toBe(true);
    const staged = policyFor([active, pending]);
    expect(staged.geminiRoute?.projects).toHaveLength(1);
    expect(staged.profileVersion).toBe(single.profileVersion);
    expect(policyFor([active, pending], { GEMINI_API_KEY_2: 'second-fixture-key' }).profileVersion).toBe(single.profileVersion);
    const quotas = staged.geminiRoute!.projects[0].modelLimits;
    expect(quotas['gemini-3.5-flash-lite']).toEqual({ rpm: 15, tpm: 250000, rpd: 500 });
    expect(quotas['gemini-3.8-flash']).toEqual({ rpm: 5, tpm: 250000, rpd: 20 });
    const inflated = Object.fromEntries(Object.keys(quotas).map(model => [model, { rpm: 9999, tpm: 9999999, rpd: 99999 }]));
    expect(policyFor([{ ...active, modelLimits: inflated }]).geminiRoute!.projects[0].modelLimits).toEqual(quotas);
    expect(policyFor([{ ...active, modelLimits: quotas }]).profileVersion).toBe(single.profileVersion);
    for (const approvals of [{ enabled: true }, { verified: true }, { authorized: true }, { freeTier: true }]) {
      expect(policyFor([active, { ...pending, ...approvals }], { GEMINI_API_KEY_2: 'second-fixture-key' }).geminiRoute?.projects).toHaveLength(1);
    }
    const approved = { ...pending, enabled: true, verified: true, authorized: true, freeTier: true };
    expect(policyFor([active, approved]).providerEnabled).toBe(false);
    const enabled = policyFor([active, approved], { GEMINI_API_KEY_2: 'second-fixture-key' });
    expect(enabled.geminiRoute?.projects).toHaveLength(2);
    expect(enabled.geminiRoute!.projects[1].modelLimits).toEqual(quotas);
    expect(policyFor([active, { ...pending, projectId: active.projectId }]).providerEnabled).toBe(false);
    expect(policyFor([active, { ...pending, apiKeyEnv: active.apiKeyEnv }]).providerEnabled).toBe(false);
    expect(policyFor([active, pending], { GEMINI_API_KEY_2: 'test-key' }).providerEnabled).toBe(false);
  });

  it('keeps Gemini routing off for missing keys, duplicate projects or duplicate key references', () => {
    const project = (projectId: string, apiKeyEnv: string) => ({ projectId, apiKeyEnv, enabled: true, verified: true,
      authorized: true, freeTier: true, modelLimits: {
        'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
        'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
        'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
      } });
    const a = project('project-a', 'GEMINI_API_KEY');
    const b = project('project-b', 'GEMINI_API_KEY_2');
    const policyFor = (projects: unknown[], extra: Record<string, string> = {}) => loadOperatorPolicy({ ...compactEnv(),
      GEMINI_API_KEY: 'secret-a', GEMINI_API_KEY_2: 'secret-b', ...extra,
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects) });

    expect(policyFor([a]).geminiRoute?.enabled).toBe(true);
    expect(policyFor([a], { GEMINI_API_KEY: '' }).geminiRoute?.enabled).toBe(false);
    expect(policyFor([a, { ...b, projectId: 'PROJECT-A' }]).geminiRoute?.enabled).toBe(false);
    expect(policyFor([a, { ...b, apiKeyEnv: 'GEMINI_API_KEY' }]).geminiRoute?.enabled).toBe(false);
    expect(loadOperatorPolicy({ ...compactEnv(), NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON: JSON.stringify([a]) }).geminiRoute?.enabled).toBe(false);
    expect(policyFor([a], { NEXEDU_OPERATOR_MODEL: 'gemini-3.1-flash-lite' }).geminiRoute?.enabled).toBe(false);
  });
});
