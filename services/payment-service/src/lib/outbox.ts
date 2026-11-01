import {
  createProducer,
  publishEvent,
  PaymentOrderCompletedSchema,
  PaymentOrderRefundedSchema,
  CreatorPathOrderCompletedSchema,
  CreatorPathOrderRefundedSchema,
  TOPICS,
  type PaymentOrderCompletedEvent,
  type PaymentOrderRefundedEvent,
  type CreatorPathOrderCompletedEvent,
  type CreatorPathOrderRefundedEvent,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import prisma from './prisma.js';
import type { Prisma } from '../generated/prisma/index.js';

const MAX_ATTEMPTS = Number(process.env.OUTBOX_MAX_ATTEMPTS || 10);
const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;
const TERMINAL_RETRY_AT = new Date('9999-12-31T00:00:00.000Z');

type PaymentOutboxTx = Pick<typeof prisma, 'outboxEvent'>;

function validatePaymentOutboxPayload(topic: string, payload: unknown) {
  const schema = topic === TOPICS.PAYMENT_ORDER_COMPLETED
    ? PaymentOrderCompletedSchema
    : topic === TOPICS.PAYMENT_ORDER_REFUNDED
      ? PaymentOrderRefundedSchema
      : topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED
        ? CreatorPathOrderCompletedSchema
        : topic === TOPICS.CREATOR_PATH_ORDER_REFUNDED
          ? CreatorPathOrderRefundedSchema
      : null;
  if (!schema) return { success: false as const, reason: `unsupported topic ${topic}` };
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const reason = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    return { success: false as const, reason };
  }
  return { success: true as const, data: parsed.data };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function terminalPayloadError(reason: string): string {
  return `INVALID_EVENT_PAYLOAD: ${reason}`;
}

let outboxTimer: NodeJS.Timeout | null = null;
let isPublishing = false;
let producerPromise: ReturnType<typeof createProducer> | null = null;

function logProducerReconnectScheduled(reason: 'connect_failed' | 'publish_failed', err: unknown): void {
  logger.warn(
    { err, event: 'kafka.producer.reconnect_scheduled', reason },
    'Payment outbox Kafka producer reconnect scheduled',
  );
}

function resetProducerAfterPublishFailure(err: unknown): void {
  const pendingProducer = producerPromise;
  producerPromise = null;
  logProducerReconnectScheduled('publish_failed', err);

  if (pendingProducer) {
    void pendingProducer
      .then((producer) => producer.disconnect())
      .catch(() => undefined);
  }
}

function getProducer() {
  if (!producerPromise) {
    producerPromise = createProducer().catch((err) => {
      // Cho phep tick sau ket noi lai khi Kafka tam thoi unavailable.
      producerPromise = null;
      logProducerReconnectScheduled('connect_failed', err);
      throw err;
    });
  }
  return producerPromise;
}

export async function enqueuePaymentCompletedOutbox(
  tx: PaymentOutboxTx,
  data: PaymentOrderCompletedEvent,
  traceId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validatePaymentOutboxPayload(TOPICS.PAYMENT_ORDER_COMPLETED, data);
  if (!validation.success) throw new Error(`Invalid payment.order.completed payload: ${validation.reason}`);
  const dedupeKey = `payment.order.completed:${data.order_id}`;
  const existing = await tx.outboxEvent.findUnique({
    where: { dedupeKey },
    select: { id: true },
  });
  if (existing) {
    return { id: existing.id, created: false };
  }

  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: {
      topic: TOPICS.PAYMENT_ORDER_COMPLETED,
      eventKey: data.order_id,
      dedupeKey,
      payload: data as unknown as Prisma.InputJsonValue,
      traceId,
    },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

export async function enqueuePaymentRefundedOutbox(
  tx: PaymentOutboxTx,
  data: PaymentOrderRefundedEvent,
  traceId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validatePaymentOutboxPayload(TOPICS.PAYMENT_ORDER_REFUNDED, data);
  if (!validation.success) throw new Error(`Invalid payment.order.refunded payload: ${validation.reason}`);
  const dedupeKey = `payment.order.refunded:${data.order_id}`;
  const existing = await tx.outboxEvent.findUnique({
    where: { dedupeKey },
    select: { id: true },
  });
  if (existing) return { id: existing.id, created: false };

  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: {
      topic: TOPICS.PAYMENT_ORDER_REFUNDED,
      eventKey: data.order_id,
      dedupeKey,
      payload: data as unknown as Prisma.InputJsonValue,
      traceId,
    },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

export async function enqueueCreatorPathOrderCompletedOutbox(
  tx: PaymentOutboxTx,
  data: CreatorPathOrderCompletedEvent,
  traceId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validatePaymentOutboxPayload(TOPICS.CREATOR_PATH_ORDER_COMPLETED, data);
  if (!validation.success) throw new Error(`Invalid Creator Path completion payload: ${validation.reason}`);
  const dedupeKey = `${TOPICS.CREATOR_PATH_ORDER_COMPLETED}:${data.order_id}`;
  const existing = await tx.outboxEvent.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: {
      topic: TOPICS.CREATOR_PATH_ORDER_COMPLETED,
      eventKey: data.order_id,
      dedupeKey,
      payload: data as unknown as Prisma.InputJsonValue,
      traceId,
    },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

export async function enqueueCreatorPathOrderRefundedOutbox(
  tx: PaymentOutboxTx,
  data: CreatorPathOrderRefundedEvent,
  traceId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validatePaymentOutboxPayload(TOPICS.CREATOR_PATH_ORDER_REFUNDED, data);
  if (!validation.success) throw new Error(`Invalid Creator Path refund payload: ${validation.reason}`);
  const dedupeKey = `${TOPICS.CREATOR_PATH_ORDER_REFUNDED}:${data.order_id}`;
  const existing = await tx.outboxEvent.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: {
      topic: TOPICS.CREATOR_PATH_ORDER_REFUNDED,
      eventKey: data.order_id,
      dedupeKey,
      payload: data as unknown as Prisma.InputJsonValue,
      traceId,
    },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

function getNextAttemptAt(retryCount: number): Date {
  const delayMs = Math.min(60_000, 5_000 * Math.max(1, 2 ** retryCount));
  return new Date(Date.now() + delayMs);
}

async function publishOutboxBatch(): Promise<void> {
  if (isPublishing) return;
  isPublishing = true;

  try {
    const leaseExpiredAt = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.outboxEvent.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lte: leaseExpiredAt } },
      data: { status: 'PENDING' },
    });
    const events = await prisma.outboxEvent.findMany({
      where: {
        OR: [
          { status: 'PENDING' },
          { status: 'FAILED', retryCount: { lt: MAX_ATTEMPTS } },
        ],
        nextAttemptAt: { lte: new Date() },
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    if (events.length === 0) return;

    for (const event of events) {
      const claimed = await prisma.outboxEvent.updateMany({
        where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
        data: { status: 'PROCESSING' },
      });

      if (claimed.count !== 1) continue;

      const validation = validatePaymentOutboxPayload(event.topic, event.payload);
      const invalidIdentity = validation.success
        && (event.eventKey !== validation.data.order_id || event.dedupeKey !== `${event.topic}:${validation.data.order_id}`);
      if (!validation.success || !isUuid(event.id) || invalidIdentity) {
        const reason = !isUuid(event.id)
          ? 'outbox event id is not a UUID'
          : invalidIdentity
            ? 'outbox event key or dedupe key does not match payload order_id'
            : validation.success
              ? 'outbox payload identity is invalid'
              : validation.reason;
        await prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: 'FAILED',
            retryCount: MAX_ATTEMPTS,
            nextAttemptAt: TERMINAL_RETRY_AT,
            lastError: terminalPayloadError(reason),
          },
        });
        logger.error({ event: 'outbox.invalid_payload', outboxId: event.id, topic: event.topic, reason }, 'Payment outbox event rejected before publish');
        continue;
      }

      let publishAttempted = false;
      try {
        const producer = await getProducer();
        publishAttempted = true;
        if (event.topic === TOPICS.PAYMENT_ORDER_COMPLETED) {
          await publishEvent(
            producer,
            TOPICS.PAYMENT_ORDER_COMPLETED,
            validation.data as PaymentOrderCompletedEvent,
            {
              traceId: event.traceId || undefined,
              key: event.eventKey || undefined,
              eventId: event.id,
            },
          );
        } else if (event.topic === TOPICS.PAYMENT_ORDER_REFUNDED) {
          await publishEvent(
            producer,
            TOPICS.PAYMENT_ORDER_REFUNDED,
            validation.data as PaymentOrderRefundedEvent,
            {
              traceId: event.traceId || undefined,
              key: event.eventKey || undefined,
              eventId: event.id,
            },
          );
        } else if (event.topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
          await publishEvent(
            producer,
            TOPICS.CREATOR_PATH_ORDER_COMPLETED,
            validation.data as CreatorPathOrderCompletedEvent,
            { traceId: event.traceId || undefined, key: event.eventKey || undefined, eventId: event.id },
          );
        } else {
          await publishEvent(
            producer,
            TOPICS.CREATOR_PATH_ORDER_REFUNDED,
            validation.data as CreatorPathOrderRefundedEvent,
            { traceId: event.traceId || undefined, key: event.eventKey || undefined, eventId: event.id },
          );
        }

        await prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
            lastError: null,
          },
        });
        logger.info({ event: 'outbox.published', outboxId: event.id, topic: event.topic }, 'Payment outbox event published');
      } catch (err) {
        if (publishAttempted) {
          resetProducerAfterPublishFailure(err);
        }
        const nextRetryCount = event.retryCount + 1;
        const retryLimitReached = nextRetryCount >= MAX_ATTEMPTS;
        await prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: retryLimitReached ? 'FAILED' : 'PENDING',
            retryCount: nextRetryCount,
            nextAttemptAt: getNextAttemptAt(nextRetryCount),
            lastError: err instanceof Error ? err.message : String(err),
          },
        });
        logger.error({ err, event: 'outbox.publish_failed', outboxId: event.id, topic: event.topic }, 'Payment outbox publish failed');
        if (publishAttempted) return;
      }
    }
  } finally {
    isPublishing = false;
  }
}

