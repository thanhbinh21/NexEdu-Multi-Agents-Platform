import { beforeEach, describe, expect, it, vi } from 'vitest';

const courseClient = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getCourseVersionById: vi.fn(),
  getCreatorPathQaContext: vi.fn(),
}));

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCourseById: courseClient.getCourseById,
  getCourseVersionById: courseClient.getCourseVersionById,
  getCreatorPathQaContext: courseClient.getCreatorPathQaContext,
  getLessonById: vi.fn(),
  getCreatorPathPurchaseManifest: vi.fn(),
  getCreatorContentCatalog: vi.fn(),
  getCreatorCourseCatalog: vi.fn(),
}));

import { LearningController } from './learning.controller.js';

const pathOwnerId = 'creator-path-owner';
const questionId = 'question-1';
const courseId = 'course-1';
const pinnedVersionId = 'pinned-version-1';
const pathId = '33333333-3333-4333-8333-333333333333';

function question(overrides: Record<string, unknown> = {}) {
  return {
    id: questionId,
    courseId,
    courseVersionId: pinnedVersionId,
    lessonId: 'lesson:lesson-1',
    creatorPathId: pathId,
    creatorPathRevision: 3,
    visibility: 'COURSE',
    deletedAt: null,
    userId: 'student-1',
    videoTimestampSeconds: 42,
    state: 'PENDING',
    lockedAt: null,
    isHidden: false,
    ...overrides,
  };
}

function createRequest(userId = pathOwnerId, userRole = 'CREATOR') {
  return {
    headers: { 'x-trace-id': 'qa-preview-test' },
    params: { questionId },
    query: {},
    method: 'GET',
    url: `/api/creator/qa/${questionId}/lesson-preview`,
    user: { userId, userRole },
  } as any;
}

function createController(row = question(), enrollment: Record<string, unknown> | null = null) {
  const prisma = {
    question: { findFirst: vi.fn().mockResolvedValue(row) },
    enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) },
  };
  return { controller: new LearningController(prisma as never, {} as never), prisma };
}

describe('LearningController Creator Q&A lesson preview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCourseById.mockResolvedValue({
      id: courseId,
      title: 'Creator course',
      slug: 'creator-course',
      thumbnail: null,
      totalLessons: 3,
      totalDuration: 90,
      level: 'BEGINNER',
      instructorId: 'content-owner',
      creatorResourceKind: 'CONTENT',
      qaEnabled: true,
      qaConfigurationRevision: 7,
    });
    courseClient.getCourseVersionById.mockResolvedValue({
      id: pinnedVersionId,
      courseId,
      versionNumber: 2,
      title: 'Pinned course title',
      description: 'Pinned version',
      creatorContent: null,
      creatorContentDocument: null,
      completionPolicy: { requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] },
      sections: [{
        id: 'section-1',
        title: 'Pinned section',
        order: 1,
        lessons: [{
          id: 'lesson-version-1',
          stableLessonKey: 'lesson:lesson-1',
          title: 'Pinned lesson',
          order: 1,
          content: 'Pinned article',
          type: 'ARTICLE',
          videoSource: 'UPLOAD',
          videoUrl: null,
          mediaAssetId: null,
          duration: 0,
          isFree: false,
          isRequired: true,
          completionRule: { type: 'ACKNOWLEDGE' },
        }],
      }],
    });
    courseClient.getCreatorPathQaContext.mockResolvedValue({
      membershipValid: true,
      pathRevision: 3,
      courseVersionId: pinnedVersionId,
      courseId,
      qaEnabled: true,
      actorCanManage: true,
      qaConfigurationRevision: 7,
    });
  });

  it.each([
    { label: 'without an enrollment', enrollment: null },
    { label: 'with an enrollment pinned to another version', enrollment: { id: 'owner-enrollment', courseVersionId: 'owner-version-3', revokedAt: null } },
  ])('returns the question’s exact pinned lesson to its path owner $label', async ({ enrollment }) => {
    const { controller, prisma } = createController(question(), enrollment);
    const req = createRequest();

    const response = await controller.getCreatorQaLessonPreview(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({
      success: true,
      data: {
        questionId,
        videoTimestampSeconds: 42,
        creatorPathId: pathId,
        creatorPathRevision: 3,
        questionLessonId: 'lesson:lesson-1',
        course: { id: courseId, courseVersionId: pinnedVersionId, courseVersionNumber: 2 },
        chapter: { id: 'section-1', title: 'Pinned section', order: 1 },
        lesson: {
          id: 'lesson-1',
          lessonVersionId: 'lesson-version-1',
          stableLessonKey: 'lesson:lesson-1',
          title: 'Pinned lesson',
          content: 'Pinned article',
          progress: null,
        },
      },
    });
    expect(courseClient.getCourseVersionById).toHaveBeenCalledWith(pinnedVersionId, { throwOnUnavailable: true });
    expect(courseClient.getCreatorPathQaContext).toHaveBeenCalledWith(pathId, 3, courseId, pinnedVersionId, pathOwnerId, 'CREATOR');
    expect(prisma.enrollment.findUnique).toHaveBeenCalledWith({ where: { userId_courseId: { userId: pathOwnerId, courseId } } });
  });

  it('does not allow another Creator to read the question lesson by role alone', async () => {
    const { controller } = createController();
    courseClient.getCreatorPathQaContext.mockResolvedValue({
      membershipValid: true,
      pathRevision: 3,
      courseVersionId: pinnedVersionId,
      courseId,
      qaEnabled: true,
      actorCanManage: false,
      qaConfigurationRevision: 7,
    });

    const response = await controller.getCreatorQaLessonPreview(createRequest('other-creator'));

    expect(response).toMatchObject({ success: false, code: 403, data: null });
  });

  it('fails closed when the requested question lesson is absent from its pinned version', async () => {
    const { controller } = createController(question({ lessonId: 'lesson:missing' }));

    const response = await controller.getCreatorQaLessonPreview(createRequest());

    expect(response).toMatchObject({ success: false, code: 409, data: null });
  });

  it('fails closed when the pinned version lookup resolves another version', async () => {
    const { controller } = createController();
    courseClient.getCourseVersionById.mockResolvedValue({
      id: 'different-version',
      courseId,
      sections: [],
    });

    const response = await controller.getCreatorQaLessonPreview(createRequest());

    expect(response).toMatchObject({ success: false, code: 409, data: null });
  });
});
