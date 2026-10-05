import { fetchWithTimeout } from './http.js';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
const PUBLIC_CREATOR_LIMIT = 500;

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
    });
    if (!response.ok) {
      return { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };
    }

    const json = await response.json() as { success?: unknown; code?: unknown; data?: unknown };
    if (json.success !== true || json.code !== response.status || !isPublicCreatorProjection(json.data)) {
      return { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' };
    }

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
    });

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

    return json.data.users.filter((user) => user.role === 'INSTRUCTOR' || user.role === 'CREATOR');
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
    });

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

export interface CreatorEligibility {
  eligible: boolean;
  role: string;
  accountStatus?: string;
  credentialStatus?: string;
  credential?: { status?: string; reason?: string | null } | null;
  applicationStatus: string;
  applicationId: string | null;
}

export type CreatorMutationDecision =
  | { allowed: true; eligibility?: CreatorEligibility }
  | { allowed: false; statusCode: 403 | 503; message: string };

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
  const validRoles = ['CREATOR', 'INSTRUCTOR', 'LEARNER', 'STUDENT', 'ADMIN'];
  const validAccountStatuses = ['ACTIVE', 'BANNED', 'SUSPENDED'];
  const validCredentialStatuses = ['ACTIVE', 'REVOKED', 'SUSPENDED'];

  if (typeof data.role !== 'string' || !validRoles.includes(data.role)) return false;
  if (typeof data.accountStatus !== 'string' || !validAccountStatuses.includes(data.accountStatus)) return false;
  if (typeof data.credentialStatus !== 'string' || !validCredentialStatuses.includes(data.credentialStatus)) return false;
  if (!Object.prototype.hasOwnProperty.call(data, 'credential')) return false;

  if (data.credential === null) {
    return data.credentialStatus === 'ACTIVE' || data.credentialStatus === 'REVOKED';
  }
  if (data.credential === undefined || typeof data.credential !== 'object' || Array.isArray(data.credential)) return false;

  const credential = data.credential as { status?: unknown };
  return typeof credential.status === 'string'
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
    });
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
  options: { allowDraftPreparation?: boolean } = {},
): Promise<CreatorMutationDecision> {
  if (canonicalRole(userRole) !== 'creator') return { allowed: true };

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
    });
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

    if (!['CREATOR', 'INSTRUCTOR'].includes(json.data.role)) {
      return { allowed: false, statusCode: 403, message: 'Creator account is not available for mutation' };
    }
    if (json.data.accountStatus !== 'ACTIVE') {
      return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };
    }
    if (json.data.eligible && json.data.credentialStatus !== 'ACTIVE') {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is inconsistent; mutation remains blocked' };
    }

    if (options.allowDraftPreparation) {
      // Before approval Auth reports credentialStatus REVOKED with credential:null.
      // An explicit suspension/revocation still blocks every contribution write.
      if (json.data.credential === null && json.data.credentialStatus === 'REVOKED') {
        return { allowed: true, eligibility: json.data };
      }
      if (json.data.credentialStatus !== 'ACTIVE') {
        return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };
      }
      return { allowed: true, eligibility: json.data };
    }
    if (!json.data.eligible) {
      return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };
    }
    return { allowed: true, eligibility: json.data };
  } catch {
    return { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' };
  }
}
