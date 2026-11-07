import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReconciliationService } from '../../src/reconciliation/reconciliation.service.js';

const httpMock = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => httpMock);

describe('ReconciliationService bounded scan', () => {
  beforeEach(() => vi.clearAllMocks());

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
});
