import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  COMPANION_BOUNDS,
  companionGenerationInputSchema,
  companionReadDecisionInputV1Schema,
  type AgentRoutingCapability,
  type AgentRoutingDecisionV1,
  type AgentRoutingRequirementsV1,
  type AiCapability,
} from '@lms/types';
import { loadDeepSeekBinding } from './deepseek-binding.js';
import { loadCanonicalRoutes, type CanonicalRoutes, type ResolvedRouteSnapshotV1 } from './canonical-routes.js';
import {
  buildSafeProviderDiagnostics,
  DEFAULT_GROQ_COMPLETIONS_URL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_VIBI_COMPLETIONS_URL,
  resolveConfiguredProviderForCapability,
  validateProviderConfiguration,
  type ActiveProviderId,
  type ProviderProtocol,
  type ReasoningEffort,
  type ResolvedCapabilityProviderConfig,
} from './provider-config.js';

export {
  buildSafeProviderDiagnostics,
  DEFAULT_GROQ_BASE_URL,
  DEFAULT_GROQ_COMPLETIONS_URL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_VIBI_COMPLETIONS_URL,
  resolveConfiguredProviderForCapability,
  validateProviderConfiguration,
  type ActiveProviderId,
  type ProviderCapabilitiesConfig,
  type ProviderConfigValidationResult,
  type ProviderProtocol,
  type ProviderScopeKey,
  type ReasoningEffort,
  type ResolvedCapabilityProviderConfig,
  type SafeProviderDiagnostic,
} from './provider-config.js';

export const AI_POLICY = {
  agentRouting: {
    policyVersion: 'agent-model-routing-v1',
    profileVersion: 'agent-strategy-v1',
    approvalVersion: 'agent-model-routing-approved-v1',
  },
  providerFunctionTimeoutMs: 90_000,
  /** @deprecated Alias retained for existing call sites; use providerFunctionTimeoutMs. */
  geminiFunctionTimeoutMs: 90_000,
  generation: {
    timeoutMs: 30_000,
    careerTimeoutMs: 35_000,
    maxPromptBytes: 24_000,
    maxSchemaBytes: 16_000,
    maxOutputTokens: 2_000,
    careerMaxOutputTokens: 4_000,
    maxCountResponseBytes: 16_000,
  },
  operator: {
    version: 'part2-development-fixture-v1',
    manifestVersion: 'part2-public-skills-v2',
    profileVersion: 'operator-general-v2',
    termsVersion: 'operator-terms-v1',
    approvalVersion: 'operator-development-v1',
    publicGoalCatalog: {
      approvalVersion: 'operator-public-goal-catalog-development-v1',
      policyVersion: 'operator-public-goal-catalog-v1',
      purpose: 'PUBLIC_GOAL_CATALOG',
      profileVersion: 'operator-public-goal-v1',
      termsVersion: 'operator-public-goal-terms-v1',
    },
    maxLiveTasks: 20,
    maxActorTasks: 8,
    maxSlots: 2,
    taskTtlMs: 86_400_000,
    workingTtlMs: 604_800_000,
    metadataTtlMs: 2_592_000_000,
    maxCalls: 8,
    maxTools: 12,
    maxActiveMs: 120_000,
    leaseMs: 30_000,
    provider: {
      inputTokenBoundVersion: 'provider-token-bound-v1',
      termsVersion: 'operator-terms-v1',
      maxInputTokens: 128_000,
      maxProtocolBytes: 48_000,
      maxOutputTokens: 2_000,
    },
    providerProfile: {
      model: DEFAULT_GROQ_MODEL,
      profileVersion: 'operator-general-v2',
      termsVersion: 'operator-terms-v1',
      disclosure: 'Mục tiêu học tập đã được bạn rà soát sẽ được gửi tới đối tác AI được ủy quyền để xử lý.',
    },
    budget: {
      freeTierOnly: false,
      pricingVersion: 'provider-reported-usage-v1',
      inputMicrosPerMillion: '1000',
      outputMicrosPerMillion: '1000',
      maxTaskUsdMicros: '1000000',
      maxActorDailyUsdMicros: '1000000',
      maxGlobalDailyUsdMicros: '20000000',
      maxBatchUsdMicros: '15000000',
      reservationTtlMs: 30_000,
    },
  },
  companion: {
    approvalVersion: 'companion-general-v1',
    profileVersion: 'companion-general-live-dev-v1',
    termsVersion: 'companion-general-consent-v2',
    policyVersion: 'student-public-general-v2',
    sourceUse: 'AUTHORIZED_CONTEXT',
    contextPolicy: {
      maxRefs: 5,
      lanes: { public: true, ownedRoadmap: true, enrolledLesson: true },
      policyVersion: 'companion-context-authorized-v1',
    },
    practicePolicy: {
      maxQuestions: 5,
      modes: ['MCQ', 'SHORT_ANSWER'],
      generalEnabled: false,
      contextualEnabled: false,
      policyVersion: 'companion-practice-off-v1',
    },
    imagePolicy: {
      enabled: false,
      termsVersion: 'companion-image-purpose-off-v1',
      profileVersion: 'companion-image-profile-off-v1',
    },
    payloadRetentionDays: COMPANION_BOUNDS.payloadRetentionDays,
    metadataRetentionDays: COMPANION_BOUNDS.metadataRetentionDays,
  },
  career: {
    profileVersion: 'career-ai-general-v2',
    consentTermsVersion: 'career-general-reviewed-v2',
    disclosure: 'Nội dung đã được bạn rà soát sẽ được gửi tới nhà cung cấp AI được chọn để phân tích. Hãy xóa thông tin cá nhân hoặc nhạy cảm không cần thiết trước khi đồng ý; dữ liệu đã gửi không thể thu hồi.',
    reservedUsdMicros: 80_000n,
    actorDailyUsdMicros: 1_000_000n,
    globalDailyUsdMicros: 20_000_000n,
  },
  research: {
    policyVersion: 'research-development-v1',
    profileVersion: 'research-general-v2',
    termsVersion: 'research-general-consent-v2',
    backupEnabled: false,
    maxInputTokens: 96_000,
    maxOutputTokens: 12_000,
    timeoutMs: 180_000,
    disclosure: 'Mục tiêu nghiên cứu và nguồn công khai đã được phê duyệt sẽ được gửi tới đối tác AI được ủy quyền theo giới hạn hiện hành.',
  },
} as const;

