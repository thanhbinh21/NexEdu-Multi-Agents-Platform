import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import { logger } from '@lms/logger';
import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from '../lib/http';
import { getEnv } from '../lib/env';
import { PrismaService } from '../prisma/prisma.service';

const POLL_INTERVAL_MS = 5_000;
const BATCH_SIZE = 20;
const CLAIM_LEASE_MS = 60_000;
const MAX_ATTEMPTS = 8;
const MAX_RETRY_DELAY_MS = 60_000;

type InvitationDelivery = {
  id: string;
  requestId: string;
  invitationVersion: number;
  encryptedCode: string | null;
  traceId: string | null;
  attemptCount: number;
  updatedAt: Date;
};

type EmailResponse = {
  success?: unknown;
  code?: unknown;
  data?: { simulated?: unknown; messageId?: unknown; reason?: unknown } | null;
};

function encryptionKey(): Buffer {
  const secret = getEnv().AUTH_OTP_SECRET;
  return Buffer.from(hkdfSync(
    'sha256',
    Buffer.from(secret, 'utf8'),
    Buffer.from('nexedu-auth-creator-invitation-outbox-v1', 'utf8'),
    Buffer.from('aes-256-gcm', 'utf8'),
    32,
  ));
}

function invitationAad(requestId: string, invitationVersion: number): Buffer {
  return Buffer.from(`creator-invitation:${requestId}:${invitationVersion}`, 'utf8');
}

export function encryptCreatorInvitationCode(requestId: string, invitationVersion: number, code: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(invitationAad(requestId, invitationVersion));
  const ciphertext = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.');
}

function decryptCreatorInvitationCode(requestId: string, invitationVersion: number, value: string): string {
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] = value.split('.');
  if (version !== 'v1' || !encodedIv || !encodedTag || !encodedCiphertext || extra !== undefined) throw new Error('INVALID_CIPHERTEXT');
  const iv = Buffer.from(encodedIv, 'base64url');
  const tag = Buffer.from(encodedTag, 'base64url');
  const ciphertext = Buffer.from(encodedCiphertext, 'base64url');
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length !== 64) throw new Error('INVALID_CIPHERTEXT');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv);
  decipher.setAAD(invitationAad(requestId, invitationVersion));
  decipher.setAuthTag(tag);
  const code = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  if (!/^[a-f0-9]{64}$/iu.test(code)) throw new Error('INVALID_INVITATION_CODE');
  return code;
}

let timer: NodeJS.Timeout | null = null;
let running = false;
let stopping = false;
let activeBatch: Promise<void> | null = null;

function retryDelay(attemptCount: number): Date {
  const delayMs = Math.min(MAX_RETRY_DELAY_MS, 5_000 * (2 ** Math.max(0, attemptCount - 1)));
  return new Date(Date.now() + delayMs);
}

async function updateRequestDelivery(
  prisma: PrismaService,
  event: InvitationDelivery,
  data: { emailDeliveryStatus: string; emailDeliveryMessageId?: string | null; emailDeliveryError?: string | null },
) {
  await prisma.creatorAccessRequest.updateMany({
    where: { id: event.requestId, status: 'APPROVED', invitationVersion: event.invitationVersion, invitationUsedAt: null, userId: null },
    data,
  });
}

async function cancelStaleEvent(prisma: PrismaService, event: InvitationDelivery, leaseToken: string, errorCode: string) {
  await prisma.creatorInvitationOutbox.updateMany({
    where: { id: event.id, status: 'PROCESSING', leaseToken },
    data: { status: 'CANCELLED', encryptedCode: null, leaseToken: null, leaseExpiresAt: null, lastError: errorCode },
  });
}

