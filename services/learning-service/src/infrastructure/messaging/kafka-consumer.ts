import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  TOPICS,
  PAYMENT_ORDER_COMPLETED_RETRY,
  CREATOR_PATH_ORDER_COMPLETED_RETRY,
  CREATOR_PATH_ORDER_REFUNDED_RETRY,
  PAYMENT_ORDER_REFUNDED_RETRY,
  type KafkaEventEnvelope,
  type PaymentOrderCompletedEvent,
  type PaymentOrderRefundedEvent,
  type CreatorPathOrderCompletedEvent,
  type CreatorPathOrderRefundedEvent,
  type KafkaTopic,
  validateKafkaEvent,
  PaymentOrderCompletedSchema,
  PaymentOrderRefundedSchema,
  CreatorPathOrderCompletedSchema,
  CreatorPathOrderRefundedSchema,
  type Consumer,
  type Producer,
} from '@lms/kafka-client';
import { createHash } from 'node:crypto';
import { parseCreatorContentDocument } from '@lms/types';
import { logger } from '@lms/logger';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { enqueueEnrollmentCreatedOutbox, enqueuePathEnrolledOutbox } from './outbox.js';
import { getCourseVersionById } from '../clients/course-client.js';
import { Prisma } from '../../generated/prisma/index.js';
import { CompletionService } from '../../modules/learning/completion.service.js';

/**
 * Learning-service Kafka consumers (Phase 2 refactor).
 *
 * Flow:
 *   payment.order.completed → tao Enrollment (idempotent by orderId)
 *                           → publish enrollment.created
 *   enrollment.created → platform-service (email)
 *                      → catalog-service (increment enrollmentCount)
 */

const HANDLER_GROUP = 'learning-service.enrollment-creator';
const CREATOR_PATH_GRANT_TRANSACTION_TIMEOUT_MS = 15_000;

let consumer: Consumer | null = null;
let producer: Producer | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let stopping = false;
const activeHandlers = new Set<Promise<unknown>>();

function runConsumerHandler<T>(handler: () => Promise<T>): Promise<T> {
  if (stopping) return Promise.reject(new Error('LEARNING_KAFKA_CONSUMER_STOPPING'));
  const active = Promise.resolve().then(handler).finally(() => activeHandlers.delete(active));
  activeHandlers.add(active);
  return active;
}

async function drainConsumerHandlers(): Promise<void> {
  while (activeHandlers.size) await Promise.allSettled([...activeHandlers]);
}

export type PaymentOrderCompletedHandlingResult =
  | 'ENROLLMENT_CREATED'
  | 'ENROLLMENT_REACTIVATED'
  | 'ENROLLMENT_ALREADY_EXISTS';

export type PaymentOrderRefundedHandlingResult =
  | 'ENTITLEMENT_REVOKED'
  | 'ENTITLEMENT_ALREADY_REVOKED'
  | 'REFUNDED_SOURCE_REVOKED_ACCESS_RETAINED'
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

async function findExistingEnrollment(prisma: PrismaService, orderId: string, userId: string, courseId: string) {
  return prisma.enrollment.findFirst({
    where: {
      OR: [
        { orderId },
        { userId, courseId },
      ],
    },
  });
}

async function upsertLegacyOrderSource(tx: Prisma.TransactionClient, input: {
  enrollmentId: string; orderId: string; courseId: string; courseVersionId: string; grantedAt: Date;
}) {
  const source = await tx.enrollmentEntitlementSource.upsert({
    where: { sourceType_sourceId_sourceLineId: { sourceType: 'LEGACY_ORDER', sourceId: input.orderId, sourceLineId: input.courseId } },
    create: {
      enrollmentId: input.enrollmentId, sourceType: 'LEGACY_ORDER', sourceId: input.orderId,
      sourceLineId: input.courseId, courseVersionId: input.courseVersionId, grantedAt: input.grantedAt,
    },
    update: {},
  });
  if (source.enrollmentId !== input.enrollmentId) throw new InvalidPaymentOrderCompletedEventError();
  if (source.courseVersionId !== input.courseVersionId) throw new CourseVersionUnavailableError(input.courseId);
}

function isEnrollmentUniqueConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') return false;
  const target = error.meta?.target;
  const columns = (Array.isArray(target) ? target : [target])
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  return columns.includes('orderid') || (columns.includes('userid') && columns.includes('courseid'));
}

async function handleExistingPaymentOrderCompletedEnrollment(
  prisma: PrismaService,
  event: Pick<KafkaEventEnvelope<PaymentOrderCompletedEvent>, 'event_id' | 'trace_id'>,
  data: ReturnType<typeof PaymentOrderCompletedSchema.parse>,
  existing: NonNullable<Awaited<ReturnType<typeof findExistingEnrollment>>>,
): Promise<PaymentOrderCompletedHandlingResult> {
  const { order_id, user_id, course_id, course_version_id, paid_at } = data;
  if (existing.userId !== user_id || existing.courseId !== course_id) {
    throw new InvalidPaymentOrderCompletedEventError();
  }
  if (existing.orderId !== order_id && existing.revokedAt) {
    const priorSource = await prisma.enrollmentEntitlementSource.findUnique({
      where: { sourceType_sourceId_sourceLineId: { sourceType: 'LEGACY_ORDER', sourceId: order_id, sourceLineId: course_id } },
      select: { enrollmentId: true, revokedAt: true },
    });
    if (priorSource) {
      if (priorSource.enrollmentId !== existing.id || !priorSource.revokedAt) throw new InvalidPaymentOrderCompletedEventError();
      logger.info(
        { enrollmentId: existing.id, orderId: order_id, userId: user_id, courseId: course_id },
        'Ignoring a duplicate completion for a revoked order source',
      );
      return 'ENROLLMENT_ALREADY_EXISTS';
    }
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
      await upsertLegacyOrderSource(tx, {
        enrollmentId: reactivated.id, orderId: order_id, courseId: course_id, courseVersionId: course_version_id,
        grantedAt: paid_at ? new Date(paid_at) : new Date(),
      });
      const outbox = await enqueueEnrollmentCreatedOutbox(
        tx,
        {
          user_id,
          course_id,
          course_version_id,
          order_id,
          creator_id: data.instructor_id,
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
    await new CompletionService(prisma).reconcileEnrollment(enrollment.id, event.trace_id);
    return 'ENROLLMENT_REACTIVATED';
  }
  if (existing.orderId === order_id && !existing.revokedAt) {
    if (existing.courseVersionId !== course_version_id) throw new CourseVersionUnavailableError(course_id);
    await prisma.$transaction((tx) => upsertLegacyOrderSource(tx, {
      enrollmentId: existing.id, orderId: order_id, courseId: course_id, courseVersionId: course_version_id,
      grantedAt: paid_at ? new Date(paid_at) : new Date(),
    }));
    // A retry may follow committed reactivation even when the first reconciliation failed.
    await new CompletionService(prisma).reconcileEnrollment(existing.id, event.trace_id);
  } else if (!existing.revokedAt) {
    await prisma.$transaction((tx) => upsertLegacyOrderSource(tx, {
      enrollmentId: existing.id, orderId: order_id, courseId: course_id, courseVersionId: course_version_id,
      grantedAt: paid_at ? new Date(paid_at) : new Date(),
    }));
  }
  logger.info(
    { enrollmentId: existing.id, orderId: order_id, userId: user_id, courseId: course_id },
    'Enrollment already exists',
  );
  return 'ENROLLMENT_ALREADY_EXISTS';
}

export async function handlePaymentOrderCompletedEvent(
  prisma: PrismaService,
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

  const existing = await findExistingEnrollment(prisma, order_id, user_id, course_id);
  if (existing) return handleExistingPaymentOrderCompletedEnrollment(prisma, event, validated, existing);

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
      await upsertLegacyOrderSource(tx, {
        enrollmentId: created.id, orderId: order_id, courseId: course_id, courseVersionId: course_version_id,
        grantedAt: paid_at ? new Date(paid_at) : new Date(),
      });

      // Enrollment paid va downstream event di cung transaction de tranh mat event.
      const outbox = await enqueueEnrollmentCreatedOutbox(
        tx,
        {
          user_id,
          course_id,
          course_version_id,
          order_id,
          creator_id: validated.instructor_id,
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
    if (isEnrollmentUniqueConflict(err)) {
      const existingAfterRace = await findExistingEnrollment(prisma, order_id, user_id, course_id);
      if (existingAfterRace) return handleExistingPaymentOrderCompletedEnrollment(prisma, event, validated, existingAfterRace);
    }
    throw err;
  }
}

export async function handlePaymentOrderRefundedEvent(
  prisma: PrismaService,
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
    if (enrollment.userId !== user_id || enrollment.courseId !== course_id) {
      throw new InvalidPaymentOrderRefundedEventError();
    }
    const entitlementSource = await tx.enrollmentEntitlementSource.findUnique({
      where: { sourceType_sourceId_sourceLineId: { sourceType: 'LEGACY_ORDER', sourceId: order_id, sourceLineId: course_id } },
    });
    if (!entitlementSource && enrollment.orderId !== order_id) {
      return { kind: 'STALE' as const, currentOrderId: enrollment.orderId };
    }
    if (entitlementSource?.courseVersionId && entitlementSource.courseVersionId !== course_version_id) {
      throw new CourseVersionUnavailableError(course_id);
    }
    if (!entitlementSource && enrollment.courseVersionId !== course_version_id) {
      throw new CourseVersionUnavailableError(course_id);
    }
    if (entitlementSource?.revokedAt || (!entitlementSource && enrollment.revokedAt)) return { kind: 'ALREADY_REVOKED' as const, enrollmentId: enrollment.id };

    if (entitlementSource) {
      await tx.enrollmentEntitlementSource.updateMany({
        where: { id: entitlementSource.id, revokedAt: null },
        data: { revokedAt: new Date(refunded_at), revocationReason: refund_reason },
      });
    }
    const activeSourceCount = await tx.enrollmentEntitlementSource.count({ where: { enrollmentId: enrollment.id, revokedAt: null } });
    const legacyCurrentSourceRemains = Boolean(enrollment.orderId && enrollment.orderId !== order_id);
    if (activeSourceCount > 0 || legacyCurrentSourceRemains) {
      return { kind: 'SOURCE_REVOKED_RETAINED' as const, enrollmentId: enrollment.id };
    }
    const revoked = await tx.enrollment.updateMany({
      where: { id: enrollment.id, revokedAt: null },
      data: { revokedAt: new Date(refunded_at), revocationReason: refund_reason },
    });
    if (revoked.count !== 1) throw new EnrollmentUnavailableForRefundError(order_id);
    await tx.certificate.updateMany({
      where: { enrollmentId: enrollment.id, status: 'ISSUED' },
      data: { status: 'REVOKED', revokedAt: new Date(refunded_at), revokeReason: `Payment refund: ${refund_reason}` },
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
  if (result.kind === 'SOURCE_REVOKED_RETAINED') return 'REFUNDED_SOURCE_REVOKED_ACCESS_RETAINED';

  logger.info(
    { enrollmentId: result.enrollmentId, orderId: order_id, userId: user_id, courseId: course_id, traceId: event.trace_id },
    'Enrollment entitlement revoked after payment refund',
  );
  return 'ENTITLEMENT_REVOKED';
}

function isPrismaUniqueConflict(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002');
}

function pathOrderRequestHash(event: CreatorPathOrderCompletedEvent): string {
  return createHash('sha256').update(JSON.stringify(event)).digest('hex');
}

export async function handleCreatorPathOrderCompletedEvent(
  prisma: PrismaService,
  event: Pick<KafkaEventEnvelope<CreatorPathOrderCompletedEvent>, 'data' | 'event_id' | 'trace_id'>,
): Promise<void> {
  const validated = validateKafkaEvent(CreatorPathOrderCompletedSchema, event.data, TOPICS.CREATOR_PATH_ORDER_COMPLETED, logger);
  if (!validated) throw new Error('Invalid payment.creator-path.order.completed.v1 payload');
  const requestHash = pathOrderRequestHash(validated);
  const existing = await prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey: validated.order_id } });
  if (existing) {
    if (existing.requestHash !== requestHash) throw new Error('Creator Path order grant request key was reused for a different manifest');
    return;
  }

  const versions: Array<Awaited<ReturnType<typeof getCourseVersionById>>> = [];
  for (let index = 0; index < validated.entries.length; index += 4) {
    versions.push(...await Promise.all(validated.entries.slice(index, index + 4)
      .map((entry) => getCourseVersionById(entry.course_version_id))));
  }
  const validVersions = versions.every((version, index) => {
    const entry = validated.entries[index];
    if (!version || version.id !== entry.course_version_id || version.courseId !== entry.content_id
      || !['PUBLISHED', 'RETIRED'].includes(version.status)) return false;
    try {
      parseCreatorContentDocument(version.creatorContentDocument);
      return true;
    } catch {
      return false;
    }
  });
  if (!validVersions) throw new Error('Creator Path order references an unavailable Content snapshot');

  try {
    await prisma.$transaction(async (tx) => {
      const raced = await tx.creatorPathEnrollmentManifest.findUnique({ where: { requestKey: validated.order_id } });
      if (raced) {
        if (raced.requestHash !== requestHash) throw new Error('Creator Path order request key conflicts with an existing manifest');
        return;
      }
      const manifestEntries: Array<Record<string, unknown>> = [];
      let allActive = true;
      for (const entry of validated.entries) {
        await tx.$queryRaw`SELECT id FROM "enrollments" WHERE user_id = ${validated.user_id} AND course_id = ${entry.content_id} FOR UPDATE`;
        const current = await tx.enrollment.findUnique({ where: { userId_courseId: { userId: validated.user_id, courseId: entry.content_id } } });
        if ((validated.pricing_model !== 'PATH_FIXED' && entry.access_at_quote === 'ALREADY_OWNED') || (current && !current.revokedAt)) {
          if (validated.pricing_model === 'PATH_FIXED' && current && !current.revokedAt) {
            await tx.enrollmentEntitlementSource.create({ data: {
              enrollmentId: current.id, sourceType: 'PATH_ORDER', sourceId: validated.order_id,
              sourceLineId: entry.line_id, courseVersionId: current.courseVersionId,
              grantedAt: new Date(validated.paid_at),
            } });
            manifestEntries.push({ contentId: entry.content_id, requestedCourseVersionId: entry.course_version_id,
              learnedCourseVersionId: current.courseVersionId, accessAtPurchase: 'GRANTED',
              source: { kind: 'PATH_ORDER', id: validated.order_id, lineId: entry.line_id } });
            continue;
          }
          if (validated.pricing_model === 'PATH_FIXED') throw new Error('Purchased Content access is unavailable');
          if (!current || current.revokedAt) allActive = false;
          manifestEntries.push({
            contentId: entry.content_id,
            requestedCourseVersionId: entry.course_version_id,
            learnedCourseVersionId: current?.courseVersionId ?? entry.course_version_id,
            accessAtPurchase: 'ALREADY_OWNED',
            source: current?.orderId ? { kind: 'LEGACY_ORDER', id: current.orderId } : { kind: 'EXISTING_GRANT' },
          });
          continue;
        }
        const enrollment = current
          ? await tx.enrollment.update({
            where: { id: current.id },
            data: { orderId: null, courseVersionId: entry.course_version_id, enrolledAt: new Date(validated.paid_at), revokedAt: null, revocationReason: null },
          })
          : await tx.enrollment.create({ data: {
            userId: validated.user_id, courseId: entry.content_id, courseVersionId: entry.course_version_id, orderId: null,
            enrolledAt: new Date(validated.paid_at),
          } });
        await tx.enrollmentEntitlementSource.create({
          data: {
            enrollmentId: enrollment.id,
            sourceType: 'PATH_ORDER',
            sourceId: validated.order_id,
            sourceLineId: entry.line_id,
            courseVersionId: entry.course_version_id,
            grantedAt: new Date(validated.paid_at),
          },
        });
        await enqueueEnrollmentCreatedOutbox(tx, {
          user_id: validated.user_id,
          course_id: entry.content_id,
          course_version_id: entry.course_version_id,
          order_id: validated.order_id,
          creator_path_id: validated.creator_path_id,
          enrolled_at: new Date(validated.paid_at).toISOString(),
        }, event.trace_id, event.event_id);
        manifestEntries.push({
          contentId: entry.content_id,
          requestedCourseVersionId: entry.course_version_id,
          learnedCourseVersionId: enrollment.courseVersionId,
          accessAtPurchase: 'GRANTED',
          source: { kind: 'PATH_ORDER', id: validated.order_id, lineId: entry.line_id },
        });
      }
      await tx.creatorPathEnrollmentManifest.create({
        data: {
          requestKey: validated.order_id,
          requestHash,
          userId: validated.user_id,
          pathId: validated.creator_path_id,
          pathRevision: validated.path_revision,
          pathFingerprint: validated.path_fingerprint,
          sourceOrderId: validated.order_id,
          manifest: {
            ...(validated.pricing_model === 'PATH_FIXED' ? { pricingModel: 'PATH_FIXED' } : {}),
            pathId: validated.creator_path_id,
            pathRevision: validated.path_revision,
            pathFingerprint: validated.path_fingerprint,
            sourceOrderId: validated.order_id,
            pathTitle: validated.path_title,
            learningMode: validated.learning_mode ?? 'FREE',
            contentOrder: validated.content_order ?? validated.entries.map((entry) => entry.content_id),
            entries: manifestEntries,
          } as Prisma.InputJsonValue,
        },
      });
      // A legacy quote can include previously owned access that has since been revoked.
      if (allActive) {
        await enqueuePathEnrolledOutbox(tx, {
          user_id: validated.user_id, creator_id: validated.creator_id, creator_path_id: validated.creator_path_id,
          path_revision: validated.path_revision, path_title: validated.path_title, order_id: validated.order_id,
        }, event.trace_id, event.event_id);
      }
    }, { timeout: CREATOR_PATH_GRANT_TRANSACTION_TIMEOUT_MS });
  } catch (error) {
    if (isPrismaUniqueConflict(error)) {
      const raced = await prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey: validated.order_id } });
      if (raced?.requestHash === requestHash) return;
    }
    throw error;
  }
}

