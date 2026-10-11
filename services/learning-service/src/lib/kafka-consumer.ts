import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  TOPICS,
  PAYMENT_ORDER_COMPLETED_RETRY,
  PAYMENT_ORDER_REFUNDED_RETRY,
  type KafkaEventEnvelope,
  type PaymentOrderCompletedEvent,
  type PaymentOrderRefundedEvent,
  type KafkaTopic,
  validateKafkaEvent,
  PaymentOrderCompletedSchema,
  PaymentOrderRefundedSchema,
  type Consumer,
  type Producer,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import prisma from './prisma.js';
import { enqueueEnrollmentCreatedOutbox } from './outbox.js';
import { Prisma } from '../generated/prisma/index.js';
import { CompletionService } from '../learning/completion.service.js';

/**
 * Learning-service Kafka consumers (Phase 2 refactor).
 *
 * Flow:
 *   payment.order.completed → tao Enrollment (idempotent by orderId)
 *                           → publish enrollment.created
 *   enrollment.created → notification-service (email)
 *                      → course-service (increment enrollmentCount)
 */

const HANDLER_GROUP = 'learning-service.enrollment-creator';

let consumer: Consumer | null = null;
let producer: Producer | null = null;
let startPromise: Promise<void> | null = null;

export type PaymentOrderCompletedHandlingResult =
  | 'ENROLLMENT_CREATED'
  | 'ENROLLMENT_REACTIVATED'
  | 'ENROLLMENT_ALREADY_EXISTS';

export type PaymentOrderRefundedHandlingResult =
  | 'ENTITLEMENT_REVOKED'
  | 'ENTITLEMENT_ALREADY_REVOKED'
  | 'REFUND_IGNORED_STALE_ORDER';

export class InvalidPaymentOrderCompletedEventError extends Error {
  constructor() {
    super('Invalid payment.order.completed payload');
    this.name = 'InvalidPaymentOrderCompletedEventError';
  }
}

export class CourseVersionUnavailableError extends Error {
  constructor(courseId: string) {
    super(`Paid enrollment is missing a pinned course version for course ${courseId}`);
    this.name = 'CourseVersionUnavailableError';
  }
}

export class EnrollmentUnavailableForRefundError extends Error {
  constructor(orderId: string) {
    super(`Enrollment for refunded order ${orderId} is not available yet`);
    this.name = 'EnrollmentUnavailableForRefundError';
  }
}

export class InvalidPaymentOrderRefundedEventError extends Error {
  constructor() {
    super('Invalid payment.order.refunded.v1 payload');
    this.name = 'InvalidPaymentOrderRefundedEventError';
  }
}

async function findExistingEnrollment(orderId: string, userId: string, courseId: string) {
  return prisma.enrollment.findFirst({
    where: {
      OR: [
        { orderId },
        { userId, courseId },
      ],
    },
  });
}

