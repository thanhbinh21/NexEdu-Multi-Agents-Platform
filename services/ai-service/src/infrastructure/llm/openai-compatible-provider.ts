import { z } from 'zod';
import {
  AI_REQUEST_MAX_BYTES,
  companionClarifyToolArgsSchema,
  companionDraftAnswerSchema,
  companionGenerationInputSchema,
  companionReadDecisionInputV1Schema,
  companionReadDecisionV1Schema,
  companionUnsupportedToolArgsSchema,
  researchDecisionV1Schema,
  researchLegacyPlanV2Schema,
  researchModeSchema,
  researchCriterionEvidenceV2AssessmentSchema,
  researchPlanV1Schema,
  researchPlanV2BriefWriterSchema,
  researchPlanV2QualityWriterSchema,
  researchReportDocumentV1Schema,
  researchReportReviewV1Schema,
  researchResultV1Schema,
  researchStepArtifactV2Schema,
  researchUseSelectionV1Schema,
  type AiCapabilityRequest,
  type ResearchModeV1,
} from '@lms/types';
import { BoundedHttpError, fetchBounded, serviceBodyHash, validatePublicHttpsUrl } from '@lms/nestjs-common';
import { estimateAdmittedWireTokens, sharedO200kTokenizer } from './token-estimator.js';
import { aiInferenceIntentV1Schema, isCurrentAiProviderRouteSetConsent, routeMeetsRequirements,
  unifiedRouteSetProfileVersion, type TaskClass } from '../../agent-core/policies/canonical-routes.js';
export type { UnifiedProviderResultV1 } from '../../agent-core/policies/canonical-routes.js';
import {
  DEFAULT_GROQ_COMPLETIONS_URL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_VIBI_COMPLETIONS_URL,
  type ProviderProfile,
  VIBI_MODELS,
} from '../../agent-core/policies/ai-policy.js';
import {
  normalizeCompanionReadProviderAnswer,
  parseCompanionDelegationCall,
  parseOperatorProviderCall,
  projectCompanionReadProviderDeclarations,
  projectOperatorProviderDeclarations,
  unflattenCompanionReadProviderCalls,
} from '../../agent-core/tools/capability-definitions.js';
import { normalizeOptionalFields } from '../../agent-core/tools/operator-provider-protocol.js';
import {
  AiProviderInputError,
  AiProviderRegistry,
  unifiedModelOutputs,
  cleanCompanionAnswerText,
  normalizeResearchDecisionProviderOutput,
  normalizeResearchPlanBriefWriter,
  normalizeResearchPlanV2ProviderOutput,
  normalizeResearchStepArtifactV2ProviderOutput,
  normalizeResearchSynthesisProviderOutput,
  projectResearchPlanV2BriefWriter,
  normalizeResearchPlanV2AdaptiveProviderOutput,
  normalizeResearchPlanV2DemoProviderOutput,
  researchLiteProviderResponseSchema,
  researchPlanValidationFailure,
  researchQualityFailure,
  type ExtractedProviderResult,
  type PreparedProviderRequest,
  type ProviderTokenDetails,
  type ProviderUsage,
} from './provider-registry.js';

const MAX_RESPONSE_BYTES = AI_REQUEST_MAX_BYTES;
const sharedTokenizer = sharedO200kTokenizer;
type RecordValue = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordValue => typeof value === 'object' && value !== null && !Array.isArray(value);

function intentAllowsRoute(intent: z.infer<typeof aiInferenceIntentV1Schema>, request: AiCapabilityRequest, profile: ProviderProfile) {
  const route = profile.canonicalRoute;
  if (!route || request.consent.profileVersion !== intent.consent.profileVersion || request.consent.termsVersion !== intent.consent.termsVersion) return false;
  const dataClass = intent.dataClass ?? 'GENERAL';
  if (request.dataPolicy !== dataClass || !route.dataClasses.includes(dataClass)) return false;
  const routeSet = intent.consent.routeSet;
  if (!routeSet) return intent.consent.profileVersion === profile.profileVersion && intent.consent.termsVersion === profile.termsVersion;
  if (!isCurrentAiProviderRouteSetConsent(routeSet) || intent.consent.profileVersion !== unifiedRouteSetProfileVersion(routeSet)) return false;
  const purpose = intent.purpose;
  return routeSet.approvedRoutes.some(binding => binding.slot === route.slot && binding.providerId === route.processorId
    && binding.modelId === route.model && binding.profileVersion === route.profileVersion && binding.termsVersion === route.termsVersion
    && binding.purposes.includes(purpose) && binding.dataClasses.includes(dataClass));
}

export type OpenAiCompatibleProviderErrorCategory =
  | 'BAD_REQUEST'
  | 'PRECONDITION_FAILED'
  | 'AUTH_FAILED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'TRANSIENT_SERVER_ERROR'
  | 'RESPONSE_TOO_LARGE'
  | 'LOCAL_DEADLINE_EXCEEDED'
  | 'CALLER_ABORTED'
  | 'TRANSPORT_FAILURE'
  | 'MALFORMED_RESPONSE'
  | 'REQUEST_LIMIT_EXCEEDED'
  | 'UNKNOWN';

export type ProviderFailureStage = 'PRE_GENERATION' | 'POST_GENERATION' | 'TRANSPORT_AMBIGUOUS';

export class OpenAiCompatibleProviderError extends Error {
  constructor(
    readonly phase: 'GENERATE',
    readonly category: OpenAiCompatibleProviderErrorCategory,
    readonly providerStatus?: number,
    readonly dispatchCertainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN' = 'UNKNOWN',
    readonly usage?: { inputTokens: number; outputTokens: number },
    readonly providerRequestId?: string,
    readonly actualUsdMicros?: bigint,
    readonly errorOrigin: 'PROVIDER' | 'VALIDATION' | 'LOCAL_RUNTIME' | 'NETWORK' =
      providerStatus !== undefined ? 'PROVIDER' : category === 'MALFORMED_RESPONSE' ? 'VALIDATION'
        : category === 'TRANSPORT_FAILURE' ? 'NETWORK' : 'LOCAL_RUNTIME',
    readonly reportedCostStatus: 'REPORTED' | 'MISSING' | 'MALFORMED' = actualUsdMicros !== undefined ? 'REPORTED' : 'MISSING',
    readonly malformedDetail?: string,
    readonly retryAfterMs?: number,
    readonly tokenDetails?: ProviderTokenDetails,
    readonly failureStage: ProviderFailureStage =
      dispatchCertainty === 'NOT_SENT' ? 'PRE_GENERATION'
        : dispatchCertainty === 'UNKNOWN' ? 'TRANSPORT_AMBIGUOUS'
          : 'POST_GENERATION',
  ) {
    super(`OpenAI-compatible provider request failed (${phase})`);
    this.name = 'OpenAiCompatibleProviderError';
  }
}

/**
 * Parses tool arguments strictly. Only escapes raw literal CR/LF/TAB characters
 * inside JSON string literals when the initial strict parse fails — never repairs broken syntax or structure.
 */
function parseStrictToolArguments(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    let out = '';
    let inString = false;
    let escaped = false;
    let changed = false;
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i]!;
      if (!inString) {
        if (ch === '"') inString = true;
        out += ch;
        continue;
      }
      if (escaped) {
        escaped = false;
        out += ch;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        out += ch;
        continue;
      }
      if (ch === '"') {
        inString = false;
        out += ch;
        continue;
      }
      if (ch === '\n') { out += '\\n'; changed = true; continue; }
      if (ch === '\r') { out += '\\r'; changed = true; continue; }
      if (ch === '\t') { out += '\\t'; changed = true; continue; }
      out += ch;
    }
    if (!changed) throw new Error('ARGS_JSON_INVALID');
    return JSON.parse(out) as unknown;
  }
}

function parseUnifiedJsonIntentContent(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/iu.exec(trimmed);
  return parseStrictToolArguments(fenced ? fenced[1]!.trim() : trimmed);
}

function json(value: unknown): string {
  try { const encoded = JSON.stringify(value); if (encoded !== undefined) return encoded; } catch { /* validation below */ }
  throw new AiProviderInputError();
}

function declarationsFrom(payload: RecordValue): RecordValue[] {
  const tools = Array.isArray(payload.tools) ? payload.tools : [];
  return tools.flatMap((tool) => isRecord(tool) && Array.isArray(tool.functionDeclarations)
    ? tool.functionDeclarations.filter(isRecord) : []);
}

const UNSUPPORTED_STRICT_KEYWORDS = new Set([
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
  'uniqueItems',
  'pattern',
  'format',
]);

function makeNullableStrictSchema(converted: unknown): unknown {
  if (isRecord(converted) && Array.isArray(converted.anyOf)) {
    const hasNull = converted.anyOf.some((branch) => isRecord(branch) && branch.type === 'null');
    return hasNull ? converted : { ...converted, anyOf: [...converted.anyOf, { type: 'null' }] };
  }
  return { anyOf: [converted, { type: 'null' }] };
}

export function hasOptionalProperties(node: unknown): boolean {
  if (!isRecord(node)) return false;
  if (Array.isArray(node.anyOf)) return true;
  const rawType = typeof node.type === 'string' ? node.type.toLowerCase() : undefined;
  if (rawType === 'array' && node.items !== undefined) {
    return hasOptionalProperties(node.items);
  }
  if (rawType === 'object' && isRecord(node.properties)) {
    const reqSet = new Set(Array.isArray(node.required) ? node.required.filter((r): r is string => typeof r === 'string') : []);
    for (const [k, v] of Object.entries(node.properties)) {
      if (!reqSet.has(k) || hasOptionalProperties(v)) return true;
    }
  }
  return false;
}

export function toStrictJsonSchema(node: unknown, strict = true): unknown {
  if (!isRecord(node)) return node;
  const description = typeof node.description === 'string' && node.description.trim() ? node.description : undefined;
  if (Array.isArray(node.anyOf)) {
    return {
      anyOf: node.anyOf.map((branch) => toStrictJsonSchema(branch, strict)),
      ...(description ? { description } : {}),
    };
  }
  const rawType = typeof node.type === 'string' ? node.type.toLowerCase() : undefined;
  if (rawType === 'array' && node.items !== undefined) {
    return {
      type: 'array',
      items: toStrictJsonSchema(node.items, strict),
      ...(description ? { description } : {}),
    };
  }
  if (rawType === 'object' && isRecord(node.properties)) {
    const reqList = Array.isArray(node.required) ? node.required.filter((r): r is string => typeof r === 'string') : [];
    const reqSet = new Set(reqList);
    const nextProps: RecordValue = {};
    const allKeys: string[] = [];
    for (const [k, v] of Object.entries(node.properties)) {
      allKeys.push(k);
      const converted = toStrictJsonSchema(v, strict);
      nextProps[k] = strict && !reqSet.has(k) ? makeNullableStrictSchema(converted) : converted;
    }
    return {
      type: 'object',
      properties: nextProps,
      required: strict ? allKeys : reqList,
      additionalProperties: false,
      ...(description ? { description } : {}),
    };
  }
  const out: RecordValue = {};
  for (const [key, val] of Object.entries(node)) {
    if (UNSUPPORTED_STRICT_KEYWORDS.has(key)) continue;
    if (key === 'type' && rawType) {
      out.type = rawType;
    } else if (key === 'additionalProperties') {
      continue;
    } else {
      out[key] = val;
    }
  }
  if (rawType) out.type = rawType;
  return out;
}

function stripNullFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripNullFields);
  if (!isRecord(value)) return value;
  const out: RecordValue = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === null) continue;
    out[k] = stripNullFields(v);
  }
  return out;
}

function stripEmptyOptionalStringFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripEmptyOptionalStringFields);
  if (!isRecord(value)) return value;
  const out: RecordValue = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === null) continue;
    if (typeof v === 'string' && v.trim() === '' && ['cursor', 'kind', 'status', 'itemQuery'].includes(k)) continue;
    if (k === 'limit' && typeof v === 'string' && /^\d+$/u.test(v.trim())) {
      out[k] = Number.parseInt(v.trim(), 10);
      continue;
    }
    out[k] = stripEmptyOptionalStringFields(v);
  }
  return out;
}

function normalizeCompanionReadCallsArg(rawCalls: unknown, allowedTools: readonly string[] = []): unknown {
  const cleaned = stripEmptyOptionalStringFields(rawCalls);
  const rawList = Array.isArray(cleaned)
    ? cleaned
    : isRecord(cleaned) && Object.keys(cleaned).length >= 1
      ? [cleaned]
      : cleaned;
  if (!Array.isArray(rawList)) return rawList;
  const preparedList: unknown[] = [];
  for (const item of rawList) {
    if (!isRecord(item)) {
      preparedList.push(item);
      continue;
    }
    const nonEmptyEntries = Object.entries(item).filter(([, v]) => !(isRecord(v) && Object.keys(v).length === 0));
    const cleanedItem = nonEmptyEntries.length >= 1 ? Object.fromEntries(nonEmptyEntries) : item;
    if (typeof cleanedItem.name === 'string') {
      const nestedArgs = isRecord(cleanedItem.args) ? cleanedItem.args
        : isRecord(cleanedItem.arguments) ? cleanedItem.arguments : undefined;
      if (nestedArgs && Object.keys(cleanedItem).every((k) => k === 'name' || k === 'args' || k === 'arguments')) {
        preparedList.push({ name: cleanedItem.name, ...nestedArgs });
        continue;
      }
      preparedList.push(cleanedItem);
      continue;
    }
    const allowedEntries = Object.entries(cleanedItem).filter(([k]) => allowedTools.length === 0 || allowedTools.includes(k));
    if (allowedEntries.length > 1) {
      for (const [k, v] of allowedEntries) {
        preparedList.push({ [k]: v });
      }
    } else {
      preparedList.push(cleanedItem);
    }
  }
  return unflattenCompanionReadProviderCalls(preparedList);
}

/** Extracts read_roadmaps calls across nested, named, or unambiguous single-tool shorthand shapes. */
function extractCompanionReadCallsArg(argRecord: RecordValue, allowedTools: readonly string[]): unknown {
  const hasCallsProp = Object.hasOwn(argRecord, 'calls')
    && Object.keys(argRecord).every((k) => k === 'calls' || (isRecord(argRecord[k]) && Object.keys(argRecord[k] as RecordValue).length === 0));
  if (hasCallsProp) return normalizeCompanionReadCallsArg(argRecord.calls, allowedTools);
  if (Object.hasOwn(argRecord, 'calls')) return undefined;
  if (Object.keys(argRecord).some((k) => allowedTools.includes(k))) {
    return normalizeCompanionReadCallsArg(argRecord, allowedTools);
  }
  if (typeof argRecord.name === 'string' && allowedTools.includes(argRecord.name)) {
    return normalizeCompanionReadCallsArg(argRecord, allowedTools);
  }
  const searchTools = allowedTools.filter((name) => name.startsWith('search_'));
  const readTools = allowedTools.filter((name) => name.startsWith('read_'));
  if (readTools.length === 1 && typeof argRecord.roadmapId === 'string') {
    return normalizeCompanionReadCallsArg({ [readTools[0]!]: argRecord }, allowedTools);
  }
  if (searchTools.length === 1 && !Object.hasOwn(argRecord, 'roadmapId')
    && ['query', 'kind', 'status', 'cursor', 'limit', 'itemQuery'].some((key) => Object.hasOwn(argRecord, key))) {
    return normalizeCompanionReadCallsArg({ [searchTools[0]!]: argRecord }, allowedTools);
  }
  return undefined;
}

function usesJsonObjectMode(profile: ProviderProfile): boolean {
  if (profile.supportsStructuredOutputs === false) return true;
  if (profile.supportsStructuredOutputs === true) return false;
  return profile.provider === 'deepseek' || profile.provider === 'vibi';
}

function usesMaxTokensField(profile: ProviderProfile): boolean {
  return profile.provider === 'deepseek' || profile.provider === 'vibi';
}

function resolveReasoningEffort(profile: ProviderProfile, preparedKind: PreparedProviderRequest['kind'], stepEffort?: string): string | undefined {
  if (profile.provider === 'vibi') return undefined;
  if (profile.provider === 'deepseek') {
    if (profile.reasoningEffort === 'none') return undefined;
    return profile.reasoningEffort;
  }
  if (profile.reasoningEffort === 'none') return undefined;
  if (profile.reasoningEffort) return profile.reasoningEffort;
  if (stepEffort) return stepEffort.toLowerCase();
  if (preparedKind === 'COMPANION') return 'medium';
  return 'low';
}

function toChatCompletionRequest(
  payload: RecordValue,
  profile: ProviderProfile,
  maxOutputTokens: number,
  preparedKind: PreparedProviderRequest['kind'],
): RecordValue {
  const system = isRecord(payload.systemInstruction) && Array.isArray(payload.systemInstruction.parts)
    ? payload.systemInstruction.parts.flatMap((part) => isRecord(part) && typeof part.text === 'string' ? [part.text] : []).join('') : '';
  const contents = Array.isArray(payload.contents) ? payload.contents : [];
  const messages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...contents.map((content) => {
      if (!isRecord(content) || !Array.isArray(content.parts)) throw new AiProviderInputError();
      const text = content.parts.flatMap((part) => isRecord(part) && typeof part.text === 'string' ? [part.text] : []).join('');
      if (!text) throw new AiProviderInputError();
      return { role: content.role === 'model' ? 'assistant' : 'user', content: text };
    }),
  ];
  const declarations = declarationsFrom(payload);
  const generationConfig = isRecord(payload.generationConfig) ? payload.generationConfig : {};
  const jsonObjectMode = usesJsonObjectMode(profile);
  const schema = declarations.length === 0 && isRecord(generationConfig.responseFormat)
    && isRecord(generationConfig.responseFormat.text) && isRecord(generationConfig.responseFormat.text.schema)
    ? generationConfig.responseFormat.text.schema : undefined;
  const body: RecordValue = {
    model: profile.model,
    messages,
    stream: false,
    [usesMaxTokensField(profile) ? 'max_tokens' : 'max_completion_tokens']: maxOutputTokens,
  };
  if (schema && jsonObjectMode) {
    const instruction = `Return a JSON object matching this JSON Schema:\n${json(schema)}`;
    const systemMessage = messages.find((message) => message.role === 'system');
    if (systemMessage) systemMessage.content += `\n\n${instruction}`;
    else messages.unshift({ role: 'system', content: instruction });
    body.response_format = { type: 'json_object' };
  }
  if (declarations.length) {
    if (profile.supportsTools === false) throw new AiProviderInputError('POLICY_DENIED');
    body.tools = declarations.map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } }));
    // FIN-2: Companion uses tool_choice='auto' so refusals/conversational answers never crash with Groq 400 tool_use_failed.
    body.tool_choice = preparedKind === 'COMPANION' ? 'auto' : 'required';
    if (!usesMaxTokensField(profile)) body.parallel_tool_calls = false;
  }
  if (!jsonObjectMode && schema) {
    const rawSchema = schema;
    const useStrict = !hasOptionalProperties(rawSchema);
    body.response_format = {
      type: 'json_schema',
      json_schema: {
        name: 'nexedu_response',
        strict: useStrict,
        schema: toStrictJsonSchema(rawSchema, useStrict),
      },
    };
  }
  if (schema || declarations.length > 0) {
    const effort = resolveReasoningEffort(profile, preparedKind);
    if (effort) body.reasoning_effort = effort;
  }
  if (!matchesCompletionEndpoint(profile) || !profile.model || !profile.apiKey
    || !profile.accountAlias || Buffer.byteLength(json(body), 'utf8') > AI_REQUEST_MAX_BYTES) {
    throw new AiProviderInputError('POLICY_DENIED');
  }
  return body;
}

export function matchesCompletionEndpoint(profile: ProviderProfile): boolean {
  if (!profile.endpoint || !profile.model || !isPublicHttps(profile.endpoint)) return false;
  if (profile.provider === 'groq') {
    if (profile.configSource === 'ENV_OVERRIDE') {
      return Boolean(profile.logicalModelId && profile.gatewayId);
    }
    return profile.endpoint === DEFAULT_GROQ_COMPLETIONS_URL && profile.model === DEFAULT_GROQ_MODEL;
  }
  if (profile.provider === 'deepseek') {
    return Boolean(profile.logicalModelId && profile.gatewayId);
  }
  if (profile.provider === 'vibi') {
    return profile.endpoint === DEFAULT_VIBI_COMPLETIONS_URL && VIBI_MODELS.some((model) => model === profile.model);
  }
  if (profile.provider === 'openai-compatible') {
    return Boolean(profile.gatewayId && profile.protocol === 'openai-chat-completions');
  }
  return false;
}

function isPublicHttps(value: string): boolean {
  try { validatePublicHttpsUrl(value); return true; } catch { return false; }
}

function parseUsage(value: unknown): ProviderUsage | undefined {
  if (!isRecord(value) || !Number.isSafeInteger(value.prompt_tokens) || (value.prompt_tokens as number) < 0
    || !Number.isSafeInteger(value.completion_tokens) || (value.completion_tokens as number) < 0) return undefined;
  return { inputTokens: value.prompt_tokens as number, outputTokens: value.completion_tokens as number };
}

function parseTokenDetails(value: unknown): ProviderTokenDetails | undefined {
  if (!isRecord(value)) return undefined;
  const promptDetails = isRecord(value.prompt_tokens_details) ? value.prompt_tokens_details : undefined;
  const completionDetails = isRecord(value.completion_tokens_details) ? value.completion_tokens_details : undefined;
  const cachedTokens = promptDetails && Number.isSafeInteger(promptDetails.cached_tokens) && (promptDetails.cached_tokens as number) >= 0
    ? (promptDetails.cached_tokens as number) : undefined;
  const reasoningTokens = completionDetails && Number.isSafeInteger(completionDetails.reasoning_tokens) && (completionDetails.reasoning_tokens as number) >= 0
    ? (completionDetails.reasoning_tokens as number) : undefined;
  return cachedTokens !== undefined || reasoningTokens !== undefined
    ? { ...(cachedTokens !== undefined ? { cachedTokens } : {}), ...(reasoningTokens !== undefined ? { reasoningTokens } : {}) }
    : undefined;
}

