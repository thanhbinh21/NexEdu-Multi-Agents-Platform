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
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      completionDecision: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      lessonResumeState: { findMany: vi.fn().mockResolvedValue([]) },
      lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      enrollment: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      supportActionAudit: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      question: {
        create: vi.fn(),
        findFirst: vi.fn(),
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

  it('denies the learning player when the enrollment entitlement was revoked', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: new Date('2026-08-29T00:00:00.000Z'),
    });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED',
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-revoked' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-revoked' });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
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

  it('returns completed evidence even when no resume heartbeat exists', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    mockPrisma.lessonResumeState.findMany.mockResolvedValue([]);
    mockPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      {
        lessonVersionId: 'lesson-version-1',
        stableLessonKey: 'lesson:lesson-1',
        completedAt: new Date('2026-08-20T00:00:00.000Z'),
      },
    ]);
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, title: 'Course 1', description: null,
      completionPolicy: { requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] },
      sections: [{
        id: 'section-version-1', stableSectionKey: 'section:1', title: 'Section 1', order: 1,
        lessons: [{
          id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'Lesson 1', order: 1,
          type: 'ARTICLE', videoSource: null, mediaAssetId: null, videoUrl: null, content: 'Read', duration: 1,
          isRequired: true, isFree: true, completionRule: { type: 'ACKNOWLEDGE' },
        }],
      }],
    });

    const response = await controller.getCourseProgress({
      headers: { 'x-trace-id': 'trace-progress-evidence' },
      params: { courseId: 'course-1' },
      query: {}, method: 'GET', url: '/api/courses/course-1/progress',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(response.data.lessons).toEqual([
      expect.objectContaining({
        lessonId: 'lesson-1',
        lessonVersionId: 'lesson-version-1',
        stableLessonKey: 'lesson:lesson-1',
        isCompleted: true,
        lastWatched: 0,
        source: 'VERSIONED_EVIDENCE',
      }),
    ]);
  });

  it('does not count evidence from another course version in the current progress view', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-2' });
    mockPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      { lessonVersionId: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', completedAt: new Date('2026-08-20T00:00:00.000Z') },
      { lessonVersionId: 'lesson-version-2', stableLessonKey: 'lesson:lesson-1', completedAt: new Date('2026-08-21T00:00:00.000Z') },
    ]);
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-2', courseId: 'course-1', versionNumber: 2, title: 'Course 1 v2', description: null,
      completionPolicy: { requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] },
      sections: [{
        id: 'section-version-2', stableSectionKey: 'section:2', title: 'Section 2', order: 1,
        lessons: [{
          id: 'lesson-version-2', stableLessonKey: 'lesson:lesson-1', title: 'Lesson 1', order: 1,
          type: 'ARTICLE', videoSource: null, mediaAssetId: null, videoUrl: null, content: 'Read', duration: 1,
          isRequired: true, isFree: true, completionRule: { type: 'ACKNOWLEDGE' },
        }],
      }],
    });

    const response = await controller.getCourseProgress({
      headers: { 'x-trace-id': 'trace-version-filter' },
      params: { courseId: 'course-1' }, query: {}, method: 'GET', url: '/api/courses/course-1/progress',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response.data.lessons).toHaveLength(1);
    expect(response.data.lessons[0]).toMatchObject({ lessonVersionId: 'lesson-version-2', isCompleted: true });
  });

  it('returns complete ApiResponse envelopes from internal completion endpoints', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    mockPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      { lessonVersionId: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' },
      { lessonVersionId: 'old-lesson-version', stableLessonKey: 'lesson:lesson-1' },
    ]);
    mockPrisma.completionDecision.findFirst.mockResolvedValue({ outcome: 'COMPLETED' });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1,
      completionPolicy: { requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] },
      sections: [{ lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' }] }],
    });

    const enrollmentResponse = await controller.internalCheckEnrollment({
      headers: { 'x-trace-id': 'trace-internal-enrollment' }, query: { userId: 'learner-1', courseId: 'course-1' },
      params: {}, method: 'GET', url: '/internal/enrollment/check',
    });
    const completionResponse = await controller.internalGetCourseCompletion({
      headers: { 'x-trace-id': 'trace-internal-completion' }, query: { userId: 'learner-1' },
      params: { courseId: 'course-1' }, method: 'GET', url: '/internal/courses/course-1/completion',
    });

    expect(enrollmentResponse).toMatchObject({ success: true, code: 200, message: expect.any(String), data: { enrolled: true }, trace_id: 'trace-internal-enrollment' });
    expect(completionResponse).toMatchObject({
      success: true, code: 200, message: expect.any(String), trace_id: 'trace-internal-completion',
      data: { enrolled: true, totalLessons: 1, completedLessons: 1, progressPercent: 100, completed: true },
    });
  });

  it('does not report a revoked enrollment as active or completed', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-revoked',
      courseVersionId: 'version-1',
      revokedAt: new Date('2026-08-29T00:00:00.000Z'),
    });
    mockPrisma.completionDecision.findFirst.mockResolvedValue({ outcome: 'COMPLETED' });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1',
      courseId: 'course-1',
      versionNumber: 1,
      completionPolicy: { requiredLessonKeys: [], requiredAssessmentKeys: [] },
      sections: [],
    });

    const response = await controller.internalGetCourseCompletion({
      headers: { 'x-trace-id': 'trace-revoked-completion' },
      query: { userId: 'learner-1' },
      params: { courseId: 'course-1' },
      method: 'GET',
      url: '/internal/courses/course-1/completion',
    });

    expect(response).toMatchObject({
      success: true,
      code: 200,
      trace_id: 'trace-revoked-completion',
      data: { enrolled: false, accessStatus: 'REVOKED', completed: false },
    });
  });

  it('exposes legacy progress as an explicitly labelled transition view for unpinned enrollments', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-legacy', courseVersionId: null });
    mockPrisma.lessonResumeState.findMany.mockResolvedValue([]);
    mockPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([]);
    mockPrisma.lessonProgress.findMany.mockResolvedValue([
      {
        lessonId: 'legacy-lesson-1',
        isCompleted: true,
        lastWatched: 42,
        updatedAt: new Date('2026-08-21T00:00:00.000Z'),
      },
    ]);

    const response = await controller.getCourseProgress({
      headers: { 'x-trace-id': 'trace-progress-legacy' },
      params: { courseId: 'course-1' },
      query: {}, method: 'GET', url: '/api/courses/course-1/progress',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response.data.lessons).toEqual([
      expect.objectContaining({
        lessonId: 'legacy-lesson-1',
        isCompleted: true,
        lastWatched: 42,
        source: 'LEGACY',
      }),
    ]);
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

  it('revokes enrollment through an audited, idempotent Admin command', async () => {
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1',
      userId: 'learner-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      revokedAt: null,
      revocationReason: null,
    });

    const result = await controller.adminRevokeEnrollment({
      headers: { 'x-trace-id': 'trace-revoke' }, params: {}, query: {}, method: 'POST', url: '/api/admin/support/revoke-enrollment',
      userId: 'admin-1',
      body: { userId: 'learner-1', courseId: 'course-1', reason: 'Access recovery fixture', idempotencyKey: 'revoke:key-1' },
    } as any);

    expect(result).toMatchObject({ success: true, code: 200, data: { outcome: 'REVOKED', enrollmentId: 'enrollment-1' } });
    expect(mockPrisma.enrollment.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'enrollment-1' },
      data: expect.objectContaining({ revocationReason: 'Access recovery fixture' }),
    }));
    expect(mockPrisma.supportActionAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ actorId: 'admin-1', action: 'REVOKE_ENROLLMENT', idempotencyKey: 'revoke:key-1' }),
    }));
    expect(mockPrisma.certificate.updateMany).toHaveBeenCalledWith({
      where: { enrollmentId: 'enrollment-1', status: 'ISSUED' },
      data: expect.objectContaining({ status: 'REVOKED', revokeReason: 'Access recovery fixture' }),
    });
  });

  it('replays a prior revoke command without updating enrollment again', async () => {
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue({ result: { enrollmentId: 'enrollment-1', outcome: 'REVOKED' } });

    const result = await controller.adminRevokeEnrollment({
      headers: { 'x-trace-id': 'trace-revoke-replay' }, params: {}, query: {}, method: 'POST', url: '/api/admin/support/revoke-enrollment',
      userId: 'admin-1',
      body: { userId: 'learner-1', courseId: 'course-1', reason: 'Access recovery fixture', idempotencyKey: 'revoke:key-1' },
    } as any);

    expect(result).toMatchObject({ success: true, code: 200, data: { enrollmentId: 'enrollment-1', outcome: 'REVOKED' } });
    expect(mockPrisma.enrollment.update).not.toHaveBeenCalled();
    expect(mockPrisma.supportActionAudit.create).not.toHaveBeenCalled();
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
    mockPrisma.question.findFirst.mockResolvedValue({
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
