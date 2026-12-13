import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { LearningController } from '../../src/modules/learning/learning.controller.js';
import { CreatorLearnersController } from '../../src/modules/learning/creator-learners.controller.js';

const authClientMock = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  getUsersBatch: vi.fn().mockResolvedValue({}),
}));
const courseClientMock = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getLessonById: vi.fn(),
  getCourseVersionById: vi.fn(),
  getCreatorPathPurchaseManifest: vi.fn(),
  getCreatorPathOwnerMetadata: vi.fn(),
  getCreatorPathsMetadataBatch: vi.fn().mockResolvedValue({}),
  getCreatorContentCatalog: vi.fn(),
  getCreatorCourseCatalog: vi.fn(),
}));

const paymentClientMock = vi.hoisted(() => ({
  getPaymentEntitlementEvidence: vi.fn(),
}));

const outboxMock = vi.hoisted(() => ({
  enqueueQaQuestionCreatedOutbox: vi.fn(),
  enqueueQaAnswerCreatedOutbox: vi.fn(),
}));

const notificationClientMock = vi.hoisted(() => ({
  sendCreatorLearningReminder: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/course-client.js', () => courseClientMock);
vi.mock('../../src/infrastructure/clients/auth-client.js', () => authClientMock);
vi.mock('../../src/infrastructure/clients/payment-client.js', () => paymentClientMock);
vi.mock('../../src/infrastructure/messaging/outbox.js', () => outboxMock);
vi.mock('../../src/infrastructure/clients/notification-client.js', () => notificationClientMock);

describe('LearningController Certificate & Invariant Evaluation (TDD / ARC-115)', () => {
  let controller: LearningController;
  let mockPrisma: any;
  let completionService: any;

  beforeEach(() => {
    vi.clearAllMocks();
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-1', courseId: 'course-1', creatorContent: null, sections: [] });
    authClientMock.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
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
        findMany: vi.fn().mockResolvedValue([]),
      },
      lessonResumeState: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), upsert: vi.fn() },
      lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), create: vi.fn() },
      creatorPracticeSelfCheck: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn().mockResolvedValue({ selfChecked: true, solutionViewedAt: null, updatedAt: new Date('2026-01-01T00:00:00Z') }),
      },
      enrollmentEntitlementSource: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
      creatorPathEnrollmentManifest: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]), create: vi.fn() },
      creatorQuestionNote: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      learningJourneyEvent: { findMany: vi.fn().mockResolvedValue([]), upsert: vi.fn().mockResolvedValue({}) },
      enrollment: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      supportActionAudit: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      question: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
        groupBy: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      answer: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      qaQuestionActivity: {
        create: vi.fn().mockResolvedValue({ id: 'activity-1', createdAt: new Date('2026-10-03T10:00:00.000Z') }),
      },
      creatorQuestionRead: {
        upsert: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      $queryRaw: vi.fn(),
      $transaction: vi.fn((cb) => cb(mockPrisma)),
    };

    mockPrisma.lessonProgress.findMany.mockResolvedValue([]);

    completionService = { reconcileEnrollment: vi.fn() };
    outboxMock.enqueueQaQuestionCreatedOutbox.mockResolvedValue({ id: 'outbox-question', created: true });
    outboxMock.enqueueQaAnswerCreatedOutbox.mockResolvedValue({ id: 'outbox-answer', created: true });
    paymentClientMock.getPaymentEntitlementEvidence.mockReset();
    controller = new LearningController(mockPrisma, completionService);
  });

  it('persists player progress and completes video when a CourseVersion duration is missing', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null,
    });
    mockPrisma.lessonResumeState.findUnique.mockResolvedValue(null);
    mockPrisma.lessonResumeState.upsert.mockResolvedValue({
      id: 'resume-1', enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', positionSec: 5,
    });
    mockPrisma.lessonProgress.upsert.mockResolvedValue({ id: 'progress-1', lastWatched: 5 });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1,
      sections: [{ lessons: [{
        id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'Short video', order: 1,
        type: 'VIDEO', duration: 0, completionRule: { type: 'WATCH_THRESHOLD', thresholdPercent: 80 },
      }] }],
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', creatorResourceKind: 'CONTENT' });

    const invalidDuration = await controller.updateLessonProgress({
      headers: { 'x-trace-id': 'trace-video-invalid-duration' },
      params: { lessonId: 'lesson-1' },
      body: { courseId: 'course-1', lastWatched: 5, mediaDurationSec: 86_401 },
      query: {}, method: 'POST', url: '/api/lessons/lesson-1/progress',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(invalidDuration).toMatchObject({ success: false, code: 400, trace_id: 'trace-video-invalid-duration' });
    expect(mockPrisma.lessonResumeState.upsert).not.toHaveBeenCalled();

    const response = await controller.updateLessonProgress({
      headers: { 'x-trace-id': 'trace-video-progress' },
      params: { lessonId: 'lesson-1' },
      body: { courseId: 'course-1', lastWatched: 5, mediaDurationSec: 5 },
      query: {}, method: 'POST', url: '/api/lessons/lesson-1/progress',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-video-progress' });
    expect(mockPrisma.lessonResumeState.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ positionSec: 5 }),
    }));
    expect(mockPrisma.lessonProgress.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ lastWatched: 5 }),
    }));
    expect(mockPrisma.learningJourneyEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: 'enrollment-1:CREATOR_CONTENT_STARTED:version-1' },
      create: expect.objectContaining({ eventType: 'CREATOR_CONTENT_STARTED', entityId: 'course-1' }),
    }));

    mockPrisma.lessonResumeState.findUnique.mockResolvedValue({
      id: 'resume-1', enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', positionSec: 5,
    });
    mockPrisma.lessonCompletionEvidence.findUnique.mockResolvedValue(null);
    mockPrisma.lessonCompletionEvidence.create.mockResolvedValue({ id: 'evidence-1' });
    mockPrisma.$queryRaw.mockResolvedValue([]);
    completionService.reconcileEnrollment.mockResolvedValue({
      decision: { outcome: 'INELIGIBLE', evidenceSummary: { completedLessonKeys: ['lesson:lesson-1'] } },
      certificate: null,
    });

    const completion = await controller.completeLesson({
      headers: { 'x-trace-id': 'trace-video-complete' },
      params: { lessonId: 'lesson-1' },
      body: { courseId: 'course-1', mediaDurationSec: 5 },
      query: {}, method: 'POST', url: '/api/lessons/lesson-1/complete',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(completion).toMatchObject({ success: true, code: 200, trace_id: 'trace-video-complete' });
    expect(mockPrisma.lessonCompletionEvidence.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ evidenceSnapshot: { watchedSeconds: 5, totalDuration: 5 } }),
    }));
  });

  it('records a Content start event when completion happens without a prior progress heartbeat', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null,
    });
    mockPrisma.lessonResumeState.findUnique.mockResolvedValue(null);
    mockPrisma.lessonResumeState.upsert.mockResolvedValue({ id: 'resume-1' });
    mockPrisma.lessonCompletionEvidence.findUnique.mockResolvedValue(null);
    mockPrisma.lessonCompletionEvidence.create.mockResolvedValue({ id: 'evidence-1' });
    mockPrisma.lessonProgress.upsert.mockResolvedValue({ id: 'progress-1', isCompleted: true });
    mockPrisma.$queryRaw.mockResolvedValue([]);
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1',
      sections: [{ lessons: [{
        id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', isRequired: true,
        type: 'ARTICLE', duration: 1, completionRule: { type: 'ACKNOWLEDGE' },
      }] }],
    });
    completionService.reconcileEnrollment.mockResolvedValue({
      isContent: true,
      decision: { outcome: 'COMPLETED', evidenceSummary: { completedLessonKeys: ['lesson:lesson-1'] } },
      certificate: null,
    });

    const response = await controller.completeLesson({
      headers: { 'x-trace-id': 'trace-content-complete-without-progress' },
      params: { lessonId: 'lesson-1' }, body: { courseId: 'course-1', acknowledged: true },
      query: {}, method: 'POST', url: '/api/lessons/lesson-1/complete',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-content-complete-without-progress' });
    expect(response.data).toMatchObject({ courseCompleted: false, certificate: null });
    expect(mockPrisma.learningJourneyEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: 'enrollment-1:CREATOR_CONTENT_STARTED:version-1' },
      create: expect.objectContaining({ eventType: 'CREATOR_CONTENT_STARTED', entityId: 'course-1' }),
    }));
    expect(mockPrisma.learningJourneyEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: 'enrollment-1:CREATOR_CONTENT_COMPLETED:version-1' },
      create: expect.objectContaining({ eventType: 'CREATOR_CONTENT_COMPLETED', entityId: 'course-1' }),
    }));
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
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE',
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

  it('returns practice without the solution and keeps self-check state separate from lesson completion', async () => {
    const contentDocument = {
      title: 'Retry foundations', description: 'Read a bounded retry example.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:lesson-1', title: 'Retry safely', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Use a bounded retry.' } },
      practice: [{ key: 'practice-retry', title: 'Bounded retry', prompt: 'Choose a request retry limit.', successCriteria: ['Set a maximum attempt count'], starterMaterials: [], solution: 'Use a small fixed cap.', order: 0 }],
    };
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    mockPrisma.creatorPracticeSelfCheck.findMany.mockResolvedValue([{ lessonVersionId: 'lesson-version-1', practiceKey: 'practice-retry', selfChecked: true, solutionViewedAt: null }]);
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 0, totalLessons: 1, instructorId: 'creator-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE', activeVersionId: 'version-2',
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, title: contentDocument.title, description: contentDocument.description,
      completionPolicy: { requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] }, creatorContentDocument: contentDocument,
      sections: [{ id: 'section-1', stableSectionKey: 'section:one', title: 'Nội dung chính', order: 0, lessons: [{
        id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'Retry safely', order: 0, type: 'ARTICLE',
        videoSource: null, mediaAssetId: null, videoUrl: null, content: null, duration: 0, isRequired: true, isFree: true,
        completionRule: { type: 'ACKNOWLEDGE' },
      }] }],
    });

    const response = await controller.getLearnData({
      headers: {}, params: { courseId: 'course-1' }, query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    const practice = (response as any).data.course.creatorContentDocument.practice[0];
    expect(practice).toMatchObject({ key: 'practice-retry', selfChecked: true, solutionAvailable: true, solutionViewed: false });
    expect(practice).not.toHaveProperty('solution');
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1', { throwOnUnavailable: true });
    expect((response as any).data.completedLessons).toBe(0);
  });

  it('attaches the pinned imported Content practice to its target Course lesson without exposing the solution', async () => {
    const sourceContentDocument = {
      title: 'Source article', description: 'Pinned source document.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:source', title: 'Source lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Pinned source body.' } },
      practice: [{ key: 'source-check', title: 'Check', prompt: 'Question?', successCriteria: ['Answer'], starterMaterials: [], solution: 'Private answer', order: 0 }],
    };
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-imported', courseVersionId: 'course-version-pinned', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 0, totalLessons: 1, instructorId: 'creator-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE', activeVersionId: 'newer-version',
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'course-version-pinned', courseId: 'course-1', versionNumber: 3, title: 'Course', description: null,
      completionPolicy: { requiredLessonKeys: ['lesson:target'], requiredAssessmentKeys: [] }, creatorContentDocument: null,
      creatorComposition: { schemaVersion: 1, imports: [{
        sourceKind: 'CONTENT', sourceSkillId: 'content-1', sourceSkillTitle: 'Source article', sourceDraftRevision: 4,
        sourceVersionId: 'content-version-1', sourceVersionNumber: 1, sourceFingerprint: 'snapshot-fingerprint',
        sourceContentDocument, targetSectionKeys: ['section:one'], targetLessonKeys: ['lesson:target'],
      }] },
      sections: [{ id: 'section-1', stableSectionKey: 'section:one', title: 'Section', order: 0, lessons: [{
        id: 'target-lesson-version', stableLessonKey: 'lesson:target', title: 'Imported lesson', order: 0, type: 'ARTICLE',
        videoSource: null, mediaAssetId: null, videoUrl: null, content: 'Pinned source body.', duration: 0, isRequired: true, isFree: false,
        completionRule: { type: 'ACKNOWLEDGE' },
      }] }],
    });

    const response = await controller.getLearnData({
      headers: {}, params: { courseId: 'course-1' }, query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    const lesson = (response as any).data.chapters[0].lessons[0];
    expect(lesson.creatorContentDocument).toMatchObject({
      lesson: { stableLessonKey: 'lesson:target', title: 'Source lesson' },
      practice: [{ key: 'source-check', solutionAvailable: true, selfChecked: false, solutionViewed: false }],
    });
    expect(lesson.creatorContentDocument.practice[0]).not.toHaveProperty('solution');
    expect((response as any).data.course.creatorContentDocument).toBeNull();
  });

  it('allows self-check and solution lookup against the imported document in the pinned CourseVersion', async () => {
    const sourceContentDocument = {
      title: 'Source article', description: 'Pinned source document.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:source', title: 'Source lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Pinned source body.' } },
      practice: [{ key: 'source-check', title: 'Check', prompt: 'Question?', successCriteria: ['Answer'], starterMaterials: [], solution: 'Private answer', order: 0 }],
    };
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-imported', courseVersionId: 'course-version-pinned', revokedAt: null });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'course-version-pinned', courseId: 'course-1', creatorContentDocument: null,
      creatorComposition: { schemaVersion: 1, imports: [{
        sourceKind: 'CONTENT', sourceSkillId: 'content-1', sourceSkillTitle: 'Source article', sourceDraftRevision: 4,
        sourceVersionId: 'content-version-1', sourceVersionNumber: 1, sourceFingerprint: 'snapshot-fingerprint',
        sourceContentDocument, targetSectionKeys: ['section:one'], targetLessonKeys: ['lesson:target'],
      }] },
      sections: [{ lessons: [{ id: 'target-lesson-version', stableLessonKey: 'lesson:target' }] }],
    });
    const selfCheckReq = {
      headers: {}, params: { courseId: 'course-1', practiceKey: 'source-check' },
      body: { courseVersionId: 'course-version-pinned', lessonVersionId: 'target-lesson-version', selfChecked: true },
      query: {}, method: 'PUT', url: '/api/learn/course-1/practices/source-check/self-check', user: { userId: 'learner-1', userRole: 'STUDENT' },
    };
    const selfCheck = await controller.updateCreatorPracticeSelfCheck(selfCheckReq as any);
    expect(selfCheck).toMatchObject({ success: true, code: 200 });
    expect(mockPrisma.creatorPracticeSelfCheck.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { enrollmentId_lessonVersionId_practiceKey: { enrollmentId: 'enrollment-imported', lessonVersionId: 'target-lesson-version', practiceKey: 'source-check' } },
    }));

    const solution = await controller.getCreatorPracticeSolution({
      headers: {}, params: { courseId: 'course-1', practiceKey: 'source-check' },
      query: { courseVersionId: 'course-version-pinned', lessonVersionId: 'target-lesson-version' },
      method: 'GET', url: '/api/learn/course-1/practices/source-check/solution', user: { userId: 'learner-1', userRole: 'STUDENT' },
    } as any);
    expect(solution).toMatchObject({ success: true, code: 200, data: { solution: 'Private answer' } });
  });

  it('serves a practice solution only for the learner enrollment pinned to that Content version', async () => {
    const contentDocument = {
      title: 'Retry foundations', description: 'Read a bounded retry example.', priceVnd: 49000,
      lesson: { stableLessonKey: 'lesson:lesson-1', title: 'Retry safely', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Use a bounded retry.' } },
      practice: [{ key: 'practice-retry', title: 'Bounded retry', prompt: 'Choose a request retry limit.', successCriteria: ['Set a maximum attempt count'], starterMaterials: [], solution: 'Use a small fixed cap.', order: 0 }],
    };
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', creatorContentDocument: contentDocument,
      sections: [{ lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' }] }],
    });

    const response = await controller.getCreatorPracticeSolution({
      headers: {}, params: { courseId: 'course-1', practiceKey: 'practice-retry' }, query: { courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1' },
      method: 'GET', url: '/api/learn/course-1/practices/practice-retry/solution', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { solution: 'Use a small fixed cap.' } });
    expect(mockPrisma.creatorPracticeSelfCheck.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', practiceKey: 'practice-retry' }),
    }));
  });

  it('persists the learner self-check only for a practice in the pinned Content version', async () => {
    const contentDocument = {
      title: 'Retry foundations', description: 'Read a bounded retry example.', priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:lesson-1', title: 'Retry safely', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Use a bounded retry.' } },
      practice: [{ key: 'practice-retry', title: 'Bounded retry', prompt: 'Choose a request retry limit.', successCriteria: ['Set a maximum attempt count'], starterMaterials: [], solution: 'Use a small fixed cap.', order: 0 }],
    };
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', creatorContentDocument: contentDocument,
      sections: [{ lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' }] }],
    });

    const response = await controller.updateCreatorPracticeSelfCheck({
      headers: {}, params: { courseId: 'course-1', practiceKey: 'practice-retry' }, body: { courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1', selfChecked: true },
      query: {}, method: 'PUT', url: '/api/learn/course-1/practices/practice-retry/self-check', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { selfChecked: true, solutionViewed: false } });
    expect(mockPrisma.creatorPracticeSelfCheck.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: { enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', practiceKey: 'practice-retry', selfChecked: true },
      update: { selfChecked: true },
    }));
    expect(completionService.reconcileEnrollment).not.toHaveBeenCalled();
  });

  it('grants a paid path line with a null legacy order id and stores its pinned manifest atomically', async () => {
    const pathId = '11111111-1111-4111-8111-111111111111';
    const contentId = '22222222-2222-4222-8222-222222222222';
    const versionId = '33333333-3333-4333-8333-333333333333';
    const orderId = '44444444-4444-4444-8444-444444444444';
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: versionId, courseId: contentId, versionNumber: 1, status: 'PUBLISHED',
      creatorContentDocument: {
        title: 'HTTP', description: 'HTTP lesson.', priceVnd: 49_000,
        lesson: { stableLessonKey: 'lesson:http', title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Requests and responses.' } },
        practice: [],
      },
      sections: [],
    });
    mockPrisma.creatorPathEnrollmentManifest.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.create.mockResolvedValue({ id: 'enrollment-path-1', courseVersionId: versionId, orderId: null, revokedAt: null });

    const response = await controller.grantCreatorPathEntitlements({
      headers: {}, params: { pathId }, body: {
        requestKey: orderId, sourceOrderId: orderId, userId: 'learner-1', pathRevision: 3, pathFingerprint: 'path-fingerprint',
        entries: [{ lineId: contentId, contentId, courseVersionId: versionId }],
      }, query: {}, method: 'POST', url: `/internal/creator-paths/${pathId}/grants`,
    });

    expect(response).toMatchObject({ success: true, code: 201, data: { pathId, pathRevision: 3, entries: [{ contentId, accessAtPurchase: 'GRANTED', learnedCourseVersionId: versionId }] } });
    expect(mockPrisma.enrollment.create).toHaveBeenCalledWith({ data: { userId: 'learner-1', courseId: contentId, courseVersionId: versionId, orderId: null } });
    expect(mockPrisma.enrollmentEntitlementSource.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ sourceType: 'PATH_ORDER', sourceId: orderId, sourceLineId: contentId }),
    }));
    expect(mockPrisma.creatorPathEnrollmentManifest.create).toHaveBeenCalled();
  });

  it('blocks unowned paid Creator Path registration while returning 404 for unknown paths', async () => {
    const pathId = '11111111-1111-4111-8111-111111111111';
    courseClientMock.getCreatorPathPurchaseManifest.mockResolvedValueOnce(null);
    const missing = await controller.registerFreeCreatorPath({
      headers: { 'x-trace-id': 'trace-path-missing' }, params: { pathId },
      body: { requestKey: '44444444-4444-4444-8444-444444444444' }, query: {}, method: 'POST',
      url: `/api/creator-paths/${pathId}/register`, user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(missing).toMatchObject({ success: false, code: 404, data: null, trace_id: 'trace-path-missing' });

    courseClientMock.getCreatorPathPurchaseManifest.mockResolvedValueOnce({
      pathId, creatorId: 'creator-1', pathRevision: 3, pathFingerprint: 'fp-1', priceVnd: 99_000,
      learningMode: 'FREE', title: 'Paid Path', pathSlug: 'paid-path',
      contents: [{ contentId: '22222222-2222-4222-8222-222222222222', available: true, courseVersionId: '33333333-3333-4333-8333-333333333333' }],
    });
    const paid = await controller.registerFreeCreatorPath({
      headers: { 'x-trace-id': 'trace-path-paid' }, params: { pathId },
      body: { requestKey: '44444444-4444-4444-8444-444444444444' }, query: {}, method: 'POST',
      url: `/api/creator-paths/${pathId}/register`, user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(paid).toMatchObject({ success: false, code: 402, trace_id: 'trace-path-paid' });
    expect(mockPrisma.enrollment.create).not.toHaveBeenCalled();
  });
  it('pins sequential access to the registered Content order and opens the next Content after completion', async () => {
    const pathId = '11111111-1111-4111-8111-111111111111';
    const firstContentId = '22222222-2222-4222-8222-222222222222';
    const secondContentId = '33333333-3333-4333-8333-333333333333';
    const firstVersionId = '44444444-4444-4444-8444-444444444444';
    const secondVersionId = '55555555-5555-4555-8555-555555555555';
    mockPrisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      id: 'path-enrollment-1', userId: 'learner-1', pathId, pathRevision: 7, pathFingerprint: 'pinned-fingerprint',
      sourceOrderId: null, createdAt: new Date('2026-10-01T00:00:00Z'),
      manifest: {
        learningMode: 'SEQUENTIAL', contentOrder: [firstContentId, secondContentId],
        entries: [
          { contentId: firstContentId, learnedCourseVersionId: firstVersionId },
          { contentId: secondContentId, learnedCourseVersionId: secondVersionId },
        ],
      },
    });
    mockPrisma.enrollment.findMany.mockResolvedValue([
      { id: 'first-enrollment', courseId: firstContentId, courseVersionId: firstVersionId },
      { id: 'second-enrollment', courseId: secondContentId, courseVersionId: secondVersionId },
    ]);
    mockPrisma.completionDecision.findMany.mockResolvedValue([]);

    const locked = await (controller as any).authorizeCreatorPathContent(
      'learner-1', secondContentId, secondVersionId, pathId, 7,
    );
    expect(locked).toMatchObject({ allowed: false, code: 409 });

    mockPrisma.completionDecision.findMany.mockResolvedValue([
      { enrollmentId: 'first-enrollment', courseVersionId: firstVersionId, outcome: 'COMPLETED' },
    ]);
    const unlocked = await (controller as any).authorizeCreatorPathContent(
      'learner-1', secondContentId, secondVersionId, pathId, 7,
    );
    expect(unlocked).toMatchObject({ allowed: true });

    expect(mockPrisma.creatorPathEnrollmentManifest.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { userId: 'learner-1', pathId, pathRevision: 7 },
    }));
  });

  it('keeps legacy path registrations free-choice when projecting their learning manifest', async () => {
    const pathId = '11111111-1111-4111-8111-111111111111';
    const firstContentId = '22222222-2222-4222-8222-222222222222';
    const secondContentId = '33333333-3333-4333-8333-333333333333';
    mockPrisma.creatorPathEnrollmentManifest.findFirst.mockResolvedValue({
      id: 'legacy-path-enrollment', pathId, pathRevision: 2, pathFingerprint: 'legacy-fingerprint',
      sourceOrderId: null, createdAt: new Date('2026-01-01T00:00:00Z'),
      manifest: { entries: [
        { contentId: firstContentId, learnedCourseVersionId: 'version-1' },
        { contentId: secondContentId, learnedCourseVersionId: 'version-2' },
      ] },
    });
    mockPrisma.enrollment.findMany.mockResolvedValue([]);

    const response = await controller.getLearnerCreatorPathManifest({
      headers: {}, params: { pathId }, query: {}, method: 'GET', url: `/api/creator-paths/${pathId}/manifest`,
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({
      success: true,
      data: { learningMode: 'FREE', contentOrder: [firstContentId, secondContentId], completedContentIds: [], unlockedContentIds: [firstContentId, secondContentId] },
    });
  });

  it('denies the learning player when the enrollment entitlement was revoked', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: new Date('2026-08-29T00:00:00.000Z'),
    });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE',
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-revoked' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-revoked' });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
  });

  it('denies an enrolled learner payload when Course serving is unavailable', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 0, totalLessons: 1, instructorId: 'creator-1', status: 'PUBLISHED', servingStatus: 'UNAVAILABLE',
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-serving-unavailable' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-serving-unavailable' });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
    expect(mockPrisma.lessonResumeState.findMany).not.toHaveBeenCalled();
  });

  it('requires live Creator eligibility for owner preview and preserves an ineligible owner learner pin', async () => {
    const version = {
      id: 'version-1', courseId: 'course-1', versionNumber: 1, title: 'Course 1', description: null,
      completionPolicy: { requiredLessonKeys: [], requiredAssessmentKeys: [] }, sections: [],
    };
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 0, totalLessons: 0, instructorId: 'creator-1', status: 'PUBLISHED',
      servingStatus: 'AVAILABLE', activeVersionId: 'version-current',
    });
    courseClientMock.getCourseVersionById.mockResolvedValue(version);
    authClientMock.checkCreatorMutationEligibility.mockResolvedValue({ allowed: false, statusCode: 403, message: 'Creator revoked' });

    const unentitled = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-revoked-owner-no-enrollment' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });
    expect(unentitled).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-revoked-owner-no-enrollment' });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();

    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'owner-enrollment', courseVersionId: 'version-1', revokedAt: null });
    const entitled = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-revoked-owner-pinned' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(entitled).toMatchObject({ success: true, code: 200, data: { course: { courseVersionId: 'version-1' } } });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1', { throwOnUnavailable: true });
    expect(authClientMock.checkCreatorMutationEligibility).toHaveBeenCalledTimes(1);
  });

  it('fails retryably when current Creator eligibility is unavailable for a preview request', async () => {
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 0, totalLessons: 0, instructorId: 'creator-1', status: 'PUBLISHED',
      servingStatus: 'AVAILABLE', activeVersionId: 'version-current',
    });
    authClientMock.checkCreatorMutationEligibility.mockResolvedValue({
      allowed: false, statusCode: 503, message: 'Creator eligibility unavailable',
    });

    const response = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-preview-eligibility-outage' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-preview-eligibility-outage' });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
  });

  it('allows explicit Admin and currently eligible Creator previews when learner serving is unavailable', async () => {
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 0, totalLessons: 0, instructorId: 'creator-1', status: 'PUBLISHED',
      servingStatus: 'UNAVAILABLE', activeVersionId: 'version-current',
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-current', courseId: 'course-1', versionNumber: 1, title: 'Course 1', description: null,
      completionPolicy: { requiredLessonKeys: [], requiredAssessmentKeys: [] }, sections: [],
    });

    const adminPreview = await controller.getLearnData({
      headers: {}, params: { courseId: 'course-1' }, query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'admin-1', userRole: 'ADMIN' },
    });
    expect(adminPreview).toMatchObject({ success: true, code: 200 });

    const creatorPreview = await controller.getLearnData({
      headers: {}, params: { courseId: 'course-1' }, query: {}, method: 'GET', url: '/api/learn/course-1',
      user: { userId: 'creator-1', userRole: 'CREATOR' },
    });
    expect(creatorPreview).toMatchObject({ success: true, code: 200 });
    expect(authClientMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', '');
  });

  it('reports Course and pinned-version outages as retryable owner unavailability', async () => {
    courseClientMock.getCourseById.mockRejectedValueOnce(new ServiceUnavailableException('Course dependency unavailable'));

    const courseUnavailable = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-course-unavailable' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(courseUnavailable).toMatchObject({
      success: false, code: 503, message: expect.stringContaining('Course service is temporarily unavailable'),
      data: null, trace_id: 'trace-course-unavailable',
    });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();

    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE',
    });
    courseClientMock.getCourseVersionById.mockRejectedValueOnce(new ServiceUnavailableException('Course dependency unavailable'));

    const versionUnavailable = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-version-unavailable' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(versionUnavailable).toMatchObject({
      success: false, code: 503, message: expect.stringContaining('Course service is temporarily unavailable'),
      data: null, trace_id: 'trace-version-unavailable',
    });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1', { throwOnUnavailable: true });
    expect(mockPrisma.lessonResumeState.findMany).not.toHaveBeenCalled();
  });

  it('preserves 404 for a missing course and 409 for a missing pinned version', async () => {
    courseClientMock.getCourseById.mockResolvedValueOnce(null);

    const missingCourse = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-course-missing' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(missingCourse).toMatchObject({ success: false, code: 404, data: null, trace_id: 'trace-course-missing' });

    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 2, instructorId: 'instructor-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE',
    });
    courseClientMock.getCourseVersionById.mockResolvedValueOnce(null);

    const missingVersion = await controller.getLearnData({
      headers: { 'x-trace-id': 'trace-version-missing' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/learn/course-1', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(missingVersion).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-version-missing' });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1', { throwOnUnavailable: true });
  });

  it('returns curriculum for an enrolled learner', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', price: 199_000, totalLessons: 0, instructorId: 'instructor-1', status: 'PUBLISHED', servingStatus: 'AVAILABLE',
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
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1', { throwOnUnavailable: true });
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

  it('validates a YouTube watch threshold against the player-reported media duration', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null,
    });
    mockPrisma.lessonResumeState.findUnique.mockResolvedValue({
      id: 'resume-1', enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-version-1', positionSec: 156,
    });
    mockPrisma.lessonResumeState.upsert.mockResolvedValue({ id: 'resume-1', positionSec: 156 });
    mockPrisma.lessonCompletionEvidence.findUnique.mockResolvedValue(null);
    mockPrisma.lessonCompletionEvidence.create.mockResolvedValue({ id: 'evidence-1' });
    mockPrisma.lessonProgress.upsert.mockResolvedValue({ id: 'progress-1', isCompleted: true, lastWatched: 156 });
    completionService.reconcileEnrollment.mockResolvedValue({
      decision: { outcome: 'INELIGIBLE', evidenceSummary: { completedLessonKeys: ['lesson:lesson-1'] } },
      certificate: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1,
      completionPolicy: { requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] },
      sections: [{ lessons: [{
        id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'YouTube lesson', order: 1,
        type: 'VIDEO', videoSource: 'YOUTUBE', videoUrl: 'https://www.youtube.com/watch?v=abc123def45',
        duration: 900, isRequired: true, isFree: true,
        completionRule: { type: 'WATCH_THRESHOLD', thresholdPercent: 80 },
      }] }],
    });

    const response = await controller.completeLesson({
      headers: { 'x-trace-id': 'trace-youtube-duration' },
      params: { lessonId: 'lesson-1' },
      body: { courseId: 'course-1', mediaDurationSec: 194 },
      query: {}, method: 'POST', url: '/api/lessons/lesson-1/complete',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-youtube-duration' });
    expect(mockPrisma.lessonCompletionEvidence.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        evidenceSnapshot: { watchedSeconds: 156, totalDuration: 194 },
        ruleType: 'WATCH_THRESHOLD',
      }),
    });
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

  it('restores a free enrollment with a version-bound compare-and-set and trusted actor audit', async () => {
    const expectedRevokedAt = '2026-08-29T00:00:00.000Z';
    const request = {
      userId: 'learner-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      expectedRevokedAt,
      reason: 'Restore after access review',
      idempotencyKey: '7857e3cc-702b-4ad3-8cad-900000000001',
    };
    const originalRevocation = {
      id: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      orderId: 'FREE-enrollment-1', enrolledAt: new Date('2026-08-10T00:00:00.000Z'),
      revokedAt: new Date(expectedRevokedAt), revocationReason: 'Entitlement mismatch',
    };
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.findUnique.mockResolvedValue(originalRevocation);
    mockPrisma.enrollment.updateMany.mockResolvedValue({ count: 1 });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', status: 'RETIRED', price: 0,
    });

    const response = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-free' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-from-gateway',
      body: { ...request, actorId: 'attacker-controlled' },
    } as any);

    expect(response).toMatchObject({
      success: true, code: 200,
      data: { outcome: 'RESTORED', enrollmentId: 'enrollment-1', courseVersionId: 'version-1' },
    });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-1', { throwOnUnavailable: true });
    expect(paymentClientMock.getPaymentEntitlementEvidence).not.toHaveBeenCalled();
    expect(mockPrisma.enrollment.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
        revokedAt: new Date(expectedRevokedAt),
      },
      data: { revokedAt: null, revocationReason: null },
    });
    expect(mockPrisma.supportActionAudit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: 'admin-from-gateway', action: 'RESTORE_ENROLLMENT', resourceType: 'ENROLLMENT',
        resourceId: 'enrollment-1', reason: request.reason, idempotencyKey: request.idempotencyKey,
        request: { ...request },
        result: expect.objectContaining({
          outcome: 'RESTORED',
          originalRevocation: { revokedAt: expectedRevokedAt, reason: 'Entitlement mismatch' },
          evidence: { type: 'FREE_ORDER', orderId: 'FREE-enrollment-1', courseVersionPrice: 0 },
        }),
      }),
    });
    expect(mockPrisma.certificate.updateMany).not.toHaveBeenCalled();
  });

  it('restores a paid enrollment only with matching authoritative payment evidence', async () => {
    const expectedRevokedAt = '2026-08-29T00:00:00.000Z';
    const request = {
      userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1', expectedRevokedAt,
      reason: 'Restore paid access', idempotencyKey: '7857e3cc-702b-4ad3-8cad-900000000002',
    };
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-paid', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      orderId: 'order-paid-1', enrolledAt: new Date('2026-08-10T00:00:00.000Z'),
      revokedAt: new Date(expectedRevokedAt), revocationReason: 'Temporary hold',
    });
    mockPrisma.enrollment.updateMany.mockResolvedValue({ count: 1 });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', status: 'PUBLISHED', price: 199000,
    });
    const paymentEvidence = {
      orderId: 'order-paid-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      amount: '199000', currency: 'VND', status: 'COMPLETED', paidAt: '2026-08-10T00:00:00.000Z',
      providerTransactionId: 'provider-transaction-1', authoritative: true, evidenceHash: 'payment-hash-1',
    };
    paymentClientMock.getPaymentEntitlementEvidence.mockResolvedValue({ ok: true, data: paymentEvidence });

    const response = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-paid' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);

    expect(response).toMatchObject({ success: true, code: 200, data: { outcome: 'RESTORED' } });
    expect(paymentClientMock.getPaymentEntitlementEvidence).toHaveBeenCalledWith({
      orderId: 'order-paid-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1', traceId: 'trace-restore-paid',
    });
    expect(mockPrisma.supportActionAudit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ result: expect.objectContaining({ evidence: { type: 'PAYMENT', ...paymentEvidence } }) }),
    });
  });

  it('replays restore only for the same trusted actor and exact request', async () => {
    const request = {
      userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      expectedRevokedAt: '2026-08-29T00:00:00.000Z', reason: 'Restore after access review',
      idempotencyKey: '7857e3cc-702b-4ad3-8cad-900000000003',
    };
    const priorResult = {
      enrollmentId: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      outcome: 'RESTORED',
    };
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue({
      actorId: 'admin-1', action: 'RESTORE_ENROLLMENT', resourceType: 'ENROLLMENT', resourceId: 'enrollment-1',
      request: { ...request }, result: priorResult,
    });

    const replay = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-replay' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);
    expect(replay).toMatchObject({ success: true, code: 200, data: priorResult });
    expect(mockPrisma.enrollment.updateMany).not.toHaveBeenCalled();

    const collision = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-collision' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-2', body: request,
    } as any);
    expect(collision).toMatchObject({ success: false, code: 409 });

    const changedPayload = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-changed-payload' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: { ...request, reason: 'Different support reason' },
    } as any);
    expect(changedPayload).toMatchObject({ success: false, code: 409 });
    expect(mockPrisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.enrollment.updateMany).not.toHaveBeenCalled();
  });

  it('validates a concurrent restore by rereading the unique audit before replay', async () => {
    const request = {
      userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      expectedRevokedAt: '2026-08-29T00:00:00.000Z', reason: 'Restore after access review',
      idempotencyKey: '7857e3cc-702b-4ad3-8cad-900000000006',
    };
    const priorAudit = {
      actorId: 'admin-1', action: 'RESTORE_ENROLLMENT', resourceType: 'ENROLLMENT', resourceId: 'enrollment-1',
      request: { ...request },
      result: {
        enrollmentId: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
        outcome: 'RESTORED',
      },
    };
    mockPrisma.supportActionAudit.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(priorAudit);
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      orderId: 'FREE-enrollment-1', revokedAt: new Date(request.expectedRevokedAt), revocationReason: 'Hold',
    });
    mockPrisma.enrollment.updateMany.mockResolvedValue({ count: 0 });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', status: 'PUBLISHED', price: 0,
    });

    const response = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-race' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);

    expect(response).toMatchObject({ success: true, code: 200, data: priorAudit.result });
    expect(mockPrisma.enrollment.updateMany).toHaveBeenCalledOnce();
    expect(mockPrisma.supportActionAudit.create).not.toHaveBeenCalled();
  });

  it('rejects stale revocation and version mismatches without owner, payment, or write calls', async () => {
    const request = {
      userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      expectedRevokedAt: '2026-08-29T00:00:00.000Z', reason: 'Restore after access review',
      idempotencyKey: '7857e3cc-702b-4ad3-8cad-900000000004',
    };
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-2',
      orderId: 'FREE-enrollment-1', revokedAt: new Date('2026-08-30T00:00:00.000Z'), revocationReason: 'New hold',
    });

    const response = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-stale' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);

    expect(response).toMatchObject({ success: false, code: 409 });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
    expect(paymentClientMock.getPaymentEntitlementEvidence).not.toHaveBeenCalled();
    expect(mockPrisma.enrollment.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.supportActionAudit.create).not.toHaveBeenCalled();
  });

  it('fails closed for invalid free-order evidence and Course or Payment outages', async () => {
    const request = {
      userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      expectedRevokedAt: '2026-08-29T00:00:00.000Z', reason: 'Restore after access review',
      idempotencyKey: '7857e3cc-702b-4ad3-8cad-900000000005',
    };
    const enrollment = {
      id: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
      orderId: 'FREE-enrollment-1', revokedAt: new Date(request.expectedRevokedAt), revocationReason: 'Hold',
    };
    mockPrisma.supportActionAudit.findUnique.mockResolvedValue(null);
    mockPrisma.enrollment.findUnique.mockResolvedValue(enrollment);
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', status: 'PUBLISHED', price: 10,
    });

    const invalidFree = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-free-invalid' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);
    expect(invalidFree).toMatchObject({ success: false, code: 409 });

    courseClientMock.getCourseVersionById.mockRejectedValue(new Error('Course unavailable'));
    const courseUnavailable = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-course-down' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);
    expect(courseUnavailable).toMatchObject({ success: false, code: 503 });

    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-1', courseId: 'course-1', status: 'PUBLISHED', price: 10,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ ...enrollment, orderId: 'order-paid-1' });
    paymentClientMock.getPaymentEntitlementEvidence.mockResolvedValue({ ok: false, status: 503, message: 'Payment evidence unavailable' });
    const paymentUnavailable = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-payment-down' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);
    expect(paymentUnavailable).toMatchObject({ success: false, code: 503 });

    paymentClientMock.getPaymentEntitlementEvidence.mockResolvedValue({
      ok: true,
      data: {
        orderId: 'order-paid-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1',
        amount: '10', currency: 'VND', status: 'COMPLETED', paidAt: null, providerTransactionId: null,
        authoritative: false, evidenceHash: 'untrusted-hash',
      },
    });
    const invalidPayment = await controller.adminRestoreEnrollment({
      headers: { 'x-trace-id': 'trace-restore-payment-invalid' }, params: {}, query: {}, method: 'POST',
      url: '/api/admin/support/restore-enrollment', userId: 'admin-1', body: request,
    } as any);
    expect(invalidPayment).toMatchObject({ success: false, code: 409 });

    expect(mockPrisma.enrollment.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.supportActionAudit.create).not.toHaveBeenCalled();
  });

  it('creates a question and its instructor notification fact in one transaction', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-1', courseId: 'course-1', creatorContent: null, sections: [] });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    mockPrisma.question.create.mockResolvedValue({
      id: 'question-1', title: 'Cần giải thích', createdAt: new Date('2026-08-20T00:00:00.000Z'),
    });

    const response = await controller.createQuestion({
      headers: { 'x-trace-id': 'trace-question' }, params: { courseId: 'course-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
      body: { title: 'Cần giải thích', content: 'Nội dung câu hỏi', idempotencyKey: '11111111-1111-4111-8111-111111111111' },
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
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    mockPrisma.answer.create.mockResolvedValue({
      id: 'answer-1', createdAt: new Date('2026-08-20T00:01:00.000Z'),
    });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-answer' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'instructor-1', userRole: 'CREATOR' }, body: { content: 'Câu trả lời', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(authClientMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('instructor-1', 'CREATOR');
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).toHaveBeenCalledWith(mockPrisma, expect.objectContaining({
      answer_id: 'answer-1', question_id: 'question-1', recipient_user_id: 'learner-1', lesson_id: 'lesson-1',
    }), 'trace-answer');
  });

  it('limits enrolled learner Q&A lists to their pinned version and legacy threads from a legacy version', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-2', courseId: 'course-1', creatorContent: null });
    mockPrisma.question.findMany.mockResolvedValue([]);

    const response = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-version-list' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(mockPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ courseId: 'course-1', courseVersionId: 'version-2' }),
    }));
  });

  it('does not include null-version legacy threads in an explicit-policy learner Q&A list', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-2', courseId: 'course-1',
      creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], resources: [], sources: [], support: { mode: 'INCLUDED', types: ['QA_QUESTION'], termsSummary: 'Ask questions about course lessons.' } },
      completionPolicy: { supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] } },
    });
    mockPrisma.question.findMany.mockResolvedValue([]);

    const response = await controller.listQuestions({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(mockPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ courseVersionId: 'version-2' }),
    }));
    expect(mockPrisma.question.findMany.mock.calls[0][0].where).not.toHaveProperty('OR');
  });

  it('requires an active learner enrollment to have a pinned version before listing Q&A', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'unpinned-enrollment', courseVersionId: null, revokedAt: null });

    const response = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-unpinned' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 409, trace_id: 'trace-qa-unpinned' });
    expect(mockPrisma.question.findMany).not.toHaveBeenCalled();
  });

  it('blocks a learner from replying to another explicit course version', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', courseId: 'course-1', userId: 'other-learner', courseVersionId: 'version-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-qa-cross-version' }, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Cross-version reply', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-qa-cross-version' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
  });

  it('allows a learner on the exact pinned version to reply to its thread', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v2', courseId: 'course-1', userId: 'learner-v2', courseVersionId: 'version-2', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-v2', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v2' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v2/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Same-version reply', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.$queryRaw).toHaveBeenCalled();
    expect(mockPrisma.answer.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'learner-v2', questionId: 'question-v2' }),
    }));
  });

  it('blocks an author from replying to their historical explicit-version thread after moving versions', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', courseId: 'course-1', userId: 'learner-v2', courseVersionId: 'version-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Follow-up on my question', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });

  it('keeps null-version legacy threads replyable for an enrollment pinned to a legacy version', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'legacy-question', courseId: 'course-1', userId: 'learner-v2', courseVersionId: null, isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-2', courseId: 'course-1', creatorContent: null });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-legacy', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'legacy-question' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/legacy-question/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Legacy-compatible reply', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.answer.create).toHaveBeenCalled();
  });

  it('blocks a reply to a null-version thread from an explicit NONE enrollment', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'legacy-question', userId: 'other-learner', courseVersionId: null, isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-2', courseId: 'course-1', creatorContent: {
        schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1',
        tips: [], resources: [], sources: [], support: { mode: 'NONE' },
      },
    });

    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'legacy-question' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/legacy-question/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Reply under NONE', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });

  it('preserves CREATOR owner replies to threads from another learner version while keeping un-enrolled ADMIN read-only', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', courseId: 'course-1', userId: 'learner-1', courseVersionId: 'version-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'staff-enrollment', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-staff', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const creatorReply = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'instructor-1', userRole: 'CREATOR' }, body: { content: 'Owner answer', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });
    expect(creatorReply).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.answer.create).toHaveBeenCalledTimes(1);

    const adminReply = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'admin-1', userRole: 'ADMIN' }, body: { content: 'Admin reply', idempotencyKey: '22222222-2222-4222-8222-222222222223' },
    });
    expect(adminReply).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.answer.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['version changed', { id: 'enrollment-1', courseVersionId: 'version-2', revokedAt: null }],
    ['revoked', { id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: new Date('2026-10-03T10:00:00.000Z') }],
  ] as const)('rejects an answer if enrollment is %s during the write', async (_case, currentEnrollment) => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', courseId: 'course-1', userId: 'other-learner', courseVersionId: 'version-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValueOnce(currentEnrollment);

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-qa-write-conflict' }, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'learner-1', userRole: 'STUDENT' }, body: { content: 'Concurrent reply', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-qa-write-conflict' });
    expect(mockPrisma.$queryRaw).toHaveBeenCalled();
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
  });

  it.each([
    ['CREATOR', 403],
    ['CREATOR', 503],
  ] as const)('blocks an official own-course %s answer when Creator eligibility returns %i', async (creatorRole, statusCode) => {
    authClientMock.checkCreatorMutationEligibility.mockResolvedValueOnce({
      allowed: false,
      statusCode,
      message: statusCode === 403
        ? 'Creator account or credential is not eligible for mutation'
        : 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-revoked-answer' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: creatorRole }, body: { content: 'Câu trả lời', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: statusCode, data: null, trace_id: 'trace-revoked-answer' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('keeps an enrolled Creator answering an unrelated course as a learner', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'creator-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'another-creator' });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-learner', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-creator-as-learner' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Learner discussion reply', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.answer.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'creator-1', isInstructor: false }),
    }));
    expect(authClientMock.checkCreatorMutationEligibility).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('returns 503 when Course is unavailable while resolving a Creator answer owner', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockRejectedValue(new ServiceUnavailableException('Course dependency unavailable'));

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-course-unavailable' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Answer while Course owner is unknown', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-course-unavailable' });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('returns 404 without writing when Course confirms the Creator answer owner is missing', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue(null);

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-course-missing' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Answer when course is missing', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-course-missing' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('returns 503 without classifying or writing a Creator answer when Course omits its owner ID', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', title: 'Course', totalLessons: 3, instructorId: '   ',
    });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-course-owner-malformed' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Answer with unknown owner', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
    });

    expect(response).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-course-owner-malformed' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(authClientMock.checkCreatorMutationEligibility).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('fails closed on an unavailable Course owner before enriching a private Creator thread', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', isHidden: false,
    });
    courseClientMock.getCourseById.mockRejectedValue(new ServiceUnavailableException('Course dependency unavailable'));

    const response = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-thread-owner-outage' }, params: { questionId: 'question-1' }, query: {},
      method: 'GET', url: '/api/qa/question-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-thread-owner-outage' });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(authClientMock.getUsersBatch).not.toHaveBeenCalled();
    expect(mockPrisma.question.findFirst).toHaveBeenCalledTimes(1);
    expect(mockPrisma.question.findFirst.mock.calls[0][0]).not.toHaveProperty('include');
  });

  it('resolves course Q&A policy and allows thread access for the course owner', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'creator-1', isHidden: false, deletedAt: null,
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', title: 'Course', instructorId: 'creator-1' });

    const response = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-thread-author' }, params: { questionId: 'question-1' }, query: {},
      method: 'GET', url: '/api/qa/question-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
  });

  it('resolves course Q&A policy and preserves admin thread access across courses', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', isHidden: false, deletedAt: null,
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', title: 'Course', instructorId: 'creator-1' });

    const response = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-thread-admin' }, params: { questionId: 'question-1' }, query: {},
      method: 'GET', url: '/api/qa/question-1', user: { userId: 'admin-1', userRole: 'ADMIN' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
  });

  it('denies a non-owner Creator thread read after a confirmed Course lookup without loading answers', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', isHidden: false,
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'another-creator' });

    const response = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-thread-foreign-owner' }, params: { questionId: 'question-1' }, query: {},
      method: 'GET', url: '/api/qa/question-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-thread-foreign-owner' });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(mockPrisma.question.findFirst).toHaveBeenCalledTimes(1);
    expect(authClientMock.getUsersBatch).not.toHaveBeenCalled();
  });

  it('uses strict Course owner lookup for non-enrolled Creator Q&A list access', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    mockPrisma.question.findMany.mockResolvedValue([]);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1', activeVersionId: 'version-1' });

    const response = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-owner-list' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(mockPrisma.question.findMany).toHaveBeenCalled();
  });

  it('returns 503 before loading private Q&A rows when Course owner lookup is unavailable', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    courseClientMock.getCourseById.mockRejectedValue(new ServiceUnavailableException('Course dependency unavailable'));

    const response = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-list-owner-outage' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-qa-list-owner-outage' });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(mockPrisma.question.findMany).not.toHaveBeenCalled();
  });

  it('keeps enrolled learner and Admin Q&A list access independent from the Course owner lookup', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-1', courseId: 'course-1', creatorContent: null });
    mockPrisma.question.findMany.mockResolvedValue([]);

    const learnerResponse = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-list-enrolled' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(learnerResponse).toMatchObject({ success: true, code: 200 });

    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'admin-enrollment', courseVersionId: 'version-2', revokedAt: null });
    const adminResponse = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-list-admin' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'admin-1', userRole: 'ADMIN' },
    });
    expect(adminResponse).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledTimes(2);
    expect(mockPrisma.question.findMany.mock.calls.at(-1)?.[0].where).not.toHaveProperty('OR');
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
  });

  it('keeps an enrolled non-owner Creator Q&A list read on the learner path', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-1', courseId: 'course-1', creatorContent: null });
    mockPrisma.question.findMany.mockResolvedValue([]);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'another-creator' });

    const response = await controller.listQuestions({
      headers: { 'x-trace-id': 'trace-qa-list-creator-enrolled' }, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(mockPrisma.question.findMany).toHaveBeenCalled();
  });

  it('keeps enrolled course-owner Q&A list access across course versions', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'owner-enrollment', courseVersionId: 'version-2', revokedAt: null });
    mockPrisma.question.findMany.mockResolvedValue([]);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1', activeVersionId: 'version-2' });

    const response = await controller.listQuestions({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledWith('version-2', { throwOnUnavailable: true });
    expect(mockPrisma.question.findMany.mock.calls[0][0].where).not.toHaveProperty('OR');
  });

  it('returns owner-scoped chronological learning activity with a Creator filter and 7/30-day counts', async () => {
    const now = Date.now();
    mockPrisma.learningJourneyEvent.findMany.mockResolvedValue([{
      id: 'journey-content-start',
      eventType: 'CREATOR_CONTENT_STARTED',
      entityId: 'content-1',
      occurredAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
      metadata: { courseId: 'content-1', courseVersionId: 'content-version-1', courseTitle: 'React cơ bản' },
    }]);
    mockPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([{
      id: 'evidence-1',
      lessonVersionId: 'lesson-version-2',
      stableLessonKey: 'lesson:lesson-2',
      completedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      enrollment: { courseId: 'course-2', courseVersionId: 'course-version-2' },
    }]);
    mockPrisma.lessonProgress.findMany.mockResolvedValue([{
      id: 'progress-2',
      lessonId: 'lesson-2',
      createdAt: new Date(now - 20 * 24 * 60 * 60 * 1000),
      enrollment: { userId: 'learner-1', courseId: 'course-2', courseVersionId: 'course-version-2' },
    }]);
    courseClientMock.getCourseVersionById.mockImplementation(async (versionId: string) => versionId === 'course-version-2' ? ({
      id: 'course-version-2', courseId: 'course-2', versionNumber: 1, status: 'PUBLISHED', title: 'Java nền tảng',
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v1', requiredLessonKeys: [], requiredAssessmentKeys: [] },
      sections: [{ id: 'section-2', stableSectionKey: 'section:2', title: 'Chương 1', order: 1, lessons: [{
        id: 'lesson-version-2', stableLessonKey: 'lesson:lesson-2', title: 'Biến và kiểu dữ liệu', order: 1,
        type: 'ARTICLE', videoSource: null, mediaAssetId: null, videoUrl: null, content: 'Nội dung', duration: 0,
        isRequired: true, isFree: true, completionRule: { type: 'ACKNOWLEDGE' },
      }] }],
    }) : null);

    const response = await controller.getLearnerActivity({
      headers: { 'x-trace-id': 'trace-learner-activity' }, params: {}, query: { days: '30', limit: '10' },
      method: 'GET', url: '/api/learner-activity',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-learner-activity' });
    expect(response.data).toMatchObject({
      days: 30,
      total: 3,
      hasMore: false,
      summary: { last7Days: 1, last30Days: 3 },
      events: [
        { type: 'LESSON_COMPLETED', category: 'LEARNING', title: 'Biến và kiểu dữ liệu', detail: 'Trong Java nền tảng' },
        { type: 'CREATOR_CONTENT_STARTED', category: 'CREATOR', title: 'React cơ bản' },
        { type: 'LESSON_STARTED', category: 'LEARNING', title: 'Biến và kiểu dữ liệu', detail: 'Trong Java nền tảng' },
      ],
    });
    expect(mockPrisma.learningJourneyEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 'learner-1' }),
    }));
    expect(mockPrisma.lessonCompletionEvidence.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ enrollment: { userId: 'learner-1' } }),
    }));
    expect(mockPrisma.lessonProgress.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 'learner-1', enrollmentId: { not: null } }),
    }));
    expect(mockPrisma.creatorPathEnrollmentManifest.findMany).toHaveBeenCalledWith({
      where: { userId: 'learner-1' }, select: { manifest: true },
    });

    const creatorOnly = await controller.getLearnerActivity({
      headers: {}, params: {}, query: { days: '30', limit: '10', category: 'CREATOR' },
      method: 'GET', url: '/api/learner-activity',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });
    expect(creatorOnly.data).toMatchObject({ total: 1, events: [{ category: 'CREATOR', title: 'React cơ bản' }], summary: { last7Days: 1, last30Days: 3 } });
  });

  it('aggregates Creator Content starts, completions and questions by pinned version', async () => {
    courseClientMock.getCreatorContentCatalog.mockResolvedValue([{
      id: 'content-1', title: 'Content One', slug: 'content-one', activeVersionId: 'version-2',
    }]);
    const recentOccurredAt = new Date(Date.now() - 60 * 60 * 1000);
    mockPrisma.learningJourneyEvent.findMany.mockResolvedValue([
      { userId: 'learner-1', eventType: 'CREATOR_CONTENT_STARTED', entityId: 'content-1', occurredAt: recentOccurredAt, metadata: { courseVersionId: 'version-2' } },
      { userId: 'learner-2', eventType: 'CREATOR_CONTENT_STARTED', entityId: 'content-1', occurredAt: recentOccurredAt, metadata: { courseVersionId: 'version-2' } },
      { userId: 'learner-1', eventType: 'CREATOR_CONTENT_COMPLETED', entityId: 'content-1', occurredAt: recentOccurredAt, metadata: { courseVersionId: 'version-2' } },
    ]);
    mockPrisma.question.findMany.mockResolvedValue([{
      id: 'question-1', courseId: 'content-1', courseVersionId: 'version-2', title: 'How do I use this?',
      topicKey: 'react', tags: ['hooks'], isAnswered: true, createdAt: new Date('2026-10-26T12:00:00.000Z'),
      answers: [{ id: 'creator-answer-1' }],
    }, {
      id: 'question-2', courseId: 'content-1', courseVersionId: 'version-2', title: 'Why does this fail?',
      topicKey: 'react', tags: [], isAnswered: false, createdAt: new Date('2026-10-26T13:00:00.000Z'), answers: [],
    }]);
    mockPrisma.creatorQuestionNote.findMany.mockResolvedValue([{ questionId: 'question-2', note: 'Add this to the practice explanation.' }]);

    const response = await controller.getCreatorContentAnalytics({
      headers: { 'x-trace-id': 'trace-content-analytics' }, params: {}, query: { days: '30' },
      method: 'GET', url: '/api/creator/content-analytics',
      user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-content-analytics' });
    expect(response.data).toMatchObject({
      days: 30,
      contents: [{ contentId: 'content-1', versions: [{ courseVersionId: 'version-2', isCurrent: true,
        startedLearners: 2, completedLearners: 1, questionCount: 2, unansweredQuestionCount: 1 }] }],
      topics: [{ topic: 'react', questionCount: 2, unansweredQuestionCount: 1 }],
      questions: [
        { id: 'question-1', creatorAnswerId: 'creator-answer-1', privateNote: null },
        { id: 'question-2', creatorAnswerId: null, privateNote: 'Add this to the practice explanation.' },
      ],
    });
    expect(courseClientMock.getCreatorContentCatalog).toHaveBeenCalledWith('creator-1', 'trace-content-analytics', true);
    expect(mockPrisma.learningJourneyEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ entityId: { in: ['content-1'] } }),
    }));
    expect(mockPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ courseId: { in: ['content-1'] } }),
    }));
  });

  it('rejects Content analytics requests from non-Creator roles before reading data', async () => {
    const response = await controller.getCreatorContentAnalytics({
      headers: { 'x-trace-id': 'trace-content-analytics-denied' }, params: {}, query: { days: '30' },
      method: 'GET', url: '/api/creator/content-analytics',
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, trace_id: 'trace-content-analytics-denied' });
    expect(courseClientMock.getCreatorContentCatalog).not.toHaveBeenCalled();
    expect(mockPrisma.learningJourneyEvent.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.question.findMany).not.toHaveBeenCalled();
  });

  it.each(['COURSE', 'CONTENT'])('keeps private %s question notes owner-scoped and allows clearing a note', async (creatorResourceKind) => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'content-1', courseVersionId: 'version-2', visibility: 'COURSE', isHidden: false, deletedAt: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({
      id: 'version-2', courseId: 'content-1', creatorContent: null, sections: [],
    });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'content-1', instructorId: 'creator-1', creatorResourceKind,
    });
    mockPrisma.creatorQuestionNote.findUnique.mockResolvedValue({ updatedAt: new Date('2026-10-26T12:00:00.000Z') });

    const save = await controller.saveCreatorQuestionNote({
      headers: { 'x-trace-id': 'trace-note-save' }, params: { questionId: 'question-1' }, query: {},
      body: { note: '  Add a short example  ' }, method: 'PUT', url: '/api/creator/questions/question-1/note',
      user: { userId: 'creator-1', userRole: 'CREATOR' },
    });
    expect(save).toMatchObject({ success: true, data: { questionId: 'question-1', note: 'Add a short example' } });
    expect(mockPrisma.creatorQuestionNote.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { creatorId_questionId: { creatorId: 'creator-1', questionId: 'question-1' } },
      create: expect.objectContaining({ courseId: 'content-1', courseVersionId: 'version-2', note: 'Add a short example' }),
    }));

    const clear = await controller.saveCreatorQuestionNote({
      headers: {}, params: { questionId: 'question-1' }, query: {}, body: { note: '' },
      method: 'PUT', url: '/api/creator/questions/question-1/note', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });
    expect(clear).toMatchObject({ success: true, data: { questionId: 'question-1', note: null } });
    expect(mockPrisma.creatorQuestionNote.deleteMany).toHaveBeenCalledWith({ where: { creatorId: 'creator-1', questionId: 'question-1' } });

    courseClientMock.getCourseById.mockResolvedValue({
      id: 'content-1', instructorId: 'another-creator', creatorResourceKind,
    });
    const denied = await controller.saveCreatorQuestionNote({
      headers: {}, params: { questionId: 'question-1' }, query: {}, body: { note: 'not mine' },
      method: 'PUT', url: '/api/creator/questions/question-1/note', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });
    expect(denied).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.creatorQuestionNote.upsert).toHaveBeenCalledTimes(1);
  });
});

