import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { InternalCourseQueryService } from '../../src/modules/internal/application/internal-course-query.service.js';

function internalController(prisma: unknown) {
  return new InternalController(prisma as never, new InternalCourseQueryService(prisma as never, {} as never), undefined as never, undefined as never, undefined as never);
}

describe('Creator resource immutable version membership', () => {
  it('projects the current serving state with Course access data', async () => {
    const course = {
      id: 'course-1', title: 'Course', slug: 'course', price: { toNumber: () => 0 }, status: 'PUBLISHED',
      saleStatus: 'OPEN', servingStatus: 'UNAVAILABLE', instructorId: 'creator-1', totalLessons: 1,
      totalDuration: 1, level: 'BEGINNER', thumbnail: null, versions: [],
    };
    const prisma = { course: { findUnique: vi.fn().mockResolvedValue(course) } };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseByIdInternal({ headers: {}, params: { id: 'course-1' } } as any, res);

    expect(prisma.course.findUnique).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ servingStatus: true }) }));
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ servingStatus: 'UNAVAILABLE' }) }));
  });

  it('fails closed when the internal Course projection has an unknown serving state', async () => {
    const course = {
      id: 'course-1', title: 'Course', slug: 'course', price: { toNumber: () => 0 }, status: 'PUBLISHED',
      saleStatus: 'OPEN', servingStatus: 'QUARANTINED', instructorId: 'creator-1', totalLessons: 1,
      totalDuration: 1, level: 'BEGINNER', thumbnail: null, versions: [],
    };
    const prisma = { course: { findUnique: vi.fn().mockResolvedValue(course) } };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseByIdInternal({ headers: {}, params: { id: 'course-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 503, data: null }));
  });

  it('returns the creator manifest in the exact CourseVersion response', async () => {
    const creatorContent = {
      schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:video', tips: ['Keep retries bounded.'],
      resources: [{ key: 'code', title: 'Code', kind: 'CODE', mediaAssetId: '11111111-1111-4111-8111-111111111111' }],
      sources: [], support: { mode: 'NONE' },
    };
    const version = { id: 'creator-v1', courseId: 'creator', status: 'PUBLISHED', price: { toNumber: () => 1000 }, creatorContent, sections: [] };
    const prisma = { courseVersion: { findUnique: vi.fn().mockResolvedValue(version) } };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseVersionInternal({ headers: {}, params: { id: 'creator-v1' } } as any, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ id: 'creator-v1', creatorContent }),
    }));
  });

  it('combines legacy lesson membership and exact published resource manifests without latest fallback', async () => {
    const assetId = '11111111-1111-4111-8111-111111111111';
    const content = { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:video', tips: [], sources: [], support: { mode: 'NONE' },
      resources: [{ key: 'code', title: 'Code', kind: 'CODE', mediaAssetId: assetId }] };
    const prisma = {
      lessonVersion: { findMany: vi.fn().mockResolvedValue([{ sectionVersion: { courseVersion: { id: 'legacy-v1', courseId: 'legacy', status: 'RETIRED', course: { servingStatus: 'AVAILABLE' } } } }]) },
      courseVersion: { findMany: vi.fn()
        .mockResolvedValueOnce([
          { id: 'creator-v1', courseId: 'creator', status: 'PUBLISHED', creatorContent: content, course: { servingStatus: 'AVAILABLE' } },
          { id: 'creator-v2', courseId: 'creator', status: 'PUBLISHED', creatorContent: { ...content, resources: [{ ...content.resources[0], mediaAssetId: '22222222-2222-4222-8222-222222222222' }] }, course: { servingStatus: 'AVAILABLE' } },
          { id: 'malformed', courseId: 'creator', status: 'PUBLISHED', creatorContent: { format: 'SINGLE_VIDEO' }, course: { servingStatus: 'AVAILABLE' } },
        ])
        .mockResolvedValueOnce([]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await internalController(prisma).getCourseVersionsForMediaAsset({ headers: {}, params: { id: assetId } } as any, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { versions: [
      { courseId: 'legacy', courseVersionId: 'legacy-v1', servingStatus: 'AVAILABLE', publicationStatus: 'RETIRED' },
      { courseId: 'creator', courseVersionId: 'creator-v1', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED' },
    ] } }));
    expect(prisma.courseVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      status: { in: ['PUBLISHED', 'RETIRED'] }, creatorContent: { path: ['resources'], array_contains: [{ mediaAssetId: assetId }] },
    } }));
  });

  it('maps media nested in a private Content composition snapshot to its target CourseVersion', async () => {
    const assetId = '33333333-3333-4333-8333-333333333333';
    const sourceContentDocument = {
      title: 'Private lesson', description: 'A valid description for this lesson.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:source', title: 'Private lesson', format: 'ARTICLE', source: { kind: 'PDF', mediaAssetId: assetId, filename: 'lesson.pdf' } },
      attachments: [], practice: [],
    };
    const prisma = {
      lessonVersion: { findMany: vi.fn().mockResolvedValue([]) },
      courseVersion: { findMany: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{
          id: 'course-version-1', courseId: 'target-course', status: 'PUBLISHED',
          creatorComposition: { schemaVersion: 1, imports: [{
            sourceKind: 'CONTENT', sourceSkillId: 'source-content', sourceSkillTitle: 'Private lesson',
            sourceVersionId: 'source-content', sourceVersionNumber: 1, sourceDraftRevision: 4,
            sourceFingerprint: 'fingerprint-4', sourceContentDocument,
            targetSectionKeys: ['section:target'], targetLessonKeys: ['lesson:target'],
          }] },
          course: { servingStatus: 'AVAILABLE' },
        }]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseVersionsForMediaAsset({ headers: {}, params: { id: assetId } } as any, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { versions: [
      { courseId: 'target-course', courseVersionId: 'course-version-1', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED' },
    ] } }));
  });

  it.each(['attachment', 'practice'])('adds enrollment-only references to prior versions for the latest %s material', async (kind) => {
    const assetId = '44444444-4444-4444-8444-444444444444';
    const contentDocument = (stableLessonKey: string, attachments: Array<{ title: string; filename: string; mediaAssetId: string }> = []) => ({
      title: 'Published Content', description: 'A published lesson with enough descriptive text.', priceVnd: 0,
      lesson: { stableLessonKey, title: 'Published lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Lesson body.' } },
      attachments, practice: [],
    });
    const latestDocument = contentDocument('lesson:stable', [{ title: 'Workbook', filename: 'workbook.pdf', mediaAssetId: assetId }]);
    if (kind === 'practice') {
      latestDocument.attachments = [];
      (latestDocument as any).practice = [{ key: 'practice:workbook', title: 'Workbook exercise', prompt: 'Complete the workbook.', successCriteria: ['Explain the result.'], starterMaterials: [{ title: 'Workbook', mediaAssetId: assetId }], order: 0 }];
    }
    const unrelatedLatestDocument = contentDocument('lesson:foreign');
    const prisma = {
      lessonVersion: { findMany: vi.fn().mockResolvedValue([]) },
      course: { findMany: vi.fn().mockResolvedValue([
        { id: 'content-1', creatorResourceKind: 'CONTENT', status: 'PUBLISHED', creatorDeletedAt: null, servingStatus: 'AVAILABLE', versions: [{ id: 'content-1-v2', versionNumber: 2, creatorContentDocument: latestDocument }] },
        { id: 'content-2', creatorResourceKind: 'CONTENT', status: 'PUBLISHED', creatorDeletedAt: null, servingStatus: 'AVAILABLE', versions: [{ id: 'content-2-v2', versionNumber: 2, creatorContentDocument: unrelatedLatestDocument }] },
      ]) },
      courseVersion: { findMany: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { id: 'content-1-v2', courseId: 'content-1', status: 'PUBLISHED', creatorResourceKind: 'CONTENT', price: { toNumber: () => 0 }, creatorContentDocument: latestDocument, course: { servingStatus: 'AVAILABLE' } },
          { id: 'content-2-v1', courseId: 'content-2', status: 'RETIRED', creatorResourceKind: 'CONTENT', price: { toNumber: () => 0 }, creatorContentDocument: contentDocument('lesson:foreign', [{ title: 'Workbook', filename: 'workbook.pdf', mediaAssetId: assetId }]), course: { servingStatus: 'AVAILABLE' } },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { id: 'content-1-v1', courseId: 'content-1', status: 'RETIRED', versionNumber: 1, creatorResourceKind: 'CONTENT', creatorContentDocument: contentDocument('lesson:stable'), course: { servingStatus: 'AVAILABLE' } },
          { id: 'content-1-other-lesson', courseId: 'content-1', status: 'PUBLISHED', versionNumber: 1, creatorResourceKind: 'CONTENT', creatorContentDocument: contentDocument('lesson:other'), course: { servingStatus: 'AVAILABLE' } },
          { id: 'content-1-draft', courseId: 'content-1', status: 'DRAFT', versionNumber: 1, creatorResourceKind: 'CONTENT', creatorContentDocument: contentDocument('lesson:stable'), course: { servingStatus: 'AVAILABLE' } },
          { id: 'content-2-v0', courseId: 'content-2', status: 'RETIRED', versionNumber: 0, creatorResourceKind: 'CONTENT', creatorContentDocument: contentDocument('lesson:foreign'), course: { servingStatus: 'AVAILABLE' } },
        ]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseVersionsForMediaAsset({ headers: {}, params: { id: assetId } } as any, res);

    const versions = res.json.mock.calls[0][0].data.versions;
    expect(versions).toContainEqual({
      courseId: 'content-1', courseVersionId: 'content-1-v2', servingStatus: 'AVAILABLE',
      publicationStatus: 'PUBLISHED', enrollmentOnly: true,
    });
    expect(versions).toContainEqual({
      courseId: 'content-1', courseVersionId: 'content-1-v1', servingStatus: 'AVAILABLE',
      publicationStatus: 'RETIRED', enrollmentOnly: true,
    });
    expect(versions.map((version: { courseVersionId: string }) => version.courseVersionId)).not.toContain('content-1-other-lesson');
    expect(versions.map((version: { courseVersionId: string }) => version.courseVersionId)).not.toContain('content-1-draft');
    expect(versions.map((version: { courseVersionId: string }) => version.courseVersionId)).not.toContain('content-2-v0');
    expect(prisma.courseVersion.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        creatorResourceKind: 'CONTENT',
        status: { in: ['PUBLISHED', 'RETIRED'] },
      }),
    }));
  });

  it.each(['primary PDF', 'practice starter material'])('keeps primary delivery separate and requires enrollment for a %s', async (kind) => {
    const assetId = '55555555-5555-4555-8555-555555555555';
    const baseDocument = {
      title: 'Published Content', description: 'A published lesson with enough descriptive text.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:stable', title: 'Published lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Lesson body.' } },
      attachments: [], practice: [],
    };
    const latestDocument = kind === 'primary PDF'
      ? { ...baseDocument, lesson: { ...baseDocument.lesson, source: { kind: 'PDF' as const, mediaAssetId: assetId, filename: 'lesson.pdf' } } }
      : { ...baseDocument, practice: [{ key: 'practice:1', title: 'Exercise', prompt: 'Complete this short exercise.', successCriteria: ['Explain the result.'], starterMaterials: [{ title: 'Starter PDF', mediaAssetId: assetId }], order: 0 }] };
    const prisma = {
      lessonVersion: { findMany: vi.fn().mockResolvedValue([]) },
      course: { findMany: vi.fn().mockResolvedValue([]) },
      courseVersion: { findMany: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{
          id: 'content-v1', courseId: 'content-1', status: 'PUBLISHED',
          creatorResourceKind: 'CONTENT', price: { toNumber: () => 0 },
          creatorContentDocument: latestDocument,
          course: { servingStatus: 'AVAILABLE' },
        }])
        .mockResolvedValueOnce([]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseVersionsForMediaAsset({ headers: {}, params: { id: assetId } } as any, res);

    expect(res.json.mock.calls[0][0].data.versions.every((version: { enrollmentOnly?: boolean }) => version.enrollmentOnly === true)).toBe(kind === 'practice starter material');
  });

  it('does not extend a stale attachment to other Content snapshots', async () => {
    const assetId = '66666666-6666-4666-8666-666666666666';
    const contentDocument = (attachments: Array<{ title: string; filename: string; mediaAssetId: string }>) => ({
      title: 'Published Content', description: 'A published lesson with enough descriptive text.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:stable', title: 'Published lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Lesson body.' } },
      attachments, practice: [],
    });
    const oldDocument = contentDocument([{ title: 'Workbook', filename: 'workbook.pdf', mediaAssetId: assetId }]);
    const latestDocument = contentDocument([]);
    const prisma = {
      lessonVersion: { findMany: vi.fn().mockResolvedValue([]) },
      course: { findMany: vi.fn().mockResolvedValue([{
        id: 'content-1', status: 'PUBLISHED', creatorDeletedAt: null, servingStatus: 'AVAILABLE',
        versions: [{ id: 'content-v2', versionNumber: 2, creatorContentDocument: latestDocument }],
      }]) },
      courseVersion: { findMany: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{
          id: 'content-v1', courseId: 'content-1', status: 'RETIRED', creatorResourceKind: 'CONTENT',
          price: { toNumber: () => 0 }, creatorContentDocument: oldDocument, course: { servingStatus: 'AVAILABLE' },
        }])
        .mockResolvedValueOnce([]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseVersionsForMediaAsset({ headers: {}, params: { id: assetId } } as any, res);

    expect(res.json.mock.calls[0][0].data.versions).toEqual([{
      courseId: 'content-1', courseVersionId: 'content-v1', servingStatus: 'AVAILABLE',
      publicationStatus: 'RETIRED', enrollmentOnly: true,
    }]);
    expect(prisma.courseVersion.findMany).toHaveBeenCalledTimes(3);
  });

  it('keeps a direct attachment enrollment-only but does not overlay it when its Content is unavailable', async () => {
    const assetId = '77777777-7777-4777-8777-777777777777';
    const currentDocument = {
      title: 'Published Content', description: 'A published lesson with enough descriptive text.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:stable', title: 'Published lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Lesson body.' } },
      attachments: [{ title: 'Workbook', filename: 'workbook.pdf', mediaAssetId: assetId }], practice: [],
    };
    const oldDocument = { ...currentDocument, attachments: [] };
    const prisma = {
      lessonVersion: { findMany: vi.fn().mockResolvedValue([]) },
      course: { findMany: vi.fn().mockResolvedValue([{
        id: 'content-1', status: 'ARCHIVED', creatorDeletedAt: null, servingStatus: 'UNAVAILABLE',
        versions: [{ id: 'content-v2', versionNumber: 2, creatorContentDocument: currentDocument }],
      }]) },
      courseVersion: { findMany: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{
          id: 'content-v2', courseId: 'content-1', status: 'PUBLISHED', creatorResourceKind: 'CONTENT',
          price: { toNumber: () => 0 }, creatorContentDocument: currentDocument, course: { servingStatus: 'UNAVAILABLE' },
        }])
        .mockResolvedValueOnce([]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await internalController(prisma).getCourseVersionsForMediaAsset({ headers: {}, params: { id: assetId } } as any, res);

    expect(res.json.mock.calls[0][0].data.versions).toEqual([{
      courseId: 'content-1', courseVersionId: 'content-v2', servingStatus: 'UNAVAILABLE',
      publicationStatus: 'PUBLISHED', enrollmentOnly: true,
    }]);
    expect(prisma.courseVersion.findMany).toHaveBeenCalledTimes(3);
  });
});
