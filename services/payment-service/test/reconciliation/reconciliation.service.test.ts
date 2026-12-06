import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReconciliationService } from '../../src/reconciliation/reconciliation.service.js';

const httpMock = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => httpMock);

describe('ReconciliationService bounded scan', () => {
  beforeEach(() => vi.clearAllMocks());

  it('clears fulfillment findings whose Payment source order was deleted and leaves financial findings open', async () => {
    const staleSignal = {
      id: 'stale-signal', invariantType: 'ENROLLMENT_SIGNAL', status: 'OPEN',
      snapshot: { payment: { id: 'deleted-order' } },
    };
    const liveSignal = {
      id: 'live-signal', invariantType: 'ENROLLMENT_SIGNAL', status: 'OPEN',
      snapshot: { payment: { id: 'live-order' } },
    };
    const orphanEarning = {
      id: 'orphan-earning', invariantType: 'CREATOR_EARNING', status: 'OPEN',
      snapshot: { payment: { id: 'deleted-order' } },
    };
    const updateMany = vi.fn();
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'live-order' }]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([]) },
      reconciliationFinding: {
        findMany: vi.fn(async ({ where }: { where: { OR?: unknown } }) => where.OR ? [] : [staleSignal, liveSignal]),
        updateMany,
      },
    };

    const result = await new ReconciliationService(prisma as never).scan('trace-deleted-source', 100);

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['stale-signal'] } },
      data: expect.objectContaining({ status: 'CLEARED', resolution: expect.stringContaining('Payment source order no longer exists') }),
    }));
    expect(result.summary.clearedFindings).toBe(1);
    expect(prisma.reconciliationFinding.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { invariantType: { in: ['ORDER_ENROLLMENT', 'ENROLLMENT_SIGNAL', 'PATH_ENTITLEMENT'] }, status: 'OPEN' },
    }));
  });

  it('clears resolved findings only for exact orders included in the bounded owner snapshot scan', async () => {
    const staleFindings = [
      {
        id: 'scanned-order-finding', invariantKey: 'payment-order:scanned-order:enrollment', invariantType: 'ORDER_ENROLLMENT',
        snapshot: { payment: { id: 'scanned-order' } },
      },
      {
        id: 'scanned-signal-finding', invariantKey: 'learning-enrollment:enrollment-1:course-signal', invariantType: 'ENROLLMENT_SIGNAL',
        snapshot: { payment: { id: 'scanned-order' }, enrollment: { id: 'enrollment-1', orderId: 'scanned-order' } },
      },
      {
        id: 'outside-bounded-scan-finding', invariantKey: 'payment-order:outside-scan:enrollment', invariantType: 'ORDER_ENROLLMENT',
        snapshot: { payment: { id: 'outside-scan' } },
      },
      {
        id: 'wrong-invariant-finding', invariantKey: 'payment-order:scanned-order:enrollment', invariantType: 'ENROLLMENT_SIGNAL',
        snapshot: { payment: { id: 'scanned-order' } },
      },
    ];
    const updateMany = vi.fn();
    const prisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'scanned-order', userId: 'student-1', productType: 'COURSE', courseId: 'course-1', courseVersionId: 'version-1', instructorId: 'creator-1',
          amount: { toString: () => '1000', toNumber: () => 1000 }, revenueSharePct: { toNumber: () => 0.7 }, platformFeePct: { toNumber: () => 0.3 },
          currency: 'VND', status: 'COMPLETED', paidAt: null, providerTransactionId: null,
        }, {
          id: 'outside-scan', userId: 'student-2', productType: 'COURSE', courseId: 'course-2', courseVersionId: 'version-2', instructorId: 'creator-2',
          amount: { toString: () => '1000' }, currency: 'VND', status: 'COMPLETED', paidAt: null, providerTransactionId: null,
        }]),
      },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn(),
        findMany: vi.fn(async ({ where }: { where: { OR?: Array<{ invariantType: string; invariantKey: { in: string[] } }> } }) =>
          staleFindings.filter((finding) => where.OR?.some((entry) => entry.invariantType === finding.invariantType && entry.invariantKey.in.includes(finding.invariantKey)))),
        updateMany,
      },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([{
        orderId: 'scanned-order',
        instructorId: 'creator-1',
        courseId: 'course-1',
        creatorPathId: null,
        grossAmount: { toNumber: () => 1000 },
        platformFee: { toNumber: () => 300 },
        netAmount: { toNumber: () => 700 },
        revenueSharePct: { toNumber: () => 0.7 },
        platformFeePct: { toNumber: () => 0.3 },
        status: 'HELD',
      }]) },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => {
      const items = String(url).includes('/internal/reconciliation/enrollments')
        ? [{ id: 'enrollment-1', userId: 'student-1', courseId: 'course-1', courseVersionId: 'version-1', orderId: 'scanned-order', enrolledAt: '2026-10-08T00:00:00.000Z', revokedAt: null }]
        : [{ id: 'signal-1', userId: 'student-1', courseId: 'course-1', courseVersionId: 'version-1', orderId: 'scanned-order', createdAt: '2026-10-08T00:00:00.000Z' }];
      return new Response(JSON.stringify({ success: true, data: { items } }), { status: 200 });
    });

    const service = new ReconciliationService(prisma as never);
    const result = await service.scan('trace-bounded', 1);

    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2 }));
    expect(result.summary).toMatchObject({ checkedOrders: 1, effectiveLimit: 1, truncated: true });
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['scanned-order-finding', 'scanned-signal-finding'] } },
      data: expect.objectContaining({ status: 'CLEARED' }),
    }));
    expect(updateMany.mock.calls[0][0].where.id.in).not.toContain('outside-bounded-scan-finding');
    expect(updateMany.mock.calls[0][0].where.id.in).not.toContain('wrong-invariant-finding');

    updateMany.mockClear();
    httpMock.fetchWithTimeout.mockRejectedValue(new Error('Learning owner unavailable'));
    await expect(service.scan('trace-owner-unavailable', 1)).rejects.toThrow('Learning owner unavailable');
    expect(prisma.reconciliationFinding.upsert).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('detects orphan InstructorEarning rows and internal split violations even outside the order window', async () => {
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: {
        findMany: vi.fn()
          .mockResolvedValueOnce([]) // scannedOrders empty
          .mockResolvedValueOnce([{ id: 'existing-outside-order' }]), // orphan check finds one order exists, one does not
      },
      instructorEarning: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'earning-orphan-1',
            orderId: 'missing-order-1',
            instructorId: 'creator-1',
            courseId: 'course-1',
            creatorPathId: null,
            grossAmount: { toNumber: () => 50_000 },
            platformFee: { toNumber: () => 0.3 },
            netAmount: { toNumber: () => 50_000 },
            revenueSharePct: { toNumber: () => 0.7 },
            platformFeePct: { toNumber: () => 0.3 },
            status: 'AVAILABLE',
          },
          {
            id: 'earning-bad-split-outside',
            orderId: 'existing-outside-order',
            instructorId: 'creator-2',
            courseId: 'course-2',
            creatorPathId: null,
            grossAmount: { toNumber: () => 100_000 },
            platformFee: { toNumber: () => -10 },
            netAmount: { toNumber: () => 100_010 },
            revenueSharePct: { toNumber: () => 0.7 },
            platformFeePct: { toNumber: () => 0.3 },
            status: 'HELD',
          },
        ]),
      },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };

    const result = await new ReconciliationService(prisma as never).scan('trace-orphan-split', 100);

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantType: 'CREATOR_EARNING',
        classification: 'ORPHAN_CREATOR_EARNING',
        ownerService: 'payment-service',
        status: 'OPEN',
      }),
    }));
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantKey: 'payment-order:missing-order-1:creator-earning',
        invariantType: 'CREATOR_EARNING',
        classification: 'CREATOR_EARNING_MISMATCH',
        ownerService: 'payment-service',
      }),
    }));
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantKey: 'payment-order:existing-outside-order:creator-earning',
        invariantType: 'CREATOR_EARNING',
        classification: 'CREATOR_EARNING_MISMATCH',
        ownerService: 'payment-service',
      }),
    }));
    expect(result.summary.activeFindings).toBeGreaterThanOrEqual(3);
  });

  it('detects REFUNDED orders that still have an active non-REFUNDED InstructorEarning', async () => {
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'refunded-order-1',
          userId: 'student-1',
          productType: 'COURSE',
          courseId: 'course-1',
          courseVersionId: 'version-1',
          creatorPathId: null,
          instructorId: 'creator-1',
          amount: { toString: () => '100000', toNumber: () => 100_000 },
          revenueSharePct: { toNumber: () => 0.7 },
          platformFeePct: { toNumber: () => 0.3 },
          currency: 'VND',
          status: 'REFUNDED',
          paidAt: new Date('2026-10-08T00:00:00.000Z'),
          providerTransactionId: 'tx-1',
        }]),
      },
      instructorEarning: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'earning-active-1',
          orderId: 'refunded-order-1',
          instructorId: 'creator-1',
          courseId: 'course-1',
          creatorPathId: null,
          grossAmount: { toNumber: () => 100_000 },
          platformFee: { toNumber: () => 30_000 },
          netAmount: { toNumber: () => 70_000 },
          revenueSharePct: { toNumber: () => 0.7 },
          platformFeePct: { toNumber: () => 0.3 },
          status: 'AVAILABLE',
        }]),
      },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async () => new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 }));

    await new ReconciliationService(prisma as never).scan('trace-refunded-active-earning', 100);

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantKey: 'payment-order:refunded-order-1:creator-earning',
        invariantType: 'CREATOR_EARNING',
        classification: 'REFUNDED_ORDER_ACTIVE_EARNING',
        ownerService: 'payment-service',
        status: 'OPEN',
      }),
    }));
  });

  it('is idempotent across rescans and does not create duplicate OPEN findings', async () => {
    const stored = new Map<string, Record<string, unknown>>();
    const prisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      instructorEarning: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'earning-orphan-dup',
          orderId: 'missing-order-dup',
          instructorId: 'creator-1',
          courseId: 'course-1',
          creatorPathId: null,
          grossAmount: { toNumber: () => 50_000 },
          platformFee: { toNumber: () => 15_000 },
          netAmount: { toNumber: () => 35_000 },
          revenueSharePct: { toNumber: () => 0.7 },
          platformFeePct: { toNumber: () => 0.3 },
          status: 'AVAILABLE',
        }]),
      },
      reconciliationFinding: {
        findUnique: vi.fn(async ({ where }: { where: { invariantKey: string } }) => stored.get(where.invariantKey) ?? null),
        upsert: vi.fn(async ({ where, create, update }: { where: { invariantKey: string }; create: Record<string, unknown>; update: Record<string, unknown> }) => {
          const existing = stored.get(where.invariantKey);
          const next = existing ? { ...existing, ...update } : { id: `finding-${stored.size + 1}`, ...create };
          stored.set(where.invariantKey, next);
          return next;
        }),
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };

    const service = new ReconciliationService(prisma as never);
    await service.scan('trace-rescan-1', 100);
    await service.scan('trace-rescan-2', 100);

    expect(stored.size).toBe(1);
    const [onlyFinding] = [...stored.values()];
    expect(onlyFinding).toMatchObject({
      invariantType: 'CREATOR_EARNING',
      classification: 'ORPHAN_CREATOR_EARNING',
      status: 'OPEN',
    });
  });
});
