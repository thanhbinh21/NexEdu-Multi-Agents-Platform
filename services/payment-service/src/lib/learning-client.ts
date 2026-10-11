import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from './http.js';

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');
const INTERNAL_HTTP_TIMEOUT_MS = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS) || 2_000;

export type EnrollmentCheckReason = 'ACTIVE' | 'NOT_ENROLLED' | 'REVOKED' | 'COURSE_VERSION_MISMATCH' | 'UNAVAILABLE';

const KNOWN_REASONS = new Set<EnrollmentCheckReason>(['ACTIVE', 'NOT_ENROLLED', 'REVOKED', 'COURSE_VERSION_MISMATCH']);

export async function checkEnrollmentStatus(
  userId: string,
  courseId: string,
  traceId: string,
): Promise<EnrollmentCheckReason> {
  if (!process.env.INTERNAL_SERVICE_SECRET) return 'UNAVAILABLE';

  try {
    const url = new URL('/internal/enrollment/check', LEARNING_SERVICE_URL);
    url.searchParams.set('userId', userId);
    url.searchParams.set('courseId', courseId);

    const response = await fetchWithTimeout(url, {
      method: 'GET',
      headers: {
        ...internalHeaders('payment-service', traceId),
        Accept: 'application/json',
      },
    }, INTERNAL_HTTP_TIMEOUT_MS);

    if (!response.ok) return 'UNAVAILABLE';

    const payload = await response.json() as {
      success?: unknown;
      data?: { reason?: unknown; enrolled?: unknown; courseVersionId?: unknown };
    };
    if (payload.success !== true || typeof payload.data?.reason !== 'string') return 'UNAVAILABLE';

    const { reason, enrolled, courseVersionId } = payload.data;
    if (!KNOWN_REASONS.has(reason as EnrollmentCheckReason) || typeof enrolled !== 'boolean') return 'UNAVAILABLE';
    if (courseVersionId !== null && (typeof courseVersionId !== 'string' || courseVersionId.trim().length === 0)) {
      return 'UNAVAILABLE';
    }

    switch (reason as EnrollmentCheckReason) {
      case 'ACTIVE':
        return enrolled && typeof courseVersionId === 'string' ? 'ACTIVE' : 'UNAVAILABLE';
      case 'NOT_ENROLLED':
        return !enrolled && courseVersionId === null ? 'NOT_ENROLLED' : 'UNAVAILABLE';
      case 'REVOKED':
        return !enrolled ? 'REVOKED' : 'UNAVAILABLE';
      // This request does not pin a version, so a mismatch cannot be trusted as an access decision.
      case 'COURSE_VERSION_MISMATCH':
      default:
        return 'UNAVAILABLE';
    }
  } catch {
    return 'UNAVAILABLE';
  }
}
