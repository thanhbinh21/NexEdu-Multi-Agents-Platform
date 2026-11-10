import { beforeEach, describe, expect, it, vi } from 'vitest';

const findFirst = vi.fn();
const findUnique = vi.fn();
const create = vi.fn();
const update = vi.fn();
const updateMany = vi.fn();
const transaction = vi.fn();
const entitlementSourceUpsert = vi.fn();
const entitlementSourceFindUnique = vi.fn();
const entitlementSourceUpdateMany = vi.fn();
const entitlementSourceCount = vi.fn();
const enqueueEnrollmentCreatedOutbox = vi.fn();
const getCourseById = vi.fn();
const reconcileEnrollment = vi.hoisted(() => vi.fn());

vi.mock('../../src/infrastructure/messaging/outbox.js', () => ({
  enqueueEnrollmentCreatedOutbox,
}));

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({ getCourseById }));
vi.mock('../../src/modules/learning/completion.service.js', () => ({
  CompletionService: class {
    reconcileEnrollment(...args: unknown[]) {
      return reconcileEnrollment(...args);
    }
  },
}));

vi.mock('../../src/generated/prisma/index.js', () => {
  class PrismaClientKnownRequestError extends Error {
    code: string;
    clientVersion: string;
    constructor(message: string, options: { code: string; clientVersion?: string }) {
      super(message);
      this.name = 'PrismaClientKnownRequestError';
      this.code = options.code;
      this.clientVersion = options.clientVersion || 'test';
    }
  }
  return {
    Prisma: { PrismaClientKnownRequestError },
  };
});

vi.mock('@lms/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
  },
}));

const {
  handlePaymentOrderCompletedEvent,
  handlePaymentOrderRefundedEvent,
  InvalidPaymentOrderCompletedEventError,
  InvalidPaymentOrderRefundedEventError,
} = await import(
  '../../src/infrastructure/messaging/kafka-consumer.js'
);

const prisma = {
  enrollment: { findFirst, findUnique, create, update },
  enrollmentEntitlementSource: {
    upsert: entitlementSourceUpsert,
    findUnique: entitlementSourceFindUnique,
    updateMany: entitlementSourceUpdateMany,
    count: entitlementSourceCount,
  },
  certificate: { updateMany },
  $transaction: transaction,
} as never;

function validPaymentEvent(overrides: Record<string, unknown> = {}) {
  return {
    event_id: 'payment-event-1',
    trace_id: 'trace-1',
    data: {
      order_id: '11111111-1111-4111-8111-111111111111',
      user_id: 'user-1',
      course_id: '22222222-2222-4222-8222-222222222222',
      instructor_id: 'instructor-1',
      amount: 100000,
      currency: 'VND',
      payment_method: 'sepay' as const,
      payment_reference: 'NEXEDU-ORDER-1',
      provider_transaction_id: 'sepay-transaction-1',
      paid_at: '2026-05-23T00:00:05.000Z',
      course_version_id: '33333333-3333-4333-8333-333333333333',
      ...overrides,
    },
  };
}

