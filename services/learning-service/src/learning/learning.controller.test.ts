import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LearningController } from './learning.controller.js';

describe('LearningController Certificate & Invariant Evaluation (TDD / ARC-115)', () => {
  let controller: LearningController;
  let mockPrisma: any;
  let mockAssessmentService: any;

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

    mockAssessmentService = {
      evaluateCourseFinalQuiz: vi.fn(),
    };

    controller = new LearningController(mockPrisma, mockAssessmentService);
  });

  it('evaluates final quiz in-process without HTTP call when checking completion', async () => {
    mockAssessmentService.evaluateCourseFinalQuiz.mockResolvedValue({
      passed: true,
      bestScore: 85,
      attemptCount: 2,
    });

    const result = await (controller as any).checkFinalQuizPassed('user-1', 'course-1');

    expect(result.passed).toBe(true);
    expect(result.bestScore).toBe(85);
    expect(result.serviceAvailable).toBe(true);
    expect(mockAssessmentService.evaluateCourseFinalQuiz).toHaveBeenCalledWith('user-1', 'course-1');
  });

  it('withholds certificate if quiz is not passed even if all lessons are completed', async () => {
    mockPrisma.lessonProgress.count.mockResolvedValue(10);
    mockAssessmentService.evaluateCourseFinalQuiz.mockResolvedValue({
      passed: false,
      bestScore: 50,
      attemptCount: 1,
    });

    const result = await (controller as any).issueCertificateIfEligible({
      userId: 'user-1',
      courseId: 'course-1',
      enrollmentId: 'enr-1',
      totalLessons: 10,
    });

    expect(result.issued).toBe(false);
    expect(result.reason).toBe('QUIZ_NOT_PASSED');
    expect(mockPrisma.certificate.create).not.toHaveBeenCalled();
  });

  it('issues certificate idempotently when all lessons completed AND quiz passed', async () => {
    mockPrisma.lessonProgress.count.mockResolvedValue(10);
    mockAssessmentService.evaluateCourseFinalQuiz.mockResolvedValue({
      passed: true,
      bestScore: 90,
      attemptCount: 1,
    });
    mockPrisma.certificate.findUnique.mockResolvedValue(null);
    mockPrisma.certificate.create.mockResolvedValue({
      id: 'cert-1',
      certificateNumber: 'LMS-20260818-ABCDEF12',
      userId: 'user-1',
      courseId: 'course-1',
    });

    const result = await (controller as any).issueCertificateIfEligible({
      userId: 'user-1',
      courseId: 'course-1',
      enrollmentId: 'enr-1',
      totalLessons: 10,
    });

    expect(result.issued).toBe(true);
    expect(result.reason).toBe('ISSUED');
    expect(mockPrisma.certificate.create).toHaveBeenCalled();
  });
});
