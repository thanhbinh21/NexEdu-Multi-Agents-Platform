import { describe, expect, it, vi } from 'vitest';
const eligibilityMock = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/lib/auth-client.js', () => eligibilityMock);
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
  it('derives the Creator filter from identity and returns only safe sale fields', async () => {
    const prisma = { order: {
      count: vi.fn().mockResolvedValue(21),
      findMany: vi.fn().mockResolvedValue([{ id: 'order-1', productType: 'COURSE', productTitle: 'HTTP', courseTitle: 'Old title', amount: decimal(100_000), currency: 'VND', status: 'COMPLETED', createdAt: new Date('2026-11-01'), paidAt: new Date('2026-11-01'), userId: 'private-buyer', paymentCode: 'private-code' }]),
    } };
    const res = response('creator-1');
    await new EarningsController(prisma as any).getCreatorOrders({ headers: {}, query: { page: '2', limit: '20', status: 'COMPLETED', q: 'HTTP' } } as any, res as any);
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ instructorId: 'creator-1', status: 'COMPLETED' }), skip: 20, take: 20 }));
    const data = res.json.mock.calls[0][0].data;
    expect(data).toMatchObject({ total: 21, page: 2, limit: 20, hasMore: false, items: [{ productTitle: 'HTTP', amount: 100_000 }] });
    expect(data.items[0]).not.toHaveProperty('userId');
    expect(data.items[0]).not.toHaveProperty('paymentCode');
  });

  it('rejects a client-supplied Creator identity or invalid page before querying sales', async () => {
    const prisma = { order: { findMany: vi.fn(), count: vi.fn() } };
    for (const query of [{ instructorId: 'another-creator' }, { page: '-1' }]) {
      const res = response();
      await new EarningsController(prisma as any).getCreatorOrders({ headers: {}, query } as any, res as any);
      expect(res.status).toHaveBeenCalledWith(400);
    }
    expect(prisma.order.findMany).not.toHaveBeenCalled();
  });
});

describe('Creator earnings summary', () => {
  it('reports gross, fee, net, refund, reserved payout and withdrawn amounts from owner snapshots', async () => {
    const earnings = [
      earning({ id: 'available', orderId: 'order-available', grossAmount: decimal(1_000), platformFee: decimal(200), netAmount: decimal(800) }),
      earning({ id: 'allocated', orderId: 'order-allocated', status: 'PENDING', grossAmount: decimal(2_000), platformFee: decimal(600), netAmount: decimal(1_400), payoutAllocations: [{ amount: decimal(1_400), status: 'RESERVED', payout: { status: 'PENDING' } }] }),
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
        grossSales: 12_000,
        platformFees: 3_800,
        totalEarned: 8_200,
        availableBalance: 800,
        heldBalance: 0,
        pendingBalance: 4_200,
        allocatedBalance: 1_400,
        withdrawnBalance: 5_300,
        totalOrders: 4,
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
        heldBalance: 0,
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
    const profileUpsert = vi.fn().mockResolvedValue({ bankName: 'Bank', bankAccountMasked: '****5678', accountHolder: 'Creator' });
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
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
