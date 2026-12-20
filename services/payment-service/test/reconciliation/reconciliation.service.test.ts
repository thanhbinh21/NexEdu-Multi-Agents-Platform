import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReconciliationService } from '../../src/reconciliation/reconciliation.service.js';

const httpMock = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => httpMock);

function courseOrder(id: string, courseId: string, userId: string) {
  return {
    id, userId, productType: 'COURSE', courseId, courseVersionId: 'version-1', instructorId: 'creator-1',
    amount: { toString: () => '1000', toNumber: () => 1000 }, revenueSharePct: { toNumber: () => 0.7 }, platformFeePct: { toNumber: () => 0.3 },
    currency: 'VND', status: 'COMPLETED', paidAt: null, providerTransactionId: null,
  };
}

describe('ReconciliationService bounded scan', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not clear findings on a malformed owner ACK', async () => {
    const updateMany = vi.fn();
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([courseOrder('inside', 'course', 'student')]) },
      reconciliationFinding: { updateMany, findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    };
    httpMock.fetchWithTimeout.mockImplementation(async () => Response.json({ success: 'false', data: { items: [] } }));
    await expect(new ReconciliationService(prisma as never).scan('trace')).rejects.toMatchObject({ statusCode: 503 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it.each(['CLEARED', 'VERIFIED'])('confirms a matching %s finding when its key was checked', async status => {
    const row = { id: 'finding', status, evidenceHash: 'proof', invariantKey: 'payment-order:inside:enrollment' };
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([courseOrder('inside', 'course', 'student')]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([]) },
      reconciliationFinding: {
        findUnique: vi.fn(async ({ where }) => where.id ? { ...row } : null),
        upsert: vi.fn(async ({ create }) => create),
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(async ({ data }) => { Object.assign(row, data); return { count: 1 }; }),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => Response.json({
      success: true, data: { items: url.includes('/enrollments?') ? [{
        id: 'enrollment', orderId: 'inside', userId: 'student', courseId: 'course', courseVersionId: 'version-1',
      }] : [] },
    }));
    const result = await new ReconciliationService(prisma as never).verifyFinding('finding', 'admin', 'trace');
    expect(result.verification.verified).toBe(true);
    expect(result.current?.status).toBe('VERIFIED');
  });

  it('does not verify a resolved finding outside the current bounded scan', async () => {
    const outsideFinding = {
      id: 'outside-finding', invariantKey: 'payment-order:outside-order:enrollment',
      status: 'CLEARED', evidenceHash: 'old-evidence', lastSeenAt: new Date('2026-10-01T00:00:00.000Z'),
      resolvedAt: new Date('2026-10-01T00:00:00.000Z'), resolvedBy: 'admin-1',
    };
    const scannedOrder = courseOrder('scanned-order', 'course-1', 'student-1');
    const outsideOrder = courseOrder('outside-order', 'course-2', 'student-2');
    const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...outsideFinding, ...data }));
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([scannedOrder, outsideOrder]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([]) },
      reconciliationFinding: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string } }) => where.id === outsideFinding.id ? outsideFinding : null),
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => ({ ...create, id: String(create.invariantKey) })),
        findMany: vi.fn().mockResolvedValue([]),
        update,
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async () => new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 }));
    const service = new ReconciliationService(prisma as never);
    const scan = service['scanWithScope'].bind(service);
    vi.spyOn(service as any, 'scanWithScope').mockImplementation((traceId) => scan(String(traceId), 1));

    const result = await service.verifyFinding(outsideFinding.id, 'admin-1', 'trace-outside-verify');

    expect(result.scan.truncated).toBe(true);
    expect(result.current).toMatchObject({ id: outsideFinding.id, status: 'CLEARED' });
    expect(result.verification).toMatchObject({ verified: false });
    expect(update).not.toHaveBeenCalled();
  });

  it('does not report an old resolved repair as verified when the finding was outside the post-repair scan', async () => {
    const outsideFinding = {
      id: 'outside-finding', invariantKey: 'payment-order:outside-order:enrollment', invariantType: 'ORDER_ENROLLMENT',
      classification: 'MISSING_ENROLLMENT', status: 'RESOLVED', evidenceHash: 'old-evidence',
      snapshot: { payment: { id: 'outside-order', userId: 'student-2', courseId: 'course-2', courseVersionId: 'version-1', status: 'COMPLETED' }, enrollment: null, paymentEvidenceHash: 'payment-hash' },
    };
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([courseOrder('scanned-order', 'course-1', 'student-1'), courseOrder('outside-order', 'course-2', 'student-2')]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([]) },
      reconciliationFinding: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string; invariantKey?: string } }) => where.id === outsideFinding.id ? outsideFinding : null),
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => ({ ...create, id: String(create.invariantKey) })),
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async () => new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 }));
    const service = new ReconciliationService(prisma as never);
    const scan = service['scanWithScope'].bind(service);
    vi.spyOn(service as any, 'scanWithScope').mockImplementation((traceId) => scan(String(traceId), 1));

    const result = await service.resolveFinding({
      id: outsideFinding.id, action: 'REPAIR_OWNER', reason: 'Restore missing enrollment', actorId: 'admin-1', traceId: 'trace-outside-repair',
    });

    expect(result.finding).toMatchObject({ id: outsideFinding.id, status: 'RESOLVED' });
    expect(result.verification).toMatchObject({ verified: false });
  });

  it('keeps an order-level earning finding open when only its bounded earning row was checked', async () => {
    const outsideFinding = {
      id: 'outside-earning-finding', invariantKey: 'payment-order:outside-order:creator-earning',
      invariantType: 'CREATOR_EARNING', status: 'OPEN',
    };
    const outsideEarning = {
      id: 'outside-earning', orderId: 'outside-order', instructorId: 'creator-2', courseId: 'course-2', creatorPathId: null,
      grossAmount: { toNumber: () => 1000 }, platformFee: { toNumber: () => 300 }, netAmount: { toNumber: () => 700 },
      revenueSharePct: { toNumber: () => 0.7 }, platformFeePct: { toNumber: () => 0.3 }, status: 'AVAILABLE',
    };
    const updateMany = vi.fn();
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValueOnce([courseOrder('scanned-order', 'course-1', 'student-1'), courseOrder('outside-order', 'course-2', 'student-2')]).mockResolvedValueOnce([{ id: 'outside-order' }]) },
      instructorEarning: {
        findMany: vi.fn((query?: { where?: { orderId?: { in: string[] } } }) => Promise.resolve(query?.where?.orderId ? [] : [outsideEarning])),
      },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => ({ ...create, id: String(create.invariantKey) })),
        findMany: vi.fn(async ({ where }: { where: { OR?: Array<{ invariantKey?: { in?: string[] } }> } }) =>
          where.OR?.some((item) => item.invariantKey?.in?.includes(outsideFinding.invariantKey)) ? [outsideFinding] : []),
        updateMany,
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async () => new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 }));

    await new ReconciliationService(prisma as never).scan('trace-outside-earning', 1);

    expect(updateMany).not.toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: expect.arrayContaining([outsideFinding.id]) } }),
    }));
  });

  it('does not clear a stale finding whose status or evidence changed after the scan read', async () => {
    const staleSnapshot = {
      id: 'stale-earning-finding', invariantKey: 'creator-earning:earning-1:orphan',
      invariantType: 'CREATOR_EARNING', status: 'OPEN', evidenceHash: 'evidence-before',
    };
    let currentFinding = { ...staleSnapshot };
    const updateMany = vi.fn(async ({ where, data }: { where: { OR?: Array<{ id: string; status: string; evidenceHash: string }> }; data: Record<string, unknown> }) => {
      const matches = where.OR?.some((condition) => condition.id === currentFinding.id
        && condition.status === currentFinding.status && condition.evidenceHash === currentFinding.evidenceHash) ?? false;
      if (matches) currentFinding = { ...currentFinding, ...data } as typeof currentFinding;
      return { count: matches ? 1 : 0 };
    });
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'existing-order' }]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([{
        id: 'earning-1', orderId: 'existing-order', instructorId: 'creator-1', courseId: 'course-1', creatorPathId: null,
        grossAmount: { toNumber: () => 1000 }, platformFee: { toNumber: () => 300 }, netAmount: { toNumber: () => 700 },
        revenueSharePct: { toNumber: () => 0.7 }, platformFeePct: { toNumber: () => 0.3 }, status: 'AVAILABLE',
      }]) },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn(),
        findMany: vi.fn(async ({ where }: { where: { OR?: unknown } }) => {
          if (where.OR) {
            currentFinding = { ...currentFinding, status: 'VERIFIED', evidenceHash: 'evidence-after' };
            return [staleSnapshot];
          }
          return [];
        }),
        updateMany,
      },
    };

    const result = await new ReconciliationService(prisma as never).scan('trace-stale-write', 1);

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ id: staleSnapshot.id, status: 'OPEN', evidenceHash: 'evidence-before' }] },
    }));
    expect(currentFinding).toMatchObject({ status: 'VERIFIED', evidenceHash: 'evidence-after' });
    expect(result.summary.clearedFindings).toBe(0);
  });

  it('clears fulfillment findings whose Payment source order was deleted and leaves financial findings open', async () => {
    const staleSignal = {
      id: 'stale-signal', invariantType: 'ENROLLMENT_SIGNAL', status: 'OPEN',
      evidenceHash: 'stale-signal-evidence',
      snapshot: { payment: { id: 'deleted-order' } },
    };
    const liveSignal = {
      id: 'live-signal', invariantType: 'ENROLLMENT_SIGNAL', status: 'OPEN',
      evidenceHash: 'live-signal-evidence',
      snapshot: { payment: { id: 'live-order' } },
    };
    const orphanEarning = {
      id: 'orphan-earning', invariantType: 'CREATOR_EARNING', status: 'OPEN',
      snapshot: { payment: { id: 'deleted-order' } },
    };
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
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
      where: { OR: [{ id: 'stale-signal', status: 'OPEN', evidenceHash: 'stale-signal-evidence' }] },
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
        status: 'OPEN', evidenceHash: 'scanned-order-evidence',
        snapshot: { payment: { id: 'scanned-order' } },
      },
      {
        id: 'scanned-signal-finding', invariantKey: 'learning-enrollment:enrollment-1:course-signal', invariantType: 'ENROLLMENT_SIGNAL',
        status: 'OPEN', evidenceHash: 'scanned-signal-evidence',
        snapshot: { payment: { id: 'scanned-order' }, enrollment: { id: 'enrollment-1', orderId: 'scanned-order' } },
      },
      {
        id: 'outside-bounded-scan-finding', invariantKey: 'payment-order:outside-scan:enrollment', invariantType: 'ORDER_ENROLLMENT',
        status: 'OPEN', evidenceHash: 'outside-evidence',
        snapshot: { payment: { id: 'outside-scan' } },
      },
      {
        id: 'wrong-invariant-finding', invariantKey: 'payment-order:scanned-order:enrollment', invariantType: 'ENROLLMENT_SIGNAL',
        status: 'OPEN', evidenceHash: 'wrong-evidence',
        snapshot: { payment: { id: 'scanned-order' } },
      },
    ];
    const updateMany = vi.fn().mockResolvedValue({ count: 2 });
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
        status: 'AVAILABLE',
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
      where: { OR: expect.arrayContaining([
        { id: 'scanned-order-finding', status: 'OPEN', evidenceHash: 'scanned-order-evidence' },
        { id: 'scanned-signal-finding', status: 'OPEN', evidenceHash: 'scanned-signal-evidence' },
      ]) },
      data: expect.objectContaining({ status: 'CLEARED' }),
    }));
    const clearedIds = updateMany.mock.calls[0][0].where.OR.map((condition: { id: string }) => condition.id);
    expect(clearedIds).not.toContain('outside-bounded-scan-finding');
    expect(clearedIds).not.toContain('wrong-invariant-finding');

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
            status: 'AVAILABLE',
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

  it('PAY-04: returns a stable nextCursor when truncated and scans the next window without dropping orders', async () => {
    const order1 = { ...courseOrder('order-1', 'course-1', 'student-1'), createdAt: new Date('2026-10-01T00:00:00.000Z') };
    const order2 = { ...courseOrder('order-2', 'course-2', 'student-2'), createdAt: new Date('2026-10-01T00:01:00.000Z') };
    const findMany = vi.fn()
      .mockResolvedValueOnce([order1, order2])
      .mockResolvedValueOnce([order2]);
    const prisma = {
      order: { findMany },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([]) },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => ({ id: String(create.invariantKey), ...create })),
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => Response.json({
      success: true,
      data: {
        items: String(url).includes('/enrollments?')
          ? [order1, order2].map((o) => ({ id: `enr-${o.id}`, orderId: o.id, userId: o.userId, courseId: o.courseId, courseVersionId: 'version-1' }))
          : [],
      },
    }));

    const service = new ReconciliationService(prisma as never);
    const page1 = await service.scan('trace-cursor-1', 1);
    expect(page1.summary.truncated).toBe(true);
    expect(page1.summary.checkedOrders).toBe(1);
    expect((page1.summary as { nextCursor?: { createdAt: string; id: string } | null }).nextCursor).toEqual({
      createdAt: order1.createdAt.toISOString(),
      id: 'order-1',
    });

    const page2 = await (service as { scan: (t: string, l: number, c?: { createdAt: string; id: string }) => Promise<typeof page1> })
      .scan('trace-cursor-2', 1, (page1.summary as { nextCursor?: { createdAt: string; id: string } }).nextCursor);
    expect(page2.summary.truncated).toBe(false);
    expect(page2.summary.checkedOrders).toBe(1);
    expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      where: expect.objectContaining({
        OR: [
          { createdAt: { gt: order1.createdAt } },
          { createdAt: order1.createdAt, id: { gt: 'order-1' } },
        ],
      }),
    }));
  });
});
