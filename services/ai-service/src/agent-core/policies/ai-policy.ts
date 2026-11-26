import { createHash } from 'node:crypto';
import { z } from 'zod';
import { COMPANION_BOUNDS, companionGenerationInputSchema, companionReadDecisionInputV1Schema,
  type AgentRoutingCapability, type AgentRoutingDecisionV1,
  type AgentRoutingRequirementsV1, type AiCapability } from '@lms/types';

export const AI_POLICY = {
  geminiRoles: { primary: 'gemini-3.5-flash-lite', advanced: 'gemini-3.8-flash', lightweight: 'gemini-3.1-flash-lite' },
  geminiTasks: {
    companion: 'gemini-3.5-flash-lite', operator: 'gemini-3.8-flash',
    'creator-metadata': 'gemini-3.5-flash-lite', 'creator-metadata-titles': 'gemini-3.1-flash-lite',
    'career-intelligence': 'gemini-3.5-flash-lite',
    research: 'gemini-4-hydrogen',
  },
  geminiTaskChains: {
    'companion-text': ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    'operator-decision': ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    'research-text': ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
    'creator-metadata': ['gemini-3.5-flash-lite'],
    'creator-metadata-titles': ['gemini-3.1-flash-lite'],
    'career-intelligence': ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
    'draft-assistance': ['gemini-3.5-flash-lite'],
  },
  geminiModelLimits: {
    'gemini-3.5-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 },
    'gemini-3.1-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 },
    'gemini-3.8-flash': { rpm: 5, tpm: 250_000, rpd: 20 },
    // Conservative local ceilings only; provider quota is unverified and 3.6 remains ineligible without explicit project qualification.
    'gemini-3.6-flash': { rpm: 5, tpm: 250_000, rpd: 20 },
    'gemini-4-hydrogen': { rpm: 5, tpm: 250_000, rpd: 20 },
  },
  agentRouting: {
    policyVersion: 'agent-model-routing-v1', profileVersion: 'agent-strategy-v1', approvalVersion: 'agent-model-routing-approved-v1',
    groups: {
      LIGHTWEIGHT: { profileVersion: 'agent-lightweight-v1', pricingVersion: 'gemini-agent-lightweight-budget-v1',
        approvalVersion: 'agent-model-routing-approved-v1', models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] },
      ADVANCED: { profileVersion: 'agent-advanced-v1', pricingVersion: 'gemini-agent-advanced-budget-v1',
        approvalVersion: 'agent-model-routing-approved-v1', models: ['gemini-3.8-flash', 'gemini-3.6-flash'] },
    },
    thinkingLevels: { 'gemini-3.5-flash-lite': 'MINIMAL', 'gemini-3.1-flash-lite': 'MINIMAL',
      'gemini-3.8-flash': 'LOW', 'gemini-3.6-flash': 'MINIMAL', 'gemini-4-hydrogen': 'LOW' },
  },
  geminiFunctionTimeoutMs: 90_000,
  generation: { timeoutMs: 30_000, careerTimeoutMs: 35_000, maxPromptBytes: 24_000, maxSchemaBytes: 16_000,
    maxOutputTokens: 2_000, careerMaxOutputTokens: 4_000, maxCountResponseBytes: 16_000 },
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
  research: {
    policyVersion: 'research-gemini-development-v1',
    profileVersion: 'research-gemini-free-v1',
    termsVersion: 'research-free-20261122-v1',
    backupEnabled: false,
    maxInputTokens: 96_000,
    maxOutputTokens: 12_000,
    timeoutMs: 90_000,
    disclosure: 'Mục tiêu nghiên cứu và nguồn công khai đã được phê duyệt sẽ được gửi tới đối tác AI được ủy quyền theo giới hạn hiện hành.',
  },
} as const;

export type GeminiModel = keyof typeof AI_POLICY.geminiModelLimits;
export type GeminiModelLimits = { rpm: number; tpm: number; rpd: number };
export type AgentModelEligibility = { capabilities: AgentRoutingCapability[]; state: 'DISABLED' | 'QUALIFICATION_ONLY' | 'ENABLED';
  qualificationVersion: string; bucketId: string };
export type AgentRoutingCandidateRequest = { decision: AgentRoutingDecisionV1; agentCapability: AgentRoutingCapability; projectStartIndex: number;
  qualificationRunId?: string; qualificationActorId?: string };
export type AgentRoutingQualificationConfig = { runId: string; version: string; allowedActors: string[]; expiresAt: string;
  model: GeminiModel; projectId: string };
export type GeminiProject = {
  projectId: string;
  apiKeyEnv: string;
  apiKey: string;
  keyFingerprint: string;
  modelLimits: Partial<Record<GeminiModel, GeminiModelLimits>>;
  hasExplicitModelLimits: boolean;
  agentModelEligibility: Partial<Record<GeminiModel, AgentModelEligibility>>;
};
export type GeminiRoute = { projects: GeminiProject[]; fingerprint: string | null; routingFingerprint: string | null };
export type ProviderProfile = {
  capability: AiCapability;
  enabled: boolean;
  configured: boolean;
  provider: 'gemini' | 'groq' | 'vibi' | 'disabled';
  endpoint?: string;
  accountAlias?: string;
  backupModel?: GroqModel;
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
  tokensPerDay?: number;
  routingGroup?: 'LIGHTWEIGHT' | 'ADVANCED';
  routingReason?: AgentRoutingDecisionV1['reason'];
  routingPolicyVersion?: string;
  routingProfileVersion?: string;
  approvalVersion?: string;
  agentCapability?: AgentRoutingCapability;
  eligibilityState?: AgentModelEligibility['state'];
  qualificationVersion?: string;
  quotaBucketId?: string;
  thinkingLevel?: string;
  agentRoutingEnabled?: boolean;
  freeTier?: boolean;
  pricing: { version: string; inputMicrosPerMillion: bigint; outputMicrosPerMillion: bigint; requestMicros: bigint;
    actorDailyUsdMicros: bigint; projectDailyUsdMicros: bigint; globalDailyUsdMicros: bigint; textOutputMicrosPerMillion?: bigint;
    cachedInputMicrosPerMillion?: bigint };
  disclosure: string;
};

