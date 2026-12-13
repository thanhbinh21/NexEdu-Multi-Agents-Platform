import {
  createProducer,
  publishEvent,
  CertificateIssuedSchema,
  CompletionDecidedSchema,
  EnrollmentCreatedSchema,
  PathEnrolledSchema,
  type PathEnrolledEvent,
  QaAnswerCreatedSchema,
  QaFollowUpCreatedSchema,
  QaQuestionCreatedSchema,
  TOPICS,
  type EnrollmentCreatedEvent,
  type CompletionDecidedEvent,
  type CertificateIssuedEvent,
  type QaQuestionCreatedEvent,
  type QaAnswerCreatedEvent,
  type QaFollowUpCreatedEvent,
  type Producer,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { currentTraceParent, recordOwnerOutboxPublishFailure } from '@lms/nestjs-common';
import { refreshLearningOutboxMetrics } from '../observability/outbox-metrics.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { correlationForOutboxEvent } from './event-lineage.js';

const MAX_ATTEMPTS = 3;
const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE || 20);
const CLAIM_LEASE_MS = 60_000;
const TERMINAL_RETRY_AT = new Date('9999-12-31T00:00:00.000Z');

type LearningOutboxTx = Pick<PrismaClient, 'outboxEvent'>;

function validateLearningOutboxPayload(topic: string, payload: unknown) {
  const schema = topic === TOPICS.PATH_ENROLLED ? PathEnrolledSchema
    : topic === TOPICS.ENROLLMENT_CREATED
    ? EnrollmentCreatedSchema
    : topic === TOPICS.COMPLETION_DECIDED
      ? CompletionDecidedSchema
      : topic === TOPICS.CERTIFICATE_ISSUED
        ? CertificateIssuedSchema
        : topic === TOPICS.QA_QUESTION_CREATED
          ? QaQuestionCreatedSchema
          : topic === TOPICS.QA_ANSWER_CREATED
            ? QaAnswerCreatedSchema
            : topic === TOPICS.QA_FOLLOW_UP_CREATED ? QaFollowUpCreatedSchema : null;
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

function expectedOutboxIdentity(topic: string, data: any): { eventKey: string; dedupeKey: string } | null {
  if (topic === TOPICS.PATH_ENROLLED) {
    const key = data.order_id ?? JSON.stringify([data.user_id, data.creator_path_id, data.path_revision]);
    return { eventKey: data.user_id, dedupeKey: `${topic}:${key}` };
  }
  const identity = topic === TOPICS.ENROLLMENT_CREATED
    ? { eventKey: data.user_id, id: `${data.order_id}:${data.course_id}` }
    : topic === TOPICS.COMPLETION_DECIDED
      ? { eventKey: data.enrollment_id, id: data.decision_fingerprint }
      : topic === TOPICS.CERTIFICATE_ISSUED
        ? {
          eventKey: data.certificate_type === 'CREATOR_PATH'
            ? data.creator_path_enrollment_manifest_id
            : data.enrollment_id,
          id: data.certificate_number,
        }
        : topic === TOPICS.QA_QUESTION_CREATED
          ? { eventKey: data.recipient_user_id, id: data.question_id }
          : topic === TOPICS.QA_ANSWER_CREATED
            ? { eventKey: data.recipient_user_id, id: data.answer_id }
            : topic === TOPICS.QA_FOLLOW_UP_CREATED ? { eventKey: data.recipient_user_id, id: data.activity_id } : null;
  return identity ? { eventKey: identity.eventKey, dedupeKey: `${topic}:${identity.id}` } : null;
}

function identityMatches(event: { topic: string; eventKey: string | null; dedupeKey: string }, data: any): boolean {
  const expected = expectedOutboxIdentity(event.topic, data);
  if (event.topic === TOPICS.ENROLLMENT_CREATED) {
    const legacyDedupeKey = `${TOPICS.ENROLLMENT_CREATED}:${data.order_id}`;
    return Boolean(expected)
      && event.eventKey === expected!.eventKey
      && [expected!.dedupeKey, legacyDedupeKey].includes(event.dedupeKey);
  }
  return expected !== null && event.eventKey === expected.eventKey && event.dedupeKey === expected.dedupeKey;
}

let outboxTimer: NodeJS.Timeout | null = null;
let running: Promise<void> | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let stopping = false;
let producer: Producer | null = null;
let producerPromise: ReturnType<typeof createProducer> | null = null;

function logProducerReconnectScheduled(reason: 'connect_failed' | 'publish_failed'): void {
  logger.warn(
    { errorCode: reason === 'connect_failed' ? 'KAFKA_CONNECT_FAILED' : 'KAFKA_PUBLISH_FAILED', event: 'kafka.producer.reconnect_scheduled', reason },
    'Learning outbox Kafka producer reconnect scheduled',
  );
}

async function resetProducerAfterPublishFailure(): Promise<void> {
  const pendingProducer = producerPromise;
  logProducerReconnectScheduled('publish_failed');

  if (!pendingProducer) return;
  try {
    const activeProducer = await pendingProducer;
    await activeProducer.disconnect();
    if (producer === activeProducer) producer = null;
    if (producerPromise === pendingProducer) producerPromise = null;
  } catch {
    stopping = true;
    logger.error({ errorCode: 'KAFKA_PRODUCER_DISCONNECT_FAILED' }, 'Learning outbox producer shutdown failed');
  }
}

function getProducer() {
  if (!producerPromise) {
    producerPromise = createProducer().then((activeProducer) => {
      producer = activeProducer;
      return activeProducer;
    }).catch(() => {
      // Cho phep tick sau ket noi lai khi Kafka tam thoi unavailable.
      producerPromise = null;
      logProducerReconnectScheduled('connect_failed');
      throw new Error('KAFKA_CONNECT_FAILED');
    });
  }
  return producerPromise;
}

export async function enqueueEnrollmentCreatedOutbox(
  tx: LearningOutboxTx,
  data: EnrollmentCreatedEvent,
  traceId?: string,
  causationId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validateLearningOutboxPayload(TOPICS.ENROLLMENT_CREATED, data);
  if (!validation.success) throw new Error(`Invalid learning.enrollment.created payload: ${validation.reason}`);
  const dedupeKey = `learning.enrollment.created:${data.order_id}:${data.course_id}`;
  const existing = await tx.outboxEvent.findUnique({
    where: { dedupeKey },
    select: { id: true },
  });
  if (existing) {
    return { id: existing.id, created: false };
  }
  const legacy = await tx.outboxEvent.findUnique({
    where: { dedupeKey: `learning.enrollment.created:${data.order_id}` },
    select: { id: true, payload: true },
  });
  if (legacy && legacy.payload && typeof legacy.payload === 'object' && !Array.isArray(legacy.payload)
    && 'course_id' in legacy.payload && legacy.payload.course_id === data.course_id) {
    return { id: legacy.id, created: false };
  }

  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: {
      topic: TOPICS.ENROLLMENT_CREATED,
      eventKey: data.user_id,
      dedupeKey,
      payload: data as unknown as Prisma.InputJsonValue,
      traceId,
      traceparent: currentTraceParent(),
      causationId,
    },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

async function enqueueDomainOutbox(
  tx: LearningOutboxTx,
  topic: string,
  dedupeKey: string,
  eventKey: string,
  data: Prisma.InputJsonValue,
  traceId?: string,
  causationId?: string,
): Promise<{ id: string; created: boolean }> {
  const validation = validateLearningOutboxPayload(topic, data);
  if (!validation.success) throw new Error(`Invalid ${topic} payload: ${validation.reason}`);
  const expectedIdentity = expectedOutboxIdentity(topic, validation.data);
  if (!expectedIdentity || expectedIdentity.eventKey !== eventKey || expectedIdentity.dedupeKey !== dedupeKey) {
    throw new Error(`Invalid ${topic} outbox identity`);
  }
  const existing = await tx.outboxEvent.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: { topic, eventKey, dedupeKey, payload: data, traceId, traceparent: currentTraceParent(), causationId },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
}

export function enqueuePathEnrolledOutbox(
  tx: LearningOutboxTx, data: PathEnrolledEvent, traceId?: string, causationId?: string,
) {
  const { dedupeKey } = expectedOutboxIdentity(TOPICS.PATH_ENROLLED, data)!;
  return enqueueDomainOutbox(tx, TOPICS.PATH_ENROLLED, dedupeKey, data.user_id, data, traceId, causationId);
}

export function enqueueCompletionDecidedOutbox(
  tx: LearningOutboxTx,
  data: CompletionDecidedEvent,
  traceId?: string,
) {
  return enqueueDomainOutbox(
    tx,
    TOPICS.COMPLETION_DECIDED,
    `learning.completion.decided.v1:${data.decision_fingerprint}`,
    data.enrollment_id,
    data as unknown as Prisma.InputJsonValue,
    traceId,
  );
}

export function enqueueCertificateIssuedOutbox(
  tx: LearningOutboxTx,
  data: CertificateIssuedEvent,
  traceId?: string,
) {
  return enqueueDomainOutbox(
    tx,
    TOPICS.CERTIFICATE_ISSUED,
    `learning.certificate.issued.v1:${data.certificate_number}`,
    data.certificate_type === 'CREATOR_PATH'
      ? data.creator_path_enrollment_manifest_id
      : data.enrollment_id,
    data as unknown as Prisma.InputJsonValue,
    traceId,
    data.certificate_type === 'CREATOR_PATH'
      ? data.completion_evidence_hash
      : data.completion_decision_id,
  );
}

export function enqueueQaQuestionCreatedOutbox(
  tx: LearningOutboxTx,
  data: QaQuestionCreatedEvent,
  traceId?: string,
) {
  return enqueueDomainOutbox(
    tx,
    TOPICS.QA_QUESTION_CREATED,
    `learning.qa.question.created.v1:${data.question_id}`,
    data.recipient_user_id,
    data as unknown as Prisma.InputJsonValue,
    traceId,
  );
}

export function enqueueQaAnswerCreatedOutbox(
  tx: LearningOutboxTx,
  data: QaAnswerCreatedEvent,
  traceId?: string,
) {
  return enqueueDomainOutbox(
    tx,
    TOPICS.QA_ANSWER_CREATED,
    `learning.qa.answer.created.v1:${data.answer_id}`,
    data.recipient_user_id,
    data as unknown as Prisma.InputJsonValue,
    traceId,
  );
}

export function enqueueQaFollowUpCreatedOutbox(tx: LearningOutboxTx, data: QaFollowUpCreatedEvent, traceId?: string) {
  return enqueueDomainOutbox(tx, TOPICS.QA_FOLLOW_UP_CREATED, `${TOPICS.QA_FOLLOW_UP_CREATED}:${data.activity_id}`, data.recipient_user_id, data as unknown as Prisma.InputJsonValue, traceId);
}

function getNextAttemptAt(retryCount: number): Date {
  void retryCount;
  return new Date(Date.now() + 30_000);
}

async function publishOutboxBatch(prisma: PrismaService): Promise<void> {
  const leaseExpiredAt = new Date(Date.now() - CLAIM_LEASE_MS);
  await prisma.outboxEvent.updateMany({
    where: { status: 'PROCESSING', updatedAt: { lte: leaseExpiredAt } },
    data: { status: 'PENDING' },
  });
  try {
    await refreshLearningOutboxMetrics(prisma);
  } catch {
    logger.warn({ errorCode: 'OWNER_OUTBOX_METRICS_REFRESH_FAILED' }, 'Learning outbox metrics refresh failed');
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

    const validation = validateLearningOutboxPayload(event.topic, event.payload);
    const invalidIdentity = validation.success && !identityMatches(event, validation.data);
    if (!validation.success || !isUuid(event.id) || invalidIdentity) {
      await prisma.outboxEvent.update({
        where: { id: event.id, status: 'PROCESSING', updatedAt: claimTime },
        data: {
          updatedAt: claimTime,
          status: 'FAILED',
          retryCount: MAX_ATTEMPTS,
          nextAttemptAt: TERMINAL_RETRY_AT,
          lastError: 'INVALID_EVENT_PAYLOAD',
        },
      });
      logger.error({ errorCode: 'INVALID_EVENT_PAYLOAD', event: 'outbox.invalid_payload', outboxId: event.id, topic: event.topic }, 'Learning outbox event rejected before publish');
      continue;
    }

    let publishAttempted = false;
    let publishSucceeded = false;
    try {
      const activeProducer = await getProducer();
      const options = {
        traceId: event.traceId || undefined,
        traceParent: event.traceparent || undefined,
        key: event.eventKey || undefined,
        eventId: event.id,
        correlationId: correlationForOutboxEvent(
          event.topic,
          event.payload,
          event.eventKey || event.id,
        ),
        causationId: event.causationId || undefined,
      };
      if (event.topic === TOPICS.ENROLLMENT_CREATED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.ENROLLMENT_CREATED, validation.data as EnrollmentCreatedEvent, options);
      } else if (event.topic === TOPICS.PATH_ENROLLED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.PATH_ENROLLED, validation.data as PathEnrolledEvent, options);
      } else if (event.topic === TOPICS.COMPLETION_DECIDED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.COMPLETION_DECIDED, validation.data as CompletionDecidedEvent, options);
      } else if (event.topic === TOPICS.CERTIFICATE_ISSUED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.CERTIFICATE_ISSUED, validation.data as CertificateIssuedEvent, options);
      } else if (event.topic === TOPICS.QA_QUESTION_CREATED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.QA_QUESTION_CREATED, validation.data as QaQuestionCreatedEvent, options);
      } else if (event.topic === TOPICS.QA_ANSWER_CREATED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.QA_ANSWER_CREATED, validation.data as QaAnswerCreatedEvent, options);
      } else if (event.topic === TOPICS.QA_FOLLOW_UP_CREATED) {
        publishAttempted = true;
        await publishEvent(activeProducer, TOPICS.QA_FOLLOW_UP_CREATED, validation.data as QaFollowUpCreatedEvent, options);
      } else {
        throw new Error(`Unsupported learning outbox topic: ${event.topic}`);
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
      logger.info({ event: 'outbox.published', outboxId: event.id, topic: event.topic }, 'Learning outbox event published');
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2025') continue;
      if (publishAttempted && !publishSucceeded) recordOwnerOutboxPublishFailure();
      if (publishAttempted) await resetProducerAfterPublishFailure();
      const nextRetryCount = event.retryCount + 1;
      const retryLimitReached = nextRetryCount >= MAX_ATTEMPTS;
      await prisma.outboxEvent.update({
        where: { id: event.id, status: 'PROCESSING', updatedAt: claimTime },
        data: {
          updatedAt: claimTime,
          status: retryLimitReached ? 'FAILED' : 'PENDING',
          retryCount: nextRetryCount,
          nextAttemptAt: getNextAttemptAt(nextRetryCount),
          lastError: 'OUTBOX_PUBLISH_FAILED',
        },
      });
      logger.error({ errorCode: 'OUTBOX_PUBLISH_FAILED', event: 'outbox.publish_failed', outboxId: event.id, topic: event.topic }, 'Learning outbox publish failed');
      if (publishAttempted) return;
    }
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

