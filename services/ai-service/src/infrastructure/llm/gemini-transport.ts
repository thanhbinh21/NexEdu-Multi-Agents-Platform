import { Injectable } from '@nestjs/common';
import { BoundedHttpError, fetchBounded, serviceBodyHash } from '@lms/nestjs-common';
import { AI_REQUEST_MAX_BYTES } from '@lms/types';
import { geminiRoutingEnabled, type ProviderProfile } from '../../agent-core/policies/ai-policy.js';

const GEMINI_API_ROOT = 'https://generativelanguage.googleapis.com/v1beta/models';

export type GeminiErrorCategory =
  | 'RATE_LIMIT_EXCEEDED'
  | 'DAILY_QUOTA_EXCEEDED'
  | 'QUOTA_EXCEEDED'
  | 'BAD_REQUEST'
  | 'PRECONDITION_FAILED'
  | 'AUTH_FAILED'
  | 'TRANSIENT_SERVER_ERROR'
  | 'LOCAL_DEADLINE_EXCEEDED'
  | 'CALLER_ABORTED'
  | 'TASK_LEASE_RENEWAL_FAILED'
  | 'OWNER_WRITER_RENEWAL_FAILED'
  | 'TRANSPORT_FAILURE'
  | 'MALFORMED_RESPONSE'
  | 'RESPONSE_TOO_LARGE'
  | 'REQUEST_LIMIT_EXCEEDED'
  | 'UNKNOWN';

export type GeminiDispatchCertainty = 'NOT_SENT' | 'SENT' | 'UNKNOWN';

export type GeminiProviderDiagnosticCode =
  | 'MODEL_THINKING_UNSUPPORTED'
  | 'TOKEN_LIMIT_EXCEEDED'
  | 'SCHEMA_TOO_COMPLEX'
  | 'SCHEMA_KEYWORD_UNSUPPORTED'
  | 'SCHEMA_FIELD_SEMANTICS'
  | 'FUNCTION_CALLING_CONFIG_INVALID'
  | 'PROVIDER_OVERLOADED'
  | 'OTHER_REDACTED';

export type GeminiGoogleStatus = 'OK' | 'CANCELLED' | 'UNKNOWN' | 'INVALID_ARGUMENT' | 'DEADLINE_EXCEEDED' | 'NOT_FOUND'
  | 'ALREADY_EXISTS' | 'PERMISSION_DENIED' | 'RESOURCE_EXHAUSTED' | 'FAILED_PRECONDITION' | 'ABORTED' | 'OUT_OF_RANGE'
  | 'UNAUTHENTICATED' | 'INTERNAL' | 'UNAVAILABLE' | 'DATA_LOSS';
export type GeminiRequestShape = {
  bodyBytes: number;
  toolCount: number;
  functionDeclarationCount: number;
  duplicateFunctionNames: boolean;
  allowedFunctionNamesMatch: boolean;
  allowedFunctionNameCount: number;
  functionCallingMode?: 'AUTO' | 'ANY' | 'NONE';
  schemaBytes: number;
  anyOfCount: number;
  parameterSchemaConflictCount: number;
  thinkingConfigConflict: boolean;
  maxOutputTokens?: number;
  thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
};

export type GeminiNetworkErrorCode = 'ECONNRESET' | 'ECONNREFUSED' | 'ENOTFOUND' | 'EAI_AGAIN' | 'ETIMEDOUT'
  | 'EHOSTUNREACH' | 'ENETUNREACH' | 'EPIPE' | 'UND_ERR_CONNECT_TIMEOUT' | 'UND_ERR_HEADERS_TIMEOUT' | 'UND_ERR_BODY_TIMEOUT';

