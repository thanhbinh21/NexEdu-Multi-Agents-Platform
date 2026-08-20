import {
  createProducer,
  publishEvent,
  TOPICS,
  type EnrollmentCreatedEvent,
  type CompletionDecidedEvent,
  type CertificateIssuedEvent,
  type QaQuestionCreatedEvent,
  type QaAnswerCreatedEvent,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import prisma from './prisma.js';
import type { Prisma } from '../generated/prisma/index.js';
import { correlationForOutboxEvent } from './event-lineage.js';

const MAX_ATTEMPTS = Number(process.env.OUTBOX_MAX_ATTEMPTS || 10);
const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 5_000);
const BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE || 20);

type LearningOutboxTx = Pick<typeof prisma, 'outboxEvent'>;

let outboxTimer: NodeJS.Timeout | null = null;
let isPublishing = false;
let producerPromise: ReturnType<typeof createProducer> | null = null;

function logProducerReconnectScheduled(reason: 'connect_failed' | 'publish_failed', err: unknown): void {
  logger.warn(
    { err, event: 'kafka.producer.reconnect_scheduled', reason },
    'Learning outbox Kafka producer reconnect scheduled',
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

export async function enqueueEnrollmentCreatedOutbox(
  tx: LearningOutboxTx,
  data: EnrollmentCreatedEvent,
  traceId?: string,
  causationId?: string,
): Promise<{ id: string; created: boolean }> {
  const dedupeKey = `learning.enrollment.created:${data.order_id}`;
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
      topic: TOPICS.ENROLLMENT_CREATED,
      eventKey: data.user_id,
      dedupeKey,
      payload: data as unknown as Prisma.InputJsonValue,
      traceId,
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
  const existing = await tx.outboxEvent.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  const outbox = await tx.outboxEvent.upsert({
    where: { dedupeKey },
    create: { topic, eventKey, dedupeKey, payload: data, traceId, causationId },
    update: {},
    select: { id: true },
  });
  return { id: outbox.id, created: true };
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
    data.enrollment_id,
    data as unknown as Prisma.InputJsonValue,
    traceId,
    data.completion_decision_id,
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

function getNextAttemptAt(retryCount: number): Date {
  const delayMs = Math.min(60_000, 5_000 * Math.max(1, 2 ** retryCount));
  return new Date(Date.now() + delayMs);
}

async function publishOutboxBatch(): Promise<void> {
  if (isPublishing) return;
  isPublishing = true;

  try {
    const events = await prisma.outboxEvent.findMany({
      where: {
        // FAILED van duoc thu lai voi backoff de broker outage dai khong can restart service.
        status: { in: ['PENDING', 'FAILED'] },
        nextAttemptAt: { lte: new Date() },
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    if (events.length === 0) return;

    const producer = await getProducer();
    for (const event of events) {
      const claimed = await prisma.outboxEvent.updateMany({
        where: { id: event.id, status: event.status },
        data: { status: 'PROCESSING' },
      });

      if (claimed.count !== 1) continue;

      let publishAttempted = false;
      try {
        publishAttempted = true;
        const options = {
          traceId: event.traceId || undefined,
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
          await publishEvent(producer, TOPICS.ENROLLMENT_CREATED, event.payload as unknown as EnrollmentCreatedEvent, options);
        } else if (event.topic === TOPICS.COMPLETION_DECIDED) {
          await publishEvent(producer, TOPICS.COMPLETION_DECIDED, event.payload as unknown as CompletionDecidedEvent, options);
        } else if (event.topic === TOPICS.CERTIFICATE_ISSUED) {
          await publishEvent(producer, TOPICS.CERTIFICATE_ISSUED, event.payload as unknown as CertificateIssuedEvent, options);
        } else if (event.topic === TOPICS.QA_QUESTION_CREATED) {
          await publishEvent(producer, TOPICS.QA_QUESTION_CREATED, event.payload as unknown as QaQuestionCreatedEvent, options);
        } else if (event.topic === TOPICS.QA_ANSWER_CREATED) {
          await publishEvent(producer, TOPICS.QA_ANSWER_CREATED, event.payload as unknown as QaAnswerCreatedEvent, options);
        } else {
          throw new Error(`Unsupported learning outbox topic: ${event.topic}`);
        }

        await prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
            lastError: null,
          },
        });
        logger.info({ event: 'outbox.published', outboxId: event.id, topic: event.topic }, 'Learning outbox event published');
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
        logger.error({ err, event: 'outbox.publish_failed', outboxId: event.id, topic: event.topic }, 'Learning outbox publish failed');
        if (publishAttempted) return;
      }
    }
  } finally {
    isPublishing = false;
  }
}

export function startLearningOutboxWorker(): void {
  if (outboxTimer) return;

  void prisma.outboxEvent.updateMany({
    where: { status: 'PROCESSING' },
    data: { status: 'PENDING' },
  });

  outboxTimer = setInterval(() => {
    publishOutboxBatch().catch((err) =>
      logger.error({ err, event: 'outbox.worker_tick_failed' }, 'Learning outbox worker tick failed'),
    );
  }, POLL_INTERVAL_MS);

  publishOutboxBatch().catch((err) =>
    logger.error({ err, event: 'outbox.worker_tick_failed' }, 'Learning outbox initial publish failed'),
  );
  logger.info({ intervalMs: POLL_INTERVAL_MS }, 'Learning outbox worker started');
}

export async function stopLearningOutboxWorker(): Promise<void> {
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
