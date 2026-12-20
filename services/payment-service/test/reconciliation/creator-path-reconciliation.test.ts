import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReconciliationService } from '../../src/reconciliation/reconciliation.service.js';

const httpMock = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => httpMock);

const orderId = '11111111-1111-4111-8111-111111111111';
const pathId = '22222222-2222-4222-8222-222222222222';
const contentId = '33333333-3333-4333-8333-333333333333';
const versionId = '44444444-4444-4444-8444-444444444444';

function pathOrder(status: 'COMPLETED' | 'REFUNDED') {
  return {
    id: orderId,
    userId: 'learner-1',
    productType: 'CREATOR_PATH',
    courseId: null,
    courseVersionId: null,
    creatorPathId: pathId,
    productTitle: 'HTTP reliability',
    purchaseManifest: { pathRevision: 2, pathFingerprint: 'path-fingerprint' },
    instructorId: 'creator-1',
    amount: { toString: () => '50000', toNumber: () => 50000 },
    revenueSharePct: { toNumber: () => 0.7 },
    platformFeePct: { toNumber: () => 0.3 },
    currency: 'VND',
    status,
    paidAt: new Date('2026-10-27T00:00:00.000Z'),
    providerTransactionId: 'provider-tx-1',
    lines: [{ lineId: 'line-1', contentId, courseVersionId: versionId, accessAtQuote: 'NEW' }],
  };
}

function learningSnapshot(withActiveSource: boolean) {
  return {
    orderId,
    userId: 'learner-1',
    pathId,
    pathRevision: 2,
    pathFingerprint: 'path-fingerprint',
    manifest: {
      pathId,
      pathRevision: 2,
      pathFingerprint: 'path-fingerprint',
      sourceOrderId: orderId,
      entries: [{
        contentId,
        requestedCourseVersionId: versionId,
        learnedCourseVersionId: versionId,
        accessAtPurchase: 'GRANTED',
        source: { kind: 'PATH_ORDER', id: orderId, lineId: 'line-1' },
      }],
    },
    entitlementSources: withActiveSource ? [{
      sourceLineId: 'line-1',
      courseVersionId: versionId,
      revokedAt: null,
      enrollment: { userId: 'learner-1', courseId: contentId, courseVersionId: versionId, revokedAt: null },
    }] : [],
  };
}

function creatorEarning() {
  return {
    orderId,
    instructorId: 'creator-1',
    courseId: null,
    creatorPathId: pathId,
    grossAmount: { toNumber: () => 50000 },
    platformFee: { toNumber: () => 15000 },
    netAmount: { toNumber: () => 35000 },
    revenueSharePct: { toNumber: () => 0.7 },
    platformFeePct: { toNumber: () => 0.3 },
    status: 'AVAILABLE',
  };
}

