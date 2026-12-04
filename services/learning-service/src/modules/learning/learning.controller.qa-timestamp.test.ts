import { describe, expect, it, vi } from 'vitest';
import { LearningController } from './learning.controller.js';

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCourseById: vi.fn().mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' }),
  getCourseVersionById: vi.fn(), getCreatorPathQaContext: vi.fn(),
  getLessonById: vi.fn(), getCreatorPathPurchaseManifest: vi.fn(),
  getCreatorContentCatalog: vi.fn(), getCreatorCourseCatalog: vi.fn(),
}));
vi.mock('../../infrastructure/messaging/outbox.js', () => ({
  enqueueCertificateIssuedOutbox: vi.fn(), enqueueQaAnswerCreatedOutbox: vi.fn(),
  enqueueQaFollowUpCreatedOutbox: vi.fn(), enqueueQaQuestionCreatedOutbox: vi.fn(),
}));

describe('Question video timestamps', () => {
  it.each([
    { duration: 0, timestamp: 150, type: 'VIDEO', code: 201 },
    { duration: 180, timestamp: 150, type: 'VIDEO', code: 201 },
    { duration: 150, timestamp: 150, type: 'VIDEO', code: 201 },
    { duration: 149, timestamp: 150, type: 'VIDEO', code: 400 },
    { duration: 0, timestamp: 0, type: 'VIDEO', code: 201 },
    { duration: 0, timestamp: undefined, type: 'VIDEO', code: 201 },
    { duration: 0, timestamp: -1, type: 'VIDEO', code: 400 },
    { duration: 0, timestamp: 1.5, type: 'VIDEO', code: 400 },
    { duration: 0, timestamp: 2147483648, type: 'VIDEO', code: 400 },
    { duration: 0, timestamp: 150, type: 'ARTICLE', code: 400 },
    { duration: -1, timestamp: 150, type: 'VIDEO', code: 400 },
  ])('validates $type duration=$duration timestamp=$timestamp', async ({ duration, timestamp, type, code }) => {
    const courseVersionId = '11111111-1111-4111-8111-111111111111';
    const enrollment = { id: 'enrollment-1', courseVersionId, revokedAt: null };
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) },
      question: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }) => ({ id: 'question-1', ...data, createdAt: new Date() })),
      },
      qaQuestionActivity: { create: vi.fn() },
    };
    const prisma = { enrollment: tx.enrollment, $transaction: vi.fn(async (callback) => callback(tx)) };
    const controller = new LearningController(prisma as never, {} as never);
    vi.spyOn(controller as any, 'resolveQaRequestedContext').mockResolvedValue({
      courseId: 'course-1', courseVersionId, creatorPathId: null, creatorPathRevision: null,
    });
    vi.spyOn(controller as any, 'resolveQaPolicy').mockResolvedValue({
      effectiveQaEnabled: true, configurationRevision: 1,
      version: { sections: [{ lessons: [{ id: 'lesson-1', stableLessonKey: 'lesson:lesson-1', type, duration }] }] },
    });
    vi.spyOn(controller as any, 'presentQuestion').mockImplementation(async (question) => question);
    const response = await controller.createQuestion({
      params: { courseId: 'course-1' }, headers: {},
      user: { userId: 'learner-1', userRole: 'STUDENT' },
      body: { title: 'Video question', content: 'Please explain this part.', lessonId: 'lesson-1',
        idempotencyKey: '22222222-2222-4222-8222-222222222222', videoTimestampSeconds: timestamp },
    } as any);
    expect(response.code).toBe(code);
    if (code === 201) {
      expect(response.data).toMatchObject({ videoTimestampSeconds: timestamp ?? null });
    } else {
      expect(tx.question.create).not.toHaveBeenCalled();
    }
  });
});
