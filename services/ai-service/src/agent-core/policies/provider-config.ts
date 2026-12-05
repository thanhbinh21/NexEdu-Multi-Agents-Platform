import { createHash } from 'node:crypto';
import { validatePublicHttpsUrl } from '@lms/nestjs-common';
import type { AiCapability } from '@lms/types';
import { loadDeepSeekBinding } from './deepseek-binding.js';
import { parseCanonicalRoutes, type CanonicalRoutes } from './canonical-routes.js';

type Env = Record<string, string | undefined>;

export type ProviderProtocol = 'openai-chat-completions';
export type ReasoningEffort = 'none' | 'low' | 'medium' | 'high';
export type ActiveProviderId = 'groq' | 'deepseek' | 'vibi' | 'openai-compatible';
export type ProviderScopeKey = 'COMPANION' | 'OPERATOR' | 'RESEARCH' | 'CAREER' | 'CREATOR' | 'CREATOR_TITLES';

export type ProviderCapabilitiesConfig = {
  tools: boolean;
  structuredOutputs: boolean;
  streaming: boolean;
  pinnedPublicHttps: boolean;
};

export type ResolvedCapabilityProviderConfig = {
  capability: AiCapability;
  scopeKey: ProviderScopeKey;
  provider: ActiveProviderId;
  protocol: ProviderProtocol;
  model: string;
  logicalModelId: string;
  gatewayId: string;
  endpoint: string;
  baseUrl: string;
  accountAlias: string;
  apiKey: string;
  routeVersion: string;
  profileVersion: string;
  termsVersion: string;
  disclosure: string;
  freeTier: boolean;
  reasoningEffort?: ReasoningEffort;
  capabilities: ProviderCapabilitiesConfig;
  limits: { rpm: number; tpm: number; rpd: number } | null;
  tokensPerDay?: number;
  timeoutMs: number;
  maxPromptBytes: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  source: 'ENV_OVERRIDE' | 'GROQ_DEFAULT' | 'DEEPSEEK_DEFAULT';
};

export type ProviderConfigValidationResult = {
  valid: boolean;
  errors: string[];
};

export type SafeProviderDiagnostic = {
  capability: AiCapability;
  scopeKey: ProviderScopeKey | 'DRAFT_ASSISTANCE';
  configured: boolean;
  provider: ActiveProviderId | 'disabled';
  protocol: ProviderProtocol | null;
  model: string | null;
  logicalModelId: string | null;
  accountAlias: string | null;
  reasoningEffort: ReasoningEffort | null;
  timeoutMs: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  source: string;
};

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_GROQ_COMPLETIONS_URL = `${DEFAULT_GROQ_BASE_URL}/chat/completions`;
export const DEFAULT_VIBI_COMPLETIONS_URL = 'https://vibi.top/v1/chat/completions';

const CAPABILITY_SCOPE_MAP: Partial<Record<AiCapability, ProviderScopeKey>> = {
  'companion-text': 'COMPANION',
  'operator-decision': 'OPERATOR',
  'research-text': 'RESEARCH',
  'career-intelligence': 'CAREER',
  'creator-metadata': 'CREATOR',
  'creator-metadata-titles': 'CREATOR_TITLES',
};

const VALID_ACTIVE_PROVIDERS = new Set<string>(['groq', 'deepseek', 'vibi', 'openai-compatible']);
const VALID_PROTOCOLS = new Set<string>(['openai-chat-completions']);
const VALID_REASONING_EFFORTS = new Set<string>(['none', 'low', 'medium', 'high']);

export function capabilityScopeKey(capability: AiCapability): ProviderScopeKey | undefined {
  return CAPABILITY_SCOPE_MAP[capability];
}

function parsePositiveInt(raw: string | undefined, max: number): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (!/^\d+$/u.test(trimmed)) return NaN;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > max) return NaN;
  return parsed;
}

function parseOptionalBool(raw: string | undefined): boolean | undefined | null {
  if (raw === undefined || raw.trim() === '') return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return null;
}

function resolvePublicCompletionsUrl(rawBaseOrEndpoint: string): { baseUrl: string; endpoint: string } | undefined {
  const trimmed = rawBaseOrEndpoint.trim();
  if (!trimmed) return undefined;
  let parsed: URL;
  try {
    parsed = validatePublicHttpsUrl(trimmed);
    if (new URL(trimmed).hash || parsed.search) return undefined;
  } catch {
    return undefined;
  }
  const normalized = parsed.toString().replace(/\/+$/u, '');
  if (normalized.endsWith('/chat/completions')) {
    return { baseUrl: normalized.slice(0, -'/chat/completions'.length), endpoint: normalized };
  }
  return { baseUrl: normalized, endpoint: `${normalized}/chat/completions` };
}

