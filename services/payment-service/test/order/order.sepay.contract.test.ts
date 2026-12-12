import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderController } from '../../src/order/order.controller.js';

const courseClientMock = vi.hoisted(() => ({ fetchCourseById: vi.fn(), fetchCourseByIdWithStatus: vi.fn() }));
const learningClientMock = vi.hoisted(() => ({ checkEnrollmentStatus: vi.fn() }));
const sepayMock = vi.hoisted(() => ({
  loadSePayConfig: vi.fn(),
  buildSePayPaymentInfo: vi.fn(),
}));
const orderEventsMock = vi.hoisted(() => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
}));
const runtimeSystemConfigMock = vi.hoisted(() => ({ readRuntimeSystemConfig: vi.fn() }));

vi.mock('../../src/lib/course-client.js', () => courseClientMock);
vi.mock('../../src/lib/learning-client.js', () => learningClientMock);
vi.mock('../../src/lib/sepay.js', () => sepayMock);
vi.mock('../../src/lib/order-aggregate.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/order-aggregate.js')>();
  return { ...actual, ...orderEventsMock };
});
vi.mock('@lms/nestjs-common', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/nestjs-common')>(),
  readRuntimeSystemConfig: runtimeSystemConfigMock.readRuntimeSystemConfig,
}));
vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