export type ProviderRateLimits = { rpm: number; tpm: number; rpd?: number };
export type AgentModelEligibility = {
  capabilities: AgentRoutingCapability[];
  state: 'DISABLED' | 'QUALIFICATION_ONLY' | 'ENABLED';
  qualificationVersion: string;
  bucketId: string;
};

export type ProviderProfile = {
  capability: AiCapability;
  enabled: boolean;
  configured: boolean;
  provider: ActiveProviderId | 'disabled';
  protocol?: ProviderProtocol;
  logicalModelId?: string;
  gatewayId?: string;
  endpoint?: string;
  accountAlias?: string;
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
  limits: ProviderRateLimits | null;
  tokensPerDay?: number;
  reasoningEffort?: ReasoningEffort;
  supportsTools?: boolean;
  supportsStructuredOutputs?: boolean;
  supportsStreaming?: boolean;
  pinnedPublicHttps?: boolean;
  configSource?: 'ENV_OVERRIDE' | 'GROQ_DEFAULT' | 'DEEPSEEK_DEFAULT' | 'DISABLED' | 'CANONICAL_V1';
  canonicalRoute?: ResolvedRouteSnapshotV1;
  accountMaxConcurrency?: number;
  routingGroup?: 'LIGHTWEIGHT' | 'ADVANCED';
  routingReason?: AgentRoutingDecisionV1['reason'];
  routingPolicyVersion?: string;
  routingProfileVersion?: string;
  approvalVersion?: string;
  agentCapability?: AgentRoutingCapability;
  eligibilityState?: AgentModelEligibility['state'];
  qualificationVersion?: string;
  quotaBucketId?: string;
  agentRoutingEnabled?: boolean;
  freeTier?: boolean;
  pricing: {
    version: string;
    inputMicrosPerMillion: bigint;
    outputMicrosPerMillion: bigint;
    requestMicros: bigint;
    actorDailyUsdMicros: bigint;
    projectDailyUsdMicros: bigint;
    globalDailyUsdMicros: bigint;
    textOutputMicrosPerMillion?: bigint;
    cachedInputMicrosPerMillion?: bigint;
  };
  disclosure: string;
};

export const AGENT_ROUTING_POLICY_VERSION = AI_POLICY.agentRouting.policyVersion;

export function deriveAgentRoutingRequirements(
  capability: AgentRoutingCapability,
  inputSchema: string,
  input: unknown,
  advanced = false,
): AgentRoutingRequirementsV1 {
  if (capability === 'COMPANION_INITIAL' && inputSchema === 'companion.generation.v1') {
    const parsed = companionGenerationInputSchema.safeParse(input);
    if (!parsed.success) throw new TypeError('INVALID_AGENT_ROUTING_INPUT');
    const sourceCount = new Set(parsed.data.passages.map(({ refId }) => refId)).size;
    return {
      version: 1, mode: 'SINGLE_STEP', sourceCount, requiresSynthesis: sourceCount >= 2,
      unresolvedReferent: false, reasoning: advanced ? 'COMPLEX' : 'STANDARD',
    };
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
    return {
      version: 1, mode: composed ? 'COMPOSED' : 'SINGLE_STEP', sourceCount,
      requiresSynthesis: composed && sourceCount >= 2,
      unresolvedReferent: !composed && parsed.data.displayedRefs.length > 1, reasoning: 'STANDARD',
    };
  }
  if (capability === 'OPERATOR' && inputSchema === 'operator.decision.v1' && typeof input === 'object' && input !== null
    && !Array.isArray(input)) {
    const sourceRefs = (input as Record<string, unknown>).sourceRefs;
    if (Array.isArray(sourceRefs) && sourceRefs.length <= 100 && sourceRefs.every((ref) => typeof ref === 'string' && ref.length > 0 && ref.length <= 200)) {
      const sourceCount = Math.min(32, new Set(sourceRefs).size);
      return {
        version: 1, mode: 'SINGLE_STEP', sourceCount, requiresSynthesis: sourceCount >= 2,
        unresolvedReferent: false, reasoning: 'STANDARD',
      };
    }
  }
  throw new TypeError('INVALID_AGENT_ROUTING_INPUT');
}

