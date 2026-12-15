import { describe, expect, it, vi } from 'vitest';
const eligibilityMock = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/lib/auth-client.js', () => eligibilityMock);
const payoutSourceMock = vi.hoisted(() => ({
  payoutMode: vi.fn(() => 'live'),
  classifyOrderSources: vi.fn(async (_tx: unknown, ids: string[]) => new Map(ids.map((id) => [id, 'live']))),
}));
vi.mock('../../src/lib/payout-source.js', () => payoutSourceMock);
import { classifyOrderSources, payoutMode } from '../../src/lib/payout-source.js';
import { EarningsController } from '../../src/earnings/earnings.controller.js';

function decimal(value: number) {
  return { toNumber: () => value };
}

function response(userId = 'creator-1', userRole = 'CREATOR') {
  const res = { locals: { userId, userRole }, status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockImplementation((body) => body);
  return res;
}

function earning(overrides: Record<string, unknown> = {}) {
  return {
    id: 'earning-1',
    orderId: 'order-1',
    courseId: 'course-1',
    grossAmount: decimal(100),
    platformFee: decimal(20),
    netAmount: decimal(80),
    revenueSharePct: decimal(0.8),
    platformFeePct: decimal(0.2),
    status: 'AVAILABLE',
    createdAt: new Date('2026-09-01T00:00:00Z'),
    payoutAllocations: [],
    availableAt: null,
    ...overrides,
  };
}

function makePrisma(earnings: unknown[], orders: unknown[]) {
  return {
    instructorEarning: { findMany: vi.fn().mockResolvedValue(earnings) },
    order: { findMany: vi.fn().mockResolvedValue(orders) },
  };
}

describe('Creator sales order page', () => {
  it('summarizes every owner-filtered match while returning only the requested page', async () => {
    const prisma = { order: {
      groupBy: vi.fn().mockResolvedValue([
        { status: 'COMPLETED', _count: { _all: 3 }, _sum: { amount: decimal(240_000) } },
        { status: 'PENDING', _count: { _all: 2 }, _sum: { amount: decimal(90_000) } },
      ]),
      findMany: vi.fn().mockResolvedValueOnce([]).mockResolvedValue([{ id: 'order-1', productType: 'COURSE', productTitle: 'HTTP', courseTitle: 'Old title', amount: decimal(100_000), currency: 'VND', status: 'COMPLETED', createdAt: new Date('2026-11-01'), paidAt: new Date('2026-11-01'), userId: 'private-buyer', paymentCode: 'private-code' }]),
    } };
    const res = response('creator-1');
    await new EarningsController(prisma as any).getCreatorOrders({ headers: {}, query: { page: '2', limit: '20', q: ' HTTP ', productType: 'COURSE' } } as any, res as any);
    const expectedWhere = {
      instructorId: 'creator-1',
      productType: 'COURSE',
      OR: [{ productTitle: { contains: 'HTTP', mode: 'insensitive' } }, { courseTitle: { contains: 'HTTP', mode: 'insensitive' } }],
    };
    expect(prisma.order.groupBy).toHaveBeenCalledWith({ by: ['status'], where: expectedWhere, _count: { _all: true }, _sum: { amount: true } });
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere, skip: 20, take: 20 }));
    const data = res.json.mock.calls[0][0].data;
    expect(data).toMatchObject({
      total: 5,
      page: 2,
      limit: 20,
      hasMore: false,
      summary: { totalOrders: 5, completedOrders: 3, pendingOrders: 2, completedAmount: 240_000 },
      items: [{ productTitle: 'HTTP', amount: 100_000 }],
    });
    expect(data.items[0]).not.toHaveProperty('userId');
    expect(data.items[0]).not.toHaveProperty('paymentCode');
  });

  it('applies the selected status to the same owner, product and text aggregate filter', async () => {
    const groupBy = vi.fn().mockResolvedValue([
      { status: 'COMPLETED', _count: { _all: 1 }, _sum: { amount: decimal(75_000) } },
    ]);
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { order: { groupBy, findMany } };
    const res = response('creator-2');

    await new EarningsController(prisma as any).getCreatorOrders({
      headers: {},
      query: { status: 'COMPLETED', productType: 'CREATOR_PATH', q: 'Node' },
    } as any, res as any);

    const expectedWhere = {
      instructorId: 'creator-2',
      status: 'COMPLETED',
      productType: 'CREATOR_PATH',
      OR: [{ productTitle: { contains: 'Node', mode: 'insensitive' } }, { courseTitle: { contains: 'Node', mode: 'insensitive' } }],
    };
    expect(groupBy).toHaveBeenCalledWith({ by: ['status'], where: expectedWhere, _count: { _all: true }, _sum: { amount: true } });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere }));
    expect(res.json.mock.calls[0][0].data.summary).toEqual({
      totalOrders: 1,
      completedOrders: 1,
      pendingOrders: 0,
      completedAmount: 75_000,
    });
  });

  it('applies the selected day cutoff to both the aggregate and paged orders', async () => {
    const now = new Date('2026-12-02T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      const groupBy = vi.fn().mockResolvedValue([]);
      const findMany = vi.fn().mockResolvedValue([]);
      const res = response('creator-3');

      await new EarningsController({ order: { groupBy, findMany } } as any).getCreatorOrders({
        headers: {},
        query: { days: '30' },
      } as any, res as any);

      const expectedWhere = {
        instructorId: 'creator-3',
        createdAt: { gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
      };
      expect(groupBy).toHaveBeenCalledWith({ by: ['status'], where: expectedWhere, _count: { _all: true }, _sum: { amount: true } });
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns zero summary values when no filtered orders match', async () => {
    const groupBy = vi.fn().mockResolvedValue([]);
    const findMany = vi.fn().mockResolvedValue([]);
    const res = response();

    await new EarningsController({ order: { groupBy, findMany } } as any).getCreatorOrders({
      headers: {},
      query: { productType: 'COURSE', q: 'No matches' },
    } as any, res as any);

    expect(res.json.mock.calls[0][0].data).toMatchObject({
      total: 0,
      items: [],
      summary: { totalOrders: 0, completedOrders: 0, pendingOrders: 0, completedAmount: 0 },
    });
    expect(groupBy).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { instructorId: 'creator-1', status: 'PENDING', expiresAt: { lte: expect.any(Date) } },
      take: 100,
    }));
  });

  it('rejects a client-supplied Creator identity or invalid page before querying sales', async () => {
    const prisma = { order: { findMany: vi.fn(), groupBy: vi.fn() } };
    for (const query of [{ instructorId: 'another-creator' }, { page: '-1' }, { days: '14' }, { days: '0' }]) {
      const res = response();
      await new EarningsController(prisma as any).getCreatorOrders({ headers: {}, query } as any, res as any);
      expect(res.status).toHaveBeenCalledWith(400);
    }
    expect(prisma.order.findMany).not.toHaveBeenCalled();
    expect(prisma.order.groupBy).not.toHaveBeenCalled();
  });
});

