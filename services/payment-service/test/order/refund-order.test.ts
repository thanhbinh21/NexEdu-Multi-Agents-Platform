import { beforeEach, describe, expect, it, vi } from 'vitest';

const appendOrderEvents = vi.hoisted(() => vi.fn());
const lockOrderForEventAppend = vi.hoisted(() => vi.fn());
const enqueuePaymentRefundedOutbox = vi.hoisted(() => vi.fn());

vi.mock('../../src/lib/order-aggregate.js', () => ({
  appendOrderEvents,
  lockOrderForEventAppend,
  ORDER_EVENT_TYPES: { ORDER_REFUNDED: 'ORDER_REFUNDED' },
}));
vi.mock('../../src/lib/outbox.js', () => ({ enqueuePaymentRefundedOutbox }));
vi.mock('../../src/lib/course-client.js', () => ({ fetchCourseById: vi.fn() }));
vi.mock('../../src/lib/sepay.js', () => ({ buildSePayPaymentInfo: vi.fn(), loadSePayConfig: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const { OrderController } = await import('../../src/order/order.controller.js');

function createResponse() {
  const response: any = {
    locals: { userId: 'admin-1' },
    status: vi.fn(),
    json: vi.fn(),
  };
  response.status.mockReturnValue(response);
  response.json.mockImplementation((body: unknown) => body);
  return response;
}

function createOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 'order-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
    instructorId: 'instructor-1', courseTitle: 'Course', amount: { toNumber: () => 100_000 }, currency: 'VND',
    status: 'COMPLETED', paymentMethod: 'SEPAY', paymentCode: 'NEXEDU-1', paymentQrUrl: null,
    paidAt: new Date('2026-08-20T00:00:00.000Z'), expiresAt: null,
    createdAt: new Date('2026-08-20T00:00:00.000Z'), updatedAt: new Date('2026-08-20T00:00:00.000Z'),
    ...overrides,
  };
}

describe('OrderController refund entitlement handoff', () => {
  let prisma: any;
  let controller: InstanceType<typeof OrderController>;

  beforeEach(() => {
    vi.clearAllMocks();
    const order = createOrder();
    prisma = {
      order: { findUnique: vi.fn().mockResolvedValue(order), update: vi.fn().mockResolvedValue({ ...order, status: 'REFUNDED' }) },
      instructorEarning: {
        findUnique: vi.fn().mockResolvedValue({ status: 'AVAILABLE', payoutAllocation: null }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $queryRaw: vi.fn(),
      $transaction: vi.fn((callback: (tx: any) => unknown) => callback(prisma)),
    };
    appendOrderEvents.mockResolvedValue(undefined);
    enqueuePaymentRefundedOutbox.mockResolvedValue({ id: 'refund-outbox-1', created: true });
    controller = new OrderController(prisma);
  });

  it('writes the refund event atomically with financial state', async () => {
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-refund', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund', externalRefundReference: 'bank-ref-1' },
    } as any, response);

    expect(result).toMatchObject({ success: true, code: 200, data: { status: 'REFUNDED' }, trace_id: 'trace-refund' });
    expect(appendOrderEvents).toHaveBeenCalledWith(expect.anything(), 'order-1', [expect.objectContaining({
      eventType: 'ORDER_REFUNDED',
    })]);
    expect(prisma.instructorEarning.updateMany).toHaveBeenCalledWith({
      where: { orderId: 'order-1', status: { in: ['PENDING', 'AVAILABLE'] } }, data: { status: 'REFUNDED' },
    });
    expect(enqueuePaymentRefundedOutbox).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      order_id: 'order-1', user_id: 'learner-1', course_id: 'course-1', course_version_id: 'version-1',
      refund_reason: 'Customer requested a refund', external_refund_reference: 'bank-ref-1',
    }), 'trace-refund');
  });

  it('refuses to refund an order without a purchase-time course version', async () => {
    prisma.order.findUnique.mockResolvedValue(createOrder({ courseVersionId: null }));
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-legacy-refund', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-legacy-refund' });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(appendOrderEvents).not.toHaveBeenCalled();
  });

  it('re-reads order after locking and treats a concurrent refund as idempotent', async () => {
    prisma.order.findUnique.mockResolvedValue(createOrder({ status: 'REFUNDED' }));
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-repeat-refund', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: true, message: 'Order already refunded' });
    expect(appendOrderEvents).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });

  it('preserves withdrawn earning state when refund follows payout', async () => {
    prisma.instructorEarning.findUnique.mockResolvedValue({ status: 'WITHDRAWN', payoutAllocation: { payout: { status: 'PAID' } } });
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-withdrawn-refund', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: true, data: { status: 'REFUNDED' } });
    expect(prisma.instructorEarning.updateMany).not.toHaveBeenCalled();
  });

  it('does not refund an order while allocated payout is pending', async () => {
    prisma.instructorEarning.findUnique.mockResolvedValue({ status: 'PENDING', payoutAllocation: { payout: { status: 'PENDING' } } });
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-payout-pending', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409 });
    expect(prisma.order.update).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });
});
