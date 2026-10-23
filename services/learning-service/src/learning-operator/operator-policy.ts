import { createHash } from 'node:crypto';

export type OperatorPolicy = {
  enabled: boolean;
  providerEnabled: boolean;
  allowApply: boolean;
  version: string;
  manifestVersion: string;
  profileVersion: string;
  manifestIds: string[];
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

export type GeminiRouteModel = 'gemini-3.5-flash-lite' | 'gemini-3.1-flash-lite' | 'gemini-3.8-flash';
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
  chain: [GeminiRouteModel, GeminiRouteModel, GeminiRouteModel];
  projects: GeminiProjectProfile[];
  fingerprint: string | null;
  capabilities: { provider: 'gemini' | 'disabled'; enabled: boolean; chain: [GeminiRouteModel, GeminiRouteModel, GeminiRouteModel]; projectCount: number };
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
const GEMINI_ROUTE_CHAIN: GeminiRouteConfig['chain'] = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];

export function fingerprintGeminiApiKey(value: string): string {
  return createHash('sha256').update(value.trim()).digest('hex');
}

function isGeminiModelQuota(value: unknown): value is GeminiModelQuota {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && ['rpm', 'tpm', 'rpd'].every((key) => Number.isSafeInteger((value as Record<string, unknown>)[key])
      && ((value as Record<string, number>)[key] > 0));
}

function loadGeminiRoute(env: Env): GeminiRouteConfig | undefined {
  const raw = required(env, 'NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON');
  if (!raw) return undefined;
  const disabled = (): GeminiRouteConfig => ({ enabled: false, chain: [...GEMINI_ROUTE_CHAIN], projects: [], fingerprint: null,
    capabilities: { provider: 'disabled', enabled: false, chain: [...GEMINI_ROUTE_CHAIN], projectCount: 0 } });
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return disabled(); }
  if (!Array.isArray(parsed) || parsed.length === 0) return disabled();

  const projectIds = new Set<string>();
  const keyFingerprints = new Set<string>();
  const configuredProjects: GeminiProjectProfile[] = [];
  for (const value of parsed) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return disabled();
    const project = value as Record<string, unknown>;
    const projectId = typeof project.projectId === 'string' ? project.projectId.trim().toLowerCase() : '';
    const apiKeyEnv = typeof project.apiKeyEnv === 'string' ? project.apiKeyEnv.trim() : '';
    const apiKey = apiKeyEnv && /^[A-Z_][A-Z0-9_]*$/u.test(apiKeyEnv) ? required(env, apiKeyEnv) : '';
    const modelLimits = project.modelLimits;
    if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/u.test(projectId) || !apiKey
      || projectIds.has(projectId) || typeof modelLimits !== 'object' || modelLimits === null || Array.isArray(modelLimits)
      || !GEMINI_ROUTE_CHAIN.every((model) => isGeminiModelQuota((modelLimits as Record<string, unknown>)[model]))
      || Object.keys(modelLimits).length !== GEMINI_ROUTE_CHAIN.length
      || !['enabled', 'verified', 'authorized', 'freeTier'].every((flag) => typeof project[flag] === 'boolean')
      || Object.keys(project).some((key) => !['projectId', 'displayName', 'apiKeyEnv', 'enabled', 'verified', 'authorized', 'freeTier', 'modelLimits'].includes(key))
      || project.displayName !== undefined && (typeof project.displayName !== 'string' || !project.displayName.trim())) return disabled();
    const keyFingerprint = fingerprintGeminiApiKey(apiKey);
    if (keyFingerprints.has(keyFingerprint)) return disabled();
    projectIds.add(projectId);
    keyFingerprints.add(keyFingerprint);
    configuredProjects.push({
      projectId,
      ...(typeof project.displayName === 'string' ? { displayName: project.displayName.trim() } : {}),
      apiKeyEnv,
      keyFingerprint,
      enabled: project.enabled as boolean,
      verified: project.verified as boolean,
      authorized: project.authorized as boolean,
      freeTier: project.freeTier as boolean,
      modelLimits: Object.fromEntries(GEMINI_ROUTE_CHAIN.map((model) => [model,
        { ...(modelLimits as Record<string, GeminiModelQuota>)[model] }])) as Record<GeminiRouteModel, GeminiModelQuota>,
    });
  }

  const canonicalProjects = [...configuredProjects].sort((a, b) => a.projectId.localeCompare(b.projectId));
  const fingerprint = createHash('sha256').update(JSON.stringify({ chain: GEMINI_ROUTE_CHAIN, projects: canonicalProjects })).digest('hex');
  const eligibleProjects = configuredProjects.filter((project) => project.enabled && project.verified && project.authorized && project.freeTier);
  const enabled = eligibleProjects.length > 0 && required(env, 'NODE_ENV') === 'development'
    && required(env, 'NEXEDU_OPERATOR_ENABLED') === 'true' && required(env, 'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED') === 'true'
    && required(env, 'NEXEDU_OPERATOR_PROVIDER') === 'gemini' && required(env, 'NEXEDU_OPERATOR_MODEL') === GEMINI_ROUTE_CHAIN[0];
  return { enabled, chain: [...GEMINI_ROUTE_CHAIN], projects: eligibleProjects, fingerprint,
    capabilities: { provider: enabled ? 'gemini' : 'disabled', enabled, chain: [...GEMINI_ROUTE_CHAIN], projectCount: eligibleProjects.length } };
}