export function startLearningOutboxWorker(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.reject(new Error('LEARNING_OUTBOX_STOPPING'));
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

    outboxTimer = setInterval(() => {
      runOutboxBatch(prisma).catch(() =>
        logger.error({ errorCode: 'OUTBOX_WORKER_TICK_FAILED', event: 'outbox.worker_tick_failed' }, 'Learning outbox worker tick failed'),
      );
    }, POLL_INTERVAL_MS);

    logger.info({ intervalMs: POLL_INTERVAL_MS }, 'Learning outbox worker started');
  })();
  startPromise = starting.catch((error) => {
    if (!stopping) startPromise = null;
    throw error;
  });
  return startPromise;
}

export function stopLearningOutboxWorker(): Promise<void> {
  if (stopPromise) return stopPromise;
  stopping = true;
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
  const starting = startPromise;
  stopPromise = (async () => {
    let startFailed = false;
    try {
      await starting;
    } catch {
      startFailed = true;
    }
    let batchFailed = false;
    try {
      await running;
    } catch {
      batchFailed = true;
    }

    let producerFailed = false;
    if (producerPromise) {
      const pendingProducer = producerPromise;
      try {
        const activeProducer = await pendingProducer;
        await activeProducer.disconnect();
        if (producer === activeProducer) producer = null;
        if (producerPromise === pendingProducer) producerPromise = null;
      } catch {
        producerFailed = true;
      }
    }
    if (startFailed || batchFailed || producerFailed) throw new Error('LEARNING_OUTBOX_SHUTDOWN_FAILED');
  })();
  return stopPromise;
}

