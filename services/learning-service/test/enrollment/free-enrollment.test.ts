import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EnrollmentController } from '../../src/enrollment/enrollment.controller.js';
import { getCourseById } from '../../src/lib/course-client.js';

vi.mock('../../src/lib/course-client.js', () => ({ getCourseById: vi.fn(), getCourseVersionById: vi.fn() }));

describe('Free enrollment access contract', () => {
  beforeEach(() => {
    vi.mocked(getCourseById).mockResolvedValue({ id: 'course-1', status: 'PUBLISHED', price: 0, activeVersionId: 'version-1' } as never);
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
});
