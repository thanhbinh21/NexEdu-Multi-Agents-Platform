import { beforeEach, describe, expect, it, vi } from 'vitest';

const courseClient = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getCourseVersionById: vi.fn(),
  getCreatorPathQaContext: vi.fn(),
}));
const outbox = vi.hoisted(() => ({
  enqueueQaFollowUpCreatedOutbox: vi.fn(),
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
vi.mock('../../infrastructure/messaging/outbox.js', () => ({
  enqueueCertificateIssuedOutbox: vi.fn(),
  enqueueQaAnswerCreatedOutbox: vi.fn(),
  enqueueQaFollowUpCreatedOutbox: outbox.enqueueQaFollowUpCreatedOutbox,
  enqueueQaQuestionCreatedOutbox: vi.fn(),
}));

import { LearningController } from './learning.controller.js';

const learnerId = 'student-1';
const creatorId = 'creator-1';
const courseId = 'course-1';
const courseVersionId = 'version-1';

describe('LearningController manual Q&A lifecycle transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCourseById.mockResolvedValue({ id: courseId, instructorId: creatorId });
  });

  it('rejects a learner author reopening a resolved question without writes or outbox events', async () => {
    const question = {
      id: 'question-1',
      userId: learnerId,
      courseId,
      courseVersionId,
      creatorPathId: null,
      creatorPathRevision: null,
      visibility: 'COURSE',
      deletedAt: null,
      isHidden: false,
      lockedAt: null,
      state: 'RESOLVED',
    };
    const transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      question: {
        findFirst: vi.fn().mockResolvedValue(question),
        update: vi.fn().mockResolvedValue({ ...question, state: 'FOLLOW_UP', updatedAt: new Date() }),
      },
      qaQuestionActivity: { create: vi.fn().mockResolvedValue({ id: 'activity-1', createdAt: new Date() }) },
      creatorQuestionRead: { updateMany: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
      enrollment: {
        findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId, revokedAt: null }),
      },
    };
    const controller = new LearningController(prisma as never, {} as never);
    vi.spyOn(controller as any, 'resolveQaPolicy').mockResolvedValue({
      effectiveQaEnabled: true,
      canManage: false,
      pathContext: null,
      version: null,
      configurationRevision: 1,
    });
    const req = {
      headers: { 'x-trace-id': 'qa-state-test' },
      params: { questionId: question.id },
      body: { state: 'FOLLOW_UP' },
      user: { userId: learnerId, userRole: 'STUDENT' },
    } as any;

    const response = await controller.changeQuestionState(req);

    expect(req.responseStatusCode).toBe(403);
    expect(response).toMatchObject({ success: false, code: 403, data: null });
    expect(transaction.question.update).not.toHaveBeenCalled();
    expect(transaction.qaQuestionActivity.create).not.toHaveBeenCalled();
    expect(transaction.creatorQuestionRead.updateMany).not.toHaveBeenCalled();
    expect(outbox.enqueueQaFollowUpCreatedOutbox).not.toHaveBeenCalled();
  });
});
