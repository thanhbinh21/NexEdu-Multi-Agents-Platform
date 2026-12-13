import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { getCourseVersionById } from '../../src/infrastructure/clients/course-client.js';
import {
  handleCreatorPathOrderCompletedEvent,
  handleCreatorPathOrderRefundedEvent,
} from '../../src/infrastructure/messaging/kafka-consumer.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({ getCourseVersionById: vi.fn() }));

const fixture = {
  userId: randomUUID(),
  contentId: randomUUID(),
  creatorId: randomUUID(),
  pathId: randomUUID(),
  versionIds: [randomUUID(), randomUUID()],
  orderIds: [randomUUID(), randomUUID(), randomUUID()],
  lines: ['purchase-a', 'purchase-b', 'purchase-c'],
};
const outboxKeys = fixture.orderIds.flatMap(orderId => [
  `learning.enrollment.created:${orderId}:${fixture.contentId}`,
  `learning.path.enrolled.v1:${orderId}`,
]);

function contentDocument() {
  return {
    title: 'Development API retries',
    description: 'A bounded Learning database fixture.',
    priceVnd: 50000,
    lesson: { stableLessonKey: 'lesson:primary', title: 'Retry safely', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Use an idempotency key.' } },
    practice: [],
  };
}

function completionEvent(index: 0 | 2) {
  const orderId = fixture.orderIds[index];
  const versionId = fixture.versionIds[index === 0 ? 0 : 1];
  return {
    event_id: randomUUID(),
    trace_id: `rf-p1-02b-${orderId}`,
    data: {
      order_id: orderId,
      user_id: fixture.userId,
      creator_id: fixture.creatorId,
      creator_path_id: fixture.pathId,
      path_revision: 1,
      path_fingerprint: `rf-p1-02b-${fixture.pathId}`,
      path_title: 'Development entitlement fixture',
      entries: [{
        line_id: fixture.lines[index],
        content_id: fixture.contentId,
        course_version_id: versionId,
        content_title: 'Development API retries',
        content_slug: 'development-api-retries',
        unit_price_vnd: 50000,
        charged_amount_vnd: 50000,
        access_at_quote: 'NEW' as const,
      }],
      amount: 50000,
      currency: 'VND',
      payment_method: 'sepay' as const,
      payment_reference: `rf-p1-02b-${orderId}`,
      provider_transaction_id: `rf-p1-02b-${orderId}`,
      paid_at: new Date().toISOString(),
    },
  };
}

function refundEvent(index: 0 | 1) {
  return {
    event_id: randomUUID(),
    trace_id: `rf-p1-02b-refund-${fixture.orderIds[index]}`,
    data: {
      order_id: fixture.orderIds[index],
      user_id: fixture.userId,
      creator_path_id: fixture.pathId,
      path_revision: 1,
      path_fingerprint: `rf-p1-02b-${fixture.pathId}`,
      entries: [{
        line_id: fixture.lines[index],
        content_id: fixture.contentId,
        course_version_id: fixture.versionIds[0],
        access_at_quote: 'NEW' as const,
      }],
      refund_reason: 'Development entitlement lifecycle check',
      refunded_at: new Date().toISOString(),
    },
  };
}

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Creator Path entitlement lifecycle on the real Learning database', () => {
  let prisma: PrismaService | undefined;

  beforeAll(() => {
    prisma = new PrismaService();
    vi.mocked(getCourseVersionById).mockImplementation(async (id) => ({
      id,
      courseId: fixture.contentId,
      versionNumber: id === fixture.versionIds[0] ? 1 : 2,
      status: 'PUBLISHED',
      title: 'Development API retries',
      description: 'A bounded Learning database fixture.',
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'development', requiredLessonKeys: [], requiredAssessmentKeys: [] },
      creatorContentDocument: contentDocument(),
      sections: [],
    }));
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.$transaction(async (tx) => {
      await tx.certificate.deleteMany({ where: { userId: fixture.userId, courseId: fixture.contentId } });
      await tx.outboxEvent.deleteMany({ where: { dedupeKey: { in: outboxKeys } } });
      await tx.enrollmentEntitlementSource.deleteMany({ where: { sourceType: 'PATH_ORDER', sourceId: { in: fixture.orderIds } } });
      await tx.enrollment.deleteMany({ where: { userId: fixture.userId, courseId: fixture.contentId } });
      await tx.creatorPathEnrollmentManifest.deleteMany({ where: { requestKey: { in: fixture.orderIds } } });
    });
    expect(await prisma.certificate.count({ where: { userId: fixture.userId, courseId: fixture.contentId } })).toBe(0);
    expect(await prisma.outboxEvent.count({ where: { dedupeKey: { in: outboxKeys } } })).toBe(0);
    expect(await prisma.enrollmentEntitlementSource.count({ where: { sourceId: { in: fixture.orderIds } } })).toBe(0);
    expect(await prisma.enrollment.count({ where: { userId: fixture.userId, courseId: fixture.contentId } })).toBe(0);
    expect(await prisma.creatorPathEnrollmentManifest.count({ where: { requestKey: { in: fixture.orderIds } } })).toBe(0);
    await prisma.$disconnect();
  });

  it('grants once, preserves independent access on refund, revokes at the last source, then restores access', async () => {
    if (!prisma) throw new Error('Learning database client was not initialized');
    expect(await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: fixture.userId, courseId: fixture.contentId } } })).toBeNull();
    expect(await prisma.creatorPathEnrollmentManifest.count({ where: { requestKey: { in: fixture.orderIds } } })).toBe(0);
    const firstPurchase = completionEvent(0);
    await handleCreatorPathOrderCompletedEvent(prisma, firstPurchase);
    await handleCreatorPathOrderCompletedEvent(prisma, firstPurchase);

    let enrollment = await prisma.enrollment.findUniqueOrThrow({
      where: { userId_courseId: { userId: fixture.userId, courseId: fixture.contentId } },
      include: { entitlementSources: true },
    });
    expect(enrollment.entitlementSources).toHaveLength(1);
    expect(await prisma.creatorPathEnrollmentManifest.count({ where: { requestKey: fixture.orderIds[0] } })).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { dedupeKey: outboxKeys[0] } })).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { dedupeKey: outboxKeys[1] } })).toBe(1);

    await prisma.enrollmentEntitlementSource.create({ data: {
      enrollmentId: enrollment.id,
      sourceType: 'PATH_ORDER',
      sourceId: fixture.orderIds[1],
      sourceLineId: fixture.lines[1],
      courseVersionId: fixture.versionIds[0],
    } });
    const certificate = await prisma.certificate.create({ data: {
      certificateNumber: `RF-${fixture.userId}`,
      userId: fixture.userId,
      courseId: fixture.contentId,
      courseVersionId: fixture.versionIds[0],
      enrollmentId: enrollment.id,
      courseTitle: 'Development API retries',
    } });

    await handleCreatorPathOrderRefundedEvent(prisma, refundEvent(0));
    enrollment = await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollment.id }, include: { entitlementSources: true } });
    expect(enrollment.revokedAt).toBeNull();
    expect(enrollment.entitlementSources.filter((source) => !source.revokedAt)).toHaveLength(1);
    expect((await prisma.certificate.findUniqueOrThrow({ where: { id: certificate.id } })).status).toBe('ISSUED');

    await handleCreatorPathOrderRefundedEvent(prisma, refundEvent(1));
    enrollment = await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(enrollment.revokedAt).toBeInstanceOf(Date);
    expect((await prisma.certificate.findUniqueOrThrow({ where: { id: certificate.id } })).status).toBe('REVOKED');

    await handleCreatorPathOrderCompletedEvent(prisma, completionEvent(2));
    enrollment = await prisma.enrollment.findUniqueOrThrow({
      where: { userId_courseId: { userId: fixture.userId, courseId: fixture.contentId } },
      include: { entitlementSources: true },
    });
    expect(enrollment.revokedAt).toBeNull();
    expect(enrollment.courseVersionId).toBe(fixture.versionIds[1]);
    expect(enrollment.entitlementSources.filter((source) => !source.revokedAt)).toHaveLength(1);
    expect((await prisma.certificate.findUniqueOrThrow({ where: { id: certificate.id } })).status).toBe('REVOKED');
    expect(await prisma.creatorPathEnrollmentManifest.count({ where: { requestKey: { in: [fixture.orderIds[0], fixture.orderIds[2]] } } })).toBe(2);
    expect(await prisma.outboxEvent.count({ where: { dedupeKey: { in: outboxKeys } } })).toBe(4);
  }, 60_000);
});