export const AGENT_ROUTING_POLICY_VERSION = AI_POLICY.agentRouting.policyVersion;
export function deriveAgentRoutingRequirements(capability: AgentRoutingCapability, inputSchema: string, input: unknown,
  advanced = false): AgentRoutingRequirementsV1 {
  if (capability === 'COMPANION_INITIAL' && inputSchema === 'companion.generation.v1') {
    const parsed = companionGenerationInputSchema.safeParse(input);
    if (!parsed.success) throw new TypeError('INVALID_AGENT_ROUTING_INPUT');
    const sourceCount = new Set(parsed.data.passages.map(({ refId }) => refId)).size;
    return { version: 1, mode: 'SINGLE_STEP', sourceCount, requiresSynthesis: sourceCount >= 2,
      unresolvedReferent: false, reasoning: advanced ? 'COMPLEX' : 'STANDARD' };
  }
  if (capability === 'COMPANION_READ' && inputSchema === 'companion.read.v1') {
    const parsed = companionReadDecisionInputV1Schema.safeParse(input);
    if (!parsed.success) throw new TypeError('INVALID_AGENT_ROUTING_INPUT');
    const sourceRefs = new Set(parsed.data.generation.passages.map(({ refId }) => refId));
    for (const observation of parsed.data.observations) {
      if ((observation.capability === 'read_public_roadmap' || observation.capability === 'read_owned_roadmap')
        && observation.page.status === 'OK') {
        for (const ref of observation.page.provenance.entityRefs) sourceRefs.add(`${ref.kind}:${ref.id}`);
      }
    }
    const sourceCount = Math.min(32, sourceRefs.size);
    const composed = parsed.data.phase === 'SYNTHESIZE';
    return { version: 1, mode: composed ? 'COMPOSED' : 'SINGLE_STEP', sourceCount,
      requiresSynthesis: composed && sourceCount >= 2,
      unresolvedReferent: !composed && parsed.data.displayedRefs.length > 1, reasoning: 'STANDARD' };
  }
  if (capability === 'OPERATOR' && inputSchema === 'operator.decision.v1' && typeof input === 'object' && input !== null
    && !Array.isArray(input)) {
    const sourceRefs = (input as Record<string, unknown>).sourceRefs;
    if (Array.isArray(sourceRefs) && sourceRefs.length <= 100 && sourceRefs.every((ref) => typeof ref === 'string' && ref.length > 0 && ref.length <= 200)) {
      const sourceCount = Math.min(32, new Set(sourceRefs).size);
      return { version: 1, mode: 'SINGLE_STEP', sourceCount, requiresSynthesis: sourceCount >= 2,
        unresolvedReferent: false, reasoning: 'STANDARD' };
    }
  }
  throw new TypeError('INVALID_AGENT_ROUTING_INPUT');
}

export function resolveAgentRouting(requirements?: AgentRoutingRequirementsV1): AgentRoutingDecisionV1 {
  const reason: AgentRoutingDecisionV1['reason'] = requirements?.mode === 'COMPOSED' ? 'COMPOSED'
    : requirements?.requiresSynthesis && requirements.sourceCount >= 2 ? 'MULTI_SOURCE'
      : requirements?.unresolvedReferent ? 'ENTITY_RESOLUTION'
        : requirements?.reasoning === 'COMPLEX' ? 'COMPLEX_REASONING' : 'SINGLE_STEP';
  return { version: 1, group: reason === 'SINGLE_STEP' ? 'LIGHTWEIGHT' : 'ADVANCED', reason,
    policyVersion: AGENT_ROUTING_POLICY_VERSION };
}

type Env = Record<string, string | undefined>;
export const HYDROGEN_MODEL = 'gemini-4-hydrogen' as const;
export const GROQ_MODEL = 'openai/gpt-oss-120b' as const;
export type GroqModel = typeof GROQ_MODEL;
export const GROQ_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const VIBI_COMPLETIONS_URL = 'https://vibi.top/v1/chat/completions';
export const VIBI_MODELS = ['deepseek-v4-flash', 'qwen3.8-flash'] as const;
export type VibiModel = typeof VIBI_MODELS[number];
export const VIBI_DEEPSEEK_MODEL = VIBI_MODELS[0];

export function geminiRoutingEnabled(env: Env = process.env): boolean {
  return (env.NEXEDU_GEMINI_ENABLED === undefined || env.NEXEDU_GEMINI_ENABLED === 'true');
}

export function loadVibiServingProfile(base: ProviderProfile, authorityActive: boolean,
  env: Env = process.env): ProviderProfile | undefined {
  const key = env.VIBI_API_KEY?.trim();
  const model = env.VIBI_MODEL?.trim() || VIBI_DEEPSEEK_MODEL;
  const baseUrl = (env.VIBI_BASE_URL?.trim() || 'https://vibi.top/v1').replace(/\/$/u, '');
  const eligibleCapability = base.capability === 'research-text'
    || base.capability === 'companion-text'
    || base.capability === 'operator-decision';
  if (env.NODE_ENV !== 'development' || env.AI_QUALIFICATION_MODE || env.AI_PROVIDER_DISPATCH_ENABLED === 'false'
    || !key || model !== VIBI_DEEPSEEK_MODEL || `${baseUrl}/chat/completions` !== VIBI_COMPLETIONS_URL
    || !eligibleCapability || !base.configured) return undefined;
  const accountAlias = 'nexedu-dev-vibi';
  const termsVersion = 'vibi-synthetic-public-v1';
  const routeVersion = createHash('sha256').update(JSON.stringify([accountAlias, baseUrl, model, termsVersion,
    createHash('sha256').update(key).digest('hex')])).digest('hex');
  return {
    ...base, provider: 'vibi', endpoint: VIBI_COMPLETIONS_URL, accountAlias, projectId: accountAlias, model,
    apiKey: key, enabled: authorityActive, routeVersion, freeTier: false, limits: null,
    profileVersion: `vibi-deepseek-v1@${routeVersion.slice(0, 32)}`, termsVersion, eligibilityState: 'ENABLED',
    timeoutMs: base.capability === 'research-text' ? AI_POLICY.research.timeoutMs : 30_000,
    maxPromptBytes: base.capability === 'research-text' ? 256_000 : base.maxPromptBytes,
    maxInputTokens: base.capability === 'research-text' ? AI_POLICY.research.maxInputTokens : base.maxInputTokens,
    maxOutputTokens: base.capability === 'research-text' ? AI_POLICY.research.maxOutputTokens : base.maxOutputTokens,
    pricing: { version: 'vibi-credit-v1', requestMicros: 0n,
      inputMicrosPerMillion: 1_125_000n, outputMicrosPerMillion: 2_025_000n, cachedInputMicrosPerMillion: 22_500n,
      actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n },
    disclosure: 'Mục tiêu nghiên cứu và nguồn công khai đã được phê duyệt sẽ được gửi tới đối tác AI được ủy quyền để xử lý.',
  };
}

