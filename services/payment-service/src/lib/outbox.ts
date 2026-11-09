import {
  createProducer,
  publishEvent,
  PaymentOrderCompletedSchema,
  PaymentOrderRefundedSchema,
  CreatorPathOrderCompletedSchema,
  CreatorPathOrderRefundedSchema,
  PaymentEarningHeldSchema,
  PaymentEarningAvailableSchema,
  PayoutRequestedSchema,
  PayoutStatusChangedSchema,
  TOPICS,
  type PaymentOrderCompletedEvent,
  type PaymentOrderRefundedEvent,
  type CreatorPathOrderCompletedEvent,
  type CreatorPathOrderRefundedEvent,
  type PaymentEarningHeldEvent,
  type PaymentEarningAvailableEvent,
  type PayoutRequestedEvent,
  type PayoutStatusChangedEvent,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import prisma from './prisma.js';
import { Prisma } from '../generated/prisma/index.js';

const MAX_ATTEMPTS = 3;
const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;
const TERMINAL_RETRY_AT = new Date('9999-12-31T00:00:00.000Z');
const PAYMENT_OUTBOX_PAYLOAD_TTL_ENV = 'PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT';
const PAYMENT_OUTBOX_PAYLOAD_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const PAYMENT_OUTBOX_PAYLOAD_TTL_INTERVAL_MS = 60 * 60 * 1_000;
const PAYMENT_OUTBOX_PAYLOAD_TTL_BATCH_SIZE = 500;

type PaymentOutboxTx = Pick<typeof prisma, 'outboxEvent'>;
type FinanceNotificationTopic = typeof TOPICS.PAYMENT_EARNING_HELD
  | typeof TOPICS.PAYMENT_EARNING_AVAILABLE
  | typeof TOPICS.PAYOUT_REQUESTED
  | typeof TOPICS.PAYOUT_STATUS_CHANGED;
type FinanceNotificationEvent = PaymentEarningHeldEvent | PaymentEarningAvailableEvent | PayoutRequestedEvent | PayoutStatusChangedEvent;

const financeNotificationTopics = new Set<string>([
  TOPICS.PAYMENT_EARNING_HELD,
  TOPICS.PAYMENT_EARNING_AVAILABLE,
  TOPICS.PAYOUT_REQUESTED,
  TOPICS.PAYOUT_STATUS_CHANGED,
]);

function validatePaymentOutboxPayload(topic: string, payload: unknown) {
  const schema = topic === TOPICS.PAYMENT_ORDER_COMPLETED
    ? PaymentOrderCompletedSchema
    : topic === TOPICS.PAYMENT_ORDER_REFUNDED
      ? PaymentOrderRefundedSchema
      : topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED
        ? CreatorPathOrderCompletedSchema
      : topic === TOPICS.CREATOR_PATH_ORDER_REFUNDED
        ? CreatorPathOrderRefundedSchema
        : topic === TOPICS.PAYMENT_EARNING_HELD
          ? PaymentEarningHeldSchema
          : topic === TOPICS.PAYMENT_EARNING_AVAILABLE
            ? PaymentEarningAvailableSchema
            : topic === TOPICS.PAYOUT_REQUESTED
              ? PayoutRequestedSchema
              : topic === TOPICS.PAYOUT_STATUS_CHANGED
                ? PayoutStatusChangedSchema
                : null;
  if (!schema) return { success: false as const, reason: `unsupported topic ${topic}` };
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const reason = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    return { success: false as const, reason };
  }
  return { success: true as const, data: parsed.data };
}

