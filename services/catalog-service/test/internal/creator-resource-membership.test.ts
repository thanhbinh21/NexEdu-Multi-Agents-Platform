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
});
