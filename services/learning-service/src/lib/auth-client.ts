import { logger } from '@lms/logger';

const AUTH_SERVICE_URL = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
const INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';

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
      headers: { 'x-internal-call': 'learning-service', 'x-internal-secret': INTERNAL_SERVICE_SECRET },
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
        'Content-Type': 'application/json',
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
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