function defaultReasoningEffortFor(capability: AiCapability, provider: ActiveProviderId): ReasoningEffort | undefined {
  if (provider === 'deepseek' || provider === 'vibi') return undefined;
  if (capability === 'companion-text') return 'medium';
  return 'low';
}

function defaultTimeoutFor(capability: AiCapability, provider: ActiveProviderId): number {
  if (provider === 'deepseek' || provider === 'vibi') {
    if (capability === 'research-text') return 180_000;
    if (capability === 'career-intelligence') return 35_000;
    return 30_000;
  }
  if (capability === 'research-text') return 35_000;
  if (capability === 'companion-text' || capability === 'operator-decision') return 75_000;
  return 25_000;
}

function envPrefix(scope: ProviderScopeKey): string {
  return `NEXEDU_AI_${scope}_`;
}

function hasAnyScopedOverride(scope: ProviderScopeKey, env: Env): boolean {
  const prefix = envPrefix(scope);
  return Object.keys(env).some((key) => key.startsWith(prefix) && env[key] !== undefined && env[key]!.trim() !== '');
}

function resolveApiKeyForScope(scope: ProviderScopeKey, provider: ActiveProviderId, env: Env): string | undefined {
  const prefix = envPrefix(scope);
  const direct = env[`${prefix}API_KEY`]?.trim();
  if (direct) return direct;
  const keyEnvName = env[`${prefix}API_KEY_ENV`]?.trim();
  if (keyEnvName) {
    if (!/^[A-Z][A-Z0-9_]{1,63}$/u.test(keyEnvName)) return undefined;
    return env[keyEnvName]?.trim() || undefined;
  }
  if (provider === 'groq') return env.GROQ_API_KEY?.trim() || undefined;
  if (provider === 'deepseek') return env.DEEPSEEK_API_KEY?.trim() || env.VIBI_API_KEY?.trim() || undefined;
  if (provider === 'vibi') return env.VIBI_API_KEY?.trim() || undefined;
  return undefined;
}

