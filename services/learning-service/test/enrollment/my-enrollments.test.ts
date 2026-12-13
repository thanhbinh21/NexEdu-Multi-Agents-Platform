import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { EnrollmentController } from '../../src/modules/enrollment/enrollment.controller.js';
import * as courseClient from '../../src/infrastructure/clients/course-client.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCoursesAndVersionsBatch: vi.fn(),
}));

describe('EnrollmentController - getMyEnrollments (Unified Versioned Progress)', () => {
  let controller: EnrollmentController;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'enrollment-1',
            userId: 'user-1',
            courseId: 'course-1',
            courseVersionId: 'version-1',
            orderId: 'FREE-123',
            enrolledAt: new Date('2026-08-20T00:00:00Z'),
          },
        ]),
      },
      lessonProgress: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      lessonCompletionEvidence: {
        findMany: vi.fn().mockResolvedValue([
          { enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' },
        ]),
      },
      completionDecision: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      lessonResumeState: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    controller = new EnrollmentController(prismaMock);
  });

  it('calculates progress percentage and completed count from pinned courseVersion completionPolicy', async () => {
    prismaMock.lessonProgress.findMany.mockResolvedValue([
      {
        courseId: 'course-1',
        lessonId: 'legacy-lesson',
        isCompleted: true,
        lastWatched: 999,
        updatedAt: new Date('2026-08-22T00:00:00Z'),
      },
    ]);
    prismaMock.lessonResumeState.findMany.mockResolvedValue([
      {
        enrollmentId: 'enrollment-1',
        lessonVersionId: 'lesson-version-1',
        stableLessonKey: 'lesson:lesson-1',
        positionSec: 42,
        updatedAt: new Date('2026-08-21T00:00:00Z'),
      },
    ]);
    const course: courseClient.CourseBasicInfo = {
      id: 'course-1',
      title: 'Khoá học mẫu',
      slug: 'khoa-hoc-mau',
      thumbnail: null,
      totalLessons: 10, // Legacy says 10
      totalDuration: 1000,
      level: 'BEGINNER',
      instructorId: 'instructor-1',
      price: 0,
      status: 'PUBLISHED',
      servingStatus: 'AVAILABLE', creatorResourceKind: 'COURSE',
    };
    const version = {
      id: 'version-1',
      courseId: 'course-1',
      versionNumber: 1,
      status: 'PUBLISHED',
      title: 'Khoá học mẫu V1',
      description: null,
      completionPolicy: {
        schemaVersion: 1,
        evaluatorVersion: 'v2.0.0',
        requiredLessonKeys: ['lesson:lesson-1', 'lesson:lesson-2'], // Pinned version requires 2 lessons
        requiredAssessmentKeys: [],
      },
      sections: [{
        lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' }],
      }],
    } as courseClient.CourseVersionInfo;
    vi.mocked(courseClient.getCoursesAndVersionsBatch).mockResolvedValueOnce({
      courses: { [course.id]: course }, versions: { [version.id]: version },
    });

    const reqMock: any = {
      user: { userId: 'user-1' },
      headers: { 'x-trace-id': 'test-trace' },
      params: {},
      query: {},
    };

    const res = await controller.getMyEnrollments(reqMock);

    expect(reqMock.responseStatusCode).toBe(200);
    expect(res).toEqual(
      expect.objectContaining({
        success: true,
        data: expect.arrayContaining([
          expect.objectContaining({
            id: 'course-1',
            courseVersionId: 'version-1',
            requiredLessonCount: 2,
            completedRequiredLessonCount: 1,
            completedLessons: 1,
            totalLessons: 2,
            progressPercent: 50, // 1/2 = 50%
            completionOutcome: 'IN_PROGRESS',
            courseAvailability: 'AVAILABLE',
            curriculumAvailability: 'AVAILABLE',
            accessStatus: 'ACTIVE',
            totalWatchedSeconds: 42,
            lastLessonId: 'lesson-1',
          }),
        ]),
      }),
    );
  });

  it('does not claim eligibility from lesson progress when a completion decision is absent', async () => {
    prismaMock.lessonCompletionEvidence.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' },
      { enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-2', stableLessonKey: 'lesson:lesson-2' },
    ]);
    const course: courseClient.CourseBasicInfo = {
      id: 'course-1',
      title: 'Khoá học mẫu',
      slug: 'khoa-hoc-mau',
      thumbnail: null,
      totalLessons: 10,
      totalDuration: 1000,
      level: 'BEGINNER',
      instructorId: 'instructor-1',
      price: 0,
      status: 'PUBLISHED',
      servingStatus: 'AVAILABLE', creatorResourceKind: 'COURSE',
    };
    const version = {
      id: 'version-1',
      courseId: 'course-1',
      versionNumber: 1,
      status: 'PUBLISHED',
      title: 'Khoá học mẫu V1',
      description: null,
      completionPolicy: {
        schemaVersion: 1,
        evaluatorVersion: 'v2.0.0',
        requiredLessonKeys: ['lesson:lesson-1', 'lesson:lesson-2'],
        requiredAssessmentKeys: ['assessment-version-1'],
      },
      sections: [{
        lessons: [
          { id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' },
          { id: 'lesson-version-2', stableLessonKey: 'lesson:lesson-2' },
        ],
      }],
    } as courseClient.CourseVersionInfo;
    vi.mocked(courseClient.getCoursesAndVersionsBatch).mockResolvedValueOnce({
      courses: { [course.id]: course }, versions: { [version.id]: version },
    });

    const res = await controller.getMyEnrollments({
      user: { userId: 'user-1' },
      headers: { 'x-trace-id': 'test-trace-assessment' },
      params: {},
      query: {},
    } as any);

    expect(res).toEqual(expect.objectContaining({
      success: true,
      data: [expect.objectContaining({
        progressPercent: 100,
        completionOutcome: 'IN_PROGRESS',
        missingRequirements: [],
      })],
    }));
  });

  it('returns the library as unavailable when Course is down instead of completed zero-lesson entries', async () => {
    prismaMock.completionDecision.findMany.mockResolvedValue([
      {
        enrollmentId: 'enrollment-1',
        courseVersionId: 'version-1',
        outcome: 'COMPLETED',
        evaluatedAt: new Date('2026-09-12T02:00:00Z'),
        missingRequirements: [],
      },
    ]);
    vi.mocked(courseClient.getCoursesAndVersionsBatch).mockRejectedValueOnce(
      new ServiceUnavailableException('Course dependency unavailable'),
    );

    const res = await controller.getMyEnrollments({
      user: { userId: 'user-1' },
      headers: { 'x-trace-id': 'trace-course-down' },
      params: {},
      query: {},
    } as any);

    expect(res).toMatchObject({
      success: false,
      code: 503,
      data: null,
      trace_id: 'trace-course-down',
    });
  });

  it('keeps a pinned completed enrollment when the version is missing without inventing access or progress', async () => {
    prismaMock.enrollment.findMany.mockResolvedValueOnce([{
      id: 'completed-enrollment',
      userId: 'user-1',
      courseId: 'missing-course',
      courseVersionId: 'missing-version',
      orderId: 'FREE-LEGACY',
      enrolledAt: new Date('2026-08-20T00:00:00Z'),
    }]);
    prismaMock.completionDecision.findMany.mockResolvedValueOnce([{
      enrollmentId: 'completed-enrollment',
      courseVersionId: 'missing-version',
      outcome: 'COMPLETED',
      missingRequirements: [],
    }]);
    vi.mocked(courseClient.getCoursesAndVersionsBatch).mockResolvedValueOnce({ courses: {}, versions: {} });

    const res = await controller.getMyEnrollments({
      user: { userId: 'user-1' },
      headers: { 'x-trace-id': 'trace-course-missing' },
      params: {},
      query: {},
    } as any);

    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: [expect.objectContaining({
        id: 'missing-course',
        title: null,
        slug: null,
        thumbnail: null,
        totalLessons: null,
        completedLessons: null,
        progressPercent: null,
        completionOutcome: 'COMPLETED',
        courseAvailability: 'UNAVAILABLE',
        curriculumAvailability: 'UNAVAILABLE',
        accessStatus: 'UNAVAILABLE',
      })],
      trace_id: 'trace-course-missing',
    });
  });
});
