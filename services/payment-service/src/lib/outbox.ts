import {
  createProducer,
  publishEvent,
  PaymentOrderCompletedSchema,
  CreatorPathOrderCompletedSchema,
  PaymentEarningAvailableSchema,
  PayoutRequestedSchema,
  PayoutStatusChangedSchema,
  TOPICS,
  type PaymentOrderCompletedEvent,
  type CreatorPathOrderCompletedEvent,
  type PaymentEarningAvailableEvent,
  type PayoutRequestedEvent,
  type PayoutStatusChangedEvent,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { hashEvidence, internalHeaders, recordOwnerOutboxPublishFailure } from '@lms/nestjs-common';
import { randomUUID } from 'node:crypto';
import { writeAuditLog } from './audit.js';
import { fetchWithTimeout } from './http.js';
import { refreshPaymentOutboxMetrics } from '../observability/outbox-metrics.js';
import { Prisma, type PrismaClient } from '../generated/prisma/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const MAX_ATTEMPTS = 3;
const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;
const TERMINAL_RETRY_AT = new Date('9999-12-31T00:00:00.000Z');
const PAYMENT_OUTBOX_PAYLOAD_TTL_ENV = 'PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT';
const PAYMENT_OUTBOX_PAYLOAD_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const PAYMENT_OUTBOX_PAYLOAD_TTL_INTERVAL_MS = 60 * 60 * 1_000;
const PAYMENT_OUTBOX_PAYLOAD_TTL_BATCH_SIZE = 500;

type PaymentOutboxTx = Pick<PrismaClient, 'outboxEvent'>;
type FinanceNotificationTopic = typeof TOPICS.PAYMENT_EARNING_AVAILABLE
  | typeof TOPICS.PAYOUT_REQUESTED
  | typeof TOPICS.PAYOUT_STATUS_CHANGED;
type FinanceNotificationEvent = PaymentEarningAvailableEvent | PayoutRequestedEvent | PayoutStatusChangedEvent;

const financeNotificationTopics = new Set<string>([
  TOPICS.PAYMENT_EARNING_AVAILABLE,
  TOPICS.PAYOUT_REQUESTED,
  TOPICS.PAYOUT_STATUS_CHANGED,
]);

export const OUTBOX_RECOVERY_REASON_CODES = [
  'BROKER_RECOVERED',
  'WORKER_RECOVERED',
  'CONFIG_FIXED',
  'OWNER_DEPENDENCY_RECOVERED',
  'OPS_VERIFIED_REQUEUE',
] as const;

export type OutboxRecoveryReasonCode = (typeof OUTBOX_RECOVERY_REASON_CODES)[number];

export class OutboxRecoveryError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'OutboxRecoveryError';
  }
}

export function expectedConsumersForTopic(topic: string): string[] {
  if (topic === TOPICS.PAYMENT_ORDER_COMPLETED || topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
    return ['learning-service.enrollment-creator', 'payment-service.earnings-writer', 'notification-service.events.v1'];
  }
  if (financeNotificationTopics.has(topic)) {
    return ['notification-service.events.v1'];
  }
  return [];
}

