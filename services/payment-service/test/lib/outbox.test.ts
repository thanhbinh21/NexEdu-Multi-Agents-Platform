import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prisma.js', () => ({ default: {} }));
vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createProducer: vi.fn(),
  publishEvent: vi.fn(),
}));

import { enqueuePaymentCompletedOutbox, enqueuePaymentRefundedOutbox } from '../../src/lib/outbox.js';

const event = {
  order_id: '11111111-1111-4111-8111-111111111111',
  user_id: 'user-1',
  course_id: '22222222-2222-4222-8222-222222222222',
  course_version_id: '33333333-3333-4333-8333-333333333333',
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
      where: { dedupeKey: `payment.order.completed:${event.order_id}` },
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
      where: { dedupeKey: `payment.order.completed:${event.order_id}` },
      create: expect.objectContaining({
        topic: 'payment.order.completed',
        eventKey: event.order_id,
        dedupeKey: `payment.order.completed:${event.order_id}`,
        traceId: 'trace-2',
      }),
      update: {},
      select: { id: true },
    });
  });

  it('rejects malformed wire payload before writing outbox state', async () => {
    await expect(enqueuePaymentCompletedOutbox(tx as never, { ...event, course_version_id: '' }, 'trace-invalid'))
      .rejects.toThrow('Invalid payment.order.completed payload');
    expect(tx.outboxEvent.findUnique).not.toHaveBeenCalled();
    expect(tx.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('creates a deduplicated refund outbox event', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue(null);
    tx.outboxEvent.upsert.mockResolvedValue({ id: 'outbox-refund' });

    await expect(enqueuePaymentRefundedOutbox(tx as never, {
      order_id: event.order_id,
      user_id: 'user-1',
      course_id: event.course_id,
      course_version_id: event.course_version_id,
      refund_reason: 'Customer requested a refund',
      refunded_at: '2026-08-29T00:00:00.000Z',
    }, 'trace-refund')).resolves.toEqual({ id: 'outbox-refund', created: true });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: `payment.order.refunded:${event.order_id}` },
      create: expect.objectContaining({
        topic: 'payment.order.refunded.v1',
        eventKey: event.order_id,
        dedupeKey: `payment.order.refunded:${event.order_id}`,
      }),
    }));
  });
});
