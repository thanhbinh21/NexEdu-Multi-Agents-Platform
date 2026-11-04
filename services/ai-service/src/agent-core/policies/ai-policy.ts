import { createHash } from 'node:crypto';
import { COMPANION_BOUNDS, type AiCapability } from '@lms/types';

export const AI_POLICY = {
  geminiRoles: { primary: 'gemini-3.5-flash-lite', advanced: 'gemini-3.8-flash', lightweight: 'gemini-3.1-flash-lite' },
  geminiTasks: {
    companion: 'gemini-3.5-flash-lite', operator: 'gemini-3.8-flash',
    'creator-metadata': 'gemini-3.5-flash-lite', 'creator-metadata-titles': 'gemini-3.1-flash-lite',
    'career-intelligence': 'gemini-3.5-flash-lite',
  },
  geminiModelLimits: {
    'gemini-3.5-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 },
    'gemini-3.1-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 },
    'gemini-3.8-flash': { rpm: 5, tpm: 250_000, rpd: 20 },
  },
  geminiFunctionTimeoutMs: 90_000,
  generation: { timeoutMs: 30_000, careerTimeoutMs: 10_000, maxPromptBytes: 24_000, maxSchemaBytes: 16_000,
    maxOutputTokens: 2_000, maxCountResponseBytes: 16_000 },
  operator: {
    version: 'part2-development-fixture-v1', manifestVersion: 'part2-public-skills-v2', profileVersion: 'part2-gemini-free-v1',
    termsVersion: 'gemini-terms-v1', approvalVersion: 'operator-gemini-development-v1',
    publicGoalCatalog: { approvalVersion: 'operator-public-goal-catalog-gemini-3.5-flash-lite-development-v1',
      policyVersion: 'operator-public-goal-catalog-v1', purpose: 'PUBLIC_GOAL_CATALOG', profileVersion: 'part3-gemini35-free-v1',
      termsVersion: 'gemini-public-goal-catalog-terms-v1' },
    maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2, taskTtlMs: 86_400_000, workingTtlMs: 604_800_000,
    metadataTtlMs: 2_592_000_000, maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, leaseMs: 30_000,
    provider: { inputTokenBoundVersion: 'gemini-count-tokens-v1', termsVersion: 'gemini-terms-v1', maxInputTokens: 1_000_000, maxProtocolBytes: 48_000, maxOutputTokens: 2_000 },
    providerProfile: { model: 'gemini-3.5-flash-lite', profileVersion: 'part2-gemini-free-v1', termsVersion: 'gemini-terms-v1',
      disclosure: 'Reviewed learning goal context is sent to Google Gemini under free-tier zero-cost constraints. https://ai.google.dev/terms' },
    budget: { freeTierOnly: false, pricingVersion: 'gemini-free-tier-v1', inputMicrosPerMillion: '1000', outputMicrosPerMillion: '1000',
      maxTaskUsdMicros: '1000000', maxActorDailyUsdMicros: '1000000', maxGlobalDailyUsdMicros: '20000000', maxBatchUsdMicros: '15000000', reservationTtlMs: 30_000 },
  },
  companion: {
    approvalVersion: 'companion-general-v1', profileVersion: 'companion-general-live-dev-v1',
    termsVersion: 'companion-free-general-20261024-v1', policyVersion: 'student-public-general-free-v1', sourceUse: 'AUTHORIZED_CONTEXT',
    contextPolicy: { maxRefs: 3, lanes: { public: true, ownedRoadmap: true, enrolledLesson: true }, policyVersion: 'companion-context-authorized-v1' },
    practicePolicy: { maxQuestions: 5, modes: ['MCQ', 'SHORT_ANSWER'], generalEnabled: false, contextualEnabled: false, policyVersion: 'companion-practice-off-v1' },
    imagePolicy: { enabled: false, termsVersion: 'companion-image-purpose-off-v1', profileVersion: 'companion-image-profile-off-v1' },
    payloadRetentionDays: COMPANION_BOUNDS.payloadRetentionDays, metadataRetentionDays: COMPANION_BOUNDS.metadataRetentionDays,
  },
  career: { profileVersion: 'career-ai-gemini-free-v1', consentTermsVersion: 'career-gemini-free-reviewed-v1',
    disclosure: 'Nội dung đã được bạn rà soát sẽ được gửi tới Google Gemini Free để phân tích. Hãy xóa thông tin cá nhân hoặc nhạy cảm không cần thiết trước khi đồng ý; dữ liệu đã gửi không thể thu hồi.',
    reservedUsdMicros: 80_000n, actorDailyUsdMicros: 1_000_000n, globalDailyUsdMicros: 20_000_000n },
} as const;

