import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ course: vi.fn(), coursesBatch: vi.fn(), manifest: vi.fn(), enrollmentEvent: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', async original => ({
  ...await original<typeof import('../../infrastructure/clients/course-client.js')>(),
  getCourseById: mocks.course,
  getCoursesAndVersionsBatch: mocks.coursesBatch,
  getCreatorPathPurchaseManifest: mocks.manifest,
}));
vi.mock('../../infrastructure/messaging/outbox.js', async original => ({
  ...await original<typeof import('../../infrastructure/messaging/outbox.js')>(),
  enqueueEnrollmentCreatedOutbox: mocks.enrollmentEvent,
}));
import { EnrollmentController } from './enrollment.controller.js';

const pathId = '10000000-0000-4000-8000-000000000001';
const contentId = '20000000-0000-4000-8000-000000000001';
const versionId = '30000000-0000-4000-8000-000000000001';

describe('legacy Creator Path enrollment event semantics', () => {
  const tx = {
    enrollment: { create: vi.fn().mockResolvedValue({ id: 'enrollment-1', enrolledAt: new Date('2026-12-06T12:00:00.000Z') }) },
    enrollmentEntitlementSource: { create: vi.fn().mockResolvedValue({}) },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.course.mockResolvedValue({
      id: contentId, status: 'PUBLISHED', price: 0, creatorResourceKind: 'CONTENT',
      activeVersionId: versionId, servingStatus: 'AVAILABLE',
    });
    mocks.manifest.mockImplementation(async (priceVnd: number | null) => ({
      priceVnd, trialContentId: contentId,
      contents: [{ contentId, courseVersionId: versionId, available: true }],
    }));
    mocks.enrollmentEvent.mockResolvedValue({ id: 'outbox-1', created: true });
    tx.enrollment.create.mockResolvedValue({ id: 'enrollment-1', enrolledAt: new Date('2026-12-06T12:00:00.000Z') });
  });

  async function enrollThroughLegacyPath(priceVnd: number | null) {
    mocks.manifest.mockResolvedValueOnce({
      priceVnd, trialContentId: contentId,
      contents: [{ contentId, courseVersionId: versionId, available: true }],
    });
    const controller = new EnrollmentController({
      enrollment: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn((operation: (value: typeof tx) => unknown) => operation(tx)),
    } as never);
    return controller.enrollCourse({
      headers: { 'x-trace-id': 'trace-1' }, user: { userId: 'learner-1' }, params: { courseId: contentId },
      query: {}, method: 'POST', url: '', body: { creatorPathId: pathId, expectedCourseVersionId: versionId },
    } as never);
  }

  it('marks the selected Content from a paid Path as a trial', async () => {
    await enrollThroughLegacyPath(125_000);

    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      course_id: contentId, course_version_id: versionId, enrollment_kind: 'TRIAL',
    }), 'trace-1');
  });

  it('keeps a zero-price Path registration classified as non-trial', async () => {
    await enrollThroughLegacyPath(0);

    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      course_id: contentId, course_version_id: versionId, enrollment_kind: 'FULL', creator_path_id: pathId,
    }), 'trace-1');
  });

  it('does not classify a selected Content from an unknown-price Path as full access', async () => {
    await enrollThroughLegacyPath(null);

    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      course_id: contentId, course_version_id: versionId, enrollment_kind: 'TRIAL',
    }), 'trace-1');
  });
});

