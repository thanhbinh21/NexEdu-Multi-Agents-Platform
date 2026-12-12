import { fetchWithTimeout } from './http.js';
import { logger } from '@lms/logger';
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
  let lastStatus: number | null = null;
  const body = JSON.stringify(input);

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL}/internal/audit-logs`, {
      method: 'POST',
      headers: {
        ...internalHeaders('payment-service', input.traceId),
        'Content-Type': 'application/json',
      },
      body,
    });
    if (response.ok) {
      const result = await response.json();
      if (result && typeof result === 'object' && 'success' in result && result.success === true) return true;
    }
    lastStatus = response.status;
  } catch {
    lastStatus = null;
  }

  logger.warn(
    {
      event: 'payment.audit_delivery_failed',
      status: lastStatus,
      action: input.action,
      resourceType: input.resourceType ?? null,
      traceId: input.traceId ?? null,
    },
    'Payment audit log delivery failed',
  );
  return false;
}