export function validatePaymentOutboxPayload(topic: string, payload: unknown) {
  const schema = topic === TOPICS.PAYMENT_ORDER_COMPLETED
    ? PaymentOrderCompletedSchema
    : topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED
      ? CreatorPathOrderCompletedSchema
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

export function getOutboxEventKey(topic: string, payload: Record<string, unknown>): string | null {
  if (topic === TOPICS.PAYMENT_ORDER_COMPLETED || topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
    return typeof payload.order_id === 'string' ? payload.order_id : null;
  }
  if (topic === TOPICS.PAYMENT_EARNING_AVAILABLE) {
    return typeof payload.earning_id === 'string' ? payload.earning_id : null;
  }
  if (financeNotificationTopics.has(topic)) return typeof payload.payout_id === 'string' ? payload.payout_id : null;
  return null;
}

export function getOutboxDedupeKey(topic: string, payload: Record<string, unknown>): string | null {
  const eventKey = getOutboxEventKey(topic, payload);
  if (!eventKey) return null;
  return topic === TOPICS.PAYOUT_STATUS_CHANGED && typeof payload.status === 'string'
    ? `${topic}:${eventKey}:${payload.status}`
    : `${topic}:${eventKey}`;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

let outboxTimer: NodeJS.Timeout | null = null;
let payloadTtlTimer: NodeJS.Timeout | null = null;
let payloadTtlRunning: Promise<void> | null = null;
let isPublishing = false;
let producerPromise: ReturnType<typeof createProducer> | null = null;
const pendingProducerDisconnects: Array<{
  producer: ReturnType<typeof createProducer>;
  disconnecting: Promise<void> | null;
}> = [];
let running: Promise<void> | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let stopping = false;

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
  database: PaymentOutboxTx,
  now = new Date(),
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

async function runPaymentOutboxPayloadTtlJob(prisma: PrismaService): Promise<void> {
  try {
    const prunedCount = await prunePublishedPaymentOutboxPayloads(prisma);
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

function startPaymentOutboxPayloadTtlJob(prisma: PrismaService): void {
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

  const run = () => {
    if (stopping || payloadTtlRunning) return;
    payloadTtlRunning = runPaymentOutboxPayloadTtlJob(prisma).finally(() => {
      payloadTtlRunning = null;
    });
  };
  run();
  payloadTtlTimer = setInterval(run, PAYMENT_OUTBOX_PAYLOAD_TTL_INTERVAL_MS);
  logger.info({ intervalMs: PAYMENT_OUTBOX_PAYLOAD_TTL_INTERVAL_MS, startAt: startAt.toISOString() }, 'Payment outbox payload retention job started');
}

function logProducerReconnectScheduled(reason: 'connect_failed' | 'publish_failed'): void {
  logger.warn(
    { errorCode: reason === 'connect_failed' ? 'KAFKA_CONNECT_FAILED' : 'KAFKA_PUBLISH_FAILED', event: 'kafka.producer.reconnect_scheduled', reason },
    'Payment outbox Kafka producer reconnect scheduled',
  );
}

function removePendingProducerDisconnect(pending: (typeof pendingProducerDisconnects)[number]): void {
  const index = pendingProducerDisconnects.indexOf(pending);
  if (index !== -1) pendingProducerDisconnects.splice(index, 1);
}

function disconnectAfterPublishFailure(pendingProducer: ReturnType<typeof createProducer>): void {
  const pending = { producer: pendingProducer, disconnecting: null as Promise<void> | null };
  pendingProducerDisconnects.push(pending);
  pending.disconnecting = pendingProducer.then(async (producer) => {
    try {
      await producer.disconnect();
      removePendingProducerDisconnect(pending);
    } catch {
      pending.disconnecting = null;
    }
  }, () => {
    removePendingProducerDisconnect(pending);
  });
}

function resetProducerAfterPublishFailure(): void {
  const pendingProducer = producerPromise;
  producerPromise = null;
  logProducerReconnectScheduled('publish_failed');

  if (pendingProducer) {
    disconnectAfterPublishFailure(pendingProducer);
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

async function publishOutboxBatch(prisma: PrismaService): Promise<void> {
  if (isPublishing) return;
  isPublishing = true;

  try {
    const leaseExpiredAt = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.outboxEvent.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lte: leaseExpiredAt } },
      data: { status: 'PENDING' },
    });
    try {
      await refreshPaymentOutboxMetrics(prisma);
    } catch {
      logger.warn({ errorCode: 'OWNER_OUTBOX_METRICS_REFRESH_FAILED' }, 'Payment outbox metrics refresh failed');
    }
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
      if (stopping) break;
      // Keep successive claims distinct even within the same clock millisecond.
      const claimTime = new Date(Math.max(Date.now(), event.updatedAt.getTime() + 1));
      const claimed = await prisma.outboxEvent.updateMany({
        where: { id: event.id, status: event.status, updatedAt: event.updatedAt },
        data: { status: 'PROCESSING', updatedAt: claimTime },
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
          where: { id: event.id, status: 'PROCESSING', updatedAt: claimTime },
          data: {
            updatedAt: claimTime,
            status: 'FAILED',
            retryCount: MAX_ATTEMPTS,
            failureVersion: { increment: 1 },
            nextAttemptAt: TERMINAL_RETRY_AT,
            lastError: 'INVALID_EVENT_PAYLOAD',
          },
        });
        logger.error({ errorCode: 'INVALID_EVENT_PAYLOAD', event: 'outbox.invalid_payload', outboxId: event.id, topic: event.topic }, 'Payment outbox event rejected before publish');
        continue;
      }

      let publishAttempted = false;
      let publishSucceeded = false;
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
            event.topic as FinanceNotificationTopic,
            validation.data as FinanceNotificationEvent,
            { traceId: event.traceId || undefined, key: event.eventKey || undefined, eventId: event.id },
          );
        }

        publishSucceeded = publishAttempted;
        await prisma.outboxEvent.update({
          where: { id: event.id, status: 'PROCESSING', updatedAt: claimTime },
          data: {
            updatedAt: claimTime,
            status: 'PUBLISHED',
            publishedAt: new Date(),
            lastError: null,
          },
        });
        logger.info({ event: 'outbox.published', outboxId: event.id, topic: event.topic }, 'Payment outbox event published');
      } catch (error) {
        if ((error as { code?: string })?.code === 'P2025') continue;
        if (publishAttempted && !publishSucceeded) recordOwnerOutboxPublishFailure();
        if (publishAttempted) {
          resetProducerAfterPublishFailure();
        }
        const nextRetryCount = event.retryCount + 1;
        const retryLimitReached = nextRetryCount >= MAX_ATTEMPTS;
        await prisma.outboxEvent.update({
          where: { id: event.id, status: 'PROCESSING', updatedAt: claimTime },
          data: {
            updatedAt: claimTime,
            status: retryLimitReached ? 'FAILED' : 'PENDING',
            retryCount: nextRetryCount,
            ...(retryLimitReached ? { failureVersion: { increment: 1 } } : {}),
            nextAttemptAt: retryLimitReached ? TERMINAL_RETRY_AT : getNextAttemptAt(nextRetryCount),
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

function runOutboxBatch(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.resolve();
  if (running) return running;
  const active = Promise.resolve().then(() => publishOutboxBatch(prisma)).finally(() => {
    if (running === active) running = null;
  });
  running = active;
  return active;
}

export function startPaymentOutboxWorker(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.reject(new Error('PAYMENT_OUTBOX_STOPPING'));
  if (outboxTimer) return Promise.resolve();
  if (startPromise) return startPromise;

  const starting = (async () => {
    const leaseExpiredAt = new Date(Date.now() - CLAIM_LEASE_MS);
    await prisma.outboxEvent.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lte: leaseExpiredAt } },
      data: { status: 'PENDING' },
    });
    if (stopping) return;
    await runOutboxBatch(prisma);
    if (stopping) return;

    startPaymentOutboxPayloadTtlJob(prisma);
    outboxTimer = setInterval(() => {
      runOutboxBatch(prisma).catch(() =>
        logger.error({ errorCode: 'OUTBOX_WORKER_TICK_FAILED', event: 'outbox.worker_tick_failed' }, 'Payment outbox worker tick failed'),
      );
    }, POLL_INTERVAL_MS);

    logger.info({ intervalMs: POLL_INTERVAL_MS }, 'Payment outbox worker started');
  })();
  startPromise = starting.catch((error) => {
    if (!stopping) startPromise = null;
    throw error;
  });
  return startPromise;
}

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');
const INTERNAL_HTTP_TIMEOUT_MS = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS) || 3_000;

