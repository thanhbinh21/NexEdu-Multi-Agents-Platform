import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  cacheGet: vi.fn(async (_key: string, load: () => Promise<unknown>) => load()),
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
  withRetry: vi.fn(async (load: () => Promise<unknown>) => load()),
  publicCreators: vi.fn(async () => ({ available: true, creatorIds: ['creator-1'] })),
}));

vi.mock('@lms/cache', () => mocks);
vi.mock('@lms/db-prisma', () => ({ withRetry: mocks.withRetry }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ fetchPublicCreators: mocks.publicCreators, checkCreatorMutationEligibility: vi.fn() }));

const { CourseController } = await import('../../src/modules/course/course.controller.js');

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

describe('public Course discovery visibility', () => {
  beforeEach(() => vi.clearAllMocks());

  const excludedSlugWhere = {
    AND: [
      { creatorResourceKind: 'COURSE' },
      { NOT: { slug: { startsWith: 'p2-published-price-acceptance-' } } },
      { NOT: { slug: { startsWith: 'm3-media-delivery-acceptance-' } } },
      { NOT: { slug: 'foundation-runtime-publish-verification' } },
    ],
  };

  it('excludes acceptance-only Courses from results, category counts and price bounds', async () => {
    const course = {
      findMany: vi.fn().mockResolvedValue([{
        id: 'course-1', title: 'Canonical Course', slug: 'nexedu-canonical-course', creatorResourceKind: 'COURSE', description: 'Published Course.',
        thumbnail: null, price: 0, level: 'BEGINNER', instructorId: 'creator-1', totalLessons: 3,
        totalDuration: 60, createdAt: new Date('2026-09-28T00:00:00.000Z'), averageRating: 0,
        ratingCount: 0, enrollmentCount: 0, category: { name: 'Backend', slug: 'backend' },
        versions: [],
      }]),
      count: vi.fn().mockResolvedValue(1),
      aggregate: vi.fn().mockResolvedValue({ _min: { price: 0 }, _max: { price: 0 } }),
    };
    const category = { findMany: vi.fn().mockResolvedValue([]) };
    const prisma = {
      course,
      category,
      instructorProfile: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (queries: Promise<unknown>[]) => Promise.all(queries)),
    };
    const controller = new CourseController(prisma as any, {} as any);
    const res = response();

    await controller.listCourses({ headers: { 'x-trace-id': 'trace-course-discovery' }, query: {} } as any, res);

    expect(res.statusCode).toBe(200);
    expect(course.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: 'PUBLISHED', ...excludedSlugWhere }) }));
    expect(course.count).toHaveBeenCalledWith({ where: expect.objectContaining({ status: 'PUBLISHED', ...excludedSlugWhere }) });
    expect(course.aggregate).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'PUBLISHED', ...excludedSlugWhere } }));
    expect(category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          _count: {
            select: {
              courses: {
                where: { status: 'PUBLISHED', ...excludedSlugWhere },
              },
            },
          },
        },
      }),
    );
    expect(res.body.data.courses.map((item: { slug: string }) => item.slug)).toEqual(['nexedu-canonical-course']);
  });

  it('keeps acceptance-only Courses out of related recommendations while preserving their detail route', async () => {
    const publishedCourse = {
      id: 'course-1', slug: 'nexedu-canonical-course', categoryId: 'category-1', instructorId: 'creator-1',
      status: 'PUBLISHED', createdAt: new Date(), updatedAt: new Date(), averageRating: 0, ratingCount: 0,
      enrollmentCount: 0, totalLessons: 1, totalDuration: 10, category: { name: 'Backend', slug: 'backend' },
      versions: [{
        id: 'course-version-1', versionNumber: 1, title: 'Canonical Course', description: 'Scope-limited course.',
        thumbnail: null, price: 0, level: 'BEGINNER', outcomes: [], targetLearners: [], prerequisites: [], workload: null,
        workloadBreakdown: null, language: 'vi', completionSummary: null, accessibilitySummary: null,
        completionPolicy: null, sections: [],
      }],
    };
    const findFirst = vi.fn().mockResolvedValue(publishedCourse);
    const related = { id: 'demo-related', slug: 'git-trong-du-an-nhom', title: 'Git trong dự án nhóm', description: 'Dữ liệu demo phát triển NexEdu. Nội dung Git.', totalLessons: 6, totalDuration: 0, level: 'BEGINNER', price: 0 };
    const findMany = vi.fn().mockImplementation(async ({ select }) => [Object.fromEntries(Object.entries(related).filter(([key]) => select[key]))]);
    const prisma = {
      course: { findFirst, findMany },
      instructorProfile: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const controller = new CourseController(prisma as any, {} as any);
    const res = response();

    await controller.getCourseBySlug({ params: { slug: 'nexedu-canonical-course' }, headers: {} } as any, res);

    expect(res.statusCode).toBe(200);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { creatorResourceKind: 'COURSE', status: 'PUBLISHED', OR: [{ slug: 'nexedu-canonical-course' }, { id: 'nexedu-canonical-course' }] },
    }));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'PUBLISHED',
        ...excludedSlugWhere,
        id: { not: 'course-1' },
        discoveryStatus: 'VISIBLE', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
        instructorId: { in: ['creator-1'] },
        categoryId: 'category-1',
      }),
    }));
    expect(res.body.data.slug).toBe('nexedu-canonical-course');
    expect(res.body.data.relatedCourses[0]).toMatchObject({ description: related.description, totalLessons: 6, level: 'BEGINNER' });
    // An Auth outage must remove recommendations without hiding historical detail.
    mocks.publicCreators.mockResolvedValueOnce({ available: false, creatorIds: [] });
    findMany.mockClear();
    const unavailable = response();
    await controller.getCourseBySlug({ params: { slug: 'nexedu-canonical-course' }, headers: {} } as any, unavailable);
    expect(unavailable.statusCode).toBe(200);
    expect(unavailable.body.data.relatedCourses).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
