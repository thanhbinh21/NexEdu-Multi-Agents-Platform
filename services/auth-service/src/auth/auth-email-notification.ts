import axios from 'axios';
import { internalHeaders } from '@lms/nestjs-common';
import { getEnv } from '../lib/env';

export async function postAuthEmailNotification(
  path: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  traceId: string,
) {
  const env = getEnv();
  const notificationUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
  const response = await axios.post(`${notificationUrl}${path}`, payload, {
    timeout: 20_000,
    headers: {
      ...internalHeaders('auth-service', traceId, env.INTERNAL_SERVICE_SECRET),
      'Idempotency-Key': idempotencyKey,
      'Content-Type': 'application/json',
    },
  });
  return response.data?.data;
}