describe('LearningController Creator Q&A inbox', () => {
  let qaController: LearningController;
  let qaPrisma: any;

  const request = (query: Record<string, string> = {}, userId = 'creator-1', userRole = 'CREATOR'): any => ({
    headers: { 'x-trace-id': 'trace-creator-qa' },
    params: {},
    query,
    method: 'GET',
    url: '/api/creator/qa-inbox',
    user: { userId, userRole },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    qaPrisma = {
      question: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ averageResponseSeconds: null }]),
    };
    courseClientMock.getCreatorCourseCatalog.mockResolvedValue([
      { id: 'course-1', title: 'Khóa học của Creator' },
      { id: 'course-2', title: 'Khóa học thứ hai' },
    ]);
    courseClientMock.getCourseById.mockImplementation(async (courseId) => ({
      id: courseId,
      instructorId: 'creator-1',
      title: courseId === 'course-1' ? 'Khóa học của Creator' : 'Khóa học thứ hai',
    }));
    authClientMock.getUsersBatch.mockResolvedValue({
      'student-1': { name: 'Nguyễn An', role: 'STUDENT' },
    });
    qaController = new LearningController(qaPrisma, {} as any);
  });

  it('filters owned courses by unanswered Creator replies and Vietnam-local day', async () => {
    const response: any = await qaController.listCreatorQaInbox(request({
      date: '2026-11-16', status: 'unanswered', page: '2',
    }));

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-creator-qa' });
    expect(response.data).toMatchObject({
      courses: [
        { id: 'course-1', title: 'Khóa học của Creator' },
        { id: 'course-2', title: 'Khóa học thứ hai' },
      ],
      counts: { all: 0, unanswered: 0 },
      pagination: { page: 2, limit: 20, total: 0, totalPages: 0 },
    });
    expect(qaPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        courseId: { in: ['course-1', 'course-2'] },
        createdAt: {
          gte: new Date('2026-11-15T17:00:00.000Z'),
          lt: new Date('2026-11-16T17:00:00.000Z'),
        },
        AND: expect.arrayContaining([
          { state: { in: ['PENDING', 'FOLLOW_UP'] } },
          { lockedAt: null },
        ]),
      }),
      skip: 20,
      take: 20,
    }));
    expect(courseClientMock.getCreatorCourseCatalog).toHaveBeenCalledWith('creator-1', 'trace-creator-qa');
  });

  it('rejects invalid dates, non-Creator roles, and courses outside the Creator catalog', async () => {
    const invalidDate: any = await qaController.listCreatorQaInbox(request({ date: '2026-02-30' }));
    expect(invalidDate).toMatchObject({ success: false, code: 400 });
    expect(courseClientMock.getCreatorCourseCatalog).not.toHaveBeenCalled();

    const nonCreator: any = await qaController.listCreatorQaInbox(request({}, 'student-1', 'STUDENT'));
    expect(nonCreator).toMatchObject({ success: false, code: 403 });
    expect(qaPrisma.question.findMany).not.toHaveBeenCalled();

    const unownedCourse: any = await qaController.listCreatorQaInbox(request({ courseId: 'course-outside-creator' }));
    expect(unownedCourse).toMatchObject({ success: false, code: 404 });
    expect(qaPrisma.question.findMany).not.toHaveBeenCalled();
  });

  it.each([
    ['2026-11', new Date('2026-10-31T17:00:00.000Z'), new Date('2026-11-30T17:00:00.000Z')],
    ['2026', new Date('2025-12-31T17:00:00.000Z'), new Date('2026-12-31T17:00:00.000Z')],
  ])('uses Vietnam-local boundaries for the %s filter', async (date, from, to) => {
    await qaController.listCreatorQaInbox(request({ date }));
    expect(qaPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ createdAt: { gte: from, lt: to } }),
    }));
  });

  it('returns an owned notification question even when it is outside the page and filters', async () => {
    qaPrisma.question.count.mockResolvedValue(25);
    qaPrisma.question.findFirst.mockResolvedValue({
      id: 'question-25', courseId: 'course-2', courseVersionId: null, lessonId: null,
      userId: 'student-1', title: 'Câu hỏi từ thông báo', content: 'Nội dung câu hỏi',
      isAnswered: false, createdAt: new Date('2026-11-15T17:30:00.000Z'), answers: [],
    });

    const response: any = await qaController.listCreatorQaInbox(request({
      page: '2', questionId: 'question-25', status: 'unanswered', date: '2026-11-16',
    }));

    expect(response.data.pinnedQuestion).toMatchObject({
      id: 'question-25', courseId: 'course-2', courseTitle: 'Khóa học thứ hai',
    });
    expect(qaPrisma.question.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'question-25', courseId: { in: ['course-1', 'course-2'] } }),
    }));
    expect(qaPrisma.question.findFirst.mock.calls[0][0].where).not.toHaveProperty('state');
    expect(qaPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20 }));
  });
});