async function recordDeliveryFailure(
  prisma: PrismaService,
  event: InvitationDelivery,
  leaseToken: string,
  errorCode: string,
  permanent: boolean,
) {
  const terminal = permanent || event.attemptCount >= MAX_ATTEMPTS;
  const deliveryStatus = permanent ? 'FAILED' : terminal ? 'UNKNOWN' : 'PENDING';
  await prisma.$transaction(async (tx) => {
    const result = await tx.creatorInvitationOutbox.updateMany({
      where: { id: event.id, status: 'PROCESSING', leaseToken },
      data: terminal
        ? { status: 'DEAD', encryptedCode: null, leaseToken: null, leaseExpiresAt: null, lastError: errorCode }
        : { status: 'PENDING', leaseToken: null, leaseExpiresAt: null, nextAttemptAt: retryDelay(event.attemptCount), lastError: errorCode },
    });
    if (result.count !== 1) return;
    await tx.creatorAccessRequest.updateMany({
      where: { id: event.requestId, status: 'APPROVED', invitationVersion: event.invitationVersion, invitationUsedAt: null, userId: null },
      data: {
        emailDeliveryStatus: deliveryStatus,
        emailDeliveryMessageId: null,
        emailDeliveryError: terminal ? errorCode : null,
      },
    });
  });
  logger.warn({ requestId: event.requestId, invitationVersion: event.invitationVersion, errorCode, deliveryStatus,
    traceId: event.traceId }, 'Creator invitation email delivery did not complete');
}

async function deliver(prisma: PrismaService, event: InvitationDelivery, leaseToken: string): Promise<void> {
  const request = await prisma.creatorAccessRequest.findUnique({ where: { id: event.requestId } });
  if (!request || request.status !== 'APPROVED' || request.invitationVersion !== event.invitationVersion
    || request.invitationUsedAt || request.userId) {
    await cancelStaleEvent(prisma, event, leaseToken, 'INVITATION_NO_LONGER_ACTIVE');
    return;
  }
  if (!request.invitationExpiresAt || request.invitationExpiresAt <= new Date()) {
    await cancelStaleEvent(prisma, event, leaseToken, 'INVITATION_EXPIRED');
    await updateRequestDelivery(prisma, event, { emailDeliveryStatus: 'FAILED', emailDeliveryMessageId: null, emailDeliveryError: 'INVITATION_EXPIRED' });
    return;
  }
  if (!event.encryptedCode) {
    await recordDeliveryFailure(prisma, event, leaseToken, 'INVITATION_PAYLOAD_UNAVAILABLE', true);
    return;
  }

  let code: string;
  try {
    code = decryptCreatorInvitationCode(event.requestId, event.invitationVersion, event.encryptedCode);
  } catch {
    await recordDeliveryFailure(prisma, event, leaseToken, 'INVITATION_PAYLOAD_UNAVAILABLE', true);
    return;
  }

  const env = getEnv();
  const notificationUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/u, '');
  const idempotencyKey = `creator-invitation/${event.requestId}/${event.invitationVersion}`;
  let response: Response;
  try {
    response = await fetchWithTimeout(`${notificationUrl}/internal/creator-invitation`, {
      method: 'POST',
      headers: {
        ...internalHeaders('auth-service', event.traceId || '', env.INTERNAL_SERVICE_SECRET),
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: request.email, requestId: event.requestId, code, expiresInDays: 7 }),
    }, 20_000);
  } catch {
    await recordDeliveryFailure(prisma, event, leaseToken, 'NOTIFICATION_OUTCOME_UNKNOWN', false);
    return;
  }

  let envelope: EmailResponse | null = null;
  try { envelope = await response.json() as EmailResponse; } catch { /* Retry with the same idempotency key. */ }
  if (!response.ok || !envelope || envelope.success !== true || envelope.code !== response.status || !envelope.data) {
    const reason = envelope?.data?.reason;
    const errorCode = reason === 'AUTH_EMAIL_REJECTED' ? 'AUTH_EMAIL_REJECTED'
      : response.status >= 500 || [408, 425, 429].includes(response.status) ? 'NOTIFICATION_UNAVAILABLE'
        : envelope ? 'NOTIFICATION_REQUEST_REJECTED' : 'NOTIFICATION_OUTCOME_UNKNOWN';
    const permanent = reason === 'AUTH_EMAIL_REJECTED'
      || (response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status));
    await recordDeliveryFailure(prisma, event, leaseToken, errorCode, permanent);
    return;
  }

  const receiptData = envelope.data;
  const simulated = receiptData.simulated === true;
  const messageId = typeof receiptData.messageId === 'string' ? receiptData.messageId : null;
  await prisma.$transaction(async (tx) => {
    const result = await tx.creatorInvitationOutbox.updateMany({
      where: { id: event.id, status: 'PROCESSING', leaseToken },
      data: { status: 'DELIVERED', encryptedCode: null, leaseToken: null, leaseExpiresAt: null, deliveredAt: new Date(), lastError: null },
    });
    if (result.count !== 1) return;
    await tx.creatorAccessRequest.updateMany({
      where: { id: event.requestId, status: 'APPROVED', invitationVersion: event.invitationVersion, invitationUsedAt: null, userId: null },
      data: { emailDeliveryStatus: simulated ? 'SIMULATED' : 'SENT', emailDeliveryMessageId: messageId, emailDeliveryError: null },
    });
  });
}

