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
import prisma from './prisma.js';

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

async function handleEnrollmentCreatedEvent(event: { data: EnrollmentCreatedEvent; trace_id: string }): Promise<void> {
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

export async function replayEnrollmentCreatedEvent(payload: unknown): Promise<void> {
  const parsed = KafkaEventEnvelopeSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event_type !== TOPICS.ENROLLMENT_CREATED) {
    throw new Error('Invalid learning.enrollment.created event envelope');
  }
  const event = parsed.data;
  const data = EnrollmentCreatedSchema.safeParse(event.data);
  if (!data.success) throw new Error('Invalid learning.enrollment.created payload');
  await handleEnrollmentCreatedEvent({ data: data.data, trace_id: event.trace_id });
}

export function startKafkaConsumers(): Promise<void> {
  if (startPromise) return startPromise;
  startPromise = (async () => {
    let nextProducer: Producer | null = null;
    let nextConsumer: Consumer | null = null;
    try {
      nextProducer = await createProducer();
      nextConsumer = await createConsumer(HANDLER_GROUP);
      producer = nextProducer;
      consumer = nextConsumer;

      const topics: KafkaTopic[] = [
        TOPICS.ENROLLMENT_CREATED,
        TOPICS.ENROLLMENT_CREATED_RETRY_5S,
        TOPICS.ENROLLMENT_CREATED_RETRY_30S,
        TOPICS.ENROLLMENT_CREATED_RETRY_30S_2,
        TOPICS.ENROLLMENT_CREATED_RETRY_1M,
      ];

      await consumeTopicRoutes(nextConsumer, nextProducer, {
        routes: topics.map((topic) => ({
          topic,
          consumerId: HANDLER_GROUP,
          schema: EnrollmentCreatedSchema,
          retry: ENROLLMENT_CREATED_RETRY,
          handler: handleEnrollmentCreatedEvent,
          onError: () => logger.error({ errorCode: 'KAFKA_CONSUMER_HANDLER_FAILED', topic }, '[course-service] Enrollment signal consumer failed'),
        })),
        partitionsConsumedConcurrently: topics.length,
      });
      logger.info({ topics }, '[course-service] Enrollment signal consumer running');
    } catch (err) {
      await nextConsumer?.disconnect().catch(() => undefined);
      await nextProducer?.disconnect().catch(() => undefined);
      consumer = null;
      producer = null;
      startPromise = null;
      throw err;
    }
  })();
  return startPromise;
}

export async function stopKafkaConsumers(): Promise<void> {
  const activeConsumer = consumer;
  const activeProducer = producer;
  consumer = null;
  producer = null;
  startPromise = null;
  await activeConsumer?.disconnect().catch(() => undefined);
  await activeProducer?.disconnect().catch(() => undefined);
}
