import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LearningController } from './learning.controller.js';

const courseClientMock = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getCourseCurriculum: vi.fn(),
  getLessonById: vi.fn(),
}));

vi.mock('../lib/course-client.js', () => courseClientMock);

describe('LearningController Certificate & Invariant Evaluation (TDD / ARC-115)', () => {
  let controller: LearningController;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      lessonProgress: {
        count: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
      },
      certificate: {
        findUnique: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn(),
      },
      enrollment: {
        findUnique: vi.fn(),
      },
    };

    mockPrisma.lessonProgress.findMany.mockResolvedValue([]);

    controller = new LearningController(mockPrisma);
  });

  it('does not issue a certificate even if assessment state claims the learner passed', async () => {
    mockPrisma.lessonProgress.count.mockResolvedValue(10);
    const result = await (controller as any).issueCertificateIfEligible({
      userId: 'user-1',
      courseId: 'course-1',
      enrollmentId: 'enr-1',
      totalLessons: 10,
    });

    expect(result.issued).toBe(false);
    expect(result.reason).toBe('COMPLETION_DECISION_NOT_IMPLEMENTED');
    expect(mockPrisma.certificate.create).not.toHaveBeenCalled();
  });

  it('keeps automatic certificate issuance disabled until CompletionDecision exists', async () => {
    mockPrisma.lessonProgress.count.mockResolvedValue(10);
    const result = await (controller as any).issueCertificateIfEligible({
      userId: 'user-1',
      courseId: 'course-1',
      enrollmentId: 'enr-1',
      totalLessons: 10,
    });

    expect(result.issued).toBe(false);
    expect(result.reason).toBe('COMPLETION_DECISION_NOT_IMPLEMENTED');
    expect(mockPrisma.certificate.create).not.toHaveBeenCalled();
  });

  it('denies a paid course before requesting its curriculum when the learner is not enrolled', async () => {
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED',
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-entitlement' },
      params: { courseId: 'course-1' },
      query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-entitlement' });
    expect(courseClientMock.getCourseCurriculum).not.toHaveBeenCalled();
    expect(mockPrisma.lessonProgress.findMany).not.toHaveBeenCalled();
  });

  it('returns curriculum for an enrolled learner', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1' });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 0, instructorId: 'instructor-1', status: 'PUBLISHED',
    });
    courseClientMock.getCourseCurriculum.mockResolvedValue([]);

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-enrolled' },
      params: { courseId: 'course-1' },
      query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { enrolled: true, chapters: [] } });
    expect(courseClientMock.getCourseCurriculum).toHaveBeenCalledWith('course-1');
  });
});
