import { fetchWithTimeout } from '../../lib/http.js';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
const PUBLIC_CREATOR_LIMIT = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface InternalInstructorUser {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: string;
  creatorCredibility?: {
    status: 'REVIEWED' | 'APPROVED';
    applicationId: string;
    expertise: string;
    specialization: string;
    experienceYears: number;
    currentJob: string | null;
    bio: string;
    proofOfWork: Array<{ label: string; url: string }>;
    reviewedAt: string | null;
  } | null;
}

export interface InternalUserSummary {
  name: string;
  username: string | null;
  avatar?: string | null;
  avatarCustomized?: boolean;
}

export function resolveCreatorAvatar(account: InternalUserSummary | undefined, legacyAvatar: string | null | undefined): string | null {
  return account?.avatar || (account && !account.avatarCustomized ? legacyAvatar ?? null : null);
}

export type PublicCreatorProjection =
  | { available: true; creatorIds: string[]; candidateCount: number; truncated: boolean }
  | { available: false; reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };

function isPublicCreatorProjection(value: unknown): value is {
  creators: Array<{ id: string }>;
  candidateCount: number;
  truncated: boolean;
} {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  if (Object.keys(data).length !== 3
    || !Object.prototype.hasOwnProperty.call(data, 'creators')
    || !Object.prototype.hasOwnProperty.call(data, 'candidateCount')
    || !Object.prototype.hasOwnProperty.call(data, 'truncated')
    || !Array.isArray(data.creators)
    || !Number.isSafeInteger(data.candidateCount)
    || (data.candidateCount as number) < 0
    || typeof data.truncated !== 'boolean') return false;

  const creators = data.creators as unknown[];
  const candidateCount = data.candidateCount as number;
  if (creators.length !== Math.min(candidateCount, PUBLIC_CREATOR_LIMIT)
    || data.truncated !== (candidateCount > PUBLIC_CREATOR_LIMIT)) return false;

  const ids = new Set<string>();
  for (const creator of creators) {
    if (creator === null || typeof creator !== 'object' || Array.isArray(creator)) return false;
    const row = creator as Record<string, unknown>;
    if (Object.keys(row).length !== 1 || !Object.prototype.hasOwnProperty.call(row, 'id')) return false;
    const id = row.id;
    if (typeof id !== 'string' || id.trim().length === 0 || id !== id.trim() || ids.has(id)) return false;
    ids.add(id);
  }
  return true;
}

export async function fetchPublicCreators(traceId?: string): Promise<PublicCreatorProjection> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/public-creators`, {
      method: 'GET',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
    }, 5_000, { dependency: 'auth', capability: 'public-creators', operation: 'READ' });
    if (!response.ok) {
      return { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };
    }

    const json = await response.json() as { success?: unknown; code?: unknown; data?: unknown };
    if (json.success !== true || json.code !== response.status || !isPublicCreatorProjection(json.data)) {
      return { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };
    }
    if (json.data.truncated) return { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };

    return {
      available: true,
      creatorIds: (json.data.creators as Array<{ id: string }>).map(({ id }) => id),
      candidateCount: json.data.candidateCount,
      truncated: json.data.truncated,
    };
  } catch {
    return { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };
  }
}

export async function fetchInternalInstructors(traceId?: string): Promise<InternalInstructorUser[]> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/instructors`, {
      method: 'GET',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
    }, 5_000, { dependency: 'auth', capability: 'instructors', operation: 'READ' });

    if (!response.ok) {
      return [];
    }

    const json = (await response.json()) as {
      success?: boolean;
      data?: { users?: InternalInstructorUser[] };
    };

    if (!json.success || !json.data?.users) {
      return [];
    }

    return json.data.users.filter((user) => user.role === 'CREATOR');
  } catch {
    return [];
  }
}

