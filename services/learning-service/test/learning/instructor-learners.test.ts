import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LearningController } from '../../src/modules/learning/learning.controller.js';
import * as courseClient from '../../src/infrastructure/clients/course-client.js';
import * as authClient from '../../src/infrastructure/clients/auth-client.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseById: vi.fn(),
  getLessonById: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  getUserDisplayName: vi.fn(),
  getUsersBatch: vi.fn(),
}));

describe('LearningController - getInstructorCourseLearners (Gradebook / Learner Report)', () => {
  let controller: LearningController;
  let mockPrisma: any;
  let completionService: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      enrollment: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'enrollment-1',
            userId: 'student-1',
            courseId: 'course-1',
            courseVersionId: 'version-1',
            enrolledAt: new Date('2026-08-20T00:00:00.000Z'),
          },
        ]),
      },
      lessonCompletionEvidence: {
        findMany: vi.fn().mockResolvedValue([
          {
            enrollmentId: 'enrollment-1',
            lessonVersionId: 'lesson-version-1',
            stableLessonKey: 'lesson:lesson-1',
            completedAt: new Date('2026-08-20T01:00:00.000Z'),
          },
        ]),
      },
      completionDecision: {
        findMany: vi.fn().mockResolvedValue([
          {
            enrollmentId: 'enrollment-1',
            outcome: 'IN_PROGRESS',
            evaluatedAt: new Date('2026-08-20T01:05:00.000Z'),
          },
        ]),
      },
      assessmentAttempt: {
        findMany: vi.fn().mockResolvedValue([
          {
            enrollmentId: 'enrollment-1',
            assessmentVersionId: 'assessment-v1',
            percentage: 85,
            isPassed: true,
            status: 'GRADED',
            attemptNumber: 1,
          },
        ]),
      },
      certificate: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      lessonResumeState: {
        findMany: vi.fn().mockResolvedValue([
          {
            enrollmentId: 'enrollment-1',
            updatedAt: new Date('2026-08-20T01:10:00.000Z'),
          },
        ]),
      },
    };

    completionService = { reconcileEnrollment: vi.fn() };
    controller = new LearningController(mockPrisma, completionService);
  });

  it('rejects access if requester is not the course instructor or an admin', async () => {
    vi.mocked(courseClient.getCourseById).mockResolvedValueOnce({
      id: 'course-1',
      title: 'Khóa học',
      instructorId: 'instructor-real',
      price: 100000,
      level: 'BEGINNER',
      slug: 'khoa-hoc',
      status: 'PUBLISHED',
      totalLessons: 5,
      totalDuration: 1000,
    });

    const req: any = {
      params: { courseId: 'course-1' },
      query: {},
      headers: { 'x-trace-id': 'trace-1' },
      user: { userId: 'intruder-user', userRole: 'CREATOR' },
    };

    const res = await controller.getInstructorCourseLearners(req);
    expect(res).toMatchObject({
      success: false,
      code: 403,
    });
  });

  it('returns paginated learner report with versioned progress and assessment stats for the course instructor', async () => {
    vi.mocked(courseClient.getCourseById).mockResolvedValueOnce({
      id: 'course-1',
      title: 'NestJS Masterclass',
      instructorId: 'instructor-1',
      price: 100000,
      level: 'BEGINNER',
      slug: 'nestjs-masterclass',
      status: 'PUBLISHED',
      totalLessons: 2,
      totalDuration: 1000,
    });

    vi.mocked(authClient.getUsersBatch).mockResolvedValueOnce({
      'student-1': {
        name: 'Nguyễn Văn A',
        email: 'vana@example.com',
        username: 'vana',
        role: 'STUDENT',
      },
    });

    vi.mocked(courseClient.getCourseVersionById).mockResolvedValueOnce({
      id: 'version-1',
      courseId: 'course-1',
      versionNumber: 1,
      status: 'PUBLISHED',
      title: 'NestJS Masterclass V1',
      description: null,
      completionPolicy: {
        schemaVersion: 1,
        evaluatorVersion: 'v2.0.0',
        requiredLessonKeys: ['lesson:lesson-1', 'lesson:lesson-2'],
        requiredAssessmentKeys: ['assessment-v1'],
      },
      sections: [{
        lessons: [
          { id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' },
          { id: 'lesson-version-2', stableLessonKey: 'lesson:lesson-2' },
        ],
      }],
    });

    const req: any = {
      params: { courseId: 'course-1' },
      query: { page: '1', pageSize: '10' },
      headers: { 'x-trace-id': 'trace-1' },
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
    };

    const res: any = await controller.getInstructorCourseLearners(req);
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: expect.objectContaining({
        courseId: 'course-1',
        totalLearners: 1,
        learners: expect.arrayContaining([
          expect.objectContaining({
            userId: 'student-1',
            name: 'Nguyễn Văn A',
            email: 'vana@example.com',
            courseVersionId: 'version-1',
            versionNumber: 1,
            totalRequiredLessons: 2,
            completedLessons: 1,
            progressPercent: 50,
            completionOutcome: 'IN_PROGRESS',
            passedAssessmentCount: 1,
            certificateNumber: null,
          }),
        ]),
      }),
    });
  });

  it('does not mark a learner completed from 100% lesson progress without a decision', async () => {
    mockPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      {
        enrollmentId: 'enrollment-1',
        lessonVersionId: 'lesson-version-1',
        stableLessonKey: 'lesson:lesson-1',
        completedAt: new Date('2026-08-20T01:00:00.000Z'),
      },
      {
        enrollmentId: 'enrollment-1',
        lessonVersionId: 'lesson-version-2',
        stableLessonKey: 'lesson:lesson-2',
        completedAt: new Date('2026-08-20T01:01:00.000Z'),
      },
    ]);
    mockPrisma.completionDecision.findMany.mockResolvedValue([]);
    vi.mocked(courseClient.getCourseById).mockResolvedValueOnce({
      id: 'course-1',
      title: 'NestJS Masterclass',
      instructorId: 'instructor-1',
      price: 100000,
      level: 'BEGINNER',
      slug: 'nestjs-masterclass',
      status: 'PUBLISHED',
      totalLessons: 2,
      totalDuration: 1000,
    });
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValueOnce({
      id: 'version-1',
      courseId: 'course-1',
      versionNumber: 1,
      status: 'PUBLISHED',
      title: 'NestJS Masterclass V1',
      description: null,
      completionPolicy: {
        schemaVersion: 1,
        evaluatorVersion: 'v2.0.0',
        requiredLessonKeys: ['lesson:lesson-1', 'lesson:lesson-2'],
        requiredAssessmentKeys: ['assessment-v1'],
      },
      sections: [{
        lessons: [
          { id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' },
          { id: 'lesson-version-2', stableLessonKey: 'lesson:lesson-2' },
        ],
      }],
    });
    vi.mocked(authClient.getUsersBatch).mockResolvedValueOnce({
      'student-1': {
        name: 'Nguyễn Văn A',
        email: 'vana@example.com',
        username: 'vana',
        role: 'STUDENT',
      },
    });

    const res: any = await controller.getInstructorCourseLearners({
      params: { courseId: 'course-1' },
      query: { page: '1', pageSize: '10' },
      headers: { 'x-trace-id': 'trace-100-percent' },
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
    } as any);

    expect(res.data.learners[0]).toEqual(expect.objectContaining({
      progressPercent: 100,
      completionOutcome: 'IN_PROGRESS',
    }));
  });
});
