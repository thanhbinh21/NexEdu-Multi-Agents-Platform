import { beforeEach, describe, expect, it, vi } from 'vitest';

const courseClient = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getCourseVersionById: vi.fn(),
  getCreatorPathQaContext: vi.fn(),
  getCreatorCourseCatalog: vi.fn(),
  getCreatorPathsMetadataBatch: vi.fn().mockResolvedValue({}),
}));

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCourseById: courseClient.getCourseById,
  getCourseVersionById: courseClient.getCourseVersionById,
  getCreatorPathQaContext: courseClient.getCreatorPathQaContext,
  getLessonById: vi.fn(),
  getCreatorPathPurchaseManifest: vi.fn(),
  getCreatorContentCatalog: vi.fn(),
  getCreatorCourseCatalog: courseClient.getCreatorCourseCatalog,
  getCreatorPathsMetadataBatch: courseClient.getCreatorPathsMetadataBatch,
}));

vi.mock('../../infrastructure/clients/auth-client.js', () => ({
  getUsersBatch: vi.fn().mockResolvedValue({ 'student-1': { name: 'Learner One', role: 'STUDENT' } }),
  checkCreatorMutationEligibility: vi.fn().mockResolvedValue({ allowed: true }),
  getUserDisplayName: vi.fn(),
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

  it('scopes the general course Q&A endpoint to the signed-in learner too', async () => {
    const { controller, prisma } = createController();
    const req = { ...createRequest({ courseVersionId }), params: { courseId } };
    const response = await controller.listQuestions(req);
    expect(response).toMatchObject({ success: true });
    expect(prisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: actorId }) }));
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


describe('Creator Q&A inbox queue and reply history', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCreatorCourseCatalog.mockResolvedValue([{ id: courseId, title: 'API Content' }]);
    courseClient.getCourseById.mockResolvedValue({ id: courseId, instructorId: 'creator-1', creatorResourceKind: 'COURSE', qaEnabled: true });
    courseClient.getCourseVersionById.mockResolvedValue({ id: courseVersionId, courseId, sections: [] });
    courseClient.getCreatorPathsMetadataBatch.mockResolvedValue({});
  });
  function inbox(query: Record<string, unknown>) {
    const prisma = {
      question: { groupBy: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null) },
      answer: { groupBy: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([{ averageResponseSeconds: null }]),
    };
    const controller = new LearningController(prisma as never, {} as never);
    const req = { ...createRequest(query), user: { userId: 'creator-1', userRole: 'CREATOR' } };
    return { prisma, controller, req };
  }
  it.each([{ bucket: 'invalid' }, { sort: 'invalid' }, { learner: 'x'.repeat(121) }])('rejects invalid inbox filters before querying (%j)', async query => {
    const { controller, prisma, req } = inbox(query);
    const result = await controller.listCreatorQaInbox(req);
    expect(result).toMatchObject({ success: false, code: 400 });
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });
  it('keeps actionable pending questions oldest first', async () => {
    const { controller, prisma, req } = inbox({ bucket: 'needs_reply', sort: 'oldest' });
    expect(await controller.listCreatorQaInbox(req)).toMatchObject({ success: true });
    const query = prisma.question.findMany.mock.calls[0][0];
    expect(query.orderBy).toEqual([{ createdAt: 'asc' }, { id: 'asc' }]);
    expect(query.where.AND).toContainEqual({ AND: [{ state: { in: ['PENDING', 'FOLLOW_UP'] } }, { lockedAt: null }, { id: { in: [] } }] });
  });
  it('paginates by latest visible official reply and excludes the pending queue', async () => {
    const { controller, prisma, req } = inbox({ bucket: 'replied', sort: 'last_reply', page: '2', limit: '10' });
    const result = await controller.listCreatorQaInbox(req);
    expect(result).toMatchObject({ success: true, data: { pagination: { page: 2, limit: 10 } } });
    expect(prisma.answer.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      by: ['questionId'], _max: { createdAt: true }, skip: 10, take: 10,
      orderBy: [{ _max: { createdAt: 'desc' } }, { questionId: 'desc' }],
      where: expect.objectContaining({ isOfficialAnswer: true, isHidden: false, deletedAt: null, question: expect.objectContaining({ courseId: { in: [courseId] }, visibility: 'COURSE', deletedAt: null }) }),
    }));
    const scope = prisma.answer.groupBy.mock.calls[0][0].where.question;
    expect(scope.AND).toContainEqual({ answers: { some: { isOfficialAnswer: true, isHidden: false, deletedAt: null } }, NOT: { AND: [{ state: { in: ['PENDING', 'FOLLOW_UP'] } }, { lockedAt: null }, { id: { in: [] } }] } });
  });
});
