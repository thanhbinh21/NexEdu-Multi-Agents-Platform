export type ProviderName = 'gemini' | 'groq';

export type ProviderDataClassification =
  | 'SYNTHETIC'
  | 'PUBLIC_REVIEWED_RIGHTS_VERIFIED';

export type ProviderCandidate = {
  provider: ProviderName;
  model: string;
  apiKey: string;
};

export type ProviderJsonSchema = Record<string, unknown>;

export type DraftTextProviderRequest = {
  dataClassification: ProviderDataClassification;
  prompt: string;
  schema: ProviderJsonSchema;
  candidates: readonly ProviderCandidate[];
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** One candidate, no retries; give that attempt the bounded total deadline. */
  singleAttempt?: boolean;
};

export type ProviderUsage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

export type ProviderRateLimits = {
  requestLimit?: number;
  requestRemaining?: number;
  requestResetSeconds?: number;
  tokenLimit?: number;
  tokenRemaining?: number;
  tokenResetSeconds?: number;
  retryAfterSeconds?: number;
};

export type ProviderAttemptHttpStatus = 200 | 400 | 401 | 403 | 404 | 429 | 500 | 502 | 503 | 504;

export type ProviderAttemptMetadata = {
  provider: ProviderName;
  model: string;
  code: 'OK' | ProviderAdapterErrorCode;
  status: ProviderAttemptHttpStatus | null;
  latencyMs: number;
  rateLimits?: ProviderRateLimits;
};

export type DraftTextProviderResult = {
  provider: ProviderName;
  model: string;
  text: string;
  usage: ProviderUsage;
  rateLimits: ProviderRateLimits;
  attemptCount: number;
  attempts: readonly ProviderAttemptMetadata[];
};

export type ProviderAdapterErrorCode =
  | 'DATA_CLASSIFICATION_NOT_ALLOWED'
  | 'INPUT_TOO_LARGE'
  | 'SCHEMA_INVALID'
  | 'PROVIDER_CONFIGURATION_INVALID'
  | 'PROVIDER_NETWORK_ERROR'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_ACCESS_DENIED'
  | 'PROVIDER_MODEL_NOT_FOUND'
  | 'PROVIDER_RATE_LIMIT'
  | 'PROVIDER_SCHEMA_REJECTED'
  | 'PROVIDER_REQUEST_REJECTED'
  | 'MODEL_OUTPUT_INVALID'
  | 'PROVIDER_RESPONSE_INVALID'
  | 'PROVIDER_REFUSAL'
  | 'PROVIDER_ERROR';

export type SafeProviderCode =
  | 'json_validate_failed'
  | 'invalid_json_schema'
  | 'json_schema_invalid'
  | 'json_schema_validation_error'
  | 'response_format_invalid'
  | 'unsupported_json_schema'
  | 'invalid_request_error'
  | 'invalid_request'
  | 'invalid_argument'
  | 'bad_request'
  | 'unsupported_parameter';

const MAX_INPUT_BYTES = 24_000;
const MAX_SCHEMA_BYTES = 16_000;
const MAX_OUTPUT_TOKENS = 2_000;
const MAX_TOTAL_DEADLINE_MS = 30_000;
const MAX_ATTEMPT_MS = 10_000;
const MAX_RESPONSE_BYTES = 256_000;
const MAX_ERROR_BYTES = 16_000;
const MAX_CANDIDATES = 3;

const safeMessages: Record<ProviderAdapterErrorCode, string> = {
  DATA_CLASSIFICATION_NOT_ALLOWED: 'Provider input data classification is not allowed',
  INPUT_TOO_LARGE: 'Provider input exceeds the configured size limit',
  SCHEMA_INVALID: 'Provider output schema is invalid for constrained JSON output',
  PROVIDER_CONFIGURATION_INVALID: 'Provider configuration is invalid',
  PROVIDER_NETWORK_ERROR: 'Provider network request failed',
  PROVIDER_TIMEOUT: 'Provider request exceeded its bounded time allowance',
  PROVIDER_UNAVAILABLE: 'Provider is temporarily unavailable',
  PROVIDER_ACCESS_DENIED: 'Provider denied the configured credential or project access',
  PROVIDER_MODEL_NOT_FOUND: 'Configured provider model was not found',
  PROVIDER_RATE_LIMIT: 'Provider rate limit was reached',
  PROVIDER_SCHEMA_REJECTED: 'Provider rejected the requested output schema',
  PROVIDER_REQUEST_REJECTED: 'Provider rejected the request',
  MODEL_OUTPUT_INVALID: 'Provider could not produce output that passed generation validation',
  PROVIDER_RESPONSE_INVALID: 'Provider returned an invalid response envelope',
  PROVIDER_REFUSAL: 'Provider did not return text output',
  PROVIDER_ERROR: 'Provider request failed',
};

