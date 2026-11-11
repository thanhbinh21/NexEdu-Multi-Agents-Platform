import { internalHeaders } from '@lms/nestjs-common';
import { getEnv } from '../lib/env';
import { fetchWithTimeout } from '../lib/http';

export async function postAuthEmailNotification(
  path: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  traceId: string,
): Promise<{ messageId?: string; simulated?: boolean } | undefined> {
  const env = getEnv();
  const notificationUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
  const response = await fetchWithTimeout(`${notificationUrl}${path}`, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      ...internalHeaders('auth-service', traceId, env.INTERNAL_SERVICE_SECRET),
      'Idempotency-Key': idempotencyKey,
      'Content-Type': 'application/json',
    },
  }, 20_000);
  const envelope: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw { code: `HTTP_${response.status}`, response: { status: response.status, data: envelope } };
  const data = envelope && typeof envelope === 'object' && !Array.isArray(envelope) ? (envelope as Record<string, unknown>).data : undefined;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined;
  const record = data as Record<string, unknown>;
  return {
    ...(typeof record.messageId === 'string' && record.messageId.length <= 256 ? { messageId: record.messageId } : {}),
    ...(typeof record.simulated === 'boolean' ? { simulated: record.simulated } : {}),
  };
}
