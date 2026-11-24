import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AI_REQUEST_MAX_BYTES, companionDraftAnswerSchema, companionGenerationInputSchema, companionReadDecisionInputV1Schema, companionReadDecisionV1Schema, researchDecisionV1Schema, researchPlanV1Schema, researchPlanV2Schema, researchResultV1Schema, researchUseSelectionV1Schema, type AiCapabilityRequest } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { ProviderProfile } from '../../agent-core/policies/ai-policy.js';
import { normalizeCompanionReadProviderAnswer, parseOperatorProviderCall,
  projectCompanionReadProviderDeclarations, projectOperatorProviderDeclarations, unflattenCompanionReadProviderCalls } from '../../agent-core/tools/capability-definitions.js';
import { normalizeOptionalFields } from '../../agent-core/tools/operator-provider-protocol.js';
import { AiProviderInputError, AiProviderRegistry, cleanCompanionAnswerText, normalizeResearchDecisionProviderOutput,
  normalizeResearchPlanV2ProviderOutput, normalizeResearchSynthesisProviderOutput, type ExtractedProviderResult,
  type PreparedProviderRequest } from './provider-registry.js';
import { BoundedHttpError, fetchBounded } from '@lms/nestjs-common';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_KEY_URL = 'https://openrouter.ai/api/v1/key';
const MAX_RESPONSE_BYTES = AI_REQUEST_MAX_BYTES;
type RecordValue = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordValue => typeof value === 'object' && value !== null && !Array.isArray(value);

export function openRouterAccountBinding(key: string, account: RecordValue): string | undefined {
  if (typeof account.creator_user_id !== 'string' || !account.creator_user_id
    || !('organization_id' in account) || !('workspace_id' in account)
    || account.organization_id !== null && typeof account.organization_id !== 'string'
    || account.workspace_id !== null && typeof account.workspace_id !== 'string') return undefined;
  return createHash('sha256').update(JSON.stringify([account.creator_user_id, account.organization_id,
    account.workspace_id, createHash('sha256').update(key).digest('hex')])).digest('hex');
}

export type OpenRouterProviderErrorCategory = 'BAD_REQUEST' | 'PRECONDITION_FAILED' | 'AUTH_FAILED' | 'RATE_LIMIT_EXCEEDED'
  | 'TRANSIENT_SERVER_ERROR' | 'RESPONSE_TOO_LARGE' | 'LOCAL_DEADLINE_EXCEEDED' | 'CALLER_ABORTED'
  | 'TRANSPORT_FAILURE' | 'MALFORMED_RESPONSE' | 'REQUEST_LIMIT_EXCEEDED' | 'UNKNOWN';
export class OpenRouterProviderError extends Error {
  constructor(readonly phase: 'GENERATE', readonly category: OpenRouterProviderErrorCategory,
    readonly providerStatus?: number, readonly dispatchCertainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN' = 'UNKNOWN',
    readonly usage?: { inputTokens: number; outputTokens: number }, readonly providerRequestId?: string,
    readonly actualUsdMicros?: bigint, readonly errorOrigin: 'PROVIDER' | 'VALIDATION' | 'LOCAL_RUNTIME' | 'NETWORK' =
      providerStatus !== undefined ? 'PROVIDER' : category === 'MALFORMED_RESPONSE' ? 'VALIDATION'
        : category === 'TRANSPORT_FAILURE' ? 'NETWORK' : 'LOCAL_RUNTIME',
    readonly reportedCostStatus: 'REPORTED' | 'MISSING' | 'MALFORMED' = actualUsdMicros !== undefined ? 'REPORTED' : 'MISSING',
    readonly malformedDetail?: string) {
    super(`OpenRouter provider request failed (${phase})`);
    this.name = 'OpenRouterProviderError';
  }
}