export async function fetchInternalUsersBatch(
  userIds: string[],
  traceId?: string,
): Promise<Record<string, InternalUserSummary>> {
  if (userIds.length === 0) return {};

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/users/batch`, {
      method: 'POST',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userIds }),
    }, 5_000, { dependency: 'auth', capability: 'users', operation: 'READ' });

    if (!response.ok) return {};

    const json = (await response.json()) as {
      success?: boolean;
      data?: { users?: Record<string, InternalUserSummary> };
    };

    if (!json.success || !json.data?.users) return {};

    return json.data.users;
  } catch {
    return {};
  }
}

/** Return the current, allowlisted Admin recipients without crossing Auth database ownership. */
export async function fetchInternalAdminIds(traceId?: string): Promise<string[]> {
  const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/admins`, {
    method: 'GET',
    headers: {
      ...internalHeaders('course-service', traceId),
      'Content-Type': 'application/json',
    },
  }, 5_000, { dependency: 'auth', capability: 'admins', operation: 'READ' });
  if (!response.ok) throw new Error(`Admin recipient lookup failed (${response.status})`);

  const payload: unknown = await response.json();
  if (!isRecord(payload) || payload.success !== true || payload.code !== response.status || !isRecord(payload.data)
    || !Array.isArray(payload.data.users)) {
    throw new Error('Admin recipient lookup returned an invalid response');
  }

  const ids = new Set<string>();
  for (const user of payload.data.users) {
    if (!isRecord(user) || typeof user.id !== 'string' || !user.id.trim() || typeof user.role !== 'string') {
      throw new Error('Admin recipient lookup returned an invalid user');
    }
    if (user.role === 'ADMIN') ids.add(user.id);
  }
  return [...ids];
}

export interface CreatorEligibility {
  eligible: boolean;
  role: string;
  accountStatus?: string;
  credentialStatus?: string;
  credential?: { id?: string; status?: string; reason?: string | null } | null;
  applicationStatus: string;
  applicationId: string | null;
}

export type CreatorMutationDecision =
  | { allowed: true; eligibility?: CreatorEligibility }
  | { allowed: false; statusCode: 403 | 503; message: string };

export type CurrentAccountDecision =
  | { allowed: true }
  | { allowed: false; statusCode: 401 | 403 | 503; message: string };

const CURRENT_ACCOUNT_STATUSES = ['ACTIVE', 'BANNED', 'SUSPENDED'];

/** Read current Auth identity for routes with conditional access that retain public teaser behavior. */
export async function checkCurrentAccountAccess(
  userId: string,
  userRole: string | undefined,
  traceId = '',
  context?: { deadlineAt: number; signal: AbortSignal },
): Promise<CurrentAccountDecision> {
  const id = userId.trim();
  const gatewayRole = userRole?.trim() ?? '';
  if (!id) return { allowed: false, statusCode: 401, message: 'Unauthorized' };

  try {
    const response = await fetchWithTimeout(
      `${(process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '')}/internal/users/${encodeURIComponent(id)}`,
      { headers: internalHeaders('course-service', traceId), signal: context?.signal },
      5_000, { dependency: 'auth', capability: 'account', operation: 'READ', parentDeadlineAt: context?.deadlineAt },
    );
    if (response.status === 404) {
      return { allowed: false, statusCode: 403, message: 'Account unavailable; Course access is restricted' };
    }
    if (!response.ok) {
      return response.status === 403
        ? { allowed: false, statusCode: 403, message: 'Account access is restricted' }
        : { allowed: false, statusCode: 503, message: 'Account authorization is unavailable' };
    }

    const payload: unknown = await response.json();
    const data = isRecord(payload) && payload.success === true && payload.code === response.status && isRecord(payload.data)
      ? payload.data
      : null;
    if (!data
      || data.id !== id
      || typeof data.status !== 'string'
      || !CURRENT_ACCOUNT_STATUSES.includes(data.status)
      || (gatewayRole && typeof data.role !== 'string')) {
      return { allowed: false, statusCode: 503, message: 'Account authorization data is unavailable' };
    }
    if (data.status !== 'ACTIVE') {
      return { allowed: false, statusCode: 403, message: 'Account restricted; Course access is unavailable' };
    }
    if (gatewayRole && canonicalRole(gatewayRole) !== canonicalRole(data.role as string)) {
      return { allowed: false, statusCode: 403, message: 'Account role changed; Course access is restricted' };
    }
    return { allowed: true };
  } catch {
    return { allowed: false, statusCode: 503, message: 'Account authorization is unavailable' };
  }
}