describe('Creator Path payment reconciliation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('finds a completed Path order whose purchased Content grant is missing', async () => {
    const order = pathOrder('COMPLETED');
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([creatorEarning()]) },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learningSnapshot(false)] : [] },
    }), { status: 200 }));

    const result = await new ReconciliationService(prisma as never).scan('trace-path-missing', 10);

    expect(result.summary).toMatchObject({ checkedOrders: 1, checkedCreatorPathOrders: 1, activeFindings: 1 });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantKey: `payment-path-order:${orderId}:entitlement`,
        invariantType: 'PATH_ENTITLEMENT',
        classification: 'MISSING_PATH_ENTITLEMENT',
        ownerService: 'learning-service',
      }),
    }));
  });

  it('creates an Admin finding when a completed Creator Path order has no Creator earning', async () => {
    const order = pathOrder('COMPLETED');
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([]) },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learningSnapshot(true)] : [] },
    }), { status: 200 }));

    const result = await new ReconciliationService(prisma as never).scan('trace-path-missing-earning', 10);

    expect(result.summary).toMatchObject({ checkedOrders: 1, activeFindings: 1 });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantKey: `payment-order:${orderId}:creator-earning`,
        invariantType: 'CREATOR_EARNING',
        classification: 'MISSING_CREATOR_EARNING',
        ownerService: 'payment-service',
      }),
    }));
  });

  it('finds a Creator earning whose recorded split differs from the paid order snapshot', async () => {
    const order = pathOrder('COMPLETED');
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      instructorEarning: {
        findMany: vi.fn().mockResolvedValue([{
          orderId,
          instructorId: 'creator-1',
          courseId: null,
          creatorPathId: pathId,
          grossAmount: { toNumber: () => 50000 },
          platformFee: { toNumber: () => 10000 },
          netAmount: { toNumber: () => 40000 },
          revenueSharePct: { toNumber: () => 0.7 },
          platformFeePct: { toNumber: () => 0.3 },
        }]),
      },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learningSnapshot(true)] : [] },
    }), { status: 200 }));

    await new ReconciliationService(prisma as never).scan('trace-path-mismatched-earning', 10);

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        invariantKey: `payment-order:${orderId}:creator-earning`,
        invariantType: 'CREATOR_EARNING',
        classification: 'CREATOR_EARNING_MISMATCH',
        ownerService: 'payment-service',
      }),
    }));
  });

  it('finds active Path grants left after a full refund', async () => {
    const order = pathOrder('REFUNDED');
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      reconciliationFinding: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learningSnapshot(true)] : [] },
    }), { status: 200 }));

    await new ReconciliationService(prisma as never).scan('trace-path-refund', 10);

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ classification: 'REFUNDED_PATH_WITH_ACTIVE_ENTITLEMENT' }),
    }));
  });

  it('clears a missing Path entitlement finding after Learning confirms the recovered grant', async () => {
    let finding: Record<string, any> | null = null;
    let grantRecovered = false;
    const updateMany = vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (finding) Object.assign(finding, data);
      return { count: finding ? 1 : 0 };
    });
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([pathOrder('COMPLETED')]) },
      reconciliationFinding: {
        findUnique: vi.fn(async () => finding),
        upsert: vi.fn(async ({ create, update }: { create: Record<string, any>; update: Record<string, any> }) => {
          finding = { id: 'path-entitlement-finding', ...(finding ?? create), ...update };
          return finding;
        }),
        findMany: vi.fn(async ({ where }: { where: { OR?: Array<{ invariantType: string; invariantKey: { in: string[] } }> } }) =>
          finding && where.OR?.some((entry) => entry.invariantType === finding!.invariantType && entry.invariantKey.in.includes(String(finding!.invariantKey)))
            ? [{ id: finding.id, status: finding.status, evidenceHash: finding.evidenceHash }]
            : []),
        updateMany,
      },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([creatorEarning()]) },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: {
        items: String(url).includes('/creator-path-orders')
          ? grantRecovered ? [learningSnapshot(true)] : []
          : [],
      },
    }), { status: 200 }));

    const service = new ReconciliationService(prisma as never);
    const missing = await service.scan('trace-path-grant-missing', 10);
    expect(missing.findings).toEqual([expect.objectContaining({
      classification: 'MISSING_PATH_MANIFEST', status: 'OPEN',
    })]);

    grantRecovered = true;
    const recovered = await service.scan('trace-path-grant-recovered', 10);

    expect(recovered.summary).toMatchObject({ activeFindings: 0, clearedFindings: 1 });
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ id: 'path-entitlement-finding', status: 'OPEN', evidenceHash: expect.any(String) }] },
      data: expect.objectContaining({ status: 'CLEARED', resolvedBy: 'system:reconciliation' }),
    }));
  });

  it('PAY-02: accepts PATH_FIXED ALREADY_OWNED line granted as PATH_ORDER keeping its prior version pin', async () => {
    const oldVersionId = '55555555-5555-4555-8555-555555555555';
    const order = {
      ...pathOrder('COMPLETED'),
      purchaseManifest: { pricingModel: 'PATH_FIXED', pathRevision: 2, pathFingerprint: 'path-fingerprint' },
      lines: [{ lineId: 'line-owned', contentId, courseVersionId: versionId, accessAtQuote: 'ALREADY_OWNED' }],
    };
    const learning = {
      orderId,
      userId: 'learner-1',
      pathId,
      pathRevision: 2,
      pathFingerprint: 'path-fingerprint',
      manifest: {
        pricingModel: 'PATH_FIXED',
        pathId,
        pathRevision: 2,
        pathFingerprint: 'path-fingerprint',
        sourceOrderId: orderId,
        entries: [{
          contentId,
          requestedCourseVersionId: versionId,
          learnedCourseVersionId: oldVersionId,
          accessAtPurchase: 'GRANTED',
          source: { kind: 'PATH_ORDER', id: orderId, lineId: 'line-owned' },
        }],
      },
      entitlementSources: [{
        sourceLineId: 'line-owned',
        courseVersionId: oldVersionId,
        revokedAt: null,
        hasPriorActiveSource: true,
        enrollment: { userId: 'learner-1', courseId: contentId, courseVersionId: oldVersionId, revokedAt: null },
      }],
    };
    const upsert = vi.fn();
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([creatorEarning()]) },
      reconciliationFinding: { findUnique: vi.fn().mockResolvedValue(null), upsert, findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learning] : [] },
    }), { status: 200 }));

    const result = await new ReconciliationService(prisma as never).scan('trace-pay02-path-fixed-owned', 10);

    expect(result.summary.activeFindings).toBe(0);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('PAY-02: accepts PATH_FIXED NEW line preserving prior pin when Learning confirms hasPriorActiveSource', async () => {
    const oldVersionId = '55555555-5555-4555-8555-555555555555';
    const order = {
      ...pathOrder('COMPLETED'),
      purchaseManifest: { pricingModel: 'PATH_FIXED', pathRevision: 2, pathFingerprint: 'path-fingerprint' },
      lines: [{ lineId: 'line-1', contentId, courseVersionId: versionId, accessAtQuote: 'NEW' }],
    };
    const learning = {
      orderId,
      userId: 'learner-1',
      pathId,
      pathRevision: 2,
      pathFingerprint: 'path-fingerprint',
      manifest: {
        pricingModel: 'PATH_FIXED',
        pathId,
        pathRevision: 2,
        pathFingerprint: 'path-fingerprint',
        sourceOrderId: orderId,
        entries: [{
          contentId,
          requestedCourseVersionId: versionId,
          learnedCourseVersionId: oldVersionId,
          accessAtPurchase: 'GRANTED',
          source: { kind: 'PATH_ORDER', id: orderId, lineId: 'line-1' },
        }],
      },
      entitlementSources: [{
        sourceLineId: 'line-1',
        courseVersionId: oldVersionId,
        revokedAt: null,
        hasPriorActiveSource: true,
        enrollment: { userId: 'learner-1', courseId: contentId, courseVersionId: oldVersionId, revokedAt: null },
      }],
    };
    const upsert = vi.fn();
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([creatorEarning()]) },
      reconciliationFinding: { findUnique: vi.fn().mockResolvedValue(null), upsert, findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learning] : [] },
    }), { status: 200 }));

    const result = await new ReconciliationService(prisma as never).scan('trace-pay02-new-prior', 10);

    expect(result.summary.activeFindings).toBe(0);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('PAY-02: still flags PATH_FIXED NEW line with mismatched pin when there is no prior active source', async () => {
    const oldVersionId = '55555555-5555-4555-8555-555555555555';
    const order = {
      ...pathOrder('COMPLETED'),
      purchaseManifest: { pricingModel: 'PATH_FIXED', pathRevision: 2, pathFingerprint: 'path-fingerprint' },
      lines: [{ lineId: 'line-1', contentId, courseVersionId: versionId, accessAtQuote: 'NEW' }],
    };
    const learning = {
      orderId,
      userId: 'learner-1',
      pathId,
      pathRevision: 2,
      pathFingerprint: 'path-fingerprint',
      manifest: {
        pricingModel: 'PATH_FIXED',
        pathId,
        pathRevision: 2,
        pathFingerprint: 'path-fingerprint',
        sourceOrderId: orderId,
        entries: [{
          contentId,
          requestedCourseVersionId: versionId,
          learnedCourseVersionId: oldVersionId,
          accessAtPurchase: 'GRANTED',
          source: { kind: 'PATH_ORDER', id: orderId, lineId: 'line-1' },
        }],
      },
      entitlementSources: [{
        sourceLineId: 'line-1',
        courseVersionId: oldVersionId,
        revokedAt: null,
        hasPriorActiveSource: false,
        enrollment: { userId: 'learner-1', courseId: contentId, courseVersionId: oldVersionId, revokedAt: null },
      }],
    };
    const upsert = vi.fn(async ({ create }: { create: Record<string, unknown> }) => create);
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      instructorEarning: { findMany: vi.fn().mockResolvedValue([creatorEarning()]) },
      reconciliationFinding: { findUnique: vi.fn().mockResolvedValue(null), upsert, findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    };
    httpMock.fetchWithTimeout.mockImplementation(async (url: string) => new Response(JSON.stringify({
      success: true,
      data: { items: String(url).includes('/creator-path-orders') ? [learning] : [] },
    }), { status: 200 }));

    const result = await new ReconciliationService(prisma as never).scan('trace-pay02-bad-pin', 10);

    expect(result.summary.activeFindings).toBe(1);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ classification: 'MISSING_PATH_ENTITLEMENT', severity: 'HIGH' }),
    }));
  });
});