export class ProviderAdapterError extends Error {
  constructor(
    readonly code: ProviderAdapterErrorCode,
    readonly status: number,
    readonly attemptCount: number,
    readonly providerCode?: SafeProviderCode,
    readonly rateLimits: ProviderRateLimits = {},
    readonly attempts: readonly ProviderAttemptMetadata[] = [],
  ) {
    super(safeMessages[code]);
    this.name = 'ProviderAdapterError';
  }
}

class ProviderAttemptFailure extends Error {
  constructor(
    readonly code: ProviderAdapterErrorCode,
    readonly status: number,
    readonly providerCode?: SafeProviderCode,
    readonly rateLimits: ProviderRateLimits = {},
    readonly providerHttpStatus: ProviderAttemptHttpStatus | null = null,
  ) {
    super(code);
  }
}

type SafeFailureDetails = {
  code: ProviderAdapterErrorCode;
  status: number;
  providerCode?: SafeProviderCode;
  rateLimits?: ProviderRateLimits;
  providerHttpStatus: ProviderAttemptHttpStatus | null;
};

type ProviderCandidateResult = Omit<DraftTextProviderResult, 'attemptCount' | 'attempts'> & {
  providerHttpStatus: ProviderAttemptHttpStatus | null;
};

const providerEndpoints: Record<ProviderName, string> = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models/',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
};

const allowedProviderHttpStatuses = new Set<ProviderAttemptHttpStatus>([
  200, 400, 401, 403, 404, 429, 500, 502, 503, 504,
]);

function providerHttpStatus(status: number): ProviderAttemptHttpStatus | null {
  return allowedProviderHttpStatuses.has(status as ProviderAttemptHttpStatus)
    ? status as ProviderAttemptHttpStatus
    : null;
}

const safeProviderCodes = new Set<SafeProviderCode>([
  'json_validate_failed',
  'invalid_json_schema',
  'json_schema_invalid',
  'json_schema_validation_error',
  'response_format_invalid',
  'unsupported_json_schema',
  'invalid_request_error',
  'invalid_request',
  'invalid_argument',
  'bad_request',
  'unsupported_parameter',
]);

const schemaProviderCodes = new Set<SafeProviderCode>([
  'invalid_json_schema',
  'json_schema_invalid',
  'json_schema_validation_error',
  'response_format_invalid',
  'unsupported_json_schema',
]);

const requestProviderCodes = new Set<SafeProviderCode>([
  'invalid_request_error',
  'invalid_request',
  'invalid_argument',
  'bad_request',
  'unsupported_parameter',
]);

const rateHeaderNames: ReadonlyArray<[string, keyof ProviderRateLimits]> = [
  ['x-ratelimit-limit-requests', 'requestLimit'],
  ['x-ratelimit-remaining-requests', 'requestRemaining'],
  ['x-ratelimit-reset-requests', 'requestResetSeconds'],
  ['x-ratelimit-limit-tokens', 'tokenLimit'],
  ['x-ratelimit-remaining-tokens', 'tokenRemaining'],
  ['x-ratelimit-reset-tokens', 'tokenResetSeconds'],
  ['retry-after', 'retryAfterSeconds'],
];

const allowedUsageFields: ReadonlyArray<[string, keyof ProviderUsage]> = [
  ['promptTokenCount', 'inputTokens'],
  ['prompt_tokens', 'inputTokens'],
  ['input_tokens', 'inputTokens'],
  ['candidatesTokenCount', 'outputTokens'],
  ['completion_tokens', 'outputTokens'],
  ['output_tokens', 'outputTokens'],
  ['totalTokenCount', 'totalTokens'],
  ['total_tokens', 'totalTokens'],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isAllowedClassification(value: unknown): value is ProviderDataClassification {
  return value === 'SYNTHETIC' || value === 'PUBLIC_REVIEWED_RIGHTS_VERIFIED';
}

function positiveInteger(value: number | undefined, fallback: number, cap: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 1) {
    throw new ProviderAttemptFailure('PROVIDER_CONFIGURATION_INVALID', 400);
  }
  return Math.min(value, cap);
}

