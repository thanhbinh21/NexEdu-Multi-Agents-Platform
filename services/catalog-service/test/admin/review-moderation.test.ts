import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminController } from '../../src/modules/admin/admin.controller.js';
import { CourseController } from '../../src/modules/course/course.controller.js';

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

function request(body: unknown = {}, headers: Record<string, string> = {}) {
  return {
    params: { id: 'review-1', courseId: 'course-1' },
    body,
    headers: { 'x-trace-id': 'trace-review', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', ...headers },
    query: {},
    method: 'PATCH',
    url: '/api/admin/reviews/review-1/moderation',
  } as any;
}

describe('Review moderation authority', () => {
  let prisma: any;
  let admin: AdminController;

  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, data: { allowed: true } })));
    vi.clearAllMocks();
    prisma = {
      review: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        aggregate: vi.fn(),
        update: vi.fn(),
        groupBy: vi.fn(),
      },
      reviewModerationAction: {
        findUnique: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn(),
      },
      course: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (input: unknown) => {
      if (Array.isArray(input)) return Promise.all(input);
      return input(prisma);
    });
    admin = new AdminController(prisma);
  });

  it('requires an explicit reason before changing moderation state', async () => {
    prisma.review.findUnique.mockResolvedValue({ id: 'review-1', moderationStatus: 'VISIBLE', moderationVersion: 1 });
    const res = response();

    await admin.flagReview(request({ action: 'HIDE', commandId: 'cmd-no-reason' }), res);

    expect(res.statusCode).toBe(400);
    expect(prisma.review.update).not.toHaveBeenCalled();
    expect(prisma.reviewModerationAction.create).not.toHaveBeenCalled();
  });

  it('writes the authoritative status and append-only audit in one command', async () => {
    const existing = { id: 'review-1', courseId: 'course-1', isFlagged: false, moderationStatus: 'VISIBLE', moderationVersion: 1 };
    prisma.review.findUnique.mockResolvedValue(existing);
    prisma.reviewModerationAction.findUnique.mockResolvedValue(null);
    prisma.review.update.mockResolvedValue({ ...existing, isFlagged: true, moderationStatus: 'HIDDEN', moderationVersion: 2 });
    prisma.reviewModerationAction.create.mockResolvedValue({ id: 'action-1' });
    prisma.review.aggregate.mockResolvedValue({ _avg: { rating: 0 }, _count: { rating: 0 } });
    const res = response();

    await admin.flagReview(request({ action: 'HIDE', reason: 'Policy violation', commandId: 'cmd-hide-1' }, { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' }), res);

    expect(res.statusCode).toBe(200);
    expect(prisma.review.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'review-1' },
      data: expect.objectContaining({ isFlagged: true, moderationStatus: 'HIDDEN' }),
    }));
    expect(prisma.reviewModerationAction.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        commandId: 'cmd-hide-1',
        actorId: 'admin-1',
        reason: 'Policy violation',
        fromStatus: 'VISIBLE',
        toStatus: 'HIDDEN',
      }),
    }));
  });

  it('treats a repeated command id as idempotent without a second state change', async () => {
    const existing = { id: 'review-1', courseId: 'course-1', isFlagged: false, moderationStatus: 'VISIBLE', moderationVersion: 1 };
    prisma.review.findUnique.mockResolvedValue(existing);
    prisma.reviewModerationAction.findUnique.mockResolvedValue({ id: 'action-1', commandId: 'cmd-hide-1' });
    const res = response();

    await admin.flagReview(request({ action: 'HIDE', reason: 'Policy violation', commandId: 'cmd-hide-1' }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.message).toContain('already applied');
    expect(prisma.review.update).not.toHaveBeenCalled();
    expect(prisma.reviewModerationAction.create).not.toHaveBeenCalled();
  });

  it('keeps public review and rating queries on visible moderation status', async () => {
    const course = new CourseController(prisma, {} as any);
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', status: 'PUBLISHED', averageRating: 4, ratingCount: 1 });
    prisma.review.findMany.mockResolvedValue([]);
    prisma.review.count.mockResolvedValue(0);
    prisma.review.groupBy.mockResolvedValue([]);
    const res = response();

    await course.listCourseReviews({ params: { courseId: 'course-1' }, query: {}, headers: { 'x-trace-id': 'trace-public' }, method: 'GET', url: '/api/courses/course-1/reviews' } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.review.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ moderationStatus: 'VISIBLE' }) }));
    expect(prisma.review.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { courseId: 'course-1', moderationStatus: 'VISIBLE' } }));
  });

  it('rejects historical deletion instead of removing evidence', async () => {
    const res = response();

    await admin.deleteReview(request(), res);

    expect(res.statusCode).toBe(410);
    expect(res.body.message).toContain('append-only');
  });
});
