import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderController } from '../../src/order/order.controller.js';

const courseClientMock = vi.hoisted(() => ({ fetchCourseById: vi.fn() }));
const learningClientMock = vi.hoisted(() => ({ checkEnrollmentStatus: vi.fn() }));
const sepayMock = vi.hoisted(() => ({
  loadSePayConfig: vi.fn(),
  buildSePayPaymentInfo: vi.fn(),
}));
const orderEventsMock = vi.hoisted(() => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
}));

vi.mock('../../src/lib/course-client.js', () => courseClientMock);
vi.mock('../../src/lib/learning-client.js', () => learningClientMock);
vi.mock('../../src/lib/sepay.js', () => sepayMock);
vi.mock('../../src/lib/order-aggregate.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/order-aggregate.js')>();
  return { ...actual, ...orderEventsMock };
});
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
    order: { findUnique: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> };
  };
  let transactionOrderCreateMock: ReturnType<typeof vi.fn>;
  let transactionOrderFindUniqueMock: ReturnType<typeof vi.fn>;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalDevelopmentCheckout = process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED;

  beforeEach(() => {
    vi.clearAllMocks();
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
    transactionOrderFindUniqueMock = vi.fn().mockResolvedValue(pendingOrder);
    const tx = {
      $executeRaw: vi.fn(),
      order: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: transactionOrderFindUniqueMock,
        create: transactionOrderCreateMock,
      },
    };
    prismaMock = {
      $transaction: vi.fn(async (callback) => callback(tx)),
      order: {
        findUnique: vi.fn().mockResolvedValue(pendingOrder),
        findMany: vi.fn().mockResolvedValue([pendingOrder]),
        count: vi.fn().mockResolvedValue(1),
      },
    };
    learningClientMock.checkEnrollmentStatus.mockResolvedValue('NOT_ENROLLED');
    courseClientMock.fetchCourseById.mockResolvedValue({
      id: 'course-1',
      title: 'Server-authoritative course',
      instructorId: 'instructor-1',
      price: 250_000,
      status: 'PUBLISHED',
      activeVersionId: '33333333-3333-4333-8333-333333333333',
    });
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
      message: 'Priced checkout is disabled in development',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).not.toHaveBeenCalled();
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
      message: 'Priced checkout is disabled in development',
    }));
    expect(transactionOrderCreateMock).not.toHaveBeenCalled();
    expect(sepayMock.buildSePayPaymentInfo).not.toHaveBeenCalled();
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
  });

  it('keeps completed access available in development while priced checkout is disabled', async () => {
    learningClientMock.checkEnrollmentStatus.mockResolvedValue('ACTIVE');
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

  it('keeps priced checkout behavior unchanged outside development', async () => {
    process.env.NODE_ENV = 'production';
    const controller = new OrderController(prismaMock as never);
    const res = response();

    await controller.createOrder({ body: { courseId: 'course-1' }, headers: { 'x-trace-id': 'trace-prod-checkout' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(transactionOrderCreateMock).toHaveBeenCalledOnce();
    expect(sepayMock.buildSePayPaymentInfo).toHaveBeenCalled();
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

  it('includes persisted nullable expiry in the learner order DTO', async () => {
    const expiresAt = new Date('2026-09-26T12:15:00.000Z');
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