function parseCost(value: unknown): bigint | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value);
  const match = /^(\d+)(?:\.(\d+))?$/u.exec(text);
  if (!match || match[1]!.length > 12) return undefined;
  const fraction = match[2] ?? '';
  const micros = BigInt(match[1]!) * 1_000_000n + BigInt((fraction.slice(0, 6) + '000000').slice(0, 6));
  return fraction.length > 6 && /[1-9]/u.test(fraction.slice(6)) ? micros + 1n : micros;
}

function costStatus(value: unknown, parsed: bigint | undefined): 'REPORTED' | 'MISSING' | 'MALFORMED' {
  return value === undefined || value === null ? 'MISSING' : parsed === undefined ? 'MALFORMED' : 'REPORTED';
}

function safeId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/u.test(value) ? value : undefined;
}

function shouldStreamRequest(profile: ProviderProfile): boolean {
  if (profile.supportsStreaming !== undefined) return profile.supportsStreaming;
  return profile.provider === 'deepseek' && profile.capability === 'research-text';
}

function shouldPinPublicHttps(profile: ProviderProfile): boolean {
  if (profile.pinnedPublicHttps !== undefined) return profile.pinnedPublicHttps;
  return profile.provider === 'deepseek';
}

export class OpenAiCompatibleProviderAdapter {
  constructor(private readonly registry: AiProviderRegistry = new AiProviderRegistry()) {}

  prepare(
    request: AiCapabilityRequest,
    profile: ProviderProfile,
    options?: { qualificationArm?: 'B0' | 'P' | 'Q' | 'PQ'; maxOutputTokens?: number },
  ): PreparedProviderRequest {
    const intent = aiInferenceIntentV1Schema.safeParse(request.input);
    const dataClass = intent.success ? intent.data.dataClass ?? 'GENERAL' : 'GENERAL';
    if (!profile.enabled || !profile.configured || !matchesCompletionEndpoint(profile) || request.dataPolicy !== dataClass
      || !request.consent.accepted) throw new AiProviderInputError('POLICY_DENIED');
    if (profile.canonicalRoute) {
      return this.prepareUnifiedForAdmission(request,profile);
    }
    return this.prepareCompletion(this.registry.prepare(request, profile, options), profile);
  }

  // Pure local wire sizing permits disclosure selection before the learner consents to a distinct processor.
  prepareUnifiedForAdmission(request: AiCapabilityRequest, profile: ProviderProfile): PreparedProviderRequest {
    const route = profile.canonicalRoute;
    const intent = aiInferenceIntentV1Schema.safeParse(request.input);
    const legacyInput=isRecord(request.input)?request.input:undefined;
    const legacyMessages=z.array(z.object({role:z.enum(['system','user','assistant']),content:z.string().min(1).max(96_000)}).strict()).min(1).max(32)
      .safeParse(legacyInput?.messages);
    const supportsLegacy=Boolean(!intent.success&&legacyInput&&['GROUNDED_CHAT','STUDY_TURN','KNOWLEDGE_SYNTHESIS','NATIVE_DECISION'].includes(String(legacyInput.taskClass))
      &&request.dataPolicy==='GENERAL'&&legacyMessages.success&&request.consent.profileVersion===profile.profileVersion&&request.consent.termsVersion===profile.termsVersion);
    const input=intent.success?intent.data:supportsLegacy?legacyInput:undefined;
    const schema = unifiedModelOutputs.get(request.inputSchema);
    const dataClass = intent.success ? intent.data.dataClass ?? 'GENERAL' : 'GENERAL';
    if (!route || !profile.enabled || !profile.configured || !matchesCompletionEndpoint(profile) || request.dataPolicy !== dataClass
      || !route.dataClasses.includes(dataClass)
      || request.resource?.kind !== 'UNIFIED_RUN' || !schema || !input
      || intent.success && intent.data.outputSchemaRef !== request.inputSchema
      || (intent.success ? !intentAllowsRoute(intent.data,request,profile) : !supportsLegacy)
      || (route.options.unifiedWireMode === 'NATIVE_TOOLS'
        ? !route.capabilities.tools || !intent.success || !intent.data.tools?.length : route.capabilities.structuredOutput === 'NONE')) {
      throw new AiProviderInputError('POLICY_DENIED');
    }
    const nativeTools = route.options.unifiedWireMode === 'NATIVE_TOOLS';
    const toolDefinitions=intent.success?intent.data.tools:undefined;
    const outputSchema = z.toJSONSchema(schema,{unrepresentable:'any',io:'input'});
    if (request.inputSchema === 'ai.analysis.result.v3') {
      const capCriterionQuote = (node: unknown): void => {
        if (Array.isArray(node)) { node.forEach(capCriterionQuote); return; }
        if (!isRecord(node)) return;
        if (isRecord(node.properties) && isRecord(node.properties.quote)) node.properties.quote.maxLength = 120;
        Object.values(node).forEach(capCriterionQuote);
      };
      capCriterionQuote(outputSchema);
    }
    const jsonObject = route.capabilities.structuredOutput === 'JSON_OBJECT';
    const instructions = !nativeTools && jsonObject ? [{role:'system',content:'Return one JSON object matching this schema.\n' + json(outputSchema)}] : [];
    const messages = [...instructions,...input.messages as Array<{role:'system'|'user'|'assistant';content:string}>];
    const maxOutputTokens = Math.min(request.options.maxOutputTokens, route.limits.maxOutputTokens);
    const responseFormat = jsonObject ? {type:'json_object'} : {
      type:'json_schema',json_schema:{name:'nexedu_output',strict:false,schema:outputSchema} };
    const body = {model:profile.model,messages,
      ...(!nativeTools ? {response_format:responseFormat} : {tools:toolDefinitions!.map(tool=>({type:'function',function:tool})),tool_choice:'required'}),
      [route.options.outputTokenField]:maxOutputTokens,
      ...(route.options.reasoningEffort && route.options.reasoningEffort !== 'none' ? {reasoning_effort:route.options.reasoningEffort} : {}),
      ...(route.options.temperature !== undefined ? {temperature:route.options.temperature} : {}),
      stream:route.options.streaming === true,...(route.options.streaming ? {stream_options:{include_usage:true}} : {})};
    const generationBody = json(body);
    // Compatible providers can tokenize the same wire body differently from the local tokenizer.
    const inputEstimateTokens = estimateAdmittedWireTokens(generationBody, route.limits.headroom, request.inputSchema);
    if (!routeMeetsRequirements(route,{taskClass:input.taskClass as TaskClass,inputTokens:inputEstimateTokens,maxOutputTokens,
      wireBytes:Buffer.byteLength(generationBody),structuredOutput:'JSON_OBJECT',tools:nativeTools,streaming:route.options.streaming === true,
      deadlineAt:request.deadlineAt})) {
      throw new AiProviderInputError('POLICY_DENIED');
    }
    return {kind:'UNIFIED',generationBody,countTokensBody:'',maxOutputTokens,inputEstimateTokens,
      unifiedWireMode:nativeTools?'NATIVE_TOOLS':'JSON_INTENT'};
  }

