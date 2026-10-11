import { logger } from '@lms/logger';
import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from '../lib/http.js';
import { PrismaService } from '../prisma/prisma.service.js';

const POLL_INTERVAL_MS = Number(process.env.NOTIFICATION_OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.NOTIFICATION_OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;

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

function nextAttemptAt(attemptCount: number): Date {
  const delayMs = Math.min(300_000, 5_000 * Math.max(1, 2 ** Math.min(attemptCount, 6)));
  return new Date(Date.now() + delayMs);
}

async function deliverBatch(prisma: PrismaService): Promise<void> {
  if (running) return;
  running = true;
  try {
    const expiredLease = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.notificationOutbox.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lte: expiredLease } },
      data: { status: 'PENDING', nextAttemptAt: new Date() },
    });

    const events = await prisma.notificationOutbox.findMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        nextAttemptAt: { lte: new Date() },
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const event of events) {
      const claimed = await prisma.notificationOutbox.updateMany({
        where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
        data: { status: 'PROCESSING', attemptCount: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;

      try {
        const response = await fetchWithTimeout(
          `${(process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '')}/internal/notifications`,
          {
            method: 'POST',
            headers: { ...internalHeaders('auth-service', event.traceId || '') , 'Content-Type': 'application/json' },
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
        if (!response.ok || responseBody?.success === false) {
          throw new Error(responseBody?.message || `Notification service returned HTTP ${response.status}`);
        }
        await prisma.notificationOutbox.update({
          where: { id: event.id },
          data: { status: 'DELIVERED', deliveredAt: new Date(), lastError: null },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await prisma.notificationOutbox.update({
          where: { id: event.id },
          data: { status: 'FAILED', nextAttemptAt: nextAttemptAt(event.attemptCount + 1), lastError: message },
        });
        logger.warn({ error, eventId: event.eventId }, 'Auth notification intent delivery failed; will retry');
      }
    }
  } catch (error) {
    logger.warn({ error }, 'Auth notification outbox tick failed');
  } finally {
    running = false;
  }
}

export function startAuthNotificationOutboxWorker(prisma: PrismaService): void {
  if (timer || process.env.NOTIFICATION_OUTBOX_ENABLED === 'false') return;
  void deliverBatch(prisma);
  timer = setInterval(() => { void deliverBatch(prisma); }, POLL_INTERVAL_MS);
}

export function stopAuthNotificationOutboxWorker(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