async function precheckLearningEntitlementForOutbox(
  topic: string,
  orderId: string,
  traceId?: string,
): Promise<'MISSING' | 'ACTIVE' | 'REVOKED' | 'UNAVAILABLE'> {
  if (!process.env.INTERNAL_SERVICE_SECRET) return 'UNAVAILABLE';
  const endpoint = topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED
    ? `/internal/reconciliation/creator-path-orders?orderIds=${encodeURIComponent(orderId)}`
    : `/internal/reconciliation/enrollments?orderIds=${encodeURIComponent(orderId)}`;
  try {
    const response = await fetchWithTimeout(`${LEARNING_SERVICE_URL}${endpoint}`, {
      method: 'GET',
      headers: { ...internalHeaders('payment-service', traceId), Accept: 'application/json' },
    }, INTERNAL_HTTP_TIMEOUT_MS);
    if (!response.ok) return 'UNAVAILABLE';
    const body = await response.json() as { success?: unknown; data?: { items?: Array<Record<string, unknown>> } };
    if (body.success !== true || !Array.isArray(body.data?.items)) return 'UNAVAILABLE';
    const item = body.data.items.find((row) => row.orderId === orderId);
    if (!item) return 'MISSING';
    if (topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
      const sources = Array.isArray(item.entitlementSources) ? item.entitlementSources as Array<{ revokedAt?: string | null; enrollment?: { revokedAt?: string | null } }> : [];
      if (sources.some((s) => Boolean(s.revokedAt) || Boolean(s.enrollment?.revokedAt))) return 'REVOKED';
      return 'ACTIVE';
    }
    if (item.revokedAt) return 'REVOKED';
    return 'ACTIVE';
  } catch {
    return 'UNAVAILABLE';
  }
}