function getOutboxEventKey(topic: string, payload: Record<string, unknown>): string | null {
  if (topic === TOPICS.PAYMENT_ORDER_COMPLETED || topic === TOPICS.PAYMENT_ORDER_REFUNDED
    || topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED || topic === TOPICS.CREATOR_PATH_ORDER_REFUNDED) {
    return typeof payload.order_id === 'string' ? payload.order_id : null;
  }
  if (topic === TOPICS.PAYMENT_EARNING_HELD || topic === TOPICS.PAYMENT_EARNING_AVAILABLE) {
    return typeof payload.earning_id === 'string' ? payload.earning_id : null;
  }
  if (financeNotificationTopics.has(topic)) return typeof payload.payout_id === 'string' ? payload.payout_id : null;
  return null;
}

function getOutboxDedupeKey(topic: string, payload: Record<string, unknown>): string | null {
  const eventKey = getOutboxEventKey(topic, payload);
  if (!eventKey) return null;
  return topic === TOPICS.PAYOUT_STATUS_CHANGED && typeof payload.status === 'string'
    ? `${topic}:${eventKey}:${payload.status}`
    : `${topic}:${eventKey}`;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

let outboxTimer: NodeJS.Timeout | null = null;
let payloadTtlTimer: NodeJS.Timeout | null = null;
let isPublishing = false;
let producerPromise: ReturnType<typeof createProducer> | null = null;

function getPaymentOutboxPayloadTtlStartAt(): Date | null {
  const value = process.env[PAYMENT_OUTBOX_PAYLOAD_TTL_ENV];
  if (!value) return null;

  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!match) return null;

  const startAt = new Date(value);
  const expectedIso = `${match[1]}.${(match[2] ?? '').padEnd(3, '0')}Z`;
  if (!Number.isFinite(startAt.getTime()) || startAt.toISOString() !== expectedIso) return null;
  return startAt;
}

export async function prunePublishedPaymentOutboxPayloads(
  now = new Date(),
  database: Pick<typeof prisma, 'outboxEvent'> = prisma,
): Promise<number> {
  const startAt = getPaymentOutboxPayloadTtlStartAt();
  if (!startAt) return 0;

  const cutoff = new Date(now.getTime() - PAYMENT_OUTBOX_PAYLOAD_TTL_MS);
  const eligible = {
    status: 'PUBLISHED' as const,
    payloadPrunedAt: null,
    publishedAt: { gte: startAt, lte: cutoff },
  };
  const events = await database.outboxEvent.findMany({
    where: eligible,
    orderBy: { publishedAt: 'asc' },
    take: PAYMENT_OUTBOX_PAYLOAD_TTL_BATCH_SIZE,
    select: { id: true },
  });
  if (events.length === 0) return 0;

  const changed = await database.outboxEvent.updateMany({
    where: { ...eligible, id: { in: events.map((event) => event.id) } },
    data: { payload: Prisma.JsonNull, payloadPrunedAt: now },
  });
  return changed.count;
}

async function runPaymentOutboxPayloadTtlJob(): Promise<void> {
  try {
    const prunedCount = await prunePublishedPaymentOutboxPayloads();
    if (prunedCount > 0) {
      logger.info({ event: 'outbox.payloads_pruned', count: prunedCount }, 'Published Payment outbox payloads pruned');
    }
  } catch {
    logger.error(
      { errorCode: 'OUTBOX_PAYLOAD_TTL_FAILED', event: 'outbox.payload_ttl_failed' },
      'Payment outbox payload retention job failed',
    );
  }
}

function startPaymentOutboxPayloadTtlJob(): void {
  if (payloadTtlTimer) return;

  const startAt = getPaymentOutboxPayloadTtlStartAt();
  if (!startAt) {
    if (process.env[PAYMENT_OUTBOX_PAYLOAD_TTL_ENV]) {
      logger.warn(
        { errorCode: 'OUTBOX_PAYLOAD_TTL_CONFIG_INVALID' },
        'Payment outbox payload retention job is disabled because its activation timestamp is invalid',
      );
    }
    return;
  }

  void runPaymentOutboxPayloadTtlJob();
  payloadTtlTimer = setInterval(() => void runPaymentOutboxPayloadTtlJob(), PAYMENT_OUTBOX_PAYLOAD_TTL_INTERVAL_MS);
  logger.info({ intervalMs: PAYMENT_OUTBOX_PAYLOAD_TTL_INTERVAL_MS, startAt: startAt.toISOString() }, 'Payment outbox payload retention job started');
}

