import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ version: vi.fn(), catalog: vi.fn(), enrollmentEvent: vi.fn(), syncUpdates: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', async original => ({
  ...await original<typeof import('../../infrastructure/clients/course-client.js')>(),
  getCourseVersionById: mocks.version,
  getCreatorPathPurchaseManifest: mocks.catalog,
}));
vi.mock('../../infrastructure/messaging/outbox.js', async original => ({
  ...await original<typeof import('../../infrastructure/messaging/outbox.js')>(),
  enqueueEnrollmentCreatedOutbox: mocks.enrollmentEvent,
}));
vi.mock('./creator-path-purchase-updates.js', () => ({ syncPurchasedCreatorPathUpdates: mocks.syncUpdates }));
import { handleCreatorPathOrderCompletedEvent } from '../../infrastructure/messaging/kafka-consumer.js';
import { LearningController } from './learning.controller.js';

describe('Creator Path grant bounded version reads', () => {
  it('recovers a completed path on the next manifest request without rewriting a prior certificate', async () => {
    const pathId = '10000000-0000-4000-8000-000000000001';
    const findUnique = vi.fn().mockResolvedValue({ status: 'REVOKED' });
    const findFirst = vi.fn().mockResolvedValue(null);
    const controller = new LearningController({ certificate: { findFirst, findUnique } } as never, {} as never);
    vi.spyOn(controller as any, 'creatorPathLearningState').mockResolvedValue({
      registration: { pathId, pathRevision: 2 }, learningMode: 'FREE',
      contentOrder: ['owned'], completedContentIds: ['owned'], unlockedContentIds: ['owned'], entitledContentIds: ['owned'],
    });
    const response = await controller.getLearnerCreatorPathManifest({ headers: {}, user: { userId: 'learner' }, params: { pathId }, query: {}, method: 'GET', url: '' });
    expect(response.code).toBe(200);
    expect(findUnique).toHaveBeenCalledWith({ where: { userId_creatorPathId_creatorPathRevision: {
      userId: 'learner', creatorPathId: pathId, creatorPathRevision: 2,
    } } });
  });

  it('keeps purchased access available when checking for newer publications fails', async () => {
    const pathId = '10000000-0000-4000-8000-000000000001';
    mocks.syncUpdates.mockRejectedValueOnce(new Error('Catalog unavailable'));
    const controller = new LearningController({} as never, {} as never);
    vi.spyOn(controller as any, 'creatorPathLearningState').mockResolvedValue({
      registration: { pathId, sourceOrderId: 'original-order' }, learningMode: 'FREE',
      contentOrder: ['owned'], completedContentIds: [], unlockedContentIds: ['owned'], entitledContentIds: ['owned'],
    });
    const response = await controller.getLearnerCreatorPathManifest({ headers: {}, user: { userId: 'learner' }, params: { pathId }, query: {}, method: 'GET', url: '' });
    expect(response).toMatchObject({ success: true, code: 200, data: { sourceOrderId: 'original-order', entitledContentIds: ['owned'], updatesPending: true } });
  });

  it('grants only the server-selected trial Content and creates no full Path manifest', async () => {
    const pathId = '10000000-0000-4000-8000-000000000001';
    const contentId = '20000000-0000-4000-8000-000000000001';
    const versionId = '30000000-0000-4000-8000-000000000001';
    mocks.catalog.mockResolvedValue({ pathId, pathRevision: 2, pathFingerprint: 'published', priceVnd: 125000,
      trialContentId: contentId, contents: [{ contentId, courseVersionId: versionId, available: true }] });
    const source = vi.fn();
    const create = vi.fn().mockResolvedValue({ id: 'trial-enrollment', courseVersionId: versionId });
    const tx = { $executeRaw: vi.fn(), enrollment: { findUnique: vi.fn().mockResolvedValue(null), upsert: create }, enrollmentEntitlementSource: { upsert: source } };
    const controller = new LearningController({ $transaction: vi.fn().mockImplementation(callback => callback(tx)) } as never, {} as never);
    const response = await controller.registerCreatorPathTrial({ headers: {}, user: { userId: 'learner', userRole: 'LEARNER' }, params: { pathId }, query: {}, method: 'POST', url: '', body: { contentId: 'untrusted-other-content' } });
    expect(response).toMatchObject({ success: true, data: { accessType: 'TRIAL', trialContentId: contentId, trialCourseVersionId: versionId } });
    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(tx, expect.objectContaining({ course_id: contentId, course_version_id: versionId, enrollment_kind: 'TRIAL' }), '', pathId);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ courseId: contentId }) }));
    expect(source).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ sourceType: 'PATH_TRIAL', sourceId: `${pathId}:learner` }) }));
  });

  it('rejects trial enrollment when the published selected Content is unavailable', async () => {
    mocks.catalog.mockResolvedValue({ trialContentId: 'trial', contents: [{ contentId: 'trial', available: false }] });
    const transaction = vi.fn();
    const controller = new LearningController({ $transaction: transaction } as never, {} as never);
    const response = await controller.registerCreatorPathTrial({ headers: {}, user: { userId: 'learner', userRole: 'LEARNER' }, params: { pathId: '10000000-0000-4000-8000-000000000001' }, query: {}, method: 'POST', url: '' });
    expect(response).toMatchObject({ success: false, code: 409 });
    expect(transaction).not.toHaveBeenCalled();
  });
  it('bounds version reads and emits one summary only after complete free or paid grants', async () => {
    let active = 0, peak = 0;
    mocks.version.mockImplementation(async (id: string) => {
      active++; peak = Math.max(peak, active);
      const admitted = active <= 8;
      await new Promise(resolve => setTimeout(resolve, 1));
      active--;
      return admitted ? { id, courseId: id, status: 'PUBLISHED', creatorContentDocument: {
        title: 'Bài đọc HTTP', description: 'Kiểm tra quyền sở hữu khi nhận request.', priceVnd: 0,
        lesson: { stableLessonKey: `lesson:${id}`, title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Kiểm tra quyền trước khi cập nhật dữ liệu.' } },
        attachments: [], practice: [],
      } } : null;
    });
    const tx = {
      $queryRaw: vi.fn(),
      enrollment: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn(({ data }) => ({ ...data, id: data.courseId })) },
      enrollmentEntitlementSource: { create: vi.fn() },
      creatorPathEnrollmentManifest: { findUnique: vi.fn(), create: vi.fn() },
      outboxEvent: { findUnique: vi.fn(), upsert: vi.fn().mockResolvedValue({ id: 'outbox' }) },
    };
    const transaction = vi.fn(fn => fn(tx));
    const pathId = '20000000-0000-4000-8000-000000000001';
    const controller = new LearningController({
      creatorPathEnrollmentManifest: tx.creatorPathEnrollmentManifest,
      enrollment: { findMany: vi.fn().mockResolvedValue([]) }, $transaction: transaction,
    } as never, {} as never);
    mocks.catalog.mockResolvedValue({
      pathId, pathRevision: 1, pathFingerprint: 'hash', title: 'HTTP', creatorId: 'creator', priceVnd: 0,
      contents: Array.from({ length: 12 }, (_, i) => ({ contentId: 'content-' + i, courseVersionId: 'content-' + i, available: true })),
    });
    const result = await controller.registerFreeCreatorPath({
      headers: {}, user: { userId: 'learner' }, params: { pathId }, query: {}, method: 'POST', url: '',
      body: { requestKey: '10000000-0000-4000-8000-000000000001', creatorId: 'untrusted' },
    });
    expect(result).toMatchObject({ code: 201, success: true });
    expect(peak).toBeLessThanOrEqual(8);
    expect(mocks.version).toHaveBeenCalledTimes(12);
    expect(transaction).toHaveBeenCalledOnce();
    expect(tx.outboxEvent.upsert).toHaveBeenCalledOnce();
    expect(tx.outboxEvent.upsert.mock.calls[0][0].create).toMatchObject({
      topic: 'learning.path.enrolled.v1', payload: { creator_id: 'creator', user_id: 'learner', path_title: 'HTTP' },
    });
    expect(tx.creatorPathEnrollmentManifest.create.mock.invocationCallOrder[0]).toBeLessThan(tx.outboxEvent.upsert.mock.invocationCallOrder[0]);

    const ids = ['30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002'];
    const event = { event_id: 'event', trace_id: 'trace', data: {
      user_id: 'learner', creator_id: 'creator', order_id: ids[0], creator_path_id: ids[1],
      path_revision: 1, path_fingerprint: 'hash', path_title: 'HTTP',
      entries: ids.map(id => ({ line_id: id, content_id: id, course_version_id: id,
        content_title: 'HTTP', content_slug: null, unit_price_vnd: 100, charged_amount_vnd: 100, access_at_quote: 'NEW' as const })),
      amount: 200, currency: 'VND', payment_method: 'sepay' as const, payment_reference: 'ref',
      provider_transaction_id: 'tx', paid_at: '2026-10-08T12:00:00.000Z',
    } };
    const prisma = { ...tx, $transaction: transaction } as never;
    tx.outboxEvent.upsert.mockClear();
    tx.enrollmentEntitlementSource.create.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('grant failed'));
    await expect(handleCreatorPathOrderCompletedEvent(prisma, event)).rejects.toThrow('grant failed');
    expect(tx.outboxEvent.upsert).not.toHaveBeenCalled();
    await handleCreatorPathOrderCompletedEvent(prisma, event);
    expect(tx.outboxEvent.upsert).toHaveBeenCalledOnce();
    expect(tx.outboxEvent.upsert.mock.calls[0][0].create.payload).toMatchObject({ order_id: ids[0], creator_id: 'creator' });

    tx.outboxEvent.upsert.mockClear();
    const stale = { ...event.data.entries[0], charged_amount_vnd: 0, access_at_quote: 'ALREADY_OWNED' as const };
    await handleCreatorPathOrderCompletedEvent(prisma, {
      ...event, data: { ...event.data, amount: 100, entries: [stale, event.data.entries[1]] },
    });
    expect(tx.outboxEvent.upsert).not.toHaveBeenCalled();
  });
});