export type GeminiModel = keyof typeof AI_POLICY.geminiModelLimits;
export type GeminiModelLimits = { rpm: number; tpm: number; rpd: number };
export type GeminiProject = {
  projectId: string;
  apiKeyEnv: string;
  apiKey: string;
  keyFingerprint: string;
  modelLimits: Record<GeminiModel, GeminiModelLimits>;
};
export type GeminiRoute = { projects: GeminiProject[]; fingerprint: string | null };
export type ProviderProfile = {
  capability: AiCapability;
  enabled: boolean;
  configured: boolean;
  provider: 'gemini' | 'disabled';
  model: string | null;
  projectId: string | null;
  apiKey: string | null;
  routeVersion: string | null;
  profileVersion: string;
  termsVersion: string;
  policyVersion: string;
  requiredScope: string;
  timeoutMs: number;
  maxPromptBytes: number;
  maxSchemaBytes: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  limits: GeminiModelLimits | null;
  pricing: { version: string; inputMicrosPerMillion: bigint; outputMicrosPerMillion: bigint; requestMicros: bigint;
    actorDailyUsdMicros: bigint; projectDailyUsdMicros: bigint; globalDailyUsdMicros: bigint };
  disclosure: string;
};

type Env = Record<string, string | undefined>;
type RuntimeOperatorPolicy = {
  version: string;
  enabled: boolean;
  allowApply: boolean;
  allowedActors: string[];
  providerEnabled: boolean;
  profileVersion: string;
  provider: Omit<typeof AI_POLICY.operator.provider, 'termsVersion'> & { model: string; profileVersion: string; termsVersion: string; disclosure: string; apiKey: string };
};
const models = Object.keys(AI_POLICY.geminiModelLimits) as GeminiModel[];
const candidateKeys = ['projectId', 'displayName', 'apiKeyEnv', 'enabled', 'verified', 'authorized', 'freeTier', 'modelLimits'];
const disabledProfile: Omit<ProviderProfile, 'capability' | 'requiredScope'> = {
  enabled: false, configured: false, provider: 'disabled', model: null, projectId: null, apiKey: null, routeVersion: null,
  profileVersion: 'draft-assistance-off-v1', termsVersion: 'draft-assistance-off-v1', policyVersion: 'draft-assistance-off-v1',
  timeoutMs: 30_000, maxPromptBytes: 0, maxSchemaBytes: 0, maxInputTokens: 0, maxOutputTokens: 0, limits: null,
  pricing: { version: 'disabled-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
    actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n }, disclosure: '',
};

const runtimeKeys = new Set([
  'NEXEDU_OPERATOR_ENABLED', 'NEXEDU_OPERATOR_ALLOW_APPLY', 'NEXEDU_OPERATOR_APPROVED_POLICY',
  'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED', 'NEXEDU_OPERATOR_ALLOWED_ACTORS',
  'NEXEDU_COMPANION_ENABLED', 'NEXEDU_COMPANION_PROVIDER', 'NEXEDU_COMPANION_APPROVED_POLICY',
  'NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED', 'NEXEDU_COMPANION_ALLOWED_ACTORS',
  'NEXEDU_COMPANION_GEMINI_PROJECT_ID', 'NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED',
]);

