import { createHash } from 'node:crypto';
import { AI_POLICY, invalidAiEnvironmentKeys } from '../ai/ai-policy.js';

export type OperatorPolicy = {
  enabled: boolean;
  providerEnabled: boolean;
  allowApply: boolean;
  version: string;
  manifestVersion: string;
  profileVersion: string;
  allowedActors: string[];
  maxLiveTasks: number;
  maxActorTasks: number;
  maxSlots: number;
  taskTtlMs: number;
  workingTtlMs: number;
  metadataTtlMs: number;
  maxCalls: number;
  maxTools: number;
  maxActiveMs: number;
  leaseMs: number;
  fixtureTextHashes?: string[];
  geminiRoute?: GeminiRouteConfig;
  evaluationProfile?: { mode: 'DETERMINISTIC' | 'AI_WORKFLOW'; batchId: string; batchStartDay: Date; profileVersion: string; allowedActors: string[] };
  provider: {
    id: 'groq' | 'gemini' | 'disabled';
    apiKey: string;
    model: string;
    profileVersion: string;
    termsVersion: string;
    disclosure: string;
    inputTokenBoundVersion: string;
    maxInputTokens: number | null;
    maxProtocolBytes: number | null;
    maxOutputTokens: number | null;
  };
  budget: {
    freeTierOnly?: boolean;
    pricingVersion: string;
    inputMicrosPerMillion: string | null;
    outputMicrosPerMillion: string | null;
    maxTaskUsdMicros: string | null;
    maxActorDailyUsdMicros: string | null;
    maxGlobalDailyUsdMicros: string | null;
    maxBatchUsdMicros: string | null;
    reservationTtlMs: number | null;
  };
};

export type GeminiRouteModel = typeof AI_POLICY.geminiModels[number];
export type GeminiModelQuota = { rpm: number; tpm: number; rpd: number };
export type GeminiProjectProfile = {
  projectId: string;
  displayName?: string;
  apiKeyEnv: string;
  keyFingerprint: string;
  enabled: boolean;
  verified: boolean;
  authorized: boolean;
  freeTier: boolean;
  modelLimits: Record<GeminiRouteModel, GeminiModelQuota>;
};
export type GeminiRouteConfig = {
  enabled: boolean;
  chain: GeminiRouteModel[];
  projects: GeminiProjectProfile[];
  fingerprint: string | null;
  capabilities: { provider: 'gemini' | 'disabled'; enabled: boolean; chain: GeminiRouteModel[]; projectCount: number };
};

export type OperatorBudgetConfig = {
  enabled: true;
  freeTierOnly?: boolean;
  profileVersion: string;
  pricingVersion: string;
  maxInputTokens: number;
  maxOutputTokens: number;
  inputMicrosPerMillion: bigint;
  outputMicrosPerMillion: bigint;
  maxTaskUsdMicros: bigint;
  maxActorDailyUsdMicros: bigint;
  maxGlobalDailyUsdMicros: bigint;
  maxBatchUsdMicros: bigint;
  reservationTtlMs: number;
  maxCalls: number;
};

type Env = Record<string, string | undefined>;
const GEMINI_ROUTE_CHAIN: GeminiRouteConfig['chain'] = [...AI_POLICY.geminiModels];

export function fingerprintGeminiApiKey(value: string): string {
  return createHash('sha256').update(value.trim()).digest('hex');
}

function isGeminiModelQuota(value: unknown): value is GeminiModelQuota {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && ['rpm', 'tpm', 'rpd'].every((key) => Number.isSafeInteger((value as Record<string, unknown>)[key])
      && ((value as Record<string, number>)[key] > 0));
}