const vibiModelConfig = z.object({
  contextTokens: z.number().int().positive().max(2_000_000),
  maxOutputTokens: z.number().int().positive().max(2_000_000),
  inputMicrosPerMillion: z.number().int().positive().max(1_000_000_000),
  outputMicrosPerMillion: z.number().int().positive().max(1_000_000_000),
  cachedInputMicrosPerMillion: z.number().int().nonnegative().max(1_000_000_000).optional(),
}).strict().refine(config => config.maxOutputTokens < config.contextTokens
  && (config.cachedInputMicrosPerMillion ?? 0) <= config.inputMicrosPerMillion);

const vibiProfileConfig = z.object({
  accountAlias: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/u),
  termsVersion: z.string().regex(/^[a-z0-9][a-z0-9._:-]{0,79}$/u),
  rpm: z.number().int().positive().max(100_000),
  tpm: z.number().int().positive().max(100_000_000),
  rpd: z.number().int().positive().max(1_000_000),
  tpd: z.number().int().positive().max(1_000_000_000),
  models: z.object({
    'deepseek-v4-flash': vibiModelConfig.optional(),
    'qwen3.8-flash': vibiModelConfig.optional(),
  }).strict(),
}).strict();

export function loadVibiQualificationProfile(base: ProviderProfile, model: VibiModel, caps: {
  accountAlias: string; termsVersion: string; maxInputTokensPerCall: number; maxOutputTokensPerCall: number; maxUsdMicros: number;
}, env: Env = process.env): ProviderProfile | undefined {
  const key = env.VIBI_API_KEY?.trim();
  if (env.NODE_ENV !== 'development' || env.AI_QUALIFICATION_MODE !== 'VIBI'
    || env.AI_PROVIDER_DISPATCH_ENABLED === 'false' || !key || !base.maxOutputTokens || base.capability === 'draft-assistance'
    || model !== VIBI_DEEPSEEK_MODEL) return undefined;
  let raw: unknown;
  try { raw = JSON.parse(env.NEXEDU_VIBI_PROFILE_JSON ?? ''); } catch { return undefined; }
  const parsed = vibiProfileConfig.safeParse(raw);
  if (!parsed.success) return undefined;
  const { accountAlias, termsVersion, models, rpm, tpm, rpd, tpd } = parsed.data;
  const config = models[model];
  if (!config || accountAlias !== caps.accountAlias || termsVersion !== caps.termsVersion) return undefined;
  const maxOutputTokens = Math.min(config.maxOutputTokens, caps.maxOutputTokensPerCall, base.maxOutputTokens);
  const maxInputTokens = Math.min(config.contextTokens - maxOutputTokens, caps.maxInputTokensPerCall, base.maxInputTokens);
  if (maxInputTokens <= 0 || maxOutputTokens <= 0) return undefined;
  const fingerprint = createHash('sha256').update(key).digest('hex');
  const routeVersion = createHash('sha256').update(JSON.stringify([parsed.data, model, fingerprint])).digest('hex');
  const dailyUsdMicros = BigInt(caps.maxUsdMicros);
  return {
    ...base, provider: 'vibi', endpoint: VIBI_COMPLETIONS_URL, accountAlias, projectId: accountAlias, model,
    apiKey: key, configured: true, enabled: true, routeVersion, freeTier: false,
    profileVersion: 'vibi-qualification-v1', termsVersion, eligibilityState: 'QUALIFICATION_ONLY',
    limits: { rpm, tpm, rpd }, tokensPerDay: tpd, maxInputTokens, maxOutputTokens,
    routingGroup: undefined, quotaBucketId: undefined, thinkingLevel: undefined, backupModel: undefined,
    pricing: { version: 'vibi-credit-v1', requestMicros: 0n,
      inputMicrosPerMillion: BigInt(config.inputMicrosPerMillion), outputMicrosPerMillion: BigInt(config.outputMicrosPerMillion),
      ...(config.cachedInputMicrosPerMillion === undefined ? {}
        : { cachedInputMicrosPerMillion: BigInt(config.cachedInputMicrosPerMillion) }),
      actorDailyUsdMicros: dailyUsdMicros, projectDailyUsdMicros: dailyUsdMicros, globalDailyUsdMicros: dailyUsdMicros },
    disclosure: 'Dữ liệu tổng hợp hoặc công khai đã duyệt được gửi qua VNAI Pro để kiểm thử.',
  };
}

export function hydrogenRoutingEnabled(env: Env = process.env): boolean {
  return geminiRoutingEnabled(env) && env.NODE_ENV === 'development' && env.NEXEDU_AI_HYDROGEN_ROUTING === 'true';
}

export function loadGroqProfile(base: ProviderProfile, model: string | undefined, authorityActive: boolean,
  mode: 'SERVING' | 'QUALIFICATION_ONLY', env: Env = process.env): ProviderProfile | undefined {
  const key = env.GROQ_API_KEY?.trim();
  const accountAlias = env.NEXEDU_GROQ_ACCOUNT_ALIAS?.trim();
  if (env.NODE_ENV !== 'development' || !key || !accountAlias || !/^[a-z0-9][a-z0-9._-]{0,63}$/u.test(accountAlias)
    || env.NEXEDU_GROQ_FREE_TIER_VERIFIED !== 'true' || model !== GROQ_MODEL
    || env.AI_PROVIDER_DISPATCH_ENABLED === 'false') return undefined;
  const serving = mode === 'SERVING';
  if (serving && (geminiRoutingEnabled(env) && !hydrogenRoutingEnabled(env) || env.NEXEDU_GROQ_ZDR_VERIFIED !== 'true'
    || model !== (env.NEXEDU_GROQ_QUALIFIED_MODEL ?? GROQ_MODEL) || base.capability === 'draft-assistance' || !base.configured
    || base.capability === 'research-text' && env.NEXEDU_GROQ_RESEARCH_QUALIFIED !== 'true')) return undefined;
  const keyFingerprint = createHash('sha256').update(key).digest('hex');
  const routeVersion = createHash('sha256').update(JSON.stringify([mode, accountAlias, model, keyFingerprint])).digest('hex');
  return {
    ...base, provider: 'groq', endpoint: GROQ_COMPLETIONS_URL, accountAlias, projectId: accountAlias, model: model!,
    apiKey: key, configured: true, enabled: authorityActive, routeVersion, freeTier: true,
    profileVersion: `groq-free-v1@${routeVersion.slice(0, 32)}`, termsVersion: 'groq-zdr-general-v1',
    eligibilityState: serving ? 'ENABLED' : 'QUALIFICATION_ONLY', limits: { rpm: 30, tpm: 8_000, rpd: 1_000 },
    timeoutMs: geminiRoutingEnabled(env) ? (base.capability === 'research-text' ? 20_000 : 12_000)
      : (base.capability === 'research-text' ? 35_000 : 25_000),
    maxInputTokens: serving ? Math.min(base.maxInputTokens, 8_000) : 2_000,
    maxOutputTokens: serving ? base.maxOutputTokens : Math.min(base.maxOutputTokens, 1_000),
    thinkingLevel: undefined,
    pricing: { version: 'groq-free-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
      actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n },
    disclosure: geminiRoutingEnabled(env)
      ? 'Khi nhà cung cấp chính tạm thời quá tải, nội dung đủ điều kiện có thể được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.'
      : 'Nội dung bạn đã rà soát được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.',
  };
}

