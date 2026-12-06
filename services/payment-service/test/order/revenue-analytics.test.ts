import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/order-aggregate.js', () => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
  ORDER_EVENT_TYPES: {},
}));
vi.mock('../../src/lib/outbox.js', () => ({
  enqueuePaymentRefundedOutbox: vi.fn(),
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
const courseClient = await import('../../src/lib/course-client.js');
const authClient = await import('../../src/lib/auth-client.js');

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

  function makeRevenuePrisma() {
    return {
      order: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 100 } }),
      },
    };
  }

  function revenueRequest(courseIds: unknown) {
    return {
      body: { courseIds }, headers: { 'x-trace-id': 'trace-revenue-owner' },
      user: { userId: 'creator-1', userRole: 'CREATOR' },
    } as never;
  }

  it('scopes an approved Creator aggregate to owned courses', async () => {
    vi.mocked(authClient.fetchCurrentAuthUser).mockResolvedValue({ kind: 'FOUND', user: { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } });
    vi.mocked(authClient.checkCreatorMutationEligibility).mockResolvedValue({ allowed: true });
    vi.mocked(courseClient.fetchCourseByIdWithStatus).mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-1', title: 'Owned course', slug: 'owned', price: 0, status: 'PUBLISHED', instructorId: 'creator-1',
      activeVersionId: 'version-1', activeVersionNumber: 1, saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
    } });
    const prisma = makeRevenuePrisma();
    const response = createResponse();

    const result = await new OrderController(prisma as never).getRevenueAnalytics(
      revenueRequest(['course-1']) as never, response,
    );

    expect(result).toMatchObject({ success: true, data: { totalRevenue: 100 } });
    expect(prisma.order.aggregate).toHaveBeenCalledWith({
      where: { courseId: { in: ['course-1'] }, instructorId: 'creator-1', status: 'COMPLETED' },
      _sum: { amount: true },
    });
    expect(authClient.fetchCurrentAuthUser).not.toHaveBeenCalled();
    expect(authClient.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', 'trace-revenue-owner');
  });

  it('denies a Creator a foreign course aggregate before querying orders', async () => {
    vi.mocked(authClient.fetchCurrentAuthUser).mockResolvedValue({ kind: 'FOUND', user: { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } });
    vi.mocked(authClient.checkCreatorMutationEligibility).mockResolvedValue({ allowed: true });
    vi.mocked(courseClient.fetchCourseByIdWithStatus).mockResolvedValue({ kind: 'FOUND', course: {
      id: 'course-foreign', title: 'Foreign course', slug: 'foreign', price: 0, status: 'PUBLISHED', instructorId: 'creator-2',
      activeVersionId: 'version-2', activeVersionNumber: 1, saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
    } });
    const prisma = makeRevenuePrisma();
    const response = createResponse();

    const result = await new OrderController(prisma as never).getRevenueAnalytics(
      revenueRequest(['course-foreign']) as never, response,
    );

    expect(result).toMatchObject({ success: false, code: 403, data: null });
    expect(prisma.order.aggregate).not.toHaveBeenCalled();
  });

  it('fails closed with 503 when Course ownership cannot be verified', async () => {
    vi.mocked(authClient.fetchCurrentAuthUser).mockResolvedValue({ kind: 'FOUND', user: { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } });
    vi.mocked(authClient.checkCreatorMutationEligibility).mockResolvedValue({ allowed: true });
    vi.mocked(courseClient.fetchCourseByIdWithStatus).mockResolvedValue({ kind: 'UNAVAILABLE' });
    const prisma = makeRevenuePrisma();
    const response = createResponse();

    const result = await new OrderController(prisma as never).getRevenueAnalytics(
      revenueRequest(['course-1']) as never, response,
    );

    expect(result).toMatchObject({ success: false, code: 503, data: null });
    expect(prisma.order.aggregate).not.toHaveBeenCalled();
  });

  it('denies non-Creator accounts and rejects an oversized course list', async () => {
    vi.mocked(authClient.fetchCurrentAuthUser).mockResolvedValue({ kind: 'FOUND', user: { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' } });
    const prisma = makeRevenuePrisma();
    const controller = new OrderController(prisma as never);
    const learnerResponse = createResponse();

    const learnerResult = await controller.getRevenueAnalytics(
      { ...revenueRequest(['course-1']), user: { userId: 'learner-1', userRole: 'LEARNER' } } as never, learnerResponse,
    );
    expect(learnerResult).toMatchObject({ success: false, code: 403, data: null });

    const oversizedResponse = createResponse();
    vi.mocked(authClient.fetchCurrentAuthUser).mockResolvedValue({ kind: 'FOUND', user: { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } });
    vi.mocked(authClient.checkCreatorMutationEligibility).mockResolvedValue({ allowed: true });
    const oversizedResult = await controller.getRevenueAnalytics(
      revenueRequest(Array.from({ length: 101 }, (_, index) => `course-${index}`)) as never, oversizedResponse,
    );
    expect(oversizedResult).toMatchObject({ success: false, code: 400, data: null });
    expect(prisma.order.aggregate).not.toHaveBeenCalled();
  });

  it('returns hourly/day/month series and revenue totals for the selected completed paid-order period', async () => {
    const prisma = {
      order: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 100 }, _count: { _all: 1 } }),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([{
        bucketKey: '2026-01-01',
        grossRevenue: { toNumber: () => 100 },
        platformFeeRevenue: { toNumber: () => 30 },
        creatorAccruedRevenue: { toNumber: () => 70 },
        completedOrders: 1,
      }]),
    };
    const response = createResponse();
    const controller = new OrderController(prisma as never);

    const result = await controller.getAdminRevenueAnalytics({
      query: {
        from: '2026-01-01T00:00:00.000Z',
        to: '2026-02-01T00:00:00.000Z',
        toExclusive: 'true',
        interval: 'day',
      },
      headers: { 'x-trace-id': 'trace-revenue' },
    } as never, response);

    expect(result).toMatchObject({
      success: true,
      data: {
        grossRevenue: 100,
        platformFeeRevenue: 30,
        instructorNetRevenue: 70,
        creatorAccruedRevenue: 70,
        interval: 'day',
        timeZone: 'Asia/Ho_Chi_Minh',
        series: [{
          bucketKey: '2026-01-01',
          grossRevenue: 100,
          platformFeeRevenue: 30,
          creatorAccruedRevenue: 70,
          completedOrders: 1,
        }],
      },
    });
    expect(prisma.order.aggregate).toHaveBeenCalledWith({
      where: { status: 'COMPLETED', paidAt: {
        gte: new Date('2026-01-01T00:00:00.000Z'),
        lt: new Date('2026-02-01T00:00:00.000Z'),
      } },
      _sum: { amount: true },
      _count: { _all: true },
    });
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
    const seriesQuery = prisma.$queryRaw.mock.calls[0][0] as { sql: string; values: unknown[] };
    expect(seriesQuery.sql).toContain("timezone('Asia/Ho_Chi_Minh', o.paid_at AT TIME ZONE 'UTC')");
    expect(seriesQuery.sql).toContain('LEFT JOIN instructor_earnings');
    expect(seriesQuery.values).toContain('day');
    expect(seriesQuery.values.some((value) => value instanceof Date && value.toISOString() === '2026-01-01T00:00:00.000Z')).toBe(true);
    expect(seriesQuery.values.some((value) => value instanceof Date && value.toISOString() === '2026-02-01T00:00:00.000Z')).toBe(true);
  });

  it('keeps the existing inclusive `to` boundary for legacy admin revenue requests', async () => {
    const prisma = {
      order: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 100 }, _count: { _all: 1 } }),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
    };
    const controller = new OrderController(prisma as never);

    await controller.getAdminRevenueAnalytics({
      query: { from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z' },
      headers: { 'x-trace-id': 'trace-revenue-legacy' },
    } as never, createResponse());

    expect(prisma.order.aggregate).toHaveBeenCalledWith({
      where: { status: 'COMPLETED', paidAt: {
        gte: new Date('2026-01-01T00:00:00.000Z'),
        lte: new Date('2026-02-01T00:00:00.000Z'),
      } },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const seriesQuery = prisma.$queryRaw.mock.calls[0][0] as { sql: string };
    expect(seriesQuery.sql).toContain('o.paid_at <=');
  });

  it('rejects unsupported revenue series intervals before querying the database', async () => {
    const prisma = {
      order: { aggregate: vi.fn(), groupBy: vi.fn() },
      $queryRaw: vi.fn(),
    };
    const response = createResponse();
    const controller = new OrderController(prisma as never);

    const result = await controller.getAdminRevenueAnalytics({
      query: { interval: 'minute' },
      headers: { 'x-trace-id': 'trace-revenue-invalid' },
    } as never, response);

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(prisma.order.aggregate).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('flags integrityWarning when grossRevenue differs from platformFeeRevenue + creatorAccruedRevenue', async () => {
    const prisma = {
      order: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 100_000 }, _count: { _all: 1 } }),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([{
        bucketKey: '2026-01-01',
        grossRevenue: { toNumber: () => 100_000 },
        platformFeeRevenue: { toNumber: () => 0.3 },
        creatorAccruedRevenue: { toNumber: () => 70_000 },
        completedOrders: 1,
        anomalousEarningsCount: 1,
      }]),
    };
    const response = createResponse();
    const result = await new OrderController(prisma as never).getAdminRevenueAnalytics({
      query: { from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z', interval: 'day' },
      headers: { 'x-trace-id': 'trace-revenue-integrity' },
    } as never, response);

    expect(result).toMatchObject({
      success: true,
      data: {
        integrityWarning: true,
        anomalousEarningsCount: 1,
      },
    });
  });
});