export function resolveAgentRouting(requirements?: AgentRoutingRequirementsV1): AgentRoutingDecisionV1 {
  const reason: AgentRoutingDecisionV1['reason'] = requirements?.mode === 'COMPOSED' ? 'COMPOSED'
    : requirements?.requiresSynthesis && requirements.sourceCount >= 2 ? 'MULTI_SOURCE'
      : requirements?.unresolvedReferent ? 'ENTITY_RESOLUTION'
        : requirements?.reasoning === 'COMPLEX' ? 'COMPLEX_REASONING' : 'SINGLE_STEP';
  return {
    version: 1,
    group: reason === 'SINGLE_STEP' ? 'LIGHTWEIGHT' : 'ADVANCED',
    reason,
    policyVersion: AGENT_ROUTING_POLICY_VERSION,
  };
}

type Env = Record<string, string | undefined>;
export const GROQ_MODEL = DEFAULT_GROQ_MODEL;
export type GroqModel = typeof GROQ_MODEL;
export const GROQ_COMPLETIONS_URL = DEFAULT_GROQ_COMPLETIONS_URL;
export const VIBI_COMPLETIONS_URL = DEFAULT_VIBI_COMPLETIONS_URL;
export const VIBI_MODELS = ['deepseek-v4-flash', 'qwen3.8-flash'] as const;
export type VibiModel = typeof VIBI_MODELS[number];
export const VIBI_DEEPSEEK_MODEL = VIBI_MODELS[0];

const ELIGIBLE_CAPABILITIES = new Set<AiCapability>([
  'research-text', 'companion-text', 'operator-decision',
  'career-intelligence', 'creator-metadata', 'creator-metadata-titles',
]);

function capabilityDefaults(capability: AiCapability): {
  requiredScope: string;
  policyVersion: string;
  profileVersion: string;
  termsVersion: string;
  maxPromptBytes: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
  disclosure: string;
} {
  const requiredScope = capabilityScope(capability);
  if (capability === 'companion-text') {
    return {
      requiredScope,
      policyVersion: AI_POLICY.companion.policyVersion,
      profileVersion: AI_POLICY.companion.profileVersion,
      termsVersion: AI_POLICY.companion.termsVersion,
      maxPromptBytes: COMPANION_BOUNDS.requestBytes,
      maxInputTokens: COMPANION_BOUNDS.inputTokens,
      maxOutputTokens: COMPANION_BOUNDS.answerTokens,
      timeoutMs: 75_000,
      disclosure: 'Nội dung bạn gửi trong lượt này sẽ được gửi tới đối tác AI được ủy quyền để xử lý.',
    };
  }
  if (capability === 'operator-decision') {
    return {
      requiredScope,
      policyVersion: AI_POLICY.operator.version,
      profileVersion: AI_POLICY.operator.providerProfile.profileVersion,
      termsVersion: AI_POLICY.operator.providerProfile.termsVersion,
      maxPromptBytes: AI_POLICY.operator.provider.maxProtocolBytes,
      maxInputTokens: AI_POLICY.operator.provider.maxInputTokens,
      maxOutputTokens: AI_POLICY.operator.provider.maxOutputTokens,
      timeoutMs: 75_000,
      disclosure: AI_POLICY.operator.providerProfile.disclosure,
    };
  }
  if (capability === 'research-text') {
    return {
      requiredScope,
      policyVersion: AI_POLICY.research.policyVersion,
      profileVersion: AI_POLICY.research.profileVersion,
      termsVersion: AI_POLICY.research.termsVersion,
      maxPromptBytes: 256_000,
      maxInputTokens: AI_POLICY.research.maxInputTokens,
      maxOutputTokens: AI_POLICY.research.maxOutputTokens,
      timeoutMs: AI_POLICY.research.timeoutMs,
      disclosure: AI_POLICY.research.disclosure,
    };
  }
  if (capability === 'career-intelligence') {
    return {
      requiredScope,
      policyVersion: AI_POLICY.career.profileVersion,
      profileVersion: AI_POLICY.career.profileVersion,
      termsVersion: AI_POLICY.career.consentTermsVersion,
      maxPromptBytes: AI_POLICY.generation.maxPromptBytes,
      maxInputTokens: 8_000,
      maxOutputTokens: AI_POLICY.generation.careerMaxOutputTokens,
      timeoutMs: AI_POLICY.generation.careerTimeoutMs,
      disclosure: AI_POLICY.career.disclosure,
    };
  }
  return {
    requiredScope,
    policyVersion: `creator-metadata-${capability === 'creator-metadata-titles' ? 'titles-' : ''}v2`,
    profileVersion: `creator-metadata-${capability === 'creator-metadata-titles' ? 'titles-' : ''}v2`,
    termsVersion: `creator-metadata-${capability === 'creator-metadata-titles' ? 'titles-' : ''}v2`,
    maxPromptBytes: AI_POLICY.generation.maxPromptBytes,
    maxInputTokens: 8_000,
    maxOutputTokens: AI_POLICY.generation.maxOutputTokens,
    timeoutMs: AI_POLICY.generation.timeoutMs,
    disclosure: 'Nội dung đã được Creator rà soát sẽ được gửi tới đối tác AI được ủy quyền để xử lý.',
  };
}