export async function handlePaymentOrderCompletedEvent(
  event: Pick<KafkaEventEnvelope<PaymentOrderCompletedEvent>, 'data' | 'event_id' | 'trace_id'>,
): Promise<PaymentOrderCompletedHandlingResult> {
  const validated = validateKafkaEvent(
    PaymentOrderCompletedSchema,
    event.data,
    'payment.order.completed',
    logger,
  );
  if (!validated) throw new InvalidPaymentOrderCompletedEventError();

  const { order_id, user_id, course_id, course_version_id, paid_at } = validated;
  logger.info(
    { orderId: order_id, userId: user_id, courseId: course_id, traceId: event.trace_id },
    '[learning-service] Consuming payment.order.completed',
  );

  const existing = await findExistingEnrollment(order_id, user_id, course_id);
  if (existing) {
    if (existing.userId !== user_id || existing.courseId !== course_id) {
      throw new InvalidPaymentOrderCompletedEventError();
    }
    if (existing.orderId !== order_id && existing.revokedAt && existing.userId === user_id && existing.courseId === course_id) {
      const { enrollment, outbox } = await prisma.$transaction(async (tx) => {
        const reactivated = await tx.enrollment.update({
          where: { id: existing.id },
          data: {
            orderId: order_id,
            courseVersionId: course_version_id,
            enrolledAt: paid_at ? new Date(paid_at) : new Date(),
            revokedAt: null,
            revocationReason: null,
          },
        });
        const outbox = await enqueueEnrollmentCreatedOutbox(
          tx,
          {
            user_id,
            course_id,
            course_version_id,
            order_id,
            enrolled_at: reactivated.enrolledAt.toISOString(),
          },
          event.trace_id,
          event.event_id,
        );
        return { enrollment: reactivated, outbox };
      });
      logger.info(
        { enrollmentId: enrollment.id, orderId: order_id, userId: user_id, courseId: course_id, outboxId: outbox.id },
        'Enrollment reactivated after a new paid order',
      );
      await new CompletionService(prisma as never).reconcileEnrollment(enrollment.id, event.trace_id);
      return 'ENROLLMENT_REACTIVATED';
    }
    if (existing.orderId === order_id && !existing.revokedAt) {
      if (existing.courseVersionId !== course_version_id) throw new CourseVersionUnavailableError(course_id);
      // A retry may follow committed reactivation even when the first reconciliation failed.
      await new CompletionService(prisma as never).reconcileEnrollment(existing.id, event.trace_id);
    }
    logger.info(
      { enrollmentId: existing.id, orderId: order_id, userId: user_id, courseId: course_id },
      'Enrollment already exists',
    );
    return 'ENROLLMENT_ALREADY_EXISTS';
  }

  // Payment owns the purchase-time snapshot. Never repin to the current active
  // version when the asynchronous event arrives later.
  if (!course_version_id) throw new CourseVersionUnavailableError(course_id);

  try {
    const { enrollment, outbox } = await prisma.$transaction(async (tx) => {
      const created = await tx.enrollment.create({
        data: {
          userId: user_id,
          courseId: course_id,
          courseVersionId: course_version_id,
          orderId: order_id,
          enrolledAt: paid_at ? new Date(paid_at) : new Date(),
        },
      });

      // Enrollment paid va downstream event di cung transaction de tranh mat event.
      const outbox = await enqueueEnrollmentCreatedOutbox(
        tx,
        {
          user_id,
          course_id,
          course_version_id,
          order_id,
          enrolled_at: created.enrolledAt.toISOString(),
        },
        event.trace_id,
        event.event_id,
      );

      return { enrollment: created, outbox };
    });

    if (outbox.created) {
      logger.info(
        { event: 'outbox.created', outboxId: outbox.id, topic: 'learning.enrollment.created', orderId: order_id },
        'outbox.created',
      );
    }
    logger.info(
      { enrollmentId: enrollment.id, orderId: order_id, userId: user_id, courseId: course_id },
      'Enrollment created',
    );
    return 'ENROLLMENT_CREATED';
  } catch (err) {
    // Consumer co the nhan cung event song song; unique constraint la lop idempotency cuoi.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const existingAfterRace = await findExistingEnrollment(order_id, user_id, course_id);
      if (existingAfterRace) {
        logger.info(
          { enrollmentId: existingAfterRace.id, orderId: order_id, userId: user_id, courseId: course_id },
          'Enrollment already exists',
        );
        return 'ENROLLMENT_ALREADY_EXISTS';
      }
    }
    throw err;
  }
}

