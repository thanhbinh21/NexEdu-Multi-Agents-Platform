import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/order-aggregate.js', () => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
  ORDER_EVENT_TYPES: {},
}));
vi.mock('../../src/lib/outbox.js', () => ({
  enqueuePaymentRefundedOutbox: vi.fn(),
}));
vi.mock('../../src/lib/course-client.js', () => ({ fetchCourseById: vi.fn() }));
vi.mock('../../src/lib/sepay.js', () => ({
  buildSePayPaymentInfo: vi.fn(),
  loadSePayConfig: vi.fn(),
}));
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

describe('OrderController revenue analytics', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses earnings belonging to the same completed-order period', async () => {
    const prisma = {
      order: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 100 }, _count: 1 }),
        findMany: vi.fn().mockResolvedValue([{ id: 'completed-order' }]),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      instructorEarning: {
        findMany: vi.fn().mockResolvedValue([
          { platformFee: { toNumber: () => 30 }, netAmount: { toNumber: () => 70 } },
        ]),
      },
    };
    const response = createResponse();
    const controller = new OrderController(prisma as never);

    const result = await controller.getAdminRevenueAnalytics({
      query: { from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z' },
      headers: { 'x-trace-id': 'trace-revenue' },
    } as never, response);

    expect(result).toMatchObject({
      success: true,
      data: {
        grossRevenue: 100,
        platformFeeRevenue: 30,
        instructorNetRevenue: 70,
      },
    });
    expect(prisma.instructorEarning.findMany).toHaveBeenCalledWith({
      where: { orderId: { in: ['completed-order'] } },
      select: { platformFee: true, netAmount: true },
    });
  });
});
