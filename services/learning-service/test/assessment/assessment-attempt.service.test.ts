import { beforeEach, describe, expect, it, vi } from 'vitest';

const getCourseVersionById = vi.fn();
vi.mock('../../src/lib/course-client.js', () => ({
  getCourseById: vi.fn(),
  getCourseVersionById,
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const { AssessmentAttemptService } = await import('../../src/assessment/assessment-attempt.service.js');

describe('AssessmentAttemptService', () => {
  let prisma: any;
  let grader: any;
  let completion: any;
  let service: InstanceType<typeof AssessmentAttemptService>;

  beforeEach(() => {
    prisma = {
      enrollment: { findUnique: vi.fn() },
      assessmentVersion: { findUnique: vi.fn() },
      assessmentAttempt: {
        count: vi.fn().mockResolvedValue(0),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    };
    grader = { gradeAttempt: vi.fn() };
    completion = { reconcileEnrollment: vi.fn() };
    service = new AssessmentAttemptService(prisma, grader, completion);
  });

  it('pins an attempt to the enrollment course version and hides answer keys', async () => {
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1', status: 'PUBLISHED', attemptLimit: 3,
      retryDelaySec: 0, timeLimitSec: 600,
      assessment: { courseId: 'course-1' },
      items: [{ itemKey: 'Q1', prompt: '2 + 2?', choices: [{ key: 'A', text: '4' }], correctKey: 'A', rationale: 'Math', points: 1, order: 0 }],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: 'course-version-1' });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: ['assessment-version-1'] } });
    prisma.assessmentAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt-1', status: 'IN_PROGRESS', ...data }));

    const result = await service.startAttempt('user-1', 'assessment-version-1');

    expect(result.attempt.assessmentVersionId).toBe('assessment-version-1');
    expect(result.items[0]).not.toHaveProperty('correctKey');
    expect(result.items[0]).not.toHaveProperty('rationale');
  });

  it('rejects an assessment that is not bound to the pinned course version', async () => {
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1', status: 'PUBLISHED', attemptLimit: 3,
      retryDelaySec: 0, timeLimitSec: null, assessment: { courseId: 'course-1' }, items: [],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: 'course-version-1' });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: [] } });

    await expect(service.startAttempt('user-1', 'assessment-version-1')).rejects.toMatchObject({ status: 409 });
  });

  it('restores an in-progress attempt even when it already consumes the attempt limit', async () => {
    const item = { itemKey: 'Q1', prompt: '2 + 2?', choices: [{ key: 'A', text: '4' }], correctKey: 'A', rationale: 'Math', points: 1, order: 0 };
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1', status: 'PUBLISHED', attemptLimit: 1,
      retryDelaySec: 0, timeLimitSec: 600, assessment: { courseId: 'course-1' }, items: [item],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: 'course-version-1' });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: ['assessment-version-1'] } });
    prisma.assessmentAttempt.count.mockResolvedValue(1);
    prisma.assessmentAttempt.findFirst.mockResolvedValue({ id: 'attempt-1', status: 'IN_PROGRESS' });
    prisma.assessmentAttempt.findUnique.mockResolvedValue({
      id: 'attempt-1', assessmentVersionId: 'assessment-version-1', attemptNumber: 1, status: 'IN_PROGRESS',
      percentage: null, isPassed: null, startedAt: new Date(), submittedAt: null, expiresAt: null,
      enrollment: { userId: 'user-1' }, answers: [{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }],
      assessmentVersion: { title: 'Final', feedbackPolicy: 'ON_SUBMIT', items: [item] }, gradingDecisions: [],
    });

    const result = await service.startAttempt('user-1', 'assessment-version-1');

    expect(result.attempt.id).toBe('attempt-1');
    expect(result.answers).toEqual([{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }]);
    expect(result.items?.[0]).not.toHaveProperty('correctKey');
    expect(prisma.assessmentAttempt.create).not.toHaveBeenCalled();
  });
});