export function invalidAiEnvironmentKeys(env: Env): string[] {
  const invalid = Object.keys(env).filter((key) => env[key] !== undefined && /^NEXEDU_(OPERATOR|COMPANION)_/u.test(key) && !runtimeKeys.has(key));
  for (const key of runtimeKeys) {
    const value = env[key]?.trim();
    if (value && /(?:_ENABLED|_APPROVED|_ALLOW_APPLY)$/.test(key) && !['true', 'false'].includes(value)) invalid.push(key);
  }
  const operatorApproval = env.NEXEDU_OPERATOR_APPROVED_POLICY?.trim();
  const allowedOperatorApprovals: readonly string[] = [AI_POLICY.operator.approvalVersion, AI_POLICY.operator.publicGoalCatalog.approvalVersion];
  if (operatorApproval && !allowedOperatorApprovals.includes(operatorApproval)) {
    invalid.push('NEXEDU_OPERATOR_APPROVED_POLICY');
  }
  const companionApproval = env.NEXEDU_COMPANION_APPROVED_POLICY?.trim();
  if (companionApproval && companionApproval !== AI_POLICY.companion.approvalVersion) invalid.push('NEXEDU_COMPANION_APPROVED_POLICY');
  const provider = env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase();
  if (provider && !['disabled', 'gemini', 'scripted'].includes(provider)) invalid.push('NEXEDU_COMPANION_PROVIDER');
  if (env.COMPANION_APPROVED_SOURCE_USE_BASES !== undefined) {
    try {
      const bases: unknown = JSON.parse(env.COMPANION_APPROVED_SOURCE_USE_BASES);
      if (!Array.isArray(bases) || bases.length) invalid.push('COMPANION_APPROVED_SOURCE_USE_BASES');
    } catch { invalid.push('COMPANION_APPROVED_SOURCE_USE_BASES'); }
  }
  return [...new Set(invalid)].sort();
}

function positiveLimits(value: unknown): value is GeminiModelLimits {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && ['rpm', 'tpm', 'rpd'].every((key) => Number.isSafeInteger((value as Record<string, unknown>)[key])
      && ((value as Record<string, number>)[key] > 0));
}

function loadGeminiRoute(env: Env): GeminiRoute | undefined {
  const raw = env.NEXEDU_GEMINI_PROJECTS_JSON?.trim();
  if (!raw) return undefined;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return undefined; }
  if (!Array.isArray(parsed) || parsed.length === 0) return undefined;
  const projects: GeminiProject[] = [];
  const ids = new Set<string>();
  const refs = new Set<string>();
  const fingerprints = new Set<string>();
  for (const value of parsed) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
    const project = value as Record<string, unknown>;
    const projectId = typeof project.projectId === 'string' ? project.projectId.trim().toLowerCase() : '';
    const apiKeyEnv = typeof project.apiKeyEnv === 'string' ? project.apiKeyEnv.trim() : '';
    const apiKey = /^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(apiKeyEnv) ? env[apiKeyEnv]?.trim() ?? '' : '';
    const rawLimits = project.modelLimits ?? AI_POLICY.geminiModelLimits;
    if (!/^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})$/u.test(projectId)
      || !/^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(apiKeyEnv) || refs.has(apiKeyEnv) || ids.has(projectId)
      || project.enabled === true && !apiKey || typeof project.verified !== 'boolean' || typeof project.authorized !== 'boolean'
      || typeof project.freeTier !== 'boolean' || typeof project.enabled !== 'boolean'
      || Object.keys(project).some((key) => !candidateKeys.includes(key))
      || typeof rawLimits !== 'object' || rawLimits === null || Array.isArray(rawLimits)
      || !models.every((model) => positiveLimits((rawLimits as Record<string, unknown>)[model]))
      || Object.keys(rawLimits).length !== models.length) return undefined;
    ids.add(projectId);
    refs.add(apiKeyEnv);
    if (!project.enabled || !project.verified || !project.authorized || !project.freeTier) continue;
    const keyFingerprint = createHash('sha256').update(apiKey).digest('hex');
    if (fingerprints.has(keyFingerprint)) return undefined;
    fingerprints.add(keyFingerprint);
    projects.push({ projectId, apiKeyEnv, apiKey, keyFingerprint,
      modelLimits: Object.fromEntries(models.map((model) => {
        const max = AI_POLICY.geminiModelLimits[model];
        const value = (rawLimits as Record<string, GeminiModelLimits>)[model]!;
        return [model, { rpm: Math.min(max.rpm, value.rpm), tpm: Math.min(max.tpm, value.tpm), rpd: Math.min(max.rpd, value.rpd) }];
      })) as Record<GeminiModel, GeminiModelLimits> });
  }
  if (!projects.length) return { projects, fingerprint: null };
  const canonical = [...projects].sort((a, b) => a.projectId.localeCompare(b.projectId));
  const fingerprint = createHash('sha256').update(JSON.stringify({ chain: models, projects: canonical })).digest('hex');
  return { projects: canonical, fingerprint };
}

