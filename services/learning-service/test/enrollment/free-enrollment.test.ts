import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { EnrollmentController } from '../../src/modules/enrollment/enrollment.controller.js';
import { LearningController } from '../../src/modules/learning/learning.controller.js';
import { getCourseById } from '../../src/infrastructure/clients/course-client.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({ getCourseById: vi.fn(), getCourseVersionById: vi.fn() }));

describe('Free enrollment access contract', () => {
  beforeEach(() => {
    vi.mocked(getCourseById).mockResolvedValue({ id: 'course-1', status: 'PUBLISHED', creatorResourceKind: 'COURSE', price: 0, activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831' } as never);
  });

  it.each([
    { revokedAt: null, success: true, code: 200 },
    { revokedAt: new Date('2026-09-01T00:00:00Z'), success: false, code: 409 },
  ])('returns $code for existing access revokedAt=$revokedAt', async ({ revokedAt, success, code }) => {
    const prisma = {
      enrollment: { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', revokedAt }) },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = { headers: { 'x-trace-id': 'trace-access' }, params: { courseId: 'course-1' }, user: { userId: 'learner-1', userRole: 'LEARNER' } };
    const result = await controller.enrollCourse(req);
    expect(result).toMatchObject({ success, code, data: null, trace_id: 'trace-access' });
    expect(req.responseStatusCode).toBe(code);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('reports Course dependency outage as retryable and does not treat it as missing', async () => {
    vi.mocked(getCourseById).mockRejectedValueOnce(new ServiceUnavailableException('Course dependency unavailable'));
    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = { headers: { 'x-trace-id': 'trace-course-outage' }, params: { courseId: 'course-1' }, user: { userId: 'learner-1', userRole: 'LEARNER' } };

    const result = await controller.enrollCourse(req);

    expect(result).toMatchObject({
      success: false,
      code: 503,
      message: 'Course dependency unavailable; retry enrollment',
      data: null,
      trace_id: 'trace-course-outage',
    });
    expect(req.responseStatusCode).toBe(503);
    expect(getCourseById).toHaveBeenLastCalledWith('course-1', { throwOnUnavailable: true });
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects free enrollment of Content without creating an entitlement', async () => {
    vi.mocked(getCourseById).mockResolvedValueOnce({
      id: 'course-1', status: 'PUBLISHED', creatorResourceKind: 'CONTENT', price: 0,
      activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831',
    } as never);
    const prisma = {
      enrollment: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = { headers: { 'x-trace-id': 'trace-retired-content-enroll' }, params: { courseId: 'course-1' }, user: { userId: 'learner-1' } };

    const result = await controller.enrollCourse(req);

    expect(result).toMatchObject({ success: false, code: 410, data: null, trace_id: 'trace-retired-content-enroll' });
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects new Creator Path registration without reading a manifest', async () => {
    const prisma = { creatorPathEnrollmentManifest: { findFirst: vi.fn() } };
    const controller = new LearningController(prisma as never, {} as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-path-registration-retired' },
      params: { pathId: '11111111-1111-4111-8111-111111111111' },
      user: { userId: 'learner-1' },
    };

    const result = await controller.registerFreeCreatorPath(req);

    expect(result).toMatchObject({ success: false, code: 410, data: null, trace_id: 'trace-path-registration-retired' });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).not.toHaveBeenCalled();
  });

  it('keeps a confirmed missing Course as 404', async () => {
    vi.mocked(getCourseById).mockResolvedValueOnce(null);
    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = { headers: { 'x-trace-id': 'trace-course-missing' }, params: { courseId: 'course-1' }, user: { userId: 'learner-1', userRole: 'LEARNER' } };

    const result = await controller.enrollCourse(req);

    expect(result).toMatchObject({ success: false, code: 404, data: null, trace_id: 'trace-course-missing' });
    expect(req.responseStatusCode).toBe(404);
    expect(getCourseById).toHaveBeenLastCalledWith('course-1', { throwOnUnavailable: true });
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'the wrong Course ID', course: { id: 'course-other', status: 'PUBLISHED', price: 0, activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831' } },
    { label: 'an unknown Course status', course: { id: 'course-1', status: 'UNAVAILABLE', price: 0, activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831' } },
    { label: 'a missing price', course: { id: 'course-1', status: 'PUBLISHED', activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831' } },
    { label: 'a negative price', course: { id: 'course-1', status: 'PUBLISHED', price: -1, activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831' } },
    { label: 'a missing active version field', course: { id: 'course-1', status: 'PUBLISHED', price: 0 } },
    { label: 'a malformed active version ID', course: { id: 'course-1', status: 'PUBLISHED', price: 0, activeVersionId: 'not-a-uuid' } },
  ])('fails closed when the Course snapshot contains $label', async ({ course }) => {
    vi.mocked(getCourseById).mockResolvedValueOnce(course as never);
    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = { headers: { 'x-trace-id': 'trace-course-malformed' }, params: { courseId: 'course-1' }, user: { userId: 'learner-1', userRole: 'LEARNER' } };

    const result = await controller.enrollCourse(req);

    expect(result).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-course-malformed' });
    expect(req.responseStatusCode).toBe(503);
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps an explicit null active version as a ready Course with no enrollable version', async () => {
    vi.mocked(getCourseById).mockResolvedValueOnce({ id: 'course-1', status: 'PUBLISHED', creatorResourceKind: 'COURSE', price: 0, activeVersionId: null } as never);
    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = { headers: { 'x-trace-id': 'trace-no-active-version' }, params: { courseId: 'course-1' }, user: { userId: 'learner-1', userRole: 'LEARNER' } };

    const result = await controller.enrollCourse(req);

    expect(result).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-no-active-version' });
    expect(req.responseStatusCode).toBe(409);
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    { enrollment: null, expected: 'NOT_ENROLLED' },
    { enrollment: { courseVersionId: 'version-1', enrolledAt: new Date('2026-09-01T00:00:00Z'), revokedAt: null }, expected: 'ACTIVE' },
    { enrollment: { courseVersionId: 'version-1', enrolledAt: new Date('2026-09-01T00:00:00Z'), revokedAt: new Date('2026-09-02T00:00:00Z') }, expected: 'REVOKED' },
  ])('reports $expected enrollment status', async ({ enrollment, expected }) => {
    const prisma = { enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) } };
    const controller = new EnrollmentController(prisma as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-enrollment-status' },
      params: { courseId: 'course-1' },
      user: { userId: 'learner-1', userRole: 'LEARNER' },
    };

    const result = await controller.checkEnrollmentStatus(req);
    expect(result).toMatchObject({
      success: true,
      code: 200,
      data: {
        status: expected,
        enrolled: expected === 'ACTIVE',
        courseVersionId: enrollment?.courseVersionId ?? null,
      },
      trace_id: 'trace-enrollment-status',
    });
  });

  it('rejects with 409 when expectedCourseVersionId mismatches activeVersionId', async () => {
    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-version-mismatch' },
      params: { courseId: 'course-1' },
      body: { expectedCourseVersionId: '88888888-8888-4888-8888-888888888888' },
      user: { userId: 'learner-1', userRole: 'LEARNER' },
    };

    const result = await controller.enrollCourse(req);
    expect(result).toMatchObject({
      success: false,
      code: 409,
      message: 'Phiên bản khóa học yêu cầu không khớp với phiên bản phát hành hiện tại',
      trace_id: 'trace-version-mismatch',
    });
    expect(req.responseStatusCode).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects with 400 when expectedCourseVersionId is malformed', async () => {
    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-bad-version-id' },
      params: { courseId: 'course-1' },
      body: { expectedCourseVersionId: 'invalid-uuid-format' },
      user: { userId: 'learner-1', userRole: 'LEARNER' },
    };

    const result = await controller.enrollCourse(req);
    expect(result).toMatchObject({
      success: false,
      code: 400,
      message: 'expectedCourseVersionId không hợp lệ',
      trace_id: 'trace-bad-version-id',
    });
    expect(req.responseStatusCode).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects with 409 when course servingStatus is UNAVAILABLE', async () => {
    vi.mocked(getCourseById).mockResolvedValueOnce({
      id: 'course-1',
      status: 'PUBLISHED',
      creatorResourceKind: 'COURSE',
      price: 0,
      activeVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831',
      servingStatus: 'UNAVAILABLE',
    } as never);

    const prisma = {
      enrollment: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const controller = new EnrollmentController(prisma as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-serving-unavailable' },
      params: { courseId: 'course-1' },
      body: { expectedCourseVersionId: '7a1bf9e8-d523-4220-9fb0-2f532f550831' },
      user: { userId: 'learner-1', userRole: 'LEARNER' },
    };

    const result = await controller.enrollCourse(req);
    expect(result).toMatchObject({
      success: false,
      code: 409,
      message: 'Khóa học tạm thời không sẵn sàng phục vụ',
      trace_id: 'trace-serving-unavailable',
    });
    expect(req.responseStatusCode).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
