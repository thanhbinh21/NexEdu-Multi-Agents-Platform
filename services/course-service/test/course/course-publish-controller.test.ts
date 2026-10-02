import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
const { CourseController } = await import('../../src/course/course.controller.js');

const promise = {
  outcomes: ['Explain retry safety'], targetLearners: ['Backend developers'], prerequisites: [],
  workload: '20 minutes', language: 'en', completionSummary: 'Complete required activities',
};

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

describe('Course publish command', () => {
  let prisma: any;
  let publisher: any;
  let controller: InstanceType<typeof CourseController>;
  beforeEach(() => {
    prisma = {
      course: {
        findUnique: vi.fn().mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', thumbnail: 'cover.jpg', price: 0 }),
        findMany: vi.fn(),
      },
      lesson: { count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0), findMany: vi.fn() },
      $transaction: vi.fn((queries) => Promise.all(queries)),
    };
    publisher = { publish: vi.fn() };
    controller = new CourseController(prisma, publisher);
  });

  function request() {
    return { headers: { 'x-trace-id': 'trace-publish' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'ADMIN' }, body: { promise }, query: {}, method: 'POST', url: '' };
  }

  it('accepts a canonical category ID returned by the category API', async () => {
    const categoryId = 'nexedu-canonical-category-2';
    prisma.course.findMany.mockResolvedValue([]);
    prisma.course.create = vi.fn().mockResolvedValue({
      id: 'course-1', title: 'Canonical category course', slug: 'canonical-category-course',
      categoryId, instructorId: 'owner-1', price: 0,
    });
    const res = response();

    await controller.createCourse({
      headers: { 'x-trace-id': 'trace-category' },
      params: {},
      user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: { title: 'Canonical category course', categoryId },
      query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.data.categoryId).toBe(categoryId);
    expect(prisma.course.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ categoryId }),
    }));
  });

  it('returns lesson totals in the instructor course list projection', async () => {
    prisma.course.findMany.mockResolvedValue([{
      id: 'course-1', title: 'Foundation course', slug: 'foundation-course', status: 'PUBLISHED', price: 0,
      thumbnail: null, enrollmentCount: 3, totalLessons: 4, totalDuration: 900, level: 'BEGINNER',
      updatedAt: new Date('2026-09-26T00:00:00Z'), createdAt: new Date('2026-09-20T00:00:00Z'),
      _count: { chapters: 2 },
      versions: [],
    }]);
    const res = response();

    await controller.getInstructorCourses({ headers: {}, user: { userId: 'owner-1' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data[0]).toMatchObject({ totalLessons: 4, totalDuration: 900 });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ totalLessons: true, totalDuration: true }),
    }));
  });

  it.each([null, '', ' \n\t', '\u00a0'])('rejects empty article %j at the command boundary', async (content) => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Empty article', content }]);
    const res = response();
    await controller.publishCourse(request(), res);
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400, data: null, trace_id: 'trace-publish' });
    expect(res.body.message).toContain('Empty article');
    expect(publisher.publish).not.toHaveBeenCalled();
  });

  it('preserves readiness errors from the publisher instead of returning 500', async () => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Article', content: 'Useful text' }]);
    publisher.publish.mockRejectedValue(new UnprocessableEntityException('Approved transcript required'));
    const res = response();
    await controller.publishCourse(request(), res);
    expect(res.statusCode).toBe(422);
    expect(res.body).toEqual({ success: false, code: 422, message: 'Approved transcript required', data: null, trace_id: 'trace-publish' });
  });

  it('returns the committed course projection after publish updates lesson totals', async () => {
    const draft = {
      id: 'course-1', instructorId: 'owner-1', thumbnail: 'cover.jpg', price: 0,
      status: 'DRAFT', totalLessons: 0, totalDuration: 0,
    };
    const published = { ...draft, status: 'PUBLISHED', totalLessons: 2, totalDuration: 900 };
    prisma.course.findUnique.mockReset().mockResolvedValueOnce(draft).mockResolvedValueOnce(published);
    prisma.lesson.count.mockReset().mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    prisma.lesson.findMany.mockResolvedValue([]);
    publisher.publish.mockResolvedValue({ id: 'version-1', versionNumber: 1, price: 0 });

    const res = response();
    await controller.publishCourse(request(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'PUBLISHED',
      totalLessons: 2,
      totalDuration: 900,
      activeVersionId: 'version-1',
    });
    expect(prisma.course.findUnique).toHaveBeenCalledTimes(2);
  });
});