export async function handleCreatorPathOrderRefundedEvent(
  prisma: PrismaService,
  event: Pick<KafkaEventEnvelope<CreatorPathOrderRefundedEvent>, 'data' | 'event_id' | 'trace_id'>,
): Promise<void> {
  const validated = validateKafkaEvent(CreatorPathOrderRefundedSchema, event.data, TOPICS.CREATOR_PATH_ORDER_REFUNDED, logger);
  if (!validated) throw new Error('Invalid payment.creator-path.order.refunded.v1 payload');
  const refundedAt = new Date(validated.refunded_at);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "creator_path_enrollment_manifests" WHERE source_order_id = ${validated.order_id} FOR UPDATE`;
    const orderSources = await tx.enrollmentEntitlementSource.findMany({
        where: { sourceType: 'PATH_ORDER', sourceId: validated.order_id,
          ...(validated.pricing_model === 'PATH_FIXED' ? {} : { sourceLineId: { startsWith: 'path-update:' } }) },
        include: { enrollment: { select: { courseId: true } } },
      });
    const sourceEntries = orderSources.map(source => ({ line_id: source.sourceLineId, content_id: source.enrollment.courseId,
      course_version_id: source.courseVersionId, access_at_quote: 'NEW' as const }));
    const refundEntries = validated.pricing_model === 'PATH_FIXED' ? sourceEntries
      : [...validated.entries.filter(line => line.access_at_quote === 'NEW'), ...sourceEntries];
    for (const entry of refundEntries) {
      await tx.$queryRaw`SELECT id FROM "enrollments" WHERE user_id = ${validated.user_id} AND course_id = ${entry.content_id} FOR UPDATE`;
      const enrollment = await tx.enrollment.findUnique({ where: { userId_courseId: { userId: validated.user_id, courseId: entry.content_id } } });
      if (!enrollment) throw new EnrollmentUnavailableForRefundError(validated.order_id);
      const source = await tx.enrollmentEntitlementSource.findUnique({
        where: { sourceType_sourceId_sourceLineId: { sourceType: 'PATH_ORDER', sourceId: validated.order_id, sourceLineId: entry.line_id } },
      });
      if (!source || source.revokedAt) continue;
      if (source.courseVersionId && source.courseVersionId !== entry.course_version_id) throw new Error('Creator Path refund version does not match its entitlement source');
      await tx.enrollmentEntitlementSource.updateMany({
        where: { id: source.id, revokedAt: null },
        data: { revokedAt: refundedAt, revocationReason: validated.refund_reason },
      });
      const activeSourceCount = await tx.enrollmentEntitlementSource.count({ where: { enrollmentId: enrollment.id, revokedAt: null } });
      const independentLegacySource = Boolean(enrollment.orderId && enrollment.orderId !== validated.order_id);
      if (activeSourceCount > 0 || independentLegacySource || enrollment.revokedAt) continue;
      await tx.enrollment.updateMany({
        where: { id: enrollment.id, revokedAt: null },
        data: { revokedAt: refundedAt, revocationReason: validated.refund_reason },
      });
      await tx.certificate.updateMany({
        where: { enrollmentId: enrollment.id, status: 'ISSUED' },
        data: { status: 'REVOKED', revokedAt: refundedAt, revokeReason: `Payment refund: ${validated.refund_reason}` },
      });
    }
  });
}

export function startKafkaConsumers(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.reject(new Error('LEARNING_KAFKA_CONSUMER_STOPPING'));
  if (startPromise) return startPromise;
  startPromise = (async () => {
    let nextProducer: Producer | null = null;
    let nextConsumer: Consumer | null = null;
    try {
      nextProducer = await createProducer();
      producer = nextProducer;
      if (stopping) return;
      nextConsumer = await createConsumer(HANDLER_GROUP);
      producer = nextProducer;
      consumer = nextConsumer;
      if (stopping) return;

      const completedTopics: KafkaTopic[] = [
        TOPICS.PAYMENT_ORDER_COMPLETED,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_5S,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_1M,
      ];
      const refundedTopics: KafkaTopic[] = [
        TOPICS.PAYMENT_ORDER_REFUNDED,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_5S,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S_2,
        TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_1M,
        TOPICS.CREATOR_PATH_ORDER_REFUNDED,
        TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_5S,
        TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_30S,
        TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_30S_2,
        TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_1M,
      ];

      await consumeTopicRoutes(nextConsumer, nextProducer, {
        routes: [
          ...completedTopics.map((topic) => ({
            topic,
            consumerId: HANDLER_GROUP,
            schema: topic.startsWith('payment.creator-path.order.completed') ? CreatorPathOrderCompletedSchema : PaymentOrderCompletedSchema,
            retry: topic.startsWith('payment.creator-path.order.completed') ? CREATOR_PATH_ORDER_COMPLETED_RETRY : PAYMENT_ORDER_COMPLETED_RETRY,
            handler: topic.startsWith('payment.creator-path.order.completed')
              ? async (event: KafkaEventEnvelope<CreatorPathOrderCompletedEvent>) => { await runConsumerHandler(() => handleCreatorPathOrderCompletedEvent(prisma, event)); }
              : async (event: KafkaEventEnvelope<PaymentOrderCompletedEvent>) => { await runConsumerHandler(() => handlePaymentOrderCompletedEvent(prisma, event)); },
            onError: () => logger.error({ errorCode: 'KAFKA_CONSUMER_HANDLER_FAILED', topic }, '[learning-service] Consumer handler failed'),
          })),
          ...refundedTopics.map((topic) => ({
            topic,
            consumerId: HANDLER_GROUP,
            schema: topic.startsWith('payment.creator-path.order.refunded') ? CreatorPathOrderRefundedSchema : PaymentOrderRefundedSchema,
            retry: topic.startsWith('payment.creator-path.order.refunded') ? CREATOR_PATH_ORDER_REFUNDED_RETRY : PAYMENT_ORDER_REFUNDED_RETRY,
            handler: topic.startsWith('payment.creator-path.order.refunded')
              ? async (event: KafkaEventEnvelope<CreatorPathOrderRefundedEvent>) => { await runConsumerHandler(() => handleCreatorPathOrderRefundedEvent(prisma, event)); }
              : async (event: KafkaEventEnvelope<PaymentOrderRefundedEvent>) => { await runConsumerHandler(() => handlePaymentOrderRefundedEvent(prisma, event)); },
            onError: () => logger.error({ errorCode: 'KAFKA_CONSUMER_HANDLER_FAILED', topic }, '[learning-service] Refund consumer failed'),
          })),
        ],
        partitionsConsumedConcurrently: completedTopics.length + refundedTopics.length,
      });
      logger.info({ topics: [...completedTopics, ...refundedTopics] }, '[learning-service] Kafka consumers running');
    } catch (err) {
      let cleanupFailed = false;
      let consumerQuiesced = !nextConsumer;
      if (nextConsumer) {
        try {
          await nextConsumer.disconnect();
          if (consumer === nextConsumer) consumer = null;
          consumerQuiesced = true;
        } catch {
          consumer = nextConsumer;
          cleanupFailed = true;
        }
      }
      await drainConsumerHandlers();
      if (nextProducer && consumerQuiesced) {
        try {
          await nextProducer.disconnect();
          if (producer === nextProducer) producer = null;
        } catch {
          producer = nextProducer;
          cleanupFailed = true;
        }
      } else if (nextProducer) {
        producer = nextProducer;
      }
      if (cleanupFailed) stopping = true;
      else if (!stopping) startPromise = null;
      throw cleanupFailed ? new Error('KAFKA_START_CLEANUP_FAILED') : err;
    }
  })();
  return startPromise;
}

export function stopKafkaConsumers(): Promise<void> {
  if (stopPromise) return stopPromise;
  stopping = true;
  const starting = startPromise;
  stopPromise = (async () => {
    let startFailed = false;
    try {
      await starting;
    } catch {
      startFailed = true;
    }

    let consumerFailed = false;
    let consumerQuiesced = !consumer;
    if (consumer) {
      const activeConsumer = consumer;
      try {
        await activeConsumer.disconnect();
        if (consumer === activeConsumer) consumer = null;
        consumerQuiesced = true;
      } catch {
        consumerFailed = true;
      }
    }
    await drainConsumerHandlers();

    let producerFailed = false;
    if (producer && consumerQuiesced) {
      const activeProducer = producer;
      try {
        await activeProducer.disconnect();
        if (producer === activeProducer) producer = null;
      } catch {
        producerFailed = true;
      }
    }
    if (startFailed || consumerFailed || activeHandlers.size || producerFailed) {
      throw new Error('KAFKA_CONSUMER_SHUTDOWN_FAILED');
    }
  })();
  return stopPromise;
}