function projectsFor(route: GeminiRoute | undefined): Array<GeminiProject | undefined> {
  if (!route?.projects.length) return [undefined];
  return route.projects;
}

function makeProfile(capability: AiCapability, env: Env, route: GeminiRoute | undefined, authorityActive: boolean,
  operatorPolicy: RuntimeOperatorPolicy, project: GeminiProject | undefined): ProviderProfile {
  const scope = capability === 'creator-metadata' || capability === 'creator-metadata-titles' ? 'ai:metadata:generate'
    : capability === 'career-intelligence' ? 'ai:career:generate'
      : capability === 'operator-decision' ? 'ai:operator:use' : capability === 'companion-text' ? 'ai:companion:use' : 'ai:draft-assistance:generate';
  if (capability === 'draft-assistance') return { ...disabledProfile, capability, requiredScope: scope };
  const model = capability === 'operator-decision' ? operatorPolicy.provider.model as GeminiModel
    : capability === 'companion-text' ? AI_POLICY.geminiTasks.companion
      : AI_POLICY.geminiTasks[capability as keyof typeof AI_POLICY.geminiTasks] as GeminiModel | undefined;
  const hasRedis = Boolean(env.CACHE_REDIS_URL?.trim());
  const configured = Boolean(project && model && hasRedis);
  const routeVersion = configured ? route!.fingerprint : null;
  const operatorApproved = operatorPolicy.providerEnabled;
  const companionApproved = env.NODE_ENV === 'development' && env.NEXEDU_COMPANION_ENABLED === 'true'
    && env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase() === 'gemini'
    && env.NEXEDU_COMPANION_APPROVED_POLICY === AI_POLICY.companion.approvalVersion
    && env.NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED === 'true';
  const allowed = capability === 'operator-decision' ? operatorApproved : capability === 'companion-text' ? companionApproved
    : capability === 'career-intelligence' ? env.CAREER_AI_ENABLED === 'true' : true;
  const enabled = configured && allowed && authorityActive;
  const fixedProfile = capability === 'operator-decision' ? operatorPolicy.provider.profileVersion
    : capability === 'companion-text' ? `${AI_POLICY.companion.profileVersion}${routeVersion ? `@${routeVersion.slice(0, 32)}` : ''}`
      : capability === 'career-intelligence' ? AI_POLICY.career.profileVersion
        : `creator-metadata-${capability === 'creator-metadata-titles' ? 'titles-' : ''}gemini-free-v1${routeVersion ? `@${routeVersion.slice(0, 32)}` : ''}`;
  const termsVersion = capability === 'operator-decision' ? operatorPolicy.provider.termsVersion
    : capability === 'companion-text' ? AI_POLICY.companion.termsVersion
      : capability === 'career-intelligence' ? `${AI_POLICY.career.consentTermsVersion}:${routeVersion ?? ''}`
        : fixedProfile;
  const policyVersion = capability === 'operator-decision' ? operatorPolicy.version
    : capability === 'companion-text' ? AI_POLICY.companion.policyVersion : fixedProfile;
  const limits = project && model ? project.modelLimits[model] : null;
  const profile: ProviderProfile = {
    capability, enabled, configured, provider: configured ? 'gemini' : 'disabled', model: configured ? model! : null,
    projectId: configured ? project!.projectId : null, apiKey: configured ? project!.apiKey : null, routeVersion,
    profileVersion: fixedProfile, termsVersion, policyVersion, requiredScope: scope,
    timeoutMs: capability === 'operator-decision' || capability === 'companion-text' ? 90_000
      : capability === 'career-intelligence' ? AI_POLICY.generation.careerTimeoutMs : AI_POLICY.generation.timeoutMs,
    maxPromptBytes: capability === 'operator-decision' ? AI_POLICY.operator.provider.maxProtocolBytes
      : capability === 'companion-text' ? COMPANION_BOUNDS.requestBytes : AI_POLICY.generation.maxPromptBytes,
    maxSchemaBytes: AI_POLICY.generation.maxSchemaBytes,
    maxInputTokens: capability === 'operator-decision' ? operatorPolicy.provider.maxInputTokens : capability === 'companion-text' ? COMPANION_BOUNDS.inputTokens : 8_000,
    maxOutputTokens: capability === 'companion-text' ? COMPANION_BOUNDS.answerTokens : capability === 'operator-decision' ? operatorPolicy.provider.maxOutputTokens : AI_POLICY.generation.maxOutputTokens,
    limits,
    pricing: { version: capability === 'career-intelligence' ? 'career-ai-flat-v1' : AI_POLICY.operator.budget.pricingVersion,
      inputMicrosPerMillion: BigInt(AI_POLICY.operator.budget.inputMicrosPerMillion), outputMicrosPerMillion: BigInt(AI_POLICY.operator.budget.outputMicrosPerMillion),
      requestMicros: capability === 'career-intelligence' ? AI_POLICY.career.reservedUsdMicros : 0n,
      actorDailyUsdMicros: capability === 'career-intelligence' ? AI_POLICY.career.actorDailyUsdMicros : BigInt(AI_POLICY.operator.budget.maxActorDailyUsdMicros),
      projectDailyUsdMicros: BigInt(AI_POLICY.operator.budget.maxBatchUsdMicros),
      globalDailyUsdMicros: capability === 'career-intelligence' ? AI_POLICY.career.globalDailyUsdMicros : BigInt(AI_POLICY.operator.budget.maxGlobalDailyUsdMicros) },
    disclosure: capability === 'career-intelligence' ? AI_POLICY.career.disclosure
      : capability === 'companion-text' ? 'Nội dung bạn gửi trong lượt này được gửi tới Google Gemini theo cài đặt Gemini Free đã được phê duyệt.'
        : capability === 'operator-decision' ? 'Goal đã được bạn rà soát sẽ được gửi tới Google Gemini theo giới hạn Gemini Free đã được phê duyệt.'
          : 'Nội dung đã được Creator rà soát sẽ được gửi tới Google Gemini theo cấu hình Gemini Free đã được phê duyệt.',
  };
  return profile;
}