describe('Creator earnings summary', () => {
  it('keeps totals and booked balances while restricting available earnings to the validated mode', async () => {
    vi.mocked(payoutMode).mockReturnValue('live');
    vi.mocked(classifyOrderSources).mockResolvedValueOnce(new Map([
      ['order-live', 'live'],
      ['order-test', 'test'],
      ['order-unverified', null],
    ]));
    const earnings = [
      earning({ id: 'live', orderId: 'order-live', grossAmount: decimal(125), platformFee: decimal(25), netAmount: decimal(100) }),
      earning({ id: 'test', orderId: 'order-test', grossAmount: decimal(250), platformFee: decimal(50), netAmount: decimal(200), payoutAllocations: [{ amount: decimal(40), status: 'RESERVED', payout: { status: 'PENDING' } }] }),
      earning({ id: 'unverified', orderId: 'order-unverified', grossAmount: decimal(375), platformFee: decimal(75), netAmount: decimal(300) }),
    ];
    const orders = earnings.map((row: any) => ({ id: row.orderId, status: 'COMPLETED', amount: row.grossAmount }));
    const prisma = makePrisma(earnings, orders);
    const res = response();

    await new EarningsController(prisma as any).getInstructorEarningsSummary({ headers: {} } as any, res as any);

    expect(res.json.mock.calls[0][0].data).toMatchObject({
      grossSales: 750,
      platformFees: 150,
      totalEarned: 600,
      availableBalance: 100,
      pendingBalance: 0,
      allocatedBalance: 40,
      withdrawnBalance: 0,
    });
    expect(classifyOrderSources).toHaveBeenCalledOnce();
  });

  it.each([
    ['PENDING', 'RESERVED', 90000, 50000, 0],
    ['APPROVED', 'RESERVED', 90000, 50000, 0],
    ['REJECTED', 'RELEASED', 140000, 0, 0],
    ['PAID', 'SETTLED', 90000, 0, 50000],
  ] as const)('preserves the 140,000 net on a partial withdrawal at %s', async (status, allocation, availableBalance, allocatedBalance, withdrawnBalance) => {
    const row = earning({
      status: 'AVAILABLE', grossAmount: decimal(200000), platformFee: decimal(60000), netAmount: decimal(140000),
      payoutAllocations: [{ amount: decimal(50000), status: allocation, payout: { status } }],
    });
    const prisma = makePrisma([row], [{ id: row.orderId, status: 'COMPLETED', amount: row.grossAmount }]);
    const res = response();
    await new EarningsController(prisma as any).getInstructorEarningsSummary({ headers: {} } as any, res as any);
    expect(res.json.mock.calls[0][0].data).toMatchObject({ totalEarned: 140000, availableBalance, allocatedBalance, withdrawnBalance });
  });

  it('reports gross, fee, net, refund, reserved payout and withdrawn amounts from owner snapshots', async () => {
    const earnings = [
      earning({ id: 'available', orderId: 'order-available', grossAmount: decimal(1_000), platformFee: decimal(200), netAmount: decimal(800) }),
      earning({ id: 'allocated', orderId: 'order-allocated', status: 'PENDING', grossAmount: decimal(2_000), platformFee: decimal(600), netAmount: decimal(1_400), payoutAllocations: [{ amount: decimal(1_400), status: 'RESERVED', payout: { status: 'PENDING' } }] }),
      earning({ id: 'legacy-held', orderId: 'order-legacy-held', status: 'HELD', grossAmount: decimal(700), platformFee: decimal(100), netAmount: decimal(600) }),
      earning({ id: 'withdrawn', orderId: 'order-withdrawn', status: 'WITHDRAWN', grossAmount: decimal(3_000), platformFee: decimal(1_200), netAmount: decimal(1_800) }),
      earning({ id: 'refunded', orderId: 'order-refunded', status: 'REFUNDED', grossAmount: decimal(4_000), platformFee: decimal(1_000), netAmount: decimal(3_000) }),
      earning({ id: 'withdrawn-refund', orderId: 'order-withdrawn-refund', status: 'WITHDRAWN', grossAmount: decimal(5_000), platformFee: decimal(1_500), netAmount: decimal(3_500), payoutAllocations: [{ amount: decimal(3_500), status: 'SETTLED', payout: { status: 'PAID' } }] }),
      earning({ id: 'awaiting', orderId: 'order-awaiting', status: 'PENDING', grossAmount: decimal(6_000), platformFee: decimal(1_800), netAmount: decimal(4_200) }),
    ];
    const orders = earnings.map((row: any) => ({
      id: row.orderId,
      status: row.status === 'REFUNDED' || row.id === 'withdrawn-refund' ? 'REFUNDED' : 'COMPLETED',
      amount: row.grossAmount,
      courseTitle: 'HTTP reliability',
    }));
    const prisma = makePrisma(earnings, orders);
    const controller = new EarningsController(prisma as any);
    const res = response();

    await controller.getInstructorEarningsSummary({ headers: {} } as any, res as any);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        grossSales: 12_700,
        platformFees: 3_900,
        totalEarned: 8_800,
        availableBalance: 800,
        pendingBalance: 4_200,
        allocatedBalance: 1_400,
        withdrawnBalance: 5_300,
        totalOrders: 5,
        refundGrossAmount: 9_000,
        refundNetAmount: 6_500,
        refundOrderCount: 2,
        refundedAfterPayoutGrossAmount: 5_000,
        refundedAfterPayoutNetAmount: 3_500,
        refundedAfterPayoutCount: 1,
      },
    }));
    expect(prisma.instructorEarning.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { instructorId: 'creator-1' },
      select: expect.objectContaining({ payoutAllocations: expect.any(Object) }),
    }));
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { instructorId: 'creator-1', id: { in: earnings.map((row: any) => row.orderId) } },
    }));
  });

  it('returns an empty summary without treating missing rows as a load failure', async () => {
    const prisma = makePrisma([], []);
    const controller = new EarningsController(prisma as any);
    const res = response();

    await controller.getInstructorEarningsSummary({ headers: {} } as any, res as any);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        grossSales: 0,
        platformFees: 0,
        totalEarned: 0,
        availableBalance: 0,
        pendingBalance: 0,
        allocatedBalance: 0,
        withdrawnBalance: 0,
        totalOrders: 0,
        refundGrossAmount: 0,
        refundOrderCount: 0,
      }),
    }));
  });
});

