import { cacheInvalidate } from '@lms/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminController } from '../../src/modules/admin/admin.controller.js';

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
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, data: { allowed: true } })));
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
      courseModerationAction: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue([{
        id: 'course-1', creator_resource_kind: 'COURSE', creator_deleted_at: null,
      }]),
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => Promise<unknown>) => callback(prisma));
    controller = new AdminController(prisma);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rejects a valid moderator command before owner access when the grant is revoked', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, data: { allowed: false } })));
    const res = response();
    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'ARCHIVED', reason: 'Reviewed moderator change' },
      headers: { 'x-trace-id': 'trace-revoked', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);
    expect(res.statusCode).toBe(403);
    expect(prisma.course.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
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
    expect(cacheInvalidate).toHaveBeenCalledWith(
      'cache:courses:price-range', 'cache:courses:price-range:public-v2',
      'cache:categories:all', 'cache:categories:public-v2',
    );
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

  it('rejects admin publish so Creator remains the publishing authority', async () => {
    const res = response();

    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'PUBLISHED', reason: 'Creator phải tự publish qua workflow' },
      headers: { 'x-trace-id': 'trace-publish-guard', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ success: false, code: 403 });
    expect(prisma.course.update).not.toHaveBeenCalled();
    expect(prisma.courseModerationAction.create).not.toHaveBeenCalled();
  });

  it('does not reopen archived content from the admin surface', async () => {
    const res = response();

    await controller.updateCourseStatus({
      params: { id: 'course-1' },
      body: { status: 'DRAFT', reason: 'Creator sẽ cập nhật qua Studio' },
      headers: { 'x-trace-id': 'trace-reopen', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' },
      query: {}, method: 'PATCH', url: '/api/admin/courses/course-1/status',
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ success: false, code: 403 });
    expect(prisma.course.update).not.toHaveBeenCalled();
    expect(prisma.courseModerationAction.create).not.toHaveBeenCalled();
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
