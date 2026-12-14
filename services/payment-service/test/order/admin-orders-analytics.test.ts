import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/order-aggregate.js', () => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
  ORDER_EVENT_TYPES: {},
}));
vi.mock('../../src/lib/course-client.js', () => ({ fetchCourseById: vi.fn(), fetchCourseByIdWithStatus: vi.fn() }));
vi.mock('../../src/lib/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(),
  fetchCurrentAuthUser: vi.fn(),
}));
vi.mock('../../src/lib/sepay.js', () => ({
  buildSePayPaymentInfo: vi.fn(),
  loadSePayConfig: vi.fn(),
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const { OrderController } = await import('../../src/order/order.controller.js');

function createResponse() {
  const response: any = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  response.json.mockImplementation((body: unknown) => body);
  return response;
}

function makePrisma() {
  return {
    order: {
      findMany: vi.fn().mockResolvedValue([]),
      aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 }, _count: { _all: 0 } }),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
}

describe('OrderController admin orders analytics', () => {
  beforeEach(() => vi.clearAllMocks());

  it('summarizes the full filtered result and builds a Vietnam-time status series before paging', async () => {
    const prisma = makePrisma();
    prisma.order.findMany.mockResolvedValue([{
      id: 'order-page-2',
      userId: 'learner-1',
      productType: 'COURSE',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      creatorPathId: null,
      courseTitle: 'Course',
      productTitle: null,
      amount: 50_000,
      currency: 'VND',
      status: 'COMPLETED',
      paymentMethod: 'SEPAY',
      paymentCode: 'ORDER-2',
      paymentQrUrl: null,
      paidAt: new Date('2026-11-05T03:00:00.000Z'),
      expiresAt: null,
      createdAt: new Date('2026-11-05T03:00:00.000Z'),
      updatedAt: new Date('2026-11-05T03:00:00.000Z'),
      instructorId: 'instructor-1',
    }]);
    prisma.order.aggregate.mockResolvedValue({
      _sum: { amount: { toNumber: () => 2_500_000 } },
      _count: { _all: 37 },
    });
    prisma.order.groupBy.mockResolvedValue([
      { status: 'PENDING', _count: { _all: 4 } },
      { status: 'COMPLETED', _count: { _all: 29 } },
      { status: 'REFUNDED', _count: { _all: 4 } },
    ]);
    prisma.$queryRaw.mockResolvedValue([{
      bucketKey: '2026-11-05', pending: 1, completed: 8, failed: 1, expired: 0, refunded: 1,
    }]);
    const response = createResponse();
    const controller = new OrderController(prisma as never);
    const from = '2026-11-01T17:00:00.000Z';
    const to = '2026-12-01T17:00:00.000Z';

    const result = await controller.getAdminOrders({
      query: {
        page: '2',
        limit: '20',
        status: 'COMPLETED',
        userId: 'learner-1',
        from,
        to,
        toExclusive: 'true',
        interval: 'day',
      },
      headers: { 'x-trace-id': 'trace-admin-orders-analytics' },
    } as never, response as never);

    expect(result).toMatchObject({
      success: true,
      data: {
        orders: [{ id: 'order-page-2' }],
        pagination: { page: 2, limit: 20, total: 37, totalPages: 2 },
        summary: {
          totalOrders: 37,
          totalAmount: 2_500_000,
          byStatus: { PENDING: 4, COMPLETED: 29, FAILED: 0, EXPIRED: 0, REFUNDED: 4 },
        },
        statusTimeline: [{
          bucketKey: '2026-11-05', pending: 1, completed: 8, failed: 1, expired: 0, refunded: 1,
        }],
      },
      trace_id: 'trace-admin-orders-analytics',
    });

    const filteredWhere = {
      status: 'COMPLETED',
      userId: 'learner-1',
      createdAt: { gte: new Date(from), lt: new Date(to) },
    };
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: filteredWhere,
      skip: 20,
      take: 20,
    }));
    expect(prisma.order.aggregate).toHaveBeenCalledWith({
      where: filteredWhere,
      _sum: { amount: true },
      _count: { _all: true },
    });
    expect(prisma.order.groupBy).toHaveBeenCalledWith({
      by: ['status'],
      where: filteredWhere,
      _count: { _all: true },
    });

    const timelineQuery = prisma.$queryRaw.mock.calls[0][0] as { sql: string; values: unknown[] };
    expect(timelineQuery.sql).toContain("timezone('Asia/Ho_Chi_Minh', o.created_at AT TIME ZONE 'UTC')");
    expect(timelineQuery.sql).toContain('o.status::text =');
    expect(timelineQuery.sql).toContain('o.user_id =');
    expect(timelineQuery.sql).toContain('o.created_at <');
    expect(timelineQuery.values).toContain('COMPLETED');
    expect(timelineQuery.values).toContain('learner-1');
    expect(timelineQuery.values).toContain('day');
    expect(timelineQuery.values.some((value) => value instanceof Date && value.toISOString() === from)).toBe(true);
    expect(timelineQuery.values.some((value) => value instanceof Date && value.toISOString() === to)).toBe(true);
  });

  it('rejects invalid time-series intervals before querying the database', async () => {
    const prisma = makePrisma();
    const response = createResponse();
    const controller = new OrderController(prisma as never);

    const result = await controller.getAdminOrders({
      query: {
        from: '2026-11-01T17:00:00.000Z',
        to: '2026-12-01T17:00:00.000Z',
        interval: 'minute',
      },
      headers: { 'x-trace-id': 'trace-admin-orders-invalid-interval' },
    } as never, response as never);

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(prisma.order.findMany).not.toHaveBeenCalled();
    expect(prisma.order.aggregate).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('supports search across order id, paymentCode, and userId', async () => {
    const prisma = makePrisma();
    const response = createResponse();
    const controller = new OrderController(prisma as never);

    await controller.getAdminOrders({
      query: {
        search: 'NEXEDU-42',
        from: '2026-11-01T17:00:00.000Z',
        to: '2026-12-01T17:00:00.000Z',
        toExclusive: 'true',
      },
      headers: { 'x-trace-id': 'trace-admin-orders-search' },
    } as never, response as never);

    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: [
          { id: { contains: 'NEXEDU-42', mode: 'insensitive' } },
          { paymentCode: { contains: 'NEXEDU-42', mode: 'insensitive' } },
          { userId: { contains: 'NEXEDU-42', mode: 'insensitive' } },
        ],
      }),
    }));
    expect(prisma.order.findMany.mock.calls[0][0].where.createdAt).toBeUndefined();
    const timelineQuery = prisma.$queryRaw.mock.calls[0][0] as { sql: string; values: unknown[] };
    expect(timelineQuery.sql).toContain('ILIKE');
    expect(timelineQuery.values).toContain('%NEXEDU-42%');
  });
});
