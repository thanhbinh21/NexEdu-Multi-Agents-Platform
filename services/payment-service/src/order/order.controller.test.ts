import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderController } from './order.controller.js';

const courseClientMock = vi.hoisted(() => ({ fetchCourseById: vi.fn() }));
const vnpayMock = vi.hoisted(() => ({
  loadVNPayConfig: vi.fn(),
  buildPayUrl: vi.fn(),
}));
const orderEventsMock = vi.hoisted(() => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
}));

vi.mock('../lib/course-client.js', () => courseClientMock);
vi.mock('../lib/vnpay.js', () => vnpayMock);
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

function mockResponse(userId = 'gateway-user-1') {
  const res = {
    locals: { userId },
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockImplementation((body) => body);
  return res;
}

describe('OrderController payment trust boundary', () => {
  let prismaMock: {
    $transaction: ReturnType<typeof vi.fn>;
    order: { findFirst: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
    $executeRaw: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VNPAY_TMN_CODE = 'test-merchant';

    const createdOrder = {
      id: 'order-1',
      userId: 'gateway-user-1',
      courseId: 'course-1',
      courseVersionId: '33333333-3333-4333-8333-333333333333',
      instructorId: 'instructor-1',
      courseTitle: 'Server-authoritative course',
      amount: decimal(250_000),
      currency: 'VND',
      status: 'PENDING',
      paymentMethod: 'VNPAY',
      vnpTxnRef: 'TXN1',
      vnpPayUrl: 'https://pay.test/checkout',
      paidAt: null,
      expiresAt: new Date(Date.now() + 15 * 60_000),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const tx = {
      $executeRaw: vi.fn(),
      order: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue(createdOrder),
      },
    };
    prismaMock = {
      ...tx,
      $transaction: vi.fn(async (callback) => callback(tx)),
    };

    courseClientMock.fetchCourseById.mockResolvedValue({
      id: 'course-1',
      title: 'Server-authoritative course',
      instructorId: 'instructor-1',
      price: 250_000,
      status: 'PUBLISHED',
      activeVersionId: '33333333-3333-4333-8333-333333333333',
    });
    vnpayMock.loadVNPayConfig.mockReturnValue({ currency: 'VND' });
    vnpayMock.buildPayUrl.mockReturnValue({
      payUrl: 'https://pay.test/checkout',
      expireDate: createdOrder.expiresAt,
      params: { vnp_Amount: '25000000' },
      signature: 'test-signature',
    });
  });

  it('ignores client price, amount, status and identity fields', async () => {
    const controller = new OrderController(prismaMock as never);
    const req = {
      body: {
        courseId: 'course-1',
        amount: 1,
        price: 1,
        paymentStatus: 'COMPLETED',
        userId: 'attacker-controlled-user',
      },
      headers: { 'x-trace-id': 'trace-order-1' },
      socket: { remoteAddress: '127.0.0.1' },
    };
    const res = mockResponse();

    await controller.createOrder(req as never, res as never);

    expect(courseClientMock.fetchCourseById).toHaveBeenCalledWith('course-1', 'trace-order-1');
    expect(vnpayMock.buildPayUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ amount: 250_000 }),
    );
    expect(prismaMock.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'gateway-user-1',
        amount: 250_000,
        status: 'PENDING',
      }),
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({ amount: 250_000 }),
      }),
    );
  });
});