describe('handlePaymentOrderCompletedEvent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn({
      $queryRaw: vi.fn(),
      enrollment: { findUnique, create, update },
      enrollmentEntitlementSource: { upsert: entitlementSourceUpsert, findUnique: entitlementSourceFindUnique, updateMany: entitlementSourceUpdateMany, count: entitlementSourceCount },
      certificate: { updateMany },
    }));
    getCourseById.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      status: 'PUBLISHED',
      activeVersionId: '33333333-3333-4333-8333-333333333333',
    });
  });

  it('returns ENROLLMENT_ALREADY_EXISTS when enrollment is present (idempotent)', async () => {
    findFirst.mockResolvedValue({
      id: 'enr-existing', orderId: '11111111-1111-4111-8111-111111111111',
      userId: 'user-1', courseId: '22222222-2222-4222-8222-222222222222',
      courseVersionId: '33333333-3333-4333-8333-333333333333', revokedAt: null,
    });
    reconcileEnrollment.mockResolvedValue(undefined);

    const result = await handlePaymentOrderCompletedEvent(prisma, validPaymentEvent());

    expect(result).toBe('ENROLLMENT_ALREADY_EXISTS');
    expect(transaction).toHaveBeenCalledOnce();
    expect(entitlementSourceUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceType_sourceId_sourceLineId: { sourceType: 'LEGACY_ORDER', sourceId: '11111111-1111-4111-8111-111111111111', sourceLineId: '22222222-2222-4222-8222-222222222222' } },
    }));
    expect(reconcileEnrollment).toHaveBeenCalledWith('enr-existing', 'trace-1');
  });

  it('creates enrollment + outbox when new order payment completes', async () => {
    findFirst.mockResolvedValue(null);
    const enrolledAt = new Date('2026-05-23T00:00:05.000Z');
    create.mockResolvedValue({
      id: 'enr-new',
      enrolledAt,
    });
    enqueueEnrollmentCreatedOutbox.mockResolvedValue({ id: 'outbox-1', created: true });
    transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        enrollment: { create },
        enrollmentEntitlementSource: { upsert: entitlementSourceUpsert },
      };
      return fn(tx);
    });

    const result = await handlePaymentOrderCompletedEvent(prisma, validPaymentEvent());

    expect(result).toBe('ENROLLMENT_CREATED');
    expect(create).toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ courseVersionId: '33333333-3333-4333-8333-333333333333' }),
    }));
    expect(enqueueEnrollmentCreatedOutbox).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ order_id: '11111111-1111-4111-8111-111111111111' }),
      'trace-1',
      'payment-event-1',
    );
  });

  it('reactivates a revoked enrollment for a new paid order', async () => {
    findFirst.mockResolvedValue({
      id: 'enr-revoked', orderId: 'old-order', userId: 'user-1',
      courseId: '22222222-2222-4222-8222-222222222222', revokedAt: new Date('2026-08-28T00:00:00.000Z'),
    });
    update.mockResolvedValue({ id: 'enr-revoked', enrolledAt: new Date('2026-05-23T00:00:05.000Z') });
    enqueueEnrollmentCreatedOutbox.mockResolvedValue({ id: 'outbox-reactivated', created: true });
    transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn({ enrollment: { update }, enrollmentEntitlementSource: { upsert: entitlementSourceUpsert } }));

    const result = await handlePaymentOrderCompletedEvent(prisma, validPaymentEvent({ order_id: '44444444-4444-4444-8444-444444444444' }));

    expect(result).toBe('ENROLLMENT_REACTIVATED');
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'enr-revoked' },
      data: expect.objectContaining({ orderId: '44444444-4444-4444-8444-444444444444', revokedAt: null, revocationReason: null }),
    }));
    expect(reconcileEnrollment).toHaveBeenCalledWith('enr-revoked', 'trace-1');
  });

  it('retries rebuy completion reconciliation after reactivation committed', async () => {
    const activeOrderId = '44444444-4444-4444-8444-444444444444';
    findFirst
      .mockResolvedValueOnce({
        id: 'enr-revoked', orderId: 'old-order', userId: 'user-1',
        courseId: '22222222-2222-4222-8222-222222222222', courseVersionId: '33333333-3333-4333-8333-333333333333',
        revokedAt: new Date('2026-08-28T00:00:00.000Z'),
      })
      .mockResolvedValueOnce({
        id: 'enr-revoked', orderId: activeOrderId, userId: 'user-1',
        courseId: '22222222-2222-4222-8222-222222222222', courseVersionId: '33333333-3333-4333-8333-333333333333',
        revokedAt: null,
      });
    update.mockResolvedValue({ id: 'enr-revoked', enrolledAt: new Date('2026-05-23T00:00:05.000Z') });
    enqueueEnrollmentCreatedOutbox.mockResolvedValue({ id: 'outbox-reactivated', created: true });
    transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn({ enrollment: { update }, enrollmentEntitlementSource: { upsert: entitlementSourceUpsert } }));
    reconcileEnrollment.mockRejectedValueOnce(new Error('Course service unavailable')).mockResolvedValueOnce(undefined);

    await expect(handlePaymentOrderCompletedEvent(prisma, validPaymentEvent({ order_id: activeOrderId })))
      .rejects.toThrow('Course service unavailable');
    const retryResult = await handlePaymentOrderCompletedEvent(prisma, validPaymentEvent({ order_id: activeOrderId }));

    expect(retryResult).toBe('ENROLLMENT_ALREADY_EXISTS');
    expect(reconcileEnrollment).toHaveBeenCalledTimes(2);
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('rejects a paid enrollment event without a pinned course version', async () => {
    findFirst.mockResolvedValue(null);

    await expect(handlePaymentOrderCompletedEvent(prisma, validPaymentEvent({ course_version_id: undefined })))
      .rejects.toMatchObject({ name: 'InvalidPaymentOrderCompletedEventError' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('maps unique constraint race (P2002) to ENROLLMENT_ALREADY_EXISTS', async () => {
    const { Prisma } = await import('../../src/generated/prisma/index.js');
    findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'enr-race', orderId: '11111111-1111-4111-8111-111111111111' });

    transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    const result = await handlePaymentOrderCompletedEvent(prisma, validPaymentEvent());
    expect(result).toBe('ENROLLMENT_ALREADY_EXISTS');
  });

  it('throws on invalid payment payload', async () => {
    await expect(
      handlePaymentOrderCompletedEvent(prisma, {
        trace_id: 't',
        data: { order_id: 'not-a-uuid' } as never,
      }),
    ).rejects.toBeInstanceOf(InvalidPaymentOrderCompletedEventError);
  });

  it('revokes the entitlement and issued certificates when a refund is processed', async () => {
    findFirst.mockResolvedValue({
      id: 'enr-paid', orderId: '11111111-1111-4111-8111-111111111111',
      userId: 'user-1', courseId: '22222222-2222-4222-8222-222222222222',
      courseVersionId: '33333333-3333-4333-8333-333333333333', revokedAt: null,
    });
    update.mockResolvedValue({ id: 'enr-paid', revokedAt: new Date('2026-08-29T00:00:00.000Z') });
    findUnique.mockResolvedValue({
      id: 'enr-paid', orderId: '11111111-1111-4111-8111-111111111111',
      userId: 'user-1', courseId: '22222222-2222-4222-8222-222222222222',
      courseVersionId: '33333333-3333-4333-8333-333333333333', revokedAt: null,
    });
    updateMany.mockResolvedValue({ count: 1 });
    transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn({
      $queryRaw: vi.fn(),
      enrollment: { findUnique, updateMany },
      enrollmentEntitlementSource: { findUnique: entitlementSourceFindUnique, updateMany: entitlementSourceUpdateMany, count: entitlementSourceCount },
      certificate: { updateMany },
    }));

    const result = await handlePaymentOrderRefundedEvent(prisma, {
      event_id: 'refund-event-1', trace_id: 'trace-refund', data: {
        order_id: '11111111-1111-4111-8111-111111111111',
        user_id: 'user-1',
        course_id: '22222222-2222-4222-8222-222222222222',
        course_version_id: '33333333-3333-4333-8333-333333333333',
        refund_reason: 'Customer requested a refund',
        refunded_at: '2026-08-29T00:00:00.000Z',
      },
    });

    expect(result).toBe('ENTITLEMENT_REVOKED');
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'enr-paid', revokedAt: null },
      data: expect.objectContaining({ revocationReason: 'Customer requested a refund' }),
    }));
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { enrollmentId: 'enr-paid', status: 'ISSUED' },
      data: expect.objectContaining({ status: 'REVOKED' }),
    }));
  });

  it('rejects a refund event whose order ownership does not match the enrollment', async () => {
    findUnique.mockResolvedValue({
      id: 'enr-paid',
      orderId: '11111111-1111-4111-8111-111111111111',
      userId: 'different-user',
      courseId: '22222222-2222-4222-8222-222222222222',
      courseVersionId: '33333333-3333-4333-8333-333333333333',
      revokedAt: null,
    });

    await expect(handlePaymentOrderRefundedEvent(prisma, {
      event_id: 'refund-event-mismatch',
      trace_id: 'trace-refund-mismatch',
      data: {
        order_id: '11111111-1111-4111-8111-111111111111',
        user_id: 'user-1',
        course_id: '22222222-2222-4222-8222-222222222222',
        course_version_id: '33333333-3333-4333-8333-333333333333',
        refund_reason: 'Customer requested a refund',
        refunded_at: '2026-08-29T00:00:00.000Z',
      },
    })).rejects.toBeInstanceOf(InvalidPaymentOrderRefundedEventError);
    expect(update).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('ignores a refund event for an order superseded by a newer enrollment order', async () => {
    findUnique.mockResolvedValue({
        id: 'enr-current',
        orderId: '44444444-4444-4444-8444-444444444444',
        userId: 'user-1',
        courseId: '22222222-2222-4222-8222-222222222222',
      });

    const result = await handlePaymentOrderRefundedEvent(prisma, {
      event_id: 'refund-event-stale',
      trace_id: 'trace-refund-stale',
      data: {
        order_id: '11111111-1111-4111-8111-111111111111',
        user_id: 'user-1',
        course_id: '22222222-2222-4222-8222-222222222222',
        course_version_id: '33333333-3333-4333-8333-333333333333',
        refund_reason: 'Customer requested a refund',
        refunded_at: '2026-08-29T00:00:00.000Z',
      },
    });

    expect(result).toBe('REFUND_IGNORED_STALE_ORDER');
    expect(update).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});