function validateCandidates(value: readonly ProviderCandidate[]): void {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CANDIDATES) {
    throw new ProviderAttemptFailure('PROVIDER_CONFIGURATION_INVALID', 400);
  }

  for (const candidate of value) {
    if (!isRecord(candidate)
      || (candidate.provider !== 'gemini' && candidate.provider !== 'groq')
      || typeof candidate.model !== 'string'
      || !/^[A-Za-z0-9._/-]{1,128}$/.test(candidate.model)
      || typeof candidate.apiKey !== 'string'
      || candidate.apiKey.trim().length === 0
      || /[\r\n]/.test(candidate.apiKey)) {
      throw new ProviderAttemptFailure('PROVIDER_CONFIGURATION_INVALID', 400);
    }
  }
}

function validateSchemaNode(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (Array.isArray(value.anyOf)) {
    return value.anyOf.length > 0 && value.anyOf.every(validateSchemaNode);
  }
  const type = typeof value.type === 'string' ? value.type.toLowerCase() : '';

  if (type === 'object') {
    if (!isRecord(value.properties) || !Array.isArray(value.required) || value.additionalProperties !== false) return false;
    const propertyNames = Object.keys(value.properties);
    const required = value.required;
    if (required.some((name) => typeof name !== 'string')
      || new Set(required).size !== required.length
      || propertyNames.length !== required.length
      || propertyNames.some((name) => !required.includes(name))) return false;
    return Object.values(value.properties).every(validateSchemaNode);
  }

  if (type === 'array') return validateSchemaNode(value.items);
  return type === 'string' || type === 'number' || type === 'integer' || type === 'boolean';
}

export function isValidProviderJsonSchema(value: unknown): value is ProviderJsonSchema {
  return isRecord(value) && typeof value.type === 'string'
    && value.type.toLowerCase() === 'object' && validateSchemaNode(value);
}

function validateRequest(request: DraftTextProviderRequest): {
  maxOutputTokens: number;
  totalDeadlineMs: number;
  schemaJson: string;
} {
  if (!isAllowedClassification(request?.dataClassification)) {
    throw new ProviderAttemptFailure('DATA_CLASSIFICATION_NOT_ALLOWED', 422);
  }
  validateCandidates(request.candidates);

  if (typeof request.prompt !== 'string' || request.prompt.trim().length === 0
    || new TextEncoder().encode(request.prompt).byteLength > MAX_INPUT_BYTES) {
    throw new ProviderAttemptFailure('INPUT_TOO_LARGE', 413);
  }

  let schemaJson: string;
  try {
    schemaJson = JSON.stringify(request.schema);
  } catch {
    throw new ProviderAttemptFailure('SCHEMA_INVALID', 400);
  }
  if (!isRecord(request.schema)
    || new TextEncoder().encode(schemaJson).byteLength > MAX_SCHEMA_BYTES
    || typeof request.schema.type !== 'string'
    || request.schema.type.toLowerCase() !== 'object'
    || !isValidProviderJsonSchema(request.schema)) {
    throw new ProviderAttemptFailure('SCHEMA_INVALID', 400);
  }

  const maxOutputTokens = positiveInteger(request.maxOutputTokens, MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS);
  const totalDeadlineMs = positiveInteger(request.timeoutMs, MAX_TOTAL_DEADLINE_MS, MAX_TOTAL_DEADLINE_MS);
  return { maxOutputTokens, totalDeadlineMs, schemaJson };
}

