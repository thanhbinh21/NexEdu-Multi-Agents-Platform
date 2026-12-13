import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { CreatorPathOrderCompletedSchema } from '@lms/kafka-client';

const mocks = vi.hoisted(() => ({
  manifestFindUnique: vi.fn(),
  manifestCreate: vi.fn(),
  enrollmentFindUnique: vi.fn(),
  enrollmentCreate: vi.fn(),
  enrollmentUpdateMany: vi.fn(),
  sourceCreate: vi.fn(),
  sourceFindMany: vi.fn(),
  sourceFindUnique: vi.fn(),
  sourceUpdateMany: vi.fn(),
  sourceCount: vi.fn(),
  certificateUpdateMany: vi.fn(),
  outboxFindUnique: vi.fn(),
  outboxUpsert: vi.fn(),
  transaction: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({ getCourseVersionById: mocks.getCourseVersionById }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() } }));

const { handleCreatorPathOrderCompletedEvent, handleCreatorPathOrderRefundedEvent } = await import('../../src/infrastructure/messaging/kafka-consumer.js');
const prisma = {
  creatorPathEnrollmentManifest: { findUnique: mocks.manifestFindUnique, create: mocks.manifestCreate },
  enrollment: { findUnique: mocks.enrollmentFindUnique, create: mocks.enrollmentCreate, updateMany: mocks.enrollmentUpdateMany },
  enrollmentEntitlementSource: {
    create: mocks.sourceCreate,
    findUnique: mocks.sourceFindUnique,
    updateMany: mocks.sourceUpdateMany,
    count: mocks.sourceCount,
  },
  certificate: { updateMany: mocks.certificateUpdateMany },
  outboxEvent: { findUnique: mocks.outboxFindUnique, upsert: mocks.outboxUpsert },
  $transaction: mocks.transaction,
} as never;

const orderId = '11111111-1111-4111-8111-111111111111';
const pathId = '22222222-2222-4222-8222-222222222222';
const contentId = '33333333-3333-4333-8333-333333333333';
const versionId = '44444444-4444-4444-8444-444444444444';