function makeDisabledProfile(capability: AiCapability): ProviderProfile {
  const defaults = capabilityDefaults(capability);
  return {
    capability,
    enabled: false,
    configured: false,
    provider: 'disabled',
    model: null,
    projectId: null,
    apiKey: null,
    routeVersion: null,
    profileVersion: capability === 'draft-assistance' ? 'draft-assistance-off-v1' : defaults.profileVersion,
    termsVersion: capability === 'draft-assistance' ? 'draft-assistance-off-v1' : defaults.termsVersion,
    policyVersion: capability === 'draft-assistance' ? 'draft-assistance-off-v1' : defaults.policyVersion,
    requiredScope: defaults.requiredScope,
    timeoutMs: defaults.timeoutMs,
    maxPromptBytes: capability === 'draft-assistance' ? 0 : defaults.maxPromptBytes,
    maxSchemaBytes: AI_POLICY.generation.maxSchemaBytes,
    maxInputTokens: capability === 'draft-assistance' ? 0 : defaults.maxInputTokens,
    maxOutputTokens: capability === 'draft-assistance' ? 0 : defaults.maxOutputTokens,
    limits: null,
    configSource: 'DISABLED',
    agentRoutingEnabled: false,
    pricing: {
      version: 'disabled-v1',
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      requestMicros: 0n,
      actorDailyUsdMicros: 0n,
      projectDailyUsdMicros: 0n,
      globalDailyUsdMicros: 0n,
    },
    disclosure: capability === 'draft-assistance' ? '' : defaults.disclosure,
  };
}

function fromResolvedConfig(
  base: ProviderProfile,
  resolved: ResolvedCapabilityProviderConfig,
  authorityActive: boolean,
): ProviderProfile {
  return {
    ...base,
    provider: resolved.provider,
    protocol: resolved.protocol,
    logicalModelId: resolved.logicalModelId,
    gatewayId: resolved.gatewayId,
    endpoint: resolved.endpoint,
    accountAlias: resolved.accountAlias,
    projectId: resolved.accountAlias,
    model: resolved.model,
    apiKey: resolved.apiKey,
    configured: true,
    enabled: authorityActive,
    routeVersion: resolved.routeVersion,
    profileVersion: resolved.profileVersion,
    termsVersion: resolved.termsVersion,
    eligibilityState: 'ENABLED',
    freeTier: resolved.freeTier,
    reasoningEffort: resolved.reasoningEffort,
    supportsTools: resolved.capabilities.tools,
    supportsStructuredOutputs: resolved.capabilities.structuredOutputs,
    supportsStreaming: resolved.capabilities.streaming,
    pinnedPublicHttps: resolved.capabilities.pinnedPublicHttps,
    configSource: resolved.source,
    limits: resolved.limits,
    ...(resolved.tokensPerDay !== undefined ? { tokensPerDay: resolved.tokensPerDay } : {}),
    timeoutMs: resolved.timeoutMs,
    maxPromptBytes: resolved.maxPromptBytes,
    maxInputTokens: resolved.maxInputTokens,
    maxOutputTokens: resolved.maxOutputTokens,
    agentRoutingEnabled: false,
    pricing: {
      version: `${resolved.provider}-reported-usage-v1`,
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      requestMicros: 0n,
      actorDailyUsdMicros: 0n,
      projectDailyUsdMicros: 0n,
      globalDailyUsdMicros: 0n,
    },
    disclosure: resolved.disclosure,
  };
}

