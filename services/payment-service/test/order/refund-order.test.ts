import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('@lms/nestjs-common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/nestjs-common')>();
  return {
    ...actual,
    verifyAdminCapability: vi.fn().mockResolvedValue({ allowed: true, code: 200, message: 'OK', grantId: 'grant-1' }),
    consumeAdminReauthProof: vi.fn().mockResolvedValue({ valid: true, code: 200, message: 'OK', proofId: 'proof-1' }),
  };
});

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
    id: 'order-1', userId: 'learner-1', productType: 'COURSE', creatorPathId: null, courseId: 'course-1', courseVersionId: 'version-1',
    instructorId: 'instructor-1', courseTitle: 'Course', amount: { toNumber: () => 100_000 }, currency: 'VND',
    status: 'COMPLETED', paymentMethod: 'SEPAY', paymentCode: 'NEXEDU-1', paymentQrUrl: null,
    paidAt: new Date('2026-08-20T00:00:00.000Z'), expiresAt: null,
    createdAt: new Date('2026-08-20T00:00:00.000Z'), updatedAt: new Date('2026-08-20T00:00:00.000Z'),
    ...overrides,
  };
}

function createRefund(overrides: Record<string, unknown> = {}) {
  return {
    id: 'refund-1', orderId: 'order-1', status: 'EXECUTION_PENDING',
    reason: 'Customer requested a refund', providerReference: null,
    ...overrides,
  };
}