describe('getMyEnrollments hydration batching & error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function createLibraryController(enrollments: Array<Record<string, unknown>>) {
    return new EnrollmentController({
      enrollment: { findMany: vi.fn().mockResolvedValue(enrollments) },
      lessonProgress: { findMany: vi.fn().mockResolvedValue([]) },
      lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      completionDecision: { findMany: vi.fn().mockResolvedValue([]) },
      lessonResumeState: { findMany: vi.fn().mockResolvedValue([]) },
    } as never);
  }

  it('hydrates >10 enrollments in a single deduplicated batch lookup', async () => {
    const enrollments = Array.from({ length: 12 }, (_, idx) => ({
      id: `enr-${idx + 1}`,
      userId: 'learner-1',
      courseId: `course-${idx + 1}`,
      courseVersionId: `version-${idx + 1}`,
      orderId: `FREE-${idx + 1}`,
      enrolledAt: new Date('2026-12-06T12:00:00.000Z'),
      revokedAt: null,
    }));
    // Include a duplicate course/version reference to verify lookup deduplication.
    enrollments.push({
      id: 'enr-13',
      userId: 'learner-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      orderId: 'FREE-13',
      enrolledAt: new Date('2026-12-06T12:00:00.000Z'),
      revokedAt: null,
    });

    mocks.coursesBatch.mockImplementation(async (cIds: string[], vIds: string[]) => ({
      courses: Object.fromEntries(cIds.map((id) => [id, {
        id,
        title: `Course ${id}`,
        slug: id,
        thumbnail: null,
        totalLessons: 2,
        totalDuration: 120,
        level: 'BEGINNER',
        instructorId: 'inst-1',
        creatorResourceKind: 'COURSE',
      }])),
      versions: Object.fromEntries(vIds.map((id) => [id, {
        id,
        title: `Version ${id}`,
        sections: [{ lessons: [{ id: `${id}-lesson-1` }, { id: `${id}-lesson-2` }] }],
        completionPolicy: null,
      }])),
    }));

    const controller = createLibraryController(enrollments);
    const req = {
      headers: { 'x-trace-id': 'trace-lib-1' },
      user: { userId: 'learner-1', userRole: 'STUDENT' },
      params: {},
      query: {},
      method: 'GET',
      url: '/learning/api/my-enrollments',
    } as any;

    const body = await controller.getMyEnrollments(req);
    expect(req.responseStatusCode).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(13);
    expect(mocks.coursesBatch).toHaveBeenCalledTimes(1);
    const [calledCourseIds, calledVersionIds] = mocks.coursesBatch.mock.calls[0];
    expect(calledCourseIds).toHaveLength(12);
    expect(calledVersionIds).toHaveLength(12);
  });

  it('returns an empty list cleanly with 200 when the learner has no enrollments', async () => {
    mocks.coursesBatch.mockResolvedValue({ courses: {}, versions: {} });
    const controller = createLibraryController([]);
    const req = {
      headers: { 'x-trace-id': 'trace-lib-empty' },
      user: { userId: 'learner-1', userRole: 'STUDENT' },
      params: {},
      query: {},
      method: 'GET',
      url: '/learning/api/my-enrollments',
    } as any;

    const body = await controller.getMyEnrollments(req);
    expect(req.responseStatusCode).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toEqual([]);
    expect(mocks.coursesBatch).toHaveBeenCalledWith([], [], { throwOnUnavailable: true });
  });

  it('returns 503 when course batch dependency lookup fails rather than returning empty state', async () => {
    mocks.coursesBatch.mockRejectedValue(new ServiceUnavailableException('Catalog temporarily unavailable'));
    const controller = createLibraryController([
      {
        id: 'enr-1',
        userId: 'learner-1',
        courseId: 'course-1',
        courseVersionId: 'version-1',
        orderId: 'FREE-1',
        enrolledAt: new Date('2026-12-06T12:00:00.000Z'),
        revokedAt: null,
      },
    ]);
    const req = {
      headers: { 'x-trace-id': 'trace-lib-err' },
      user: { userId: 'learner-1', userRole: 'STUDENT' },
      params: {},
      query: {},
      method: 'GET',
      url: '/learning/api/my-enrollments',
    } as any;

    const body = await controller.getMyEnrollments(req);
    expect(req.responseStatusCode).toBe(503);
    expect(body.success).toBe(false);
    expect(body.code).toBe(503);
    expect(body.data).toBeNull();
  });
});
