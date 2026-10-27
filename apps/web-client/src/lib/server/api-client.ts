import type { ApiResponse } from '@lms/types';
import { readAuthCookie, refreshAuthSession } from '@/lib/auth/server-session';

export type { ApiResponse };

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:8000';
const REQUEST_TIMEOUT_MS = 12_000;
const SERVICE_UNAVAILABLE_MESSAGE = 'Dịch vụ đang tạm thời không khả dụng. Vui lòng thử lại.';

interface AccessTokenPayload {
  userId: string;
  email: string;
  role: string;
  exp?: number;
}

const getAccessToken = () => readAuthCookie('accessToken');

function decodeAccessToken(token: string): AccessTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as AccessTokenPayload;
  } catch {
    return null;
  }
}

function canRetryAfterRefresh(init?: RequestInit): boolean {
  const method = (init?.method || 'GET').toUpperCase();
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
}

function authContextChanged<T>(): ApiResponse<T> {
  return {
    success: false,
    code: 409,
    message: 'The signed-in account changed. Reload this page before continuing.',
    data: null,
    trace_id: '',
  };
}

function mutationRetryUncertain<T>(): ApiResponse<T> {
  return {
    success: false,
    code: 409,
    message: 'Authentication was refreshed. The request was not replayed; reload the owner state before retrying.',
    data: null,
    trace_id: '',
  };
}

function isApiResponse<T>(value: unknown): value is ApiResponse<T> {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.success === 'boolean'
    && typeof candidate.code === 'number'
    && typeof candidate.message === 'string'
    && 'data' in candidate
    && typeof candidate.trace_id === 'string';
}

function serviceUnavailableResponse<T>(code: number): ApiResponse<T> {
  return {
    success: false,
    code,
    message: SERVICE_UNAVAILABLE_MESSAGE,
    data: null,
    trace_id: '',
  };
}

const refreshAccessToken = () => refreshAuthSession();

/** Binary delivery uses the same Gateway/session boundary as owner API reads. */
export async function fetchAuthenticatedMedia(mediaId: string, range: string | null, signal: AbortSignal): Promise<Response> {
  let token = await getAccessToken();
  if (!token) token = await refreshAccessToken();
  if (!token) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
  const originalIdentity = decodeAccessToken(token);
  const deliver = async (accessToken: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const headers = new Headers({ Authorization: `Bearer ${accessToken}` });
      if (range) headers.set('Range', range);
      return await fetch(`${GATEWAY_URL.replace(/\/$/, '')}/media/api/media/${encodeURIComponent(mediaId)}/content`, {
        headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.any([controller.signal, signal]),
      });
    } finally { clearTimeout(timer); }
  };
  let response = await deliver(token);
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    const refreshedIdentity = refreshed ? decodeAccessToken(refreshed) : null;
    if (refreshed && originalIdentity?.userId && refreshedIdentity?.userId === originalIdentity.userId && refreshedIdentity.role === originalIdentity.role) {
      await response.body?.cancel();
      response = await deliver(refreshed);
    }
  }
  return response;
}