export function loadDeepSeekServingProfile(
  base: ProviderProfile,
  authorityActive: boolean,
  env: Env = process.env,
): ProviderProfile | undefined {
  const binding = loadDeepSeekBinding(env);
  if ((env.NODE_ENV !== 'development' && !(env.NODE_ENV === 'production' && env.AI_PROVIDER_DISPATCH_ENABLED === 'true'))
    || env.AI_QUALIFICATION_MODE || env.AI_PROVIDER_DISPATCH_ENABLED === 'false'
    || !binding || !ELIGIBLE_CAPABILITIES.has(base.capability) || !base.configured) return undefined;
  const { apiKey, model, endpoint, logicalModelId, gatewayId, accountAlias } = binding;
  const termsVersion = 'deepseek-authorized-processing-v1';
  const routeVersion = createHash('sha256').update(JSON.stringify([
    accountAlias, endpoint, model, logicalModelId, termsVersion,
    createHash('sha256').update(apiKey).digest('hex'),
  ])).digest('hex');
  return {
    ...base,
    provider: 'deepseek',
    protocol: 'openai-chat-completions',
    logicalModelId,
    gatewayId,
    endpoint,
    accountAlias,
    projectId: accountAlias,
    model,
    apiKey,
    enabled: authorityActive,
    routeVersion,
    freeTier: false,
    limits: null,
    supportsTools: true,
    supportsStructuredOutputs: false,
    supportsStreaming: base.capability === 'research-text',
    pinnedPublicHttps: true,
    configSource: 'DEEPSEEK_DEFAULT',
    profileVersion: `deepseek-v1@${routeVersion.slice(0, 32)}`,
    termsVersion,
    eligibilityState: 'ENABLED',
    timeoutMs: base.capability === 'research-text' ? 180_000
      : base.capability === 'career-intelligence' ? AI_POLICY.generation.careerTimeoutMs : 30_000,
    maxPromptBytes: base.capability === 'research-text' ? 256_000 : base.maxPromptBytes,
    maxInputTokens: base.capability === 'research-text' ? AI_POLICY.research.maxInputTokens : base.maxInputTokens,
    maxOutputTokens: base.capability === 'research-text' ? AI_POLICY.research.maxOutputTokens : base.maxOutputTokens,
    pricing: {
      version: 'deepseek-reported-usage-v1',
      requestMicros: 0n,
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      actorDailyUsdMicros: 0n,
      projectDailyUsdMicros: 0n,
      globalDailyUsdMicros: 0n,
    },
    disclosure: 'Nội dung bạn đã rà soát cho chức năng này sẽ được gửi tới đối tác AI được ủy quyền để xử lý.',
  };
}

const vibiModelConfig = z.object({
  contextTokens: z.number().int().positive().max(2_000_000),
  maxOutputTokens: z.number().int().positive().max(2_000_000),
  inputMicrosPerMillion: z.number().int().positive().max(1_000_000_000),
  outputMicrosPerMillion: z.number().int().positive().max(1_000_000_000),
  cachedInputMicrosPerMillion: z.number().int().nonnegative().max(1_000_000_000).optional(),
}).strict().refine((config) => config.maxOutputTokens < config.contextTokens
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

export function loadVibiQualificationProfile(
  base: ProviderProfile,
  model: VibiModel,
  caps: {
    accountAlias: string;
    termsVersion: string;
    maxInputTokensPerCall: number;
    maxOutputTokensPerCall: number;
    maxUsdMicros: number;
  },
  env: Env = process.env,
): ProviderProfile | undefined {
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
    ...base,
    provider: 'vibi',
    protocol: 'openai-chat-completions',
    endpoint: VIBI_COMPLETIONS_URL,
    accountAlias,
    projectId: accountAlias,
    model,
    apiKey: key,
    configured: true,
    enabled: true,
    routeVersion,
    freeTier: false,
    supportsTools: true,
    supportsStructuredOutputs: false,
    supportsStreaming: false,
    pinnedPublicHttps: false,
    profileVersion: 'vibi-qualification-v1',
    termsVersion,
    eligibilityState: 'QUALIFICATION_ONLY',
    limits: { rpm, tpm, rpd },
    tokensPerDay: tpd,
    maxInputTokens,
    maxOutputTokens,
    routingGroup: undefined,
    quotaBucketId: undefined,
    pricing: {
      version: 'vibi-credit-v1',
      requestMicros: 0n,
      inputMicrosPerMillion: BigInt(config.inputMicrosPerMillion),
      outputMicrosPerMillion: BigInt(config.outputMicrosPerMillion),
      ...(config.cachedInputMicrosPerMillion === undefined ? {} : { cachedInputMicrosPerMillion: BigInt(config.cachedInputMicrosPerMillion) }),
      actorDailyUsdMicros: dailyUsdMicros,
      projectDailyUsdMicros: dailyUsdMicros,
      globalDailyUsdMicros: dailyUsdMicros,
    },
    disclosure: 'Dữ liệu tổng hợp hoặc công khai đã duyệt được gửi qua VNAI Pro để kiểm thử.',
  };
}

