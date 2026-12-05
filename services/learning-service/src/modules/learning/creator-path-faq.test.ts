import { beforeEach, describe, expect, it, vi } from 'vitest';

const courseClient = vi.hoisted(() => ({
  getCreatorPathOwnerMetadata: vi.fn(),
  getCreatorPathPurchaseManifest: vi.fn(),
  getCreatorPathQaContext: vi.fn(),
  getCourseById: vi.fn(),
  getCourseVersionById: vi.fn(),
  getLessonById: vi.fn(),
  getCreatorContentCatalog: vi.fn(),
  getCreatorCourseCatalog: vi.fn(),
}));

const authClient = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  getUserDisplayName: vi.fn(),
  getUsersBatch: vi.fn(),
}));

vi.mock('../../infrastructure/clients/course-client.js', () => courseClient);
vi.mock('../../infrastructure/clients/auth-client.js', () => authClient);

import { LearningController } from './learning.controller.js';

const pathId = '33333333-3333-4333-8333-333333333333';
const creatorId = 'creator-1';
const learnerId = 'learner-1';
const faqId = '44444444-4444-4444-8444-444444444444';
const commandId = '55555555-5555-4555-8555-555555555555';
const contentId = '66666666-6666-4666-8666-666666666666';
const otherContentId = '88888888-8888-4888-8888-888888888888';
const contentVersionId = '77777777-7777-4777-8777-777777777777';
const pinnedRevision = 7;

function faqRow(overrides: Record<string, unknown> = {}) {
  return {
    id: faqId,
    courseId: null,
    courseVersionId: null,
    creatorPathId: pathId,
    creatorPathRevision: pinnedRevision,
    targetContentId: null,
    lessonId: null,
    question: 'How does this Path work?',
    answer: 'Follow the published Path steps.',
    sourceQuestionId: null,
    sourceAnswerId: null,
    revision: 0,
    displayOrder: 0,
    isPublished: true,
    publishedById: creatorId,
    publishedAt: new Date('2026-12-01T00:00:00Z'),
    hiddenById: null,
    hiddenAt: null,
    hiddenReason: null,
    clientRequestId: commandId,
    createdById: creatorId,
    updatedById: creatorId,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

function createPrisma() {
  const prisma: any = {
    creatorPathEnrollmentManifest: {
      findFirst: vi.fn(),
    },
    enrollment: {
      findFirst: vi.fn().mockResolvedValue({ id: 'enrollment-1' }),
    },
    courseFaq: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve(faqRow({ ...data, isPublished: false, publishedAt: null, publishedById: null }))),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    courseFaqReport: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'report-1', status: 'OPEN' }),
      upsert: vi.fn().mockResolvedValue({ id: 'report-1', status: 'OPEN' }),
    },
    question: { findUnique: vi.fn(), findFirst: vi.fn() },
    answer: { findUnique: vi.fn(), findFirst: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  prisma.$transaction = vi.fn((callback: (tx: any) => unknown) => callback(prisma));
  return prisma;
}

function createRequest(input: {
  method: string;
  userId: string;
  userRole: string;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}) {
  return {
    headers: { 'x-trace-id': 'creator-path-faq-test' },
    params: input.params ?? { pathId },
    query: input.query ?? {},
    body: input.body ?? {},
    method: input.method,
    url: '/learning/api/creator-paths/:pathId/faqs',
    user: { userId: input.userId, userRole: input.userRole },
  } as any;
}

function createController(prisma = createPrisma()) {
  return { controller: new LearningController(prisma as never, {} as never), prisma };
}

