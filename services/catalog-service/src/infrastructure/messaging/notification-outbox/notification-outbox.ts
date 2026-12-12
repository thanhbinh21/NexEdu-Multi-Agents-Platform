import { internalHeaders } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { Prisma } from '../../../generated/prisma/index.js';
import type { PrismaClient } from '../../../generated/prisma/index.js';
import { fetchInternalAdminIds } from '../../clients/auth-client.js';
import { fetchWithTimeout } from '../../../lib/http.js';

const POLL_INTERVAL_MS = Number(process.env.NOTIFICATION_OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.NOTIFICATION_OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;
const PLATFORM_SERVICE_URL = (process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');

class NotificationDeliveryError extends Error {
  constructor(readonly code: string, readonly httpStatus?: number) { super(code); }
}

function deliveryErrorCode(error: unknown): string {
  return error instanceof NotificationDeliveryError ? error.code : 'NOTIFICATION_DELIVERY_FAILED';
}

type NotificationOutboxClient = Pick<Prisma.TransactionClient, 'notificationOutbox'>;

export type CourseNotificationIntentInput = {
  eventId: string;
  type: string;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  recipientUserId?: string;
  recipientRole?: 'LEARNER' | 'CREATOR' | 'ADMIN';
  sourceResourceType: string;
  sourceResourceId: string;
  traceId?: string;
};

export async function enqueueCourseNotificationIntent(
  client: NotificationOutboxClient,
  input: CourseNotificationIntentInput,
): Promise<void> {
  await client.notificationOutbox.upsert({
    where: { eventId: input.eventId },
    create: {
      eventId: input.eventId,
      recipientRole: input.recipientRole ?? 'ADMIN',
      recipientUserId: input.recipientUserId ?? null,
      type: input.type,
      title: input.title,
      body: input.body,
      metadata: input.metadata as Prisma.InputJsonValue,
      sourceService: 'course-service',
      sourceResourceType: input.sourceResourceType,
      sourceResourceId: input.sourceResourceId,
      traceId: input.traceId || null,
    },
    update: {},
  });
}

let timer: NodeJS.Timeout | null = null;
let running: Promise<void> | null = null;
let stopping = false;

function nextAttemptAt(attemptCount: number): Date {
  const delayMs = Math.min(300_000, 5_000 * Math.max(1, 2 ** Math.min(attemptCount, 6)));
  return new Date(Date.now() + delayMs);
}

async function deliverToUser(
  event: Awaited<ReturnType<PrismaClient['notificationOutbox']['findMany']>>[number],
  userId: string,
  recipientRole: string,
): Promise<void> {
  const response = await fetchWithTimeout(
    `${PLATFORM_SERVICE_URL}/internal/notification/notifications`,
    {
      method: 'POST',
      headers: { ...internalHeaders('course-service', event.traceId || ''), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        recipientRole,
        type: event.type,
        title: event.title,
        body: event.body,
        metadata: event.metadata,
        eventId: `${event.eventId}:${userId}`,
        sourceService: event.sourceService,
        sourceResourceType: event.sourceResourceType,
        sourceResourceId: event.sourceResourceId,
      }),
    },
    5_000,
    { dependency: 'notification', capability: 'create', operation: 'UNSAFE_WRITE' },
  );
  const payload = await response.json().catch(() => null) as { success?: unknown; data?: { reason?: unknown } | null } | null;
  if (response.ok && payload?.success === true) return;

  const reason = payload?.data && typeof payload.data.reason === 'string' ? payload.data.reason : undefined;
  if (response.status === 403 && (reason === 'RECIPIENT_UNVERIFIED' || reason === 'RECIPIENT_ROLE_NOT_ALLOWED')) {
    logger.info({ eventId: event.eventId, recipientRole }, 'Skipped notification for an account that is no longer eligible');
    return;
  }
  throw new NotificationDeliveryError('NOTIFICATION_DELIVERY_REJECTED', response.status);
}

async function deliverBatch(prisma: PrismaClient): Promise<void> {
  try {
    const expiredLease = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.notificationOutbox.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lte: expiredLease } },
      data: { status: 'PENDING', nextAttemptAt: new Date() },
    });
    if (stopping) return;

    const events = await prisma.notificationOutbox.findMany({
      where: { status: { in: ['PENDING', 'FAILED'] }, nextAttemptAt: { lte: new Date() } },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const event of events) {
      if (stopping) return;
      const claimed = await prisma.notificationOutbox.updateMany({
        where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
        data: { status: 'PROCESSING', attemptCount: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;

      try {
        if (event.recipientUserId) {
          await deliverToUser(event, event.recipientUserId, event.recipientRole);
        } else {
          const adminIds = await fetchInternalAdminIds(event.traceId || undefined);
          if (adminIds.length === 0) throw new NotificationDeliveryError('NO_ACTIVE_ADMIN_RECIPIENTS');
          for (const adminId of adminIds) await deliverToUser(event, adminId, 'ADMIN');
        }
        await prisma.notificationOutbox.update({
          where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
          data: { status: 'DELIVERED', deliveredAt: new Date(), lastError: null },
        });
      } catch (error) {
        if ((error as { code?: string })?.code === 'P2025') continue;
        const errorCode = deliveryErrorCode(error);
        await prisma.notificationOutbox.update({
          where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
          data: { status: 'FAILED', nextAttemptAt: nextAttemptAt(event.attemptCount + 1), lastError: errorCode },
        });
        logger.warn({ errorCode, httpStatus: error instanceof NotificationDeliveryError ? error.httpStatus : undefined, eventId: event.eventId }, 'Course notification intent delivery failed; will retry');
      }
    }
  } catch (error) {
    logger.warn({ errorCode: deliveryErrorCode(error) }, 'Course notification outbox tick failed');
  }
}

function runDeliveryBatch(prisma: PrismaClient): Promise<void> {
  if (stopping) return Promise.resolve();
  if (running) return running;
  const active = Promise.resolve().then(() => deliverBatch(prisma));
  running = active.finally(() => { running = null; });
  return running;
}

export function startCourseNotificationOutboxWorker(prisma: PrismaClient): void {
  if (timer || stopping || process.env.NOTIFICATION_OUTBOX_ENABLED === 'false') return;
  void runDeliveryBatch(prisma);
  timer = setInterval(() => { void runDeliveryBatch(prisma); }, POLL_INTERVAL_MS);
}

export async function stopCourseNotificationOutboxWorker(): Promise<void> {
  stopping = true;
  if (timer) clearInterval(timer);
  timer = null;
  await running;
}
