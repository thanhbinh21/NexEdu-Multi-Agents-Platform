import { logger } from '@lms/logger';
import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';

export interface UserInternalData {
  id: string;
  email: string;
  name: string;
  role?: string;
  status?: string;
}

export type UserStatusLookup =
  | { ok: true; status: string }
  | { ok: false; reason: 'not-found' | 'unavailable' };

export async function getUserStatus(userId: string, traceId = ''): Promise<UserStatusLookup> {
  const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
  try {
    const timeoutMs = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '2000');
    const res = await fetchWithTimeout(`${baseUrl}/internal/users/${encodeURIComponent(userId)}`, {
      headers: internalHeaders('notification-service', traceId),
    }, timeoutMs);

    if (res.status === 404) return { ok: false, reason: 'not-found' };
    if (!res.ok) {
      logger.warn({ userId, status: res.status }, 'Failed to fetch internal account status');
      return { ok: false, reason: 'unavailable' };
    }

    const payload = await res.json() as { success?: boolean; data?: { status?: unknown } };
    if (!payload.success || typeof payload.data?.status !== 'string' || !payload.data.status) {
      logger.warn({ userId }, 'Internal account status response was incomplete');
      return { ok: false, reason: 'unavailable' };
    }
    return { ok: true, status: payload.data.status };
  } catch (err) {
    logger.warn({ err, userId }, 'Error fetching internal account status');
    return { ok: false, reason: 'unavailable' };
  }
}

export async function getUserData(userId: string): Promise<UserInternalData | null> {
  const baseUrl = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
  try {
    const res = await fetchWithTimeout(`${baseUrl}/internal/users/${userId}`, {
      headers: {
        ...internalHeaders('notification-service'),
      }
    });

    if (!res.ok) {
      logger.warn({ userId, status: res.status }, 'Failed to fetch internal user data');
      return null;
    }

    const data = (await res.json()) as any;
    // Api response la: { success, code, data: { id, email, name } }
    if (data && data.success && data.data) {
        return data.data as UserInternalData;
    }
    return null;
  } catch (err) {
    logger.error({ err, userId }, 'Error fetching internal user data');
    return null;
  }
}