export function loadAiPolicy(env: Env = process.env, authorityActive = false) {
  const providerDispatchEnabled = env.AI_PROVIDER_DISPATCH_ENABLED === 'true'
    || (env.AI_PROVIDER_DISPATCH_ENABLED === undefined && env.NODE_ENV === 'development');
  const route = loadGeminiRoute(env);
  const allowedActors = (value: string | undefined) => value?.trim().split(',').map((item) => item.trim()).filter(Boolean) ?? [];
  const operatorApprovals: readonly string[] = [AI_POLICY.operator.approvalVersion, AI_POLICY.operator.publicGoalCatalog.approvalVersion];
  const invalidEnv = invalidAiEnvironmentKeys(env);
  const operatorEnabled = env.NODE_ENV === 'development' && env.NEXEDU_OPERATOR_ENABLED === 'true'
    && operatorApprovals.includes(env.NEXEDU_OPERATOR_APPROVED_POLICY ?? '')
    && env.NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED === 'true'
    && !invalidEnv.some((key) => key.startsWith('NEXEDU_OPERATOR_'));
  const companionMode = env.NEXEDU_COMPANION_ENABLED === 'true' && env.NODE_ENV === 'development'
    && env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase() === 'gemini'
    && env.NEXEDU_COMPANION_APPROVED_POLICY === AI_POLICY.companion.approvalVersion
    && env.NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED === 'true'
    && !invalidEnv.some((key) => key.startsWith('NEXEDU_COMPANION_') || key === 'COMPANION_APPROVED_SOURCE_USE_BASES') ? 'GEMINI' : 'OFF';
  const publicGoalCatalog = env.NEXEDU_OPERATOR_APPROVED_POLICY === AI_POLICY.operator.publicGoalCatalog.approvalVersion;
  const operatorModel = publicGoalCatalog ? AI_POLICY.geminiTasks['creator-metadata'] : AI_POLICY.geminiTasks.operator;
  const operatorProviderMeta = publicGoalCatalog ? {
    model: operatorModel, profileVersion: AI_POLICY.operator.publicGoalCatalog.profileVersion,
    termsVersion: AI_POLICY.operator.publicGoalCatalog.termsVersion,
    disclosure: 'Reviewed technology-learning goal and observed public NexEdu Catalog context are sent to Google Gemini under free-tier zero-cost constraints. https://ai.google.dev/terms',
  } : AI_POLICY.operator.providerProfile;
  const operatorProviderEnabled = Boolean(providerDispatchEnabled && operatorEnabled && route?.projects.length && env.CACHE_REDIS_URL?.trim()
    && env.NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED === 'true');
  let operatorProfileVersion: string = operatorProviderMeta.profileVersion;
  if (operatorProviderEnabled && route?.fingerprint) {
    const bindingPayload = { id: 'gemini', model: operatorProviderMeta.model, terms: operatorProviderMeta.termsVersion,
      disclosure: operatorProviderMeta.disclosure, bound: AI_POLICY.operator.provider.inputTokenBoundVersion,
      input: AI_POLICY.operator.provider.maxInputTokens, output: AI_POLICY.operator.provider.maxOutputTokens,
      protocolBytes: AI_POLICY.operator.provider.maxProtocolBytes, budget: AI_POLICY.operator.budget,
      geminiRouteFingerprint: route.fingerprint,
      ...(publicGoalCatalog ? { approval: AI_POLICY.operator.publicGoalCatalog.approvalVersion,
        policy: AI_POLICY.operator.publicGoalCatalog.policyVersion, purpose: AI_POLICY.operator.publicGoalCatalog.purpose,
        operatorVersion: AI_POLICY.operator.version, manifestVersion: AI_POLICY.operator.manifestVersion } : {}) };
    operatorProfileVersion = `${operatorProviderMeta.profileVersion}@${createHash('sha256').update(JSON.stringify(bindingPayload)).digest('hex').slice(0, 32)}`;
  }
  const operatorPolicy = { ...AI_POLICY.operator, enabled: operatorEnabled,
    allowApply: operatorEnabled && env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true',
    allowedActors: allowedActors(env.NEXEDU_OPERATOR_ALLOWED_ACTORS),
    providerEnabled: operatorProviderEnabled,
    profileVersion: operatorProfileVersion,
    fixtureTextHashes: undefined as readonly string[] | undefined,
    evaluationProfile: undefined as { mode: 'DETERMINISTIC' | 'AI_WORKFLOW'; batchId: string; batchStartDay: Date; profileVersion: string; allowedActors: readonly string[] } | undefined,
    provider: { id: operatorProviderEnabled ? 'gemini' as const : 'disabled' as const, ...AI_POLICY.operator.provider,
      model: operatorProviderMeta.model, profileVersion: operatorProfileVersion, termsVersion: operatorProviderMeta.termsVersion,
      disclosure: operatorProviderMeta.disclosure, apiKey: '' } };
  const companionProviderEnabled = providerDispatchEnabled && companionMode === 'GEMINI' && Boolean(route?.projects.length
    && env.CACHE_REDIS_URL?.trim() && authorityActive);
  const capabilities = Object.keys({ 'creator-metadata': 1, 'creator-metadata-titles': 1, 'career-intelligence': 1,
    'draft-assistance': 1, 'companion-text': 1, 'operator-decision': 1 }) as AiCapability[];
  const capabilityCandidates = Object.fromEntries(capabilities.map((capability) => [capability,
    projectsFor(route).map((project) => makeProfile(capability, env, route,
      authorityActive && providerDispatchEnabled, operatorPolicy, project))])) as Record<AiCapability, ProviderProfile[]>;
  const companionProfileVersion = capabilityCandidates['companion-text'][0]?.profileVersion ?? AI_POLICY.companion.profileVersion;
  return {
    operator: operatorPolicy,
    companion: { ...AI_POLICY.companion, enabled: companionProviderEnabled, profileVersion: companionProfileVersion,
      mode: companionProviderEnabled ? 'GEMINI' : 'OFF', allowedActors: allowedActors(env.NEXEDU_COMPANION_ALLOWED_ACTORS),
      providerEnabled: companionProviderEnabled },
    profiles: capabilities.map((capability) => capabilityCandidates[capability][0]!), capabilityCandidates,
  };
}

export function capabilityScope(capability: AiCapability): string {
  return capability === 'creator-metadata' || capability === 'creator-metadata-titles' ? 'ai:metadata:generate'
    : capability === 'career-intelligence' ? 'ai:career:generate'
      : capability === 'operator-decision' ? 'ai:operator:use'
        : capability === 'companion-text' ? 'ai:companion:use' : 'ai:draft-assistance:generate';
}
