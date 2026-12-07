import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ catalog: vi.fn(), version: vi.fn(), proof: vi.fn(), outbox: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCreatorPathPurchaseManifest: mocks.catalog, getCourseVersionById: mocks.version,
}));
vi.mock('../../infrastructure/clients/payment-client.js', () => ({ getPaymentCreatorPathOrderProof: mocks.proof }));
vi.mock('../../infrastructure/messaging/outbox.js', () => ({ enqueueEnrollmentCreatedOutbox: mocks.outbox }));

import { syncPurchasedCreatorPathUpdates } from './creator-path-purchase-updates.js';
import type { PrismaService } from '../../prisma/prisma.service.js';

const pathId = '10000000-0000-4000-8000-000000000001';
const orderId = '20000000-0000-4000-8000-000000000001';
const firstId = '30000000-0000-4000-8000-000000000001';
const addedId = '30000000-0000-4000-8000-000000000002';
const firstPin = '40000000-0000-4000-8000-000000000001';
const firstLatest = '40000000-0000-4000-8000-000000000003';
const addedVersion = '40000000-0000-4000-8000-000000000002';
const input = { userId: 'learner-1', pathId, traceId: 'path-update-test' };
const original = {
  id: '50000000-0000-4000-8000-000000000001', userId: input.userId, pathId,
  pathRevision: 1, pathFingerprint: 'original', sourceOrderId: orderId,
  manifest: { pathId, sourceOrderId: orderId, learningMode: 'FREE', contentOrder: [firstId], entries: [{
    contentId: firstId, requestedCourseVersionId: firstPin, learnedCourseVersionId: firstPin,
    accessAtPurchase: 'GRANTED', source: { kind: 'PATH_ORDER', id: orderId, lineId: firstId },
  }] },
};

function fixture() {
  const receiptFind = vi.fn().mockResolvedValue(null);
  const receiptCreate = vi.fn().mockResolvedValue({ id: 'expansion' });
  const enrollmentFind = vi.fn().mockImplementation(async ({ where }) =>
    where.userId_courseId.courseId === firstId
      ? { id: 'old-enrollment', courseId: firstId, courseVersionId: firstPin, revokedAt: null }
      : null);
  const sourceFind = vi.fn().mockImplementation(async ({ where }) =>
    where.enrollmentId === 'old-enrollment' ? { id: 'old-source', revokedAt: null } : null);
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: original.id }]),
    creatorPathEnrollmentManifest: {
      findUnique: receiptFind, findFirst: vi.fn().mockResolvedValue(null), create: receiptCreate,
    },
    enrollment: {
      findUnique: enrollmentFind,
      create: vi.fn().mockImplementation(async ({ data }) => ({ id: `enrollment:${data.courseId}`, ...data })),
      update: vi.fn().mockImplementation(async ({ where, data }) => ({ id: where.id, ...data })),
    },
    enrollmentEntitlementSource: {
      findFirst: sourceFind, create: vi.fn().mockResolvedValue({ id: 'new-source' }),
    },
  };
  const db = {
    creatorPathEnrollmentManifest: {
      findFirst: vi.fn().mockResolvedValue(original), findUnique: receiptFind,
    },
    $transaction: vi.fn().mockImplementation(async callback => callback(tx)),
  };
  return { db: db as unknown as PrismaService, raw: db, tx, receiptFind, receiptCreate };
}