export class GeminiProviderError extends Error {
  constructor(
    readonly phase: 'COUNT_TOKENS' | 'GENERATE',
    readonly providerStatus?: number,
    readonly retryAfterMs?: number,
    readonly category: GeminiErrorCategory = 'UNKNOWN',
    readonly structuredReason?: string,
    readonly safeFieldPaths: readonly string[] = [],
    readonly diagnosticCode?: GeminiProviderDiagnosticCode,
    readonly networkCode?: GeminiNetworkErrorCode,
    readonly dispatchCertainty?: GeminiDispatchCertainty,
    readonly googleStatus?: GeminiGoogleStatus,
    readonly requestShape?: GeminiRequestShape,
  ) {
    super(`Gemini provider request failed (${phase}${providerStatus ? `:${providerStatus}` : ''})`);
    this.name = 'GeminiProviderError';
  }
}

const SAFE_NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT',
]);

function safeNetworkErrorCode(error: unknown): GeminiNetworkErrorCode | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const cause = (error as { cause?: unknown }).cause;
  if (!cause || typeof cause !== 'object' || !('code' in cause)) return undefined;
  const code = (cause as { code?: unknown }).code;
  return typeof code === 'string' && SAFE_NETWORK_ERROR_CODES.has(code) ? code as GeminiNetworkErrorCode : undefined;
}

const SAFE_PROVIDER_FIELD_PATH = /^(?:tools\[\d+\]|tools\[\d+\]\.function_declarations\[\d+\]|tools\[\d+\]\.functionDeclarations\[\d+\])\.(?:parameters|parametersJsonSchema|parameters_json_schema)(?:\.(?:type|properties|required|items|enum|format|minLength|maxLength|minItems|maxItems|minimum|maximum|pattern|anyOf|additionalProperties|[A-Za-z][A-Za-z0-9_]*)(?:\[\d+\])?)*$|^(?:toolConfig\.functionCallingConfig|tool_config\.function_calling_config)\.(?:mode|allowedFunctionNames|allowed_function_names)$|^(?:generationConfig\.(?:maxOutputTokens|thinkingConfig\.(?:thinkingLevel|thinkingBudget))|generation_config\.(?:max_output_tokens|thinking_config\.(?:thinking_level|thinking_budget)))$/u;

function safeProviderFieldPaths(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const paths = details.flatMap((detail) => {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return [];
    const violations = (detail as { fieldViolations?: unknown }).fieldViolations;
    if (!Array.isArray(violations)) return [];
    return violations.flatMap((violation) => {
      if (!violation || typeof violation !== 'object' || Array.isArray(violation)) return [];
      const rawField = (violation as { field?: unknown }).field;
      const field = typeof rawField === 'string' ? rawField.replace(/^GenerateContentRequest\./u, '') : undefined;
      return typeof field === 'string' && field.length <= 240 && SAFE_PROVIDER_FIELD_PATH.test(field) ? [field] : [];
    });
  });
  return [...new Set(paths)].slice(0, 3);
}