export async function handlePaymentOrderRefundedEvent(
  event: Pick<KafkaEventEnvelope<PaymentOrderRefundedEvent>, 'data' | 'event_id' | 'trace_id'>,
): Promise<PaymentOrderRefundedHandlingResult> {
  const validated = validateKafkaEvent(
    PaymentOrderRefundedSchema,
    event.data,
    'payment.order.refunded.v1',
    logger,
  );
  if (!validated) throw new InvalidPaymentOrderRefundedEventError();

  const { order_id, user_id, course_id, course_version_id, refund_reason, refunded_at } = validated;
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "enrollments" WHERE user_id = ${user_id} AND course_id = ${course_id} FOR UPDATE`;
    const enrollment = await tx.enrollment.findUnique({
      where: { userId_courseId: { userId: user_id, courseId: course_id } },
    });
    if (!enrollment) return { kind: 'MISSING' as const };
    if (enrollment.orderId !== order_id) {
      return { kind: 'STALE' as const, currentOrderId: enrollment.orderId };
    }
    if (enrollment.userId !== user_id || enrollment.courseId !== course_id) {
      throw new InvalidPaymentOrderRefundedEventError();
    }
    if (enrollment.courseVersionId !== course_version_id) {
      throw new CourseVersionUnavailableError(course_id);
    }
    if (enrollment.revokedAt) return { kind: 'ALREADY_REVOKED' as const, enrollmentId: enrollment.id };

    const revoked = await tx.enrollment.updateMany({
      where: { id: enrollment.id, orderId: order_id, revokedAt: null },
      data: { revokedAt: new Date(refunded_at), revocationReason: refund_reason },
    });
    if (revoked.count !== 1) throw new EnrollmentUnavailableForRefundError(order_id);
    await tx.certificate.updateMany({
      where: { enrollmentId: enrollment.id, status: 'ISSUED' },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(refunded_at),
        revokeReason: `Payment refund: ${refund_reason}`,
      },
    });
    return { kind: 'REVOKED' as const, enrollmentId: enrollment.id };
  });

  if (result.kind === 'MISSING') throw new EnrollmentUnavailableForRefundError(order_id);
  if (result.kind === 'STALE') {
    logger.warn(
      { orderId: order_id, currentOrderId: result.currentOrderId, userId: user_id, courseId: course_id },
      'Ignoring a refund event for a superseded order',
    );
    return 'REFUND_IGNORED_STALE_ORDER';
  }
  if (result.kind === 'ALREADY_REVOKED') return 'ENTITLEMENT_ALREADY_REVOKED';

  logger.info(
    { enrollmentId: result.enrollmentId, orderId: order_id, userId: user_id, courseId: course_id, traceId: event.trace_id },
    'Enrollment entitlement revoked after payment refund',
  );
  return 'ENTITLEMENT_REVOKED';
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

      const completedTopics: KafkaTopic[] = [
        TOPICS.PAYMENT_ORDER_COMPLETED,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M,
      ];
      const refundedTopics: KafkaTopic[] = [
        TOPICS.PAYMENT_ORDER_REFUNDED,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_5S,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_1M,
      ];

      await consumeTopicRoutes(nextConsumer, nextProducer, {
        routes: [
          ...completedTopics.map((topic) => ({
            topic,
            consumerId: HANDLER_GROUP,
            schema: PaymentOrderCompletedSchema,
            retry: PAYMENT_ORDER_COMPLETED_RETRY,
            handler: async (event: KafkaEventEnvelope<PaymentOrderCompletedEvent>) => {
              await handlePaymentOrderCompletedEvent(event);
            },
            onError: (err: unknown) => logger.error({ err, topic }, '[learning-service] Consumer handler failed'),
          })),
          ...refundedTopics.map((topic) => ({
            topic,
            consumerId: HANDLER_GROUP,
            schema: PaymentOrderRefundedSchema,
            retry: PAYMENT_ORDER_REFUNDED_RETRY,
            handler: async (event: KafkaEventEnvelope<PaymentOrderRefundedEvent>) => {
              await handlePaymentOrderRefundedEvent(event);
            },
            onError: (err: unknown) => logger.error({ err, topic }, '[learning-service] Refund consumer failed'),
          })),
        ],
        partitionsConsumedConcurrently: completedTopics.length + refundedTopics.length,
      });
      logger.info({ topics: [...completedTopics, ...refundedTopics] }, '[learning-service] Kafka consumers running');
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
