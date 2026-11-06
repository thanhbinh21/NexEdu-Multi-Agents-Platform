import crypto from 'node:crypto';

export const SERVICE_AUTH_MAX_LIFETIME_SECONDS = 60;
export const SERVICE_AUTH_CLOCK_SKEW_SECONDS = 5;
export const SERVICE_AUTH_BODY_MAX_BYTES = 512 * 1024;

export interface ServiceAuthRequest {
  method: string;
  path: string;
  body?: unknown;
  requestId: string;
  purpose: string;
}

export interface ServiceAuthKey {
  keyId: string;
  issuer: string;
  audience: string;
  secret: string;
  scopes?: string[];
  purposes?: string[];
}

export type UserIntentKey = Pick<ServiceAuthKey, 'keyId' | 'issuer' | 'audience' | 'secret'>;
export interface UserIntentRequest extends ServiceAuthRequest { actorId: string; taskId: string }

export interface VerifiedServiceAuth extends ServiceAuthRequest {
  keyId: string;
  issuer: string;
  audience: string;
  bodyHash: string;
  issuedAt: number;
  expiresAt: number;
}

export interface VerifiedUserIntent extends VerifiedServiceAuth { actorId: string; taskId: string }

interface SignedClaims {
  v: 1; typ: 'service' | 'user-intent'; kid: string; iss: string; aud: string; method: string; path: string;
  bodyHash: string; requestId: string; purpose: string; iat: number; exp: number; actorId?: string; taskId?: string;
}
const NAME = /^[a-z0-9][a-z0-9._:-]{0,119}$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const HASH = /^[a-f0-9]{64}$/u;
const CLAIM_KEYS = ['v', 'typ', 'kid', 'iss', 'aud', 'method', 'path', 'bodyHash', 'requestId', 'purpose', 'iat', 'exp', 'actorId', 'taskId'];
const SIGNING_KEY_KEYS = ['keyId', 'issuer', 'audience', 'secret'];
const SERVICE_KEY_KEYS = [...SIGNING_KEY_KEYS, 'scopes', 'purposes'];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function exactKeys(value: Record<string, unknown>, allowed: string[], required: string[]): boolean {
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) && required.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}
function isName(value: unknown): value is string { return typeof value === 'string' && NAME.test(value); }
function parseSignedClaims(value: unknown): SignedClaims | null {
  if (!record(value) || !exactKeys(value, CLAIM_KEYS, CLAIM_KEYS.slice(0, 12))) return null;
  if (value.actorId !== undefined && !UUID.test(String(value.actorId)) || value.taskId !== undefined && !UUID.test(String(value.taskId))) return null;
  if (value.v !== 1 || value.typ !== 'service' && value.typ !== 'user-intent' || !isName(value.kid) || !isName(value.iss) || !isName(value.aud)
    || typeof value.method !== 'string' || !/^[A-Z]{1,12}$/u.test(value.method)
    || typeof value.path !== 'string' || !value.path.startsWith('/') || value.path.length > 2048
    || typeof value.bodyHash !== 'string' || !HASH.test(value.bodyHash) || typeof value.requestId !== 'string' || !UUID.test(value.requestId)
    || !isName(value.purpose) || !Number.isSafeInteger(value.iat) || (value.iat as number) < 0
    || !Number.isSafeInteger(value.exp) || (value.exp as number) <= 0) return null;
  return value as unknown as SignedClaims;
}
function isStringList(value: unknown, min = 0): value is string[] {
  return Array.isArray(value) && value.length >= min && value.length <= 100 && value.every(isName);
}
function parseSigningKey(value: unknown): UserIntentKey | null {
  if (!record(value) || !exactKeys(value, SIGNING_KEY_KEYS, SIGNING_KEY_KEYS)) return null;
  if (!isName(value.keyId) || !isName(value.issuer) || !isName(value.audience) || typeof value.secret !== 'string' || value.secret.length < 32) return null;
  return value as unknown as UserIntentKey;
}
function parseConfiguredServiceKey(value: unknown): ServiceAuthKey | null {
  if (!record(value) || !exactKeys(value, SERVICE_KEY_KEYS, SERVICE_KEY_KEYS)) return null;
  const identity = parseSigningKey({ keyId: value.keyId, issuer: value.issuer, audience: value.audience, secret: value.secret });
  if (!identity || !isStringList(value.scopes, 1) || !isStringList(value.purposes, 1)) return null;
  return { ...identity, scopes: value.scopes, purposes: value.purposes };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.some((key) => ['__proto__', 'prototype', 'constructor'].includes(key))) return JSON.stringify(value);
    return `{${keys.sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Matches Learning's personalFingerprint for JSON values: sorted object keys, ordered arrays, SHA-256. */
export function serviceBodyHash(body: unknown): string {
  const wire = JSON.stringify(body === undefined ? null : body);
  if (wire === undefined) throw new TypeError('BODY_NOT_JSON');
  const normalized = JSON.parse(wire) as unknown;
  return crypto.createHash('sha256').update(canonical(normalized)).digest('hex');
}

function sign(claims: SignedClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function validTime(claims: SignedClaims, nowMs: number): boolean {
  const now = Math.floor(nowMs / 1000);
  return claims.iat <= now + SERVICE_AUTH_CLOCK_SKEW_SECONDS
    && claims.exp > now
    && claims.exp > claims.iat
    && claims.exp - claims.iat <= SERVICE_AUTH_MAX_LIFETIME_SECONDS;
}

function signedClaimsFor(
  type: 'service' | 'user-intent',
  key: UserIntentKey,
  request: ServiceAuthRequest,
  nowMs: number,
  identity?: Pick<UserIntentRequest, 'actorId' | 'taskId'>,
) {
  const signingKey = parseSigningKey({ keyId: key.keyId, issuer: key.issuer, audience: key.audience, secret: key.secret });
  if (!signingKey) throw new TypeError('INVALID_SERVICE_AUTH_KEY');
  const issuedAt = Math.floor(nowMs / 1000);
  const claims = parseSignedClaims({
    v: 1, typ: type, kid: signingKey.keyId, iss: signingKey.issuer, aud: signingKey.audience,
    method: request.method.toUpperCase(), path: request.path, bodyHash: serviceBodyHash(request.body),
    requestId: request.requestId, purpose: request.purpose, iat: issuedAt,
    exp: issuedAt + SERVICE_AUTH_MAX_LIFETIME_SECONDS, ...identity,
  });
  if (!claims) throw new TypeError('INVALID_SERVICE_AUTH_CLAIMS');
  return sign(claims, signingKey.secret);
}

export function createServiceAuthHeaders(key: UserIntentKey, request: ServiceAuthRequest, nowMs = Date.now()): Record<string, string> {
  return {
    'x-service-auth': signedClaimsFor('service', key, request, nowMs),
    'x-request-id': request.requestId,
  };
}

export function createUserIntentProof(key: UserIntentKey, request: UserIntentRequest, nowMs = Date.now()): string {
  return signedClaimsFor('user-intent', key, request, nowMs, { actorId: request.actorId, taskId: request.taskId });
}

function verify(
  token: string,
  type: 'service' | 'user-intent',
  keys: readonly UserIntentKey[],
  request: ServiceAuthRequest,
  nowMs: number,
  identity?: Pick<UserIntentRequest, 'taskId'> & Partial<Pick<UserIntentRequest, 'actorId'>>,
): SignedClaims | null {
  if (typeof token !== 'string' || token.length > 8192) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  let parsed: SignedClaims | null;
  try { parsed = parseSignedClaims(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))); }
  catch { return null; }
  if (!parsed) return null;
  const key = keys.find((candidate) => candidate.keyId === parsed.kid);
  if (!key || parsed.typ !== type || parsed.iss !== key.issuer || parsed.aud !== key.audience || !validTime(parsed, nowMs)) return null;
  const expected = crypto.createHmac('sha256', key.secret).update(payload).digest();
  let provided: Buffer;
  try { provided = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) return null;
  if (parsed.method !== request.method.toUpperCase() || parsed.path !== request.path
    || parsed.bodyHash !== serviceBodyHash(request.body) || parsed.requestId !== request.requestId || parsed.purpose !== request.purpose
    || type === 'service' && (parsed.actorId !== undefined || parsed.taskId !== undefined)
    || type === 'user-intent' && (!parsed.actorId || !parsed.taskId || parsed.taskId !== identity?.taskId
      || identity?.actorId !== undefined && parsed.actorId !== identity.actorId)) return null;
  return parsed;
}

export function verifyServiceAuthToken(
  token: string,
  keys: readonly ServiceAuthKey[],
  request: ServiceAuthRequest,
  nowMs = Date.now(),
): VerifiedServiceAuth | null {
  const claims = verify(token, 'service', keys, request, nowMs);
  if (!claims) return null;
  return {
    keyId: claims.kid,
    issuer: claims.iss, audience: claims.aud, method: claims.method, path: claims.path,
    body: request.body, requestId: claims.requestId, purpose: claims.purpose, bodyHash: claims.bodyHash,
    issuedAt: claims.iat, expiresAt: claims.exp,
  };
}

export function verifyUserIntentProof(
  token: string,
  keys: readonly UserIntentKey[],
  request: Omit<UserIntentRequest, 'actorId'> & Partial<Pick<UserIntentRequest, 'actorId'>>,
  nowMs = Date.now(),
): VerifiedUserIntent | null {
  const claims = verify(token, 'user-intent', keys, request, nowMs, { actorId: request.actorId, taskId: request.taskId });
  if (!claims?.actorId || !claims.taskId) return null;
  return {
    keyId: claims.kid,
    issuer: claims.iss, audience: claims.aud, method: claims.method, path: claims.path,
    body: request.body, requestId: claims.requestId, purpose: claims.purpose, bodyHash: claims.bodyHash,
    issuedAt: claims.iat, expiresAt: claims.exp, actorId: claims.actorId, taskId: claims.taskId,
  };
}

export function parseServiceAuthKeys(raw = process.env.SERVICE_AUTH_KEYS): ServiceAuthKey[] {
  try {
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > 100) return [];
    const keys = value.map(parseConfiguredServiceKey);
    if (keys.some((key) => !key)) return [];
    const configured = keys as ServiceAuthKey[];
    return new Set(configured.map((key) => key.keyId)).size === configured.length ? configured : [];
  } catch { return []; }
}

export function selectServiceAuthKey(raw: string | undefined, issuer: string, audience: string, scope: string, purpose: string): ServiceAuthKey | null {
  return parseServiceAuthKeys(raw).find((key) => key.issuer === issuer && key.audience === audience
    && key.scopes?.includes(scope) && key.purposes?.includes(purpose)) ?? null;
}

export function parseUserIntentKeys(raw = process.env.SERVICE_INTENT_KEYS): UserIntentKey[] {
  try {
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > 100) return [];
    const keys = value.map(parseSigningKey);
    if (keys.some((key) => !key)) return [];
    const configured = keys as UserIntentKey[];
    return new Set(configured.map((key) => key.keyId)).size === configured.length ? configured : [];
  } catch { return []; }
}

export class BoundedHttpError extends Error {
  constructor(readonly code: 'DEADLINE_EXCEEDED' | 'REQUEST_ABORTED' | 'REQUEST_TOO_LARGE' | 'RESPONSE_TOO_LARGE', readonly httpStatus?: number) {
    super(code);
    this.name = 'BoundedHttpError';
  }
}

export interface BoundedFetchOptions {
  deadlineAt: number;
  maxResponseBytes: number;
  maxRequestBytes?: number;
  now?: () => number;
}

function requestBytes(body: BodyInit | null | undefined): number | null {
  if (body === null || body === undefined) return 0;
  if (typeof body === 'string') return new TextEncoder().encode(body).byteLength;
  if (body instanceof URLSearchParams) return new TextEncoder().encode(body.toString()).byteLength;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return body.size;
  return null;
}

async function readWithAbort(reader: ReadableStreamDefaultReader<Uint8Array>, signal: AbortSignal): Promise<ReadableStreamReadResult<Uint8Array>> {
  if (signal.aborted) throw new BoundedHttpError('REQUEST_ABORTED');
  let onAbort: (() => void) | undefined;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new BoundedHttpError('REQUEST_ABORTED'));
        signal.addEventListener('abort', onAbort, { once: true });
      }),
    ]);
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }
}

export async function fetchBounded(input: string | URL, init: RequestInit, options: BoundedFetchOptions): Promise<Response> {
  if (typeof input !== 'string' && !(input instanceof URL)) throw new TypeError('REQUEST_INPUT_UNSUPPORTED');
  const now = options.now ?? Date.now;
  if (!Number.isFinite(options.deadlineAt)) throw new TypeError('INVALID_DEADLINE');
  const remainingMs = options.deadlineAt - now();
  if (remainingMs <= 0) throw new BoundedHttpError('DEADLINE_EXCEEDED');
  if (!Number.isSafeInteger(options.maxResponseBytes) || options.maxResponseBytes < 1) throw new TypeError('INVALID_RESPONSE_BUDGET');
  const bodySize = requestBytes(init.body);
  if (bodySize === null || bodySize > (options.maxRequestBytes ?? SERVICE_AUTH_BODY_MAX_BYTES)) throw new BoundedHttpError('REQUEST_TOO_LARGE');
  if (init.signal?.aborted) throw new BoundedHttpError('REQUEST_ABORTED');

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  init.signal?.addEventListener('abort', abortFromCaller, { once: true });
  let expired = false;
  const timer = setTimeout(() => { expired = true; controller.abort(); }, remainingMs);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const headers = new Headers(init.headers);
    headers.set('x-request-deadline', new Date(options.deadlineAt).toISOString());
    const response = await fetch(input, { ...init, headers, redirect: 'error', signal: controller.signal });
    if (!response.body) return response;
    reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const part = await readWithAbort(reader, controller.signal);
      if (part.done) break;
      total += part.value.byteLength;
      if (total > options.maxResponseBytes) {
        void reader.cancel();
        throw new BoundedHttpError('RESPONSE_TOO_LARGE', response.status);
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete('content-length');
    return new Response([204, 205, 304].includes(response.status) ? null : bytes, { status: response.status, statusText: response.statusText, headers: responseHeaders });
  } catch (error) {
    if (error instanceof BoundedHttpError) {
      if (expired && error.code === 'REQUEST_ABORTED') throw new BoundedHttpError('DEADLINE_EXCEEDED');
      throw error;
    }
    if (init.signal?.aborted) throw new BoundedHttpError('REQUEST_ABORTED');
    if (expired) throw new BoundedHttpError('DEADLINE_EXCEEDED');
    throw error;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', abortFromCaller);
    if (reader) void reader.cancel().catch(() => {});
  }
}