describe('purchased Creator Path publication updates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.catalog.mockResolvedValue({
      pathId, pathSlug: 'reliable-apis', pathRevision: 2, pathFingerprint: 'published-update',
      creatorId: 'creator-1', title: 'Reliable APIs', pricingModel: 'PATH_FIXED', priceVnd: 120000,
      trialContentId: firstId, learningMode: 'FREE', contentOrder: [firstId, addedId],
      contents: [
        { contentId: firstId, courseVersionId: firstLatest, available: true },
        { contentId: addedId, courseVersionId: addedVersion, available: true },
      ],
    });
    mocks.proof.mockResolvedValue({ ok: true, data: {
      orderId, userId: input.userId, creatorPathId: pathId, status: 'COMPLETED', authoritative: true,
    } });
    mocks.version.mockImplementation(async (id: string) => ({
      id, courseId: id === addedVersion ? addedId : firstId, status: 'PUBLISHED',
      creatorContentDocument: { title: 'API reading', description: 'A published API reading lesson.', priceVnd: 0,
        lesson: { stableLessonKey: `lesson:${id}`, title: 'API reading', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Understand retries.' } }, practice: [] },
    }));
    mocks.outbox.mockResolvedValue({ id: 'outbox', created: true });
  });

  it('adds a published Content under the original purchase without repinning existing progress', async () => {
    const { db, tx, receiptCreate } = fixture();
    await syncPurchasedCreatorPathUpdates(db, input);

    expect(tx.enrollment.update).not.toHaveBeenCalled();
    expect(tx.enrollment.create).toHaveBeenCalledOnce();
    expect(tx.enrollment.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: input.userId, courseId: addedId, courseVersionId: addedVersion }) });
    expect(tx.enrollmentEntitlementSource.create).toHaveBeenCalledWith({ data: expect.objectContaining({ sourceType: 'PATH_ORDER', sourceId: orderId, courseVersionId: addedVersion }) });
    expect(receiptCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      sourceOrderId: null, pathRevision: 2,
      manifest: expect.objectContaining({ sourceOrderId: orderId, parentManifestId: original.id, entries: expect.arrayContaining([
        expect.objectContaining({ contentId: firstId, learnedCourseVersionId: firstPin }),
        expect.objectContaining({ contentId: addedId, learnedCourseVersionId: addedVersion }),
      ]) }),
    }) });
    expect(mocks.outbox).toHaveBeenCalledOnce();
    expect(mocks.outbox).toHaveBeenCalledWith(tx, expect.objectContaining({
      creator_path_id: pathId, order_id: orderId, course_id: addedId,
    }), input.traceId, original.id);
    expect(original.manifest.contentOrder).toEqual([firstId]);
  });

  it('does not grant publication updates from a trial-only account', async () => {
    const { db, raw } = fixture();
    raw.creatorPathEnrollmentManifest.findFirst.mockResolvedValueOnce(null);
    await syncPurchasedCreatorPathUpdates(db, input);
    expect(mocks.proof).not.toHaveBeenCalled();
    expect(raw.$transaction).not.toHaveBeenCalled();
  });

  it('does not grant updates after the Payment owner says the purchase is inactive', async () => {
    const { db, raw } = fixture();
    mocks.proof.mockResolvedValueOnce({ ok: false, status: 404 });
    await syncPurchasedCreatorPathUpdates(db, input);
    expect(raw.$transaction).not.toHaveBeenCalled();
  });

  it('rechecks local revocation while holding the original purchase lock', async () => {
    const { db, tx, receiptCreate } = fixture();
    tx.enrollmentEntitlementSource.findFirst.mockResolvedValueOnce({ id: 'refunded-source', revokedAt: new Date() });
    await syncPurchasedCreatorPathUpdates(db, input);
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.enrollment.create).not.toHaveBeenCalled();
    expect(receiptCreate).not.toHaveBeenCalled();
  });

  it('reuses an already-created expansion receipt without granting again', async () => {
    const { db, raw, receiptFind } = fixture();
    receiptFind.mockResolvedValue({ id: 'already-expanded' });
    await syncPurchasedCreatorPathUpdates(db, input);
    expect(raw.$transaction).not.toHaveBeenCalled();
  });

  it('fails closed on unavailable or mismatched owner proof', async () => {
    const { db, raw } = fixture();
    mocks.proof.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(syncPurchasedCreatorPathUpdates(db, input)).rejects.toThrow();
    expect(raw.$transaction).not.toHaveBeenCalled();
    mocks.proof.mockResolvedValueOnce({ ok: true, data: { orderId, userId: 'another-learner', creatorPathId: pathId, status: 'COMPLETED', authoritative: true } });
    await expect(syncPurchasedCreatorPathUpdates(db, input)).rejects.toThrow();
    expect(raw.$transaction).not.toHaveBeenCalled();
  });
});
