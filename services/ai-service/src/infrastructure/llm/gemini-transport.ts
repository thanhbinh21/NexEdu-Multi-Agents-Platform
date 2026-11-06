import { Injectable } from '@nestjs/common';
import { BoundedHttpError, fetchBounded, serviceBodyHash } from '@lms/nestjs-common';
import { AI_REQUEST_MAX_BYTES } from '@lms/types';
import type { ProviderProfile } from '../../agent-core/policies/ai-policy.js';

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
  | 'OTHER_REDACTED';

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

const SAFE_PROVIDER_FIELD_PATH = /^[A-Za-z][A-Za-z0-9_]*(?:\[\d+\])*(?:\.[A-Za-z][A-Za-z0-9_]*(?:\[\d+\])*)*$/u;

function safeProviderFieldPaths(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const paths = details.flatMap((detail) => {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return [];
    const violations = (detail as { fieldViolations?: unknown }).fieldViolations;
    if (!Array.isArray(violations)) return [];
    return violations.flatMap((violation) => {
      if (!violation || typeof violation !== 'object' || Array.isArray(violation)) return [];
      const field = (violation as { field?: unknown }).field;
      return typeof field === 'string' && field.length <= 240 && SAFE_PROVIDER_FIELD_PATH.test(field) ? [field] : [];
    });
  });
  return [...new Set(paths)].slice(0, 3);
}

function providerDiagnosticCode(message: string): GeminiProviderDiagnosticCode {
  const normalized = message.slice(0, 4_000).toLowerCase();
  if (normalized.includes('thinking is not enabled for this model')) return 'MODEL_THINKING_UNSUPPORTED';
  if (normalized.includes('input token count') && normalized.includes('exceeds the maximum number of tokens allowed')) {
    return 'TOKEN_LIMIT_EXCEEDED';
  }
  if (normalized.includes('too many states') || normalized.includes('too much branching')) return 'SCHEMA_TOO_COMPLEX';
  if (normalized.includes('should be non-empty for object type')) return 'SCHEMA_FIELD_SEMANTICS';
  if (normalized.includes('invalid json payload received')
    && /unknown name "[a-z][a-z0-9_]*" at [^\r\n]*function(?:_|)declarations[^\r\n]*\.parameters(?:\.|\[)[^\r\n]*: cannot find field\./u.test(normalized)) {
    return 'SCHEMA_KEYWORD_UNSUPPORTED';
  }
  return 'OTHER_REDACTED';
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

async function parseErrorResponse(response: Response, phase: 'COUNT_TOKENS' | 'GENERATE'): Promise<GeminiProviderError> {
  const retryAfter = retryAfterMs(response);
  const status = response.status;
  let category: GeminiErrorCategory = 'UNKNOWN';
  let structuredReason: string | undefined;
  let safeFieldPaths: string[] = [];
  let diagnosticCode: GeminiProviderDiagnosticCode | undefined = status === 400 ? 'OTHER_REDACTED' : undefined;

  try {
    const errorText = await response.text();
    const parsed = JSON.parse(errorText) as unknown;
    if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
      const errObj = (parsed as { error: Record<string, unknown> }).error;
      const googleStatus = typeof errObj?.status === 'string' ? errObj.status : undefined;
      const googleMessage = typeof errObj?.message === 'string' ? errObj.message : '';
      if (status === 400) {
        safeFieldPaths = safeProviderFieldPaths(errObj?.details);
        diagnosticCode = providerDiagnosticCode(googleMessage);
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
  } catch {
    if (status === 402) category = 'PRECONDITION_FAILED';
    else if (status === 429) category = 'QUOTA_EXCEEDED';
    else if (status === 400) category = 'BAD_REQUEST';
    else if (status === 401 || status === 403) category = 'AUTH_FAILED';
    else if (status >= 500) category = 'TRANSIENT_SERVER_ERROR';
  }

  return new GeminiProviderError(phase, status, retryAfter, category, structuredReason, safeFieldPaths, diagnosticCode, undefined, 'SENT');
}

@Injectable()
export class GeminiProviderTransport {
  constructor(private readonly boundedFetch: typeof fetchBounded = fetchBounded) {}

  async countTokens(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal): Promise<number> {
    const response = await this.post(profile, 'COUNT_TOKENS', 'countTokens', body, deadlineAt, AI_REQUEST_MAX_BYTES, signal);
    if (!response.ok) throw await parseErrorResponse(response, 'COUNT_TOKENS');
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

  async generate(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal): Promise<GeminiGenerationResponse> {
    const response = await this.post(profile, 'GENERATE', 'generateContent', body, deadlineAt, AI_REQUEST_MAX_BYTES, signal);
    if (!response.ok) throw await parseErrorResponse(response, 'GENERATE');
    let text: string;
    let parsed: unknown;
    try { text = await response.text(); parsed = JSON.parse(text) as unknown; }
    catch { throw new GeminiProviderError('GENERATE', response.status, undefined, 'MALFORMED_RESPONSE', undefined, [], undefined, undefined, 'SENT'); }
    return { body: parsed, responseHash: serviceBodyHash(parsed) };
  }

  private async post(profile: ProviderProfile, phase: 'COUNT_TOKENS' | 'GENERATE', operation: string, body: string,
    deadlineAt: number, maxResponseBytes: number, signal?: AbortSignal): Promise<Response> {
    if (!profile.model || !profile.apiKey || Buffer.byteLength(body, 'utf8') > AI_REQUEST_MAX_BYTES) {
      throw new GeminiProviderError(phase, undefined, undefined, 'REQUEST_LIMIT_EXCEEDED', undefined, [], undefined, undefined, 'NOT_SENT');
    }
    if (deadlineAt <= Date.now()) {
      throw new GeminiProviderError(phase, undefined, undefined, 'LOCAL_DEADLINE_EXCEEDED', undefined, [], undefined, undefined, 'NOT_SENT');
    }
    if (signal?.aborted) {
      throw new GeminiProviderError(phase, undefined, undefined, abortCategory(signal), undefined, [], undefined, undefined, 'NOT_SENT');
    }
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
