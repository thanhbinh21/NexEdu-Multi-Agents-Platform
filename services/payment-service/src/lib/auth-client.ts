import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = () => (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');

export type CurrentAuthUser = { id: string; role: string; status: string };
export type CurrentAuthUserResult =
  | { kind: 'FOUND'; user: CurrentAuthUser }
  | { kind: 'NOT_FOUND' }
  | { kind: 'FORBIDDEN' }
  | { kind: 'UNAVAILABLE' };

export async function fetchCurrentAuthUser(userId: string, traceId = ''): Promise<CurrentAuthUserResult> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/internal/users/${encodeURIComponent(userId)}`, {
      method: 'GET',
      headers: internalHeaders('payment-service', traceId),
    });
    if (response.status === 404) return { kind: 'NOT_FOUND' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    if (!response.ok) return { kind: 'UNAVAILABLE' };

    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { kind: 'UNAVAILABLE' };
    const envelope = body as { success?: unknown; code?: unknown; data?: unknown };
    if (envelope.success !== true || envelope.code !== response.status
      || !envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
      return { kind: 'UNAVAILABLE' };
    }
    const user = envelope.data as Record<string, unknown>;
    if (user.id !== userId || typeof user.role !== 'string' || typeof user.status !== 'string') {
      return { kind: 'UNAVAILABLE' };
    }
    return { kind: 'FOUND', user: { id: userId, role: user.role, status: user.status } };
  } catch {
    return { kind: 'UNAVAILABLE' };
  }
}

export interface AuthUserLite {
  id: string;
  name: string;
  email: string;
  role: string;
}

export async function fetchUsersByIds(userIds: string[], traceId?: string): Promise<Record<string, AuthUserLite>> {
  if (userIds.length === 0) return {};

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/internal/users/batch`, {
      method: 'POST',
      headers: {
        ...internalHeaders('payment-service', traceId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userIds: userIds.slice(0, 100) }),
    });

    if (!response.ok) {
      return {};
    }

    const json = (await response.json()) as {
      success?: boolean;
      data?: { users?: Record<string, { id?: string; name?: string; email?: string; role?: string }> };
    };

    if (!json.success || !json.data?.users) {
      return {};
    }

    const result: Record<string, AuthUserLite> = {};
    for (const [id, user] of Object.entries(json.data.users)) {
      result[id] = {
        id: user.id || id,
        name: user.name || user.email || id,
        email: user.email || '',
        role: user.role || '',
      };
    }
    return result;
  } catch {
    return {};
  }
}

export type CreatorMutationDecision =
  | { allowed: true }
  | { allowed: false; statusCode: 403 | 503; message: string };

export async function fetchAdminUsers(traceId?: string): Promise<AuthUserLite[]> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/internal/admins`, {
      headers: {
        ...internalHeaders('payment-service', traceId),
      },
    });

    if (!response.ok) return [];

    const json = (await response.json()) as {
      success?: boolean;
      data?: { users?: AuthUserLite[] };
    };

    return json.success && Array.isArray(json.data?.users) ? json.data.users : [];
  } catch {
    return [];
  }
}

export async function checkCreatorMutationEligibility(
  userId: string,
  userRole: string | undefined,
  traceId = '',
): Promise<CreatorMutationDecision> {
  const role = String(userRole || '').trim().toUpperCase();
  if (role !== 'CREATOR' && role !== 'INSTRUCTOR') {
    return { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' };
  }

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        ...internalHeaders('payment-service', traceId),
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      const actorMissing = response.status === 404;
      return {
        allowed: false,
        statusCode: actorMissing ? 403 : 503,
        message: !actorMissing
          ? 'Creator eligibility service is unavailable; mutation remains blocked'
          : 'Creator credential is not available for mutation',
      };
    }
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    const envelope = body as { success?: unknown; data?: unknown };
    if (envelope.success !== true
      || typeof (body as { code?: unknown }).code !== 'number'
      || (body as { code: number }).code !== response.status
      || !envelope.data
      || typeof envelope.data !== 'object'
      || Array.isArray(envelope.data)) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    const eligibility = envelope.data as Record<string, unknown>;
    const eligible = eligibility.eligible;
    if (typeof eligible !== 'boolean') {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (!eligible) return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };

    const creatorRole = eligibility.role === 'CREATOR' || eligibility.role === 'INSTRUCTOR';
    const accountStatuses = ['ACTIVE', 'BANNED', 'SUSPENDED'];
    const credentialStatuses = ['ACTIVE', 'REVOKED', 'SUSPENDED'];
    const credentialStatus = eligibility.credentialStatus;
    if (!creatorRole
      || !accountStatuses.includes(String(eligibility.accountStatus))
      || eligibility.accountStatus !== 'ACTIVE'
      || !credentialStatuses.includes(String(credentialStatus))
      || credentialStatus !== 'ACTIVE') {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (!Object.prototype.hasOwnProperty.call(eligibility, 'credential')) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (!eligibility.credential || typeof eligibility.credential !== 'object' || Array.isArray(eligibility.credential)) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (typeof (eligibility.credential as { id?: unknown }).id !== 'string'
      || !(eligibility.credential as { id: string }).id.trim()
      || (eligibility.credential as { status?: unknown }).status !== credentialStatus) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    return { allowed: true };
  } catch {
    return { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' };
  }
}