function numericValue(value: string | null): number | undefined {
  if (!value || !/^\d+(?:\.\d+)?$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1_000_000_000 ? parsed : undefined;
}

function readRateLimits(headers: Headers): ProviderRateLimits {
  const result: ProviderRateLimits = {};
  for (const [header, key] of rateHeaderNames) {
    const value = numericValue(headers.get(header));
    if (value !== undefined) result[key] = value;
  }
  return result;
}

function sanitizeUsage(value: unknown): ProviderUsage {
  if (!isRecord(value)) return {};
  const usage: ProviderUsage = {};
  for (const [providerField, resultField] of allowedUsageFields) {
    const candidate = value[providerField];
    if (typeof candidate === 'number' && Number.isSafeInteger(candidate) && candidate >= 0) {
      usage[resultField] = candidate;
    }
  }
  return usage;
}

function identifier(value: unknown): SafeProviderCode | undefined {
  if (typeof value !== 'string' || value.length > 64 || !/^[a-z][a-z0-9_]*$/.test(value)) return undefined;
  return safeProviderCodes.has(value as SafeProviderCode) ? value as SafeProviderCode : undefined;
}

function classifyBadRequest(body: unknown, rateLimits: ProviderRateLimits): ProviderAttemptFailure {
  const error = isRecord(body) && isRecord(body.error) ? body.error : {};
  const type = identifier(error.type);
  const code = identifier(error.code);
  const actualCodes = [type, code].filter((value): value is SafeProviderCode => value !== undefined);

  if (actualCodes.includes('json_validate_failed')) {
    return new ProviderAttemptFailure('MODEL_OUTPUT_INVALID', 502, 'json_validate_failed', rateLimits);
  }

  const schemaCode = actualCodes.find((value) => schemaProviderCodes.has(value));
  if (schemaCode) return new ProviderAttemptFailure('PROVIDER_SCHEMA_REJECTED', 502, schemaCode, rateLimits);

  const requestCode = actualCodes.find((value) => requestProviderCodes.has(value));
  return new ProviderAttemptFailure('PROVIDER_REQUEST_REJECTED', 502, requestCode, rateLimits);
}

async function readLimitedText(response: Response, limitBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const pieces: string[] = [];
  let byteCount = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      byteCount += value.byteLength;
      if (byteCount > limitBytes) {
        await reader.cancel();
        throw new ProviderAttemptFailure('PROVIDER_RESPONSE_INVALID', 502);
      }
      pieces.push(decoder.decode(value, { stream: true }));
    }
    pieces.push(decoder.decode());
    return pieces.join('');
  } finally {
    reader.releaseLock();
  }
}

function geminiGenerationPayload(
  request: DraftTextProviderRequest,
  maxOutputTokens: number,
): Record<string, unknown> {
  return {
    contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
    generationConfig: {
      maxOutputTokens,
      responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: request.schema } },
      thinkingConfig: { thinkingLevel: 'LOW' },
    },
  };
}

export function buildGeminiCountTokensBody(
  request: DraftTextProviderRequest,
  model: string,
  maxOutputTokens: number,
): string {
  return JSON.stringify({ generateContentRequest: { model: `models/${model}`, ...geminiGenerationPayload(request, maxOutputTokens) } });
}

