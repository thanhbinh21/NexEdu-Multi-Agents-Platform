import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
}));

const mocks = vi.hoisted(() => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('@lms/cache', () => mocks);

const { CourseController } = await import('../../src/modules/course/course.controller.js');

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

function lockRow(course: any) {
  return [{
    id: course.id, title: 'Retry', description: null, price: String(course.price),
    draft_price: course.draftPrice ?? null, thumbnail: null, level: 'BEGINNER',
    status: course.status, slug: course.slug, category_id: null, instructor_id: course.instructorId,
    draft_revision: course.draftRevision, draft_editor_ids: [], authoring_draft: null,
  }];
}

describe('published Course offer price draft', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stores a new price separately while the published price remains live', async () => {
    const currentCourse = {
      id: 'course-1', instructorId: 'creator-1', status: 'PUBLISHED', price: 300, draftPrice: null,
      slug: 'retry-foundations', draftRevision: 4,
    };
    const savedCourse = { ...currentCourse, draftPrice: 450, draftRevision: 5 };
    const prisma = {
      course: {
        findUnique: vi.fn().mockResolvedValue(currentCourse),
        update: vi.fn().mockResolvedValue(savedCourse),
        findMany: vi.fn().mockResolvedValue([]),
      },
      courseReviewSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
      courseVersion: { count: vi.fn().mockResolvedValue(1) },
      $queryRaw: vi.fn().mockResolvedValue(lockRow(currentCourse)),
      $transaction: vi.fn(async (cb: any) => cb(prisma)),
    };
    const controller = new CourseController(prisma as any, {} as any);
    const res = response();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'price-draft' }, params: { id: 'course-1' },
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: { price: 450, expectedRevision: 4 }, query: {}, method: 'PUT', url: '',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ price: 300, draftPrice: 450 });
    expect(prisma.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1' },
      data: expect.objectContaining({ draftPrice: 450, draftRevision: 5 }),
    }));
    expect(prisma.course.update.mock.calls[0][0].data).not.toHaveProperty('price');
    expect(mocks.cacheInvalidate).not.toHaveBeenCalledWith('cache:courses:price-range');
  });

  it('keeps the existing direct price save for an unpublished Course', async () => {
    const currentCourse = {
      id: 'course-1', instructorId: 'creator-1', status: 'DRAFT', price: 0, draftPrice: null,
      slug: 'retry-foundations', draftRevision: 4,
    };
    const prisma = {
      course: {
        findUnique: vi.fn().mockResolvedValue(currentCourse),
        update: vi.fn().mockResolvedValue({ ...currentCourse, price: 450, draftRevision: 5 }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      courseReviewSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
      courseVersion: { count: vi.fn().mockResolvedValue(0) },
      $queryRaw: vi.fn().mockResolvedValue(lockRow(currentCourse)),
      $transaction: vi.fn(async (cb: any) => cb(prisma)),
    };
    const controller = new CourseController(prisma as any, {} as any);
    const res = response();

    await controller.updateCourse({
      headers: {}, params: { id: 'course-1' }, user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: { price: 450, expectedRevision: 4 }, query: {}, method: 'PUT', url: '',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.course.update.mock.calls[0][0].data).toMatchObject({ price: 450 });
    expect(prisma.course.update.mock.calls[0][0].data).not.toHaveProperty('draftPrice');
  });

  it('checks the pending offer price in the legacy publish-guard response', async () => {
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue({
        id: 'course-1', instructorId: 'creator-1', status: 'PUBLISHED',
        thumbnail: 'https://example.test/cover.png', price: 300, draftPrice: 0,
      }) },
      lesson: {
        count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1),
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi.fn((queries) => Promise.all(queries)),
    };
    const controller = new CourseController(prisma as any, {} as any);
    const res = response();

    await controller.getCoursePublishGuard({
      headers: {}, params: { id: 'course-1' }, user: { userId: 'creator-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.priceValidForPaidCourse).toBe(false);
  });

  it('surfaces a stale preflight as 409 and forwards its source fingerprint to the publisher', async () => {
    const fingerprint = 'a'.repeat(64);
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue({
        id: 'course-1', instructorId: 'creator-1', status: 'PUBLISHED', price: 300, draftPrice: 450,
        thumbnail: 'https://example.test/cover.png',
      }) },
      lesson: {
        count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi.fn((queries) => Promise.all(queries)),
    };
    const publisher = { publish: vi.fn().mockRejectedValue(new ConflictException('Draft changed since preflight')) };
    const reviewService = {
      publishApprovedSubmission: vi.fn().mockRejectedValue(new ConflictException('Draft changed since preflight')),
    };
    const controller = new CourseController(prisma as any, publisher as any, reviewService as any);
    const res = response();

    await controller.publishCourse({
      headers: { 'x-trace-id': 'stale-publish' }, params: { id: 'course-1' },
      user: { userId: 'creator-1', userRole: 'ADMIN' },
      body: {
        submissionId: 'sub-1',
        promise: {
          outcomes: ['Explain retry safety'], targetLearners: ['Backend developers'], prerequisites: [],
          workload: '20 minutes', language: 'en', completionSummary: 'Complete required activities',
        },
        expectedSourceFingerprint: fingerprint,
      },
      query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ success: false, code: 409, message: 'Draft changed since preflight' });
    expect(reviewService.publishApprovedSubmission).toHaveBeenCalledWith('course-1', 'creator-1', 'ADMIN', expect.objectContaining({
      expectedSourceFingerprint: fingerprint,
      submissionId: 'sub-1',
    }), 'stale-publish');
  });
});