export function loadGroqProfile(
  base: ProviderProfile,
  model: string | undefined,
  authorityActive: boolean,
  mode: 'SERVING' | 'QUALIFICATION_ONLY',
  env: Env = process.env,
): ProviderProfile | undefined {
  const key = env.GROQ_API_KEY?.trim();
  const accountAlias = env.NEXEDU_GROQ_ACCOUNT_ALIAS?.trim();
  const expectedModel = env.NEXEDU_GROQ_QUALIFIED_MODEL?.trim() || GROQ_MODEL;
  if (env.NODE_ENV !== 'development' || !key || !accountAlias || !/^[a-z0-9][a-z0-9._-]{0,63}$/u.test(accountAlias)
    || !model || model !== expectedModel || env.NEXEDU_GROQ_FREE_TIER_VERIFIED !== 'true'
    || env.AI_PROVIDER_DISPATCH_ENABLED === 'false') return undefined;
  const keyFingerprint = createHash('sha256').update(key).digest('hex');
  const freeTierBinding = createHash('sha256').update(JSON.stringify([accountAlias, model, keyFingerprint])).digest('hex');
  if (env.NEXEDU_GROQ_FREE_TIER_BINDING_SHA256?.trim() !== freeTierBinding) return undefined;
  const serving = mode === 'SERVING';
  if (serving && (env.NEXEDU_GROQ_ZDR_VERIFIED !== 'true'
    || base.capability === 'draft-assistance' || !base.configured
    || (base.capability === 'research-text' && env.NEXEDU_GROQ_RESEARCH_QUALIFIED !== 'true'))) return undefined;
  const routeVersion = createHash('sha256').update(JSON.stringify([mode, accountAlias, model, keyFingerprint])).digest('hex');
  return {
    ...base,
    provider: 'groq',
    protocol: 'openai-chat-completions',
    logicalModelId: model,
    gatewayId: 'groq-default',
    endpoint: GROQ_COMPLETIONS_URL,
    accountAlias,
    projectId: accountAlias,
    model,
    apiKey: key,
    configured: true,
    enabled: authorityActive,
    routeVersion,
    freeTier: true,
    reasoningEffort: base.capability === 'companion-text' ? 'medium' : 'low',
    supportsTools: true,
    supportsStructuredOutputs: true,
    supportsStreaming: false,
    pinnedPublicHttps: false,
    configSource: 'GROQ_DEFAULT',
    profileVersion: `groq-v1@${routeVersion.slice(0, 32)}`,
    termsVersion: 'groq-zdr-general-v1',
    eligibilityState: serving ? 'ENABLED' : 'QUALIFICATION_ONLY',
    limits: { rpm: 30, tpm: 8_000, rpd: 1_000 },
    tokensPerDay: 200_000,
    timeoutMs: base.capability === 'research-text' ? 35_000
      : (base.capability === 'companion-text' || base.capability === 'operator-decision') ? 75_000 : 25_000,
    maxInputTokens: serving ? Math.min(base.maxInputTokens, 8_000) : 2_000,
    maxOutputTokens: serving ? base.maxOutputTokens : Math.min(base.maxOutputTokens, 1_000),
    pricing: {
      version: 'groq-reported-usage-v1',
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      requestMicros: 0n,
      actorDailyUsdMicros: 0n,
      projectDailyUsdMicros: 0n,
      globalDailyUsdMicros: 0n,
    },
    disclosure: 'Nội dung bạn đã rà soát được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.',
  };
}

const runtimeKeys = new Set([
  'NEXEDU_OPERATOR_ENABLED', 'NEXEDU_OPERATOR_ALLOW_APPLY', 'NEXEDU_OPERATOR_APPROVED_POLICY',
  'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED',
  'NEXEDU_COMPANION_ENABLED', 'NEXEDU_COMPANION_PROVIDER', 'NEXEDU_COMPANION_APPROVED_POLICY',
  'NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED',
  'NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED',
]);

export function invalidAiEnvironmentKeys(env: Env, canonicalStatus?: CanonicalRoutes['status'] | null): string[] {
  const invalid = Object.keys(env).filter((key) => env[key] !== undefined && /^NEXEDU_(OPERATOR|COMPANION)_/u.test(key) && !runtimeKeys.has(key));
  for (const key of runtimeKeys) {
    const value = env[key]?.trim();
    if (value && /(?:_ENABLED|_APPROVED|_ALLOW_APPLY)$/.test(key) && !['true', 'false'].includes(value)) invalid.push(key);
  }
  const provider = env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase();
  if (provider && !['disabled', 'groq', 'deepseek', 'openai-compatible', 'scripted'].includes(provider)) {
    invalid.push('NEXEDU_COMPANION_PROVIDER');
  }
  if (env.COMPANION_APPROVED_SOURCE_USE_BASES !== undefined) {
    try {
      const bases: unknown = JSON.parse(env.COMPANION_APPROVED_SOURCE_USE_BASES);
      if (!Array.isArray(bases) || !bases.every((value) => typeof value === 'string' && value.trim().length > 0)) {
        invalid.push('COMPANION_APPROVED_SOURCE_USE_BASES');
      }
    } catch { invalid.push('COMPANION_APPROVED_SOURCE_USE_BASES'); }
  }
  const providerValidation = validateProviderConfiguration(env,canonicalStatus);
  if (!providerValidation.valid) {
    invalid.push(...providerValidation.errors);
  }
  return [...new Set(invalid)].sort();
}

