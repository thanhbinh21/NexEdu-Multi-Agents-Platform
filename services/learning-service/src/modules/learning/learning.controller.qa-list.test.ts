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

const actorId = 'student-1';
const courseId = 'course-1';
const courseVersionId = 'version-1';
const pathId = '33333333-3333-4333-8333-333333333333';

function createRequest(query: Record<string, unknown>) {
  return {
    headers: { 'x-trace-id': 'qa-list-test' },
    params: {},
    query,
    method: 'GET',
    url: '/api/qa/my',
    user: { userId: actorId, userRole: 'STUDENT' },
  } as any;
}

function createController(options: {
  enrollment?: Record<string, unknown> | null;
  pathRegistration?: Record<string, unknown> | null;
} = {}) {
  const prisma = {
    enrollment: {
      findUnique: vi.fn().mockResolvedValue(options.enrollment === undefined ? {
        id: 'enrollment-1', userId: actorId, courseId, courseVersionId, revokedAt: null,
      } : options.enrollment),
      findMany: vi.fn().mockResolvedValue([{ courseId, courseVersionId }]),
    },
    creatorPathEnrollmentManifest: {
      findFirst: vi.fn().mockResolvedValue(options.pathRegistration ?? null),
    },
    question: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    },
  };

  return {
    controller: new LearningController(prisma as never, {} as never),
    prisma,
  };
}

function pathRegistration(pathRevision = 3) {
  return {
    pathRevision,
    manifest: { entries: [{ contentId: courseId, learnedCourseVersionId: courseVersionId }] },
  };
}

describe('LearningController scoped /qa/my listing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCourseById.mockResolvedValue({
      id: courseId,
      creatorResourceKind: 'COURSE',
      instructorId: 'creator-1',
      activeVersionId: courseVersionId,
      qaEnabled: true,
      qaConfigurationRevision: 7,
    });
    courseClient.getCourseVersionById.mockResolvedValue({
      id: courseVersionId,
      courseId,
      creatorContent: null,
      completionPolicy: null,
      sections: [{ lessons: [{ id: 'lesson-1', stableLessonKey: 'lesson:lesson-1' }] }],
    });
    courseClient.getCreatorPathQaContext.mockResolvedValue(null);
  });

  it('returns scoped permissions for an empty list and filters to the signed-in author', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({
      courseId,
      courseVersionId,
      lessonId: 'lesson-1',
      status: 'all',
      page: '1',
      limit: '20',
    });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({
      success: true,
      data: {
        items: [],
        permissions: { canAsk: true },
        effectiveQaEnabled: true,
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      },
    });
    expect(prisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        userId: actorId,
        courseId,
        courseVersionId,
        creatorPathId: null,
        lessonId: 'lesson-1',
      }),
    }));
  });

  it('rejects scoped listing when the course enrollment has been revoked', async () => {
    const { controller, prisma } = createController({
      enrollment: { id: 'enrollment-1', userId: actorId, courseId, courseVersionId, revokedAt: new Date() },
    });
    const req = createRequest({ courseId });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(403);
    expect(response).toMatchObject({ success: false, code: 403, data: null });
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });

  it('rejects a requested course version that differs from the active enrollment', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({ courseId, courseVersionId: 'version-2' });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, code: 409, data: null });
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });

  it('rejects a creator path revision without a matching actor enrollment manifest', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({ courseId, creatorPathId: pathId, creatorPathRevision: '4' });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, code: 409, data: null });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: actorId, pathId, pathRevision: 4 },
    }));
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });

  it('rejects a creator path context whose current membership or revision no longer matches', async () => {
    const { controller, prisma } = createController({ pathRegistration: pathRegistration() });
    courseClient.getCreatorPathQaContext.mockResolvedValue({
      membershipValid: false,
      pathRevision: 2,
      courseVersionId,
      courseId,
      qaEnabled: true,
      actorCanManage: false,
      qaConfigurationRevision: 7,
    });
    const req = createRequest({ courseId, creatorPathId: pathId, creatorPathRevision: '3' });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, code: 409, data: null });
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });

  it('returns an empty own-only Creator Path list with permissions for the verified revision', async () => {
    const { controller, prisma } = createController({ pathRegistration: pathRegistration() });
    courseClient.getCreatorPathQaContext.mockResolvedValue({
      membershipValid: true,
      pathRevision: 3,
      courseVersionId,
      courseId,
      qaEnabled: true,
      actorCanManage: false,
      qaConfigurationRevision: 7,
    });
    const req = createRequest({ courseId, creatorPathId: pathId, creatorPathRevision: '3' });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({
      success: true,
      data: { items: [], permissions: { canAsk: true }, effectiveQaEnabled: true },
    });
    expect(prisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        userId: actorId,
        courseId,
        courseVersionId,
        creatorPathId: pathId,
        creatorPathRevision: 3,
      }),
    }));
    expect(courseClient.getCreatorPathQaContext).toHaveBeenCalledWith(pathId, 3, courseId, courseVersionId, actorId, 'STUDENT');
  });

  it('allows a verified Creator Path owner to list the exact pinned Q&A without a learner manifest', async () => {
    const pathOwnerId = 'creator-1';
    const { controller, prisma } = createController({ enrollment: null });
    courseClient.getCreatorPathQaContext.mockResolvedValue({
      membershipValid: true,
      pathRevision: 3,
      courseVersionId,
      courseId,
      qaEnabled: true,
      actorCanManage: true,
      qaConfigurationRevision: 7,
    });
    const req = createRequest({
      courseId,
      courseVersionId,
      creatorPathId: pathId,
      creatorPathRevision: '3',
      lessonId: 'lesson-1',
      status: 'all',
      page: '1',
      limit: '20',
    });
    req.params.courseId = courseId;
    req.user = { userId: pathOwnerId, userRole: 'CREATOR' };

    const response = await controller.listQuestions(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: { items: [], pagination: { total: 0 } } });
    expect(courseClient.getCreatorPathQaContext).toHaveBeenCalledWith(pathId, 3, courseId, courseVersionId, pathOwnerId, 'CREATOR');
    expect(prisma.creatorPathEnrollmentManifest.findFirst).not.toHaveBeenCalled();
    expect(prisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        courseId,
        courseVersionId,
        creatorPathId: pathId,
        creatorPathRevision: 3,
        lessonId: 'lesson-1',
        visibility: 'COURSE',
      }),
    }));
  });

  it('does not let a Creator bypass a different path owner’s learner manifest', async () => {
    const pathOwnerId = 'creator-1';
    const { controller, prisma } = createController({ enrollment: null });
    courseClient.getCreatorPathQaContext.mockResolvedValue({
      membershipValid: true,
      pathRevision: 3,
      courseVersionId,
      courseId,
      qaEnabled: true,
      actorCanManage: false,
      qaConfigurationRevision: 7,
    });
    const req = createRequest({
      courseId,
      courseVersionId,
      creatorPathId: pathId,
      creatorPathRevision: '3',
      status: 'all',
      page: '1',
      limit: '20',
    });
    req.params.courseId = courseId;
    req.user = { userId: pathOwnerId, userRole: 'CREATOR' };

    const response = await controller.listQuestions(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, code: 409, data: null });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenCalled();
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });

  it('keeps unscoped /qa/my on the existing cross-course own-question list contract', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({ status: 'all' });

    const response = await controller.listMyQuestions(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({
      success: true,
      data: { items: [], status: 'all', pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
    });
    expect(prisma.enrollment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: actorId, revokedAt: null },
    }));
    expect(prisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: actorId, OR: [{ courseId, courseVersionId }] }),
    }));
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
  });
});
