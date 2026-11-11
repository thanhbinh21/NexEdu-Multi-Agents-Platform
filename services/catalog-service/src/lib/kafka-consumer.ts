import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  TOPICS,
  KafkaEventEnvelopeSchema,
  ENROLLMENT_CREATED_RETRY,
  type EnrollmentCreatedEvent,
  type KafkaTopic,
  type Consumer,
  type Producer,
  validateKafkaEvent,
  EnrollmentCreatedSchema,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../generated/prisma/index.js';

/**
 * Course-service Kafka consumers (Phase 4 cleanup / ADR-003).
 *
 * Flow:
 *  - `learning.enrollment.created` -> tang enrollmentCount (idempotent theo order_id)
 *
 * DLQ Ownership:
 *  - Theo ADR-003, learning-service la primary DLQ owner.
 *  - Course-service khi that bai sau toan bo retry chain se duoc consumeTopicRoutes
 *    publish sang `system.dead-letter` (Kafka), khong duplicate persist vao local DB.
 */

const HANDLER_GROUP = 'course-service.enrollment-count';

let consumer: Consumer | null = null;
let producer: Producer | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let stopping = false;
let drainPromise: Promise<void> | null = null;
const enrollmentTopics: KafkaTopic[] = [TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED_RETRY_5S,
  TOPICS.ENROLLMENT_CREATED_RETRY_30S, TOPICS.ENROLLMENT_CREATED_RETRY_30S_2, TOPICS.ENROLLMENT_CREATED_RETRY_1M];

export function stopAcceptingKafkaWork(): void {
  stopping = true;
  try {
    consumer?.pause(enrollmentTopics.map((topic) => ({ topic })));
  } catch { /* Startup may not have initialized the group; drain waits then stops it. */ }
}

export function drainKafkaConsumers(): Promise<void> {
  stopAcceptingKafkaWork();
  return drainPromise ??= (async () => {
    await startPromise;
    await consumer?.stop();
  })();
}

async function handleEnrollmentCreatedEvent(
  prisma: PrismaClient,
  event: { data: EnrollmentCreatedEvent; trace_id: string },
): Promise<void> {
  const validated = validateKafkaEvent(
    EnrollmentCreatedSchema,
    event.data,
    'learning.enrollment.created',
    logger,
  );
  if (!validated) throw new Error('Invalid learning.enrollment.created payload');

  const { order_id, user_id, course_id, course_version_id } = validated;
  logger.info(
    { orderId: order_id, userId: user_id, courseId: course_id, traceId: event.trace_id },
    '[course-service] Consuming learning.enrollment.created',
  );

  try {
    await prisma.$transaction([
      prisma.enrollmentSignal.create({
        data: {
          orderId: order_id,
          userId: user_id,
          courseId: course_id,
          courseVersionId: course_version_id,
        },
      }),
      prisma.course.update({
        where: { id: course_id },
        data: { enrollmentCount: { increment: 1 } },
      }),
    ]);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      logger.info({ orderId: order_id }, '[course-service] Enrollment signal already applied — skip');
      return;
    }
    throw err;
  }
}

export async function replayEnrollmentCreatedEvent(prisma: PrismaClient, payload: unknown): Promise<void> {
  const parsed = KafkaEventEnvelopeSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event_type !== TOPICS.ENROLLMENT_CREATED) {
    throw new Error('Invalid learning.enrollment.created event envelope');
  }
  const event = parsed.data;
  const data = EnrollmentCreatedSchema.safeParse(event.data);
  if (!data.success) throw new Error('Invalid learning.enrollment.created payload');
  await handleEnrollmentCreatedEvent(prisma, { data: data.data, trace_id: event.trace_id });
}

async function disconnectKafkaResources(activeConsumer: Consumer | null, activeProducer: Producer | null): Promise<{
  consumer: Consumer | null;
  producer: Producer | null;
}> {
  let failedConsumer: Consumer | null = null;
  let failedProducer: Producer | null = null;
  try {
    await activeConsumer?.disconnect();
  } catch {
    failedConsumer = activeConsumer;
  }
  try {
    await activeProducer?.disconnect();
  } catch {
    failedProducer = activeProducer;
  }
  if (failedConsumer || failedProducer) {
    logger.error({ errorCode: 'KAFKA_CLIENT_DISCONNECT_FAILED', traceId: randomUUID() }, 'Catalog Kafka client disconnect failed');
  }
  return { consumer: failedConsumer, producer: failedProducer };
}

export function startKafkaConsumers(prisma: PrismaClient): Promise<void> {
  if (stopping) return Promise.reject(new Error('KAFKA_CONSUMER_STOPPING'));
  if (startPromise) return startPromise;
  startPromise = (async () => {
    let nextProducer: Producer | null = null;
    let nextConsumer: Consumer | null = null;
    try {
      nextProducer = await createProducer();
      if (stopping) {
        producer = nextProducer;
        return;
      }
      nextConsumer = await createConsumer(HANDLER_GROUP);
      if (stopping) {
        consumer = nextConsumer;
        producer = nextProducer;
        return;
      }
      producer = nextProducer;
      consumer = nextConsumer;

      const topics = enrollmentTopics;

      await consumeTopicRoutes(nextConsumer, nextProducer, {
        routes: topics.map((topic) => ({
          topic,
          consumerId: HANDLER_GROUP,
          schema: EnrollmentCreatedSchema,
          retry: ENROLLMENT_CREATED_RETRY,
          handler: (event) => handleEnrollmentCreatedEvent(prisma, event),
          onError: () => logger.error({ errorCode: 'KAFKA_CONSUMER_HANDLER_FAILED', topic }, '[course-service] Enrollment signal consumer failed'),
        })),
        partitionsConsumedConcurrently: topics.length,
      });
      logger.info({ topics }, '[course-service] Enrollment signal consumer running');
    } catch (error) {
      const failedResources = await disconnectKafkaResources(nextConsumer, nextProducer);
      consumer = failedResources.consumer;
      producer = failedResources.producer;
      if (consumer || producer) stopping = true;
      else if (!stopping) startPromise = null;
      const cleanupFailed = Boolean(consumer || producer);
      if (cleanupFailed) throw new Error('KAFKA_START_CLEANUP_FAILED');
      throw error;
    }
  })();
  return startPromise;
}

export function stopKafkaConsumers(): Promise<void> {
  if (stopPromise) return stopPromise;
  stopAcceptingKafkaWork();
  const starting = startPromise;
  stopPromise = (async () => {
    let startFailed = false;
    try {
      await starting;
    } catch {
      startFailed = true;
    }
    const failedResources = await disconnectKafkaResources(consumer, producer);
    consumer = failedResources.consumer;
    producer = failedResources.producer;
    if (startFailed || consumer || producer) throw new Error('KAFKA_CONSUMER_SHUTDOWN_FAILED');
  })();
  return stopPromise;
}
