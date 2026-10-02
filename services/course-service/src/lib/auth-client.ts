import { fetchWithTimeout } from './http.js';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';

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
    const json = (await response.json()) as { success?: boolean; data?: CreatorEligibility };
    return json.success && json.data ? json.data : null;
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
        statusCode: response.status >= 500 ? 503 : 403,
        message: response.status >= 500
          ? 'Creator eligibility service is unavailable; mutation remains blocked'
          : 'Creator credential is not available for mutation',
      };
    }

    const json = (await response.json()) as { success?: boolean; data?: CreatorEligibility };
    if (!json.success || !json.data) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (options.allowDraftPreparation) {
      // Before approval Auth reports credentialStatus REVOKED with credential:null.
      // An explicit suspension/revocation still blocks every contribution write.
      if (!json.data.accountStatus || json.data.credential === undefined) {
        return { allowed: false, statusCode: 503, message: 'Creator draft eligibility response is unavailable; mutation remains blocked' };
      }
      if (json.data.accountStatus !== 'ACTIVE'
        || (json.data.credential !== null && json.data.credentialStatus !== 'ACTIVE')) {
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