function required(env: Env, name: string): string {
  return env[name]?.trim() ?? '';
}

function positiveInteger(env: Env, name: string): number | null {
  const value = required(env, name);
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function positiveMicrosPerMillion(env: Env, name: string, allowZero = false): string | null {
  const value = required(env, name);
  const match = /^(\d+)(?:\.(\d{1,6}))?$/u.exec(value);
  if (!match) return null;
  const micros = BigInt(match[1]!) * 1_000_000n + BigInt((match[2] ?? '').padEnd(6, '0') || '0');
  return micros > 0n || allowZero && micros === 0n ? micros.toString() : null;
}

function positiveMicros(env: Env, name: string): string | null {
  const value = required(env, name);
  return /^\d+$/u.test(value) && BigInt(value) > 0n ? BigInt(value).toString() : null;
}

function atMost(value: number | null, maximum: number): boolean {
  return value !== null && value <= maximum;
}

function list(env: Env, name: string): string[] {
  const raw = required(env, name);
  if (!raw) return [];
  const items = raw.split(',').map((value) => value.trim());
  return items.every(Boolean) ? [...new Set(items)] : [];
}

export function loadOperatorPolicy(env: Env = process.env): OperatorPolicy {
  const geminiRoute = loadGeminiRoute(env);
  const manifestIds = list(env, 'NEXEDU_OPERATOR_MANIFEST_IDS');
  const allowedActors = list(env, 'NEXEDU_OPERATOR_ALLOWED_ACTORS');
  const maxLiveTasks = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_LIVE_TASKS');
  const maxActorTasks = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_ACTOR_TASKS');
  const maxSlots = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_SLOTS');
  const taskTtlMs = positiveInteger(env, 'NEXEDU_OPERATOR_TASK_TTL_MS');
  const workingTtlMs = positiveInteger(env, 'NEXEDU_OPERATOR_WORKING_TTL_MS');
  const metadataTtlMs = positiveInteger(env, 'NEXEDU_OPERATOR_METADATA_TTL_MS');
  const maxCalls = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_CALLS');
  const maxTools = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_TOOLS');
  const maxActiveMs = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_ACTIVE_MS');
  const leaseMs = positiveInteger(env, 'NEXEDU_OPERATOR_LEASE_MS');
  const maxInputTokens = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_INPUT_TOKENS');
  const maxProtocolBytes = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_PROTOCOL_BYTES');
  const maxOutputTokens = positiveInteger(env, 'NEXEDU_OPERATOR_MAX_OUTPUT_TOKENS');
  const freeTierOnly = required(env, 'NEXEDU_OPERATOR_FREE_TIER_ONLY') === 'true'
    && required(env, 'NEXEDU_OPERATOR_FIXTURE_INPUTS_ONLY') === 'true';
  const fixtureTextHashes = list(env, 'NEXEDU_OPERATOR_FIXTURE_TEXT_HASHES').filter(hash => /^[a-f0-9]{64}$/u.test(hash));
  const budget = {
    freeTierOnly,
    pricingVersion: required(env, 'NEXEDU_OPERATOR_PRICING_VERSION'),
    inputMicrosPerMillion: positiveMicrosPerMillion(env, 'NEXEDU_OPERATOR_INPUT_USD_PER_1M_TOKENS', freeTierOnly),
    outputMicrosPerMillion: positiveMicrosPerMillion(env, 'NEXEDU_OPERATOR_OUTPUT_USD_PER_1M_TOKENS', freeTierOnly),
    maxTaskUsdMicros: positiveMicros(env, 'NEXEDU_OPERATOR_TASK_BUDGET_USD_MICROS'),
    maxActorDailyUsdMicros: positiveMicros(env, 'NEXEDU_OPERATOR_ACTOR_DAILY_BUDGET_USD_MICROS'),
    maxGlobalDailyUsdMicros: positiveMicros(env, 'NEXEDU_OPERATOR_GLOBAL_DAILY_BUDGET_USD_MICROS'),
    maxBatchUsdMicros: positiveMicros(env, 'NEXEDU_OPERATOR_EVAL_BATCH_BUDGET_USD_MICROS'),
    reservationTtlMs: positiveInteger(env, 'NEXEDU_OPERATOR_RESERVATION_TTL_MS'),
  };
  const version = required(env, 'NEXEDU_OPERATOR_VERSION');
  const manifestVersion = required(env, 'NEXEDU_OPERATOR_MANIFEST_VERSION');
  const profileVersion = required(env, 'NEXEDU_OPERATOR_PROFILE_VERSION');
  const evalMode = required(env, 'NEXEDU_OPERATOR_EVAL_MODE');
  const evalDay = required(env, 'NEXEDU_OPERATOR_EVAL_BATCH_START_DAY');
  const evalActors = list(env, 'NEXEDU_OPERATOR_EVAL_ACTORS');
  const evaluationProfile = ['DETERMINISTIC', 'AI_WORKFLOW'].includes(evalMode)
    && required(env, 'NEXEDU_OPERATOR_EVAL_APPROVED') === 'true'
    && required(env, 'NEXEDU_OPERATOR_EVAL_BATCH_ID') && /^\d{4}-\d{2}-\d{2}$/u.test(evalDay)
    && !Number.isNaN(Date.parse(evalDay)) && evalActors.length && evalActors.every(actor => allowedActors.includes(actor))
    ? { mode: evalMode as 'DETERMINISTIC' | 'AI_WORKFLOW', batchId: required(env, 'NEXEDU_OPERATOR_EVAL_BATCH_ID'),
      batchStartDay: new Date(`${evalDay}T00:00:00.000Z`), profileVersion, allowedActors: evalActors } : undefined;
  const enabled = (!evalMode || Boolean(evaluationProfile)) && required(env, 'NODE_ENV') === 'development'
    && required(env, 'NEXEDU_OPERATOR_ENABLED') === 'true'
    && Boolean(version && manifestVersion && profileVersion && manifestIds.length && allowedActors.length)
    && required(env, 'NEXEDU_OPERATOR_CAPACITY_APPROVED') === 'true'
    && required(env, 'NEXEDU_OPERATOR_STORAGE_APPROVED') === 'true'
    && required(env, 'NEXEDU_OPERATOR_CONFIRMATION_APPROVED') === 'true'
    && Boolean(maxLiveTasks && maxActorTasks && maxSlots && taskTtlMs && workingTtlMs && metadataTtlMs
      && maxCalls && maxTools && maxActiveMs && leaseMs)
    && atMost(maxLiveTasks, 20) && atMost(maxActorTasks, 1) && atMost(maxSlots, 2)
    && atMost(maxCalls, 8) && atMost(maxTools, 12) && atMost(maxActiveMs, 120_000) && atMost(leaseMs, 30_000)
    && atMost(taskTtlMs, 86_400_000) && atMost(workingTtlMs, 604_800_000) && atMost(metadataTtlMs, 2_592_000_000);

  const provider: OperatorPolicy['provider'] = {
    id: 'disabled',
    apiKey: geminiRoute?.enabled ? required(env, geminiRoute.projects[0]?.apiKeyEnv ?? '') : required(env, 'NEXEDU_OPERATOR_API_KEY'),
    model: required(env, 'NEXEDU_OPERATOR_MODEL'),
    profileVersion: required(env, 'NEXEDU_OPERATOR_PROFILE_VERSION'),
    termsVersion: required(env, 'NEXEDU_OPERATOR_TERMS_VERSION'),
    disclosure: required(env, 'NEXEDU_OPERATOR_DISCLOSURE'),
    inputTokenBoundVersion: required(env, 'NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION'),
    maxInputTokens,
    maxProtocolBytes,
    maxOutputTokens,
  };
  const providerId = required(env, 'NEXEDU_OPERATOR_PROVIDER');
  // Reserving the entire documented context window covers hidden chat-template tokens too.
  const qualifiedBound = providerId === 'groq'
    && ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'].includes(provider.model)
    && provider.inputTokenBoundVersion === 'groq-context-window-131072-v1' && maxInputTokens === 131_072
    || providerId === 'gemini' && ['gemini-2.5-flash', 'gemini-2.5-flash-lite', ...GEMINI_ROUTE_CHAIN].includes(provider.model)
      && provider.inputTokenBoundVersion === 'gemini-count-tokens-v1';
  const providerEnabled = enabled && (!geminiRoute || geminiRoute.enabled) && required(env, 'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED') === 'true'
    && (!freeTierOnly || fixtureTextHashes.length > 0)
    && Boolean(provider.apiKey && provider.termsVersion && provider.disclosure && qualifiedBound
      && maxInputTokens && maxProtocolBytes && atMost(maxOutputTokens, 2000));
  if (providerEnabled) provider.id = providerId as 'groq' | 'gemini';

  const policy: OperatorPolicy = {
    enabled,
    providerEnabled,
    allowApply: enabled && required(env, 'NEXEDU_OPERATOR_ALLOW_APPLY') === 'true',
    version,
    manifestVersion,
    profileVersion,
    manifestIds,
    allowedActors,
    maxLiveTasks: maxLiveTasks ?? 0,
    maxActorTasks: maxActorTasks ?? 0,
    maxSlots: maxSlots ?? 0,
    taskTtlMs: taskTtlMs ?? 0,
    workingTtlMs: workingTtlMs ?? 0,
    metadataTtlMs: metadataTtlMs ?? 0,
    maxCalls: maxCalls ?? 0,
    maxTools: maxTools ?? 0,
    maxActiveMs: maxActiveMs ?? 0,
    leaseMs: leaseMs ?? 0,
    ...(freeTierOnly ? { fixtureTextHashes } : {}),
    ...(geminiRoute ? { geminiRoute } : {}),
    evaluationProfile,
    provider,
    budget,
  };
  if (!loadOperatorBudgetConfig(policy)) { policy.providerEnabled = false; policy.provider.id = 'disabled'; }
  if (policy.providerEnabled) {
    // A model/terms/price change invalidates consent even if an operator forgets to bump the label.
    const binding = createHash('sha256').update(JSON.stringify({ id: provider.id, model: provider.model,
      terms: provider.termsVersion, disclosure: provider.disclosure, bound: provider.inputTokenBoundVersion,
      input: maxInputTokens, output: maxOutputTokens, protocolBytes: maxProtocolBytes, budget,
      ...(geminiRoute ? { geminiRouteFingerprint: geminiRoute.fingerprint } : {}) })).digest('hex').slice(0, 32);
    if (profileVersion.length > 60) { policy.providerEnabled = false; policy.provider.id = 'disabled'; }
    else {
      policy.profileVersion = `${profileVersion}@${binding}`;
      policy.provider.profileVersion = policy.profileVersion;
      if (policy.evaluationProfile) policy.evaluationProfile.profileVersion = policy.profileVersion;
    }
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