function statelessFallbackProfile(profile: ProviderProfile, env: Env): ProviderProfile {
  if (!['creator-metadata', 'creator-metadata-titles', 'career-intelligence'].includes(profile.capability)) return profile;
  const backup = loadGroqProfile(profile, GROQ_MODEL, true, 'SERVING', env);
  if (!backup) return profile;
  const binding = createHash('sha256').update(JSON.stringify([profile.termsVersion, backup.routeVersion])).digest('hex').slice(0, 32);
  return { ...profile, backupModel: GROQ_MODEL, termsVersion: `gemini-groq-zdr-general-v1@${binding}`,
    disclosure: `${profile.disclosure} ${backup.disclosure}` };
}

const qualificationEnvKeys = [
  'NEXEDU_AGENT_ROUTING_QUALIFICATION_RUN_ID', 'NEXEDU_AGENT_ROUTING_QUALIFICATION_VERSION',
  'NEXEDU_AGENT_ROUTING_QUALIFICATION_ACTORS', 'NEXEDU_AGENT_ROUTING_QUALIFICATION_EXPIRES_AT',
  'NEXEDU_AGENT_ROUTING_QUALIFICATION_MODEL', 'NEXEDU_AGENT_ROUTING_QUALIFICATION_PROJECT_ID',
] as const;

export function loadAgentRoutingQualification(env: Env = process.env, now = Date.now()): AgentRoutingQualificationConfig | undefined {
  if (env.NODE_ENV !== 'development') return undefined;
  const [runId, version, rawActors, expiresAt, rawModel, projectId] = qualificationEnvKeys.map(key => env[key]?.trim());
  if (!runId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(runId)
    || !version || !/^[a-z0-9][a-z0-9._:-]{0,119}$/u.test(version)
    || !rawActors || !expiresAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/u.test(expiresAt)
    || !Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= now
    || !rawModel || !models.includes(rawModel as GeminiModel)
    || !projectId || !/^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})$/u.test(projectId)) return undefined;
  const allowedActors = rawActors.split(',').map(actor => actor.trim());
  if (allowedActors.length === 0 || allowedActors.length > 100 || allowedActors.some(actor =>
    !/^[A-Za-z0-9][A-Za-z0-9._@:+-]{0,119}$/u.test(actor)) || new Set(allowedActors).size !== allowedActors.length) return undefined;
  return { runId, version, allowedActors, expiresAt, model: rawModel as GeminiModel, projectId };
}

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
const legacyModels: readonly GeminiModel[] = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const candidateKeys = ['projectId', 'displayName', 'apiKeyEnv', 'enabled', 'verified', 'authorized', 'freeTier', 'modelLimits', 'agentModelEligibility'];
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
  'NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED',
]);

export function invalidAiEnvironmentKeys(env: Env): string[] {
  const invalid = Object.keys(env).filter((key) => env[key] !== undefined && /^NEXEDU_(OPERATOR|COMPANION)_/u.test(key) && !runtimeKeys.has(key));
  if (qualificationEnvKeys.some(key => env[key] !== undefined) && !loadAgentRoutingQualification(env)) {
    invalid.push(...qualificationEnvKeys.filter(key => env[key] !== undefined));
  }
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

const agentCapabilities: readonly AgentRoutingCapability[] = ['COMPANION_INITIAL', 'COMPANION_READ', 'OPERATOR'];
function parseAgentModelEligibility(value: unknown): Partial<Record<GeminiModel, AgentModelEligibility>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const result: Partial<Record<GeminiModel, AgentModelEligibility>> = {};
  for (const model of models) {
    const raw = (value as Record<string, unknown>)[model];
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    if (Object.keys(entry).some((key) => !['capabilities', 'state', 'qualificationVersion', 'bucketId'].includes(key))
      || !Array.isArray(entry.capabilities) || entry.capabilities.length === 0 || entry.capabilities.length > agentCapabilities.length
      || entry.capabilities.some((capability) => !agentCapabilities.includes(capability as AgentRoutingCapability))
      || new Set(entry.capabilities).size !== entry.capabilities.length
      || !['DISABLED', 'QUALIFICATION_ONLY', 'ENABLED'].includes(String(entry.state))
      || typeof entry.qualificationVersion !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,119}$/u.test(entry.qualificationVersion)
      || typeof entry.bucketId !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,63}$/u.test(entry.bucketId)) continue;
    result[model] = { capabilities: entry.capabilities as AgentRoutingCapability[], state: entry.state as AgentModelEligibility['state'],
      qualificationVersion: entry.qualificationVersion, bucketId: entry.bucketId };
  }
  return result;
}