function loadGeminiRoute(env: Env): GeminiRouteConfig | undefined {
  const raw = required(env, 'NEXEDU_GEMINI_PROJECTS_JSON');
  if (!raw) return undefined;
  const disabled = (): GeminiRouteConfig => ({ enabled: false, chain: [...GEMINI_ROUTE_CHAIN], projects: [], fingerprint: null,
    capabilities: { provider: 'disabled', enabled: false, chain: [...GEMINI_ROUTE_CHAIN], projectCount: 0 } });
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return disabled(); }
  if (!Array.isArray(parsed) || parsed.length === 0) return disabled();

  const projectIds = new Set<string>();
  const keyReferences = new Set<string>();
  const keyFingerprints = new Set<string>();
  const configuredProjects: GeminiProjectProfile[] = [];
  for (const value of parsed) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return disabled();
    const project = value as Record<string, unknown>;
    const projectId = typeof project.projectId === 'string' ? project.projectId.trim().toLowerCase() : '';
    const apiKeyEnv = typeof project.apiKeyEnv === 'string' ? project.apiKeyEnv.trim() : '';
    const apiKey = /^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(apiKeyEnv) ? required(env, apiKeyEnv) : '';
    const modelLimits = project.modelLimits === undefined ? AI_POLICY.geminiModelLimits : project.modelLimits;
    if (!/^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})$/u.test(projectId)
      || !/^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(apiKeyEnv) || keyReferences.has(apiKeyEnv)
      || project.enabled === true && !apiKey
      || projectIds.has(projectId) || typeof modelLimits !== 'object' || modelLimits === null || Array.isArray(modelLimits)
      || !GEMINI_ROUTE_CHAIN.every((model) => isGeminiModelQuota((modelLimits as Record<string, unknown>)[model]))
      || Object.keys(modelLimits).length !== GEMINI_ROUTE_CHAIN.length
      || !['enabled', 'verified', 'authorized', 'freeTier'].every((flag) => typeof project[flag] === 'boolean')
      || Object.keys(project).some((key) => !['projectId', 'displayName', 'apiKeyEnv', 'enabled', 'verified', 'authorized', 'freeTier', 'modelLimits'].includes(key))
      || project.displayName !== undefined && (typeof project.displayName !== 'string' || !project.displayName.trim())) return disabled();
    projectIds.add(projectId);
    keyReferences.add(apiKeyEnv);
    const keyFingerprint = apiKey ? fingerprintGeminiApiKey(apiKey) : '';
    if (keyFingerprint && keyFingerprints.has(keyFingerprint)) return disabled();
    if (keyFingerprint) keyFingerprints.add(keyFingerprint);
    // Pending projects neither dispatch nor change the active consent/route fingerprint.
    if (!project.enabled || !project.verified || !project.authorized || !project.freeTier) continue;
    configuredProjects.push({
      projectId,
      ...(typeof project.displayName === 'string' ? { displayName: project.displayName.trim() } : {}),
      apiKeyEnv,
      keyFingerprint,
      enabled: project.enabled as boolean,
      verified: project.verified as boolean,
      authorized: project.authorized as boolean,
      freeTier: project.freeTier as boolean,
      modelLimits: Object.fromEntries(GEMINI_ROUTE_CHAIN.map(model => {
        const limits = (modelLimits as Record<string, GeminiModelQuota>)[model];
        const shared = AI_POLICY.geminiModelLimits[model];
        return [model, { rpm: Math.min(shared.rpm, limits.rpm), tpm: Math.min(shared.tpm, limits.tpm), rpd: Math.min(shared.rpd, limits.rpd) }];
      })) as Record<GeminiRouteModel, GeminiModelQuota>,
    });
  }

  const canonicalProjects = [...configuredProjects].sort((a, b) => a.projectId.localeCompare(b.projectId));
  const fingerprint = createHash('sha256').update(JSON.stringify({ chain: GEMINI_ROUTE_CHAIN, projects: canonicalProjects })).digest('hex');
  const eligibleProjects = configuredProjects.filter((project) => project.enabled && project.verified && project.authorized && project.freeTier);
  const approval = required(env, 'NEXEDU_OPERATOR_APPROVED_POLICY');
  const enabled = eligibleProjects.length > 0 && required(env, 'NODE_ENV') === 'development'
    && required(env, 'NEXEDU_OPERATOR_ENABLED') === 'true' && required(env, 'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED') === 'true'
    && [AI_POLICY.operator.approvalVersion, AI_POLICY.operator.publicGoalCatalog.approvalVersion].some(value => value === approval)
    && !invalidAiEnvironmentKeys(env).some(key => key.startsWith('NEXEDU_OPERATOR_'));
  return { enabled, chain: [...GEMINI_ROUTE_CHAIN], projects: eligibleProjects, fingerprint,
    capabilities: { provider: enabled ? 'gemini' : 'disabled', enabled, chain: [...GEMINI_ROUTE_CHAIN], projectCount: eligibleProjects.length } };
}

function required(env: Env, name: string): string {
  return env[name]?.trim() ?? '';
}

function list(env: Env, name: string): string[] {
  const raw = required(env, name);
  if (!raw) return [];
  const items = raw.split(',').map((value) => value.trim());
  return items.every(Boolean) ? [...new Set(items)] : [];
}