export async function requeueLearningOutbox(
  prisma: PrismaService,
  outboxId: string,
  actorId: string,
  reason: string,
): Promise<{ id: string; status: string; topic: string }> {
  void actorId;
  const event = await prisma.outboxEvent.findUnique({ where: { id: outboxId } });
  if (!event) throw new Error('OUTBOX_NOT_FOUND');
  if (event.status !== 'FAILED') throw new Error('OUTBOX_NOT_FAILED');
  if (!reason.trim()) throw new Error('OUTBOX_REASON_REQUIRED');

  const validation = validateLearningOutboxPayload(event.topic, event.payload);
  if (!validation.success || !isUuid(event.id) || !identityMatches(event, validation.data)) {
    throw new Error('OUTBOX_PAYLOAD_INVALID');
  }

  const data = validation.data as Record<string, unknown>;
  let domainExists = false;
  if (event.topic === TOPICS.PATH_ENROLLED) {
    domainExists = Boolean(await prisma.creatorPathEnrollmentManifest.findFirst({
      where: { userId: String(data.user_id), pathId: String(data.creator_path_id),
        sourceOrderId: data.order_id ? String(data.order_id) : null, pathRevision: Number(data.path_revision) },
      select: { id: true },
    }));
  } else if (event.topic === TOPICS.ENROLLMENT_CREATED) {
    domainExists = Boolean(await prisma.enrollment.findUnique({ where: { orderId: String(data.order_id) }, select: { id: true } }));
  } else if (event.topic === TOPICS.COMPLETION_DECIDED) {
    domainExists = Boolean(await prisma.enrollment.findUnique({ where: { id: String(data.enrollment_id) }, select: { id: true } }));
  } else if (event.topic === TOPICS.CERTIFICATE_ISSUED) {
    domainExists = Boolean(await prisma.certificate.findUnique({ where: { certificateNumber: String(data.certificate_number) }, select: { id: true } }));
  } else if (event.topic === TOPICS.QA_QUESTION_CREATED) {
    domainExists = Boolean(await prisma.question.findUnique({ where: { id: String(data.question_id) }, select: { id: true } }));
  } else if (event.topic === TOPICS.QA_ANSWER_CREATED) {
    domainExists = Boolean(await prisma.answer.findUnique({ where: { id: String(data.answer_id) }, select: { id: true } }));
  }
  if (event.topic === TOPICS.QA_FOLLOW_UP_CREATED) domainExists = Boolean(await prisma.qaQuestionActivity.findUnique({ where: { id: String(data.activity_id) }, select: { id: true } }));
  if (!domainExists) throw new Error('OUTBOX_DOMAIN_PRECONDITION_FAILED');

  const changed = await prisma.outboxEvent.updateMany({
    where: { id: outboxId, status: 'FAILED' },
    data: { status: 'PENDING', nextAttemptAt: new Date(), lastError: 'MANUAL_REQUEUE' },
  });
  if (changed.count !== 1) throw new Error('OUTBOX_NOT_FAILED');
  return { id: outboxId, status: 'PENDING', topic: event.topic };
}