function response(userId = 'gateway-user-1') {
  const res = { locals: { userId }, status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockImplementation((body) => body);
  return res;
}

describe('OrderController SePay checkout contract', () => {
  let prismaMock: {
    $transaction: ReturnType<typeof vi.fn>;
    $queryRaw: ReturnType<typeof vi.fn>;
    order: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      aggregate: ReturnType<typeof vi.fn>;
      groupBy: ReturnType<typeof vi.fn>;
    };
  };
  let transactionOrderCreateMock: ReturnType<typeof vi.fn>;
  let transactionExecuteRawMock: ReturnType<typeof vi.fn>;
  let transactionOrderFindFirstMock: ReturnType<typeof vi.fn>;
  let transactionOrderLineFindFirstMock: ReturnType<typeof vi.fn>;
  let transactionOrderFindUniqueMock: ReturnType<typeof vi.fn>;
  let transactionPolicyFindFirstMock: ReturnType<typeof vi.fn>;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalDevelopmentCheckout = process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED;

  beforeEach(() => {
    vi.clearAllMocks();
    runtimeSystemConfigMock.readRuntimeSystemConfig.mockResolvedValue({
      value: true,
      provenance: 'OWNER_DB',
      updatedAt: null,
      updatedBy: null,
    });
    process.env.NODE_ENV = 'development';
    delete process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED;
    const pendingOrder = {
      id: 'order-1',
      userId: 'gateway-user-1',
      courseId: 'course-1',
      courseVersionId: '33333333-3333-4333-8333-333333333333',
      courseTitle: 'Server-authoritative course',
      amount: { toNumber: () => 250_000 },
      currency: 'VND',
      status: 'PENDING',
      paymentMethod: 'SEPAY',
      paymentCode: 'NEXEDU-ORDER-1',
      paymentQrUrl: 'https://vietqr.app/img?amount=250000',
      paidAt: null,
      expiresAt: new Date(Date.now() + 15 * 60_000),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    transactionOrderCreateMock = vi.fn().mockResolvedValue(pendingOrder);
    transactionOrderFindFirstMock = vi.fn().mockResolvedValue(null);
    transactionOrderLineFindFirstMock = vi.fn().mockResolvedValue(null);
    transactionOrderFindUniqueMock = vi.fn().mockResolvedValue(pendingOrder);
    transactionPolicyFindFirstMock = vi.fn().mockResolvedValue({
      id: 'policy-v1', version: 'creator-share.v1', revenueSharePct: 0.7, platformFeePct: 0.3,
      currency: 'VND', effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    });
    transactionExecuteRawMock = vi.fn();
    const tx = {
      $executeRaw: transactionExecuteRawMock,
      orderLine: { findFirst: transactionOrderLineFindFirstMock },
      commercialPolicy: { findFirst: transactionPolicyFindFirstMock, create: vi.fn() },
      order: {
        findFirst: transactionOrderFindFirstMock,
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: transactionOrderFindUniqueMock,
        create: transactionOrderCreateMock,
      },
    };
    prismaMock = {
      $transaction: vi.fn(async (callback) => callback(tx)),
      $queryRaw: vi.fn().mockResolvedValue([]),
      order: {
        findUnique: vi.fn().mockResolvedValue(pendingOrder),
        findMany: vi.fn().mockResolvedValue([pendingOrder]),
        count: vi.fn().mockResolvedValue(1),
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 250_000 }, _count: { _all: 1 } }),
        groupBy: vi.fn().mockResolvedValue([{ status: 'PENDING', _count: { _all: 1 } }]),
      },
    };
    learningClientMock.checkEnrollmentStatus.mockResolvedValue('NOT_ENROLLED');
    courseClientMock.fetchCourseById.mockResolvedValue({
      id: 'course-1',
      title: 'Server-authoritative course',
      instructorId: 'instructor-1',
      creatorResourceKind: 'COURSE',
      price: 250_000,
      status: 'PUBLISHED',
      activeVersionId: '33333333-3333-4333-8333-333333333333',
    });
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1', creatorResourceKind: 'COURSE',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });
    sepayMock.loadSePayConfig.mockReturnValue({ currency: 'VND' });
    sepayMock.buildSePayPaymentInfo.mockReturnValue({
      paymentCode: 'NEXEDU-ORDER-1',
      accountNumber: '0123456789',
      bankName: 'VPBank',
      accountName: 'NexEdu',
      amount: 250_000,
      currency: 'VND',
      qrCodeUrl: 'https://vietqr.app/img?amount=250000',
    });
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalDevelopmentCheckout === undefined) delete process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED;
    else process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = originalDevelopmentCheckout;
  });

  it('blocks new priced checkout in development by default before creating an order or QR', async () => {
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-dev-checkout-off' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      code: 503,
      message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
  });

  it('keeps checkout unavailable when the owner system config disables SePay without exposing provider configuration', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    runtimeSystemConfigMock.readRuntimeSystemConfig.mockResolvedValueOnce({
      value: false,
      provenance: 'OWNER_DB',
      updatedAt: null,
      updatedBy: 'admin-1',
    });
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({
      body: { courseId: 'course-1' },
      headers: { 'x-trace-id': 'trace-sepay-disabled' },
    } as never, res as never);

    const body = res.json.mock.calls[0]?.[0];
    expect(runtimeSystemConfigMock.readRuntimeSystemConfig).toHaveBeenCalledWith(expect.objectContaining({
      caller: 'payment-service',
      key: 'sepay_enabled',
      fallback: true,
      traceId: 'trace-sepay-disabled',
    }));
    expect(res.status).toHaveBeenCalledWith(503);
    expect(body).toMatchObject({
      success: false,
      code: 503,
      message: 'Thanh toán có phí hiện chưa khả dụng. Hãy thử lại sau.',
      data: null,
      trace_id: 'trace-sepay-disabled',
    });
    expect(JSON.stringify(body)).not.toContain('SePay');
    expect(JSON.stringify(body)).not.toContain('cấu hình');
    expect(courseClientMock.fetchCourseByIdWithStatus).not.toHaveBeenCalled();
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('blocks reissuing priced payment instructions in development before expiring or creating orders', async () => {
    const expiredOrder = {
      id: 'order-1',
      userId: 'gateway-user-1',
      courseId: 'course-1',
      courseVersionId: '33333333-3333-4333-8333-333333333333',
      amount: { toNumber: () => 250_000 },
      currency: 'VND',
      status: 'PENDING',
      paymentMethod: 'SEPAY',
      paymentCode: 'NEXEDU-ORDER-1',
      paymentQrUrl: 'https://vietqr.app/img?amount=250000',
      paidAt: null,
      expiresAt: new Date(Date.now() - 60_000),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    prismaMock.order.findUnique.mockResolvedValue(expiredOrder);
    transactionOrderFindUniqueMock.mockResolvedValue(expiredOrder);
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.continuePayment({ body: {}, headers: { 'x-trace-id': 'trace-dev-continue-off' } } as never, res as never, 'order-1');

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      code: 503,
      message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
  });

  it('fails closed with a safe retry message when SePay Test Mode configuration is unavailable', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    sepayMock.loadSePayConfig.mockImplementationOnce(() => {
      throw new Error('SEPAY_TEST_WEBHOOK_SECRET=private-value at sepay.ts:1');
    });
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-sepay-config-off' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      code: 503,
      message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    }));
    expect(JSON.stringify(res.json.mock.calls[0]?.[0])).not.toContain('SEPAY_TEST_WEBHOOK_SECRET');
    expect(JSON.stringify(res.json.mock.calls[0]?.[0])).not.toContain('private-value');
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
  });

  it('allows development priced checkout only after explicit opt-in', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-dev-checkout-on' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(transactionOrderCreateMock).toHaveBeenCalledOnce();
    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalled();
    const paymentCode = transactionOrderCreateMock.mock.calls[0]![0].data.paymentCode as string;
    // SePay extraction supports at most 30 alphanumeric characters after the prefix.
    expect(paymentCode).toMatch(/^NEX[A-F0-9]{30}$/);
    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalledWith(
      expect.anything(),
      { orderCode: paymentCode, amount: 250_000 },
    );
    expect(transactionExecuteRawMock.mock.calls.map(([, key]) => key)).toContain('gateway-user-1:course-1');
    expect(orderEventsMock.appendOrderEvents).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(String),
      expect.arrayContaining([
        expect.objectContaining({ payload: expect.objectContaining({ paymentCode }) }),
      ]),
    );
  });

  it('keeps each new order policy snapshot immutable across a later policy change', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    const policyV2 = {
      id: 'policy-v2', version: 'creator-share.v2', revenueSharePct: 0.65, platformFeePct: 0.35,
      currency: 'VND', effectiveFrom: new Date('2026-02-01T00:00:00.000Z'),
    };
    transactionPolicyFindFirstMock
      .mockResolvedValueOnce({
        id: 'policy-v1', version: 'creator-share.v1', revenueSharePct: 0.7, platformFeePct: 0.3,
        currency: 'VND', effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      })
      .mockResolvedValueOnce(policyV2);
    const controller = new OrderController(prismaMock as never);

    for (const traceId of ['trace-policy-v1', 'trace-policy-v2']) {
      await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': traceId } } as never, response() as never);
    }

    const firstOrder = transactionOrderCreateMock.mock.calls[0]![0].data;
    const secondOrder = transactionOrderCreateMock.mock.calls[1]![0].data;
    expect(firstOrder).toMatchObject({
      revenueSharePct: 0.7,
      platformFeePct: 0.3,
      commercialPolicyId: 'policy-v1',
      commercialPolicyVersion: 'creator-share.v1',
      commercialPolicySnapshot: expect.objectContaining({ id: 'policy-v1', version: 'creator-share.v1' }),
    });
    expect(secondOrder).toMatchObject({
      revenueSharePct: 0.65,
      platformFeePct: 0.35,
      commercialPolicyId: 'policy-v2',
      commercialPolicyVersion: 'creator-share.v2',
      commercialPolicySnapshot: expect.objectContaining({ id: 'policy-v2', version: 'creator-share.v2' }),
    });
    expect(firstOrder).toMatchObject({
      revenueSharePct: 0.7,
      commercialPolicyId: 'policy-v1',
      commercialPolicyVersion: 'creator-share.v1',
    });
  });

  it('reuses an unexpired legacy payment code without rewriting its order or QR', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    const legacyOrder = await prismaMock.order.findUnique({ where: { id: 'order-1' } });
    transactionOrderFindFirstMock.mockResolvedValueOnce(null).mockResolvedValueOnce(legacyOrder);
    const res = response();

    await new OrderController(prismaMock as never).createOrder(
      { body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-legacy-code' } } as never,
      res as never,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        orderId: 'order-1',
        paymentInfo: expect.objectContaining({ paymentCode: 'NEXEDU-ORDER-1' }),
      }),
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalledWith(
      expect.anything(),
      { orderCode: 'NEXEDU-ORDER-1', amount: 250_000 },
    );
  });

  it('keeps completed access available while Course serving and new priced checkout are unavailable', async () => {
    learningClientMock.checkEnrollmentStatus.mockResolvedValue('ACTIVE');
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1', creatorResourceKind: 'COURSE',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'STOPPED', servingStatus: 'UNAVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.continuePayment({ body: {}, headers: { 'x-trace-id': 'trace-dev-existing-access' } } as never, res as never, 'order-1');

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ action: 'LEARN', paymentInfo: null }),
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
  });

  it('rejects a new order when Course explicitly stopped sales', async () => {
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1', creatorResourceKind: 'COURSE',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'STOPPED', servingStatus: 'AVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });
    const res = response();

    await new OrderController(prismaMock as never).createOrder(
      { body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-sale-stopped-create' } } as never,
      res as never,
    );

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, code: 409, message: 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.',
    }));
    expect(prismaMock.$transaction).toHaveBeenCalledOnce();
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
  });

  it('reports completed purchase history before rejecting stopped sales', async () => {
    transactionOrderFindFirstMock.mockResolvedValue({ id: 'paid-order', status: 'COMPLETED' });
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1', creatorResourceKind: 'COURSE',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'STOPPED', servingStatus: 'AVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });
    const res = response();

    await new OrderController(prismaMock as never).createOrder(
      { body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-sale-stopped-paid-history' } } as never,
      res as never,
    );

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, code: 409, message: 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('rejects payment continuation when Course stopped sales but keeps active learning access', async () => {
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1', creatorResourceKind: 'COURSE',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'STOPPED', servingStatus: 'AVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });
    const res = response();

    await new OrderController(prismaMock as never).continuePayment(
      { body: {}, headers: { 'x-trace-id': 'trace-sale-stopped-continue' } } as never,
      res as never,
      'order-1',
    );

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 409 }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
  });

  it('blocks new priced orders while Course is published and sales are open but serving is unavailable', async () => {
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1', creatorResourceKind: 'COURSE',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'UNAVAILABLE',
      activeVersionId: '33333333-3333-4333-8333-333333333333', activeVersionNumber: 1,
    } });
    const res = response();

    await new OrderController(prismaMock as never).createOrder(
      { body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-serving-unavailable-create' } } as never,
      res as never,
    );

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, code: 503, message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('blocks payment continuation while Course is published and sales are open but serving is unavailable', async () => {
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Server-authoritative course', slug: 'server-authoritative-course', instructorId: 'instructor-1',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'UNAVAILABLE',
      activeVersionId: '33333333-3333-4333-8333-333333333333', activeVersionNumber: 1,
    } });
    const res = response();

    await new OrderController(prismaMock as never).continuePayment(
      { body: {}, headers: { 'x-trace-id': 'trace-serving-unavailable-continue' } } as never,
      res as never,
      'order-1',
    );

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, code: 503, message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('does not issue a replacement for a legacy Content order', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', creatorResourceKind: 'CONTENT', price: 275_000,
      status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
      activeVersionId: '33333333-3333-4333-8333-333333333333',
    } });
    const res = response();
    await new OrderController(prismaMock as never).continuePayment(
      { body: { expectedPriceVnd: 275_000 }, headers: {} } as never, res as never, 'order-1',
    );
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 410 }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    const original = response();
    await new OrderController(prismaMock as never).continuePayment(
      { body: {}, headers: {} } as never, original as never, 'order-1',
    );
    expect(original.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true, data: expect.objectContaining({ orderId: 'order-1', amount: 250_000 }),
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
  });

  it('keeps priced checkout behavior unchanged outside development', async () => {
    process.env.NODE_ENV = 'production';
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-prod-checkout' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(transactionOrderCreateMock).toHaveBeenCalledOnce();
    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalled();
  });

  describe('exact offer boundary verification (WP07)', () => {
    it('rejects order creation with 409 when expectedCourseVersionId mismatches active published version', async () => {
      process.env.NODE_ENV = 'production';
      const controller = new OrderController(prismaMock as never);
      const res = response();

      await controller.createOrder(
        {
          body: {
            courseId: 'course-1',
            expectedCourseVersionId: '88888888-8888-4888-8888-888888888888',
          },
          headers: { 'x-trace-id': 'trace-offer-version-mismatch' },
        } as never,
        res as never,
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 409,
          message: 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.',
        }),
      );
      expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    });

    it('rejects order creation with 409 when expectedPriceVnd mismatches current course price', async () => {
      process.env.NODE_ENV = 'production';
      const controller = new OrderController(prismaMock as never);
      const res = response();

      await controller.createOrder(
        {
          body: {
            courseId: 'course-1',
            expectedPriceVnd: 199_000,
          },
          headers: { 'x-trace-id': 'trace-offer-price-mismatch' },
        } as never,
        res as never,
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 409,
          message: 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.',
        }),
      );
      expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    });

    it('succeeds order creation when expectedCourseVersionId and expectedPriceVnd match exactly', async () => {
      process.env.NODE_ENV = 'production';
      const controller = new OrderController(prismaMock as never);
      const res = response();

      await controller.createOrder(
        {
          body: {
            courseId: 'course-1',
            expectedCourseVersionId: '33333333-3333-4333-8333-333333333333',
            expectedPriceVnd: 250_000,
          },
          headers: { 'x-trace-id': 'trace-offer-match' },
        } as never,
        res as never,
      );

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 201,
          data: expect.objectContaining({
            orderId: 'order-1',
            courseVersionId: '33333333-3333-4333-8333-333333333333',
          }),
        }),
      );
    });

    it('rejects continuePayment with 409 when expectedCourseVersionId mismatches current course version', async () => {
      process.env.NODE_ENV = 'production';
      const controller = new OrderController(prismaMock as never);
      const res = response();

      await controller.continuePayment(
        {
          body: {
            expectedCourseVersionId: '99999999-9999-4999-8999-999999999999',
          },
          headers: { 'x-trace-id': 'trace-continue-version-mismatch' },
        } as never,
        res as never,
        'order-1',
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 409,
          message: 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.',
        }),
      );
    });

    it('rejects continuePayment with 409 when expectedPriceVnd mismatches current course price', async () => {
      process.env.NODE_ENV = 'production';
      const controller = new OrderController(prismaMock as never);
      const res = response();

      await controller.continuePayment(
        {
          body: {
            expectedPriceVnd: 300_000,
          },
          headers: { 'x-trace-id': 'trace-continue-price-mismatch' },
        } as never,
        res as never,
        'order-1',
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 409,
          message: 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.',
        }),
      );
    });
  });

  it('hides saved pending transfer instructions from learner order history while checkout is disabled', async () => {
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.getMyOrders({ headers: { 'x-trace-id': 'trace-dev-order-history' } } as never, res as never);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({
        id: 'order-1',
        status: 'PENDING',
        paymentCode: 'ORDER-1',
        paymentQrUrl: null,
        checkoutEnabled: false,
      })],
    }));
    expect(prismaMock.order.findMany).toHaveBeenCalledOnce();
  });

  it('does not expose expired transfer instructions in learner order history', async () => {
    const expiredOrder = { ...(await prismaMock.order.findUnique({ where: { id: 'order-1' } })), status: 'EXPIRED' };
    prismaMock.order.findMany.mockResolvedValue([expiredOrder]);
    const res = response();

    await new OrderController(prismaMock as never).getMyOrders({ headers: { 'x-trace-id': 'trace-expired-history-no-qr' } } as never, res as never);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ status: 'EXPIRED', paymentCode: 'ORDER-1', paymentQrUrl: null })],
    }));
  });

  it('settles overdue orders before returning learner order history', async () => {
    const expiresAt = new Date(Date.now() - 60_000);
    const pending = {
      id: 'order-expired-1', userId: 'gateway-user-1', courseId: 'course-1', courseVersionId: 'version-1',
      courseTitle: 'Course', amount: { toNumber: () => 250_000 }, currency: 'VND', status: 'PENDING',
      paymentMethod: 'SEPAY', paymentCode: 'NEXEDU-ORDER-1', paymentQrUrl: 'https://pay.test/qr',
      expiresAt, createdAt: new Date('2026-12-01T12:00:00.000Z'), updatedAt: new Date(), paidAt: null,
    };
    const expired = { ...pending, status: 'EXPIRED' };
    const currentOrder = { findUnique: vi.fn().mockResolvedValue({ status: 'PENDING', expiresAt }), update: vi.fn() };
    const tx = { order: currentOrder };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
      order: { findMany: vi.fn().mockResolvedValueOnce([pending]).mockResolvedValueOnce([expired]) },
    };
    const controller = new OrderController(prisma as never);
    const res = response();

    await controller.getMyOrders({ headers: { 'x-trace-id': 'trace-expired-history' } } as never, res as never);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ id: 'order-expired-1', status: 'EXPIRED' })],
    }));
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(orderEventsMock.appendOrderEvents).toHaveBeenCalledWith(tx, 'order-expired-1', [expect.objectContaining({
      eventType: 'ORDER_EXPIRED',
      payload: expect.objectContaining({ reason: 'payment_url_expired' }),
    })]);
  });

  it('hides saved pending transfer instructions from direct learner order reads while checkout is disabled', async () => {
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.getOrder({ headers: { 'x-trace-id': 'trace-dev-order-read' } } as never, res as never, 'order-1');

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        id: 'order-1',
        status: 'PENDING',
        paymentCode: 'ORDER-1',
        paymentQrUrl: null,
        checkoutEnabled: false,
      }),
    }));
  });

  it('does not expose expired transfer instructions in direct learner order reads', async () => {
    const expiredOrder = { ...(await prismaMock.order.findUnique({ where: { id: 'order-1' } })), status: 'EXPIRED' };
    prismaMock.order.findUnique.mockResolvedValue(expiredOrder);
    const res = response();

    await new OrderController(prismaMock as never).getOrder({ headers: { 'x-trace-id': 'trace-expired-read-no-qr' } } as never, res as never, 'order-1');

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'EXPIRED', paymentCode: 'ORDER-1', paymentQrUrl: null }),
    }));
  });

  it('expires an overdue order before returning a direct learner read', async () => {
    const expiresAt = new Date(Date.now() - 60_000);
    const pending = {
      id: 'order-expired-2', userId: 'gateway-user-1', courseId: 'course-1', courseVersionId: 'version-1',
      courseTitle: 'Course', amount: { toNumber: () => 250_000 }, currency: 'VND', status: 'PENDING',
      paymentMethod: 'SEPAY', paymentCode: 'NEXEDU-ORDER-2', paymentQrUrl: 'https://pay.test/qr',
      expiresAt, createdAt: new Date('2026-12-01T12:00:00.000Z'), updatedAt: new Date(), paidAt: null,
    };
    const expired = { ...pending, status: 'EXPIRED' };
    const tx = { order: {
      findUnique: vi.fn().mockResolvedValue({ status: 'PENDING', expiresAt }),
      update: vi.fn(),
    } };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
      order: { findUnique: vi.fn().mockResolvedValueOnce(pending).mockResolvedValueOnce(expired) },
    };
    const controller = new OrderController(prisma as never);
    const res = response();

    await controller.getOrder({ headers: { 'x-trace-id': 'trace-expired-read' } } as never, res as never, 'order-expired-2');

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ id: 'order-expired-2', status: 'EXPIRED' }),
    }));
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('does not trigger expiry work for a direct order read owned by another learner', async () => {
    const overdueForeignOrder = { id: 'order-foreign', userId: 'another-user', status: 'PENDING', expiresAt: new Date(Date.now() - 60_000) };
    prismaMock.order.findUnique.mockResolvedValueOnce(overdueForeignOrder as never);
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.getOrder({ headers: { 'x-trace-id': 'trace-foreign-expired-read' } } as never, res as never, 'order-foreign');

    expect(res.status).toHaveBeenCalledWith(403);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('preserves saved payment instructions in admin order history while learner checkout is disabled', async () => {
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.getAdminOrders({ query: {}, headers: { 'x-trace-id': 'trace-dev-admin-order-history' } } as never, res as never);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        orders: [expect.objectContaining({
          id: 'order-1',
          status: 'PENDING',
          paymentCode: 'NEXEDU-ORDER-1',
          paymentQrUrl: 'https://vietqr.app/img?amount=250000',
        })],
      }),
    }));
  });

  it('keeps non-pending payment history intact in learner order reads while checkout is disabled', async () => {
    prismaMock.order.findUnique.mockResolvedValue({
      id: 'order-1',
      userId: 'gateway-user-1',
      courseId: 'course-1',
      courseVersionId: '33333333-3333-4333-8333-333333333333',
      courseTitle: 'Server-authoritative course',
      amount: { toNumber: () => 250_000 },
      currency: 'VND',
      status: 'COMPLETED',
      paymentMethod: 'SEPAY',
      paymentCode: 'NEXEDU-ORDER-1',
      paymentQrUrl: 'https://vietqr.app/img?amount=250000',
      paidAt: new Date('2026-01-01T00:00:00.000Z'),
      expiresAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.getOrder({ headers: { 'x-trace-id': 'trace-dev-completed-order-read' } } as never, res as never, 'order-1');

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        id: 'order-1',
        status: 'COMPLETED',
        paymentCode: 'NEXEDU-ORDER-1',
        paymentQrUrl: 'https://vietqr.app/img?amount=250000',
      }),
    }));
  });

  it('derives SePay payment information solely from the authoritative course price and gateway identity', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({
      body: { courseId: 'course-1', amount: 1, price: 1, userId: 'attacker-controlled-user' },
      headers: { 'x-trace-id': 'trace-sepay-order-1' },
      socket: { remoteAddress: '127.0.0.1' },
    } as never, res as never);

    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'VND' }),
      expect.objectContaining({ amount: 250_000 }),
    );
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ amount: 250_000, paymentInfo: expect.objectContaining({ paymentCode: expect.any(String) }) }),
    }));
  });

  it.each([
    ['REVOKED', 409],
    ['UNAVAILABLE', 503],
  ] as const)('does not create a new order when owner enrollment status is %s', async (reason, statusCode) => {
    learningClientMock.checkEnrollmentStatus.mockResolvedValue(reason);
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-create-denied' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(statusCode);
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
  });

  it('rejects new Content checkout without inspecting legacy Path orders', async () => {
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Paid Content', slug: 'paid-content', creatorResourceKind: 'CONTENT', instructorId: 'creator-1',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });
    const controller = new OrderController(prismaMock as never);
    const res = response();
    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-content-pending' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(410);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      message: 'Sản phẩm này không còn hỗ trợ giao dịch mới.',
    }));
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(learningClientMock.checkEnrollmentStatus).not.toHaveBeenCalled();
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('rejects new Content checkout before enrollment or order state is touched', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    courseClientMock.fetchCourseByIdWithStatus.mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Private Content', slug: 'private-content', creatorResourceKind: 'CONTENT', instructorId: 'creator-1',
      price: 250_000, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', activeVersionId: '33333333-3333-4333-8333-333333333333',
      activeVersionNumber: 1,
    } });

    const controller = new OrderController(prismaMock as never);
    const res = response();
    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-retired-content' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(410);
    expect(learningClientMock.checkEnrollmentStatus).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
  });

  it('returns LEARN for current access before considering a stale or refunded order', async () => {
    learningClientMock.checkEnrollmentStatus.mockResolvedValue('ACTIVE');
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.continuePayment({ headers: { 'x-trace-id': 'trace-continue-active' } } as never, res as never, 'order-1');

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ action: 'LEARN', paymentInfo: null }),
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it.each([
    ['REVOKED', 409],
    ['UNAVAILABLE', 503],
  ] as const)('does not reuse or mint payment instructions when owner enrollment status is %s', async (reason, statusCode) => {
    learningClientMock.checkEnrollmentStatus.mockResolvedValue(reason);
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.continuePayment({ body: {}, headers: { 'x-trace-id': 'trace-continue-denied' } } as never, res as never, 'order-1');

    expect(res.status).toHaveBeenCalledWith(statusCode);
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
  });

  it('creates payment instructions when owner confirms NOT_ENROLLED', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.continuePayment({ body: {}, headers: { 'x-trace-id': 'trace-continue-unenrolled' } } as never, res as never, 'order-1');

    expect(learningClientMock.checkEnrollmentStatus).toHaveBeenCalledWith('gateway-user-1', 'course-1', 'trace-continue-unenrolled');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ action: 'PAY', orderId: 'order-1', paymentInfo: expect.any(Object) }),
    }));
    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalled();
  });

  it('blocks a replacement QR when another order for the same Course is already paid', async () => {
    process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED = 'true';
    transactionOrderFindFirstMock.mockResolvedValue({ id: 'paid-order', status: 'COMPLETED' });
    const res = response();

    await new OrderController(prismaMock as never).continuePayment(
      { body: {}, headers: { 'x-trace-id': 'trace-continue-after-sibling-paid' } } as never,
      res as never,
      'order-1',
    );

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 409 }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('includes persisted nullable expiry in the learner order DTO', async () => {
    const expiresAt = new Date(Date.now() + 15 * 60_000);
    const orderPrisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'order-expiry-1',
          userId: 'gateway-user-1',
          courseId: 'course-1',
          courseVersionId: 'version-1',
          courseTitle: 'Course',
          amount: { toNumber: () => 250_000 },
          currency: 'VND',
          status: 'PENDING',
          paymentMethod: 'SEPAY',
          paymentCode: 'NEXEDU-ORDER-1',
          paymentQrUrl: 'https://vietqr.app/img?amount=250000',
          expiresAt,
          paidAt: null,
          createdAt: new Date('2026-09-26T12:00:00.000Z'),
          updatedAt: new Date('2026-09-26T12:00:00.000Z'),
        }]),
      },
    };
    const controller = new OrderController(orderPrisma as never);
    const res = response();

    await controller.getMyOrders({ headers: { 'x-trace-id': 'trace-order-expiry' } } as never, res as never);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: [expect.objectContaining({ expiresAt: expiresAt.toISOString() })],
      trace_id: 'trace-order-expiry',
    }));
  });
});