  prepareGroqQualification(
    profile: ProviderProfile,
    input: { system: string; prompt: string; evidence?: unknown; tools?: unknown[]; outputSchema?: RecordValue },
    maxOutputTokens: number,
  ): PreparedProviderRequest {
    if (profile.provider !== 'groq' || profile.eligibilityState !== 'QUALIFICATION_ONLY' || !profile.enabled) {
      throw new AiProviderInputError('POLICY_DENIED');
    }
    const text = input.evidence === undefined ? input.prompt : `${input.prompt}\n${json(input.evidence)}`;
    const generationBody = json({
      systemInstruction: { parts: [{ text: input.system }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      ...(input.tools ? { tools: [{ functionDeclarations: input.tools }] } : {}),
      ...(input.outputSchema ? { generationConfig: { responseFormat: { text: { schema: input.outputSchema } } } } : {}),
    });
    return this.prepareCompletion({ kind: 'GROQ_QUALIFICATION', countTokensBody: '', generationBody, maxOutputTokens }, profile);
  }

  private prepareCompletion(canonical: PreparedProviderRequest, profile: ProviderProfile): PreparedProviderRequest {
    let body: RecordValue;
    if (canonical.canonicalStep) {
      const step = canonical.canonicalStep;
      const jsonObjectMode = usesJsonObjectMode(profile);
      const schemaInstruction = step.outputMode === 'TEXT' ? '' : `Return a JSON object matching this JSON Schema:\n${json(step.jsonSchema)}`;
      const compactAnalysis = step.qualityVersion === 1 ? '' : canonical.kind === 'RESEARCH_ANALYZE_V2' && canonical.maxOutputTokens <= 2_000
        ? '\nUse at most one claim per question. Keep each statement under 180 characters. Copy each locator once; use [] for empty lists. Use compact JSON without indentation.'
        : canonical.kind === 'RESEARCH_ANALYZE_V2'
          ? '\nUse at most 2 concise claims per question. Keep each statement under 220 characters. Copy each locator once; use [] for empty lists. Use compact JSON without indentation.'
          : '';
      const useStrict = step.strictSchema ?? !hasOptionalProperties(step.jsonSchema);
      const effort = resolveReasoningEffort(profile, canonical.kind, step.reasoningEffort);
      body = {
        model: profile.model,
        messages: [
          { role: 'system', content: jsonObjectMode ? `${step.systemPrompt}${compactAnalysis}${schemaInstruction ? `\n\n${schemaInstruction}` : ''}` : step.systemPrompt },
          { role: 'user', content: step.userPayloadText },
        ],
        stream: false,
        [usesMaxTokensField(profile) ? 'max_tokens' : 'max_completion_tokens']: canonical.maxOutputTokens,
        ...(step.outputMode === 'TEXT' ? {} : {
          response_format: jsonObjectMode ? { type: 'json_object' } : {
            type: 'json_schema',
            json_schema: {
              name: step.schemaName,
              strict: useStrict,
              schema: toStrictJsonSchema(step.jsonSchema!, useStrict),
            },
          },
        }),
        ...(effort ? { reasoning_effort: effort } : {}),
      };
      if (!matchesCompletionEndpoint(profile) || !profile.model || !profile.apiKey
        || !profile.accountAlias || Buffer.byteLength(json(body), 'utf8') > AI_REQUEST_MAX_BYTES) {
        throw new AiProviderInputError('POLICY_DENIED');
      }
    } else {
      let canonicalBody: unknown;
      try { canonicalBody = JSON.parse(canonical.generationBody) as unknown; } catch { throw new AiProviderInputError(); }
      if (!isRecord(canonicalBody)) throw new AiProviderInputError();
      body = toChatCompletionRequest(canonicalBody, profile, canonical.maxOutputTokens, canonical.kind);
    }
    if (shouldStreamRequest(profile)) {
      body.stream = true;
      body.stream_options = { include_usage: true };
    }
    const generationBody = json(body);
    const promptBody = json({
      model: body.model,
      messages: body.messages,
      tools: body.tools ?? [],
      ...(body.response_format ? { response_format: body.response_format } : {}),
    });
    if (Buffer.byteLength(generationBody, 'utf8') > AI_REQUEST_MAX_BYTES || Buffer.byteLength(promptBody, 'utf8') > profile.maxPromptBytes) {
      throw new AiProviderInputError();
    }
    const messagesAndToolsTokens = sharedTokenizer.encode(
      json({ model: body.model, messages: body.messages, tools: body.tools ?? [] }),
      [],
      [],
    ).length;
    const schemaTokens = body.response_format
      ? Math.ceil(sharedTokenizer.encode(json(body.response_format), [], []).length * 0.5)
      : 0;
    const companion = canonical.kind === 'COMPANION' || canonical.kind === 'COMPANION_READ';
    return {
      ...canonical,
      countTokensBody: promptBody,
      generationBody,
      inputEstimateTokens: Math.ceil(messagesAndToolsTokens * (companion ? 1.1 : 1.15)) + schemaTokens + (companion ? 160 : 450),
    };
  }

  extract(request: AiCapabilityRequest, profile: ProviderProfile, prepared: PreparedProviderRequest, response: unknown): ExtractedProviderResult {
    const responseHash = serviceBodyHash(response);
    const responseId = isRecord(response) ? safeId(response.id) : undefined;
    const usage = isRecord(response) ? parseUsage(response.usage) : undefined;
    const tokenDetails = isRecord(response) ? parseTokenDetails(response.usage) : undefined;
    const withDetails = (res: ExtractedProviderResult): ExtractedProviderResult =>
      tokenDetails ? { ...res, tokenDetails } : res;
    const actualUsdMicros = isRecord(response) && isRecord(response.usage) ? parseCost(response.usage.cost) : undefined;
    const reportedCostStatus = isRecord(response) && isRecord(response.usage)
      ? costStatus(response.usage.cost, actualUsdMicros) : 'MISSING';
    const malformed = (detail: string) => new OpenAiCompatibleProviderError(
      'GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT', usage, responseId,
      actualUsdMicros, undefined, reportedCostStatus, detail, undefined, tokenDetails, 'POST_GENERATION',
    );
    if (prepared.kind === 'UNIFIED' && (!usage || !isRecord(response) || !isRecord(response.usage)
      || (response.usage.total_tokens !== undefined && response.usage.total_tokens !== usage.inputTokens + usage.outputTokens)
      || !Number.isSafeInteger(usage.inputTokens + usage.outputTokens)
      || (tokenDetails?.cachedTokens ?? 0) > usage.inputTokens || (tokenDetails?.reasoningTokens ?? 0) > usage.outputTokens)) {
      throw new OpenAiCompatibleProviderError('GENERATE','MALFORMED_RESPONSE',200,'SENT',undefined,responseId,
        actualUsdMicros,'VALIDATION',reportedCostStatus,'UNTRUSTED_TOKEN_ACCOUNTING');
    }
    if (isRecord(response) && isRecord(response.error) && response.error.code === 'STREAM_GENERATION_FAILED') {
      throw new OpenAiCompatibleProviderError(
        'GENERATE', 'TRANSIENT_SERVER_ERROR', 200, 'SENT', usage, responseId,
        actualUsdMicros, 'PROVIDER', reportedCostStatus, undefined, undefined, tokenDetails, 'POST_GENERATION',
      );
    }
    if (isRecord(response) && response.error !== undefined) throw malformed('HTTP_ERROR_ENVELOPE');
    if (!isRecord(response) || !Array.isArray(response.choices) || response.choices.length !== 1) throw malformed('INVALID_ENVELOPE');
    if (response.model !== profile.model) throw malformed('MODEL_MISMATCH');
    if (!usage) throw malformed('MISSING_USAGE');
    const choice = response.choices[0];
    const message = isRecord(choice) && isRecord(choice.message) ? choice.message : undefined;
    if (!message) throw malformed('INVALID_ENVELOPE');
    if (prepared.kind === 'UNIFIED') {
      if (choice.finish_reason === 'length') throw malformed('FINISH_LENGTH');
      if (response.retainedContentOverflow || response.responseModelHash || message.refusal) throw malformed('INVALID_UNIFIED_RESULT');
      if (prepared.unifiedWireMode === 'NATIVE_TOOLS') {
        const intent = aiInferenceIntentV1Schema.safeParse(request.input);
        const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
        if (!intent.success || !intent.data.tools?.length || choice.finish_reason !== 'tool_calls' || calls.length !== 1
          || (message.content !== null && typeof message.content !== 'string')
          || typeof message.content === 'string' && Buffer.byteLength(message.content,'utf8') > 4_000) {
          throw malformed('INVALID_NATIVE_TOOL_CALL');
        }
        const call = isRecord(calls[0]) ? calls[0] : undefined;
        const fn = isRecord(call?.function) ? call.function : undefined;
        if (call?.type !== 'function' || typeof call.id !== 'string' || call.id.length > 128 || !safeId(call.id)
          || !fn || typeof fn.name !== 'string' || typeof fn.arguments !== 'string'
          || Buffer.byteLength(fn.arguments,'utf8') > 16_384) throw malformed('INVALID_NATIVE_TOOL_CALL');
        const definition = intent.data.tools.find(tool=>tool.name===fn.name);
        if (!definition) throw malformed('UNKNOWN_NATIVE_TOOL');
        let argumentsValue: unknown;
        try { argumentsValue = parseStrictToolArguments(fn.arguments); } catch { throw malformed('INVALID_NATIVE_TOOL_ARGUMENTS'); }
        if (!isRecord(argumentsValue) || Buffer.byteLength(json(argumentsValue),'utf8') > 16_384) throw malformed('INVALID_NATIVE_TOOL_ARGUMENTS');
        const toolCalls=[{id:call.id,name:fn.name,arguments:argumentsValue}] as const;
        const textValue=typeof message.content==='string'&&message.content.trim()?message.content:undefined;
        return withDetails({result:{mode:'NATIVE_TOOLS',toolCalls,...(textValue?{text:textValue}:{})},usage,
          providerRequestId:responseId,responseHash,actualUsdMicros,reportedCostStatus});
      }
      if (message.tool_calls !== undefined || choice.finish_reason !== 'stop' || typeof message.content !== 'string') {
        throw malformed('INVALID_UNIFIED_RESULT');
      }
      let value: unknown;
      try { value = parseUnifiedJsonIntentContent(message.content); } catch { throw malformed('INVALID_JSON'); }
      const result = unifiedModelOutputs.get(request.inputSchema)?.safeParse(value);
      if (!result?.success) {
        console.warn('[OpenAiCompatibleProviderTransport] Unified schema validation failed', {
          inputSchema: request.inputSchema,
          issues: result?.error.issues.slice(0, 6).map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
          })) ?? [],
        });
        throw malformed('INVALID_UNIFIED_RESULT');
      }
      return withDetails({result:{mode:'JSON_INTENT',decision:result.data},usage,providerRequestId:responseId,responseHash,actualUsdMicros,reportedCostStatus});
    }
    const qualityPlan = prepared.kind === 'RESEARCH_PLAN_V2' && prepared.canonicalStep?.qualityVersion === 1;
    const contentVersion = isRecord(request.input) && request.input.contentVersion === 1;
    const qualityStage = qualityPlan ? 'PLAN' : prepared.kind === 'RESEARCH_ANALYZE_V2' ? 'ANALYZE'
      : prepared.kind === 'RESEARCH_REVIEW_V1' ? 'REVIEW' : 'SYNTHESIS';
    const qualityContent = contentVersion && prepared.canonicalStep?.qualityVersion === 1
      && (qualityPlan || prepared.kind === 'RESEARCH_ANALYZE_V2' || prepared.kind === 'RESEARCH_SYNTH_V2' || prepared.kind === 'RESEARCH_REVIEW_V1');
    if (response.retainedContentOverflow === true) {
      if (qualityContent) return withDetails({ result: researchQualityFailure(qualityStage, 'VALIDATION_FAILURE'), usage,
        providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      throw malformed('RETAINED_CONTENT_TOO_LARGE');
    }
    if (choice.finish_reason === 'length') {
      if (qualityContent) return withDetails({ result: researchQualityFailure(qualityStage, 'TRUNCATED', 'LENGTH'), usage,
        providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      if (qualityPlan) return withDetails({ result: researchPlanValidationFailure('TRUNCATED'), usage, providerRequestId: responseId,
        responseHash, actualUsdMicros, reportedCostStatus });
      if (prepared.canonicalStep?.qualityVersion === 1 && (prepared.kind === 'RESEARCH_REVIEW_V1' || prepared.canonicalStep.schemaName === 'research_report_document_v1')) {
        return withDetails({ result: prepared.kind === 'RESEARCH_REVIEW_V1' ? { reviewValidationFailure: true } : { reportValidationFailure: true },
          usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      throw malformed('FINISH_LENGTH');
    }
    if (message.refusal || choice.finish_reason === 'content_filter') {
      if (qualityContent) return withDetails({ result: researchQualityFailure(qualityStage, 'PROVIDER_FAILURE', 'OTHER'), usage,
        providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      throw malformed('REFUSAL');
    }
    if (prepared.kind === 'GROQ_QUALIFICATION') {
      const sent = JSON.parse(prepared.generationBody) as RecordValue;
      const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      const expectedTools = Array.isArray(sent.tools) ? sent.tools : [];
      let result: RecordValue;
      if (expectedTools.length) {
        const tool = calls.length === 1 && isRecord(calls[0]) ? calls[0] : undefined;
        const fn = isRecord(tool?.function) ? tool.function : undefined;
        if (tool?.type !== 'function' || !fn || typeof fn.arguments !== 'string'
          || !expectedTools.some((candidate) => isRecord(candidate.function) && candidate.function.name === fn.name)) {
          throw malformed('INVALID_FUNCTION_SHAPE');
        }
        let args: unknown;
        try { args = JSON.parse(fn.arguments); } catch { throw malformed('ARGS_JSON_INVALID'); }
        if (!isRecord(args)) throw malformed('ARGS_NOT_RECORD');
        result = { functionCall: { name: fn.name, args } };
      } else {
        if (calls.length || typeof message.content !== 'string' || !message.content.trim()) throw malformed('INVALID_TEXT_RESPONSE');
        result = { text: message.content };
      }
      return withDetails({ result, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
    }
    if (
      prepared.kind === 'TEXT' ||
      prepared.kind === 'RESEARCH_PLAN' ||
      prepared.kind === 'RESEARCH_PLAN_V2' ||
      prepared.kind === 'RESEARCH_DECIDE' ||
      prepared.kind === 'RESEARCH_ANALYZE_V2' ||
      prepared.kind === 'RESEARCH_SYNTH' ||
      prepared.kind === 'RESEARCH_SYNTH_V2' ||
      prepared.kind === 'RESEARCH_REVIEW_V1'
    ) {
      if (typeof message.content !== 'string' || !message.content.trim() || Array.isArray(message.tool_calls)) {
        if (qualityContent) return withDetails({ result: researchQualityFailure(qualityStage, 'EMPTY_CONTENT'), usage,
          providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        throw malformed('INVALID_TEXT_RESPONSE');
      }
      if (prepared.canonicalStep?.qualityVersion === 1
        && (prepared.kind === 'RESEARCH_REVIEW_V1' || prepared.canonicalStep.schemaName === 'research_report_document_v1')) {
        const review = prepared.kind === 'RESEARCH_REVIEW_V1';
        let value: unknown;
        try { value = JSON.parse(message.content); } catch { value = undefined; }
        if (contentVersion && review) {
          if (value === undefined) return withDetails({ result: researchQualityFailure('REVIEW', 'INVALID_JSON'), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          const parsedReview = researchReportReviewV1Schema.safeParse(value);
          return withDetails({ result: parsedReview.success ? { review: parsedReview.data } : researchQualityFailure('REVIEW', 'SCHEMA_MISMATCH'),
            usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
        const parsed = (review ? researchReportReviewV1Schema : researchReportDocumentV1Schema).safeParse(value);
        return withDetails({ result: parsed.success ? (review ? { review: parsed.data } : { document: parsed.data })
          : review ? { reviewValidationFailure: true } : { reportValidationFailure: true }, usage, providerRequestId: responseId,
          responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_PLAN') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_PLAN_JSON_INVALID'); }
        const plan = researchPlanV1Schema.safeParse(parsedJson);
        if (!plan.success) throw malformed('RESEARCH_PLAN_SCHEMA_INVALID');
        return withDetails({ result: { plan: plan.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_PLAN_V2') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch {
          if (qualityPlan && contentVersion) return withDetails({ result: researchQualityFailure('PLAN', 'INVALID_JSON'), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          if (qualityPlan) return withDetails({ result: researchPlanValidationFailure('INVALID_JSON'), usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          throw malformed('RESEARCH_PLAN_V2_JSON_INVALID');
        }
        const allowedPublishers = isRecord(request.input) && Array.isArray(request.input.allowedPublishers)
          ? request.input.allowedPublishers.filter((value): value is string => typeof value === 'string') : [];
        const adaptivePlan = qualityPlan && contentVersion && prepared.canonicalStep?.schemaName === 'research_plan_v2_adaptive';
        const adaptiveResult = adaptivePlan ? normalizeResearchPlanV2AdaptiveProviderOutput(parsedJson, request.input) : undefined;
        const demoPlan = qualityPlan && contentVersion && prepared.canonicalStep?.schemaName === 'research_plan_v2_demo';
        const writerPlan = qualityPlan && contentVersion && !demoPlan && !adaptivePlan
          ? researchPlanV2BriefWriterSchema.safeParse(normalizeResearchPlanBriefWriter(parsedJson)) : undefined;
        if (writerPlan && !writerPlan.success) {
          return withDetails({ result: researchQualityFailure('PLAN', 'SCHEMA_MISMATCH', undefined, writerPlan.error.issues), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
        const normalizedPlan = adaptivePlan
          ? adaptiveResult?.plan
          : demoPlan
          ? normalizeResearchPlanV2DemoProviderOutput(parsedJson, request.input)
          : qualityPlan && contentVersion
          ? projectResearchPlanV2BriefWriter(parsedJson, allowedPublishers, {
              goal: isRecord(request.input) && typeof request.input.goal === 'string' ? request.input.goal : 'Research request',
              language: isRecord(request.input) && request.input.language === 'vi' ? 'vi' : 'en',
              researchMode: isRecord(request.input) && researchModeSchema.safeParse(request.input.researchMode).success
                ? request.input.researchMode as ResearchModeV1 : undefined,
            })
          : normalizeResearchPlanV2ProviderOutput(parsedJson, qualityPlan ? 1 : undefined, allowedPublishers);
        const plan = (qualityPlan ? researchPlanV2QualityWriterSchema : researchLegacyPlanV2Schema).safeParse(normalizedPlan);
        if (!plan.success) {
          if (qualityPlan && contentVersion) return withDetails({ result: researchQualityFailure('PLAN', 'VALIDATION_FAILURE', undefined, plan.error.issues), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          if (qualityPlan) return withDetails({ result: researchPlanValidationFailure('INVALID_SCHEMA', plan.error.issues), usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          const issueSummary = plan.error.issues.slice(0, 3)
            .map((issue) => `${issue.path.join('.') || 'root'}:${issue.code}`).join(',');
          throw malformed(`RESEARCH_PLAN_V2_SCHEMA_INVALID(${issueSummary})`);
        }
        return withDetails({ result: {
          plan: plan.data,
          ...(adaptiveResult ? { candidateUrls: adaptiveResult.candidateUrls, unmatchedTargetIds: adaptiveResult.unmatchedTargetIds } : {}),
          model: profile.model, providerCalls: 1,
        }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_DECIDE') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_DECIDE_JSON_INVALID'); }
        const decision = researchDecisionV1Schema.safeParse(normalizeResearchDecisionProviderOutput(parsedJson));
        if (!decision.success) {
          const issueSummary = decision.error.issues.slice(0, 3)
            .map((issue) => `${issue.path.join('.') || 'root'}:${issue.code}`).join(',');
          throw malformed(`RESEARCH_DECIDE_SCHEMA_INVALID(${issueSummary})`);
        }
        return withDetails({ result: { decision: decision.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_ANALYZE_V2') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch {
          if (qualityContent) return withDetails({ result: researchQualityFailure('ANALYZE', 'INVALID_JSON'), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          throw malformed('RESEARCH_ANALYZE_V2_JSON_INVALID');
        }
        const normalized = normalizeResearchStepArtifactV2ProviderOutput(parsedJson, {
          qualityVersion: prepared.canonicalStep?.qualityVersion,
          stepId: isRecord(request.input) && typeof request.input.stepId === 'string' ? request.input.stepId : 'analyze-1',
          basisHash: isRecord(request.input) && typeof request.input.basisHash === 'string' ? request.input.basisHash : '0'.repeat(64),
          questionIds: isRecord(request.input) && Array.isArray(request.input.questionIds)
            ? request.input.questionIds.filter((q): q is string => typeof q === 'string') : ['q1'],
          provider: profile.provider === 'groq' ? profile.provider : undefined,
          model: profile.model ?? DEFAULT_GROQ_MODEL,
          effort: prepared.canonicalStep?.reasoningEffort ?? 'LOW',
          sourceTargets: isRecord(request.input) && isRecord(request.input.sourceTargets)
            ? request.input.sourceTargets as Record<string, string[]> : undefined,
        });
        const artifact = researchStepArtifactV2Schema.safeParse(isRecord(normalized)
          ? { ...normalized, provider: profile.provider } : normalized);
        if (!artifact.success) {
          if (qualityContent) return withDetails({ result: researchQualityFailure('ANALYZE', 'SCHEMA_MISMATCH'), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
          const issueSummary = artifact.error.issues.slice(0, 3)
            .map((issue) => `${issue.path.join('.') || 'root'}:${issue.code}`).join(',');
          throw malformed(`RESEARCH_ANALYZE_V2_SCHEMA_INVALID(${issueSummary})`);
        }
        return withDetails({ result: { artifact: artifact.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_SYNTH_V2' && contentVersion && prepared.canonicalStep?.schemaName === 'research_report_text_v1') {
        if (message.content.length > 48_000) return withDetails({ result: researchQualityFailure('SYNTHESIS', 'VALIDATION_FAILURE'), usage,
          providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        return withDetails({ result: { reportText: message.content.trim() }, usage, providerRequestId: responseId,
          responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_SYNTH_V2' && prepared.canonicalStep?.schemaName === 'criterion_evidence_v2') {
        let parsed: unknown;
        try { parsed = JSON.parse(message.content); } catch {
          return withDetails({ result: researchQualityFailure('SYNTHESIS', 'INVALID_JSON'), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
        const assessment = researchCriterionEvidenceV2AssessmentSchema.safeParse(parsed);
        return withDetails({ result: assessment.success ? { criterionEvidenceV2: assessment.data }
          : researchQualityFailure('SYNTHESIS', 'SCHEMA_MISMATCH', undefined, assessment.error.issues), usage,
          providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_SYNTH_V2' && prepared.canonicalStep?.schemaName === 'research_advisor_lite_v1') {
        let parsed: unknown;
        try { parsed = JSON.parse(message.content); } catch {
          return withDetails({ result: researchQualityFailure('SYNTHESIS','INVALID_JSON'), usage,
            providerRequestId:responseId,responseHash,actualUsdMicros,reportedCostStatus });
        }
        const envelope = isRecord(parsed) && Array.isArray(parsed.facts) && parsed.facts.length <= 14
          && Array.isArray(parsed.advice) && parsed.advice.length <= 4
          && Object.keys(parsed).every(key => key === 'facts' || key === 'advice')
          ? { facts:parsed.facts, advice:parsed.advice } : undefined;
        if (envelope) {
          return withDetails({ result: { researchLite: envelope },
            usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
        const schemaCheck = researchLiteProviderResponseSchema.safeParse(parsed);
        const issues = schemaCheck.success ? undefined : schemaCheck.error.issues;
        return withDetails({ result: researchQualityFailure('SYNTHESIS', 'SCHEMA_MISMATCH', undefined, issues),
          usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_SYNTH_V2' && contentVersion
        && prepared.canonicalStep?.schemaName === 'research_report_structured_v2') {
        let parsedJson: unknown;
        try { parsedJson = JSON.parse(message.content); } catch {
          return withDetails({ result: researchQualityFailure('SYNTHESIS', 'INVALID_JSON'), usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
        const reportSections = isRecord(parsedJson) && Array.isArray(parsedJson.sections) ? parsedJson.sections.slice(0, 2) : [];
        return withDetails({ result: { reportSections }, usage, providerRequestId: responseId, responseHash,
          actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'RESEARCH_SYNTH' || prepared.kind === 'RESEARCH_SYNTH_V2') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_SYNTH_JSON_INVALID'); }
        const evidencePacket = isRecord(request.input) && Array.isArray(request.input.evidencePacket)
          ? request.input.evidencePacket
          : isRecord(request.input) && Array.isArray(request.input.selectedExcerpts)
            ? request.input.selectedExcerpts
            : [];
        const fallbackAsOf = isRecord(request.input) && typeof request.input.asOf === 'string'
          ? request.input.asOf : undefined;
        const synth = researchResultV1Schema.safeParse(normalizeResearchSynthesisProviderOutput(parsedJson, evidencePacket, fallbackAsOf));
        if (!synth.success) {
          const issueSummary = synth.error.issues.slice(0, 3)
            .map((issue) => `${issue.path.join('.') || 'root'}:${issue.code}`).join(',');
          throw malformed(`RESEARCH_SYNTH_SCHEMA_INVALID(${issueSummary})`);
        }
        return withDetails({ result: { result: synth.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
      }
      if (prepared.kind === 'TEXT') {
        if (request.purpose === 'career-intelligence') {
          if (choice.finish_reason !== 'stop') throw malformed('CAREER_FINISH_INVALID');
          let draft: unknown;
          const content = message.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu, '$1');
          try { draft = JSON.parse(content); } catch { throw malformed('CAREER_JSON_INVALID'); }
          if (!isRecord(draft)) throw malformed('CAREER_OBJECT_REQUIRED');
          // Preserve nullable fields for the owner's operation-specific schema.
          return withDetails({ result: { text: content, model: profile.model, providerCalls: 1 }, usage,
            providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
        try {
          const parsedText = JSON.parse(message.content) as unknown;
          const cleanedText = JSON.stringify(stripNullFields(parsedText));
          return withDetails({ result: { text: cleanedText, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        } catch {
          return withDetails({ result: { text: message.content, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
        }
      }
      return withDetails({ result: { text: message.content, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus });
    }

    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    // FIN-2: Under tool_choice='auto' for COMPANION, accept plain-text answers/refusals safely as GENERAL answer_learning.
    if (prepared.kind === 'COMPANION' && toolCalls.length === 0 && typeof message.content === 'string' && message.content.trim().length > 0) {
      const companionInput = companionGenerationInputSchema.safeParse(request.input);
      if (!companionInput.success) throw new AiProviderInputError('POLICY_DENIED');
      if (companionInput.data.delegationOptions?.enabled || companionInput.data.researchAdvisorUnavailable) {
        throw malformed('UNTYPED_COMPANION_RESPONSE');
      }
      const cleaned = cleanCompanionAnswerText({
        blocks: [{ text: message.content.trim(), evidence: 'GENERAL', citationRefs: [] }],
        groundingStatus: 'GENERAL',
      }) as RecordValue;
      const parsedCompanion = companionDraftAnswerSchema.safeParse(cleaned);
      if (!parsedCompanion.success) throw malformed('COMPANION_PLAIN_TEXT_INVALID');
      return withDetails({
        result: {
          functionCall: { name: 'answer_learning', args: parsedCompanion.data },
          usage,
          model: profile.model,
          rawResponseHash: responseHash,
          ...(prepared.truncated ? { truncated: true } : {}),
        },
        usage,
        providerRequestId: responseId,
        responseHash,
        actualUsdMicros,
        reportedCostStatus,
      });
    }

    if (toolCalls.length > 1) throw malformed('MULTIPLE_TOOL_CALLS');
    if (toolCalls.length !== 1) throw malformed('NO_TOOL_CALL');
    if (message.content !== null && message.content !== undefined && (typeof message.content !== 'string' || message.content.trim() !== '')) {
      throw malformed('NON_EMPTY_CONTENT');
    }
    const tool = toolCalls[0];
    const fn = isRecord(tool) && isRecord(tool.function) ? tool.function : undefined;
    if (!fn || tool.type !== 'function' || typeof fn.name !== 'string' || typeof fn.arguments !== 'string') {
      throw malformed('INVALID_FUNCTION_SHAPE');
    }
    let args: unknown;
    try { args = parseStrictToolArguments(fn.arguments); } catch {
      throw malformed('ARGS_JSON_INVALID');
    }
    if (!isRecord(args)) throw malformed('ARGS_NOT_RECORD');

    if (prepared.kind === 'OPERATOR') {
      const operatorInput = z.object({ toolSchemas: z.array(z.object({ name: z.string() })) }).safeParse(request.input);
      if (!operatorInput.success) throw new AiProviderInputError();
      const allowed = projectOperatorProviderDeclarations(operatorInput.data.toolSchemas.map(({ name }) => name)).map(({ name }) => name);
      const strippedArgs = stripNullFields(args);
      const normalized = normalizeOptionalFields({ kind: 'tool', name: fn.name, args: isRecord(strippedArgs) ? strippedArgs : args });
      const callArgs = isRecord(normalized) && isRecord(normalized.args) ? normalized.args
        : isRecord(strippedArgs) ? strippedArgs : args;
      const decision = allowed.includes(fn.name) ? parseOperatorProviderCall(fn.name, callArgs) : undefined;
      if (!decision) throw malformed('OPERATOR_DECISION_INVALID');
      return withDetails({
        result: {
          decision, usage, providerStatus: 'OK', rawResponseHash: responseHash, model: profile.model,
          ...(responseId ? { providerRequestId: responseId } : {}),
        },
        usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus,
      });
    }

    if (prepared.kind === 'COMPANION_READ') {
      const parsedInput = companionReadDecisionInputV1Schema.safeParse(request.input);
      if (!parsedInput.success) throw new AiProviderInputError();
      const allowed = projectCompanionReadProviderDeclarations(parsedInput.data.allowedTools).map(({ name }) => name);
      if (!allowed.includes(fn.name)) throw malformed('COMPANION_READ_DECISION_INVALID');
      const cleanedArgs = stripNullFields(args);
      const argRecord = isRecord(cleanedArgs) ? cleanedArgs : {};
      const extractedReadCalls = fn.name === 'read_roadmaps'
        ? extractCompanionReadCallsArg(argRecord, parsedInput.data.allowedTools)
        : undefined;
      const decisionValue = fn.name === 'read_roadmaps' && extractedReadCalls !== undefined
        ? { kind: 'READ', calls: extractedReadCalls }
        : fn.name === 'answer_read'
          ? {
              kind: 'ANSWER',
              answer: normalizeCompanionReadProviderAnswer(
                typeof argRecord.text === 'string' && !Object.hasOwn(argRecord, 'citationRefs')
                  ? { text: argRecord.text, citationRefs: [], ...(argRecord.groundingStatus !== undefined ? { groundingStatus: argRecord.groundingStatus } : {}) }
                  : argRecord,
              ),
            }
          : fn.name === 'clarify_read' && typeof argRecord.message === 'string'
              && Object.keys(argRecord).every((k) => k === 'message' || k === 'candidateRefs')
            ? { kind: 'CLARIFY', message: argRecord.message, candidateRefs: Array.isArray(argRecord.candidateRefs) ? argRecord.candidateRefs : [] }
            : fn.name === 'stop_read' && Object.keys(argRecord).length === 1 ? { kind: 'STOP', reason: argRecord.reason } : undefined;
      const decision = companionReadDecisionV1Schema.safeParse(decisionValue);
      const observedRefs = [...parsedInput.data.displayedRefs, ...parsedInput.data.observations.flatMap(({ page }) =>
        page.status === 'OK' || page.status === 'NO_MATCH' ? page.provenance.entityRefs : [])];
      if (!decision.success) {
        const fields = new Set(['kind', 'calls', 'name', 'args', 'query', 'cursor', 'limit', 'roadmapId', 'message', 'candidateRefs', 'id', 'answer', 'blocks', 'text', 'citationRefs', 'groundingStatus']);
        const issues = decision.error.issues.slice(0, 3).map((issue) => `${issue.code}:${issue.path.map((part) =>
          typeof part === 'number' ? '#' : typeof part === 'string' && fields.has(part) ? part : '_').join('.')}`);
        throw malformed(`COMPANION_READ_SCHEMA_${fn.name}:${issues.join(',')}`);
      }
      if (decision.data.kind === 'READ' && (decision.data.calls.some((call) => !parsedInput.data.allowedTools.includes(call.name))
        || parsedInput.data.phase === 'SYNTHESIZE')) throw malformed('COMPANION_READ_TOOL_SCOPE_INVALID');
      if (decision.data.kind === 'CLARIFY' && decision.data.candidateRefs.some((ref) =>
        !observedRefs.some((candidate) => JSON.stringify(candidate) === JSON.stringify(ref)))) {
        throw malformed('COMPANION_READ_REFERENCE_NOT_OBSERVED');
      }
      return withDetails({
        result: {
          decision: decision.data, usage, model: profile.model, rawResponseHash: responseHash,
          ...(responseId ? { providerRequestId: responseId } : {}),
        },
        usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus,
      });
    }

    if (prepared.kind === 'COMPANION') {
      const strippedCompanionArgs = stripNullFields(args);
      const companionArgs = isRecord(strippedCompanionArgs) ? strippedCompanionArgs : args;
      const companionInput = companionGenerationInputSchema.safeParse(request.input);
      if (!companionInput.success) throw new AiProviderInputError('POLICY_DENIED');

      if (fn.name === 'delegate_research') {
        if (!companionInput.data.delegationOptions?.enabled
          || !companionInput.data.delegationOptions.availableCapabilities.includes('research.advisor')) {
          throw malformed('UNEXPECTED_TOOL_OR_KEYS');
        }
        const allowedContextRefIds = new Set(
          (companionInput.data.delegationOptions.observedContextRefs ?? []).map((ref) => ref.id),
        );
        const parsedDelegation = parseCompanionDelegationCall(companionArgs, allowedContextRefIds);
        if (!parsedDelegation) {
          throw malformed('DELEGATE_RESEARCH_INVALID');
        }
        return withDetails({
          result: {
            functionCall: {
              name: 'delegate_research',
              args: {
                goal: parsedDelegation.goal,
                deliverable: parsedDelegation.deliverable,
                language: parsedDelegation.language,
                focusQuestions: parsedDelegation.focusQuestions,
                contextRefIds: parsedDelegation.contextRefIds,
              },
            },
            usage,
            model: profile.model,
            rawResponseHash: responseHash,
            ...(prepared.truncated ? { truncated: true } : {}),
          },
          usage,
          providerRequestId: responseId,
          responseHash,
          actualUsdMicros,
          reportedCostStatus,
        });
      }

      if (fn.name === 'clarify_intent') {
        if (prepared.allowedCompanionFunctionNames && !prepared.allowedCompanionFunctionNames.includes('clarify_intent')) {
          throw malformed('UNEXPECTED_TOOL_OR_KEYS');
        }
        const parsedClarify = companionClarifyToolArgsSchema.safeParse(companionArgs);
        if (!parsedClarify.success) {
          throw malformed('CLARIFY_INTENT_INVALID');
        }
        return withDetails({
          result: {
            functionCall: { name: 'clarify_intent', args: parsedClarify.data },
            usage,
            model: profile.model,
            rawResponseHash: responseHash,
            ...(prepared.truncated ? { truncated: true } : {}),
          },
          usage,
          providerRequestId: responseId,
          responseHash,
          actualUsdMicros,
          reportedCostStatus,
        });
      }

      if (fn.name === 'report_unsupported') {
        if (prepared.allowedCompanionFunctionNames && !prepared.allowedCompanionFunctionNames.includes('report_unsupported')) {
          throw malformed('UNEXPECTED_TOOL_OR_KEYS');
        }
        const parsedUnsupported = companionUnsupportedToolArgsSchema.safeParse(companionArgs);
        if (!parsedUnsupported.success) {
          throw malformed('REPORT_UNSUPPORTED_INVALID');
        }
        return withDetails({
          result: {
            functionCall: { name: 'report_unsupported', args: parsedUnsupported.data },
            usage,
            model: profile.model,
            rawResponseHash: responseHash,
            ...(prepared.truncated ? { truncated: true } : {}),
          },
          usage,
          providerRequestId: responseId,
          responseHash,
          actualUsdMicros,
          reportedCostStatus,
        });
      }

      if (fn.name !== 'answer_learning' || Object.keys(companionArgs).some((key) => !['blocks', 'groundingStatus', 'researchUseSelection'].includes(key))) {
        throw malformed('UNEXPECTED_TOOL_OR_KEYS');
      }
      const proposedSelection = researchUseSelectionV1Schema.safeParse(companionArgs.researchUseSelection);
      const cleanedArgs = { ...(cleanCompanionAnswerText(companionArgs) as Record<string, unknown>) };
      delete cleanedArgs.researchUseSelection;
      const validPassageRefs = new Set(companionInput.data.passages.map((p) => p.refId));
      const researchFindingIds = new Set(
        companionInput.data.researchContext?.flatMap((item) => item.findings.map((finding) => finding.findingId)) ?? [],
      );
      const rawBlocks = Array.isArray(cleanedArgs.blocks) ? cleanedArgs.blocks.filter(isRecord) : [];
      const rawGroundedBlocks = rawBlocks.filter((block): block is Record<string, unknown> => block.evidence === 'GROUNDED');
      const canGround = rawGroundedBlocks.length > 0 && companionInput.data.passages.length > 0;
      const leakedResearchFindingIds = !canGround && rawGroundedBlocks.length > 0 && rawGroundedBlocks.every((block) =>
        Array.isArray(block.citationRefs) && block.citationRefs.length > 0
          && block.citationRefs.every((ref: unknown) => typeof ref === 'string' && researchFindingIds.has(ref)));
      const effectiveGroundingStatus = leakedResearchFindingIds && cleanedArgs.groundingStatus === 'GROUNDED'
        ? 'GENERAL'
        : cleanedArgs.groundingStatus;
      const normalizedBlocks = Array.isArray(cleanedArgs.blocks)
        ? cleanedArgs.blocks.map((block) => {
            if (!isRecord(block)) return block;
            if (block.evidence === 'GROUNDED' && canGround) {
              const citations = Array.isArray(block.citationRefs)
                ? block.citationRefs.filter((ref): ref is string => typeof ref === 'string' && validPassageRefs.has(ref))
                : [];
              if (citations.length > 0) return { ...block, citationRefs: citations };
              return { ...block, evidence: 'GENERAL', citationRefs: [] };
            }
            if (leakedResearchFindingIds || block.evidence === 'GENERAL') {
              return { ...block, evidence: 'GENERAL', citationRefs: [] };
            }
            return {
              ...block,
              citationRefs: Array.isArray(block.citationRefs) ? block.citationRefs : [],
            };
          })
        : cleanedArgs.blocks;
      const hasActualGroundedBlock = Array.isArray(normalizedBlocks) && normalizedBlocks.some((b) => isRecord(b) && b.evidence === 'GROUNDED');
      const finalGroundingStatus = hasActualGroundedBlock
        ? 'GROUNDED'
        : (effectiveGroundingStatus === 'GROUNDED' ? 'GENERAL' : effectiveGroundingStatus);
      const parsedCompanion = companionDraftAnswerSchema.safeParse({
        ...cleanedArgs,
        groundingStatus: finalGroundingStatus,
        blocks: normalizedBlocks,
      });
      if (!parsedCompanion.success) {
        const issueSummary = parsedCompanion.error.issues.slice(0, 3)
          .map((issue) => `${issue.path.join('.') || 'root'}:${issue.code}`).join(',');
        throw malformed(`COMPANION_SCHEMA_INVALID(${issueSummary})`);
      }
      const researchUseSelection = companionInput.data.researchContext?.length && proposedSelection.success
        ? proposedSelection.data : undefined;
      return withDetails({
        result: {
          functionCall: {
            name: fn.name,
            args: {
              ...parsedCompanion.data,
              ...(researchUseSelection ? { researchUseSelection } : {}),
            },
          },
          usage,
          model: profile.model,
          rawResponseHash: responseHash,
          ...(prepared.truncated ? { truncated: true } : {}),
        },
        usage,
        providerRequestId: responseId,
        responseHash,
        actualUsdMicros,
        reportedCostStatus,
      });
    }
    throw new AiProviderInputError();
  }
}

const SSE_WIRE_MAX_BYTES = 32 * 1024 * 1024;
const SSE_EVENT_MAX_BYTES = 512 * 1024;
const SSE_RETAINED_MAX_BYTES = 512 * 1024;

class OpenAiCompatibleEventStream {
  private decoder = new TextDecoder('utf-8', { fatal: true });
  private line = '';
  private data = '';
  private eventBytes = 0;
  private pendingCr = false;
  private malformed = false;
  private malformedDetail = 'SSE_INVALID_ENVELOPE';
  private overflow = false;
  private retainedBytes = 0;
  private id: string | undefined;
  private responseModel: string | undefined;
  private content = '';
  private refusal = '';
  private finishReason: string | undefined;
  private usage: unknown;
  private done = false;
  private providerFailure = false;
  constructor(private readonly model: string, private readonly contentChars = Infinity) {}

  push(bytes: Uint8Array): void {
    if (this.malformed) return;
    let text: string;
    try { text = this.decoder.decode(bytes, { stream: true }); }
    catch { this.malformed = true; this.malformedDetail = 'SSE_INVALID_UTF8'; return; }
    this.consumeText(text);
  }

  private consumeText(text: string, final = false): void {
    text = (this.pendingCr ? '\r' : '') + text;
    this.pendingCr = !final && text.endsWith('\r');
    if (this.pendingCr) text = text.slice(0, -1);
    const lines = text.split(/(\r\n|\r|\n)/u);
    for (let index = 0; index < lines.length; index += 2) {
      const part = lines[index]!;
      const delimiter = lines[index + 1] ?? '';
      this.eventBytes += Buffer.byteLength(part, 'utf8') + delimiter.length;
      if (this.eventBytes > SSE_EVENT_MAX_BYTES) throw new BoundedHttpError('RESPONSE_TOO_LARGE', 200, 'UNKNOWN', true);
      this.line += part;
      if (!delimiter) break;
      if (this.line === '') {
        this.consumeEvent(this.data);
        this.data = ''; this.eventBytes = 0;
      } else if (this.line.startsWith('data:')) {
        this.data += (this.data ? '\n' : '') + this.line.slice(5).replace(/^ /u, '');
      }
      this.line = '';
    }
  }

  private consumeEvent(data: string): void {
    if (this.malformed || !data) return;
    const invalid: (detail?: string) => never = (detail = 'SSE_INVALID_ENVELOPE') => {
      this.malformedDetail = detail; throw new Error('SSE_INVALID');
    };
    try {
      if (this.done) invalid('SSE_DATA_AFTER_DONE');
      if (data === '[DONE]') { this.done = true; return; }
      let chunk: unknown;
      try { chunk = JSON.parse(data); } catch { invalid('SSE_INVALID_JSON'); }
      if (!isRecord(chunk) || !Array.isArray(chunk.choices)) invalid();
      if (chunk.error !== undefined) {
        if (chunk.choices.length || this.usage !== undefined || !parseUsage(chunk.usage)) invalid('SSE_ERROR_EVENT');
        if (chunk.id !== undefined && (!safeId(chunk.id) || this.id !== undefined && chunk.id !== this.id)) invalid('SSE_ID_MISMATCH');
        if (chunk.model !== undefined && (typeof chunk.model !== 'string'
          || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/u.test(chunk.model)
          || this.responseModel !== undefined && chunk.model !== this.responseModel)) invalid('SSE_MODEL_MISMATCH');
        this.captureUsage(chunk.usage);
        this.providerFailure = true; this.content = ''; this.refusal = ''; return;
      }
      if (this.providerFailure) invalid('SSE_DATA_AFTER_ERROR');
      const terminalUsageOnly = chunk.choices.length === 0 && chunk.usage != null && Boolean(this.finishReason);
      const model = terminalUsageOnly && chunk.model === undefined ? this.responseModel : chunk.model;
      if (typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/u.test(model)
        || this.responseModel !== undefined && model !== this.responseModel) invalid('SSE_MODEL_MISMATCH');
      this.responseModel = model;
      const currentId = terminalUsageOnly && chunk.id === undefined ? this.id : safeId(chunk.id);
      if (!currentId || this.id && currentId !== this.id) invalid('SSE_ID_MISMATCH');
      this.id = currentId;
      if (chunk.choices.length) {
        if (this.finishReason || chunk.choices.length !== 1) invalid('SSE_CHOICE_SEQUENCE');
        const choice = chunk.choices[0];
        if (!isRecord(choice) || choice.index !== 0 || !isRecord(choice.delta)) invalid();
        const delta = choice.delta;
        if (delta.tool_calls != null || delta.function_call != null) invalid();
        for (const key of ['content', 'refusal'] as const) {
          if (delta[key] == null) continue;
          if (typeof delta[key] !== 'string') invalid();
          const value = delta[key] as string;
          this.retainedBytes += Buffer.byteLength(value, 'utf8');
          if (this.retainedBytes > SSE_RETAINED_MAX_BYTES || this.content.length + this.refusal.length + value.length > this.contentChars) {
            this.overflow = true; this.content = ''; this.refusal = '';
          }
          if (!this.overflow) {
            if (key === 'content') this.content += value;
            else this.refusal += value;
          }
        }
        if (choice.finish_reason != null) {
          if (typeof choice.finish_reason !== 'string' || !choice.finish_reason || choice.finish_reason.length > 64) invalid();
          this.finishReason = choice.finish_reason;
        }
      }
      if (chunk.usage != null) {
        if (this.usage !== undefined || !this.finishReason || !parseUsage(chunk.usage)) invalid('SSE_USAGE_SEQUENCE');
        this.captureUsage(chunk.usage);
      }
    } catch { this.malformed = true; this.content = ''; this.refusal = ''; }
  }

  private captureUsage(value: unknown): void {
    const raw = value as RecordValue;
    const tokens = parseUsage(raw)!;
    const details = parseTokenDetails(raw);
    this.usage = {
      prompt_tokens: tokens.inputTokens,
      completion_tokens: tokens.outputTokens,
      ...(raw.total_tokens === undefined ? {} : {total_tokens:typeof raw.total_tokens === 'number' ? raw.total_tokens : 'INVALID'}),
      ...(details?.cachedTokens === undefined ? {} : { prompt_tokens_details: { cached_tokens: details.cachedTokens } }),
      ...(details?.reasoningTokens === undefined ? {} : { completion_tokens_details: { reasoning_tokens: details.reasoningTokens } }),
      ...(raw.cost === undefined ? {} : { cost: typeof raw.cost === 'number' || typeof raw.cost === 'string' && raw.cost.length <= 80 ? raw.cost : 'MALFORMED' }),
    };
  }

  finish(): RecordValue {
    let tail = '';
    try { tail = this.decoder.decode(); } catch { this.malformed = true; this.malformedDetail = 'SSE_INVALID_UTF8'; }
    this.consumeText(tail, true);
    if (!this.malformed && this.providerFailure && this.usage !== undefined && !this.line && !this.data) {
      return { id: this.id, model: this.model, usage: this.usage, error: { code: 'STREAM_GENERATION_FAILED' } };
    }
    if (this.malformed || this.line || this.data || !this.done || !this.id || !this.finishReason || this.usage === undefined) {
      const detail = this.malformed ? this.malformedDetail : this.line || this.data ? 'SSE_INCOMPLETE_EVENT'
        : !this.done ? 'SSE_MISSING_DONE' : !this.id ? 'SSE_MISSING_ID' : !this.finishReason ? 'SSE_MISSING_FINISH' : 'SSE_MISSING_USAGE';
      throw new OpenAiCompatibleProviderError(
        'GENERATE', 'MALFORMED_RESPONSE', 200, 'SENT', undefined, undefined, undefined, 'VALIDATION', 'MISSING', detail, undefined, undefined, 'TRANSPORT_AMBIGUOUS',
      );
    }
    if (!['stop', 'length', 'content_filter'].includes(this.finishReason)) {
      return { id: this.id, model: this.model, usage: this.usage, error: { code: 'STREAM_GENERATION_FAILED' } };
    }
    return {
      id: this.id,
      model: this.model,
      ...(this.responseModel !== this.model ? { responseModelHash: serviceBodyHash(this.responseModel) } : {}),
      choices: [{
        finish_reason: this.finishReason,
        message: { content: this.content, ...(this.refusal ? { refusal: this.refusal } : {}) },
      }],
      usage: this.usage,
      ...(this.overflow ? { retainedContentOverflow: true } : {}),
    };
  }
}

export class OpenAiCompatibleProviderTransport {
  constructor(private readonly boundedFetch: typeof fetchBounded = fetchBounded) {}

  async generate(
    profile: ProviderProfile,
    body: string,
    deadlineAt: number,
    signal?: AbortSignal,
    beforeFetch?: () => void | Promise<void>,
  ): Promise<{ body: unknown; responseHash: string; rateLimit?: string }> {
    if (!matchesCompletionEndpoint(profile) || !profile.apiKey || !profile.endpoint || !profile.model
      || Buffer.byteLength(body, 'utf8') > AI_REQUEST_MAX_BYTES || !Number.isSafeInteger(deadlineAt) || deadlineAt <= Date.now()
      || signal?.aborted) {
      throw new OpenAiCompatibleProviderError('GENERATE', 'REQUEST_LIMIT_EXCEEDED', undefined, 'NOT_SENT', undefined, undefined, undefined, 'LOCAL_RUNTIME', 'MISSING', undefined, undefined, undefined, 'PRE_GENERATION');
    }
    try { new Headers({ authorization: `Bearer ${profile.apiKey}`, 'content-type': 'application/json' }); }
    catch {
      throw new OpenAiCompatibleProviderError('GENERATE', 'REQUEST_LIMIT_EXCEEDED', undefined, 'NOT_SENT', undefined, undefined, undefined, 'LOCAL_RUNTIME', 'MISSING', undefined, undefined, undefined, 'PRE_GENERATION');
    }
    await beforeFetch?.();
    try {
      const sent = JSON.parse(body) as RecordValue;
      const stream = sent.stream === true
        ? new OpenAiCompatibleEventStream(profile.model, sent.response_format ? Infinity : 48_000) : undefined;
      let streaming = false;
      const response = await this.boundedFetch(profile.endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: { authorization: `Bearer ${profile.apiKey}`, 'content-type': 'application/json' },
        body,
        ...(signal ? { signal } : {}),
      }, {
        deadlineAt,
        maxRequestBytes: AI_REQUEST_MAX_BYTES,
        maxResponseBytes: MAX_RESPONSE_BYTES,
        pinnedPublicHttps: shouldPinPublicHttps(profile),
        now: Date.now,
        ...(stream ? {
          streamResponse: {
            maxResponseBytes: SSE_WIRE_MAX_BYTES,
            accept: (status: number, headers: Headers) => {
              streaming = status === 200 && headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() === 'text/event-stream';
              return streaming;
            },
            onChunk: (bytes: Uint8Array) => stream.push(bytes),
          },
        } : {}),
      });
      if (!response.ok) {
        const category: OpenAiCompatibleProviderErrorCategory = response.status === 400 ? 'BAD_REQUEST'
          : response.status === 413 ? 'REQUEST_LIMIT_EXCEEDED'
            : response.status === 402 ? 'PRECONDITION_FAILED'
              : response.status === 401 || response.status === 403 ? 'AUTH_FAILED'
                : response.status === 429 ? 'RATE_LIMIT_EXCEEDED'
                  : response.status >= 500 ? 'TRANSIENT_SERVER_ERROR' : 'UNKNOWN';
        const rawRetryAfter = response.headers.get('retry-after');
        const retryAfterSeconds = rawRetryAfter && /^[0-9]{1,6}$/u.test(rawRetryAfter) ? Number(rawRetryAfter) : undefined;
        const retryAfterMs = retryAfterSeconds === undefined ? undefined : retryAfterSeconds * 1_000;
        const payload: unknown = response.status === 400 || response.status === 413 ? await response.json().catch(() => undefined) : undefined;
        const rawErrCode = isRecord(payload) && isRecord(payload.error) ? payload.error.code : undefined;
        const rawErrType = isRecord(payload) && isRecord(payload.error) ? payload.error.type : undefined;
        const rawErrMessage = isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === 'string'
          ? payload.error.message : '';
        const detail = response.status === 413
          ? (rawErrCode === 'rate_limit_exceeded' || /tokens per minute|\btpm\b|request too large for model/iu.test(rawErrMessage)
              ? 'TPM_REQUEST_TOO_LARGE'
              : 'HTTP_PAYLOAD_TOO_LARGE')
          : rawErrCode === 'tool_use_failed'
            ? 'TOOL_USE_FAILED'
            : rawErrCode === 'json_validate_failed'
              ? 'JSON_VALIDATION_FAILED'
              : rawErrType === 'invalid_request_error'
                ? 'INVALID_REQUEST_SCHEMA'
                : undefined;
        const certainty: 'NOT_SENT' | 'SENT' = 'SENT';
        const failureStage: ProviderFailureStage =
          response.status === 400 && detail === 'INVALID_REQUEST_SCHEMA'
            || response.status === 401
            || response.status === 402
            || response.status === 403
            || response.status === 413
            || response.status === 429
            ? 'PRE_GENERATION'
            : 'POST_GENERATION';
        const requestId = safeId(response.headers.get('x-request-id'));
        console.warn('[OpenAiCompatibleProviderTransport] HTTP error', {
          provider: profile.provider,
          status: response.status,
          detail,
          failureStage,
          requestId,
        });
        throw new OpenAiCompatibleProviderError(
          'GENERATE', category, response.status, certainty, undefined, requestId, undefined,
          'PROVIDER', 'MISSING', detail, retryAfterMs, undefined, failureStage,
        );
      }
      let parsed: unknown;
      try {
        if (sent.stream === true) {
          if (response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'text/event-stream') {
            throw new OpenAiCompatibleProviderError(
              'GENERATE', 'MALFORMED_RESPONSE', response.status, 'SENT', undefined, undefined, undefined,
              'VALIDATION', 'MISSING', 'SSE_CONTENT_TYPE', undefined, undefined, 'TRANSPORT_AMBIGUOUS',
            );
          }
          if (!stream || !streaming) {
            throw new OpenAiCompatibleProviderError(
              'GENERATE', 'MALFORMED_RESPONSE', response.status, 'SENT', undefined, undefined, undefined,
              'VALIDATION', 'MISSING', 'SSE_NOT_CONSUMED', undefined, undefined, 'TRANSPORT_AMBIGUOUS',
            );
          }
          parsed = stream.finish();
        } else {
          parsed = await response.json();
        }
      } catch (error) {
        if (error instanceof OpenAiCompatibleProviderError || error instanceof BoundedHttpError) throw error;
        throw new OpenAiCompatibleProviderError(
          'GENERATE', 'MALFORMED_RESPONSE', response.status, 'SENT', undefined, undefined, undefined,
          'VALIDATION', 'MISSING', 'JSON_BODY_UNREADABLE', undefined, undefined, 'TRANSPORT_AMBIGUOUS',
        );
      }
      const rateHeaders = [
        'limit-requests', 'limit-tokens', 'remaining-requests', 'remaining-tokens', 'reset-requests', 'reset-tokens',
      ].flatMap((name) => {
        const value = response.headers.get(`x-ratelimit-${name}`);
        return value && /^[0-9.ghmsd]{1,32}$/u.test(value) ? [`${name}=${value}`] : [];
      });
      const rateLimit = profile.provider === 'groq' || rateHeaders.length
        ? [`HTTP_${response.status}`, ...rateHeaders].join('|') : undefined;
      return { body: parsed, responseHash: serviceBodyHash(parsed), ...(rateLimit ? { rateLimit } : {}) };
    } catch (error) {
      if (error instanceof OpenAiCompatibleProviderError) throw error;
      const category: OpenAiCompatibleProviderErrorCategory = error instanceof BoundedHttpError
        ? error.code === 'DEADLINE_EXCEEDED' ? 'LOCAL_DEADLINE_EXCEEDED'
          : error.code === 'REQUEST_ABORTED' ? 'CALLER_ABORTED'
            : error.code === 'RESPONSE_TOO_LARGE' ? 'RESPONSE_TOO_LARGE' : 'REQUEST_LIMIT_EXCEEDED'
        : 'TRANSPORT_FAILURE';
      const certainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN' = error instanceof BoundedHttpError && error.code === 'REQUEST_TOO_LARGE' ? 'NOT_SENT'
        : error instanceof BoundedHttpError && error.code === 'RESPONSE_TOO_LARGE' ? 'SENT' : 'UNKNOWN';
      const failureStage: ProviderFailureStage = certainty === 'NOT_SENT' ? 'PRE_GENERATION' : 'TRANSPORT_AMBIGUOUS';
      throw new OpenAiCompatibleProviderError(
        'GENERATE', category,
        error instanceof BoundedHttpError ? error.httpStatus : undefined, certainty, undefined, undefined, undefined,
        error instanceof BoundedHttpError ? 'LOCAL_RUNTIME' : 'NETWORK', 'MISSING', undefined, undefined, undefined, failureStage,
      );
    }
  }
}
