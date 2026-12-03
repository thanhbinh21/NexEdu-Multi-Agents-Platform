import type { ApiResponse } from '@lms/types';
import { readAuthCookie } from '@/lib/auth/server-session';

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

/** Session hint for binding rendered data to the request account. Kong verifies the token for API reads. */
export async function readRequestAccountId(): Promise<string | null> {
  const token = await getAccessToken();
  const userId = token ? decodeAccessToken(token)?.userId : null;
  return typeof userId === 'string' && userId ? userId : null;
}

function authContextChanged<T>(): ApiResponse<T> {
  return {
    success: false,
    code: 409,
    message: 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại trang trước khi tiếp tục.',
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

/** Binary delivery uses the same Gateway/session boundary as owner API reads. */
export async function fetchAuthenticatedMedia(mediaId: string, range: string | null, signal: AbortSignal): Promise<Response> {
  const token = await getAccessToken();
  if (!token) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (range) headers.set('Range', range);
    return await fetch(`${GATEWAY_URL.replace(/\/$/, '')}/media/api/media/${encodeURIComponent(mediaId)}/content`, {
      headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.any([controller.signal, signal]),
    });
  } finally { clearTimeout(timer); }
}

/** Upload bodies are single-use: never rotate credentials or replay a mutation here. */
export async function uploadAuthenticatedMedia(mediaId: string, request: Request): Promise<Response> {
  const token = await getAccessToken();
  const identity = token ? decodeAccessToken(token) : null;
  if (!token || !identity?.userId || typeof identity.exp !== 'number' || identity.exp <= Date.now() / 1000 + 60) {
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
    const token = await getAccessToken();
    if (!token) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
    const identity = decodeAccessToken(token);
    if (!identity?.userId) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
    if (expectedUserId && identity?.userId !== expectedUserId) return Response.json(authContextChanged(), { status: 409 });
    const path = `/learning/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/attachments/${encodeURIComponent(attachmentId)}/content`;
    return await fetch(`${GATEWAY_URL.replace(/\/$/, '')}${path}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
  } catch {
    return Response.json({ success: false, code: 503, message: SERVICE_UNAVAILABLE_MESSAGE, data: null, trace_id: '' }, { status: 503 });
  }
}

export async function fetchAuthenticatedResearchReportPdf(
  conversationId: string | null,
  researchTaskId: string,
  signal: AbortSignal,
  expectedUserId?: string,
): Promise<Response> {
  try {
    const token = await getAccessToken();
    if (!token) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
    const identity = decodeAccessToken(token);
    if (!identity?.userId) return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
    if (expectedUserId && identity.userId !== expectedUserId) return Response.json(authContextChanged(), { status: 409 });
    const path = conversationId
      ? `/learning/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/research/${encodeURIComponent(researchTaskId)}/report.pdf`
      : `/learning/api/learning-companion/research/tasks/${encodeURIComponent(researchTaskId)}/report.pdf`;
    return await fetch(`${GATEWAY_URL.replace(/\/$/, '')}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    });
  } catch {
    return Response.json({ success: false, code: 503, message: SERVICE_UNAVAILABLE_MESSAGE, data: null, trace_id: '' }, { status: 503 });
  }
}

/** A streamed image body is single-use; never rotate credentials or replay it here. */
export async function uploadAuthenticatedCompanionAttachment(conversationId: string, attachmentId: string, request: Request): Promise<Response> {
  const token = await getAccessToken();
  const identity = token ? decodeAccessToken(token) : null;
  const expectedUserId = request.headers.get('x-expected-user-id');
  if (!token || !identity?.userId || typeof identity.exp !== 'number' || identity.exp <= Date.now() / 1000 + 60) {
    return Response.json({ success: false, code: 401, message: 'Authentication required', data: null, trace_id: '' }, { status: 401 });
  }
  if (expectedUserId && identity.userId !== expectedUserId) return Response.json(authContextChanged(), { status: 409 });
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
    return Response.json({ success: false, code: 503, message: 'Tải ảnh lên chưa hoàn tất. Bản nháp được giữ; hãy kiểm tra trạng thái ảnh trước khi thử lại.', data: null, trace_id: '' }, { status: 503 });
  }
}

export async function callApi<T>(
  path: string,
  init?: RequestInit,
  requireAuth = false,
  baseUrlOverride?: string,
  expectedUserId?: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<ApiResponse<T>> {
  const baseUrl = (baseUrlOverride ?? GATEWAY_URL).replace(/\/$/, '');
  const headers = new Headers(init?.headers || {});
  headers.set('Content-Type', 'application/json');

  if (requireAuth) {
    const token = await getAccessToken();
    if (!token) {
      return { success: false, code: 401, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', data: null, trace_id: '' };
    }

    const decoded = decodeAccessToken(token);
    if (!decoded?.userId) {
      return { success: false, code: 401, message: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.', data: null, trace_id: '' };
    }
    if (expectedUserId && decoded.userId !== expectedUserId) return authContextChanged<T>();

    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...init, headers, cache: 'no-store', signal: init?.signal ?? AbortSignal.timeout(timeoutMs) });
  } catch {
    return serviceUnavailableResponse<T>(503);
  }

  let text: string;
  try { text = await response.text(); }
  catch { return serviceUnavailableResponse<T>(503); }
  try {
    const payload: unknown = JSON.parse(text);
    if (!isApiResponse<T>(payload)) return serviceUnavailableResponse<T>(response.status);
    return !payload.success && (response.status >= 500 || payload.code >= 500)
      ? { ...payload, message: SERVICE_UNAVAILABLE_MESSAGE, data: null }
      : payload;
  } catch {
    return serviceUnavailableResponse<T>(response.status);
  }
}
