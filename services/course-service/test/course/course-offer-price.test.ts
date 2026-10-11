import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
vi.mock('../../src/lib/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
}));

const mocks = vi.hoisted(() => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('@lms/cache', () => mocks);

const { CourseController } = await import('../../src/course/course.controller.js');

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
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
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue(savedCourse),
      },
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
    expect(prisma.course.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1', draftRevision: 4 },
      data: expect.objectContaining({ draftPrice: 450, draftRevision: { increment: 1 } }),
    }));
    expect(prisma.course.updateMany.mock.calls[0][0].data).not.toHaveProperty('price');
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
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ ...currentCourse, price: 450, draftRevision: 5 }),
      },
    };
    const controller = new CourseController(prisma as any, {} as any);
    const res = response();

    await controller.updateCourse({
      headers: {}, params: { id: 'course-1' }, user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: { price: 450, expectedRevision: 4 }, query: {}, method: 'PUT', url: '',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.course.updateMany.mock.calls[0][0].data).toMatchObject({ price: 450 });
    expect(prisma.course.updateMany.mock.calls[0][0].data).not.toHaveProperty('draftPrice');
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
    const controller = new CourseController(prisma as any, publisher as any);
    const res = response();

    await controller.publishCourse({
      headers: { 'x-trace-id': 'stale-publish' }, params: { id: 'course-1' },
      user: { userId: 'creator-1', userRole: 'ADMIN' },
      body: {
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
    expect(publisher.publish).toHaveBeenCalledWith('course-1', expect.objectContaining({
      expectedSourceFingerprint: fingerprint,
    }));
  });
});
