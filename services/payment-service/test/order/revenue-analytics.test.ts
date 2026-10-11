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