/** Upload bodies are single-use: refresh before sending and never replay a mutation. */
export async function uploadAuthenticatedMedia(mediaId: string, request: Request): Promise<Response> {
  let token = await getAccessToken();
  const originalIdentity = token ? decodeAccessToken(token) : null;
  if (!token || !originalIdentity?.exp || originalIdentity.exp <= Date.now() / 1000 + 60) {
    token = await refreshAccessToken();
    const refreshedIdentity = token ? decodeAccessToken(token) : null;
    if (originalIdentity?.userId && refreshedIdentity
      && (originalIdentity.userId !== refreshedIdentity.userId || originalIdentity.role !== refreshedIdentity.role)) {
      return Response.json(authContextChanged(), { status: 409 });
    }
  }
  if (!token || !decodeAccessToken(token)?.userId) {
    return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
  }
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  for (const name of ['content-type', 'content-length']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return fetch(`${GATEWAY_URL.replace(/\/$/, '')}/media/api/upload/private/${encodeURIComponent(mediaId)}`, {
    method: 'PUT', headers, body: request.body, duplex: 'half', cache: 'no-store', redirect: 'error',
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
  } as RequestInit & { duplex: 'half' });
}

export async function fetchAuthenticatedCompanionAttachment(conversationId: string, attachmentId: string, signal: AbortSignal, expectedUserId?: string): Promise<Response> {
  try {
    let token = await getAccessToken();
    if (!token) token = await refreshAccessToken();
    if (!token) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
    const identity = decodeAccessToken(token);
    if (expectedUserId && identity?.userId !== expectedUserId) return Response.json(authContextChanged(), { status: 409 });
    const path = `/learning/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/attachments/${encodeURIComponent(attachmentId)}/content`;
    const deliver = (accessToken: string) => fetch(`${GATEWAY_URL.replace(/\/$/, '')}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
    let response = await deliver(token);
    if (response.status === 401) {
      const refreshed = await refreshAccessToken();
      const nextIdentity = refreshed ? decodeAccessToken(refreshed) : null;
      if (refreshed && identity?.userId && nextIdentity?.userId === identity.userId && nextIdentity.role === identity.role && (!expectedUserId || nextIdentity.userId === expectedUserId)) {
        await response.body?.cancel();
        response = await deliver(refreshed);
      }
    }
    return response;
  } catch {
    return Response.json({ success: false, code: 503, message: SERVICE_UNAVAILABLE_MESSAGE, data: null, trace_id: '' }, { status: 503 });
  }
}

/** A streamed image body is single-use; never replay it after an auth refresh or network error. */
export async function uploadAuthenticatedCompanionAttachment(conversationId: string, attachmentId: string, request: Request): Promise<Response> {
  let token = await getAccessToken();
  const identity = token ? decodeAccessToken(token) : null;
  const expectedUserId = request.headers.get('x-expected-user-id');
  if (!token || !identity?.exp || identity.exp <= Date.now() / 1000 + 60) {
    try { token = await refreshAccessToken(); }
    catch { return Response.json({ success: false, code: 503, message: SERVICE_UNAVAILABLE_MESSAGE, data: null, trace_id: '' }, { status: 503 }); }
    const refreshed = token ? decodeAccessToken(token) : null;
    if (identity?.userId && refreshed && (identity.userId !== refreshed.userId || identity.role !== refreshed.role)) {
      return Response.json(authContextChanged(), { status: 409 });
    }
  }
  const refreshedIdentity = token ? decodeAccessToken(token) : null;
  if (!token || !refreshedIdentity?.userId) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
  if (expectedUserId && refreshedIdentity.userId !== expectedUserId) return Response.json(authContextChanged(), { status: 409 });
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  for (const name of ['content-type', 'content-length']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const path = `/learning/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/attachments/${encodeURIComponent(attachmentId)}/upload`;
  try {
    return await fetch(`${GATEWAY_URL.replace(/\/$/, '')}${path}`, {
      method: 'PUT', headers, body: request.body, duplex: 'half', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
    } as RequestInit & { duplex: 'half' });
  } catch {
    return Response.json({ success: false, code: 503, message: 'Upload did not complete. Keep the draft and check attachment status before retrying.', data: null, trace_id: '' }, { status: 503 });
  }
}

export async function callApi<T>(
  path: string,
  init?: RequestInit,
  requireAuth = false,
  baseUrlOverride?: string,
  expectedUserId?: string,
): Promise<ApiResponse<T>> {
  const baseUrl = (baseUrlOverride ?? GATEWAY_URL).replace(/\/$/, '');
  const headers = new Headers(init?.headers || {});
  headers.set('Content-Type', 'application/json');
  let requestIdentity: AccessTokenPayload | null = null;

  if (requireAuth) {
    let token = await getAccessToken();
    try { if (!token) token = await refreshAccessToken(); }
    catch { return { success: false, code: 503, message: 'Authentication temporarily unavailable. Keep your draft and retry.', data: null, trace_id: '' }; }
    if (!token) {
      return { success: false, code: 401, message: 'Session expired. Please login again.', data: null, trace_id: '' };
    }

    const decoded = decodeAccessToken(token);
    if (!decoded?.userId) {
      return { success: false, code: 401, message: 'Invalid access token payload.', data: null, trace_id: '' };
    }
    if (expectedUserId && decoded.userId !== expectedUserId) return authContextChanged<T>();
    requestIdentity = decoded;

    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...init, headers, cache: 'no-store', signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    return serviceUnavailableResponse<T>(503);
  }

  if (requireAuth && response.status === 401) {
    let refreshedToken: string | undefined;
    try { refreshedToken = await refreshAccessToken(); }
    catch { return { success: false, code: 503, message: 'Authentication temporarily unavailable. Keep your draft and retry.', data: null, trace_id: '' }; }
    if (refreshedToken) {
      const decoded = decodeAccessToken(refreshedToken);
      if (!decoded?.userId) {
        return { success: false, code: 401, message: 'Invalid access token payload.', data: null, trace_id: '' };
      }
      const refreshedIdentity = decoded;
      if (!requestIdentity?.userId || refreshedIdentity.userId !== requestIdentity.userId || refreshedIdentity.role !== requestIdentity.role || (expectedUserId && refreshedIdentity.userId !== expectedUserId)) {
        return authContextChanged<T>();
      }
      if (!canRetryAfterRefresh(init)) return mutationRetryUncertain<T>();

      headers.set('Authorization', `Bearer ${refreshedToken}`);
      try {
        response = await fetch(`${baseUrl}${path}`, { ...init, headers, cache: 'no-store', signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      } catch {
        return serviceUnavailableResponse<T>(503);
      }
    }
  }

  let text: string;
  try { text = await response.text(); }
  catch { return serviceUnavailableResponse<T>(503); }
  try {
    const payload: unknown = JSON.parse(text);
    return isApiResponse<T>(payload) ? payload : serviceUnavailableResponse<T>(response.status);
  } catch {
    return serviceUnavailableResponse<T>(response.status);
  }
}
