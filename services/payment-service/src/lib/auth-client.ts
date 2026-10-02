import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';

export interface AuthUserLite {
  id: string;
  name: string;
  email: string;
  role: string;
}

export async function fetchUsersByIds(userIds: string[], traceId?: string): Promise<Record<string, AuthUserLite>> {
  if (userIds.length === 0) return {};

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/users/batch`, {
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
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/admins`, {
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
  if (role !== 'CREATOR' && role !== 'INSTRUCTOR') return { allowed: true };

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        ...internalHeaders('payment-service', traceId),
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      return {
        allowed: false,
        statusCode: response.status >= 500 ? 503 : 403,
        message: response.status >= 500
          ? 'Creator eligibility service is unavailable; mutation remains blocked'
          : 'Creator credential is not available for mutation',
      };
    }
    const body = await response.json() as { success?: boolean; data?: { eligible?: boolean } };
    if (!body.success || !body.data) return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    if (!body.data.eligible) return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };
    return { allowed: true };
  } catch {
    return { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' };
  }
}