describe('Creator earnings statement', () => {
  it('joins only the owner order title/status and payout allocation onto each fee snapshot', async () => {
    const prisma = makePrisma(
      [earning({ payoutAllocations: [{ amount: decimal(30), status: 'RESERVED', payout: { status: 'PENDING' } }] })],
      [{ id: 'order-1', status: 'COMPLETED', amount: decimal(100), courseTitle: 'HTTP reliability' }],
    );
    const controller = new EarningsController(prisma as any);
    const res = response();

    await controller.getInstructorEarnings({ headers: {} } as any, res as any);

    expect(prisma.order.findMany).toHaveBeenCalledWith({
      where: { instructorId: 'creator-1', id: { in: ['order-1'] } },
      select: { id: true, status: true, amount: true, courseTitle: true, productTitle: true },
    });
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({
        courseTitle: 'HTTP reliability',
        orderAmount: 100,
        grossAmount: 100,
        platformFee: 20,
        netAmount: 80,
        orderStatus: 'COMPLETED',
        payoutStatus: 'PENDING',
        payoutAllocationAmount: 30,
        reservedAmount: 30,
        withdrawnAmount: 0,
      })],
    }));
    expect(res.json.mock.calls[0][0].data[0]).not.toHaveProperty('sourceMode');
  });
});

