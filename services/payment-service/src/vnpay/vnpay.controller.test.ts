import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VNPayController } from './vnpay.controller.js';

const outboxMock = vi.hoisted(() => ({ enqueuePaymentCompletedOutbox: vi.fn() }));
const orderEventsMock = vi.hoisted(() => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
}));

vi.mock('../lib/outbox.js', () => outboxMock);
vi.mock('../lib/order-aggregate.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/order-aggregate.js')>();
  return { ...actual, ...orderEventsMock };
});
vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

function decimal(value: number) {
  return { toNumber: () => value };
}

function order(status = 'PENDING') {
  return {
    id: 'order-1',
    userId: 'user-1',
    courseId: 'course-1',
    courseVersionId: '33333333-3333-4333-8333-333333333333',
    instructorId: 'instructor-1',
    courseTitle: 'Course',
    amount: decimal(250_000),
    currency: 'VND',
    status,
    paymentMethod: 'VNPAY',
    vnpTxnRef: 'TXN-1',
    vnpPayUrl: null,
    vnpTransactionNo: null,
    vnpBankCode: null,
    vnpResponseCode: null,
    failureReason: null,
    paidAt: null,
    expiresAt: null,
    traceId: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function result(overrides: Record<string, unknown> = {}) {
  return {
    valid: true,
    txnRef: 'TXN-1',
    amount: 250_000,
    responseCode: '00',
    transactionStatus: '00',
    transactionNo: 'VNP-1',
    bankCode: 'NCB',
    payDate: '20260101000000',
    params: { vnp_TxnRef: 'TXN-1' },
    signature: 'test-signature',
    ...overrides,
  };
}

describe('VNPayController payment completion', () => {
  let tx: {
    vNPayAudit: { create: ReturnType<typeof vi.fn> };
    order: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    orderEvent: { findFirst: ReturnType<typeof vi.fn> };
    outboxEvent: Record<string, unknown>;
  };
  let prismaMock: { $transaction: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    tx = {
      vNPayAudit: { create: vi.fn() },
      order: {
        findUnique: vi.fn().mockResolvedValue(order()),
        update: vi.fn().mockResolvedValue({ ...order('COMPLETED'), paidAt: new Date('2026-01-01T00:00:00.000Z') }),
      },
      orderEvent: { findFirst: vi.fn().mockResolvedValue(null) },
      outboxEvent: {},
    };
    prismaMock = { $transaction: vi.fn(async (callback) => callback(tx)) };
    outboxMock.enqueuePaymentCompletedOutbox.mockResolvedValue({ id: 'outbox-1', created: true });
  });

  it('does not complete or enqueue when checksum is invalid', async () => {
    const controller = new VNPayController(prismaMock as never);
    const outcome = await controller.completePaidOrderFromVnpay({
      order: order() as never,
      kind: 'IPN',
      result: result({ valid: false }) as never,
      traceId: 'trace-1',
    });

    expect(outcome).toEqual({ status: 'CHECKSUM_INVALID' });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('does not complete or enqueue when signed amount differs from order amount', async () => {
    const controller = new VNPayController(prismaMock as never);
    const outcome = await controller.completePaidOrderFromVnpay({
      order: order() as never,
      kind: 'IPN',
      result: result({ amount: 1 }) as never,
      traceId: 'trace-2',
    });

    expect(outcome).toEqual({ status: 'AMOUNT_INVALID' });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('marks a pending order failed for a non-success transaction status', async () => {
    const controller = new VNPayController(prismaMock as never);
    const outcome = await controller.completePaidOrderFromVnpay({
      order: order() as never,
      kind: 'RETURN',
      result: result({ transactionStatus: '02' }) as never,
      traceId: 'trace-3',
    });

    expect(outcome).toEqual({ status: 'CONFIRM_FAILURE' });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: 'FAILED' }),
    });
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('is idempotent when the order is already completed', async () => {
    tx.order.findUnique.mockResolvedValue(order('COMPLETED'));
    const controller = new VNPayController(prismaMock as never);
    const outcome = await controller.completePaidOrderFromVnpay({
      order: order('COMPLETED') as never,
      kind: 'IPN',
      result: result() as never,
      traceId: 'trace-4',
    });

    expect(outcome).toEqual({ status: 'ALREADY_CONFIRMED' });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('updates the order and enqueues the event inside the same transaction callback', async () => {
    const controller = new VNPayController(prismaMock as never);
    const outcome = await controller.completePaidOrderFromVnpay({
      order: order() as never,
      kind: 'IPN',
      result: result() as never,
      traceId: 'trace-5',
    });

    expect(outcome).toEqual({ status: 'CONFIRM_SUCCESS', outboxId: 'outbox-1', outboxCreated: true });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: 'COMPLETED', vnpTransactionNo: 'VNP-1' }),
    });
    expect(outboxMock.enqueuePaymentCompletedOutbox).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ order_id: 'order-1', amount: 250_000 }),
      'trace-5',
    );
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it('propagates outbox failure so Prisma can roll back the completion transaction', async () => {
    outboxMock.enqueuePaymentCompletedOutbox.mockRejectedValue(new Error('outbox write failed'));
    const controller = new VNPayController(prismaMock as never);

    await expect(controller.completePaidOrderFromVnpay({
      order: order() as never,
      kind: 'IPN',
      result: result() as never,
      traceId: 'trace-6',
    })).rejects.toThrow('outbox write failed');
  });
});
