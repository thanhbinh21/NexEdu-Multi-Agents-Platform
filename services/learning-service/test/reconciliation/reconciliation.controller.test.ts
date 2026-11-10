import { describe, expect, it, vi } from 'vitest';
import { ReconciliationController } from '../../src/infrastructure/recovery/reconciliation.controller.js';

describe('Learning reconciliation snapshots', () => {
  it('returns Path manifests with their order-owned entitlement sources only', async () => {
    const manifest = {
      pathId: 'path-1',
      pathRevision: 3,
      pathFingerprint: 'fingerprint',
      entries: [],
    };
    const prisma = {
      creatorPathEnrollmentManifest: {
        findMany: vi.fn().mockResolvedValue([{
          sourceOrderId: 'order-1', userId: 'learner-1', pathId: 'path-1', pathRevision: 3,
          pathFingerprint: 'fingerprint', manifest,
        }]),
      },
      enrollmentEntitlementSource: {
        findMany: vi.fn().mockResolvedValue([{
          sourceId: 'order-1', sourceLineId: 'line-1', courseVersionId: 'version-1', revokedAt: null,
          enrollment: { userId: 'learner-1', courseId: 'content-1', courseVersionId: 'version-1', revokedAt: null },
        }]),
      },
    };
    const controller = new ReconciliationController(prisma as never);

    const result = await controller.getCreatorPathOrderSnapshot({
      headers: { 'x-trace-id': 'trace-reconcile' },
      query: { orderIds: 'order-1,order-1' },
    } as never);

    expect(prisma.creatorPathEnrollmentManifest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceOrderId: { in: ['order-1'] } },
    }));
    expect(prisma.enrollmentEntitlementSource.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceType: 'PATH_ORDER', sourceId: { in: ['order-1'] } },
    }));
    expect(result).toMatchObject({
      success: true,
      trace_id: 'trace-reconcile',
      data: { items: [{ orderId: 'order-1', userId: 'learner-1', pathId: 'path-1', manifest, entitlementSources: [{ sourceLineId: 'line-1' }] }] },
    });
  });
});