function logProducerReconnectScheduled(reason: 'connect_failed' | 'publish_failed'): void {
  logger.warn(
    { errorCode: reason === 'connect_failed' ? 'KAFKA_CONNECT_FAILED' : 'KAFKA_PUBLISH_FAILED', event: 'kafka.producer.reconnect_scheduled', reason },
    'Payment outbox Kafka producer reconnect scheduled',
  );
}

function resetProducerAfterPublishFailure(): void {
  const pendingProducer = producerPromise;
  producerPromise = null;
  logProducerReconnectScheduled('publish_failed');

  if (pendingProducer) {
    void pendingProducer
      .then((producer) => producer.disconnect())
      .catch(() => undefined);
  }
}

function getProducer() {
  if (!producerPromise) {
    producerPromise = createProducer().catch(() => {
      // Cho phep tick sau ket noi lai khi Kafka tam thoi unavailable.
      producerPromise = null;
      logProducerReconnectScheduled('connect_failed');
      throw new Error('KAFKA_CONNECT_FAILED');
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

export async function enqueueFinanceNotificationOutbox(
  tx: PaymentOutboxTx,
  topic: FinanceNotificationTopic,
  data: FinanceNotificationEvent,
  traceId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validatePaymentOutboxPayload(topic, data);
  if (!validation.success) throw new Error('INVALID_EVENT_PAYLOAD');
  const payload = validation.data as unknown as Record<string, unknown>;
  const eventKey = getOutboxEventKey(topic, payload);
  const dedupeKey = getOutboxDedupeKey(topic, payload);
  if (!eventKey || !dedupeKey) throw new Error('INVALID_EVENT_PAYLOAD');
  const existing = await tx.outboxEvent.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: {
      topic,
      eventKey,
      dedupeKey,
      payload: payload as Prisma.InputJsonValue,
      traceId,
    },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

function getNextAttemptAt(retryCount: number): Date {
  void retryCount;
  return new Date(Date.now() + 30_000);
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
      const eventData = validation.success ? validation.data as unknown as Record<string, unknown> : null;
      const expectedEventKey = eventData ? getOutboxEventKey(event.topic, eventData) : null;
      const expectedDedupeKey = eventData ? getOutboxDedupeKey(event.topic, eventData) : null;
      const invalidIdentity = validation.success
        && (event.eventKey !== expectedEventKey || event.dedupeKey !== expectedDedupeKey);
      if (!validation.success || !isUuid(event.id) || invalidIdentity) {
        await prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: 'FAILED',
            retryCount: MAX_ATTEMPTS,
            nextAttemptAt: TERMINAL_RETRY_AT,
            lastError: 'INVALID_EVENT_PAYLOAD',
          },
        });
        logger.error({ errorCode: 'INVALID_EVENT_PAYLOAD', event: 'outbox.invalid_payload', outboxId: event.id, topic: event.topic }, 'Payment outbox event rejected before publish');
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
        } else if (event.topic === TOPICS.CREATOR_PATH_ORDER_REFUNDED) {
          await publishEvent(
            producer,
            TOPICS.CREATOR_PATH_ORDER_REFUNDED,
            validation.data as CreatorPathOrderRefundedEvent,
            { traceId: event.traceId || undefined, key: event.eventKey || undefined, eventId: event.id },
          );
        } else {
          await publishEvent(
            producer,
            event.topic as FinanceNotificationTopic,
            validation.data as FinanceNotificationEvent,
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
      } catch {
        if (publishAttempted) {
          resetProducerAfterPublishFailure();
        }
        const nextRetryCount = event.retryCount + 1;
        const retryLimitReached = nextRetryCount >= MAX_ATTEMPTS;
        await prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: retryLimitReached ? 'FAILED' : 'PENDING',
            retryCount: nextRetryCount,
            nextAttemptAt: getNextAttemptAt(nextRetryCount),
            lastError: 'OUTBOX_PUBLISH_FAILED',
          },
        });
        logger.error({ errorCode: 'OUTBOX_PUBLISH_FAILED', event: 'outbox.publish_failed', outboxId: event.id, topic: event.topic }, 'Payment outbox publish failed');
        if (publishAttempted) return;
      }
    }
  } finally {
    isPublishing = false;
  }
}

