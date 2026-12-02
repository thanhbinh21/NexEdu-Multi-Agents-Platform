import { beforeEach, describe, expect, it, vi } from 'vitest';

const { ownerMetadataMock, purchaseManifestMock, usersBatchMock, courseVersionMock } = vi.hoisted(() => ({
  ownerMetadataMock: vi.fn(),
  purchaseManifestMock: vi.fn(),
  usersBatchMock: vi.fn(),
  courseVersionMock: vi.fn(),
}));

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCreatorPathOwnerMetadata: ownerMetadataMock,
  getCreatorPathPurchaseManifest: purchaseManifestMock,
  getCourseVersionById: courseVersionMock,
}));
vi.mock('../../infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(),
  getUsersBatch: usersBatchMock,
}));
vi.mock('../../infrastructure/clients/notification-client.js', () => ({ sendCreatorLearningReminder: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { CreatorLearnersController } from './creator-learners.controller.js';
import type { Request } from '../../common/http.js';

const pathId = '11111111-1111-4111-8111-111111111111';
const creatorId = 'creator-owner';

function request(query: Record<string, unknown>): Request {
  return {
    headers: { 'x-user-id': creatorId, 'x-user-role': 'CREATOR', 'x-trace-id': 'owner-learners-test' },
    user: { userId: creatorId, userRole: 'CREATOR' },
    params: {}, query, method: 'GET', url: '/api/creator/learners',
  };
}

function createController(registrationRows: unknown[] = [], progress: {
  enrollments?: unknown[];
  evidences?: unknown[];
  resumeStates?: unknown[];
  decisions?: unknown[];
} = {}) {
  const registrations = vi.fn().mockResolvedValue(registrationRows);
  const controller = new CreatorLearnersController({
    creatorPathEnrollmentManifest: { findMany: registrations },
    enrollment: { findMany: vi.fn().mockResolvedValue(progress.enrollments ?? []) },
    lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue(progress.evidences ?? []) },
    lessonResumeState: { findMany: vi.fn().mockResolvedValue(progress.resumeStates ?? []) },
    completionDecision: { findMany: vi.fn().mockResolvedValue(progress.decisions ?? []) },
  } as never);
  return { controller, registrations };
}

function uuid(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function registration(learnerId: string, contentId: string, versionId: string, enrolledAt: Date) {
  const pathFingerprint = 'creator-learners-test-path-fingerprint';
  return {
    id: `registration-${learnerId}`,
    userId: learnerId,
    pathId,
    pathRevision: 1,
    pathFingerprint,
    manifest: {
      pathId,
      pathRevision: 1,
      pathFingerprint,
      pathTitle: 'Creator Path',
      contentOrder: [contentId],
      entries: [{ contentId, learnedCourseVersionId: versionId }],
    },
    createdAt: enrolledAt,
  };
}

describe('Creator learner path authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists learners for an owned hidden published path without requiring purchase availability', async () => {
    ownerMetadataMock.mockResolvedValueOnce({ pathId, creatorId });
    const { controller, registrations } = createController();

    const result = await controller.listCreatorLearners(request({ pathId }));

    expect(result).toMatchObject({
      success: true,
      code: 200,
      data: { learners: [], summary: { inProgressLearners: 0, averageCompletionPercent: null } },
    });
    expect(ownerMetadataMock).toHaveBeenCalledWith(pathId, creatorId, 'CREATOR', { throwOnUnavailable: true });
    expect(purchaseManifestMock).not.toHaveBeenCalled();
    expect(registrations).toHaveBeenCalledWith(expect.objectContaining({ where: { pathId: { in: [pathId] } } }));
  });

  it('denies learner reads when the owner metadata belongs to another Creator', async () => {
    ownerMetadataMock.mockResolvedValueOnce({ pathId, creatorId: 'different-creator' });
    const { controller, registrations } = createController();

    const result = await controller.listCreatorLearners(request({ pathId }));

    expect(result).toMatchObject({ success: false, code: 404, data: null });
    expect(registrations).not.toHaveBeenCalled();
  });

  it('summarizes the full searched and status-filtered match set before pagination', async () => {
    const now = new Date();
    const scenarios = [
      { learnerId: 'learner-a', name: 'Keep A', completedLessons: 1, activityAt: now, lessonCount: 4 },
      { learnerId: 'learner-b', name: 'Keep B', completedLessons: 3, activityAt: now, lessonCount: 4 },
      { learnerId: 'learner-c', name: 'Keep No Data', completedLessons: 0, activityAt: null, lessonCount: 0 },
      { learnerId: 'learner-d', name: 'Exclude Search', completedLessons: 4, activityAt: now, lessonCount: 4 },
      { learnerId: 'learner-e', name: 'Keep Stalled', completedLessons: 2, activityAt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), lessonCount: 4 },
      { learnerId: 'learner-f', name: 'Keep Completed', completedLessons: 0, activityAt: now, lessonCount: 4, completed: true },
    ];
    const lessonIds = Array.from({ length: 4 }, (_, index) => uuid(100 + index));
    const versions = new Map<string, Record<string, unknown>>();
    const registrations = scenarios.map((scenario, index) => {
      const contentId = uuid(index + 1);
      const versionId = uuid(index + 20);
      const lessons = lessonIds.slice(0, scenario.lessonCount).map((id, lessonIndex) => ({
        id,
        title: `Lesson ${lessonIndex + 1}`,
        order: lessonIndex + 1,
      }));
      versions.set(versionId, {
        id: versionId,
        courseId: contentId,
        status: 'PUBLISHED',
        title: `Content ${index + 1}`,
        completionPolicy: { requiredLessonKeys: lessons.map((_, lessonIndex) => `lesson-${lessonIndex + 1}`) },
        sections: lessons.length > 0 ? [{ lessons }] : [],
      });
      return registration(scenario.learnerId, contentId, versionId, now);
    });
    const enrollments = scenarios.map((scenario, index) => ({
      id: `enrollment-${scenario.learnerId}`,
      userId: scenario.learnerId,
      courseId: uuid(index + 1),
      courseVersionId: uuid(index + 20),
      enrolledAt: now,
    }));
    const evidences = scenarios.flatMap((scenario) => {
      const activityAt = scenario.activityAt;
      if (!activityAt || scenario.completed) return [];
      return lessonIds.slice(0, scenario.completedLessons).map((lessonVersionId, lessonIndex) => ({
        enrollmentId: `enrollment-${scenario.learnerId}`,
        lessonVersionId,
        stableLessonKey: `lesson-${lessonIndex + 1}`,
        completedAt: activityAt,
      }));
    });
    const decisions = [{
      enrollmentId: 'enrollment-learner-f',
      courseVersionId: uuid(25),
      outcome: 'COMPLETED',
      evaluatedAt: now,
    }];

    ownerMetadataMock.mockResolvedValueOnce({ pathId, creatorId });
    usersBatchMock.mockResolvedValueOnce(Object.fromEntries(scenarios.map((scenario) => [
      scenario.learnerId,
      { name: scenario.name, email: `${scenario.learnerId}@example.test`, avatar: null },
    ])));
    courseVersionMock.mockImplementation(async (versionId: string) => versions.get(versionId) ?? null);
    const { controller } = createController(registrations, { enrollments, evidences, decisions });

    const result = await controller.listCreatorLearners(request({
      pathId,
      page: '1',
      limit: '1',
      search: 'Keep',
      status: 'IN_PROGRESS',
    }));

    expect(result).toMatchObject({
      success: true,
      code: 200,
      data: {
        learners: [{ learnerId: expect.any(String) }],
        pagination: { page: 1, limit: 1, total: 3, totalPages: 3 },
        summary: { inProgressLearners: 3, averageCompletionPercent: 50 },
      },
    });
  });
});