export interface RequeuePaymentOutboxCommandInput {
  outboxId: string;
  actorId: string;
  actorRole?: string;
  commandId: string;
  expectedFailureVersion: number;
  reasonCode: OutboxRecoveryReasonCode;
  reason: string;
  traceId?: string;
  skipLearningCheck?: boolean;
}

export interface OutboxRecoveryCommandReceipt {
  id: string;
  commandId: string;
  outboxId: string;
  topic: string;
  actorId: string;
  actorRole: string;
  expectedFailureVersion: number;
  resultingFailureVersion: number;
  requestHash: string;
  reasonCode: string;
  reason: string;
  outcome: string;
  previousStatus: string;
  resultingStatus: string;
  auditDelivered: boolean | null;
  traceId: string | null;
  createdAt: Date;
}

export async function requeuePaymentOutboxCommand(
  prisma: PrismaService,
  input: RequeuePaymentOutboxCommandInput,
): Promise<{ id: string; status: string; topic: string; failureVersion: number; duplicate: boolean; receipt: OutboxRecoveryCommandReceipt }> {
  const trimmedReason = input.reason.trim();
  if (!trimmedReason || trimmedReason.length < 10 || trimmedReason.length > 500) {
    throw new OutboxRecoveryError(400, 'OUTBOX_REASON_REQUIRED', 'Nhập lý do khôi phục từ 10 đến 500 ký tự.');
  }
  const actorRole = input.actorRole || 'ADMIN';
  const requestHash = hashEvidence({
    purpose: 'PAYMENT_OUTBOX_REQUEUE',
    actorId: input.actorId,
    outboxId: input.outboxId,
    expectedFailureVersion: input.expectedFailureVersion,
    reasonCode: input.reasonCode,
    reason: trimmedReason,
  });

  // Fast idempotency check before any cross-service HTTP or row lock.
  const priorFast = await prisma.outboxRecoveryCommand.findUnique({ where: { commandId: input.commandId } });
  if (priorFast) {
    if (priorFast.actorId !== input.actorId || priorFast.outboxId !== input.outboxId || priorFast.requestHash !== requestHash) {
      throw new OutboxRecoveryError(409, 'COMMAND_ID_CONFLICT', 'Mã lệnh đã được dùng cho nội dung khác. Hãy tải lại rồi tạo lệnh mới.');
    }
    return {
      id: priorFast.outboxId,
      status: priorFast.resultingStatus,
      topic: priorFast.topic,
      failureVersion: priorFast.resultingFailureVersion,
      duplicate: true,
      receipt: priorFast,
    };
  }

  // Pre-TX read for entitlement topics (never hold Payment DB row locks during HTTP calls).
  const candidate = await prisma.outboxEvent.findUnique({ where: { id: input.outboxId } });
  if (!candidate) {
    throw new OutboxRecoveryError(404, 'OUTBOX_NOT_FOUND', 'Không tìm thấy sự kiện Payment Outbox.');
  }
  const preParsed = validatePaymentOutboxPayload(candidate.topic, candidate.payload);
  const preEventKey = preParsed.success ? getOutboxEventKey(candidate.topic, preParsed.data as unknown as Record<string, unknown>) : null;
  if (!input.skipLearningCheck
    && candidate.status === 'FAILED'
    && candidate.failureVersion === input.expectedFailureVersion
    && candidate.payloadPrunedAt === null
    && preParsed.success
    && preEventKey
    && !financeNotificationTopics.has(candidate.topic)) {
    const entitlementState = await precheckLearningEntitlementForOutbox(candidate.topic, preEventKey, input.traceId);
    if (entitlementState === 'UNAVAILABLE') {
      throw new OutboxRecoveryError(503, 'LEARNING_OWNER_UNAVAILABLE', 'Chưa đọc được trạng thái quyền học từ Learning. Hãy thử lại sau.');
    }
    if (entitlementState === 'ACTIVE') {
      throw new OutboxRecoveryError(409, 'POSTCONDITION_ALREADY_SATISFIED', 'Quyền học cho đơn hàng này đã được cấp hoạt động. Không cần phát lại sự kiện.');
    }
    if (entitlementState === 'REVOKED') {
      throw new OutboxRecoveryError(409, 'ENTITLEMENT_REVOKED', 'Quyền học đang ở trạng thái thu hồi. Hãy chuyển bộ phận nghiệp vụ kiểm tra.');
    }
  }

  let txResult: { id: string; status: string; topic: string; failureVersion: number; duplicate: boolean; receipt: OutboxRecoveryCommandReceipt };
  try {
    txResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "outbox_events" WHERE id = ${input.outboxId} FOR UPDATE`;
      const prior = await tx.outboxRecoveryCommand.findUnique({ where: { commandId: input.commandId } });
      if (prior) {
        if (prior.actorId !== input.actorId || prior.outboxId !== input.outboxId || prior.requestHash !== requestHash) {
          throw new OutboxRecoveryError(409, 'COMMAND_ID_CONFLICT', 'Mã lệnh đã được dùng cho nội dung khác. Hãy tải lại rồi tạo lệnh mới.');
        }
        return {
          id: prior.outboxId,
          status: prior.resultingStatus,
          topic: prior.topic,
          failureVersion: prior.resultingFailureVersion,
          duplicate: true,
          receipt: prior,
        };
      }

      const event = await tx.outboxEvent.findUnique({ where: { id: input.outboxId } });
      if (!event) throw new OutboxRecoveryError(404, 'OUTBOX_NOT_FOUND', 'Không tìm thấy sự kiện Payment Outbox.');
      if (event.status !== 'FAILED') {
        throw new OutboxRecoveryError(409, 'OUTBOX_NOT_FAILED', 'Sự kiện không còn ở trạng thái FAILED. Hãy tải lại chi tiết.');
      }
      if (event.failureVersion !== input.expectedFailureVersion) {
        throw new OutboxRecoveryError(409, 'STALE_FAILURE_VERSION', 'Sự kiện đã bước sang lần lỗi mới. Hãy tải lại chi tiết trước khi thao tác.');
      }
      if (event.payloadPrunedAt !== null) {
        throw new OutboxRecoveryError(409, 'OUTBOX_PAYLOAD_PRUNED', 'Nội dung sự kiện đã được thu gọn theo chính sách lưu trữ. Không thể phát lại tự động.');
      }
      const parsed = validatePaymentOutboxPayload(event.topic, event.payload);
      if (!parsed.success || !isUuid(event.id)) {
        throw new OutboxRecoveryError(409, 'OUTBOX_PAYLOAD_INVALID', 'Nội dung sự kiện không hợp lệ. Cần đối soát kỹ thuật trước khi xử lý.');
      }
      const data = parsed.data as unknown as Record<string, unknown>;
      const expectedEventKey = getOutboxEventKey(event.topic, data);
      const expectedDedupeKey = getOutboxDedupeKey(event.topic, data);
      if (!expectedEventKey || !expectedDedupeKey || event.eventKey !== expectedEventKey || event.dedupeKey !== expectedDedupeKey) {
        throw new OutboxRecoveryError(409, 'OUTBOX_IDENTITY_MISMATCH', 'Khóa định danh sự kiện không khớp nội dung. Đã chặn phát lại.');
      }

      if (!financeNotificationTopics.has(event.topic)) {
        const order = await tx.order.findUnique({
          where: { id: expectedEventKey },
          select: { status: true, providerTransactionId: true },
        });
        if (order?.status !== 'COMPLETED' || !order.providerTransactionId) {
          throw new OutboxRecoveryError(409, 'OUTBOX_DOMAIN_PRECONDITION_FAILED', 'Đơn hàng chưa có đầy đủ xác nhận hoàn tất và biên nhận thanh toán.');
        }
        if (typeof tx.paymentReconciliationItem?.count === 'function') {
          const pendingRecon = await tx.paymentReconciliationItem.count({
            where: { orderId: expectedEventKey, status: 'PENDING' },
          });
          if (pendingRecon > 0) {
            throw new OutboxRecoveryError(409, 'PENDING_RECONCILIATION_CONFLICT', 'Đơn hàng đang có ngoại lệ thanh toán chờ đối soát. Hãy xử lý đối soát trước.');
          }
        }
      } else if (event.topic === TOPICS.PAYMENT_EARNING_AVAILABLE) {
        const earning = await tx.instructorEarning.findUnique({ where: { id: expectedEventKey }, select: { id: true } });
        if (!earning) {
          throw new OutboxRecoveryError(409, 'OUTBOX_DOMAIN_PRECONDITION_FAILED', 'Không tìm thấy dòng thu nhập tương ứng với sự kiện.');
        }
      } else {
        const payout = await tx.payout.findUnique({ where: { id: expectedEventKey }, select: { id: true } });
        if (!payout) {
          throw new OutboxRecoveryError(409, 'OUTBOX_DOMAIN_PRECONDITION_FAILED', 'Không tìm thấy yêu cầu rút tiền tương ứng với sự kiện.');
        }
        if (typeof tx.payoutAttempt?.count === 'function') {
          const unknownAttempts = await tx.payoutAttempt.count({
            where: { payoutId: expectedEventKey, status: 'UNKNOWN' },
          });
          if (unknownAttempts > 0) {
            throw new OutboxRecoveryError(409, 'PAYOUT_UNKNOWN_ATTEMPT_BLOCKED', 'Yêu cầu rút tiền đang có lượt chuyển bất định (UNKNOWN). Không phát lại thông báo lúc này.');
          }
        }
      }

      const changed = await tx.outboxEvent.updateMany({
        where: { id: event.id, status: 'FAILED', failureVersion: input.expectedFailureVersion },
        data: { status: 'PENDING', retryCount: 0, nextAttemptAt: new Date(), lastError: 'MANUAL_REQUEUE' },
      });
      if (changed.count !== 1) {
        throw new OutboxRecoveryError(409, 'OUTBOX_CAS_CONFLICT', 'Trạng thái sự kiện vừa được cập nhật bởi quản trị viên khác. Hãy tải lại chi tiết.');
      }

      const receipt = await tx.outboxRecoveryCommand.create({
        data: {
          commandId: input.commandId,
          outboxId: event.id,
          topic: event.topic,
          actorId: input.actorId,
          actorRole,
          expectedFailureVersion: input.expectedFailureVersion,
          resultingFailureVersion: input.expectedFailureVersion,
          requestHash,
          reasonCode: input.reasonCode,
          reason: trimmedReason,
          outcome: 'ACCEPTED',
          previousStatus: 'FAILED',
          resultingStatus: 'PENDING',
          auditDelivered: null,
          traceId: input.traceId ?? event.traceId ?? null,
        },
      });
      return {
        id: event.id,
        status: 'PENDING',
        topic: event.topic,
        failureVersion: input.expectedFailureVersion,
        duplicate: false,
        receipt,
      };
    }, { timeout: 15_000 });
  } catch (error) {
    if (error instanceof OutboxRecoveryError) throw error;
    if ((error as { code?: string })?.code === 'P2002') {
      throw new OutboxRecoveryError(409, 'OUTBOX_RECOVERY_CONFLICT', 'Đã có lệnh khôi phục được ghi nhận cho lần lỗi này. Hãy tải lại chi tiết.');
    }
    throw error;
  }

  if (!txResult.duplicate) {
    const delivered = await writeAuditLog({
      actorId: input.actorId,
      actorRole,
      action: 'PAYMENT_OUTBOX_REQUEUED',
      resourceType: 'PAYMENT_OUTBOX',
      resourceId: txResult.id,
      targetLabel: txResult.topic,
      payload: {
        commandId: input.commandId,
        expectedFailureVersion: input.expectedFailureVersion,
        reasonCode: input.reasonCode,
        reasonProvided: true,
      },
      traceId: input.traceId,
    }).catch(() => false);
    if (typeof prisma.outboxRecoveryCommand?.update === 'function') {
      await prisma.outboxRecoveryCommand.update({
        where: { id: txResult.receipt.id },
        data: { auditDelivered: delivered },
      }).catch(() => undefined);
    }
    txResult = { ...txResult, receipt: { ...txResult.receipt, auditDelivered: delivered } };
  }

  return txResult;
}

export async function requeuePaymentOutbox(
  prisma: PrismaService,
  outboxId: string,
  actorId: string,
  reason: string,
): Promise<{ id: string; status: string; topic: string }> {
  const existing = await prisma.outboxEvent.findUnique({ where: { id: outboxId } });
  if (!existing) throw new Error('OUTBOX_NOT_FOUND');
  if (existing.status !== 'FAILED') throw new Error('OUTBOX_NOT_FAILED');
  if (!reason.trim()) throw new Error('OUTBOX_REASON_REQUIRED');

  const parsed = validatePaymentOutboxPayload(existing.topic, existing.payload);
  if (!parsed.success) throw new Error('OUTBOX_PAYLOAD_INVALID');
  const data = parsed.data as unknown as Record<string, unknown>;
  if (!financeNotificationTopics.has(existing.topic)) {
    const orderId = getOutboxEventKey(existing.topic, data);
    if (!orderId) throw new Error('OUTBOX_PAYLOAD_INVALID');
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
    if (order?.status !== 'COMPLETED') throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');
  } else if (existing.topic === TOPICS.PAYMENT_EARNING_AVAILABLE) {
    const earningId = getOutboxEventKey(existing.topic, data);
    const earning = earningId ? await prisma.instructorEarning.findUnique({ where: { id: earningId }, select: { id: true } }) : null;
    if (!earning) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');
  } else {
    const payoutId = getOutboxEventKey(existing.topic, data);
    const payout = payoutId ? await prisma.payout.findUnique({ where: { id: payoutId }, select: { id: true } }) : null;
    if (!payout) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');
  }

  if (typeof (prisma as { $transaction?: unknown }).$transaction === 'function'
    && typeof prisma.outboxRecoveryCommand?.create === 'function') {
    const res = await requeuePaymentOutboxCommand(prisma, {
      outboxId,
      actorId,
      actorRole: 'INTERNAL',
      commandId: randomUUID(),
      expectedFailureVersion: existing.failureVersion,
      reasonCode: 'OPS_VERIFIED_REQUEUE',
      reason: reason.trim().length >= 10 ? reason.trim() : `${reason.trim()} (internal)`,
      skipLearningCheck: true,
    });
    return { id: res.id, status: res.status, topic: res.topic };
  }

  const changed = await prisma.outboxEvent.updateMany({
    where: { id: outboxId, status: 'FAILED' },
    data: { status: 'PENDING', retryCount: 0, nextAttemptAt: new Date(), lastError: 'MANUAL_REQUEUE' },
  });
  if (changed.count !== 1) throw new Error('OUTBOX_NOT_FAILED');
  return { id: outboxId, status: 'PENDING', topic: existing.topic };
}

export function stopPaymentOutboxWorker(): Promise<void> {
  if (stopPromise) return stopPromise;
  stopping = true;
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
  if (payloadTtlTimer) {
    clearInterval(payloadTtlTimer);
    payloadTtlTimer = null;
  }

  const starting = startPromise;
  const stopped = (async () => {
    await starting?.catch(() => undefined);
    await running?.catch(() => undefined);
    await payloadTtlRunning;
    for (const pending of [...pendingProducerDisconnects]) {
      await pending.disconnecting;
      if (!pendingProducerDisconnects.includes(pending)) continue;
      const producer = await pending.producer;
      await producer.disconnect();
      removePendingProducerDisconnect(pending);
    }
    const pendingProducer = producerPromise;
    if (pendingProducer) {
      const producer = await pendingProducer;
      await producer.disconnect();
      if (producerPromise === pendingProducer) producerPromise = null;
    }
  })();
  stopPromise = stopped.then(() => {
    startPromise = null;
    stopping = false;
    stopPromise = null;
  }).catch((error) => {
    stopPromise = null;
    throw new Error('PAYMENT_OUTBOX_SHUTDOWN_FAILED', { cause: error });
  });
  return stopPromise;
}