function contentDocument() {
  return {
    title: 'Resilient API retries',
    description: 'Understand how to retry an API request without duplicate effects.',
    priceVnd: 50000,
    lesson: { stableLessonKey: 'lesson:primary', title: 'Retry safely', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Use an idempotency key.' } },
    practice: [],
  };
}

function completedEvent() {
  return {
    event_id: 'path-payment-event-1',
    trace_id: 'trace-path-payment',
    data: {
      order_id: orderId,
      user_id: 'learner-1',
      creator_id: 'creator-1',
      creator_path_id: pathId,
      path_revision: 2,
      path_fingerprint: 'path-fingerprint',
      path_title: 'Reliable APIs',
      entries: [{
        line_id: 'line-1',
        content_id: contentId,
        course_version_id: versionId,
        content_title: 'Resilient API retries',
        content_slug: 'resilient-api-retries',
        unit_price_vnd: 50000,
        charged_amount_vnd: 50000,
        access_at_quote: 'NEW',
      }],
      amount: 50000,
      currency: 'VND',
      payment_method: 'sepay',
      payment_reference: 'NEXEDU-PATH-ORDER',
      provider_transaction_id: 'provider-transaction-1',
      paid_at: '2026-10-27T00:00:00.000Z',
    },
  } as const;
}

describe('Creator Path order entitlement consumer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.manifestFindUnique.mockResolvedValue(null);
    mocks.manifestCreate.mockResolvedValue({ id: 'manifest-1' });
    mocks.enrollmentFindUnique.mockResolvedValue(null);
    mocks.enrollmentCreate.mockResolvedValue({
      id: 'enrollment-1', userId: 'learner-1', courseId: contentId, courseVersionId: versionId,
      orderId: null, revokedAt: null,
    });
    mocks.sourceCreate.mockResolvedValue({ id: 'source-1' });
    mocks.sourceFindMany.mockResolvedValue([]);
    mocks.sourceFindUnique.mockResolvedValue({ id: 'source-1', courseVersionId: versionId, revokedAt: null });
    mocks.sourceUpdateMany.mockResolvedValue({ count: 1 });
    mocks.sourceCount.mockResolvedValue(1);
    mocks.enrollmentUpdateMany.mockResolvedValue({ count: 1 });
    mocks.certificateUpdateMany.mockResolvedValue({ count: 0 });
    mocks.outboxFindUnique.mockResolvedValue(null);
    mocks.outboxUpsert.mockImplementation(async ({ create }: { create: { dedupeKey: string } }) => ({ id: create.dedupeKey }));
    mocks.getCourseVersionById.mockResolvedValue({
      id: versionId, courseId: contentId, status: 'PUBLISHED', creatorContentDocument: contentDocument(),
    });
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      $queryRaw: vi.fn(),
      creatorPathEnrollmentManifest: { findUnique: mocks.manifestFindUnique, create: mocks.manifestCreate },
      enrollment: { findUnique: mocks.enrollmentFindUnique, create: mocks.enrollmentCreate, updateMany: mocks.enrollmentUpdateMany },
      enrollmentEntitlementSource: {
        create: mocks.sourceCreate,
        findMany: mocks.sourceFindMany,
        findUnique: mocks.sourceFindUnique,
        updateMany: mocks.sourceUpdateMany,
        count: mocks.sourceCount,
      },
      certificate: { updateMany: mocks.certificateUpdateMany },
      outboxEvent: { findUnique: mocks.outboxFindUnique, upsert: mocks.outboxUpsert },
    }));
  });

  it('grants a version-pinned Content line once and records an immutable Path manifest', async () => {
    await handleCreatorPathOrderCompletedEvent(prisma, completedEvent());

    expect(mocks.enrollmentCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'learner-1', courseId: contentId, courseVersionId: versionId, orderId: null,
    }) });
    expect(mocks.sourceCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      sourceType: 'PATH_ORDER', sourceId: orderId, sourceLineId: 'line-1', courseVersionId: versionId,
    }) });
    expect(mocks.manifestCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      requestKey: orderId,
      sourceOrderId: orderId,
      manifest: expect.objectContaining({ pathId, pathRevision: 2 }),
    }) });
    expect(mocks.outboxUpsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ dedupeKey: `learning.enrollment.created:${orderId}:${contentId}` }),
    }));
  });

  it('does not duplicate enrollment or entitlement sources when the same completion event is delivered again', async () => {
    const event = completedEvent();
    const validated = CreatorPathOrderCompletedSchema.parse(event.data);
    const requestHash = createHash('sha256').update(JSON.stringify(validated)).digest('hex');
    mocks.manifestFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ requestHash });

    await handleCreatorPathOrderCompletedEvent(prisma, event);
    await handleCreatorPathOrderCompletedEvent(prisma, event);

    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.enrollmentCreate).toHaveBeenCalledOnce();
    expect(mocks.sourceCreate).toHaveBeenCalledOnce();
    expect(mocks.outboxUpsert.mock.calls.map(([args]) => args.create.topic)).toEqual([
      'learning.enrollment.created', 'learning.path.enrolled.v1',
    ]);
    expect(mocks.manifestCreate).toHaveBeenCalledOnce();
  });

  it('keeps an already owned Content version while granting only the new line in a mixed Path order', async () => {
    const ownedContentId = '55555555-5555-4555-8555-555555555555';
    const ownedVersionId = '66666666-6666-4666-8666-666666666666';
    const newContentId = '77777777-7777-4777-8777-777777777777';
    const newVersionId = '88888888-8888-4888-8888-888888888888';
    const existingEnrollment = {
      id: 'existing-enrollment', userId: 'learner-1', courseId: ownedContentId,
      courseVersionId: ownedVersionId, orderId: 'legacy-order', revokedAt: null,
    };
    const event = {
      ...completedEvent(),
      data: {
        ...completedEvent().data,
        entries: [
          {
            line_id: 'owned-line', content_id: ownedContentId, course_version_id: versionId,
            content_title: 'Owned snapshot', content_slug: 'owned-snapshot', unit_price_vnd: 50_000,
            charged_amount_vnd: 0, access_at_quote: 'ALREADY_OWNED',
          },
          {
            line_id: 'new-line', content_id: newContentId, course_version_id: newVersionId,
            content_title: 'New snapshot', content_slug: 'new-snapshot', unit_price_vnd: 50_000,
            charged_amount_vnd: 50_000, access_at_quote: 'NEW',
          },
        ],
        amount: 50_000,
      },
    } as const;
    mocks.enrollmentFindUnique.mockResolvedValueOnce(existingEnrollment).mockResolvedValueOnce(null);
    mocks.enrollmentCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'new-enrollment', ...data, revokedAt: null,
    }));
    mocks.getCourseVersionById.mockImplementation(async (requestedVersionId: string) => ({
      id: requestedVersionId,
      courseId: requestedVersionId === versionId ? ownedContentId : newContentId,
      status: 'PUBLISHED',
      creatorContentDocument: contentDocument(),
    }));

    await handleCreatorPathOrderCompletedEvent(prisma, event);

    expect(mocks.enrollmentCreate).toHaveBeenCalledOnce();
    expect(mocks.enrollmentCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'learner-1', courseId: newContentId, courseVersionId: newVersionId, orderId: null,
    }) });
    expect(mocks.sourceCreate).toHaveBeenCalledOnce();
    expect(mocks.sourceCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      sourceType: 'PATH_ORDER', sourceId: orderId, sourceLineId: 'new-line', courseVersionId: newVersionId,
    }) });
    expect(mocks.manifestCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      manifest: expect.objectContaining({ entries: [
        expect.objectContaining({
          contentId: ownedContentId, requestedCourseVersionId: versionId,
          learnedCourseVersionId: ownedVersionId, accessAtPurchase: 'ALREADY_OWNED',
        }),
        expect.objectContaining({
          contentId: newContentId, requestedCourseVersionId: newVersionId,
          learnedCourseVersionId: newVersionId, accessAtPurchase: 'GRANTED',
        }),
      ] }),
    }) });
  });

  it('emits a distinct Course enrollment signal for every newly unlocked Content in one Path order', async () => {
    const secondContentId = '99999999-9999-4999-8999-999999999999';
    const secondVersionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const event = {
      ...completedEvent(),
      data: {
        ...completedEvent().data,
        entries: [
          completedEvent().data.entries[0],
          {
            line_id: 'line-2',
            content_id: secondContentId,
            course_version_id: secondVersionId,
            content_title: 'Second Content',
            content_slug: 'second-content',
            unit_price_vnd: 50_000,
            charged_amount_vnd: 50_000,
            access_at_quote: 'NEW',
          },
        ],
        amount: 100_000,
      },
    } as const;
    mocks.getCourseVersionById.mockImplementation(async (requestedVersionId: string) => ({
      id: requestedVersionId,
      courseId: requestedVersionId === versionId ? contentId : secondContentId,
      status: 'PUBLISHED',
      creatorContentDocument: contentDocument(),
    }));
    mocks.enrollmentCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: `enrollment-${String(data.courseId)}`,
      ...data,
      revokedAt: null,
    }));

    await handleCreatorPathOrderCompletedEvent(prisma, event);

    expect(mocks.enrollmentCreate).toHaveBeenCalledTimes(2);
    expect(mocks.outboxUpsert).toHaveBeenCalledTimes(3);
    expect(mocks.outboxUpsert.mock.calls.map(([args]) => args.create.dedupeKey)).toEqual([
      `learning.enrollment.created:${orderId}:${contentId}`,
      `learning.enrollment.created:${orderId}:${secondContentId}`,
      `learning.path.enrolled.v1:${orderId}`,
    ]);
  });

  it('grants every Content in a 12-entry paid Path without exceeding the Course read capacity', async () => {
    const entries = Array.from({ length: 12 }, (_, index) => {
      const suffix = String(index + 1).padStart(12, '0');
      return {
        line_id: `line-${index + 1}`,
        content_id: `30000000-0000-4000-8000-${suffix}`,
        course_version_id: `40000000-0000-4000-8000-${suffix}`,
        content_title: `Content ${index + 1}`,
        content_slug: `content-${index + 1}`,
        unit_price_vnd: 1000,
        charged_amount_vnd: 1000,
        access_at_quote: 'NEW' as const,
      };
    });
    const event = {
      ...completedEvent(),
      data: {
        ...completedEvent().data,
        entries,
        content_order: entries.map((entry) => entry.content_id),
        amount: entries.length * 1000,
      },
    } as const;

    let activeLookups = 0;
    let peakLookups = 0;
    mocks.getCourseVersionById.mockImplementation(async (requestedVersionId: string) => {
      if (activeLookups >= 8) return null;
      activeLookups += 1;
      peakLookups = Math.max(peakLookups, activeLookups);
      try {
        await new Promise((resolve) => setTimeout(resolve, 0));
        const requestedEntry = entries.find((entry) => entry.course_version_id === requestedVersionId)!;
        return {
          id: requestedVersionId,
          courseId: requestedEntry.content_id,
          status: 'PUBLISHED',
          creatorContentDocument: contentDocument(),
        };
      } finally {
        activeLookups -= 1;
      }
    });
    mocks.enrollmentCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: `enrollment-${String(data.courseId)}`,
      ...data,
      revokedAt: null,
    }));

    await handleCreatorPathOrderCompletedEvent(prisma, event);

    expect(peakLookups).toBeLessThanOrEqual(4);
    expect(mocks.getCourseVersionById).toHaveBeenCalledTimes(12);
    expect(mocks.enrollmentCreate).toHaveBeenCalledTimes(12);
    expect(mocks.sourceCreate).toHaveBeenCalledTimes(12);
    const topics = mocks.outboxUpsert.mock.calls.map(([args]) => args.create.topic);
    expect(topics.filter(topic => topic === 'learning.enrollment.created')).toHaveLength(12);
    expect(topics.filter(topic => topic === 'learning.path.enrolled.v1')).toHaveLength(1);
    expect(mocks.manifestCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      requestKey: orderId,
      manifest: expect.objectContaining({ entries: expect.arrayContaining(entries.map((entry) => expect.objectContaining({
        contentId: entry.content_id,
        requestedCourseVersionId: entry.course_version_id,
        learnedCourseVersionId: entry.course_version_id,
        accessAtPurchase: 'GRANTED',
      }))) }),
    }) });
  });

  it('gives a fixed purchase its own source while retaining an already-owned Content pin', async () => {
    const event = completedEvent();
    mocks.enrollmentFindUnique.mockResolvedValue({ id: 'trial-enrollment', userId: 'learner-1', courseId: contentId, courseVersionId: versionId, revokedAt: null });
    await handleCreatorPathOrderCompletedEvent(prisma, { ...event, data: { ...event.data,
      pricing_model: 'PATH_FIXED', path_price_vnd: 125000, amount: 125000,
      entries: event.data.entries.map(entry => ({ ...entry, unit_price_vnd: 0, charged_amount_vnd: 0, access_at_quote: 'ALREADY_OWNED' as const })),
    } });
    expect(mocks.enrollmentCreate).not.toHaveBeenCalled();
    expect(mocks.sourceCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ enrollmentId: 'trial-enrollment', sourceId: orderId, courseVersionId: versionId }) });
  });

  it.each(['PATH_FIXED', undefined] as const)('refunds later-added Content sources for %s Path purchases', async (pricingModel) => {
    mocks.sourceFindMany.mockResolvedValue([{ sourceLineId: 'path-update:later', courseVersionId: versionId, enrollment: { courseId: contentId } }]);
    mocks.enrollmentFindUnique.mockResolvedValue({ id: 'enrollment-1', orderId: null, revokedAt: null });
    mocks.sourceCount.mockResolvedValue(0);
    await handleCreatorPathOrderRefundedEvent(prisma, { event_id: 'refund-fixed', trace_id: 'trace', data: {
      ...(pricingModel ? { pricing_model: pricingModel } : {}), order_id: orderId, user_id: 'learner-1', creator_path_id: pathId,
      path_revision: 2, path_fingerprint: 'original', entries: [{ line_id: 'original', content_id: contentId, course_version_id: versionId, access_at_quote: 'ALREADY_OWNED' }],
      refund_reason: 'Development refund', refunded_at: new Date().toISOString(),
    } });
    expect(mocks.sourceFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { sourceType: 'PATH_ORDER', sourceId: orderId, ...(pricingModel ? {} : { sourceLineId: { startsWith: 'path-update:' } }) } }));
    expect(mocks.sourceFindUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { sourceType_sourceId_sourceLineId: expect.objectContaining({ sourceLineId: 'path-update:later' }) } }));
    expect(mocks.enrollmentUpdateMany).toHaveBeenCalledOnce();
  });

  it('refunds only this Path source and preserves access supplied by another purchase', async () => {
    mocks.enrollmentFindUnique.mockResolvedValue({
      id: 'enrollment-1', userId: 'learner-1', courseId: contentId, courseVersionId: versionId, orderId: null, revokedAt: null,
    });
    mocks.sourceCount.mockResolvedValue(1);

    await handleCreatorPathOrderRefundedEvent(prisma, {
      event_id: 'path-refund-event-1',
      trace_id: 'trace-path-refund',
      data: {
        order_id: orderId,
        user_id: 'learner-1',
        creator_path_id: pathId,
        path_revision: 2,
        path_fingerprint: 'path-fingerprint',
        entries: [{ line_id: 'line-1', content_id: contentId, course_version_id: versionId, access_at_quote: 'NEW' }],
        refund_reason: 'Full Path refund',
        refunded_at: '2026-10-27T01:00:00.000Z',
      },
    });

    expect(mocks.sourceUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'source-1', revokedAt: null },
      data: expect.objectContaining({ revocationReason: 'Full Path refund' }),
    }));
    expect(mocks.enrollmentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });
});
