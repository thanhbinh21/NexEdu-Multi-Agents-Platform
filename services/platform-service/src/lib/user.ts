import { logger } from '@lms/logger';
import { fetchWithTimeout } from './http.js';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';

export interface UserInternalData {
  id: string;
  email: string;
  name: string;
  role?: string;
  status?: string;
}

export type UserStatusLookup =
  | { ok: true; id: string; role: string; status: string }
  | { ok: false; reason: 'not-found' | 'forbidden' | 'unavailable' };

export async function getUserStatus(userId: string, traceId = ''): Promise<UserStatusLookup> {
  const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
  try {
    const timeoutMs = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '2000');
    const res = await fetchWithTimeout(`${baseUrl}/internal/users/${encodeURIComponent(userId)}`, {
      headers: internalHeaders('platform-notification', traceId),
    }, timeoutMs, 'READ');

    if (res.status === 404) return { ok: false, reason: 'not-found' };
    if (res.status === 403) return { ok: false, reason: 'forbidden' };
    if (!res.ok) {
      logger.warn({ errorCode: 'AUTH_USER_LOOKUP_FAILED', status: res.status, traceId }, 'Internal account status could not be resolved');
      return { ok: false, reason: 'unavailable' };
    }

    const payload: unknown = await res.json();
    const envelope = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? payload as { success?: unknown; code?: unknown; data?: unknown }
      : null;
    const data = envelope?.data && typeof envelope.data === 'object' && !Array.isArray(envelope.data)
      ? envelope.data as { id?: unknown; role?: unknown; status?: unknown }
      : null;
    const validRoles = ['learner', 'creator', 'admin'];
    const validStatuses = ['ACTIVE', 'BANNED', 'SUSPENDED'];
    if (envelope?.success !== true || envelope.code !== res.status
      || data?.id !== userId
      || typeof data.role !== 'string' || !validRoles.includes(canonicalRole(data.role))
      || typeof data.status !== 'string' || !validStatuses.includes(data.status)) {
      logger.warn({ errorCode: 'AUTH_USER_LOOKUP_INVALID', traceId }, 'Internal account status response was incomplete');
      return { ok: false, reason: 'unavailable' };
    }
    return { ok: true, id: data.id, role: data.role, status: data.status };
  } catch {
    logger.warn({ errorCode: 'AUTH_USER_LOOKUP_FAILED', traceId }, 'Internal account status could not be resolved');
    return { ok: false, reason: 'unavailable' };
  }
}

export async function getUserData(userId: string, traceId = ''): Promise<UserInternalData | null> {
  const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
  try {
    const timeoutMs = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '2000');
    const res = await fetchWithTimeout(`${baseUrl}/internal/users/${encodeURIComponent(userId)}`, {
      headers: internalHeaders('platform-notification', traceId),
    }, timeoutMs, 'READ');

    if (!res.ok) {
      logger.warn({ errorCode: 'AUTH_USER_LOOKUP_FAILED', status: res.status, traceId }, 'Internal user details could not be resolved');
      return null;
    }

    const data = (await res.json()) as any;
    // Api response la: { success, code, data: { id, email, name } }
    if (data && data.success && data.data) {
        return data.data as UserInternalData;
    }
    return null;
  } catch {
    logger.error({ errorCode: 'AUTH_USER_LOOKUP_FAILED', traceId }, 'Internal user details could not be resolved');
    return null;
  }
}

export async function getAdminIds(traceId = ''): Promise<string[]> {
  const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
  try {
    const timeoutMs = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '2000');
    const response = await fetchWithTimeout(`${baseUrl}/internal/admins`, {
      headers: internalHeaders('platform-notification', traceId),
    }, timeoutMs, 'READ');
    if (!response.ok) throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
    const envelope = payload as { success?: unknown; code?: unknown; data?: unknown };
    const users = envelope.data && typeof envelope.data === 'object' && !Array.isArray(envelope.data)
      ? (envelope.data as { users?: unknown }).users
      : null;
    if (envelope.success !== true || envelope.code !== response.status || !Array.isArray(users)) {
      throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
    }
    const ids = users
      .filter((user): user is { id: string } => Boolean(user && typeof user === 'object' && !Array.isArray(user)
        && 'id' in user && typeof (user as { id?: unknown }).id === 'string' && (user as { id: string }).id.length > 0))
      .map((user) => user.id);
    return [...new Set(ids)];
  } catch {
    logger.warn({ errorCode: 'NOTIFICATION_RECIPIENT_UNAVAILABLE', traceId }, 'Admin notification recipients could not be resolved');
    throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
  }
}