async function deliverBatch(prisma: PrismaService): Promise<void> {
  if (running || stopping) return;
  running = true;
  try {
    const now = new Date();
    await prisma.creatorInvitationOutbox.updateMany({
      where: { status: 'PROCESSING', leaseExpiresAt: { lte: now } },
      data: { status: 'PENDING', leaseToken: null, leaseExpiresAt: null, nextAttemptAt: now },
    });
    const rows = await prisma.creatorInvitationOutbox.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: { createdAt: 'asc' }, take: BATCH_SIZE,
    });
    for (const row of rows) {
      if (stopping) break;
      const event: InvitationDelivery = row;
      const leaseToken = randomUUID();
      const claimed = await prisma.creatorInvitationOutbox.updateMany({
        where: { id: event.id, status: 'PENDING', updatedAt: event.updatedAt, nextAttemptAt: { lte: now } },
        data: { status: 'PROCESSING', leaseToken, leaseExpiresAt: new Date(Date.now() + CLAIM_LEASE_MS), attemptCount: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;
      const claimedEvent = { ...event, attemptCount: event.attemptCount + 1 };
      await prisma.creatorAccessRequest.updateMany({
        where: { id: event.requestId, status: 'APPROVED', invitationVersion: event.invitationVersion, invitationUsedAt: null, userId: null },
        data: { emailDeliveryStatus: 'PENDING', emailDeliveryMessageId: null, emailDeliveryError: null },
      });
      try {
        await deliver(prisma, claimedEvent, leaseToken);
      } catch {
        await recordDeliveryFailure(prisma, claimedEvent, leaseToken, 'INVITATION_DELIVERY_FAILED', false).catch(() => undefined);
      }
    }
  } catch {
    logger.warn({ errorCode: 'CREATOR_INVITATION_OUTBOX_TICK_FAILED' }, 'Creator invitation outbox tick failed');
  } finally {
    running = false;
  }
}

function runBatch(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.resolve();
  if (!activeBatch) activeBatch = deliverBatch(prisma).finally(() => { activeBatch = null; });
  return activeBatch;
}

export function startCreatorInvitationOutboxWorker(prisma: PrismaService): void {
  if (timer || process.env.CREATOR_INVITATION_OUTBOX_ENABLED === 'false') return;
  stopping = false;
  void runBatch(prisma);
  timer = setInterval(() => { void runBatch(prisma); }, POLL_INTERVAL_MS);
  timer.unref();
}

export async function stopCreatorInvitationOutboxWorker(): Promise<void> {
  stopping = true;
  if (timer) clearInterval(timer);
  timer = null;
  await activeBatch;
}
