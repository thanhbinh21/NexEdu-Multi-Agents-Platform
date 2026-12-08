import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').trim().replace(/\/+$/u, '');

export async function writeAuditLog(input: {
  actorId: string;
  actorRole: string;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  targetLabel?: string | null;
  payload?: unknown;
  traceId?: string;
}) {
  try {
    await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/audit-logs`, {
      method: 'POST',
      headers: {
        ...internalHeaders('course-service', input.traceId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    }, 10_000, { dependency: 'auth', capability: 'audit', operation: 'UNSAFE_WRITE' });
  } catch {
    // Audit logging should never block category operations.
  }
}