describe('OrderController refund settlement', () => {
  let prisma: any;
  let controller: InstanceType<typeof OrderController>;
  let refund: ReturnType<typeof createRefund>;
  let order: ReturnType<typeof createOrder>;
  let eventLog: string[];

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED', 'false');
    vi.clearAllMocks();
    eventLog = [];
    order = createOrder();
    refund = createRefund();
    prisma = {
      order: {
        findUnique: vi.fn(async () => { eventLog.push('order-read'); return order; }),
        updateMany: vi.fn(async (_args: unknown) => ({ count: 1 })),
      },
      refund: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.providerReference) return null;
          eventLog.push('refund-read');
          return refund;
        }),
        update: vi.fn(async ({ data }: any) => ({ ...refund, ...data })),
        create: vi.fn(async ({ data }: any) => ({ id: 'refund-1', orderId: 'order-1', ...data })),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      refundEvent: {
        create: vi.fn().mockResolvedValue({ id: 'refund-event-1' }),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      instructorEarning: {
        findUnique: vi.fn(async () => { eventLog.push('earning-read'); return { status: 'AVAILABLE', payoutAllocations: [] }; }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $queryRaw: vi.fn(async () => { eventLog.push('earning-lock'); return []; }),
      $transaction: vi.fn((callback: (tx: any) => unknown) => callback(prisma)),
    };
    lockOrderForEventAppend.mockImplementation(async (_tx: unknown, orderId: string) => {
      eventLog.push(`order-lock:${orderId}`);
    });
    appendOrderEvents.mockResolvedValue(undefined);
    enqueuePaymentRefundedOutbox.mockResolvedValue({ id: 'refund-outbox-1', created: true });
    controller = new OrderController(prisma);
  });

  it('keeps refund confirmation safe-off in development unless explicitly opted in', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED', undefined);
    const response = createResponse();

    const result = await controller.confirmRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-development-safe-off', 'x-user-id': 'admin-1' },
      body: { settlementReference: 'bank-ref-1' },
    } as any, response);

    expect(result).toMatchObject({
      success: false,
      code: 503,
      message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    });
    expect(response.status).toHaveBeenCalledWith(503);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.refund.update).not.toHaveBeenCalled();
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
    expect(prisma.refundEvent.create).not.toHaveBeenCalled();
    expect(appendOrderEvents).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });

  it('locks and reloads the order before confirming a refund, then writes one truthful audit trail', async () => {
    const response = createResponse();

    const result = await controller.confirmRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-confirm', 'x-user-id': 'admin-1' },
      body: { settlementReference: 'bank-ref-1' },
    } as any, response);

    expect(result).toMatchObject({
      success: true,
      message: 'Operator refund reference recorded; provider settlement remains unverified',
      data: { status: 'CONFIRMED' },
    });
    expect(lockOrderForEventAppend).toHaveBeenCalledWith(prisma, 'order-1');
    expect(eventLog.indexOf('order-lock:order-1')).toBeLessThan(eventLog.lastIndexOf('refund-read'));
    expect(eventLog.indexOf('order-lock:order-1')).toBeLessThan(eventLog.indexOf('order-read'));
    expect(eventLog.indexOf('earning-lock')).toBeLessThan(eventLog.indexOf('earning-read'));
    expect(prisma.order.updateMany).toHaveBeenCalledWith({ where: { id: 'order-1', status: 'COMPLETED' }, data: { status: 'REFUNDED' } });
    expect(prisma.instructorEarning.updateMany).toHaveBeenCalledWith({
      where: { orderId: 'order-1', status: 'AVAILABLE' },
      data: { status: 'REFUNDED' },
    });
    expect(appendOrderEvents).toHaveBeenCalledWith(prisma, 'order-1', [expect.objectContaining({
      eventType: 'ORDER_REFUNDED',
      payload: expect.objectContaining({ orderId: 'order-1', refundId: 'refund-1' }),
      metadata: expect.objectContaining({ evidenceOrigin: 'OPERATOR_REFERENCE', providerVerified: false }),
    })]);
    expect(prisma.refund.update).toHaveBeenCalledWith({
      where: { id: 'refund-1' },
      data: expect.objectContaining({ status: 'CONFIRMED', providerReference: 'bank-ref-1' }),
    });
    expect(prisma.refundEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      status: 'CONFIRMED', settlementReference: 'bank-ref-1',
      reason: 'Operator supplied settlement reference; provider settlement was not independently verified',
      metadata: expect.objectContaining({ evidenceOrigin: 'OPERATOR_REFERENCE', providerVerified: false }),
    }) });
    expect(enqueuePaymentRefundedOutbox).toHaveBeenCalledWith(prisma, expect.objectContaining({
      order_id: 'order-1', external_refund_reference: 'bank-ref-1',
    }), 'trace-refund-confirm');
  });

  it('returns the existing confirmation for the same reference without duplicating events or outbox', async () => {
    refund = createRefund({ status: 'CONFIRMED', providerReference: 'bank-ref-1' });
    const response = createResponse();

    const result = await controller.confirmRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-replay', 'x-user-id': 'admin-1' },
      body: { settlementReference: 'bank-ref-1' },
    } as any, response);

    expect(result).toMatchObject({
      success: true,
      message: 'Operator refund reference already recorded; provider settlement remains unverified',
    });
    expect(lockOrderForEventAppend).toHaveBeenCalledWith(prisma, 'order-1');
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
    expect(appendOrderEvents).not.toHaveBeenCalled();
    expect(prisma.refundEvent.create).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });

  it('rejects a different reference when the refund is already confirmed', async () => {
    refund = createRefund({ status: 'CONFIRMED', providerReference: 'bank-ref-1' });
    const response = createResponse();

    const result = await controller.confirmRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-reference-conflict', 'x-user-id': 'admin-1' },
      body: { settlementReference: 'bank-ref-2' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409 });
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
    expect(appendOrderEvents).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });

  it.each([
    ['course version is missing', createOrder({ courseVersionId: null }), { status: 'AVAILABLE', payoutAllocations: [] }],
    ['order is not completed', createOrder({ status: 'PENDING' }), { status: 'AVAILABLE', payoutAllocations: [] }],
    ['payout is still pending', createOrder(), { status: 'AVAILABLE', payoutAllocations: [{ status: 'RESERVED', payout: { status: 'PENDING' } }] }],
    ['payout is approved', createOrder(), { status: 'AVAILABLE', payoutAllocations: [{ status: 'RESERVED', payout: { status: 'APPROVED' } }] }],
    ['payout is already settled', createOrder(), { status: 'WITHDRAWN', payoutAllocations: [{ status: 'SETTLED', payout: { status: 'PAID' } }] }],
  ] as const)('does not confirm when %s', async (_description, invalidOrder, earning) => {
    order = invalidOrder;
    prisma.instructorEarning.findUnique.mockResolvedValue(earning);
    const response = createResponse();

    const result = await controller.confirmRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-precondition', 'x-user-id': 'admin-1' },
      body: { settlementReference: 'bank-ref-1' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409 });
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
    expect(prisma.instructorEarning.updateMany).not.toHaveBeenCalled();
    expect(prisma.refund.update).not.toHaveBeenCalled();
    expect(appendOrderEvents).not.toHaveBeenCalled();
    expect(prisma.refundEvent.create).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });

  it('does not request a refund without a purchase-time course version', async () => {
    order = createOrder({ courseVersionId: null });
    refund = createRefund({ status: 'FAILED' });
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-refund-no-version', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409 });
    expect(prisma.refund.create).not.toHaveBeenCalled();
    expect(prisma.refundEvent.createMany).not.toHaveBeenCalled();
  });

  it('does not request a refund while an allocated payout is pending', async () => {
    refund = createRefund({ status: 'FAILED' });
    prisma.instructorEarning.findUnique.mockResolvedValue({ status: 'AVAILABLE', payoutAllocations: [{ status: 'RESERVED', payout: { status: 'PENDING' } }] });
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-refund-payout-pending', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409 });
    expect(prisma.refund.create).not.toHaveBeenCalled();
    expect(prisma.refundEvent.createMany).not.toHaveBeenCalled();
  });

  it('serializes failure against confirmation and only fails the current pending refund', async () => {
    const response = createResponse();

    const result = await controller.failRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-failed', 'x-user-id': 'admin-1' },
      body: { reason: 'Provider reports no transfer' },
    } as any, response);

    expect(result).toMatchObject({ success: true, message: 'Refund marked failed and can be retried' });
    expect(lockOrderForEventAppend).toHaveBeenCalledWith(prisma, 'order-1');
    expect(eventLog.indexOf('order-lock:order-1')).toBeLessThan(eventLog.lastIndexOf('refund-read'));
    expect(prisma.refund.update).toHaveBeenCalledWith({
      where: { id: 'refund-1' },
      data: expect.objectContaining({ status: 'FAILED', failureReason: 'Provider reports no transfer' }),
    });
    expect(prisma.refundEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      refundId: 'refund-1', status: 'FAILED', actorId: 'admin-1',
    }) });
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
    expect(appendOrderEvents).not.toHaveBeenCalled();
    expect(enqueuePaymentRefundedOutbox).not.toHaveBeenCalled();
  });

  it('does not append a second failure event after a refund leaves execution-pending', async () => {
    refund = createRefund({ status: 'FAILED' });
    const response = createResponse();

    const result = await controller.failRefund('refund-1', {
      headers: { 'x-trace-id': 'trace-refund-failure-replay', 'x-user-id': 'admin-1' },
      body: { reason: 'Provider reports no transfer' },
    } as any, response);

    expect(result).toMatchObject({ success: false, code: 409 });
    expect(lockOrderForEventAppend).toHaveBeenCalledWith(prisma, 'order-1');
    expect(prisma.refund.update).not.toHaveBeenCalled();
    expect(prisma.refundEvent.create).not.toHaveBeenCalled();
  });

  it('keeps a refund request pending until an operator records a settlement reference', async () => {
    refund = createRefund({ status: 'FAILED', reason: 'Original approved case reason' });
    const response = createResponse();

    const result = await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-refund-request', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund' },
    } as any, response);

    expect(result).toMatchObject({ success: true, code: 200, message: 'Refund requested and awaiting settlement evidence', trace_id: 'trace-refund-request' });
    expect(lockOrderForEventAppend).toHaveBeenCalledWith(prisma, 'order-1');
    expect(prisma.refund.update).toHaveBeenCalledWith({ where: { id: 'refund-1' }, data: expect.objectContaining({ status: 'EXECUTION_PENDING' }) });
    expect(prisma.refund.update.mock.calls[0][0].data).not.toHaveProperty('reason');
    expect(prisma.refundEvent.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ reason: 'Customer requested a refund', status: 'EXECUTION_PENDING' })] });
  });

  it('passes externalRefundReference when provided to refundOrderAdmin and lists order refunds via getOrderRefundsAdmin', async () => {
    refund = null as any;
    prisma.refund.findUnique.mockResolvedValue(null);
    const createRes = createResponse();
    await controller.refundOrderAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-refund-ext-ref', 'x-user-id': 'admin-1' },
      body: { refundReason: 'Customer requested a refund', externalRefundReference: 'EXT-REF-99' },
    } as any, createRes);

    expect(prisma.refund.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        providerReference: 'EXT-REF-99',
      }),
    });

    prisma.order.findUnique.mockResolvedValue({ id: 'order-1' });
    prisma.refund.findMany = vi.fn().mockResolvedValue([
      createRefund({ id: 'refund-1', status: 'EXECUTION_PENDING', amount: { toNumber: () => 100_000 }, providerReference: 'EXT-REF-99' }),
    ]);
    const listRes = createResponse();
    const listResult = await (controller as any).getOrderRefundsAdmin('order-1', {
      headers: { 'x-trace-id': 'trace-refund-list', 'x-user-id': 'admin-1' },
    } as any, listRes);

    expect(listResult).toMatchObject({
      success: true,
      data: {
        orderId: 'order-1',
        refunds: [expect.objectContaining({ id: 'refund-1', status: 'EXECUTION_PENDING', providerReference: 'EXT-REF-99' })],
      },
    });
  });
});
