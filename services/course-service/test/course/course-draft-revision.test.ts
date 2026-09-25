import { beforeEach, describe, expect, it, vi } from 'vitest';

const cacheMocks = vi.hoisted(() => ({
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
}));

vi.mock('@lms/cache', () => ({
  cacheGet: vi.fn((_key: string, loader: () => unknown) => loader()),
  cacheInvalidate: cacheMocks.cacheInvalidate,
  cacheInvalidatePattern: cacheMocks.cacheInvalidatePattern,
}));

const { CourseController } = await import('../../src/course/course.controller.js');

function responseRecorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    locals: {},
    status(code: number) { state.status = code; return response; },
    json(body: unknown) { state.body = body; return body; },
  };
  return { response, state };
}

function courseFixture(revision = 2) {
  return {
    id: 'course-1', title: 'Khóa học mẫu', slug: 'khoa-hoc-mau', description: null,
    thumbnail: null, price: 0, level: 'BEGINNER', status: 'DRAFT', categoryId: null,
    instructorId: 'instructor-1', totalLessons: 0, totalDuration: 0, averageRating: 0,
    ratingCount: 0, enrollmentCount: 0, draftRevision: revision,
    createdAt: new Date(), updatedAt: new Date(),
  };
}

describe('CourseController draft revision', () => {
  let prisma: any;
  let controller: InstanceType<typeof CourseController>;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      course: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    controller = new CourseController(prisma, {} as never);
  });

  it('returns 409 without writing when expectedRevision is stale', async () => {
    prisma.course.findUnique.mockResolvedValue(courseFixture(2));
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-conflict' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'INSTRUCTOR' },
      body: { description: 'Bản mô tả hợp lệ', expectedRevision: 1 },
    }, response);

    expect(state.status).toBe(409);
    expect(state.body).toMatchObject({ success: false, code: 409, data: { draftRevision: 2 } });
    expect(prisma.course.updateMany).not.toHaveBeenCalled();
  });

  it('increments the draft revision with a compare-and-set update', async () => {
    prisma.course.findUnique.mockResolvedValue(courseFixture(2));
    prisma.course.updateMany.mockResolvedValue({ count: 1 });
    prisma.course.findUniqueOrThrow.mockResolvedValue({ ...courseFixture(3), description: 'Bản mô tả mới' });
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-save' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'INSTRUCTOR' },
      body: { description: 'Bản mô tả mới', expectedRevision: 2 },
    }, response);

    expect(prisma.course.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1', draftRevision: 2 },
      data: expect.objectContaining({ draftRevision: { increment: 1 } }),
    }));
    expect(state.status).toBe(200);
    expect(state.body).toMatchObject({ success: true, data: { draftRevision: 3 } });
  });

  it('rejects changing the price of a published course without writing', async () => {
    prisma.course.findUnique.mockResolvedValue({ ...courseFixture(), status: 'PUBLISHED', price: 100 });
    const { response, state } = responseRecorder();
    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-price' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'INSTRUCTOR' }, body: { price: 200, expectedRevision: 2 },
    }, response);
    expect(state.status).toBe(409);
    expect(state.body).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-price' });
    expect(prisma.course.updateMany).not.toHaveBeenCalled();
    expect(prisma.course.update).not.toHaveBeenCalled();
  });
});
