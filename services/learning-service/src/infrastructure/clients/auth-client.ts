import { logger } from '@lms/logger';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from './http.js';

const AUTH_SERVICE_URL = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');

export type CreatorMutationDecision =
  | { allowed: true }
  | { allowed: false; statusCode: 403 | 503; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface UserSummary {
  name: string;
  email: string;
  username: string | null;
  avatar?: string | null;
  role: string;
}

export async function getUserDisplayName(userId: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/users/${encodeURIComponent(userId)}`, {
      headers: internalHeaders('learning-service'),
      signal: signal ?? AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const body = await response.json() as { data?: { name?: string } };
    return body.data?.name?.trim() || null;
  } catch {
    logger.warn({ event: 'auth.user_display_name.lookup_failed' }, '[learning-service] user display name lookup failed');
    return null;
  }
}

export async function getUsersBatch(userIds: string[], signal?: AbortSignal): Promise<Record<string, UserSummary>> {
  if (!userIds.length) return {};
  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/users/batch`, {
      method: 'POST',
      headers: {
        ...internalHeaders('learning-service'),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userIds }),
      signal: signal ?? AbortSignal.timeout(8000),
    });
    if (!response.ok) return {};
    const body = await response.json() as { data?: { users?: Record<string, UserSummary> } };
    return body.data?.users || {};
  } catch {
    logger.warn({ event: 'auth.users_batch.lookup_failed', userCount: userIds.length }, '[learning-service] getUsersBatch failed');
    return {};
  }
}

export async function checkCreatorMutationEligibility(
  userId: string,
  userRole: string | undefined,
  traceId = '',
): Promise<CreatorMutationDecision> {
  if (String(userRole || '').trim().toUpperCase() === 'INSTRUCTOR') {
    return { allowed: false, statusCode: 403, message: 'Instructor role is retired; Creator role is required' };
  }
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
        statusCode: response.status === 404 ? 403 : 503,
        message: response.status === 404
          ? 'Creator credential is not available for mutation'
          : 'Creator eligibility service is unavailable; mutation remains blocked',
      };
    }
    const body: unknown = await response.json();
    if (!isRecord(body)
      || body.success !== true
      || body.code !== response.status
      || !isRecord(body.data)
      || typeof body.data.eligible !== 'boolean') {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (body.data.eligible === false) return { allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' };

    const eligibility = body.data;
    const creatorRole = eligibility.role === 'CREATOR';
    if (!creatorRole || eligibility.accountStatus !== 'ACTIVE' || eligibility.credentialStatus !== 'ACTIVE') {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    if (!Object.prototype.hasOwnProperty.call(eligibility, 'credential')
      || !isRecord(eligibility.credential)
      || typeof eligibility.credential.id !== 'string'
      || !eligibility.credential.id.trim()
      || eligibility.credential.status !== eligibility.credentialStatus) {
      return { allowed: false, statusCode: 503, message: 'Creator eligibility response is unavailable; mutation remains blocked' };
    }
    return { allowed: true };
  } catch {
    return { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' };
  }
}