describe('Creator payout profile eligibility', () => {
  it.each([
    ['CREATOR', { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' }, 403],
    ['CREATOR', { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' }, 503],
    ['INSTRUCTOR', { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' }, 403],
    ['INSTRUCTOR', { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' }, 503],
    ['ADMIN', { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' }, 403],
  ] as const)('blocks payout profile writes for %s when eligibility is denied or unavailable', async (role, decision, statusCode) => {
    eligibilityMock.checkCreatorMutationEligibility.mockResolvedValue(decision);
    const profileUpsert = vi.fn().mockResolvedValue({ bankName: 'Bank', bankAccountMasked: '****1234', accountHolder: 'Creator' });
    const controller = new EarningsController({ instructorPayoutProfile: { upsert: profileUpsert } } as any);
    const res = response('creator-1', role);

    await controller.upsertInstructorPayoutProfile({
      headers: { 'x-trace-id': 'trace-profile-guard' },
      body: { bankAccount: '12345678', bankName: 'Bank', accountHolder: 'Creator' },
    } as any, res as any);

    expect(eligibilityMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', role, 'trace-profile-guard');
    expect(res.status).toHaveBeenCalledWith(statusCode);
    expect(profileUpsert).not.toHaveBeenCalled();
  });

  it('saves payout profile for a currently eligible Creator', async () => {
    eligibilityMock.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'unit-key');
    const profileUpsert = vi.fn().mockResolvedValue({ bankAccount: '12345678', updatedAt: new Date(0), bankName: 'Bank', bankAccountMasked: '****5678', accountHolder: 'Creator' });
    const controller = new EarningsController({ instructorPayoutProfile: { upsert: profileUpsert } } as any);
    const res = response('creator-1', 'CREATOR');

    await controller.upsertInstructorPayoutProfile({
      headers: { 'x-trace-id': 'trace-profile-eligible' },
      body: { bankAccount: '12345678', bankName: 'Bank', accountHolder: 'Creator' },
    } as any, res as any);

    expect(profileUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { instructorId: 'creator-1' },
      create: expect.objectContaining({ instructorId: 'creator-1', bankAccount: '12345678' }),
    }));
    vi.unstubAllEnvs();
    expect(res.json.mock.calls[0][0].data.profileVersion).toMatch(/^[a-f0-9]{64}$/);
    expect(res.json.mock.calls[0][0].data).not.toHaveProperty('bankAccount');
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