describe('CreatorLearnersController', () => {
  let creatorLearners: CreatorLearnersController;
  let creatorPrisma: any;

  const creatorRequest = (input: {
    userId?: string;
    role?: string;
    params?: Record<string, string>;
    query?: Record<string, unknown>;
    body?: unknown;
    idempotencyKey?: string;
  } = {}): any => ({
    headers: { 'x-trace-id': 'trace-creator-learners', 'idempotency-key': input.idempotencyKey },
    params: input.params ?? {},
    query: input.query ?? {},
    body: input.body,
    method: 'GET',
    url: '/api/creator/learners',
    user: { userId: input.userId ?? 'creator-1', userRole: input.role ?? 'CREATOR' },
  });

  const creatorVersion = (id: string, courseId: string, lessonId: string, lessonKey: string) => ({
    id,
    courseId,
    status: 'PUBLISHED',
    title: courseId === courseOneId ? 'Course one snapshot' : 'Course two snapshot',
    completionPolicy: { requiredLessonKeys: [lessonKey], requiredAssessmentKeys: [] },
    sections: [{ lessons: [{ id: lessonId, stableLessonKey: lessonKey, title: 'Introduction', order: 1 }] }],
  });

  const pathOneId = '11111111-1111-4111-8111-111111111111';
  const courseOneId = '22222222-2222-4222-8222-222222222222';
  const courseTwoId = '33333333-3333-4333-8333-333333333333';
  const versionOneId = '44444444-4444-4444-8444-444444444444';
  const versionTwoId = '55555555-5555-4555-8555-555555555555';
  const lessonOneId = '66666666-6666-4666-8666-666666666666';

  const makePathRegistration = (userId: string, entries: Array<{ contentId: string; learnedCourseVersionId: string }>, createdAt = new Date()) => ({
    id: `reg-${userId}`,
    userId,
    pathId: pathOneId,
    pathRevision: 1,
    pathFingerprint: 'path-fp-1',
    createdAt,
    manifest: {
      pathId: pathOneId,
      pathRevision: 1,
      pathFingerprint: 'path-fp-1',
      pathTitle: 'Lộ trình Backend',
      contentOrder: entries.map((e) => e.contentId),
      entries,
    },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    creatorPrisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ total: 0n }]),
      creatorPathEnrollmentManifest: { findMany: vi.fn().mockResolvedValue([]) },
      enrollment: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null) },
      lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      lessonResumeState: { findMany: vi.fn().mockResolvedValue([]) },
      completionDecision: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null) },
    };
    courseClientMock.getCreatorPathOwnerMetadata.mockImplementation(async (id: string) => (
      id === pathOneId
        ? { pathId: pathOneId, creatorId: 'creator-1', contents: [{ contentId: courseOneId }, { contentId: courseTwoId }] }
        : null
    ));
    courseClientMock.getCreatorPathPurchaseManifest.mockImplementation(async (id: string) => (
      id === pathOneId
        ? { pathId: pathOneId, creatorId: 'creator-1', contents: [{ contentId: courseOneId }, { contentId: courseTwoId }] }
        : null
    ));
    courseClientMock.getCreatorCourseCatalog.mockResolvedValue([
      { id: courseOneId, title: 'Course one' },
      { id: courseTwoId, title: 'Course two' },
    ]);
    courseClientMock.getCourseVersionById.mockImplementation(async (id: string) => {
      if (id === versionOneId) return creatorVersion(versionOneId, courseOneId, lessonOneId, 'lesson:intro');
      if (id === versionTwoId) return creatorVersion(versionTwoId, courseTwoId, 'lesson-version-2', 'lesson:advanced');
      return null;
    });
    authClientMock.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
    authClientMock.getUsersBatch.mockResolvedValue({});
    notificationClientMock.sendCreatorLearningReminder.mockResolvedValue({ outcome: 'SENT' });
    creatorLearners = new CreatorLearnersController(creatorPrisma);
  });

  it('aggregates only owner active enrollments and exact pinned-version evidence', async () => {
    const recent = new Date(Date.now() - 60_000);
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue([
      makePathRegistration('learner-1', [
        { contentId: courseOneId, learnedCourseVersionId: versionOneId },
        { contentId: courseTwoId, learnedCourseVersionId: versionTwoId },
      ], old),
      makePathRegistration('learner-2', [
        { contentId: courseOneId, learnedCourseVersionId: versionOneId },
        { contentId: courseTwoId, learnedCourseVersionId: versionTwoId },
      ], old),
    ]);
    creatorPrisma.enrollment.findMany.mockResolvedValue([
      { id: 'enrollment-1', userId: 'learner-1', courseId: courseOneId, courseVersionId: versionOneId, enrolledAt: old },
      { id: 'enrollment-2', userId: 'learner-1', courseId: courseTwoId, courseVersionId: versionTwoId, enrolledAt: old },
      { id: 'enrollment-3', userId: 'learner-2', courseId: courseOneId, courseVersionId: versionOneId, enrolledAt: old },
      { id: 'enrollment-4', userId: 'learner-2', courseId: courseTwoId, courseVersionId: null, enrolledAt: old },
    ]);
    creatorPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', lessonVersionId: lessonOneId, stableLessonKey: 'lesson:intro', completedAt: recent },
      { enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-from-another-pin', stableLessonKey: 'lesson:intro', completedAt: recent },
    ]);
    creatorPrisma.lessonResumeState.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', lessonVersionId: lessonOneId, stableLessonKey: 'lesson:intro', positionSec: 42, updatedAt: recent },
      { enrollmentId: 'enrollment-1', lessonVersionId: 'lesson-from-another-pin', stableLessonKey: 'lesson:intro', positionSec: 99, updatedAt: recent },
    ]);
    creatorPrisma.completionDecision.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', courseVersionId: versionOneId, outcome: 'COMPLETED', evaluatedAt: recent },
      { enrollmentId: 'enrollment-2', courseVersionId: 'version-old', outcome: 'COMPLETED', evaluatedAt: recent },
    ]);
    authClientMock.getUsersBatch.mockResolvedValue({
      'learner-1': { name: 'Nguyễn An', email: 'an@example.test', username: 'an', avatar: 'https://cdn.test/an.png', role: 'LEARNER' },
      'learner-2': { name: 'Trần Bình', email: 'binh@example.test', username: 'binh', role: 'LEARNER' },
    });

    const response: any = await creatorLearners.listCreatorLearners(creatorRequest({ query: { pathId: pathOneId, page: '1', limit: '20' } }));

    expect(response).toMatchObject({ success: true, code: 200, data: { pagination: { total: 2 } } });
    expect(creatorPrisma.enrollment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: { in: ['learner-1', 'learner-2'] }, courseId: { in: [courseOneId, courseTwoId] }, revokedAt: null },
    }));
    expect(response.data.learners).toEqual(expect.arrayContaining([
      expect.objectContaining({
        learnerId: 'learner-1', displayName: 'Nguyễn An', email: 'an@example.test', avatarUrl: 'https://cdn.test/an.png',
        enrolledPathCount: 1, completedPathCount: 0, averagePathCompletionPercent: 50, status: 'IN_PROGRESS',
      }),
      expect.objectContaining({ learnerId: 'learner-2', enrolledPathCount: 1, completedPathCount: 0, averagePathCompletionPercent: null, status: 'STALLED' }),
    ]));
  });

  it('keeps Course version reads within the shared eight-request dependency bulkhead', async () => {
    const courseIds = Array.from({ length: 9 }, (_, index) => `22222222-2222-4222-8222-00000000000${index}`);
    const versionIds = Array.from({ length: 9 }, (_, index) => `44444444-4444-4444-8444-00000000000${index}`);
    const now = new Date();
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue([
      makePathRegistration('learner-1', courseIds.map((contentId, index) => ({
        contentId,
        learnedCourseVersionId: versionIds[index]!,
      })), now),
    ]);
    creatorPrisma.enrollment.findMany.mockResolvedValue(courseIds.map((courseId, index) => ({
      id: `enrollment-${index}`,
      userId: 'learner-1',
      courseId,
      courseVersionId: versionIds[index]!,
      enrolledAt: now,
    })));

    let concurrentReads = 0;
    let maxConcurrentReads = 0;
    courseClientMock.getCourseVersionById.mockImplementation(async (versionId: string) => {
      concurrentReads += 1;
      maxConcurrentReads = Math.max(maxConcurrentReads, concurrentReads);
      await new Promise((resolve) => setTimeout(resolve, 1));
      concurrentReads -= 1;
      const index = Number(versionId.slice(-1));
      return creatorVersion(versionId, courseIds[index]!, `lesson-version-${index}`, `lesson:${index}`);
    });

    const response: any = await creatorLearners.listCreatorLearners(creatorRequest({ query: { pathId: pathOneId, page: '1', limit: '20' } }));

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledTimes(9);
    expect(maxConcurrentReads).toBe(8);
  });

  it('returns pinned lesson progress and rejects a path outside the Creator catalog', async () => {
    const recent = new Date('2026-11-16T10:00:00.000Z');
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue([
      makePathRegistration('learner-1', [{ contentId: courseOneId, learnedCourseVersionId: versionOneId }], recent),
    ]);
    creatorPrisma.enrollment.findMany.mockResolvedValue([
      { id: 'enrollment-1', userId: 'learner-1', courseId: courseOneId, courseVersionId: versionOneId, enrolledAt: recent },
    ]);
    creatorPrisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', lessonVersionId: lessonOneId, stableLessonKey: 'lesson:intro', completedAt: recent },
      { enrollmentId: 'enrollment-1', lessonVersionId: 'old-lesson-version', stableLessonKey: 'lesson:intro', completedAt: new Date('2026-11-17T10:00:00.000Z') },
    ]);
    creatorPrisma.lessonResumeState.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', lessonVersionId: lessonOneId, stableLessonKey: 'lesson:intro', positionSec: 42, updatedAt: recent },
      { enrollmentId: 'enrollment-1', lessonVersionId: 'old-lesson-version', stableLessonKey: 'lesson:intro', positionSec: 99, updatedAt: new Date('2026-11-17T10:00:00.000Z') },
    ]);
    creatorPrisma.completionDecision.findMany.mockResolvedValue([
      { enrollmentId: 'enrollment-1', courseVersionId: versionOneId, outcome: 'INELIGIBLE', evaluatedAt: recent },
    ]);

    const detail: any = await creatorLearners.getCreatorLearnerDetail(creatorRequest({
      params: { learnerId: 'learner-1' },
      query: { pathId: pathOneId },
    }));
    expect(detail).toMatchObject({ success: true, data: { paths: [{
      pathId: pathOneId,
      contents: [{
        contentId: courseOneId, courseVersionId: versionOneId, progressPercent: 100,
        lessons: [{ lessonId: lessonOneId, status: 'COMPLETED', progressSeconds: 42, completedAt: recent.toISOString() }],
      }],
    }] } });

    const unowned: any = await creatorLearners.getCreatorLearnerDetail(creatorRequest({
      params: { learnerId: 'learner-1' }, query: { pathId: '99999999-9999-4999-8999-999999999999' },
    }));
    expect(unowned).toMatchObject({ success: false, code: 404 });
    expect(creatorPrisma.enrollment.findMany).toHaveBeenCalledTimes(1);
  });

  it('validates bounded reminder text, control characters, and stable idempotency before any lookup', async () => {
    const invalidRequests = [
      { courseId: courseOneId, title: '  ', body: 'Please continue' },
      { courseId: courseOneId, title: 'a'.repeat(121), body: 'Please continue' },
      { courseId: courseOneId, title: 'Continue learning', body: 'a'.repeat(1001) },
      { courseId: courseOneId, title: 'Continue\u0001learning', body: 'Please continue' },
    ];
    for (const body of invalidRequests) {
      const response: any = await creatorLearners.sendCreatorLearnerReminder(creatorRequest({
        params: { learnerId: 'learner-1' }, body, idempotencyKey: '7f9df98d-b065-48c5-9ddd-fc50625243f4',
      }));
      expect(response).toMatchObject({ success: false, code: 400 });
    }
    const invalidKey: any = await creatorLearners.sendCreatorLearnerReminder(creatorRequest({
      params: { learnerId: 'learner-1' },
      body: { courseId: courseOneId, title: 'Continue learning', body: 'Please continue' },
      idempotencyKey: 'not-a-uuid',
    }));
    expect(invalidKey).toMatchObject({ success: false, code: 400 });
    expect(creatorPrisma.enrollment.findFirst).not.toHaveBeenCalled();
    expect(notificationClientMock.sendCreatorLearningReminder).not.toHaveBeenCalled();
  });

  it('uses bounded Auth batches when filtering beyond the first hundred learners', async () => {
    const now = new Date();
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue(Array.from({ length: 101 }, (_, index) => (
      makePathRegistration(`learner-${index}`, [{ contentId: courseOneId, learnedCourseVersionId: versionOneId }], now)
    )));
    creatorPrisma.enrollment.findMany.mockResolvedValue(Array.from({ length: 101 }, (_, index) => ({
      id: `enrollment-${index}`, userId: `learner-${index}`, courseId: courseOneId, courseVersionId: versionOneId, enrolledAt: now,
    })));
    authClientMock.getUsersBatch.mockImplementation(async (userIds: string[]) => Object.fromEntries(
      userIds.map((userId) => [userId, { name: `Learner ${userId.split('-')[1]}`, email: `${userId}@example.test`, username: null, role: 'LEARNER' }]),
    ));
    const response: any = await creatorLearners.listCreatorLearners(creatorRequest({ query: { pathId: pathOneId, search: 'Learner 100' } }));
    expect(response).toMatchObject({ success: true, data: { pagination: { total: 1 } } });
    expect(response.data.learners).toMatchObject([{ learnerId: 'learner-100', displayName: 'Learner 100' }]);
    expect(authClientMock.getUsersBatch.mock.calls.map(([userIds]) => userIds.length)).toEqual([100, 1]);
  });

  it('returns an explicit capacity response instead of a truncated filtered total', async () => {
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue(Array.from({ length: 5001 }, (_, index) => (
      makePathRegistration(`learner-${index}`, [{ contentId: courseOneId, learnedCourseVersionId: versionOneId }])
    )));
    const response: any = await creatorLearners.listCreatorLearners(creatorRequest({ query: { pathId: pathOneId, search: 'needle' } }));
    expect(response).toMatchObject({ success: false, code: 422, data: null });
    expect(creatorPrisma.creatorPathEnrollmentManifest.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 5001 }));
    expect(authClientMock.getUsersBatch).not.toHaveBeenCalled();
  });

  it('dispatches reminders only for an active owned enrollment with the stable command id', async () => {
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue([
      makePathRegistration('learner-1', [{ contentId: courseOneId, learnedCourseVersionId: versionOneId }]),
    ]);
    creatorPrisma.enrollment.findFirst.mockResolvedValue({ id: 'enrollment-1', courseVersionId: versionOneId });
    notificationClientMock.sendCreatorLearningReminder.mockResolvedValue({ outcome: 'OPTED_OUT' });
    const commandId = '7f9df98d-b065-48c5-9ddd-fc50625243f4';
    const response: any = await creatorLearners.sendCreatorLearnerReminder(creatorRequest({
      params: { learnerId: 'learner-1' },
      body: { courseId: courseOneId, title: '  Tiếp tục bài học nhé  ', body: '  Mình có thể hỗ trợ nếu bạn cần.  ' },
      idempotencyKey: commandId,
    }));
    expect(creatorPrisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'learner-1', courseId: courseOneId, revokedAt: null },
    }));
    expect(notificationClientMock.sendCreatorLearningReminder).toHaveBeenCalledWith({
      commandId, creatorId: 'creator-1', learnerId: 'learner-1', courseId: courseOneId,
      title: 'Tiếp tục bài học nhé', body: 'Mình có thể hỗ trợ nếu bạn cần.',
    }, 'trace-creator-learners');
    expect(response).toMatchObject({ success: true, code: 200, data: { outcome: 'OPTED_OUT' } });
    expect(response.message).toMatch(/không nhận lời nhắc/i);

    creatorPrisma.enrollment.findFirst.mockResolvedValue(null);
    const inactive: any = await creatorLearners.sendCreatorLearnerReminder(creatorRequest({
      params: { learnerId: 'learner-1' },
      body: { courseId: courseOneId, title: 'Tiếp tục học', body: 'Hãy quay lại khi thuận tiện.' },
      idempotencyKey: commandId,
    }));
    expect(inactive).toMatchObject({ success: false, code: 404 });
    expect(notificationClientMock.sendCreatorLearningReminder).toHaveBeenCalledTimes(1);
  });

  it('rejects reminders when the active enrollment completed its pinned course version', async () => {
    creatorPrisma.creatorPathEnrollmentManifest.findMany.mockResolvedValue([
      makePathRegistration('learner-1', [{ contentId: courseOneId, learnedCourseVersionId: versionOneId }]),
    ]);
    creatorPrisma.enrollment.findFirst.mockResolvedValue({ id: 'enrollment-1', courseVersionId: versionOneId });
    creatorPrisma.completionDecision.findFirst.mockResolvedValue({ outcome: 'COMPLETED' });

    const response: any = await creatorLearners.sendCreatorLearnerReminder(creatorRequest({
      params: { learnerId: 'learner-1' },
      body: { courseId: courseOneId, title: 'Tiếp tục học', body: 'Hãy quay lại khi thuận tiện.' },
      idempotencyKey: '7f9df98d-b065-48c5-9ddd-fc50625243f4',
    }));

    expect(creatorPrisma.completionDecision.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { enrollmentId: 'enrollment-1', courseVersionId: versionOneId },
      orderBy: { evaluatedAt: 'desc' },
    }));
    expect(response).toMatchObject({ success: false, code: 422, data: null });
    expect(response.message).toBe('Không thể gửi lời nhắc cho Content đã hoàn thành.');
    expect(notificationClientMock.sendCreatorLearningReminder).not.toHaveBeenCalled();
  });
});