function isCreatorEligibility(value: unknown): value is CreatorEligibility {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && typeof (value as { eligible?: unknown }).eligible === 'boolean';
}

function isCreatorMutationEligibility(value: unknown): value is CreatorEligibility & {
  role: string;
  accountStatus: string;
  credentialStatus: string;
  credential: { status: string } | null;
} {
  if (!isCreatorEligibility(value)) return false;

  const data = value as CreatorEligibility & Record<string, unknown>;
  const validRoles = ['CREATOR', 'LEARNER', 'STUDENT', 'ADMIN'];
  const validAccountStatuses = ['ACTIVE', 'BANNED', 'SUSPENDED'];
  const validCredentialStatuses = ['ACTIVE', 'REVOKED', 'SUSPENDED'];

  if (typeof data.role !== 'string' || !validRoles.includes(data.role)) return false;
  if (typeof data.accountStatus !== 'string' || !validAccountStatuses.includes(data.accountStatus)) return false;
  if (typeof data.credentialStatus !== 'string' || !validCredentialStatuses.includes(data.credentialStatus)) return false;
  if (!Object.prototype.hasOwnProperty.call(data, 'credential')) return false;

  if (data.credential === null) {
    return data.credentialStatus === 'REVOKED' && data.eligible === false;
  }
  if (data.credential === undefined || typeof data.credential !== 'object' || Array.isArray(data.credential)) return false;

  const credential = data.credential as { id?: unknown; status?: unknown };
  return typeof credential.id === 'string'
    && credential.id.trim().length > 0
    && typeof credential.status === 'string'
    && validCredentialStatuses.includes(credential.status)
    && credential.status === data.credentialStatus;
}

export async function fetchCreatorEligibility(userId: string, traceId?: string): Promise<CreatorEligibility | null> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
    }, 5_000, { dependency: 'auth', capability: 'creator-eligibility', operation: 'READ' });
    if (!response.ok) return null;
    const json = (await response.json()) as { success?: unknown; data?: unknown };
    return json.success === true && isCreatorEligibility(json.data) ? json.data : null;
  } catch {
    return null;
  }
}

export async function checkCreatorMutationEligibility(
  userId: string,
  userRole: string | undefined,
  traceId?: string,
): Promise<CreatorMutationDecision> {
  if (String(userRole || '').trim().toUpperCase() === 'INSTRUCTOR') {
    return { allowed: false, statusCode: 403, message: 'Instructor role is retired; Creator role is required' };
  }
  if (canonicalRole(userRole) !== 'creator') return { allowed: true };

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
    }, 5_000, { dependency: 'auth', capability: 'creator-eligibility', operation: 'READ' });
    if (!response.ok) {
      return {
        allowed: false,
        statusCode: response.status === 404 ? 403 : 503,
        message: response.status === 404
          ? 'Creator account is not available for mutation'
          : response.status >= 500
            ? 'Creator eligibility service is unavailable; mutation remains blocked'
            : 'Creator eligibility service returned an unavailable response; mutation remains blocked',
      };
    }

    const json = (await response.json()) as { success?: unknown; code?: unknown; data?: unknown };
    if (json.success !== true || json.code !== response.status || !isCreatorMutationEligibility(json.data)) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }

    if (json.data.role !== 'CREATOR') {
      return { allowed: false, statusCode: 403, message: 'Creator account is not available for mutation' };
    }
    if (json.data.accountStatus !== 'ACTIVE') {
      return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };
    }
    if (json.data.eligible && json.data.credentialStatus !== 'ACTIVE') {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is inconsistent; mutation remains blocked' };
    }

    if (!json.data.eligible) {
      return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };
    }
    return { allowed: true, eligibility: json.data };
  } catch {
    return { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' };
  }
}