export function loadAiPolicy(env: Env = process.env, authorityActive = false, approvedCatalog?: unknown) {
  const providerDispatchEnabled = env.AI_PROVIDER_DISPATCH_ENABLED === 'true'
    || (env.AI_PROVIDER_DISPATCH_ENABLED === undefined && env.NODE_ENV === 'development');
  const canServeProviders = providerDispatchEnabled && env.NODE_ENV === 'development' && Boolean(env.CACHE_REDIS_URL?.trim());
  const canServeDeepSeek = providerDispatchEnabled && env.NODE_ENV === 'production' && Boolean(env.CACHE_REDIS_URL?.trim());
  const canonicalRoutes = loadCanonicalRoutes(env, (canServeProviders || canServeDeepSeek) && authorityActive, makeDisabledProfile('companion-text'), approvedCatalog);
  const invalidEnv = invalidAiEnvironmentKeys(env,canonicalRoutes?.status ?? null);
  const operatorApproved = env.NEXEDU_OPERATOR_ENABLED === 'true'
    && env.NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED === 'true'
    && !invalidEnv.some((key) => key.startsWith('NEXEDU_OPERATOR_'));

  const capabilities: AiCapability[] = [
    'creator-metadata', 'creator-metadata-titles', 'career-intelligence',
    'draft-assistance', 'companion-text', 'operator-decision', 'research-text',
  ];

  const capabilityCandidates = {} as Record<AiCapability, ProviderProfile[]>;

  for (const capability of capabilities) {
    const baseDisabled = makeDisabledProfile(capability);
    if ((!canServeProviders && !canServeDeepSeek) || capability === 'draft-assistance'
      || (capability === 'research-text' && env.NEXEDU_RESEARCH_ENABLED === 'false')) {
      capabilityCandidates[capability] = [baseDisabled];
      continue;
    }

    const defaults = capabilityDefaults(capability);
    const baseConfigured: ProviderProfile = { ...baseDisabled, configured: true };
    const scoped = resolveConfiguredProviderForCapability(capability, defaults, env);
    if (scoped.overrideActive) {
      const resolved = scoped.config;
      const approved = resolved?.provider === 'groq'
        ? loadGroqProfile(baseConfigured, env.NEXEDU_GROQ_QUALIFIED_MODEL?.trim() || GROQ_MODEL, authorityActive, 'SERVING', env)
        : resolved?.provider === 'deepseek' ? loadDeepSeekServingProfile(baseConfigured, authorityActive, env) : undefined;
      const routeMatches = Boolean(resolved && approved && scoped.errors.length === 0
        && resolved.provider === approved.provider && resolved.protocol === approved.protocol
        && resolved.model === approved.model && resolved.logicalModelId === approved.logicalModelId
        && resolved.endpoint === approved.endpoint
        && resolved.accountAlias === approved.accountAlias && resolved.termsVersion === approved.termsVersion
        && resolved.freeTier === approved.freeTier
        && createHash('sha256').update(resolved.apiKey).digest('hex') === createHash('sha256').update(approved.apiKey ?? '').digest('hex')
        && resolved.capabilities.tools === approved.supportsTools
        && resolved.capabilities.structuredOutputs === approved.supportsStructuredOutputs
        && resolved.capabilities.streaming === approved.supportsStreaming
        && resolved.capabilities.pinnedPublicHttps === approved.pinnedPublicHttps);
      if (resolved && approved && routeMatches) {
        const configured = fromResolvedConfig(baseConfigured, resolved, authorityActive);
        const limits = approved.limits && configured.limits
          ? {
            rpm: Math.min(approved.limits.rpm, configured.limits.rpm),
            tpm: Math.min(approved.limits.tpm, configured.limits.tpm),
            rpd: Math.min(approved.limits.rpd ?? Infinity, configured.limits.rpd ?? Infinity),
          }
          : approved.limits ?? configured.limits;
        const tokensPerDay = approved.tokensPerDay === undefined ? configured.tokensPerDay
          : configured.tokensPerDay === undefined ? approved.tokensPerDay
            : Math.min(approved.tokensPerDay, configured.tokensPerDay);
        capabilityCandidates[capability] = [{
          ...configured,
          ...approved,
          limits,
          ...(tokensPerDay !== undefined ? { tokensPerDay } : {}),
          reasoningEffort: configured.reasoningEffort ?? approved.reasoningEffort,
          timeoutMs: Math.min(configured.timeoutMs, approved.timeoutMs),
          maxPromptBytes: Math.min(configured.maxPromptBytes, approved.maxPromptBytes),
          maxInputTokens: Math.min(configured.maxInputTokens, approved.maxInputTokens),
          maxOutputTokens: Math.min(configured.maxOutputTokens, approved.maxOutputTokens),
        }];
      } else {
        // Scoped settings cannot establish a provider, model, terms, or billing entitlement.
        capabilityCandidates[capability] = [baseDisabled];
      }
      continue;
    }

    const groqModel = env.NEXEDU_GROQ_QUALIFIED_MODEL?.trim() || GROQ_MODEL;
    const groq = loadGroqProfile(baseConfigured, groqModel, authorityActive, 'SERVING', env);
    const deepseek = loadDeepSeekServingProfile(baseConfigured, authorityActive, env);
    const ordered = [deepseek, groq]
      .filter((profile): profile is ProviderProfile => Boolean(profile));
    capabilityCandidates[capability] = ordered.length ? ordered : [baseDisabled];
  }

  const deepSeekAccountCaps = new Map<string, { limits?: NonNullable<ProviderProfile['limits']>; tokensPerDay?: number }>();
  for (const candidates of Object.values(capabilityCandidates)) {
    for (const profile of candidates) {
      if (profile.provider !== 'deepseek' || !profile.accountAlias) continue;
      const caps = deepSeekAccountCaps.get(profile.accountAlias) ?? {};
      if (profile.limits) caps.limits = caps.limits ? {
        rpm: Math.min(caps.limits.rpm, profile.limits.rpm),
        tpm: Math.min(caps.limits.tpm, profile.limits.tpm),
        rpd: Math.min(caps.limits.rpd ?? Infinity, profile.limits.rpd ?? Infinity),
      } : profile.limits;
      if (profile.tokensPerDay !== undefined) caps.tokensPerDay = caps.tokensPerDay === undefined
        ? profile.tokensPerDay : Math.min(caps.tokensPerDay, profile.tokensPerDay);
      deepSeekAccountCaps.set(profile.accountAlias, caps);
    }
  }
  for (const candidates of Object.values(capabilityCandidates)) {
    for (const profile of candidates) {
      const caps = profile.provider === 'deepseek' && profile.accountAlias
        ? deepSeekAccountCaps.get(profile.accountAlias) : undefined;
      if (!caps) continue;
      profile.limits = caps.limits ?? profile.limits;
      if (caps.tokensPerDay !== undefined) profile.tokensPerDay = caps.tokensPerDay;
    }
  }

  const operatorPrimary = capabilityCandidates['operator-decision'][0]!;
  const hasInvalidOperatorEnv = invalidEnv.some((key) => key.startsWith('NEXEDU_OPERATOR_') || key.startsWith('SCOPE:OPERATOR:'));
  const operatorProviderEnabled = !hasInvalidOperatorEnv && operatorPrimary.configured && operatorPrimary.provider !== 'disabled';
  // Readiness is checked at runtime. The startup profile is inactive until authority is loaded.
  const operatorEnabled = operatorApproved && (env.NODE_ENV === 'development'
    || (canServeDeepSeek && operatorProviderEnabled));
  const operatorPolicy = {
    ...AI_POLICY.operator,
    enabled: operatorEnabled || operatorProviderEnabled,
    allowApply: operatorEnabled && env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true',
    providerEnabled: operatorProviderEnabled,
    profileVersion: operatorPrimary.profileVersion,
    fixtureTextHashes: undefined as readonly string[] | undefined,
    evaluationProfile: undefined as {
      mode: 'DETERMINISTIC' | 'AI_WORKFLOW';
      batchId: string;
      batchStartDay: Date;
      profileVersion: string;
    } | undefined,
    provider: {
      id: (operatorProviderEnabled ? operatorPrimary.provider : 'disabled') as ActiveProviderId | 'disabled',
      ...AI_POLICY.operator.provider,
      model: operatorPrimary.model ?? AI_POLICY.operator.providerProfile.model,
      profileVersion: operatorPrimary.profileVersion,
      termsVersion: operatorPrimary.termsVersion,
      disclosure: operatorPrimary.disclosure,
      apiKey: '',
    },
  };

  const companionPrimary = capabilityCandidates['companion-text'][0]!;
  const companionEnabled = companionPrimary.configured && companionPrimary.enabled && companionPrimary.provider !== 'disabled';

  const profiles = capabilities.map((capability) => capabilityCandidates[capability][0]!);
  return {
    canonicalRoutes,
    operator: operatorPolicy,
    companion: {
      ...AI_POLICY.companion,
      enabled: companionEnabled,
      profileVersion: companionPrimary.profileVersion,
      termsVersion: companionPrimary.termsVersion,
      mode: companionEnabled ? 'ACTIVE' : 'OFF',
      providerEnabled: companionEnabled,
      agentRoutingEnabled: false,
    },
    profiles,
    capabilityCandidates,
    diagnostics: buildSafeProviderDiagnostics(profiles),
    agentRouting: {
      enabled: false,
      policyVersion: AGENT_ROUTING_POLICY_VERSION,
      profileVersion: AI_POLICY.agentRouting.profileVersion,
      qualification: undefined,
    },
  };
}