function resolveScopedOverride(
  capability: AiCapability,
  scope: ProviderScopeKey,
  defaults: { maxPromptBytes: number; maxInputTokens: number; maxOutputTokens: number },
  env: Env,
): { config?: ResolvedCapabilityProviderConfig; errors: string[] } {
  const errors: string[] = [];
  const prefix = envPrefix(scope);
  const rawProvider = env[`${prefix}PROVIDER`]?.trim().toLowerCase();
  if (rawProvider === 'disabled') {
    return { errors };
  }
  if (rawProvider === 'gemini') {
    errors.push(`${prefix}PROVIDER:UNSUPPORTED_DECOMMISSIONED_PROVIDER(gemini)`);
    return { errors };
  }
  const provider = (rawProvider || 'openai-compatible') as ActiveProviderId;
  if (!VALID_ACTIVE_PROVIDERS.has(provider)) {
    errors.push(`${prefix}PROVIDER:INVALID_PROVIDER(${rawProvider})`);
    return { errors };
  }

  const rawProtocol = env[`${prefix}PROTOCOL`]?.trim().toLowerCase() || 'openai-chat-completions';
  if (!VALID_PROTOCOLS.has(rawProtocol)) {
    errors.push(`${prefix}PROTOCOL:UNSUPPORTED_PROTOCOL(${rawProtocol})`);
    return { errors };
  }

  const rawModel = env[`${prefix}MODEL`]?.trim()
    || (provider === 'groq' ? (env.NEXEDU_GROQ_QUALIFIED_MODEL?.trim() || DEFAULT_GROQ_MODEL) : undefined)
    || (provider === 'deepseek' ? loadDeepSeekBinding(env)?.model : undefined);
  if (!rawModel || rawModel.length > 160 || /[\s\u0000-\u001f]/u.test(rawModel)) {
    errors.push(`${prefix}MODEL:MISSING_OR_INVALID`);
  }

  const rawBaseUrl = env[`${prefix}BASE_URL`]?.trim()
    || (provider === 'groq' ? DEFAULT_GROQ_BASE_URL : undefined)
    || (provider === 'deepseek' ? loadDeepSeekBinding(env)?.baseUrl : undefined);
  const resolvedUrl = rawBaseUrl ? resolvePublicCompletionsUrl(rawBaseUrl) : undefined;
  if (!resolvedUrl) {
    errors.push(`${prefix}BASE_URL:MISSING_OR_INVALID_PUBLIC_HTTPS`);
  }

  const apiKey = resolveApiKeyForScope(scope, provider, env);
  if (!apiKey) {
    errors.push(`${prefix}API_KEY:MISSING`);
  }

  const rawReasoning = env[`${prefix}REASONING_EFFORT`]?.trim().toLowerCase();
  let reasoningEffort: ReasoningEffort | undefined;
  if (rawReasoning !== undefined && rawReasoning !== '') {
    if (!VALID_REASONING_EFFORTS.has(rawReasoning)) {
      errors.push(`${prefix}REASONING_EFFORT:INVALID(${rawReasoning})`);
    } else {
      reasoningEffort = rawReasoning as ReasoningEffort;
    }
  } else {
    reasoningEffort = defaultReasoningEffortFor(capability, provider);
  }

  const timeoutMs = parsePositiveInt(env[`${prefix}TIMEOUT_MS`], 600_000);
  if (Number.isNaN(timeoutMs)) errors.push(`${prefix}TIMEOUT_MS:INVALID`);
  const maxInputTokens = parsePositiveInt(env[`${prefix}MAX_INPUT_TOKENS`], 2_000_000);
  if (Number.isNaN(maxInputTokens)) errors.push(`${prefix}MAX_INPUT_TOKENS:INVALID`);
  const maxOutputTokens = parsePositiveInt(env[`${prefix}MAX_OUTPUT_TOKENS`], 256_000);
  if (Number.isNaN(maxOutputTokens)) errors.push(`${prefix}MAX_OUTPUT_TOKENS:INVALID`);
  const rpm = parsePositiveInt(env[`${prefix}RPM`], 100_000);
  const tpm = parsePositiveInt(env[`${prefix}TPM`], 100_000_000);
  const rpd = parsePositiveInt(env[`${prefix}RPD`], 10_000_000);
  const tpd = parsePositiveInt(env[`${prefix}TPD`], 1_000_000_000);
  if (Number.isNaN(rpm) || Number.isNaN(tpm) || Number.isNaN(rpd) || Number.isNaN(tpd)) {
    errors.push(`${prefix}LIMITS:INVALID`);
  }

  const supportsTools = parseOptionalBool(env[`${prefix}SUPPORTS_TOOLS`]);
  const supportsStructuredOutputs = parseOptionalBool(env[`${prefix}SUPPORTS_STRUCTURED_OUTPUTS`]);
  const supportsStreaming = parseOptionalBool(env[`${prefix}SUPPORTS_STREAMING`]);
  const pinnedPublicHttps = parseOptionalBool(env[`${prefix}PINNED_PUBLIC_HTTPS`]);
  if (supportsTools === null || supportsStructuredOutputs === null || supportsStreaming === null || pinnedPublicHttps === null) {
    errors.push(`${prefix}CAPABILITIES:INVALID_BOOLEAN`);
  }

  const accountAlias = env[`${prefix}ACCOUNT_ALIAS`]?.trim()
    || (provider === 'groq' ? env.NEXEDU_GROQ_ACCOUNT_ALIAS?.trim() : undefined)
    || (provider === 'deepseek' ? loadDeepSeekBinding(env)?.accountAlias : undefined)
    || `nexedu-${provider}-${scope.toLowerCase().replace(/_/gu, '-')}`;
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/u.test(accountAlias)) {
    errors.push(`${prefix}ACCOUNT_ALIAS:INVALID`);
  }

  if (errors.length > 0 || !rawModel || !resolvedUrl || !apiKey) {
    return { errors };
  }

  const logicalModelId = env[`${prefix}LOGICAL_MODEL`]?.trim()
    || (provider === 'deepseek' ? 'deepseek-v4-flash' : rawModel);
  const termsVersion = env[`${prefix}TERMS_VERSION`]?.trim()
    || (provider === 'groq' ? 'groq-zdr-general-v1'
      : provider === 'deepseek' ? 'deepseek-authorized-processing-v1'
        : `${provider}-authorized-processing-v1`);
  const keyFingerprint = createHash('sha256').update(apiKey).digest('hex');
  const gatewayId = `${provider}-${createHash('sha256').update(resolvedUrl.baseUrl).digest('hex').slice(0, 16)}`;
  const routeVersion = createHash('sha256').update(JSON.stringify([
    provider, rawProtocol, accountAlias, resolvedUrl.endpoint, rawModel, logicalModelId, termsVersion, keyFingerprint,
  ])).digest('hex');

  const limits = (rpm !== undefined || tpm !== undefined || rpd !== undefined)
    ? { rpm: rpm ?? 30, tpm: tpm ?? 8_000, rpd: rpd ?? 1_000 }
    : provider === 'groq' ? { rpm: 30, tpm: 8_000, rpd: 1_000 } : null;

  return {
    errors,
    config: {
      capability,
      scopeKey: scope,
      provider,
      protocol: rawProtocol as ProviderProtocol,
      model: rawModel,
      logicalModelId,
      gatewayId,
      endpoint: resolvedUrl.endpoint,
      baseUrl: resolvedUrl.baseUrl,
      accountAlias,
      apiKey,
      routeVersion,
      profileVersion: `${provider}-v1@${routeVersion.slice(0, 32)}`,
      termsVersion,
      disclosure: provider === 'groq'
        ? 'Nội dung bạn đã rà soát được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.'
        : 'Nội dung bạn đã rà soát cho chức năng này sẽ được gửi tới đối tác AI được ủy quyền để xử lý.',
      freeTier: provider === 'groq',
      reasoningEffort,
      capabilities: {
        tools: supportsTools ?? true,
        structuredOutputs: supportsStructuredOutputs ?? (provider !== 'deepseek' && provider !== 'vibi'),
        streaming: supportsStreaming ?? (provider === 'deepseek' && capability === 'research-text'),
        pinnedPublicHttps: pinnedPublicHttps ?? (provider === 'deepseek'),
      },
      limits,
      ...(tpd !== undefined ? { tokensPerDay: tpd } : {}),
      timeoutMs: timeoutMs ?? defaultTimeoutFor(capability, provider),
      maxPromptBytes: capability === 'research-text' ? Math.max(defaults.maxPromptBytes, 256_000) : defaults.maxPromptBytes,
      maxInputTokens: maxInputTokens ?? (provider === 'groq' ? Math.min(defaults.maxInputTokens, 8_000) : defaults.maxInputTokens),
      maxOutputTokens: maxOutputTokens ?? defaults.maxOutputTokens,
      source: 'ENV_OVERRIDE',
    },
  };
}

