import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LearningController } from '../../src/learning/learning.controller.js';

const courseClientMock = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getLessonById: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

const outboxMock = vi.hoisted(() => ({
  enqueueQaQuestionCreatedOutbox: vi.fn(),
  enqueueQaAnswerCreatedOutbox: vi.fn(),
}));

vi.mock('../../src/lib/course-client.js', () => courseClientMock);
vi.mock('../../src/lib/outbox.js', () => outboxMock);

describe('LearningController Certificate & Invariant Evaluation (TDD / ARC-115)', () => {
  let controller: LearningController;
  let mockPrisma: any;
  let completionService: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      lessonProgress: {
        count: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
      },
      certificate: {
        findUnique: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn(),
      },
      completionDecision: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      lessonResumeState: { findMany: vi.fn().mockResolvedValue([]) },
      lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      enrollment: {
        findUnique: vi.fn(),
      },
      question: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      answer: { create: vi.fn() },
      $transaction: vi.fn((cb) => cb(mockPrisma)),
    };

    mockPrisma.lessonProgress.findMany.mockResolvedValue([]);

    completionService = { reconcileEnrollment: vi.fn() };
    outboxMock.enqueueQaQuestionCreatedOutbox.mockResolvedValue({ id: 'outbox-question', created: true });
    outboxMock.enqueueQaAnswerCreatedOutbox.mockResolvedValue({ id: 'outbox-answer', created: true });
    controller = new LearningController(mockPrisma, completionService);
  });

  it('returns the canonical certificate when CompletionDecision is completed', async () => {
    completionService.reconcileEnrollment.mockResolvedValue({
      decision: {
        outcome: 'COMPLETED',
        evidenceSummary: { completedLessonKeys: Array.from({ length: 10 }, (_, index) => `lesson:${index}`) },
      },
      certificate: { id: 'cert-1', certificateNumber: 'CERT-2026-TEST', status: 'ISSUED' },
    });

    const result = await (controller as any).issueCertificateIfEligible({
      userId: 'user-1',
      courseId: 'course-1',
      enrollmentId: 'enr-1',
      totalLessons: 10,
      courseVersionId: 'version-1',
    });

    expect(result.issued).toBe(true);
    expect(result.reason).toBe('COMPLETED');
    expect(completionService.reconcileEnrollment).toHaveBeenCalledWith('enr-1');
  });

  it('does not issue a certificate when canonical requirements are missing', async () => {
    completionService.reconcileEnrollment.mockResolvedValue({
      decision: {
        outcome: 'INELIGIBLE',
        evidenceSummary: { completedLessonKeys: ['lesson:1'] },
      },
      certificate: null,
    });
    const result = await (controller as any).issueCertificateIfEligible({
      userId: 'user-1',
      courseId: 'course-1',
      enrollmentId: 'enr-1',
      totalLessons: 10,
      courseVersionId: 'version-1',
    });

    expect(result.issued).toBe(false);
    expect(result.reason).toBe('MISSING_REQUIREMENTS');
  });

  it('denies a paid course before requesting its curriculum when the learner is not enrolled', async () => {
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED',
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-entitlement' },
      params: { courseId: 'course-1' },
      query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-entitlement' });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
    expect(mockPrisma.lessonProgress.findMany).not.toHaveBeenCalled();
  });

  it('returns curriculum for an enrolled learner', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 0, instructorId: 'instructor-1', status: 'PUBLISHED',
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, title: 'Course 1', description: null,
      completionPolicy: { requiredLessonKeys: [], requiredAssessmentKeys: [] }, sections: [],
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-enrolled' },
      params: { courseId: 'course-1' },
      query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { enrolled: true, chapters: [] } });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1');
  });

  it('derives support command actor from the trusted request context', async () => {
    const internal = vi.spyOn(controller, 'internalReconcileEnrollment').mockResolvedValue({ success: true } as never);
    const request = {
      headers: { 'x-trace-id': 'trace-support' }, params: {}, query: {}, method: 'POST', url: '/api/admin/support/reconcile-enrollment',
      userId: 'admin-from-gateway',
      body: { actorId: 'attacker-controlled', userId: 'learner-1', courseId: 'course-1' },
    } as any;

    await controller.adminReconcileEnrollment(request);

    expect(internal).toHaveBeenCalledWith(expect.objectContaining({
      body: expect.objectContaining({ actorId: 'admin-from-gateway' }),
    }));
  });

  it('creates a question and its instructor notification fact in one transaction', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    mockPrisma.question.create.mockResolvedValue({
      id: 'question-1', title: 'Cần giải thích', createdAt: new Date('2026-08-20T00:00:00.000Z'),
    });

    const response = await controller.createQuestion({
      headers: { 'x-trace-id': 'trace-question' }, params: { courseId: 'course-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
      body: { title: 'Cần giải thích', content: 'Nội dung câu hỏi' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(outboxMock.enqueueQaQuestionCreatedOutbox).toHaveBeenCalledWith(mockPrisma, expect.objectContaining({
      question_id: 'question-1', recipient_user_id: 'instructor-1', course_version_id: 'version-1',
    }), 'trace-question');
  });

  it('rejects question creation if specified lessonId does not belong to the pinned course version', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1',
      courseId: 'course-1',
      sections: [
        {
          id: 'sec-1',
          lessons: [{ id: 'lesson-1', stableLessonKey: 'lesson:lesson-1' }],
        },
      ],
    });

    const response = await controller.createQuestion({
      headers: { 'x-trace-id': 'trace-qa-err' }, params: { courseId: 'course-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
      body: { title: 'Hỏi bài không thuộc khoá', content: 'Nội dung câu hỏi', lessonId: 'lesson-unrelated' },
    });

    expect(response).toMatchObject({ success: false, code: 400 });
  });

  it('notifies the question owner only when the instructor answers', async () => {
    mockPrisma.question.findUnique.mockResolvedValue({
      id: 'question-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    mockPrisma.answer.create.mockResolvedValue({
      id: 'answer-1', createdAt: new Date('2026-08-20T00:01:00.000Z'),
    });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-answer' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'instructor-1', userRole: 'INSTRUCTOR' }, body: { content: 'Câu trả lời' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).toHaveBeenCalledWith(mockPrisma, expect.objectContaining({
      answer_id: 'answer-1', question_id: 'question-1', recipient_user_id: 'learner-1', lesson_id: 'lesson-1',
    }), 'trace-answer');
  });
});
