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
import { LearningController } from './learning.controller.js';

describe('Creator Path grant bounded version reads', () => {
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
  it('registers 12 Contents within the existing dependency concurrency capacity', async () => {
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
    const transaction = vi.fn().mockResolvedValue({ entries: [] });
    const controller = new LearningController({ creatorPathEnrollmentManifest: { findUnique: vi.fn().mockResolvedValue(null) }, $transaction: transaction } as never, {} as never);
    const entries = Array.from({ length: 12 }, (_, i) => ({ contentId: `content-${i}`, courseVersionId: `content-${i}`, lineId: `content-${i}` }));
    const result = await (controller as any).applyCreatorPathGrant({ requestKey: 'seed-request', contentOrder: entries.map(entry => entry.contentId) }, entries);
    expect(result.status).toBe(201);
    expect(peak).toBeLessThanOrEqual(8);
    expect(mocks.version).toHaveBeenCalledTimes(12);
    expect(transaction).toHaveBeenCalledOnce();
  });
});
