import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderController } from '../../src/order/order.controller.js';

const courseClientMock = vi.hoisted(() => ({ fetchCourseById: vi.fn() }));
const sepayMock = vi.hoisted(() => ({
  loadSePayConfig: vi.fn(),
  buildSePayPaymentInfo: vi.fn(),
}));
const orderEventsMock = vi.hoisted(() => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
}));

vi.mock('../../src/lib/course-client.js', () => courseClientMock);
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
  };

  beforeEach(() => {
    vi.clearAllMocks();
    const tx = {
      $executeRaw: vi.fn(),
      order: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({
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
        }),
      },
    };
    prismaMock = { $transaction: vi.fn(async (callback) => callback(tx)) };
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

  it('derives SePay payment information solely from the authoritative course price and gateway identity', async () => {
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
});