function loadGeminiRoute(env: Env): GeminiRoute | undefined {
  const raw = env.NEXEDU_GEMINI_PROJECTS_JSON?.trim();
  if (!raw) return undefined;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return undefined; }
  if (!Array.isArray(parsed) || parsed.length === 0) return undefined;
  const projects: GeminiProject[] = [];
  const hydrogenOnly = hydrogenRoutingEnabled(env);
  const ids = new Set<string>();
  const refs = new Set<string>();
  const fingerprints = new Set<string>();
  for (const value of parsed) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
    const project = value as Record<string, unknown>;
    const projectId = typeof project.projectId === 'string' ? project.projectId.trim().toLowerCase() : '';
    const apiKeyEnv = typeof project.apiKeyEnv === 'string' ? project.apiKeyEnv.trim() : '';
    const apiKey = /^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(apiKeyEnv) ? env[apiKeyEnv]?.trim() ?? '' : '';
    const hasExplicitModelLimits = Object.hasOwn(project, 'modelLimits');
    const rawLimits = hasExplicitModelLimits ? project.modelLimits : AI_POLICY.geminiModelLimits;
    if (!/^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})$/u.test(projectId)
      || !/^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(apiKeyEnv) || refs.has(apiKeyEnv) || ids.has(projectId)
      || project.enabled === true && !apiKey || typeof project.verified !== 'boolean' || typeof project.authorized !== 'boolean'
      || typeof project.freeTier !== 'boolean' || typeof project.enabled !== 'boolean'
      || Object.keys(project).some((key) => !candidateKeys.includes(key))
      || typeof rawLimits !== 'object' || rawLimits === null || Array.isArray(rawLimits)
      || Object.keys(rawLimits).some((model) => !models.includes(model as GeminiModel))
      || Object.entries(rawLimits).some(([, limits]) => !positiveLimits(limits))) return undefined;
    ids.add(projectId);
    refs.add(apiKeyEnv);
    if (!project.enabled || !project.verified || !project.authorized || !project.freeTier) continue;
    const keyFingerprint = createHash('sha256').update(apiKey).digest('hex');
    if (fingerprints.has(keyFingerprint)) return undefined;
    fingerprints.add(keyFingerprint);
    const modelLimits = Object.fromEntries(Object.entries(rawLimits).map(([model, value]) => {
      const typedModel = model as GeminiModel;
      const max = AI_POLICY.geminiModelLimits[typedModel];
      const limits = value as GeminiModelLimits;
      return [typedModel, hydrogenOnly && hasExplicitModelLimits ? limits
        : { rpm: Math.min(max.rpm, limits.rpm), tpm: Math.min(max.tpm, limits.tpm), rpd: Math.min(max.rpd, limits.rpd) }];
    })) as Partial<Record<GeminiModel, GeminiModelLimits>>;
    if (!hasExplicitModelLimits) {
      for (const model of models) modelLimits[model] ??= AI_POLICY.geminiModelLimits[model];
    }
    projects.push({ projectId, apiKeyEnv, apiKey, keyFingerprint, hasExplicitModelLimits, agentModelEligibility: parseAgentModelEligibility(project.agentModelEligibility),
      modelLimits });
  }
  if (!projects.length) return { projects, fingerprint: null, routingFingerprint: null };
  if (hydrogenOnly) {
    const qualified = projects.filter(project => project.hasExplicitModelLimits && project.modelLimits[HYDROGEN_MODEL]);
    const bindings = qualified.map(project => [project.projectId, project.keyFingerprint, project.modelLimits[HYDROGEN_MODEL]]);
    const fingerprint = qualified.length ? createHash('sha256').update(JSON.stringify([HYDROGEN_MODEL, bindings])).digest('hex') : null;
    return { projects: qualified, fingerprint, routingFingerprint: fingerprint };
  }
  const canonical = [...projects].sort((a, b) => a.projectId.localeCompare(b.projectId));
  const legacyProjects = canonical.map(({ projectId, apiKeyEnv, apiKey, keyFingerprint, modelLimits }) => ({ projectId, apiKeyEnv, apiKey,
    keyFingerprint, modelLimits: Object.fromEntries(legacyModels.map((model) => [model, modelLimits[model]])) }));
  const fingerprint = createHash('sha256').update(JSON.stringify({ chain: legacyModels, projects: legacyProjects })).digest('hex');
  const routingFingerprint = createHash('sha256').update(JSON.stringify({ chain: models, projects: canonical })).digest('hex');
  return { projects: canonical, fingerprint, routingFingerprint };
}

function projectsFor(route: GeminiRoute | undefined): Array<GeminiProject | undefined> {
  if (!route?.projects.length) return [undefined];
  return route.projects;
}

function hasEquivalentAgentModelPair(route: GeminiRoute | undefined, model: GeminiModel): boolean {
  const projects = route?.projects ?? [];
  if (projects.length !== 2 || projects.some(project => !project.hasExplicitModelLimits || !project.modelLimits[model])) return false;
  const first = projects[0]!.agentModelEligibility[model];
  const second = projects[1]!.agentModelEligibility[model];
  return Boolean(first && second && first.state === second.state && first.qualificationVersion === second.qualificationVersion
    && first.bucketId === second.bucketId && JSON.stringify([...first.capabilities].sort()) === JSON.stringify([...second.capabilities].sort()));
}

