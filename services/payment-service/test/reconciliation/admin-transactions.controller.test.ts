import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminTransactionsController } from '../../src/reconciliation/admin-transactions.controller.js';

function createResponse() {
  const res: any = {
    locals: { userId: 'admin-1', userRole: 'ADMIN' },
    status: vi.fn(() => res),
    json: vi.fn((body: unknown) => body),
  };
  return res;
}

function makePrisma() {
  return {
    order: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    payout: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    instructorEarning: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      aggregate: vi.fn().mockResolvedValue({ _sum: { netAmount: 0 } }),
      groupBy: vi.fn().mockResolvedValue([]),
    },
  };
}

describe('AdminTransactionsController', () => {
  beforeEach(() => vi.clearAllMocks());

  it('filters inflow tab by status, currency, and verification', async () => {
    const prisma = makePrisma();
    prisma.order.findMany.mockResolvedValue([
      {
        id: 'order-1',
        userId: 'user-1',
        amount: 100_000,
        currency: 'VND',
        status: 'COMPLETED',
        paymentMethod: 'SEPAY',
        paymentCode: 'NEX-1',
        providerTransactionId: 'sepay-tx-1',
        paidAt: new Date('2026-12-01T00:00:00.000Z'),
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);
    prisma.order.count.mockResolvedValue(1);
    prisma.order.groupBy.mockResolvedValue([{ currency: 'VND', _sum: { amount: 100_000 }, _count: { _all: 1 } }]);

    const res = createResponse();
    const result = await new AdminTransactionsController(prisma as never).list(
      { query: { tab: 'inflow', status: 'COMPLETED', currency: 'vnd', verification: 'PROVIDER_VERIFIED' }, headers: {} } as never,
      res,
    ) as any;

    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'COMPLETED',
        currency: 'VND',
        providerTransactionId: { not: null },
      }),
    }));
    expect(result.data.items[0]).toMatchObject({
      id: 'order-1',
      amount: 100_000,
      verificationStatus: 'PROVIDER_VERIFIED',
    });
  });

  it('rejects the retired refund tab', async () => {
    const result = await new AdminTransactionsController(makePrisma() as never).list(
      { query: { tab: 'refund' }, headers: {} } as never, createResponse(),
    );
    expect(result).toMatchObject({ success: false, code: 400 });
  });

  it('supports status filter on payout tab', async () => {
    const prisma = makePrisma();
    prisma.payout.findMany.mockResolvedValue([
      {
        id: 'payout-1',
        instructorId: 'creator-1',
        amount: 200_000,
        bankAccountMasked: '****1234',
        status: 'APPROVED',
        settlementReference: null,
        attemptCount: 0,
        transferStartedAt: null,
        settledAt: null,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);
    prisma.payout.count.mockResolvedValue(1);
    prisma.payout.aggregate.mockResolvedValue({ _sum: { amount: 200_000 } });
    prisma.payout.groupBy.mockResolvedValue([{ status: 'APPROVED', _sum: { amount: 200_000 }, _count: { _all: 1 } }]);

    const res = createResponse();
    const result = await new AdminTransactionsController(prisma as never).list(
      { query: { tab: 'payout', status: 'APPROVED' }, headers: {} } as never,
      res,
    ) as any;

    expect(prisma.payout.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'APPROVED',
        destinationSnapshot: { path: ['settlement', 'simulation'], equals: expect.anything() },
      }),
    }));
    expect(result.data.summary.statusBreakdown).toMatchObject({
      APPROVED: { count: 1, totalAmountDecimal: '200000' },
    });
  });

  it('returns amount=netAmount, split fields, status filter, and statusBreakdown on earning tab', async () => {
    const prisma = makePrisma();
    prisma.instructorEarning.findMany.mockResolvedValue([
      {
        id: 'earning-1',
        orderId: 'order-1',
        instructorId: 'creator-1',
        courseId: 'course-1',
        creatorPathId: null,
        grossAmount: 100_000,
        platformFee: 30_000,
        netAmount: 70_000,
        revenueSharePct: 0.7,
        platformFeePct: 0.3,
        status: 'HELD',
        availableAt: new Date('2026-12-08T00:00:00.000Z'),
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);
    prisma.instructorEarning.count.mockResolvedValue(1);
    prisma.instructorEarning.aggregate.mockResolvedValue({ _sum: { netAmount: 70_000 } });
    prisma.instructorEarning.groupBy.mockResolvedValue([
      { status: 'HELD', _sum: { netAmount: 70_000 }, _count: { _all: 1 } },
      { status: 'AVAILABLE', _sum: { netAmount: 35_000 }, _count: { _all: 1 } },
    ]);

    const res = createResponse();
    const result = await new AdminTransactionsController(prisma as never).list(
      { query: { tab: 'earning', status: 'HELD' }, headers: {} } as never,
      res,
    ) as any;

    expect(prisma.instructorEarning.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'HELD' }),
    }));
    expect(result.data.items[0]).toMatchObject({
      id: 'earning-1',
      amount: 70_000,
      grossAmount: 100_000,
      platformFee: 30_000,
      netAmount: 70_000,
    });
    expect(result.data.summary.statusBreakdown).toBeDefined();
    expect(result.data.summary.mixedStatuses).toBe(false);
  });
});
