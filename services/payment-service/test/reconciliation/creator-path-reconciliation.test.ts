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
    amount: { toString: () => '50000' },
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
            ? [{ id: finding.id }]
            : []),
        updateMany,
      },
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
      where: { id: { in: ['path-entitlement-finding'] } },
      data: expect.objectContaining({ status: 'CLEARED', resolvedBy: 'system:reconciliation' }),
    }));
  });
});