describe('LearningController Creator Path FAQ scope', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCreatorPathOwnerMetadata.mockResolvedValue({ pathId, creatorId });
    courseClient.getCreatorPathPurchaseManifest.mockResolvedValue({
      pathId,
      pathRevision: pinnedRevision,
      pathFingerprint: 'fingerprint-7',
      creatorId,
      title: 'A Creator Path',
      learningMode: 'FREE',
      contents: [{
        contentId,
        courseVersionId: contentVersionId,
        title: 'Content',
        slug: 'content',
        priceVnd: 0,
        available: true,
      }],
    });
    authClient.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true, statusCode: 200 });
  });

  it('lists all revisions for the owning Creator without returning legacy course fields', async () => {
    const { controller, prisma } = createController();
    const older = faqRow({ creatorPathRevision: 6 });
    const current = faqRow({ id: '88888888-8888-4888-8888-888888888888' });
    prisma.courseFaq.findMany.mockResolvedValue([older, current]);
    const req = createRequest({ method: 'GET', userId: creatorId, userRole: 'CREATOR' });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: [
      { id: older.id, creatorPathId: pathId, creatorPathRevision: 6, question: older.question },
      { id: current.id, creatorPathId: pathId, creatorPathRevision: pinnedRevision, question: current.question },
    ] });
    expect(response.data[0]).not.toHaveProperty('courseId');
    expect(response.data[0]).not.toHaveProperty('lessonId');
    expect(prisma.courseFaq.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ creatorPathId: pathId }),
    }));
  });

  it('requires the learner requested revision to match an active enrollment manifest', async () => {
    const { controller, prisma } = createController();
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      pathId,
      userId: learnerId,
      pathRevision: pinnedRevision,
      manifest: { entries: [{ contentId: '66666666-6666-4666-8666-666666666666', learnedCourseVersionId: '77777777-7777-4777-8777-777777777777' }] },
    });
    prisma.courseFaq.findMany.mockResolvedValue([faqRow()]);
    const req = createRequest({
      method: 'GET',
      userId: learnerId,
      userRole: 'STUDENT',
      query: { creatorPathRevision: String(pinnedRevision) },
    });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: [{ creatorPathId: pathId, creatorPathRevision: pinnedRevision }] });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: learnerId, pathId, pathRevision: pinnedRevision },
    }));
    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: learnerId, revokedAt: null }),
    }));
    expect(prisma.courseFaq.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ creatorPathId: pathId, targetContentId: null, isPublished: true, hiddenAt: null }),
    }));
  });

  it('returns whole-Path and matching Content FAQs to an entitled learner', async () => {
    const { controller, prisma } = createController();
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      pathId,
      userId: learnerId,
      pathRevision: pinnedRevision,
      manifest: { entries: [
        { contentId, learnedCourseVersionId: contentVersionId },
        { contentId: otherContentId, learnedCourseVersionId: '99999999-9999-4999-8999-999999999999' },
      ] },
    });
    const pathwide = faqRow();
    const matching = faqRow({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', targetContentId: contentId });
    // Prisma applies the OR filter in the database; the mock returns matching rows only.
    prisma.courseFaq.findMany.mockResolvedValue([pathwide, matching]);
    const req = createRequest({
      method: 'GET',
      userId: learnerId,
      userRole: 'STUDENT',
      query: { contentId },
    });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response.data.map((faq: { id: string }) => faq.id)).toEqual([pathwide.id, matching.id]);
    expect(response.data[0]).toMatchObject({ targetContentId: null });
    expect(response.data[1]).toMatchObject({ targetContentId: contentId });
    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: learnerId, revokedAt: null, OR: [{ courseId: contentId, courseVersionId: contentVersionId }] }),
    }));
    expect(prisma.courseFaq.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ creatorPathId: pathId, OR: [{ targetContentId: null }, { targetContentId: contentId }] }),
    }));
  });

  it('requires the requested Content to have an active matching enrollment', async () => {
    const { controller, prisma } = createController();
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      pathId,
      userId: learnerId,
      pathRevision: pinnedRevision,
      manifest: { entries: [
        { contentId, learnedCourseVersionId: contentVersionId },
        { contentId: otherContentId, learnedCourseVersionId: '99999999-9999-4999-8999-999999999999' },
      ] },
    });
    prisma.enrollment.findFirst.mockResolvedValue(null);
    const req = createRequest({ method: 'GET', userId: learnerId, userRole: 'STUDENT', query: { contentId } });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(403);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ OR: [{ courseId: contentId, courseVersionId: contentVersionId }] }),
    }));
    expect(prisma.courseFaq.findMany).not.toHaveBeenCalled();
  });

  it('rejects a malformed learner Content query before reading FAQs', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({ method: 'GET', userId: learnerId, userRole: 'STUDENT', query: { contentId: 'not-a-uuid' } });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(400);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).not.toHaveBeenCalled();
    expect(prisma.courseFaq.findMany).not.toHaveBeenCalled();
  });

  it('shows published Path FAQs from newer revisions to a learner pinned to an older revision', async () => {
    const { controller, prisma } = createController();
    const faqFromNewerRevision = faqRow({ creatorPathRevision: 3 });
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      pathId,
      userId: learnerId,
      pathRevision: 2,
      manifest: { entries: [{ contentId: '66666666-6666-4666-8666-666666666666', learnedCourseVersionId: '77777777-7777-4777-8777-777777777777' }] },
    });
    prisma.courseFaq.findMany.mockResolvedValue([faqFromNewerRevision]);
    const req = createRequest({
      method: 'GET',
      userId: learnerId,
      userRole: 'STUDENT',
      query: { creatorPathRevision: '2' },
    });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: [{ creatorPathId: pathId, creatorPathRevision: 3 }] });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: learnerId, pathId, pathRevision: 2 },
    }));
    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: learnerId, revokedAt: null }),
    }));
    expect(prisma.courseFaq.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { creatorPathId: pathId, isPublished: true, hiddenAt: null, targetContentId: null },
    }));
  });

  it('does not expose a Path FAQ to a learner without a matching enrollment manifest', async () => {
    const { controller, prisma } = createController();
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue(null);
    const req = createRequest({
      method: 'GET',
      userId: learnerId,
      userRole: 'STUDENT',
      query: { creatorPathRevision: String(pinnedRevision) },
    });

    const response = await (controller as any).listCreatorPathFaqs(req);

    expect(req.responseStatusCode).toBe(403);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: learnerId, pathId, pathRevision: pinnedRevision },
    }));
    expect(prisma.courseFaq.findMany).not.toHaveBeenCalled();
  });

  it('creates a draft FAQ bound to the owning Creator Path revision', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        question: 'How does this Path work?',
        answer: 'Follow the published Path steps.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(201);
    expect(response).toMatchObject({
      success: true,
      data: { creatorPathId: pathId, creatorPathRevision: pinnedRevision, isPublished: false },
    });
    expect(prisma.courseFaq.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      creatorPathId: pathId,
      creatorPathRevision: pinnedRevision,
      courseId: null,
      courseVersionId: null,
    }) });
  });

  it('creates a Content-targeted FAQ only for Content in the current published Path manifest', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        targetContentId: contentId,
        question: 'How does this Content work?',
        answer: 'Follow the steps inside this Content.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(201);
    expect(response.data).toMatchObject({ targetContentId: contentId });
    expect(prisma.courseFaq.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      targetContentId: contentId,
      courseId: null,
      courseVersionId: null,
    }) });
  });

  it('rejects a new Content target outside the current published Path manifest', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        targetContentId: otherContentId,
        question: 'How does this Content work?',
        answer: 'Follow the steps inside this Content.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(400);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('rejects reusing a create command with a different FAQ target', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({ createdById: creatorId, isPublished: false }));
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        targetContentId: contentId,
        question: 'How does this Path work?',
        answer: 'Follow the published Path steps.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('replays the same create command without creating a second Path FAQ', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({
      createdById: creatorId,
      isPublished: false,
      question: 'How does this Path work?',
      answer: 'Follow the published Path steps.',
    }));
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        question: 'How does this Path work?',
        answer: 'Follow the published Path steps.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: { id: faqId, creatorPathId: pathId, creatorPathRevision: pinnedRevision } });
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('can draft a FAQ for an older pinned revision when its source discussion belongs to that revision', async () => {
    const { controller, prisma } = createController();
    const sourceQuestionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const sourceAnswerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    prisma.answer.findFirst.mockResolvedValue({
      id: sourceAnswerId,
      questionId: sourceQuestionId,
      question: { creatorPathRevision: 6 },
    });
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: 6,
        question: 'How did the older Path revision work?',
        answer: 'Follow the steps in that pinned revision.',
        sourceQuestionId,
        sourceAnswerId,
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(201);
    expect(response).toMatchObject({ success: true, data: { creatorPathId: pathId, creatorPathRevision: 6, isPublished: false } });
    expect(prisma.answer.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ question: expect.objectContaining({ creatorPathId: pathId, creatorPathRevision: 6 }) }),
    }));
    expect(prisma.courseFaq.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      creatorPathId: pathId,
      creatorPathRevision: 6,
      sourceQuestionId,
      sourceAnswerId,
    }) });
  });

  it('does not let a hidden or cross-Path source discussion become a Path FAQ', async () => {
    const { controller, prisma } = createController();
    const sourceQuestionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const sourceAnswerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    prisma.answer.findFirst.mockResolvedValue(null);
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        question: 'How does this Path work?',
        answer: 'Follow the published Path steps.',
        sourceQuestionId,
        sourceAnswerId,
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.answer.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: sourceAnswerId,
        questionId: sourceQuestionId,
        isOfficialAnswer: true,
        isHidden: false,
        deletedAt: null,
        question: { creatorPathId: pathId, creatorPathRevision: pinnedRevision, visibility: 'COURSE', isHidden: false, deletedAt: null },
      }),
    }));
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('requires an active Creator credential before creating a Path FAQ', async () => {
    const { controller, prisma } = createController();
    authClient.checkCreatorMutationEligibility.mockResolvedValue({ allowed: false, statusCode: 403, message: 'Creator credential is not active' });
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        question: 'How does this Path work?',
        answer: 'Follow the published Path steps.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(403);
    expect(response).toMatchObject({ success: false, data: null });
    expect(courseClient.getCreatorPathPurchaseManifest).not.toHaveBeenCalled();
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('rejects a Creator who does not own the Path before writing an FAQ', async () => {
    const { controller, prisma } = createController();
    courseClient.getCreatorPathOwnerMetadata.mockResolvedValue(null);
    const req = createRequest({
      method: 'POST',
      userId: 'other-creator',
      userRole: 'CREATOR',
      body: {
        commandId,
        creatorPathRevision: pinnedRevision,
        question: 'How does this Path work?',
        answer: 'Follow the published Path steps.',
      },
    });

    const response = await (controller as any).createCreatorPathFaq(req);

    expect(req.responseStatusCode).toBeGreaterThanOrEqual(400);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('preserves the revision conflict when an FAQ update loses its compare-and-swap', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow());
    prisma.courseFaq.updateMany.mockResolvedValue({ count: 0 });
    const req = createRequest({
      method: 'PUT',
      userId: creatorId,
      userRole: 'CREATOR',
      params: { pathId, faqId },
      body: {
        expectedRevision: 0,
        question: 'Updated Path question?',
        answer: 'Updated Path answer.',
        displayOrder: 1,
        isPublished: true,
      },
    });

    const response = await (controller as any).updateCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(409);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaq.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: faqId, creatorPathId: pathId, revision: 0 },
    }));
  });

  it('publishes an FAQ update with compare-and-swap on its editor revision', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({ isPublished: false, revision: 0 }));
    prisma.courseFaq.updateMany.mockResolvedValue({ count: 1 });
    prisma.courseFaq.findUniqueOrThrow.mockResolvedValue(faqRow({
      question: 'Updated Path question?',
      answer: 'Updated Path answer.',
      displayOrder: 1,
      isPublished: true,
      revision: 1,
    }));
    const req = createRequest({
      method: 'PUT',
      userId: creatorId,
      userRole: 'CREATOR',
      params: { pathId, faqId },
      body: {
        expectedRevision: 0,
        question: 'Updated Path question?',
        answer: 'Updated Path answer.',
        displayOrder: 1,
        isPublished: true,
      },
    });

    const response = await (controller as any).updateCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: {
      id: faqId,
      creatorPathId: pathId,
      creatorPathRevision: pinnedRevision,
      question: 'Updated Path question?',
      isPublished: true,
      revision: 1,
    } });
    expect(prisma.courseFaq.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: faqId, creatorPathId: pathId, revision: 0 },
      data: expect.objectContaining({ isPublished: true, revision: { increment: 1 } }),
    }));
  });

  it('preserves an existing Content target when an update omits targetContentId', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({ targetContentId: otherContentId, isPublished: false }));
    prisma.courseFaq.updateMany.mockResolvedValue({ count: 1 });
    prisma.courseFaq.findUniqueOrThrow.mockResolvedValue(faqRow({ targetContentId: otherContentId }));
    const req = createRequest({
      method: 'PUT',
      userId: creatorId,
      userRole: 'CREATOR',
      params: { pathId, faqId },
      body: {
        expectedRevision: 0,
        question: 'Updated Path question?',
        answer: 'Updated Path answer.',
        displayOrder: 1,
        isPublished: false,
      },
    });

    const response = await (controller as any).updateCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response.data).toMatchObject({ targetContentId: otherContentId });
    expect(prisma.courseFaq.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ targetContentId: otherContentId }),
    }));
    expect(courseClient.getCreatorPathPurchaseManifest).not.toHaveBeenCalled();
  });

  it('rejects changing an FAQ to a Content outside the current published Path manifest', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({ targetContentId: null }));
    const req = createRequest({
      method: 'PUT',
      userId: creatorId,
      userRole: 'CREATOR',
      params: { pathId, faqId },
      body: {
        expectedRevision: 0,
        targetContentId: otherContentId,
        question: 'Updated Path question?',
        answer: 'Updated Path answer.',
        displayOrder: 1,
        isPublished: false,
      },
    });

    const response = await (controller as any).updateCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(400);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaq.updateMany).not.toHaveBeenCalled();
  });

  it('accepts a report for a live Path FAQ when the learner has an active enrollment in another Path revision', async () => {
    const { controller, prisma } = createController();
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      pathId,
      userId: learnerId,
      pathRevision: 2,
      manifest: { entries: [{ contentId: '66666666-6666-4666-8666-666666666666', learnedCourseVersionId: '77777777-7777-4777-8777-777777777777' }] },
    });
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({ creatorPathRevision: 3, targetContentId: contentId }));
    const req = createRequest({
      method: 'POST',
      userId: learnerId,
      userRole: 'STUDENT',
      params: { pathId, faqId },
      body: { reason: 'The answer is unclear.', idempotencyKey: '99999999-9999-4999-8999-999999999999' },
    });

    const response = await (controller as any).reportCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: { status: 'OPEN' } });
    expect(prisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: learnerId, pathId },
    }));
    expect(prisma.courseFaqReport.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { faqId_reporterId: { faqId, reporterId: learnerId } },
      create: expect.objectContaining({ faqId, reporterId: learnerId }),
    }));
    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: learnerId, revokedAt: null, OR: [{ courseId: contentId, courseVersionId: contentVersionId }] }),
    }));
  });

  it('rejects reporting a Content FAQ outside the learner pinned Path manifest', async () => {
    const { controller, prisma } = createController();
    prisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      pathId,
      userId: learnerId,
      pathRevision: pinnedRevision,
      manifest: { entries: [{ contentId, learnedCourseVersionId: contentVersionId }] },
    });
    prisma.courseFaq.findUnique.mockResolvedValue(faqRow({ targetContentId: otherContentId }));
    const req = createRequest({
      method: 'POST',
      userId: learnerId,
      userRole: 'STUDENT',
      params: { pathId, faqId },
      body: { reason: 'The answer is unclear.', idempotencyKey: '99999999-9999-4999-8999-999999999999' },
    });

    const response = await (controller as any).reportCreatorPathFaq(req);

    expect(req.responseStatusCode).toBe(403);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaqReport.upsert).not.toHaveBeenCalled();
  });

  it('does not serve preserved legacy Course FAQ rows through the removed course endpoint', async () => {
    const { controller, prisma } = createController();
    prisma.courseFaq.findMany.mockResolvedValue([faqRow({ courseId: 'legacy-content', courseVersionId: 'legacy-version', creatorPathId: null, creatorPathRevision: null })]);
    const req = createRequest({
      method: 'GET',
      userId: learnerId,
      userRole: 'STUDENT',
      params: { courseId: 'legacy-content' },
    });

    const response = await (controller as any).listCourseFaqs(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({ success: true, data: [] });
    expect(prisma.courseFaq.findMany).not.toHaveBeenCalled();
  });

  it('rejects creating a legacy course FAQ after FAQ ownership moved to Creator Paths', async () => {
    const { controller, prisma } = createController();
    const req = createRequest({
      method: 'POST',
      userId: creatorId,
      userRole: 'CREATOR',
      params: { courseId: 'legacy-content' },
      body: {
        commandId,
        courseVersionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        question: 'How does this Content work?',
        answer: 'Use the course FAQ route.',
      },
    });

    const response = await (controller as any).createCourseFaq(req);

    expect(req.responseStatusCode).toBeGreaterThanOrEqual(400);
    expect(response).toMatchObject({ success: false, data: null });
    expect(prisma.courseFaq.create).not.toHaveBeenCalled();
  });
});