function requestBody(
  candidate: ProviderCandidate,
  request: DraftTextProviderRequest,
  maxOutputTokens: number,
): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  if (candidate.provider === 'gemini') {
    return {
      url: `${providerEndpoints.gemini}${encodeURIComponent(candidate.model)}:generateContent`,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': candidate.apiKey },
      body: geminiGenerationPayload(request, maxOutputTokens),
    };
  }

  return {
    url: providerEndpoints.groq,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${candidate.apiKey}` },
    body: {
      model: candidate.model,
      messages: [{ role: 'user', content: request.prompt }],
      max_completion_tokens: maxOutputTokens,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'draft_assistance_output', strict: true, schema: request.schema },
      },
      reasoning_effort: 'low',
      include_reasoning: false,
      stream: false,
    },
  };
}

function extractSuccess(body: unknown, provider: ProviderName): { text: string; usage: ProviderUsage } {
  if (!isRecord(body)) throw new ProviderAttemptFailure('PROVIDER_RESPONSE_INVALID', 502);

  if (provider === 'gemini') {
    const candidates = body.candidates;
    const candidate = Array.isArray(candidates) && candidates.length > 0 && isRecord(candidates[0]) ? candidates[0] : undefined;
    const content = candidate && isRecord(candidate.content) ? candidate.content : undefined;
    const parts = content && Array.isArray(content.parts) ? content.parts : undefined;
    if (!parts) throw new ProviderAttemptFailure('PROVIDER_REFUSAL', 502);
    const text = parts.flatMap((part) => isRecord(part) && typeof part.text === 'string' ? [part.text] : []).join('');
    if (!text.trim()) throw new ProviderAttemptFailure('PROVIDER_REFUSAL', 502);
    return { text, usage: sanitizeUsage(body.usageMetadata) };
  }

  const choices = body.choices;
  const choice = Array.isArray(choices) && choices.length > 0 && isRecord(choices[0]) ? choices[0] : undefined;
  const message = choice && isRecord(choice.message) ? choice.message : undefined;
  if (!message || message.refusal) throw new ProviderAttemptFailure('PROVIDER_REFUSAL', 502);
  if (typeof message.content !== 'string' || message.content.trim().length === 0) {
    throw new ProviderAttemptFailure('PROVIDER_REFUSAL', 502);
  }
  return { text: message.content, usage: sanitizeUsage(body.usage) };
}

function decodeBody(text: string, status: number): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    if (status >= 200 && status < 300) throw new ProviderAttemptFailure('PROVIDER_RESPONSE_INVALID', 502);
    return undefined;
  }
}

function classifyStatus(status: number, body: unknown, rateLimits: ProviderRateLimits): ProviderAttemptFailure | undefined {
  if (status >= 200 && status < 300) return undefined;
  if (status === 400) return classifyBadRequest(body, rateLimits);
  if (status === 401 || status === 403) return new ProviderAttemptFailure('PROVIDER_ACCESS_DENIED', 502, undefined, rateLimits);
  if (status === 404) return new ProviderAttemptFailure('PROVIDER_MODEL_NOT_FOUND', 502, undefined, rateLimits);
  if (status === 429) return new ProviderAttemptFailure('PROVIDER_RATE_LIMIT', 429, undefined, rateLimits);
  if (status === 503) return new ProviderAttemptFailure('PROVIDER_UNAVAILABLE', 503, undefined, rateLimits);
  return new ProviderAttemptFailure('PROVIDER_ERROR', 502, undefined, rateLimits);
}

function asPublicError(
  failure: ProviderAttemptFailure,
  attemptCount: number,
  attempts: readonly ProviderAttemptMetadata[] = [],
): ProviderAdapterError {
  return new ProviderAdapterError(failure.code, failure.status, attemptCount, failure.providerCode, failure.rateLimits, attempts);
}

function safeFailureDetails(error: unknown): SafeFailureDetails {
  if (error instanceof ProviderAttemptFailure) {
    return {
      code: error.code,
      status: error.status,
      providerCode: error.providerCode,
      rateLimits: error.rateLimits,
      providerHttpStatus: error.providerHttpStatus,
    };
  }
  return { code: 'PROVIDER_NETWORK_ERROR', status: 502, providerHttpStatus: null };
}

function retryDelayMs(rateLimits: ProviderRateLimits): number {
  const seconds = rateLimits.retryAfterSeconds;
  return seconds === undefined ? 0 : seconds * 1_000;
}

function delay(milliseconds: number): Promise<void> {
  if (milliseconds <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export class DraftTextProviderAdapter {
  constructor(private readonly fetcher: typeof fetch = globalThis.fetch) {}

  async generate(request: DraftTextProviderRequest): Promise<DraftTextProviderResult> {
    let options: ReturnType<typeof validateRequest>;
    try {
      options = validateRequest(request);
      if (request.singleAttempt && request.candidates.length !== 1) throw new ProviderAttemptFailure('PROVIDER_CONFIGURATION_INVALID', 400);
    } catch (error) {
      throw asPublicError(error instanceof ProviderAttemptFailure
        ? error
        : new ProviderAttemptFailure('PROVIDER_CONFIGURATION_INVALID', 400), 0);
    }

    const startedAt = Date.now();
    const totalDeadline = startedAt + options.totalDeadlineMs;
    let attemptCount = 0;
    let retried503 = false;
    let lastFailure: ProviderAttemptFailure | undefined;
    const attempts: ProviderAttemptMetadata[] = [];

    for (let candidateIndex = 0; candidateIndex < request.candidates.length; candidateIndex += 1) {
      const candidate = request.candidates[candidateIndex]!;
      while (true) {
        const remainingMs = totalDeadline - Date.now();
        if (remainingMs <= 0) {
          const failure = lastFailure || new ProviderAttemptFailure('PROVIDER_TIMEOUT', 504);
          throw asPublicError(failure, attemptCount, attempts);
        }

        attemptCount += 1;
        const attemptStartedAt = Date.now();
        let result: ProviderCandidateResult | undefined;
        let providerHttpStatus: ProviderAttemptHttpStatus | null = null;
        let failureDetails: SafeFailureDetails | undefined;
        const attemptsRemaining = request.singleAttempt ? 1 : request.candidates.length - candidateIndex + (retried503 ? 0 : 1);
        const attemptBudgetMs = Math.max(1, Math.floor(remainingMs / attemptsRemaining));
        try {
          result = await this.callCandidate(
            candidate,
            request,
            options.maxOutputTokens,
            options.schemaJson,
            Math.min(remainingMs, request.singleAttempt ? options.totalDeadlineMs : MAX_ATTEMPT_MS, attemptBudgetMs),
          );
        } catch (error) {
          failureDetails = safeFailureDetails(error);
        }

        if (result) {
          providerHttpStatus = result.providerHttpStatus;
          attempts.push({
            provider: candidate.provider,
            model: candidate.model,
            code: 'OK',
            status: providerHttpStatus,
            latencyMs: Math.max(0, Date.now() - attemptStartedAt),
          });
          return {
            provider: result.provider,
            model: result.model,
            text: result.text,
            usage: result.usage,
            rateLimits: result.rateLimits,
            attemptCount,
            attempts,
          };
        }

        const failure = new ProviderAttemptFailure(
          failureDetails!.code,
          failureDetails!.status,
          failureDetails!.providerCode,
          failureDetails!.rateLimits,
          failureDetails!.providerHttpStatus,
        );
        lastFailure = failure;
        attempts.push({
          provider: candidate.provider,
          model: candidate.model,
          code: failure.code,
          status: failure.providerHttpStatus,
          latencyMs: Math.max(0, Date.now() - attemptStartedAt),
        });

        if (failure.code === 'PROVIDER_UNAVAILABLE' && !retried503 && !request.singleAttempt) {
          const waitMs = retryDelayMs(failure.rateLimits);
          const currentRemainingMs = totalDeadline - Date.now();
          if (waitMs < currentRemainingMs) {
            retried503 = true;
            await delay(waitMs);
            continue;
          }
        }

        const hasExplicitFallback = candidateIndex < request.candidates.length - 1;
        const canFallback = failure.code === 'PROVIDER_UNAVAILABLE'
          || failure.code === 'PROVIDER_TIMEOUT';
        if (hasExplicitFallback && canFallback && totalDeadline - Date.now() > 0) break;
        throw asPublicError(failure, attemptCount, attempts);
      }
    }

    throw asPublicError(lastFailure || new ProviderAttemptFailure('PROVIDER_ERROR', 502), attemptCount, attempts);
  }

  private async callCandidate(
    candidate: ProviderCandidate,
    request: DraftTextProviderRequest,
    maxOutputTokens: number,
    schemaJson: string,
    attemptTimeoutMs: number,
  ): Promise<ProviderCandidateResult> {
    if (new TextEncoder().encode(schemaJson).byteLength > MAX_SCHEMA_BYTES) {
      throw new ProviderAttemptFailure('SCHEMA_INVALID', 400);
    }

    const built = requestBody(candidate, request, maxOutputTokens);
    const controller = new AbortController();
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new ProviderAttemptFailure('PROVIDER_TIMEOUT', 504));
      }, attemptTimeoutMs);
    });

    const operation = async () => {
      const response = await this.fetcher(built.url, {
        method: 'POST',
        headers: built.headers,
        body: JSON.stringify(built.body),
        redirect: 'error',
        signal: controller.signal,
      });
      const safeHttpStatus = providerHttpStatus(response.status);
      try {
        const rateLimits = readRateLimits(response.headers);
        const bodyText = await readLimitedText(response, response.ok ? MAX_RESPONSE_BYTES : MAX_ERROR_BYTES);
        const body = decodeBody(bodyText, response.status);
        const failure = classifyStatus(response.status, body, rateLimits);
        if (failure) throw failure;
        const extracted = extractSuccess(body, candidate.provider);
        return {
          provider: candidate.provider,
          model: candidate.model,
          text: extracted.text,
          usage: extracted.usage,
          rateLimits,
          providerHttpStatus: safeHttpStatus,
        } satisfies ProviderCandidateResult;
      } catch (error) {
        if (error instanceof ProviderAttemptFailure) {
          throw new ProviderAttemptFailure(
            error.code,
            error.status,
            error.providerCode,
            error.rateLimits,
            safeHttpStatus,
          );
        }
        throw error;
      }
    };

    try {
      return await Promise.race([operation(), timeout]);
    } catch (error) {
      if (error instanceof ProviderAttemptFailure) throw error;
      throw new ProviderAttemptFailure(timedOut ? 'PROVIDER_TIMEOUT' : 'PROVIDER_NETWORK_ERROR', timedOut ? 504 : 502);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
