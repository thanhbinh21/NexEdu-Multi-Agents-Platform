import { internalHeaders } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { fetchWithTimeout } from './http.js';
import type { PrismaClient } from '../generated/prisma/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const POLL_INTERVAL_MS = Number(process.env.NOTIFICATION_OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.NOTIFICATION_OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;

type NotificationOutboxClient = Pick<PrismaClient, 'notificationOutbox'>;

export type PaymentNotificationIntentInput = {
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

export async function enqueuePaymentNotificationIntent(
  client: NotificationOutboxClient,
  input: PaymentNotificationIntentInput,
): Promise<void> {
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
      sourceService: 'payment-service',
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

async function deliverBatch(prisma: PrismaService): Promise<void> {
  try {
    const expiredLease = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.notificationOutbox.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lte: expiredLease } },
      data: { status: 'PENDING', nextAttemptAt: new Date() },
    });
    const events = await prisma.notificationOutbox.findMany({
      where: { status: { in: ['PENDING', 'FAILED'] }, nextAttemptAt: { lte: new Date() } },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const event of events) {
      if (stopping) break;
      const claimed = await prisma.notificationOutbox.updateMany({
        where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
        data: { status: 'PROCESSING', attemptCount: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;

      try {
        const response = await fetchWithTimeout(
          `${(process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '')}/internal/notification/notifications`,
          {
            method: 'POST',
            headers: { ...internalHeaders('payment-service', event.traceId || ''), 'Content-Type': 'application/json' },
            body: JSON.stringify({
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
            }),
          },
          5_000,
        );
        const responseBody = await response.json().catch(() => null) as { message?: string; success?: boolean } | null;
        if (!response.ok || responseBody?.success !== true) {
          throw new Error('NOTIFICATION_DELIVERY_FAILED');
        }
        await prisma.notificationOutbox.update({
          where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
          data: { status: 'DELIVERED', deliveredAt: new Date(), lastError: null },
        });
      } catch (error) {
        if ((error as { code?: string })?.code === 'P2025') continue;
        await prisma.notificationOutbox.update({
          where: { id: event.id, status: 'PROCESSING', attemptCount: event.attemptCount + 1 },
          data: { status: 'FAILED', nextAttemptAt: nextAttemptAt(event.attemptCount + 1), lastError: 'NOTIFICATION_DELIVERY_FAILED' },
        });
        logger.warn({ errorCode: 'NOTIFICATION_DELIVERY_FAILED', eventId: event.eventId }, 'Payment notification intent delivery failed; will retry');
      }
    }
  } catch {
    logger.warn({ errorCode: 'NOTIFICATION_OUTBOX_TICK_FAILED' }, 'Payment notification outbox tick failed');
  }
}

function runDeliveryBatch(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.resolve();
  if (running) return running;
  const active = Promise.resolve().then(() => deliverBatch(prisma)).finally(() => {
    if (running === active) running = null;
  });
  running = active;
  return active;
}

export function startPaymentNotificationOutboxWorker(prisma: PrismaService): void {
  if (timer || process.env.NOTIFICATION_OUTBOX_ENABLED === 'false') return;
  stopping = false;
  void runDeliveryBatch(prisma);
  timer = setInterval(() => { void runDeliveryBatch(prisma); }, POLL_INTERVAL_MS);
}

export async function stopPaymentNotificationOutboxWorker(): Promise<void> {
  stopping = true;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  await running;
}
