import { describe, expect, it, vi } from 'vitest';
import { ReconciliationController } from '../../src/infrastructure/recovery/reconciliation.controller.js';

describe('Learning reconciliation snapshots', () => {
  it.each([
    [null, null, false, 'MISSING'],
    [null, null, true, 'DLQ'],
    [null, { revokedAt: new Date(), enrollment: { revokedAt: null } }, false, 'REVOKED'],
    [null, { revokedAt: null, enrollment: { revokedAt: null } }, false, 'RECORDED'],
    [{ revokedAt: new Date() }, null, false, 'REVOKED'],
  ] as const)('checks secondary sources and DLQ before authorizing redelivery %#', async (primary, secondary, failed, expected) => {
    const orderId = '11111111-1111-4111-8111-111111111111';
    const eventId = '22222222-2222-4222-8222-222222222222';
    const db = {
      enrollment: { findUnique: vi.fn().mockResolvedValue(primary) },
      enrollmentEntitlementSource: { findMany: vi.fn().mockResolvedValue(secondary ? [secondary] : []) },
      creatorPathEnrollmentManifest: { findUnique: vi.fn().mockResolvedValue(null) },
      failedEvent: { findFirst: vi.fn().mockResolvedValue(failed ? { id: 'failed' } : null) },
    };
    const response = await new ReconciliationController(db as never).getOrderEffects({
      headers: {}, query: { orderId, eventId },
    } as never);
    expect(response.data).toEqual({ orderId, eventId, state: expected });
  });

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

  it('PAY-02: reports hasPriorActiveSource when the enrollment has another active entitlement source outside the Path order', async () => {
    const findSources = vi.fn()
      .mockResolvedValueOnce([{
        sourceId: 'order-1', sourceLineId: 'line-1', courseVersionId: 'version-v1', revokedAt: null,
        enrollmentId: 'enr-1',
        enrollment: { id: 'enr-1', orderId: null, userId: 'learner-1', courseId: 'content-1', courseVersionId: 'version-v1', revokedAt: null },
      }])
      .mockResolvedValueOnce([{
        enrollmentId: 'enr-1', sourceType: 'LEGACY_ORDER', sourceId: 'legacy-1',
      }]);
    const prisma = {
      creatorPathEnrollmentManifest: {
        findMany: vi.fn().mockResolvedValue([{
          sourceOrderId: 'order-1', userId: 'learner-1', pathId: 'path-1', pathRevision: 2,
          pathFingerprint: 'fp', manifest: { entries: [] },
        }]),
      },
      enrollmentEntitlementSource: { findMany: findSources },
    };

    const result = await new ReconciliationController(prisma as never).getCreatorPathOrderSnapshot({
      headers: { 'x-trace-id': 'trace-prior' },
      query: { orderIds: 'order-1' },
    } as never);

    expect(result.data?.items[0]?.entitlementSources[0]).toMatchObject({
      sourceLineId: 'line-1',
      hasPriorActiveSource: true,
    });
  });
});
