import { logger } from '@lms/logger';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from './http.js';

const AUTH_SERVICE_URL = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');

export type CreatorMutationDecision =
  | { allowed: true }
  | { allowed: false; statusCode: 403 | 503; message: string };

export interface UserSummary {
  name: string;
  email: string;
  username: string | null;
  avatar?: string | null;
  role: string;
}

export async function getUserDisplayName(userId: string): Promise<string | null> {
  try {
    const response = await fetch(`${AUTH_SERVICE_URL}/internal/users/${encodeURIComponent(userId)}`, {
      headers: internalHeaders('learning-service'),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const body = await response.json() as { data?: { name?: string } };
    return body.data?.name?.trim() || null;
  } catch (error) {
    logger.warn({ error, userId }, '[learning-service] getUserDisplayName failed');
    return null;
  }
}

export async function getUsersBatch(userIds: string[]): Promise<Record<string, UserSummary>> {
  if (!userIds.length) return {};
  try {
    const response = await fetch(`${AUTH_SERVICE_URL}/internal/users/batch`, {
      method: 'POST',
      headers: {
        ...internalHeaders('learning-service'),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userIds }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return {};
    const body = await response.json() as { data?: { users?: Record<string, UserSummary> } };
    return body.data?.users || {};
  } catch (error) {
    logger.warn({ error, userIdsCount: userIds.length }, '[learning-service] getUsersBatch failed');
    return {};
  }
}

export async function checkCreatorMutationEligibility(
  userId: string,
  userRole: string | undefined,
  traceId = '',
): Promise<CreatorMutationDecision> {
  if (canonicalRole(userRole) !== 'creator') return { allowed: true };

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/creators/${encodeURIComponent(userId)}/eligibility`, {
      method: 'GET',
      headers: {
        ...internalHeaders('learning-service', traceId),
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