export function isResearchGraphEnabled(_actorId?: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NEXEDU_RESEARCH_ENABLED === 'false') return false;
  return env.NEXEDU_RESEARCH_GRAPH_ENABLED === 'true';
}

export function isResearchV2Enabled(_actorId?: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const enabled = env.NEXEDU_RESEARCH_V2_ENABLED ?? String(env.NEXEDU_RESEARCH_GRAPH_ENABLED === 'true');
  return isResearchGraphEnabled(undefined, env) && enabled === 'true';
}

export function isMultiAgentV1Enabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NEXEDU_MULTI_AGENT_V1_ENABLED !== 'true') return false;
  if (env.NEXEDU_RESEARCH_ENABLED === 'false') return false;
  return true;
}

export function isResearchBackupEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV !== 'development') return false;
  if (env.NEXEDU_RESEARCH_ENABLED === 'false') return false;
  const candidates = loadAiPolicy(env, true).capabilityCandidates['research-text'];
  return candidates.length > 1 && Boolean(candidates[1]?.enabled && candidates[1]?.configured);
}

export function capabilityScope(capability: AiCapability): string {
  return capability === 'creator-metadata' || capability === 'creator-metadata-titles' ? 'ai:metadata:generate'
    : capability === 'career-intelligence' ? 'ai:career:generate'
      : capability === 'operator-decision' ? 'ai:operator:use'
        : capability === 'companion-text' ? 'ai:companion:use'
          : capability === 'research-text' ? 'ai:research:use' : 'ai:draft-assistance:generate';
}
