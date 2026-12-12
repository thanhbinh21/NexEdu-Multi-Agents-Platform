import { logger } from '@lms/logger';
import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from '../lib/http.js';
import { PrismaService } from '../prisma/prisma.service.js';

const POLL_INTERVAL_MS = Number(process.env.NOTIFICATION_OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.NOTIFICATION_OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;
const AUTH_SECURITY_NOTIFICATION_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

type NotificationOutboxClient = Pick<PrismaService, 'notificationOutbox'>;

export type NotificationIntentInput = {
  eventId: string;
  recipientUserId: string;
  recipientRole?: string;
  type: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  sourceResourceType: string;
  sourceResourceId: string;
  traceId?: string;
};

export type AuthSecurityNotificationType = 'PASSWORD_CHANGED' | 'PASSWORD_SET' | 'PASSWORD_RESET' | 'GOOGLE_LINKED' | 'REFRESH_REUSE';

export type AuthSecurityNotificationInput = {
  eventId: string;
  recipientUserId: string;
  recipientEmailSnapshot: string;
  eventType: AuthSecurityNotificationType;
  sourceResourceId: string;
  traceId?: string | null;
};

const AUTH_SECURITY_NOTIFICATION_TYPES = new Set<AuthSecurityNotificationType>([
  'PASSWORD_CHANGED', 'PASSWORD_SET', 'PASSWORD_RESET', 'GOOGLE_LINKED', 'REFRESH_REUSE',
]);

function isAuthSecurityNotificationType(value: unknown): value is AuthSecurityNotificationType {
  return typeof value === 'string' && AUTH_SECURITY_NOTIFICATION_TYPES.has(value as AuthSecurityNotificationType);
}

function normalizeSecurityRecipient(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 320 && !/[\r\n\0]/.test(email) && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

export async function enqueueAuthSecurityNotificationIntent(
  client: NotificationOutboxClient,
  input: AuthSecurityNotificationInput,
): Promise<void> {
  const recipientEmailSnapshot = normalizeSecurityRecipient(input.recipientEmailSnapshot);
  if (
    !isAuthSecurityNotificationType(input.eventType)
    || !/^[A-Za-z0-9._:/-]{1,250}$/.test(input.eventId)
    || !input.recipientUserId
    || input.sourceResourceId !== input.recipientUserId
    || !recipientEmailSnapshot
  ) throw new Error('Invalid auth security notification input');
  if (!client?.notificationOutbox?.upsert) throw new Error('Auth notification outbox is unavailable');

  await enqueueAuthNotificationIntent(client, {
    eventId: input.eventId,
    recipientUserId: input.recipientUserId,
    type: 'SYSTEM',
    title: 'Cảnh báo bảo mật',
    body: 'Tài khoản NexEdu của bạn vừa có thay đổi bảo mật.',
    metadata: { securityEventType: input.eventType, recipientEmailSnapshot },
    sourceResourceType: 'USER',
    sourceResourceId: input.sourceResourceId,
    traceId: input.traceId || undefined,
  });
}

export async function enqueueAuthNotificationIntent(
  client: NotificationOutboxClient,
  input: NotificationIntentInput,
): Promise<void> {
  // Unit tests and old compatibility callers may not have the new model yet.
  if (!client?.notificationOutbox?.upsert) return;

  await client.notificationOutbox.upsert({
    where: { eventId: input.eventId },
    create: {
      eventId: input.eventId,
      recipientUserId: input.recipientUserId,
      recipientRole: input.recipientRole || null,
      type: input.type,
      title: input.title,
      body: input.body,
      metadata: (input.metadata || {}) as never,
      sourceService: 'auth-service',
      sourceResourceType: input.sourceResourceType,
      sourceResourceId: input.sourceResourceId,
      traceId: input.traceId || null,
    },
    update: {},
  });
}

let timer: NodeJS.Timeout | null = null;
let running = false;
let stopping = false;
let activeBatch: Promise<void> | null = null;

function nextAttemptAt(attemptCount: number): Date {
  const delayMs = Math.min(300_000, 5_000 * Math.max(1, 2 ** Math.min(attemptCount, 6)));
  return new Date(Date.now() + delayMs);
}

function readOutboxStartAfter(): Date | undefined {
  const value = process.env.NOTIFICATION_OUTBOX_START_AFTER;
  if (!value) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new Error('Invalid NOTIFICATION_OUTBOX_START_AFTER');
  }
  return date;
}

async function deliverBatch(prisma: PrismaService, startAfter?: Date): Promise<void> {
  if (running || stopping) return;
  running = true;
  try {
    const expiredLease = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.notificationOutbox.updateMany({
      where: {
        status: 'PROCESSING',
        updatedAt: { lte: expiredLease },
        ...(startAfter ? { createdAt: { gt: startAfter } } : {}),
      },
      data: { status: 'PENDING', nextAttemptAt: new Date() },
    });

    const events = await prisma.notificationOutbox.findMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        nextAttemptAt: { lte: new Date() },
        ...(startAfter ? { createdAt: { gt: startAfter } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const event of events) {
      if (stopping) break;
      const metadata = event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
        ? event.metadata as Record<string, unknown>
        : {};
      const securityEventType = metadata.securityEventType;
      const isSecurityAlert = securityEventType !== undefined;
      if (
        isSecurityAlert
        && event.createdAt.getTime() < Date.now() - AUTH_SECURITY_NOTIFICATION_RETENTION_MS
      ) {
        await prisma.notificationOutbox.updateMany({
          where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
          data: { status: 'EXPIRED', lastError: 'AUTH_SECURITY_NOTIFICATION_EXPIRED' },
        });
        continue;
      }

      const claimed = await prisma.notificationOutbox.updateMany({
        where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
        data: { status: 'PROCESSING', attemptCount: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;

      try {
        const securityRecipient = typeof metadata.recipientEmailSnapshot === 'string'
          ? normalizeSecurityRecipient(metadata.recipientEmailSnapshot)
          : null;
        if (isSecurityAlert && (
          event.type !== 'SYSTEM'
          || !isAuthSecurityNotificationType(securityEventType)
          || !securityRecipient
        )) throw new Error('Invalid auth security notification outbox event');

        const body = isSecurityAlert
          ? {
            userId: event.recipientUserId,
            type: 'SYSTEM',
            metadata: { securityEventType },
            eventId: event.eventId,
            sourceService: event.sourceService,
            sourceResourceType: event.sourceResourceType,
            sourceResourceId: event.sourceResourceId,
            occurredAt: event.createdAt.toISOString(),
            securityEventType,
            recipientEmailSnapshot: securityRecipient,
          }
          : {
            userId: event.recipientUserId,
            recipientRole: event.recipientRole,
            type: event.type,
            title: event.title,
            body: event.body,
            metadata: event.metadata,
            eventId: event.eventId,
            sourceService: event.sourceService,
            sourceResourceType: event.sourceResourceType,
            sourceResourceId: event.sourceResourceId,
          };
        const response = await fetchWithTimeout(
          `${(process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '')}/internal/notification/notifications`,
          {
            method: 'POST',
            headers: { ...internalHeaders('auth-service', event.traceId || '') , 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
          5_000,
        );
        const responseBody = await response.json().catch(() => null) as { message?: string; success?: boolean } | null;
        if (!response.ok || responseBody?.success !== true) {
          if (isSecurityAlert && response.status === 400) {
            await prisma.notificationOutbox.update({
              where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
              data: { status: 'REJECTED', lastError: 'AUTH_SECURITY_NOTIFICATION_REJECTED' },
            });
            continue;
          }
          if (isSecurityAlert && response.status === 409) {
            await prisma.notificationOutbox.update({
              where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
              data: { status: 'CONFLICT', lastError: 'AUTH_SECURITY_NOTIFICATION_CONFLICT' },
            });
            continue;
          }
          if (isSecurityAlert && response.status === 410) {
            await prisma.notificationOutbox.update({
              where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
              data: { status: 'EXPIRED', lastError: 'AUTH_SECURITY_NOTIFICATION_EXPIRED' },
            });
            continue;
          }
          throw new Error('AUTH_NOTIFICATION_DELIVERY_FAILED');
        }
        await prisma.notificationOutbox.update({
          where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
          data: { status: 'DELIVERED', deliveredAt: new Date(), lastError: null },
        });
      } catch (error) {
        if ((error as { code?: string })?.code === 'P2025') continue;
        await prisma.notificationOutbox.update({
          where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
          data: { status: 'FAILED', nextAttemptAt: nextAttemptAt(event.attemptCount + 1), lastError: 'AUTH_NOTIFICATION_DELIVERY_FAILED' },
        });
        logger.warn({ errorCode: 'AUTH_NOTIFICATION_DELIVERY_FAILED', eventId: event.eventId }, 'Auth notification intent delivery failed; will retry');
      }
    }
  } catch {
    logger.warn({ errorCode: 'AUTH_NOTIFICATION_OUTBOX_TICK_FAILED' }, 'Auth notification outbox tick failed');
  } finally {
    running = false;
  }
}

function runBatch(prisma: PrismaService, startAfter?: Date): Promise<void> {
  if (stopping) return Promise.resolve();
  if (!activeBatch) activeBatch = deliverBatch(prisma, startAfter).finally(() => { activeBatch = null; });
  return activeBatch;
}

export function startAuthNotificationOutboxWorker(prisma: PrismaService): void {
  if (timer || process.env.NOTIFICATION_OUTBOX_ENABLED === 'false') return;
  let startAfter: Date | undefined;
  try {
    startAfter = readOutboxStartAfter();
  } catch {
    logger.warn({ setting: 'NOTIFICATION_OUTBOX_START_AFTER' }, 'Auth notification outbox worker not started due to an invalid cutover timestamp');
    return;
  }
  stopping = false;
  void runBatch(prisma, startAfter);
  timer = setInterval(() => { void runBatch(prisma, startAfter); }, POLL_INTERVAL_MS);
}

export async function stopAuthNotificationOutboxWorker(): Promise<void> {
  stopping = true;
  if (timer) clearInterval(timer);
  timer = null;
  await activeBatch;
}
