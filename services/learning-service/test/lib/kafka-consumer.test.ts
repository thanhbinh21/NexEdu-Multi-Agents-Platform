import { beforeEach, describe, expect, it, vi } from 'vitest';

const findFirst = vi.fn();
const create = vi.fn();
const transaction = vi.fn();
const enqueueEnrollmentCreatedOutbox = vi.fn();
const getCourseById = vi.fn();

vi.mock('../../src/lib/prisma.js', () => ({
  default: {
    enrollment: {
      findFirst,
      create,
    },
    $transaction: transaction,
  },
}));

vi.mock('../../src/lib/outbox.js', () => ({
  enqueueEnrollmentCreatedOutbox,
}));

vi.mock('../../src/lib/course-client.js', () => ({ getCourseById }));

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

const { handlePaymentOrderCompletedEvent, InvalidPaymentOrderCompletedEventError } = await import(
  '../../src/lib/kafka-consumer.js'
);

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
    getCourseById.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      status: 'PUBLISHED',
      activeVersionId: '33333333-3333-4333-8333-333333333333',
    });
  });

  it('returns ENROLLMENT_ALREADY_EXISTS when enrollment is present (idempotent)', async () => {
    findFirst.mockResolvedValue({ id: 'enr-existing', orderId: '11111111-1111-4111-8111-111111111111' });

    const result = await handlePaymentOrderCompletedEvent(validPaymentEvent());

    expect(result).toBe('ENROLLMENT_ALREADY_EXISTS');
    expect(transaction).not.toHaveBeenCalled();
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
      };
      return fn(tx);
    });

    const result = await handlePaymentOrderCompletedEvent(validPaymentEvent());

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

  it('rejects a paid enrollment event without a pinned course version', async () => {
    findFirst.mockResolvedValue(null);

    await expect(handlePaymentOrderCompletedEvent(validPaymentEvent({ course_version_id: undefined })))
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

    const result = await handlePaymentOrderCompletedEvent(validPaymentEvent());
    expect(result).toBe('ENROLLMENT_ALREADY_EXISTS');
  });

  it('throws on invalid payment payload', async () => {
    await expect(
      handlePaymentOrderCompletedEvent({
        trace_id: 't',
        data: { order_id: 'not-a-uuid' } as never,
      }),
    ).rejects.toBeInstanceOf(InvalidPaymentOrderCompletedEventError);
  });
});
