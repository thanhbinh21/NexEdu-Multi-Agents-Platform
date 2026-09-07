import { fetchWithTimeout } from './http.js';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3101';
const INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';

export interface InternalInstructorUser {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: string;
  creatorCredibility?: {
    status: 'APPROVED';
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
        'Content-Type': 'application/json',
        'x-internal-call': 'course-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
        'x-trace-id': traceId || '',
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
        'Content-Type': 'application/json',
        'x-internal-call': 'course-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
        'x-trace-id': traceId || '',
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
  applicationStatus: string;
  applicationId: string | null;
}

export async function fetchCreatorEligibility(userId: string, traceId?: string): Promise<CreatorEligibility | null> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-call': 'course-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
        'x-trace-id': traceId || '',
      },
    });
    if (!response.ok) return null;
    const json = (await response.json()) as { success?: boolean; data?: CreatorEligibility };
    return json.success && json.data ? json.data : null;
  } catch {
    return null;
  }
}
