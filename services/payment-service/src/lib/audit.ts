import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';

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
        ...internalHeaders('payment-service', input.traceId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });
  } catch {
    // Khong block payment flow neu audit service tam thoi khong reachable.
  }
}