export async function startPaymentOutboxWorker(): Promise<void> {
  if (outboxTimer) return;

  startPaymentOutboxPayloadTtlJob();

  const leaseExpiredAt = new Date(Date.now() - CLAIM_LEASE_MS);
  await prisma.outboxEvent.updateMany({
    where: { status: 'PROCESSING', updatedAt: { lte: leaseExpiredAt } },
    data: { status: 'PENDING' },
  });
  await publishOutboxBatch();

  outboxTimer = setInterval(() => {
    publishOutboxBatch().catch(() =>
      logger.error({ errorCode: 'OUTBOX_WORKER_TICK_FAILED', event: 'outbox.worker_tick_failed' }, 'Payment outbox worker tick failed'),
    );
  }, POLL_INTERVAL_MS);

  logger.info({ intervalMs: POLL_INTERVAL_MS }, 'Payment outbox worker started');
}

export async function requeuePaymentOutbox(
  outboxId: string,
  actorId: string,
  reason: string,
): Promise<{ id: string; status: string; topic: string }> {
  void actorId;
  const event = await prisma.outboxEvent.findUnique({ where: { id: outboxId } });
  if (!event) throw new Error('OUTBOX_NOT_FOUND');
  if (event.status !== 'FAILED') throw new Error('OUTBOX_NOT_FAILED');
  if (!reason.trim()) throw new Error('OUTBOX_REASON_REQUIRED');

  const parsed = validatePaymentOutboxPayload(event.topic, event.payload);
  if (!parsed.success) throw new Error('OUTBOX_PAYLOAD_INVALID');
  const data = parsed.data as unknown as Record<string, unknown>;
  if (!financeNotificationTopics.has(event.topic)) {
    const orderId = getOutboxEventKey(event.topic, data);
    if (!orderId) throw new Error('OUTBOX_PAYLOAD_INVALID');
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
    const isCompletedEvent = event.topic === TOPICS.PAYMENT_ORDER_COMPLETED || event.topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED;
    const expectedStatus = isCompletedEvent ? 'COMPLETED' : 'REFUNDED';
    if (order?.status !== expectedStatus) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');
  } else if (event.topic === TOPICS.PAYMENT_EARNING_HELD || event.topic === TOPICS.PAYMENT_EARNING_AVAILABLE) {
    const earningId = getOutboxEventKey(event.topic, data);
    const earning = earningId ? await prisma.instructorEarning.findUnique({ where: { id: earningId }, select: { id: true } }) : null;
    if (!earning) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');
  } else {
    const payoutId = getOutboxEventKey(event.topic, data);
    const payout = payoutId ? await prisma.payout.findUnique({ where: { id: payoutId }, select: { id: true } }) : null;
    if (!payout) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');
  }

  const changed = await prisma.outboxEvent.updateMany({
    where: { id: outboxId, status: 'FAILED' },
    data: { status: 'PENDING', nextAttemptAt: new Date(), lastError: 'MANUAL_REQUEUE' },
  });
  if (changed.count !== 1) throw new Error('OUTBOX_NOT_FAILED');
  return { id: outboxId, status: 'PENDING', topic: event.topic };
}

export async function stopPaymentOutboxWorker(): Promise<void> {
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
  if (payloadTtlTimer) {
    clearInterval(payloadTtlTimer);
    payloadTtlTimer = null;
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