function makeProfile(capability: AiCapability, env: Env, route: GeminiRoute | undefined, authorityActive: boolean,
  operatorPolicy: RuntimeOperatorPolicy, project: GeminiProject | undefined,
  routing?: { model: GeminiModel; group: AgentRoutingDecisionV1['group']; reason: AgentRoutingDecisionV1['reason'];
    agentCapability: AgentRoutingCapability },
  modelOverride?: GeminiModel): ProviderProfile {
  const scope = capability === 'creator-metadata' || capability === 'creator-metadata-titles' ? 'ai:metadata:generate'
    : capability === 'career-intelligence' ? 'ai:career:generate'
      : capability === 'operator-decision' ? 'ai:operator:use' : capability === 'companion-text' ? 'ai:companion:use' : capability === 'research-text' ? 'ai:research:use' : 'ai:draft-assistance:generate';
  if (capability === 'draft-assistance') return { ...disabledProfile, capability, requiredScope: scope };
  const model = routing?.model ?? modelOverride ?? (capability === 'operator-decision' ? operatorPolicy.provider.model as GeminiModel
    : capability === 'companion-text' ? AI_POLICY.geminiTasks.companion
      : capability === 'research-text' ? AI_POLICY.geminiTasks.research
        : AI_POLICY.geminiTasks[capability as keyof typeof AI_POLICY.geminiTasks] as GeminiModel | undefined);
  const eligibility = routing && model ? project?.agentModelEligibility[model] : undefined;
  const limits = project && model ? project.modelLimits[model] ?? (!routing && !project.hasExplicitModelLimits
    ? AI_POLICY.geminiModelLimits[model] : null) : null;
  const hasRoutingProfile = !routing || Boolean(project?.hasExplicitModelLimits && eligibility
    && eligibility.capabilities.includes(routing.agentCapability) && limits);
  const hasRedis = Boolean(env.CACHE_REDIS_URL?.trim());
  const configured = Boolean(project && model && hasRedis && limits && hasRoutingProfile);
  const routeVersion = configured ? routing ? route!.routingFingerprint : route!.fingerprint : null;
  const operatorApproved = operatorPolicy.providerEnabled;
  const companionApproved = env.NODE_ENV === 'development' && env.NEXEDU_COMPANION_ENABLED === 'true'
    && (env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase() ?? 'gemini') === 'gemini'
    && env.NEXEDU_COMPANION_APPROVED_POLICY === AI_POLICY.companion.approvalVersion
    && env.NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED === 'true';
  const researchApproved = env.NODE_ENV === 'development' && env.NEXEDU_RESEARCH_ENABLED !== 'false';
  const allowed = capability === 'operator-decision' ? operatorApproved : capability === 'companion-text' ? companionApproved
    : capability === 'research-text' ? researchApproved
      : capability === 'career-intelligence' ? env.CAREER_AI_ENABLED === 'true' : true;
  const hydrogenOnly = hydrogenRoutingEnabled(env);
  const routingEnabled = !hydrogenOnly && env.NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED === 'true';
  const enabled = configured && allowed && authorityActive && (!routing || routingEnabled && eligibility?.state === 'ENABLED');
  const fixedProfile = capability === 'operator-decision' ? operatorPolicy.provider.profileVersion
    : capability === 'companion-text' ? `${AI_POLICY.companion.profileVersion}${routeVersion ? `@${routeVersion.slice(0, 32)}` : ''}`
      : capability === 'research-text' ? AI_POLICY.research.profileVersion
        : capability === 'career-intelligence' ? AI_POLICY.career.profileVersion
          : `creator-metadata-${capability === 'creator-metadata-titles' ? 'titles-' : ''}gemini-free-v1${routeVersion ? `@${routeVersion.slice(0, 32)}` : ''}`;
  const termsVersion = capability === 'operator-decision' ? operatorPolicy.provider.termsVersion
    : capability === 'companion-text' ? AI_POLICY.companion.termsVersion
      : capability === 'research-text' ? AI_POLICY.research.termsVersion
        : capability === 'career-intelligence' ? `${AI_POLICY.career.consentTermsVersion}:${routeVersion ?? ''}`
          : fixedProfile;
  const policyVersion = routing ? AGENT_ROUTING_POLICY_VERSION : capability === 'operator-decision' ? operatorPolicy.version
    : capability === 'companion-text' ? AI_POLICY.companion.policyVersion
      : capability === 'research-text' ? AI_POLICY.research.policyVersion : fixedProfile;
  const group = routing ? AI_POLICY.agentRouting.groups[routing.group] : undefined;
  const profile: ProviderProfile = {
    capability, enabled, configured, provider: configured ? 'gemini' : 'disabled', model: configured || routing ? model! : null,
    projectId: configured || routing ? project?.projectId ?? null : null, apiKey: configured ? project!.apiKey : null, routeVersion,
    profileVersion: routing ? capability === 'operator-decision' ? operatorPolicy.provider.profileVersion : routeStrategyProfileVersion(route) : fixedProfile,
    termsVersion, policyVersion, requiredScope: scope,
    timeoutMs: hydrogenOnly ? capability === 'research-text' ? 37_000 : 27_000
      : capability === 'operator-decision' || capability === 'companion-text' ? 90_000
      : capability === 'research-text' ? AI_POLICY.research.timeoutMs
        : capability === 'career-intelligence' ? AI_POLICY.generation.careerTimeoutMs : AI_POLICY.generation.timeoutMs,
    maxPromptBytes: capability === 'operator-decision' ? AI_POLICY.operator.provider.maxProtocolBytes
      : capability === 'companion-text' ? COMPANION_BOUNDS.requestBytes
        : capability === 'research-text' ? 96_000 : AI_POLICY.generation.maxPromptBytes,
    maxSchemaBytes: AI_POLICY.generation.maxSchemaBytes,
    maxInputTokens: capability === 'operator-decision' ? operatorPolicy.provider.maxInputTokens
      : capability === 'companion-text' ? COMPANION_BOUNDS.inputTokens
        : capability === 'research-text' ? AI_POLICY.research.maxInputTokens : 8_000,
    maxOutputTokens: capability === 'companion-text' ? COMPANION_BOUNDS.answerTokens
      : capability === 'operator-decision' ? operatorPolicy.provider.maxOutputTokens
        : capability === 'research-text' ? AI_POLICY.research.maxOutputTokens
          : capability === 'career-intelligence' ? AI_POLICY.generation.careerMaxOutputTokens : AI_POLICY.generation.maxOutputTokens,
    limits,
    ...(routing ? { routingGroup: routing.group, routingReason: routing.reason, routingPolicyVersion: AGENT_ROUTING_POLICY_VERSION,
      routingProfileVersion: group!.profileVersion, approvalVersion: group!.approvalVersion, agentCapability: routing.agentCapability,
      ...(eligibility ? { eligibilityState: eligibility.state, qualificationVersion: eligibility.qualificationVersion,
        quotaBucketId: eligibility.bucketId } : {}), agentRoutingEnabled: routingEnabled } : { agentRoutingEnabled: routingEnabled }),
    thinkingLevel: model ? AI_POLICY.agentRouting.thinkingLevels[model] : undefined,
    freeTier: Boolean(project),
    pricing: hydrogenOnly ? { version: 'gemini-hydrogen-free-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n,
      requestMicros: 0n, actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n }
      : { version: routing ? group!.pricingVersion : capability === 'career-intelligence' ? 'career-ai-flat-v1' : AI_POLICY.operator.budget.pricingVersion,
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

function routeStrategyProfileVersion(route: GeminiRoute | undefined): string {
  return `${AI_POLICY.agentRouting.profileVersion}${route?.routingFingerprint ? `@${route.routingFingerprint.slice(0, 32)}` : ''}`;
}

export function loadAiPolicy(env: Env = process.env, authorityActive = false) {
  const geminiEnabled = geminiRoutingEnabled(env);
  const hydrogenOnly = hydrogenRoutingEnabled(env);
  const providerDispatchEnabled = env.AI_PROVIDER_DISPATCH_ENABLED === 'true'
    || (env.AI_PROVIDER_DISPATCH_ENABLED === undefined && env.NODE_ENV === 'development');
  const agentRoutingEnabled = geminiEnabled && !hydrogenOnly && env.NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED === 'true';
  const route = geminiEnabled ? loadGeminiRoute(env) : undefined;
  const allowedActors = (value: string | undefined) => value?.trim().split(',').map((item) => item.trim()).filter(Boolean) ?? [];
  const operatorApprovals: readonly string[] = [AI_POLICY.operator.approvalVersion, AI_POLICY.operator.publicGoalCatalog.approvalVersion];
  const invalidEnv = invalidAiEnvironmentKeys(env);
  const operatorEnabled = env.NODE_ENV === 'development' && env.NEXEDU_OPERATOR_ENABLED === 'true'
    && operatorApprovals.includes(env.NEXEDU_OPERATOR_APPROVED_POLICY ?? '')
    && env.NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED === 'true'
    && !invalidEnv.some((key) => key.startsWith('NEXEDU_OPERATOR_'));
  const companionMode = env.NEXEDU_COMPANION_ENABLED === 'true' && env.NODE_ENV === 'development'
    && (env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase() ?? 'gemini') === 'gemini'
    && env.NEXEDU_COMPANION_APPROVED_POLICY === AI_POLICY.companion.approvalVersion
    && env.NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED === 'true'
    && !invalidEnv.some((key) => key.startsWith('NEXEDU_COMPANION_') || key === 'COMPANION_APPROVED_SOURCE_USE_BASES') ? 'GEMINI' : 'OFF';
  const publicGoalCatalog = env.NEXEDU_OPERATOR_APPROVED_POLICY === AI_POLICY.operator.publicGoalCatalog.approvalVersion;
  const operatorModel = hydrogenOnly ? HYDROGEN_MODEL : publicGoalCatalog ? AI_POLICY.geminiTasks['creator-metadata'] : AI_POLICY.geminiTasks.operator;
  const operatorProviderMeta = publicGoalCatalog ? {
    model: operatorModel, profileVersion: AI_POLICY.operator.publicGoalCatalog.profileVersion,
    termsVersion: AI_POLICY.operator.publicGoalCatalog.termsVersion,
    disclosure: 'Reviewed technology-learning goal and observed public NexEdu Catalog context are sent to Google Gemini under free-tier zero-cost constraints. https://ai.google.dev/terms',
  } : { ...AI_POLICY.operator.providerProfile, model: hydrogenOnly ? HYDROGEN_MODEL : AI_POLICY.operator.providerProfile.model };
  const operatorProviderEnabled = Boolean(providerDispatchEnabled && operatorEnabled && route?.projects.length && env.CACHE_REDIS_URL?.trim()
    && env.NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED === 'true');
  let operatorProfileVersion: string = operatorProviderMeta.profileVersion;
  if (operatorProviderEnabled && route?.fingerprint) {
    const bindingPayload = { id: 'gemini', model: agentRoutingEnabled ? AI_POLICY.agentRouting.policyVersion : operatorProviderMeta.model,
      terms: operatorProviderMeta.termsVersion,
      disclosure: operatorProviderMeta.disclosure, bound: AI_POLICY.operator.provider.inputTokenBoundVersion,
      input: AI_POLICY.operator.provider.maxInputTokens, output: AI_POLICY.operator.provider.maxOutputTokens,
      protocolBytes: AI_POLICY.operator.provider.maxProtocolBytes, budget: AI_POLICY.operator.budget,
      geminiRouteFingerprint: agentRoutingEnabled ? route.routingFingerprint : route.fingerprint,
      ...(publicGoalCatalog ? { approval: AI_POLICY.operator.publicGoalCatalog.approvalVersion,
        policy: AI_POLICY.operator.publicGoalCatalog.policyVersion, purpose: AI_POLICY.operator.publicGoalCatalog.purpose,
        operatorVersion: AI_POLICY.operator.version, manifestVersion: AI_POLICY.operator.manifestVersion } : {}) };
    operatorProfileVersion = `${agentRoutingEnabled ? AI_POLICY.agentRouting.profileVersion : operatorProviderMeta.profileVersion}`
      + `@${createHash('sha256').update(JSON.stringify(bindingPayload)).digest('hex').slice(0, 32)}`;
  }
  let operatorPolicy = { ...AI_POLICY.operator, enabled: operatorEnabled,
    allowApply: operatorEnabled && env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true',
    allowedActors: allowedActors(env.NEXEDU_OPERATOR_ALLOWED_ACTORS),
    providerEnabled: operatorProviderEnabled,
    profileVersion: operatorProfileVersion,
    fixtureTextHashes: undefined as readonly string[] | undefined,
    evaluationProfile: undefined as { mode: 'DETERMINISTIC' | 'AI_WORKFLOW'; batchId: string; batchStartDay: Date; profileVersion: string; allowedActors: readonly string[] } | undefined,
    provider: { id: (operatorProviderEnabled ? 'gemini' : 'disabled') as 'gemini' | 'groq' | 'disabled', ...AI_POLICY.operator.provider,
      model: operatorProviderMeta.model as string, profileVersion: operatorProfileVersion, termsVersion: operatorProviderMeta.termsVersion as string,
      disclosure: operatorProviderMeta.disclosure, apiKey: '' } };
  const companionProviderEnabled = providerDispatchEnabled && companionMode === 'GEMINI' && Boolean(route?.projects.length
    && env.CACHE_REDIS_URL?.trim() && authorityActive);
  const capabilities = Object.keys({ 'creator-metadata': 1, 'creator-metadata-titles': 1, 'career-intelligence': 1,
    'draft-assistance': 1, 'companion-text': 1, 'operator-decision': 1, 'research-text': 1 }) as AiCapability[];
  const capabilityCandidates = Object.fromEntries(capabilities.map((capability) => [capability,
    (hydrogenOnly ? [HYDROGEN_MODEL] : AI_POLICY.geminiTaskChains[capability] as readonly GeminiModel[]).flatMap((model) =>
      projectsFor(route).map(project => statelessFallbackProfile(makeProfile(capability, env, route,
        authorityActive && providerDispatchEnabled, operatorPolicy, project, undefined, model), env)))])) as Record<AiCapability, ProviderProfile[]>;
  if (!geminiEnabled && providerDispatchEnabled && env.NODE_ENV === 'development' && env.CACHE_REDIS_URL?.trim()) {
    for (const capability of capabilities) {
      if (capability === 'draft-assistance'
        || capability === 'operator-decision' && !operatorEnabled
        || capability === 'companion-text' && companionMode === 'OFF'
        || capability === 'career-intelligence' && env.CAREER_AI_ENABLED !== 'true'
        || capability === 'research-text' && env.NEXEDU_RESEARCH_ENABLED === 'false') continue;
      const base = { ...capabilityCandidates[capability][0]!, configured: true, agentRoutingEnabled: false };
      const groq = loadGroqProfile(base, GROQ_MODEL, authorityActive, 'SERVING', env);
      const vibi = loadVibiServingProfile(base, authorityActive, env);
      capabilityCandidates[capability] = (capability === 'research-text' ? [vibi, groq] : [groq, vibi])
        .filter((profile): profile is ProviderProfile => Boolean(profile));
      if (!capabilityCandidates[capability].length) capabilityCandidates[capability] = [{ ...base, configured: false }];
      if (capability === 'operator-decision' && groq) {
        operatorPolicy = { ...operatorPolicy, providerEnabled: true, profileVersion: groq.profileVersion,
          provider: { ...operatorPolicy.provider, id: 'groq', model: GROQ_MODEL, profileVersion: groq.profileVersion,
            termsVersion: groq.termsVersion, disclosure: groq.disclosure } };
      }
    }
  }
  const companionPrimary = capabilityCandidates['companion-text'][0];
  const companionEnabled = companionProviderEnabled || companionPrimary?.provider === 'groq' && companionPrimary.enabled;
  const routedProfiles = (capability: AiCapability, agentCapability: AgentRoutingCapability,
    group: AgentRoutingDecisionV1['group']) => (AI_POLICY.agentRouting.groups[group].models as readonly GeminiModel[])
      .flatMap((model) => projectsFor(route).map((project) => {
        const profile = makeProfile(capability, env, route, authorityActive && providerDispatchEnabled, operatorPolicy, project,
          { model, group, reason: group === 'LIGHTWEIGHT' ? 'SINGLE_STEP' : 'COMPLEX_REASONING', agentCapability });
        return hasEquivalentAgentModelPair(route, model) ? profile : { ...profile, configured: false, enabled: false,
          provider: 'disabled' as const, apiKey: null, routeVersion: null, limits: null, eligibilityState: 'DISABLED' as const };
      }));
  const agentRoutingCandidates: Record<AgentRoutingCapability, Record<AgentRoutingDecisionV1['group'], ProviderProfile[]>> = {
    COMPANION_INITIAL: { LIGHTWEIGHT: routedProfiles('companion-text', 'COMPANION_INITIAL', 'LIGHTWEIGHT'),
      ADVANCED: routedProfiles('companion-text', 'COMPANION_INITIAL', 'ADVANCED') },
    COMPANION_READ: { LIGHTWEIGHT: routedProfiles('companion-text', 'COMPANION_READ', 'LIGHTWEIGHT'),
      ADVANCED: routedProfiles('companion-text', 'COMPANION_READ', 'ADVANCED') },
    OPERATOR: { LIGHTWEIGHT: routedProfiles('operator-decision', 'OPERATOR', 'LIGHTWEIGHT'),
      ADVANCED: routedProfiles('operator-decision', 'OPERATOR', 'ADVANCED') },
  };
  const agentRouteVersion = route?.routingFingerprint ? `@${route.routingFingerprint.slice(0, 32)}` : '';
  const companionProfileVersion = agentRoutingEnabled ? `${AI_POLICY.agentRouting.profileVersion}${agentRouteVersion}`
    : capabilityCandidates['companion-text'][0]?.profileVersion ?? AI_POLICY.companion.profileVersion;
  return {
    operator: operatorPolicy,
    companion: { ...AI_POLICY.companion, enabled: companionEnabled, profileVersion: companionProfileVersion,
      termsVersion: companionPrimary?.provider === 'groq' ? companionPrimary.termsVersion : AI_POLICY.companion.termsVersion,
      mode: companionEnabled ? 'GEMINI' : 'OFF', allowedActors: allowedActors(env.NEXEDU_COMPANION_ALLOWED_ACTORS),
      providerEnabled: companionEnabled, agentRoutingEnabled },
    profiles: capabilities.map((capability) => capabilityCandidates[capability][0]!), capabilityCandidates,
    agentRouting: { enabled: agentRoutingEnabled, policyVersion: AGENT_ROUTING_POLICY_VERSION,
      profileVersion: AI_POLICY.agentRouting.profileVersion, qualification: loadAgentRoutingQualification(env) },
    agentRoutingCandidates,
  };
}

export function isResearchGraphEnabled(actorId?: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NEXEDU_RESEARCH_ENABLED === 'false') return false;
  const scopedActors = (env.NEXEDU_RESEARCH_GRAPH_ACTORS ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const scopedDefault = env.NODE_ENV === 'development' && scopedActors.length > 0;
  if (env.NEXEDU_RESEARCH_GRAPH_ENABLED === undefined ? !scopedDefault : env.NEXEDU_RESEARCH_GRAPH_ENABLED !== 'true') return false;
  if (scopedActors.length > 0) {
    return Boolean(actorId && scopedActors.includes(actorId));
  }
  return true;
}

export function isResearchV2Enabled(actorId?: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const enabled = env.NEXEDU_RESEARCH_V2_ENABLED ?? String(env.NODE_ENV === 'development'
    && Boolean(env.NEXEDU_RESEARCH_GRAPH_ACTORS?.split(',').some(actor => actor.trim())));
  return isResearchGraphEnabled(actorId, env) && enabled === 'true';
}

export function isResearchBackupEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV !== 'development') return false;
  if (env.NEXEDU_RESEARCH_ENABLED === 'false') return false;
  const base = loadAiPolicy(env, true).capabilityCandidates['research-text'][0];
  return Boolean(base?.enabled && loadGroqProfile(base, GROQ_MODEL, true, 'SERVING', env));
}

export function capabilityScope(capability: AiCapability): string {
  return capability === 'creator-metadata' || capability === 'creator-metadata-titles' ? 'ai:metadata:generate'
    : capability === 'career-intelligence' ? 'ai:career:generate'
      : capability === 'operator-decision' ? 'ai:operator:use'
        : capability === 'companion-text' ? 'ai:companion:use'
          : capability === 'research-text' ? 'ai:research:use' : 'ai:draft-assistance:generate';
}
