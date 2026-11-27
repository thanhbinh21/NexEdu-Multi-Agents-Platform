import crypto from 'node:crypto';

export function signLocalDelivery(storageKey: string, expiresAtEpochSec: number, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${storageKey}.${expiresAtEpochSec}`).digest('hex');
}

export function verifyLocalDelivery(params: {
  storageKey: string;
  expiresAtEpochSec: number;
  signature: string;
  secret: string;
  nowEpochSec?: number;
}): boolean {
  if (!params.secret || !Number.isSafeInteger(params.expiresAtEpochSec)) return false;
  const now = params.nowEpochSec ?? Math.floor(Date.now() / 1000);
  if (params.expiresAtEpochSec <= now) return false;
  const expected = signLocalDelivery(params.storageKey, params.expiresAtEpochSec, params.secret);
  const actualBuffer = Buffer.from(params.signature, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}
