import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { LearningController } from '../../src/learning/learning.controller.js';

const authClientMock = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  getUsersBatch: vi.fn().mockResolvedValue({}),
}));
const courseClientMock = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getLessonById: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

const paymentClientMock = vi.hoisted(() => ({
  getPaymentEntitlementEvidence: vi.fn(),
}));

const outboxMock = vi.hoisted(() => ({
  enqueueQaQuestionCreatedOutbox: vi.fn(),
  enqueueQaAnswerCreatedOutbox: vi.fn(),
}));

vi.mock('../../src/lib/course-client.js', () => courseClientMock);
vi.mock('../../src/lib/auth-client.js', () => authClientMock);
vi.mock('../../src/lib/payment-client.js', () => paymentClientMock);
vi.mock('../../src/lib/outbox.js', () => outboxMock);

describe('LearningController Certificate & Invariant Evaluation (TDD / ARC-115)', () => {
  let controller: LearningController;
  let mockPrisma: any;
  let completionService: any;

  beforeEach(() => {
    vi.clearAllMocks();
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
      },
      lessonResumeState: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), upsert: vi.fn() },
      lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), create: vi.fn() },
      enrollment: {
        findUnique: vi.fn(),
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
        update: vi.fn(),
      },
      answer: { create: vi.fn() },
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
      user: { userId: 'instructor-1', userRole: 'CREATOR' }, body: { content: 'Câu trả lời' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(authClientMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('instructor-1', 'CREATOR', 'trace-answer');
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
      where: expect.objectContaining({
        AND: [{ OR: [{ courseVersionId: 'version-2' }, { courseVersionId: null }] }],
      }),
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
      id: 'question-v1', userId: 'other-learner', courseVersionId: 'version-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-qa-cross-version' }, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Cross-version reply' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-qa-cross-version' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
  });

  it('allows a learner on the exact pinned version to reply to its thread', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v2', userId: 'other-learner', courseVersionId: 'version-2', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-v2', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v2' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v2/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Same-version reply' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.$queryRaw).toHaveBeenCalled();
    expect(mockPrisma.answer.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'learner-v2', enrollmentId: 'enrollment-v2' }),
    }));
  });

  it('blocks an author from replying to their historical explicit-version thread after moving versions', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', userId: 'learner-v2', courseVersionId: 'version-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Follow-up on my question' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });

  it('keeps null-version legacy threads replyable for an enrollment pinned to a legacy version', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'legacy-question', userId: 'other-learner', courseVersionId: null, isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'enrollment-v2', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseVersionById.mockResolvedValue({ id: 'version-2', courseId: 'course-1', creatorContent: null });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-legacy', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'legacy-question' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/legacy-question/answers',
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Legacy-compatible reply' },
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
      user: { userId: 'learner-v2', userRole: 'STUDENT' }, body: { content: 'Reply under NONE' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'CREATOR'] as const)('preserves %s replies to threads from another learner version', async (role) => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', userId: 'learner-1', courseVersionId: 'version-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: 'staff-enrollment', courseVersionId: 'version-2', revokedAt: null,
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'instructor-1' });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-staff', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: role === 'ADMIN' ? 'admin-1' : 'instructor-1', userRole: role }, body: { content: 'Owner/Admin answer' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.answer.create).toHaveBeenCalled();
  });

  it.each([
    ['version changed', { id: 'enrollment-1', courseVersionId: 'version-2', revokedAt: null }],
    ['revoked', { id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: new Date('2026-10-03T10:00:00.000Z') }],
  ] as const)('rejects an answer if enrollment is %s during the write', async (_case, currentEnrollment) => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-v1', userId: 'other-learner', courseVersionId: 'version-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique
      .mockResolvedValueOnce({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null })
      .mockResolvedValueOnce(currentEnrollment);

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-qa-write-conflict' }, params: { courseId: 'course-1', questionId: 'question-v1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-v1/answers',
      user: { userId: 'learner-1', userRole: 'STUDENT' }, body: { content: 'Concurrent reply' },
    });

    expect(response).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-qa-write-conflict' });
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
      id: 'question-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-revoked-answer' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: creatorRole }, body: { content: 'Câu trả lời' },
    });

    expect(response).toMatchObject({ success: false, code: statusCode, data: null, trace_id: 'trace-revoked-answer' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('keeps an enrolled Creator answering an unrelated course as a learner', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'another-creator' });
    mockPrisma.answer.create.mockResolvedValue({ id: 'answer-learner', createdAt: new Date('2026-10-03T10:00:00.000Z') });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-creator-as-learner' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Learner discussion reply' },
    });

    expect(response).toMatchObject({ success: true, code: 201 });
    expect(mockPrisma.answer.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'creator-1', enrollmentId: 'creator-enrollment', isInstructor: false }),
    }));
    expect(authClientMock.checkCreatorMutationEligibility).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('returns 503 when Course is unavailable while resolving a Creator answer owner', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockRejectedValue(new ServiceUnavailableException('Course dependency unavailable'));

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-course-unavailable' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Answer while Course owner is unknown' },
    });

    expect(response).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-course-unavailable' });
    expect(courseClientMock.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('returns 404 without writing when Course confirms the Creator answer owner is missing', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue(null);

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-course-missing' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Answer when course is missing' },
    });

    expect(response).toMatchObject({ success: false, code: 404, data: null, trace_id: 'trace-course-missing' });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
    expect(mockPrisma.question.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueueQaAnswerCreatedOutbox).not.toHaveBeenCalled();
  });

  it('returns 503 without classifying or writing a Creator answer when Course omits its owner ID', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', userId: 'learner-1', courseVersionId: 'version-1', lessonId: 'lesson-1', isHidden: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'creator-enrollment', courseVersionId: 'version-1', revokedAt: null });
    courseClientMock.getCourseById.mockResolvedValue({
      id: 'course-1', title: 'Course', totalLessons: 3, instructorId: '   ',
    });

    const response = await controller.createAnswer({
      headers: { 'x-trace-id': 'trace-course-owner-malformed' }, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers',
      user: { userId: 'creator-1', userRole: 'CREATOR' }, body: { content: 'Answer with unknown owner' },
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

  it('preserves private thread access for its author without an owner authorization lookup', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'creator-1', isHidden: false, answers: [],
    });
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', title: 'Course', instructorId: 'creator-1' });

    const response = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-thread-author' }, params: { questionId: 'question-1' }, query: {},
      method: 'GET', url: '/api/qa/question-1', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseById).not.toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
  });

  it('preserves admin private thread access without an owner authorization lookup', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', userId: 'learner-1', isHidden: false, answers: [],
    });
    courseClientMock.getCourseById.mockResolvedValue(null);

    const response = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-thread-admin' }, params: { questionId: 'question-1' }, query: {},
      method: 'GET', url: '/api/qa/question-1', user: { userId: 'admin-1', userRole: 'ADMIN' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseById).not.toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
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
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });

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
    expect(courseClientMock.getCourseVersionById).toHaveBeenCalledTimes(1);
    expect(mockPrisma.question.findMany.mock.calls.at(-1)?.[0].where).not.toHaveProperty('OR');
    expect(courseClientMock.getCourseById).not.toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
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
    courseClientMock.getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });

    const response = await controller.listQuestions({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(courseClientMock.getCourseVersionById).not.toHaveBeenCalled();
    expect(mockPrisma.question.findMany.mock.calls[0][0].where).not.toHaveProperty('OR');
  });
});