export function resolveConfiguredProviderForCapability(
  capability: AiCapability,
  defaults: { maxPromptBytes: number; maxInputTokens: number; maxOutputTokens: number },
  env: Env = process.env,
): { overrideActive: boolean; config?: ResolvedCapabilityProviderConfig; errors: string[] } {
  const scope = capabilityScopeKey(capability);
  if (!scope || !hasAnyScopedOverride(scope, env)) {
    return { overrideActive: false, errors: [] };
  }
  const result = resolveScopedOverride(capability, scope, defaults, env);
  return { overrideActive: true, ...result };
}

export function validateProviderConfiguration(env: Env = process.env,
  canonicalStatus: CanonicalRoutes['status'] | null = parseCanonicalRoutes(env)?.status ?? null): ProviderConfigValidationResult {
  if (canonicalStatus) return canonicalStatus === 'INVALID'
    ? {valid:false,errors:['INVALID_CANONICAL_PROVIDER_CONFIGURATION']} : {valid:true,errors:[]};
  const errors: string[] = [];
  const capabilities: AiCapability[] = [
    'companion-text', 'operator-decision', 'research-text',
    'career-intelligence', 'creator-metadata', 'creator-metadata-titles',
  ];
  for (const capability of capabilities) {
    const scope = capabilityScopeKey(capability);
    if (!scope || !hasAnyScopedOverride(scope, env)) continue;
    const result = resolveScopedOverride(capability, scope, {
      maxPromptBytes: 64_000, maxInputTokens: 32_000, maxOutputTokens: 4_000,
    }, env);
    errors.push(...result.errors);
  }
  return { valid: errors.length === 0, errors };
}

export function buildSafeProviderDiagnostics(
  profiles: ReadonlyArray<{
    capability: AiCapability;
    configured: boolean;
    provider: string;
    protocol?: ProviderProtocol;
    model: string | null;
    logicalModelId?: string;
    accountAlias?: string;
    reasoningEffort?: ReasoningEffort;
    timeoutMs: number;
    maxInputTokens: number;
    maxOutputTokens: number;
    configSource?: string;
  }>,
): SafeProviderDiagnostic[] {
  return profiles.map((profile) => ({
    capability: profile.capability,
    scopeKey: capabilityScopeKey(profile.capability) ?? 'DRAFT_ASSISTANCE',
    configured: profile.configured,
    provider: (VALID_ACTIVE_PROVIDERS.has(profile.provider) ? profile.provider : 'disabled') as ActiveProviderId | 'disabled',
    protocol: profile.configured ? (profile.protocol ?? 'openai-chat-completions') : null,
    model: profile.model,
    logicalModelId: profile.logicalModelId ?? profile.model,
    accountAlias: profile.accountAlias ?? null,
    reasoningEffort: profile.reasoningEffort ?? null,
    timeoutMs: profile.timeoutMs,
    maxInputTokens: profile.maxInputTokens,
    maxOutputTokens: profile.maxOutputTokens,
    source: profile.configSource ?? (profile.configured ? 'LEGACY_BINDING' : 'DISABLED'),
  }));
}
