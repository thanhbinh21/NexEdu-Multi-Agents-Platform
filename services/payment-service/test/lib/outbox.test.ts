import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prisma.js', () => ({ default: {} }));
vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@lms/kafka-client', () => ({
  TOPICS: {
    PAYMENT_ORDER_COMPLETED: 'payment.order.completed',
    PAYMENT_ORDER_REFUNDED: 'payment.order.refunded.v1',
  },
  createProducer: vi.fn(),
  publishEvent: vi.fn(),
}));

import { enqueuePaymentCompletedOutbox, enqueuePaymentRefundedOutbox } from '../../src/lib/outbox.js';

const event = {
  order_id: 'order-1',
  user_id: 'user-1',
  course_id: 'course-1',
  instructor_id: 'instructor-1',
  amount: 250_000,
  currency: 'VND',
  payment_method: 'sepay' as const,
  payment_reference: 'NEXEDU-ORDER-1',
  provider_transaction_id: 'sepay-transaction-1',
  paid_at: '2026-01-01T00:00:00.000Z',
};

describe('payment completed outbox dedupe', () => {
  let tx: {
    outboxEvent: {
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    tx = {
      outboxEvent: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
    };
  });

  it('returns the existing event without creating a duplicate', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue({ id: 'outbox-existing' });

    await expect(enqueuePaymentCompletedOutbox(tx as never, event, 'trace-1')).resolves.toEqual({
      id: 'outbox-existing',
      created: false,
    });
    expect(tx.outboxEvent.findUnique).toHaveBeenCalledWith({
      where: { dedupeKey: 'payment.order.completed:order-1' },
      select: { id: true },
    });
    expect(tx.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('creates one pending event with an order-scoped dedupe key', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue(null);
    tx.outboxEvent.upsert.mockResolvedValue({ id: 'outbox-new' });

    await expect(enqueuePaymentCompletedOutbox(tx as never, event, 'trace-2')).resolves.toEqual({
      id: 'outbox-new',
      created: true,
    });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith({
      where: { dedupeKey: 'payment.order.completed:order-1' },
      create: expect.objectContaining({
        topic: 'payment.order.completed',
        eventKey: 'order-1',
        dedupeKey: 'payment.order.completed:order-1',
        traceId: 'trace-2',
      }),
      update: {},
      select: { id: true },
    });
  });

  it('creates a deduplicated refund outbox event', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue(null);
    tx.outboxEvent.upsert.mockResolvedValue({ id: 'outbox-refund' });

    await expect(enqueuePaymentRefundedOutbox(tx as never, {
      order_id: 'order-1',
      user_id: 'user-1',
      course_id: 'course-1',
      course_version_id: 'version-1',
      refund_reason: 'Customer requested a refund',
      refunded_at: '2026-08-29T00:00:00.000Z',
    }, 'trace-refund')).resolves.toEqual({ id: 'outbox-refund', created: true });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: 'payment.order.refunded:order-1' },
      create: expect.objectContaining({
        topic: 'payment.order.refunded.v1',
        eventKey: 'order-1',
        dedupeKey: 'payment.order.refunded:order-1',
      }),
    }));
  });
});
