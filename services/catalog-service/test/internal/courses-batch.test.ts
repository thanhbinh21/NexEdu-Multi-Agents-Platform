import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { InternalCourseQueryService } from '../../src/modules/internal/application/internal-course-query.service.js';

function createController(prisma: unknown) {
  return new InternalController(
    prisma as never,
    new InternalCourseQueryService(prisma as never, {} as never),
    undefined as never,
    undefined as never,
    undefined as never,
  );
}

describe('Internal courses and versions batch lookup', () => {
  it('hydrates courses and non-draft versions in a single batch without N+1 calls', async () => {
    const course = {
      id: 'course-1', title: 'Python Basics', slug: 'python-basics', creatorResourceKind: 'CONTENT',
      price: { toNumber: () => 0 }, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
      instructorId: 'creator-1', totalLessons: 1, totalDuration: 60, level: 'BEGINNER', thumbnail: null,
      qaEnabled: true, qaConfigurationRevision: 1,
      versions: [{ id: 'version-1', versionNumber: 1 }],
    };
    const version = {
      id: 'version-1', courseId: 'course-1', versionNumber: 1, status: 'PUBLISHED',
      title: 'Python Basics', price: 0, sections: [{ id: 'sec-1', lessons: [{ id: 'les-1' }] }],
    };
    const prisma = {
      course: { findMany: vi.fn().mockResolvedValue([course]) },
      courseVersion: { findMany: vi.fn().mockResolvedValue([version]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await createController(prisma).getCoursesBatchInternal(
      { headers: { 'x-trace-id': 'trace-batch-1' }, body: { courseIds: ['course-1', 'course-1'], versionIds: ['version-1'] } } as any,
      res,
    );

    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['course-1'] } } }));
    expect(prisma.courseVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['version-1'] }, status: { not: 'DRAFT' } },
    }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      code: 200,
      data: expect.objectContaining({
        courses: [expect.objectContaining({ id: 'course-1', price: 0, activeVersionId: 'version-1' })],
        versions: [expect.objectContaining({ id: 'version-1', price: 0 })],
      }),
    }));
  });

  it('fails closed with 503 when a matched course has unavailable servingStatus', async () => {
    const prisma = {
      course: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'course-bad', title: 'Bad', slug: 'bad', creatorResourceKind: 'COURSE',
          price: { toNumber: () => 0 }, status: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'QUARANTINED',
          instructorId: 'creator-1', totalLessons: 1, totalDuration: 10, level: 'BEGINNER', thumbnail: null,
          versions: [],
        }]),
      },
      courseVersion: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await createController(prisma).getCoursesBatchInternal(
      { headers: {}, body: { courseIds: ['course-bad'], versionIds: [] } } as any,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 503, data: null }));
  });

  it('rejects oversized or malformed batch requests with 400', async () => {
    const prisma = { course: { findMany: vi.fn() }, courseVersion: { findMany: vi.fn() } };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await createController(prisma).getCoursesBatchInternal(
      { headers: {}, body: { courseIds: 'not-an-array', versionIds: [] } } as any,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(prisma.course.findMany).not.toHaveBeenCalled();
  });

  it('hydrates creator learning paths metadata from publicSnapshot and draftDocument in one batch', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'path-1', creatorId: 'creator-1',
        slug: 'python-core',
        status: 'PUBLISHED',
        publicSnapshot: {
          title: 'Python nền tảng',
          description: 'Học Python từ cơ bản đến thực hành.',
          thumbnailUrl: 'https://cdn.example.com/python.png',
          estimatedHours: 12,
          learningMode: 'SEQUENTIAL',
        },
        draftDocument: null,
      },
      {
        id: 'path-2',
        slug: 'react-ui',
        status: 'DRAFT',
        publicSnapshot: null,
        draftDocument: {
          title: 'React UI',
          description: 'Thiết kế giao diện React hiện đại.',
          thumbnailUrl: '/images/react.png',
          estimatedHours: 8,
          learningMode: 'FREE',
        },
      },
    ]);
    const prisma = { creatorLearningPath: { findMany } };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await createController(prisma).getCreatorPathsBatchInternal(
      { headers: { 'x-trace-id': 'trace-path-1' }, body: { pathIds: ['path-1', 'path-2', 'path-1'] } } as any,
      res,
    );

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['path-1', 'path-2'] } },
    }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      code: 200,
      data: {
        paths: [
          {
            id: 'path-1', creatorId: 'creator-1',
            slug: 'python-core',
            title: 'Python nền tảng',
            description: 'Học Python từ cơ bản đến thực hành.',
            thumbnailUrl: 'https://cdn.example.com/python.png',
            estimatedHours: 12,
            learningMode: 'SEQUENTIAL',
            status: 'PUBLISHED',
          },
          {
            id: 'path-2',
            slug: 'react-ui',
            title: 'React UI',
            description: 'Thiết kế giao diện React hiện đại.',
            thumbnailUrl: '/images/react.png',
            estimatedHours: 8,
            learningMode: 'FREE',
            status: 'DRAFT',
          },
        ],
      },
    }));
  });

  it('does not use an unpublished thumbnail for a published path certificate', async () => {
    const findMany = vi.fn().mockResolvedValue([{
      id: 'path-1', creatorId: 'author', slug: 'python', status: 'PUBLISHED',
      publicSnapshot: { title: 'Python' }, draftDocument: { thumbnailUrl: '/draft.png' },
    }]);
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await createController({ creatorLearningPath: { findMany } }).getCreatorPathsBatchInternal(
      { headers: {}, body: { pathIds: ['path-1'] } } as any, res,
    );
    expect(res.json.mock.calls[0][0].data.paths[0]).toMatchObject({ creatorId: 'author', thumbnailUrl: null });
  });

  it('returns empty paths array without querying when pathIds is empty and rejects invalid pathIds', async () => {
    const findMany = vi.fn();
    const prisma = { creatorLearningPath: { findMany } };
    const emptyRes: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await createController(prisma).getCreatorPathsBatchInternal(
      { headers: {}, body: { pathIds: [] } } as any,
      emptyRes,
    );
    expect(emptyRes.status).toHaveBeenCalledWith(200);
    expect(emptyRes.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: { paths: [] } }));
    expect(findMany).not.toHaveBeenCalled();

    const badRes: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await createController(prisma).getCreatorPathsBatchInternal(
      { headers: {}, body: { pathIds: 'bad' } } as any,
      badRes,
    );
    expect(badRes.status).toHaveBeenCalledWith(400);
  });
});