function providerDiagnosticCode(message: string, safeFieldPaths: readonly string[]): GeminiProviderDiagnosticCode {
  const normalized = message.slice(0, 4_000).toLowerCase();
  if (normalized.includes('thinking is not enabled for this model')
    || normalized.includes('thinking level is not supported for this model')
    || /thinking (?:budget|level)[^\r\n]{0,80}(?:not supported|unsupported|not enabled)/u.test(normalized)
    || /(?:not supported|unsupported|not enabled)[^\r\n]{0,80}thinking (?:budget|level)/u.test(normalized)) {
    return 'MODEL_THINKING_UNSUPPORTED';
  }
  if (normalized.includes('input token count') && normalized.includes('exceeds the maximum number of tokens allowed')) {
    return 'TOKEN_LIMIT_EXCEEDED';
  }
  if (normalized.includes('too many states') || normalized.includes('too much branching')
    || normalized.includes('schema exceeds the maximum nesting depth')
    || normalized.includes('schema has too many levels of nesting')) return 'SCHEMA_TOO_COMPLEX';
  if (normalized.includes('should be non-empty for object type')) return 'SCHEMA_FIELD_SEMANTICS';
  if (/unknown name ["'][a-z][a-z0-9_]*["'] at [^\r\n]*function(?:_|)declarations[^\r\n]*\.(?:parameters|parametersjsonschema|parameters_json_schema)(?:\.|\[)[^\r\n]*: cannot find field\./u.test(normalized)) {
    return 'SCHEMA_KEYWORD_UNSUPPORTED';
  }
  if (safeFieldPaths.some((field) => /^(?:toolConfig\.functionCallingConfig|tool_config\.function_calling_config)(?:\.|$)/u.test(field))) {
    return 'FUNCTION_CALLING_CONFIG_INVALID';
  }
  return 'OTHER_REDACTED';
}

function safeGoogleStatus(value: unknown): GeminiGoogleStatus | undefined {
  return typeof value === 'string' && ['OK', 'CANCELLED', 'UNKNOWN', 'INVALID_ARGUMENT', 'DEADLINE_EXCEEDED', 'NOT_FOUND',
    'ALREADY_EXISTS', 'PERMISSION_DENIED', 'RESOURCE_EXHAUSTED', 'FAILED_PRECONDITION', 'ABORTED', 'OUT_OF_RANGE',
    'UNAUTHENTICATED', 'INTERNAL', 'UNAVAILABLE', 'DATA_LOSS'].includes(value)
    ? value as GeminiGoogleStatus : undefined;
}

function requestShape(body: string): GeminiRequestShape {
  let parsed: Record<string, unknown>;
  try {
    const value: unknown = JSON.parse(body);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {
      bodyBytes: Buffer.byteLength(body), toolCount: 0, functionDeclarationCount: 0, duplicateFunctionNames: false,
      allowedFunctionNamesMatch: false, allowedFunctionNameCount: 0, schemaBytes: 0, anyOfCount: 0,
      parameterSchemaConflictCount: 0, thinkingConfigConflict: false,
    };
    parsed = value as Record<string, unknown>;
  } catch {
    return { bodyBytes: Buffer.byteLength(body), toolCount: 0, functionDeclarationCount: 0, duplicateFunctionNames: false,
      allowedFunctionNamesMatch: false, allowedFunctionNameCount: 0, schemaBytes: 0, anyOfCount: 0,
      parameterSchemaConflictCount: 0, thinkingConfigConflict: false };
  }
  const tools = Array.isArray(parsed.tools) ? parsed.tools : [];
  const declarations = tools.flatMap((tool) => tool && typeof tool === 'object' && !Array.isArray(tool)
    && Array.isArray((tool as Record<string, unknown>).functionDeclarations)
    ? (tool as { functionDeclarations: unknown[] }).functionDeclarations : []);
  const names = declarations.flatMap((declaration) => declaration && typeof declaration === 'object' && !Array.isArray(declaration)
    && typeof (declaration as Record<string, unknown>).name === 'string' ? [(declaration as { name: string }).name] : []);
  const config = parsed.toolConfig && typeof parsed.toolConfig === 'object' ? (parsed.toolConfig as Record<string, unknown>).functionCallingConfig : undefined;
  const allowed = config && typeof config === 'object' && Array.isArray((config as Record<string, unknown>).allowedFunctionNames)
    ? (config as { allowedFunctionNames: unknown[] }).allowedFunctionNames : [];
  const allowedNames = allowed.filter((name): name is string => typeof name === 'string');
  const mode = config && typeof config === 'object' ? (config as Record<string, unknown>).mode : undefined;
  const generation = parsed.generationConfig && typeof parsed.generationConfig === 'object'
    ? parsed.generationConfig as Record<string, unknown> : {};
  let schemaBytes = 0;
  let anyOfCount = 0;
  let parameterSchemaConflictCount = 0;
  const scan = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(scan); return; }
    const row = value as Record<string, unknown>;
    if ('anyOf' in row) anyOfCount += 1;
    Object.values(row).forEach(scan);
  };
  tools.forEach((tool) => {
    if (!tool || typeof tool !== 'object' || Array.isArray(tool)) return;
    const declarations = (tool as Record<string, unknown>).functionDeclarations;
    if (!Array.isArray(declarations)) return;
    for (const declaration of declarations) {
      if (!declaration || typeof declaration !== 'object' || Array.isArray(declaration)) continue;
      const row = declaration as Record<string, unknown>;
      if (row.parameters !== undefined && row.parametersJsonSchema !== undefined) parameterSchemaConflictCount += 1;
      for (const schema of [row.parameters, row.parametersJsonSchema]) {
        if (schema !== undefined) schemaBytes += Buffer.byteLength(JSON.stringify(schema));
      }
      scan(row.parameters ?? row.parametersJsonSchema);
    }
  });
  return {
    bodyBytes: Buffer.byteLength(body), toolCount: tools.length, functionDeclarationCount: declarations.length,
    duplicateFunctionNames: new Set(names).size !== names.length,
    allowedFunctionNamesMatch: names.length === allowedNames.length && new Set(names).size === new Set(allowedNames).size
      && names.every((name) => allowedNames.includes(name)),
    allowedFunctionNameCount: allowed.length,
    ...(mode === 'AUTO' || mode === 'ANY' || mode === 'NONE' ? { functionCallingMode: mode } : {}),
    schemaBytes, anyOfCount, parameterSchemaConflictCount,
    thinkingConfigConflict: Boolean(generation.thinkingConfig && typeof generation.thinkingConfig === 'object'
      && 'thinkingLevel' in (generation.thinkingConfig as Record<string, unknown>)
      && 'thinkingBudget' in (generation.thinkingConfig as Record<string, unknown>)),
    ...(Number.isSafeInteger(generation.maxOutputTokens) ? { maxOutputTokens: generation.maxOutputTokens as number } : {}),
    ...(generation.thinkingConfig && typeof generation.thinkingConfig === 'object'
      && ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'].includes(String((generation.thinkingConfig as Record<string, unknown>).thinkingLevel))
      ? { thinkingLevel: (generation.thinkingConfig as Record<string, 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH'>).thinkingLevel } : {}),
  };
}

export type GeminiGenerationResponse = { body: unknown; responseHash: string };

function abortCategory(signal?: AbortSignal): GeminiErrorCategory {
  if (signal?.reason === 'TASK_LEASE_RENEWAL_FAILED') return 'TASK_LEASE_RENEWAL_FAILED';
  if (signal?.reason === 'OWNER_WRITER_RENEWAL_FAILED') return 'OWNER_WRITER_RENEWAL_FAILED';
  if (signal?.reason instanceof Error && signal.reason.name === 'TimeoutError') return 'LOCAL_DEADLINE_EXCEEDED';
  return 'CALLER_ABORTED';
}

function retryAfterMs(response: Response): number | undefined {
  const value = response.headers.get('retry-after');
  if (!value) return undefined;
  const seconds = /^\d+(?:\.\d+)?$/u.test(value) ? Number(value) : undefined;
  const delay = seconds === undefined ? Date.parse(value) - Date.now() : seconds * 1_000;
  return Number.isFinite(delay) ? Math.min(300_000, Math.max(1_000, Math.ceil(delay))) : undefined;
}

async function parseErrorResponse(response: Response, phase: 'COUNT_TOKENS' | 'GENERATE', shape: GeminiRequestShape): Promise<GeminiProviderError> {
  const retryAfter = retryAfterMs(response);
  const status = response.status;
  let category: GeminiErrorCategory = status === 402 ? 'PRECONDITION_FAILED'
    : status === 429 ? 'QUOTA_EXCEEDED'
      : status === 400 ? 'BAD_REQUEST'
        : status === 401 || status === 403 ? 'AUTH_FAILED'
          : status >= 500 ? 'TRANSIENT_SERVER_ERROR' : 'UNKNOWN';
  let structuredReason: string | undefined;
  let safeFieldPaths: string[] = [];
  let diagnosticCode: GeminiProviderDiagnosticCode | undefined = status === 400 ? 'OTHER_REDACTED' : undefined;
  let googleErrorStatus: GeminiGoogleStatus | undefined;

  try {
    const errorText = await response.text();
    const parsed = JSON.parse(errorText) as unknown;
    if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
      const errObj = (parsed as { error: Record<string, unknown> }).error;
      googleErrorStatus = safeGoogleStatus(errObj?.status);
      const googleStatus = googleErrorStatus;
      const googleMessage = typeof errObj?.message === 'string' ? errObj.message : '';
      if (status === 400) {
        safeFieldPaths = safeProviderFieldPaths(errObj?.details);
        diagnosticCode = providerDiagnosticCode(googleMessage, safeFieldPaths);
      } else if (status === 503 && (googleStatus === 'UNAVAILABLE' || /high demand|overload|temporarily unavailable/iu.test(googleMessage))) {
        diagnosticCode = 'PROVIDER_OVERLOADED';
      }
      if (status === 402 || googleStatus === 'FAILED_PRECONDITION') {
        category = 'PRECONDITION_FAILED';
        structuredReason = 'FAILED_PRECONDITION';
      } else if (status === 429 || googleStatus === 'RESOURCE_EXHAUSTED') {
        if (/daily/i.test(googleMessage)) category = 'DAILY_QUOTA_EXCEEDED';
        else if (/rate/i.test(googleMessage) || /minute/i.test(googleMessage)) category = 'RATE_LIMIT_EXCEEDED';
        else category = 'QUOTA_EXCEEDED';
        structuredReason = 'RESOURCE_EXHAUSTED';
      } else if (status === 400 || googleStatus === 'INVALID_ARGUMENT') {
        category = 'BAD_REQUEST';
        structuredReason = 'INVALID_ARGUMENT';
      } else if (status === 401 || status === 403 || googleStatus === 'PERMISSION_DENIED' || googleStatus === 'UNAUTHENTICATED') {
        category = 'AUTH_FAILED';
        structuredReason = googleStatus ?? 'AUTH_FAILED';
      } else if (status >= 500) {
        category = 'TRANSIENT_SERVER_ERROR';
        structuredReason = googleStatus ?? 'INTERNAL';
      }
    }
  } catch { /* Keep HTTP classification when the response body is malformed or unavailable. */ }

  return new GeminiProviderError(phase, status, retryAfter, category, structuredReason, safeFieldPaths, diagnosticCode,
    undefined, 'SENT', googleErrorStatus, shape);
}

@Injectable()
export class GeminiProviderTransport {
  constructor(private readonly boundedFetch: typeof fetchBounded = fetchBounded) {}

  assertReady(profile: ProviderProfile, body: string, phase: 'COUNT_TOKENS' | 'GENERATE', deadlineAt: number, signal?: AbortSignal):
    asserts profile is ProviderProfile & { model: string; apiKey: string } {
    if (!geminiRoutingEnabled()) {
      throw new GeminiProviderError(phase, undefined, undefined, 'PRECONDITION_FAILED', undefined, [], undefined, undefined, 'NOT_SENT');
    }
    if (!profile.model || !profile.apiKey || Buffer.byteLength(body, 'utf8') > AI_REQUEST_MAX_BYTES) {
      throw new GeminiProviderError(phase, undefined, undefined, 'REQUEST_LIMIT_EXCEEDED', undefined, [], undefined, undefined, 'NOT_SENT');
    }
    if (!Number.isSafeInteger(deadlineAt) || deadlineAt <= 0 || !Number.isFinite(new Date(deadlineAt).getTime())
      || deadlineAt <= Date.now()) {
      throw new GeminiProviderError(phase, undefined, undefined, 'LOCAL_DEADLINE_EXCEEDED', undefined, [], undefined, undefined, 'NOT_SENT');
    }
    try {
      new Headers({ 'content-type': 'application/json', 'x-goog-api-key': profile.apiKey });
    } catch {
      throw new GeminiProviderError(phase, undefined, undefined, 'REQUEST_LIMIT_EXCEEDED', undefined, [], undefined, undefined, 'NOT_SENT');
    }
    if (signal?.aborted) {
      throw new GeminiProviderError(phase, undefined, undefined, abortCategory(signal), undefined, [], undefined, undefined, 'NOT_SENT');
    }
  }

  async countTokens(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal,
    beforeFetch?: () => void | Promise<void>): Promise<number> {
    const shape = requestShape(body);
    const response = await this.post(profile, 'COUNT_TOKENS', 'countTokens', body, deadlineAt, AI_REQUEST_MAX_BYTES, signal, beforeFetch);
    if (!response.ok) throw await parseErrorResponse(response, 'COUNT_TOKENS', shape);
    let parsed: unknown;
    try { parsed = await response.json(); } catch {
      throw new GeminiProviderError('COUNT_TOKENS', response.status, undefined, 'MALFORMED_RESPONSE', undefined, [], undefined, undefined, 'SENT');
    }
    const totalTokens = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).totalTokens : undefined;
    if (!Number.isSafeInteger(totalTokens) || (totalTokens as number) < 0) {
      throw new GeminiProviderError('COUNT_TOKENS', response.status, undefined, 'MALFORMED_RESPONSE', undefined, [], undefined, undefined, 'SENT');
    }
    return totalTokens as number;
  }

  async generate(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal,
    beforeFetch?: () => void | Promise<void>): Promise<GeminiGenerationResponse> {
    const shape = requestShape(body);
    const response = await this.post(profile, 'GENERATE', 'generateContent', body, deadlineAt, AI_REQUEST_MAX_BYTES, signal, beforeFetch);
    if (!response.ok) throw await parseErrorResponse(response, 'GENERATE', shape);
    let text: string;
    let parsed: unknown;
    try { text = await response.text(); parsed = JSON.parse(text) as unknown; }
    catch { throw new GeminiProviderError('GENERATE', response.status, undefined, 'MALFORMED_RESPONSE', undefined, [], undefined, undefined, 'SENT'); }
    return { body: parsed, responseHash: serviceBodyHash(parsed) };
  }

  private async post(profile: ProviderProfile, phase: 'COUNT_TOKENS' | 'GENERATE', operation: string, body: string,
    deadlineAt: number, maxResponseBytes: number, signal?: AbortSignal, beforeFetch?: () => void | Promise<void>): Promise<Response> {
    this.assertReady(profile, body, phase, deadlineAt, signal);
    await beforeFetch?.();
    try {
      return await this.boundedFetch(`${GEMINI_API_ROOT}/${encodeURIComponent(profile.model)}:${operation}`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': profile.apiKey },
        body, ...(signal ? { signal } : {}), redirect: 'error',
      }, { deadlineAt, maxRequestBytes: AI_REQUEST_MAX_BYTES, maxResponseBytes, now: Date.now });
    } catch (error) {
      if (error instanceof GeminiProviderError) throw error;
      const category = error instanceof BoundedHttpError
        ? error.code === 'DEADLINE_EXCEEDED' ? 'LOCAL_DEADLINE_EXCEEDED'
          : error.code === 'REQUEST_ABORTED' ? abortCategory(signal)
            : error.code === 'RESPONSE_TOO_LARGE' ? 'RESPONSE_TOO_LARGE' : 'REQUEST_LIMIT_EXCEEDED'
        : signal?.aborted ? abortCategory(signal) : 'TRANSPORT_FAILURE';
      const httpStatus = error instanceof BoundedHttpError ? error.httpStatus : undefined;
      const dispatchCertainty = error instanceof BoundedHttpError && error.code === 'REQUEST_TOO_LARGE' ? 'NOT_SENT'
        : error instanceof BoundedHttpError && error.code === 'RESPONSE_TOO_LARGE' ? 'SENT' : 'UNKNOWN';
      throw new GeminiProviderError(phase, httpStatus, undefined, category, undefined, [], undefined,
        safeNetworkErrorCode(error), dispatchCertainty);
    }
  }
}