export function loadOperatorPolicy(env: Env = process.env): OperatorPolicy {
  const { approvalVersion, publicGoalCatalog, ...fixed } = AI_POLICY.operator;
  const selectedPublicProfile = required(env, 'NEXEDU_OPERATOR_APPROVED_POLICY') === publicGoalCatalog.approvalVersion
    ? publicGoalCatalog : undefined;
  const geminiRoute = loadGeminiRoute(env);
  const allowedActors = list(env, 'NEXEDU_OPERATOR_ALLOWED_ACTORS');
  const enabled = required(env, 'NODE_ENV') === 'development'
    && required(env, 'NEXEDU_OPERATOR_ENABLED') === 'true'
    && [approvalVersion, publicGoalCatalog.approvalVersion].some(value => value === required(env, 'NEXEDU_OPERATOR_APPROVED_POLICY'))
    && !invalidAiEnvironmentKeys(env).some(key => key.startsWith('NEXEDU_OPERATOR_'))
    && allowedActors.length > 0;
  const providerEnabled = enabled && geminiRoute?.enabled === true;
  const provider: OperatorPolicy['provider'] = {
    ...fixed.provider,
    ...(selectedPublicProfile?.provider ?? {}),
    id: providerEnabled ? 'gemini' : 'disabled',
    apiKey: providerEnabled ? required(env, geminiRoute.projects[0]?.apiKeyEnv ?? '') : '',
  };
  const selectedProfileVersion = selectedPublicProfile?.profileVersion ?? fixed.profileVersion;
  const budget = { ...fixed.budget };
  const policy: OperatorPolicy = {
    ...fixed, enabled, providerEnabled,
    allowApply: enabled && required(env, 'NEXEDU_OPERATOR_ALLOW_APPLY') === 'true',
    allowedActors, provider, budget,
    ...(geminiRoute ? { geminiRoute } : {}),
  };
  if (!loadOperatorBudgetConfig(policy)) { policy.providerEnabled = false; provider.id = 'disabled'; }
  if (policy.providerEnabled) {
    // Preserve the advanced binding while attaching the new profile's approval and scope.
    const bindingPayload = { id: provider.id, model: provider.model,
      terms: provider.termsVersion, disclosure: provider.disclosure, bound: provider.inputTokenBoundVersion,
      input: provider.maxInputTokens, output: provider.maxOutputTokens, protocolBytes: provider.maxProtocolBytes, budget,
      ...(geminiRoute ? { geminiRouteFingerprint: geminiRoute.fingerprint } : {}),
      ...(selectedPublicProfile ? { approval: selectedPublicProfile.approvalVersion, policy: selectedPublicProfile.policyVersion,
        purpose: selectedPublicProfile.purpose, operatorVersion: fixed.version, manifestVersion: fixed.manifestVersion } : {}) };
    const binding = createHash('sha256').update(JSON.stringify(bindingPayload)).digest('hex').slice(0, 32);
    policy.profileVersion = selectedProfileVersion + '@' + binding;
    provider.profileVersion = policy.profileVersion;
  }
  return policy;
}

export function loadOperatorBudgetConfig(policy: OperatorPolicy): OperatorBudgetConfig | undefined {
  const { budget } = policy;
  if (!policy.providerEnabled || !budget.inputMicrosPerMillion || !budget.outputMicrosPerMillion
    || !budget.maxTaskUsdMicros || !budget.maxActorDailyUsdMicros || !budget.maxGlobalDailyUsdMicros
    || !budget.maxBatchUsdMicros || !budget.reservationTtlMs || !budget.pricingVersion
    || !policy.provider.maxInputTokens || !policy.provider.maxProtocolBytes || !policy.provider.maxOutputTokens || !policy.maxCalls) return undefined;
  const worstCaseAttemptMicros = (BigInt(policy.provider.maxInputTokens) * BigInt(budget.inputMicrosPerMillion) + 999_999n) / 1_000_000n
    + (BigInt(policy.provider.maxOutputTokens) * BigInt(budget.outputMicrosPerMillion) + 999_999n) / 1_000_000n;
  if (BigInt(budget.maxTaskUsdMicros) < BigInt(policy.maxCalls) * worstCaseAttemptMicros) return undefined;
  return {
    enabled: true,
    freeTierOnly: budget.freeTierOnly,
    profileVersion: policy.provider.profileVersion,
    pricingVersion: budget.pricingVersion,
    maxInputTokens: policy.provider.maxInputTokens,
    maxOutputTokens: policy.provider.maxOutputTokens,
    inputMicrosPerMillion: BigInt(budget.inputMicrosPerMillion),
    outputMicrosPerMillion: BigInt(budget.outputMicrosPerMillion),
    maxTaskUsdMicros: BigInt(budget.maxTaskUsdMicros),
    maxActorDailyUsdMicros: BigInt(budget.maxActorDailyUsdMicros),
    maxGlobalDailyUsdMicros: BigInt(budget.maxGlobalDailyUsdMicros),
    maxBatchUsdMicros: BigInt(budget.maxBatchUsdMicros),
    reservationTtlMs: budget.reservationTtlMs,
    maxCalls: policy.maxCalls,
  };
}