export async function startPaymentOutboxWorker(): Promise<void> {
  if (outboxTimer) return;

  const leaseExpiredAt = new Date(Date.now() - CLAIM_LEASE_MS);
  await prisma.outboxEvent.updateMany({
    where: { status: 'PROCESSING', updatedAt: { lte: leaseExpiredAt } },
    data: { status: 'PENDING' },
  });
  await publishOutboxBatch();

  outboxTimer = setInterval(() => {
    publishOutboxBatch().catch((err) =>
      logger.error({ err, event: 'outbox.worker_tick_failed' }, 'Payment outbox worker tick failed'),
    );
  }, POLL_INTERVAL_MS);

  logger.info({ intervalMs: POLL_INTERVAL_MS }, 'Payment outbox worker started');
}

export async function requeuePaymentOutbox(
  outboxId: string,
  actorId: string,
  reason: string,
): Promise<{ id: string; status: string; topic: string }> {
  const event = await prisma.outboxEvent.findUnique({ where: { id: outboxId } });
  if (!event) throw new Error('OUTBOX_NOT_FOUND');
  if (event.status !== 'FAILED') throw new Error('OUTBOX_NOT_FAILED');
  if (!reason.trim()) throw new Error('OUTBOX_REASON_REQUIRED');

  const parsed = validatePaymentOutboxPayload(event.topic, event.payload);
  if (!parsed.success) throw new Error('OUTBOX_PAYLOAD_INVALID');
  const order = await prisma.order.findUnique({ where: { id: parsed.data.order_id }, select: { status: true } });
  const expectedStatus = event.topic === TOPICS.PAYMENT_ORDER_COMPLETED ? 'COMPLETED' : 'REFUNDED';
  if (order?.status !== expectedStatus) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');

  const changed = await prisma.outboxEvent.updateMany({
    where: { id: outboxId, status: 'FAILED' },
    data: { status: 'PENDING', nextAttemptAt: new Date(), lastError: `Manual requeue by ${actorId}: ${reason.trim()}` },
  });
  if (changed.count !== 1) throw new Error('OUTBOX_NOT_FAILED');
  return { id: outboxId, status: 'PENDING', topic: event.topic };
}

export async function stopPaymentOutboxWorker(): Promise<void> {
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
  if (producerPromise) {
    const pendingProducer = producerPromise;
    producerPromise = null;
    try {
      const producer = await pendingProducer;
      await producer.disconnect();
    } catch {
      // Producer co the dang fail connect khi service shutdown.
    }
  }
}