/**
 * Parses OpenRouter tool arguments strictly. Only escapes raw literal CR/LF/TAB characters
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

function json(value: unknown): string {
  try { const encoded = JSON.stringify(value); if (encoded !== undefined) return encoded; } catch { /* validation below */ }
  throw new AiProviderInputError();
}
function declarationsFrom(payload: RecordValue): RecordValue[] {
  const tools = Array.isArray(payload.tools) ? payload.tools : [];
  return tools.flatMap((tool) => isRecord(tool) && Array.isArray(tool.functionDeclarations)
    ? tool.functionDeclarations.filter(isRecord) : []);
}
function toOpenRouterStrictJsonSchema(node: unknown): unknown {
  if (!isRecord(node)) return node;
  const rawType = typeof node.type === 'string' ? node.type.toLowerCase() : undefined;
  const out: RecordValue = { ...node };
  if (Array.isArray(node.anyOf)) out.anyOf = node.anyOf.map(toOpenRouterStrictJsonSchema);
  if (rawType) out.type = rawType;
  if (rawType === 'array' && node.items !== undefined) {
    out.items = toOpenRouterStrictJsonSchema(node.items);
  }
  if (rawType === 'object' && isRecord(node.properties)) {
    const reqSet = new Set(Array.isArray(node.required) ? node.required.filter((r): r is string => typeof r === 'string') : []);
    const nextProps: RecordValue = {};
    const allKeys: string[] = [];
    for (const [k, v] of Object.entries(node.properties)) {
      allKeys.push(k);
      const converted = toOpenRouterStrictJsonSchema(v);
      if (!reqSet.has(k) && isRecord(converted) && typeof converted.type === 'string') {
        nextProps[k] = { ...converted, type: [converted.type, 'null'] };
      } else {
        nextProps[k] = converted;
      }
    }
    out.properties = nextProps;
    out.required = allKeys;
    out.additionalProperties = false;
  }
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

function toOpenRouterRequest(payload: RecordValue, profile: ProviderProfile, maxOutputTokens: number): RecordValue {
  const system = isRecord(payload.systemInstruction) && Array.isArray(payload.systemInstruction.parts)
    ? payload.systemInstruction.parts.flatMap((part) => isRecord(part) && typeof part.text === 'string' ? [part.text] : []).join('') : '';
  const contents = Array.isArray(payload.contents) ? payload.contents : [];
  const messages = [ ...(system ? [{ role: 'system', content: system }] : []), ...contents.map((content) => {
    if (!isRecord(content) || !Array.isArray(content.parts)) throw new AiProviderInputError();
    const text = content.parts.flatMap((part) => isRecord(part) && typeof part.text === 'string' ? [part.text] : []).join('');
    if (!text) throw new AiProviderInputError();
    return { role: content.role === 'model' ? 'assistant' : 'user', content: text };
  }) ];
  const declarations = declarationsFrom(payload);
  const generationConfig = isRecord(payload.generationConfig) ? payload.generationConfig : {};
  const body: RecordValue = { model: profile.model, messages, stream: false, max_tokens: maxOutputTokens,
    reasoning: { enabled: false }, provider: { allow_fallbacks: false, only: [profile.endpointTag], require_parameters: true,
      max_price: { prompt: 0, completion: 0, request: 0 }, data_collection: 'deny', zdr: true } };
  if (declarations.length) {
    body.tools = declarations.map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } }));
    body.tool_choice = 'required';
  }
  if (isRecord(generationConfig.responseFormat) && isRecord(generationConfig.responseFormat.text)
    && isRecord(generationConfig.responseFormat.text.schema)) {
    body.response_format = { type: 'json_schema', json_schema: { name: 'nexedu_response', strict: true,
      schema: toOpenRouterStrictJsonSchema(generationConfig.responseFormat.text.schema) } };
  }
  if (!profile.endpointTag || profile.endpoint !== OPENROUTER_URL || !profile.model || !profile.apiKey
    || !profile.accountAlias || Buffer.byteLength(json(body), 'utf8') > AI_REQUEST_MAX_BYTES) throw new AiProviderInputError('POLICY_DENIED');
  return body;
}
function parseUsage(value: unknown): { inputTokens: number; outputTokens: number } | undefined {
  if (!isRecord(value) || !Number.isSafeInteger(value.prompt_tokens) || (value.prompt_tokens as number) < 0
    || !Number.isSafeInteger(value.completion_tokens) || (value.completion_tokens as number) < 0) return undefined;
  return { inputTokens: value.prompt_tokens as number, outputTokens: value.completion_tokens as number };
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

export class OpenRouterProviderAdapter {
  constructor(private readonly registry: AiProviderRegistry = new AiProviderRegistry()) {}

  prepare(request: AiCapabilityRequest, profile: ProviderProfile,
    options?: { qualificationArm?: 'B0' | 'P' | 'Q' | 'PQ'; maxOutputTokens?: number }): PreparedProviderRequest {
    if (!profile.enabled || !profile.configured || profile.provider !== 'openrouter' || request.dataPolicy !== 'GENERAL'
      || !request.consent.accepted || request.purpose === 'career-intelligence') throw new AiProviderInputError('POLICY_DENIED');
    const canonical = this.registry.prepare(request, profile, options);
    let geminiBody: unknown;
    try { geminiBody = JSON.parse(canonical.generationBody) as unknown; } catch { throw new AiProviderInputError(); }
    if (!isRecord(geminiBody)) throw new AiProviderInputError();
    const body = toOpenRouterRequest(geminiBody, profile, canonical.maxOutputTokens);
    const generationBody = json(body);
    const promptBody = json({ model: body.model, messages: body.messages, tools: body.tools ?? [] });
    if (Buffer.byteLength(generationBody, 'utf8') > AI_REQUEST_MAX_BYTES || Buffer.byteLength(promptBody, 'utf8') > profile.maxPromptBytes) {
      throw new AiProviderInputError();
    }
    return { ...canonical, countTokensBody: promptBody, generationBody,
      inputEstimateTokens: Math.ceil(Buffer.byteLength(promptBody, 'utf8') / 1) + 1_024 };
  }

  extract(request: AiCapabilityRequest, profile: ProviderProfile, prepared: PreparedProviderRequest, response: unknown): ExtractedProviderResult {
    const responseHash = serviceBodyHash(response);
    const responseId = isRecord(response) ? safeId(response.id) : undefined;
    const usage = isRecord(response) ? parseUsage(response.usage) : undefined;
    const actualUsdMicros = isRecord(response) && isRecord(response.usage) ? parseCost(response.usage.cost) : undefined;
    const reportedCostStatus = isRecord(response) && isRecord(response.usage)
      ? costStatus(response.usage.cost, actualUsdMicros) : 'MISSING';
    const malformed = (detail: string) => new OpenRouterProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT', usage, responseId,
      actualUsdMicros, undefined, reportedCostStatus, detail);
    if (isRecord(response) && response.error !== undefined) throw malformed('HTTP_ERROR_ENVELOPE');
    if (!isRecord(response) || !Array.isArray(response.choices) || response.choices.length !== 1) throw malformed('INVALID_ENVELOPE');
    if (response.model !== profile.model) throw malformed('MODEL_MISMATCH');
    if (!usage) throw malformed('MISSING_USAGE');
    const choice = response.choices[0];
    const message = isRecord(choice) && isRecord(choice.message) ? choice.message : undefined;
    if (!message) throw malformed('INVALID_ENVELOPE');
    if (choice.finish_reason === 'length') throw malformed('FINISH_LENGTH');
    if (message.refusal) throw malformed('REFUSAL');
    if (
      prepared.kind === 'TEXT' ||
      prepared.kind === 'RESEARCH_PLAN' ||
      prepared.kind === 'RESEARCH_PLAN_V2' ||
      prepared.kind === 'RESEARCH_DECIDE' ||
      prepared.kind === 'RESEARCH_SYNTH'
    ) {
      if (typeof message.content !== 'string' || !message.content.trim() || Array.isArray(message.tool_calls)) {
        throw malformed('INVALID_TEXT_RESPONSE');
      }
      if (prepared.kind === 'RESEARCH_PLAN') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_PLAN_JSON_INVALID'); }
        const plan = researchPlanV1Schema.safeParse(parsedJson);
        if (!plan.success) throw malformed('RESEARCH_PLAN_SCHEMA_INVALID');
        return { result: { plan: plan.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
      }
      if (prepared.kind === 'RESEARCH_PLAN_V2') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_PLAN_V2_JSON_INVALID'); }
        const plan = researchPlanV2Schema.safeParse(normalizeResearchPlanV2ProviderOutput(parsedJson));
        if (!plan.success) throw malformed('RESEARCH_PLAN_V2_SCHEMA_INVALID');
        return { result: { plan: plan.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
      }
      if (prepared.kind === 'RESEARCH_DECIDE') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_DECIDE_JSON_INVALID'); }
        const decision = researchDecisionV1Schema.safeParse(normalizeResearchDecisionProviderOutput(parsedJson));
        if (!decision.success) throw malformed('RESEARCH_DECIDE_SCHEMA_INVALID');
        return { result: { decision: decision.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
      }
      if (prepared.kind === 'RESEARCH_SYNTH') {
        let parsedJson: unknown;
        try { parsedJson = stripNullFields(JSON.parse(message.content)); } catch { throw malformed('RESEARCH_SYNTH_JSON_INVALID'); }
        const evidencePacket = isRecord(request.input) && Array.isArray(request.input.evidencePacket)
          ? request.input.evidencePacket : [];
        const synth = researchResultV1Schema.safeParse(normalizeResearchSynthesisProviderOutput(parsedJson, evidencePacket));
        if (!synth.success) throw malformed('RESEARCH_SYNTH_SCHEMA_INVALID');
        return { result: { result: synth.data, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
      }
      return { result: { text: message.content, model: profile.model, providerCalls: 1 }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
    }
    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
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
      const normalized = normalizeOptionalFields({ kind: 'tool', name: fn.name, args });
      const callArgs = isRecord(normalized) && isRecord(normalized.args) ? normalized.args : args;
      const decision = allowed.includes(fn.name) ? parseOperatorProviderCall(fn.name, callArgs) : undefined;
      if (!decision) throw malformed('OPERATOR_DECISION_INVALID');
      return { result: { decision, usage, providerStatus: 'OK', rawResponseHash: responseHash, model: profile.model,
        ...(responseId ? { providerRequestId: responseId } : {}) }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
    }
    if (prepared.kind === 'COMPANION_READ') {
      const parsedInput = companionReadDecisionInputV1Schema.safeParse(request.input);
      if (!parsedInput.success) throw new AiProviderInputError();
      const allowed = projectCompanionReadProviderDeclarations(parsedInput.data.allowedTools).map(({ name }) => name);
      if (!allowed.includes(fn.name)) throw malformed('COMPANION_READ_DECISION_INVALID');
      const decisionValue = fn.name === 'read_roadmaps' && Object.keys(args).length === 1
        ? { kind: 'READ', calls: unflattenCompanionReadProviderCalls(args.calls) }
        : fn.name === 'answer_read' ? { kind: 'ANSWER', answer: normalizeCompanionReadProviderAnswer(args) }
          : fn.name === 'clarify_read' && Object.keys(args).length === 2
            ? { kind: 'CLARIFY', message: args.message, candidateRefs: args.candidateRefs }
            : fn.name === 'stop_read' && Object.keys(args).length === 1 ? { kind: 'STOP', reason: args.reason } : undefined;
      const decision = companionReadDecisionV1Schema.safeParse(decisionValue);
      const observedRefs = [...parsedInput.data.displayedRefs, ...parsedInput.data.observations.flatMap(({ page }) =>
        page.status === 'OK' || page.status === 'NO_MATCH' ? page.provenance.entityRefs : [])];
      if (!decision.success || decision.data.kind === 'READ' && (decision.data.calls.some((call) => !parsedInput.data.allowedTools.includes(call.name))
        || parsedInput.data.phase === 'SYNTHESIZE') || decision.data.kind === 'CLARIFY' && decision.data.candidateRefs.some((ref) =>
          !observedRefs.some((candidate) => JSON.stringify(candidate) === JSON.stringify(ref)))) {
        throw malformed('COMPANION_READ_DECISION_INVALID');
      }
      return { result: { decision: decision.data, usage, model: profile.model, rawResponseHash: responseHash,
        ...(responseId ? { providerRequestId: responseId } : {}) }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
    }
    if (prepared.kind === 'COMPANION') {
      if (fn.name !== 'answer_learning' || Object.keys(args).some((key) => !['blocks', 'groundingStatus', 'researchUseSelection'].includes(key))) {
        throw malformed('UNEXPECTED_TOOL_OR_KEYS');
      }
      const companionInput = companionGenerationInputSchema.safeParse(request.input);
      if (!companionInput.success) throw new AiProviderInputError('POLICY_DENIED');
      const proposedSelection = researchUseSelectionV1Schema.safeParse(args.researchUseSelection);
      const cleanedArgs = { ...(cleanCompanionAnswerText(args) as Record<string, unknown>) };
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
      return { result: { functionCall: { name: fn.name, args: {
        ...parsedCompanion.data,
        ...(researchUseSelection ? { researchUseSelection } : {}),
      } }, usage, model: profile.model,
        rawResponseHash: responseHash, ...(prepared.truncated ? { truncated: true } : {}) }, usage, providerRequestId: responseId, responseHash, actualUsdMicros, reportedCostStatus };
    }
    throw new AiProviderInputError();
  }
}

export class OpenRouterProviderTransport {
  constructor(private readonly boundedFetch: typeof fetchBounded = fetchBounded) {}

  async inspectOperationalQuota(profile: ProviderProfile, deadlineAt: number, signal?: AbortSignal): Promise<number> {
    const key = profile.apiKey;
    if (!key || !profile.operationalOpenRouter) throw new OpenRouterProviderError('GENERATE', 'PRECONDITION_FAILED', undefined, 'NOT_SENT');
    const response = await this.boundedFetch(OPENROUTER_KEY_URL, {
      method: 'GET', redirect: 'error', headers: { authorization: `Bearer ${key}` }, signal,
    }, { deadlineAt: Math.min(deadlineAt, Date.now() + 5_000), maxRequestBytes: 0, maxResponseBytes: 16_384, now: Date.now });
    const envelope: unknown = response.ok ? await response.json() : undefined;
    const data = isRecord(envelope) && isRecord(envelope.data) ? envelope.data : undefined;
    const quota = isRecord(data?.free_model_daily_requests) ? data.free_model_daily_requests : undefined;
    if (!data || data.is_free_tier !== true || data.is_management_key !== false || data.is_provisioning_key !== false
      || openRouterAccountBinding(key, data) !== profile.operationalOpenRouter.accountBinding
      || !quota || typeof quota.used !== 'number' || typeof quota.limit !== 'number' || typeof quota.remaining !== 'number'
      || ![quota.used, quota.limit, quota.remaining].every(Number.isSafeInteger)
      || quota.limit < 1 || quota.used < 0 || quota.remaining !== Math.max(0, quota.limit - quota.used)) {
      throw new OpenRouterProviderError('GENERATE', 'PRECONDITION_FAILED', undefined, 'NOT_SENT');
    }
    return quota.remaining;
  }

  async generate(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal,
    beforeFetch?: () => void | Promise<void>): Promise<{ body: unknown; responseHash: string }> {
    if (profile.provider !== 'openrouter' || !profile.apiKey || profile.endpoint !== OPENROUTER_URL || !profile.endpointTag
      || Buffer.byteLength(body, 'utf8') > AI_REQUEST_MAX_BYTES || !Number.isSafeInteger(deadlineAt) || deadlineAt <= Date.now()
      || signal?.aborted) throw new OpenRouterProviderError('GENERATE', 'REQUEST_LIMIT_EXCEEDED', undefined, 'NOT_SENT');
    try { new Headers({ authorization: `Bearer ${profile.apiKey}`, 'content-type': 'application/json' }); }
    catch { throw new OpenRouterProviderError('GENERATE', 'REQUEST_LIMIT_EXCEEDED', undefined, 'NOT_SENT'); }
    await beforeFetch?.();
    try {
      const response = await this.boundedFetch(profile.endpoint, { method: 'POST', redirect: 'error',
        headers: { authorization: `Bearer ${profile.apiKey}`, 'content-type': 'application/json' }, body,
        ...(signal ? { signal } : {}) }, { deadlineAt, maxRequestBytes: AI_REQUEST_MAX_BYTES, maxResponseBytes: MAX_RESPONSE_BYTES, now: Date.now });
      if (!response.ok) {
        const category: OpenRouterProviderErrorCategory = response.status === 400 ? 'BAD_REQUEST'
          : response.status === 402 ? 'PRECONDITION_FAILED' : response.status === 401 || response.status === 403 ? 'AUTH_FAILED'
            : response.status === 429 ? 'RATE_LIMIT_EXCEEDED' : response.status >= 500 ? 'TRANSIENT_SERVER_ERROR' : 'UNKNOWN';
        throw new OpenRouterProviderError('GENERATE', category, response.status, 'SENT');
      }
      let parsed: unknown;
      try { parsed = await response.json(); } catch { throw new OpenRouterProviderError('GENERATE', 'MALFORMED_RESPONSE', response.status, 'SENT'); }
      return { body: parsed, responseHash: serviceBodyHash(parsed) };
    } catch (error) {
      if (error instanceof OpenRouterProviderError) throw error;
      const category: OpenRouterProviderErrorCategory = error instanceof BoundedHttpError
        ? error.code === 'DEADLINE_EXCEEDED' ? 'LOCAL_DEADLINE_EXCEEDED'
          : error.code === 'REQUEST_ABORTED' ? 'CALLER_ABORTED'
            : error.code === 'RESPONSE_TOO_LARGE' ? 'RESPONSE_TOO_LARGE' : 'REQUEST_LIMIT_EXCEEDED'
        : 'TRANSPORT_FAILURE';
      const certainty = error instanceof BoundedHttpError && error.code === 'REQUEST_TOO_LARGE' ? 'NOT_SENT'
        : error instanceof BoundedHttpError && error.code === 'RESPONSE_TOO_LARGE' ? 'SENT' : 'UNKNOWN';
      throw new OpenRouterProviderError('GENERATE', category,
        error instanceof BoundedHttpError ? error.httpStatus : undefined, certainty);
    }
  }
}

export const OPENROUTER_API_URL = OPENROUTER_URL;
