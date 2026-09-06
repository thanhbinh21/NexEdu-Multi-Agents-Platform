import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminController } from '../../src/admin/admin.controller.js';

vi.mock('@lms/cache', () => ({
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
}));

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => { result.statusCode = code; return result; });
  result.json = vi.fn((body: unknown) => { result.body = body; return body; });
  return result;
}

describe('Admin course moderation contract', () => {
  let controller: AdminController;
  let prisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      course: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      courseVersion: {
        findFirst: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
      },
      chapter: { updateMany: vi.fn() },
      lesson: { updateMany: vi.fn() },
      courseModerationAction: { create: vi.fn(), findMany: vi.fn() },
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => Promise<unknown>) => callback(prisma));
    controller = new AdminController(prisma);
  });

  it('rejects a status mutation without a human reason', async () => {
    const res = response();
    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'ARCHIVED' },
      headers: { 'x-trace-id': 'trace-no-reason' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(prisma.course.update).not.toHaveBeenCalled();
    expect(prisma.courseModerationAction.create).not.toHaveBeenCalled();
  });

  it('updates course status and records immutable moderation history in one transaction', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', status: 'PUBLISHED' });
    prisma.course.update.mockResolvedValue({ id: 'course-1', status: 'ARCHIVED' });
    prisma.courseModerationAction.create.mockResolvedValue({ id: 'moderation-1' });
    const res = response();

    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'ARCHIVED', reason: 'Đóng khóa học theo yêu cầu kiểm duyệt' },
      headers: { 'x-trace-id': 'trace-moderation', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.courseModerationAction.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        courseId: 'course-1',
        actorId: 'admin-1',
        fromStatus: 'PUBLISHED',
        toStatus: 'ARCHIVED',
        reason: 'Đóng khóa học theo yêu cầu kiểm duyệt',
        traceId: 'trace-moderation',
      }),
    }));
  });

  it('rejects direct publish when there is no validated course version to reopen', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', status: 'DRAFT' });
    prisma.courseVersion.findFirst.mockResolvedValue(null);
    const res = response();

    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'PUBLISHED', reason: 'Duyệt khóa học sau khi kiểm tra' },
      headers: { 'x-trace-id': 'trace-publish-guard', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ success: false, code: 409 });
    expect(prisma.course.update).not.toHaveBeenCalled();
    expect(prisma.courseModerationAction.create).not.toHaveBeenCalled();
  });

  it('reopens the latest validated version before recording an admin publish action', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', status: 'ARCHIVED' });
    prisma.courseVersion.findFirst.mockResolvedValue({
      id: 'version-1',
      status: 'RETIRED',
      sections: [{ lessons: [{ isRequired: true, duration: 120 }] }],
    });
    prisma.courseVersion.updateMany.mockResolvedValue({ count: 0 });
    prisma.courseVersion.update.mockResolvedValue({ id: 'version-1', status: 'PUBLISHED' });
    prisma.course.update.mockResolvedValue({ id: 'course-1', status: 'PUBLISHED' });
    prisma.chapter.updateMany.mockResolvedValue({ count: 1 });
    prisma.lesson.updateMany.mockResolvedValue({ count: 1 });
    prisma.courseModerationAction.create.mockResolvedValue({ id: 'moderation-2' });
    const res = response();

    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'PUBLISHED', reason: 'Mở lại bản phát hành đã kiểm duyệt' },
      headers: { 'x-trace-id': 'trace-reopen', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.courseVersion.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'version-1' },
      data: expect.objectContaining({ status: 'PUBLISHED' }),
    }));
    expect(prisma.courseModerationAction.create).toHaveBeenCalled();
  });

  it('lists newest moderation actions for the admin evidence panel', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1' });
    prisma.courseModerationAction.findMany.mockResolvedValue([{ id: 'moderation-1', toStatus: 'ARCHIVED' }]);
    const res = response();

    await controller.getCourseModerationHistory({
      params: { id: 'course-1' }, query: {}, headers: { 'x-trace-id': 'trace-history' },
      method: 'GET', url: '/api/admin/courses/course-1/moderation-history',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual([{ id: 'moderation-1', toStatus: 'ARCHIVED' }]);
  });
});
