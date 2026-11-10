import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LearningController } from '../../src/modules/learning/learning.controller.js';
import * as courseClient from '../../src/infrastructure/clients/course-client.js';
import * as authClient from '../../src/infrastructure/clients/auth-client.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseById: vi.fn(),
  getLessonById: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(),
  getUserDisplayName: vi.fn(),
  getUsersBatch: vi.fn(),
}));

describe('Learning Course FAQ API', () => {
  let controller: LearningController;
  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      enrollment: { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) },
      courseFaq: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      courseFaqReport: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
      question: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), findUnique: vi.fn() },
      answer: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), findUnique: vi.fn() },
      $transaction: vi.fn(async (work: (tx: any) => Promise<unknown>) => work(mockPrisma)),
    };
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [{ lessons: [{ id: 'lesson-1', stableLessonKey: 'lesson:lesson-1' }] }],
      creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [], supportPromise: { hasDirectSupport: false, supportedTypes: [] } },
    });
    vi.mocked(courseClient.getCourseById).mockResolvedValue({
      id: 'course-1', instructorId: 'creator-1', title: 'Course', slug: 'course', price: 0, status: 'PUBLISHED', totalLessons: 1,
    } as any);
    vi.mocked(authClient.checkCreatorMutationEligibility).mockResolvedValue({ allowed: true, statusCode: 200, message: 'Active' } as any);
    controller = new LearningController(mockPrisma, {} as any);
  });

  it('reads FAQ from the active enrollment pin and omits private source metadata', async () => {
    mockPrisma.courseFaq.findMany.mockResolvedValue([{
      id: 'faq-1', courseId: 'course-1', courseVersionId: 'version-1', lessonId: 'lesson-1',
      question: 'How do retries work?', answer: 'Use a bounded retry policy.', revision: 2, displayOrder: 1,
      isPublished: true, sourceQuestionId: 'private-question-1', sourceAnswerId: 'private-answer-1',
      hiddenAt: null, createdById: 'creator-1', updatedById: 'creator-1', updatedAt: new Date('2026-10-22T00:00:00.000Z'),
    }]);
    mockPrisma.question.findMany.mockResolvedValue([{ id: 'private-question-1', courseId: 'course-1', courseVersionId: 'version-1' }]);
    mockPrisma.answer.findMany.mockResolvedValue([{ id: 'private-answer-1', questionId: 'private-question-1' }]);

    const response: any = await controller.listCourseFaqs({
      headers: { 'x-trace-id': 'trace-faq-list' }, params: { courseId: 'course-1' },
      query: { courseVersionId: 'version-2' }, method: 'GET', url: '/api/courses/course-1/faqs',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-faq-list' });
    expect(mockPrisma.courseFaq.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ courseId: 'course-1', courseVersionId: 'version-1', isPublished: true, hiddenAt: null }),
    }));
    expect(response.data[0]).toMatchObject({ id: 'faq-1', question: 'How do retries work?', answer: 'Use a bounded retry policy.' });
    expect(response.data[0]).not.toHaveProperty('sourceQuestionId');
    expect(response.data[0]).not.toHaveProperty('sourceAnswerId');
    expect(response.data[0]).not.toHaveProperty('createdById');
  });

  it('requires active Creator ownership to create a draft FAQ and binds its CourseVersion', async () => {
    const faq = {
      id: 'faq-1', courseId: 'course-1', courseVersionId: 'version-1', question: 'How does this work?', answer: 'Like this.',
      revision: 0, displayOrder: 0, isPublished: false, hiddenAt: null, createdById: 'creator-1', updatedById: 'creator-1',
    };
    mockPrisma.courseFaq.create.mockResolvedValue(faq);
    const response: any = await controller.createCourseFaq({
      headers: { 'x-trace-id': 'trace-faq-create' }, params: { courseId: 'course-1' }, query: {},
      body: { commandId: '11111111-1111-4111-8111-111111111111', courseVersionId: 'version-1', question: 'How does this work?', answer: 'Like this.', lessonId: 'lesson-1' },
      method: 'POST', url: '/api/courses/course-1/faqs', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: true, code: 201, data: { id: 'faq-1', revision: 0 } });
    expect(courseClient.getCourseById).toHaveBeenCalledWith('course-1', { throwOnUnavailable: true });
    expect(authClient.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', 'trace-faq-create');
    expect(mockPrisma.courseFaq.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ courseId: 'course-1', courseVersionId: 'version-1', lessonId: 'lesson-1', createdById: 'creator-1', clientRequestId: '11111111-1111-4111-8111-111111111111' }),
    }));
  });

  it('rejects a source thread from a different CourseVersion', async () => {
    mockPrisma.question.findFirst.mockResolvedValue(null);
    const response: any = await controller.createCourseFaq({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: {
        commandId: '66666666-6666-4666-8666-666666666666', courseVersionId: 'version-1',
        question: 'How does this work?', answer: 'Follow these steps.',
        sourceQuestionId: 'question-version-2', sourceAnswerId: 'answer-version-2',
      },
      method: 'POST', url: '/api/courses/course-1/faqs', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 409 });
    expect(mockPrisma.question.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ courseId: 'course-1', courseVersionId: 'version-1', id: 'question-version-2' }),
    }));
    expect(mockPrisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('returns 409 on a stale FAQ revision without overwriting editorial input', async () => {
    mockPrisma.courseFaq.findUnique.mockResolvedValue({
      id: 'faq-1', courseId: 'course-1', courseVersionId: 'version-1', revision: 4, hiddenAt: null,
    });
    mockPrisma.courseFaq.updateMany.mockResolvedValue({ count: 0 });

    const response: any = await controller.updateCourseFaq({
      headers: { 'x-trace-id': 'trace-faq-stale' }, params: { courseId: 'course-1', faqId: 'faq-1' }, query: {},
      body: { expectedRevision: 3, question: 'Local edit', answer: 'Local answer', isPublished: true, displayOrder: 2 },
      method: 'PUT', url: '/api/courses/course-1/faqs/faq-1', user: { userId: 'admin-1', userRole: 'ADMIN' },
    });

    expect(response).toMatchObject({ success: false, code: 409, data: null, trace_id: 'trace-faq-stale' });
    expect(mockPrisma.courseFaq.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'faq-1', revision: 3 }),
    }));
  });

  it('denies an unowned course before checking credential or writing FAQ', async () => {
    vi.mocked(courseClient.getCourseById).mockResolvedValue({
      id: 'course-1', instructorId: 'creator-owner', title: 'Course', slug: 'course', price: 0, status: 'PUBLISHED', totalLessons: 1,
    } as any);
    const response: any = await controller.createCourseFaq({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { commandId: '33333333-3333-4333-8333-333333333333', courseVersionId: 'version-1', question: 'How does this work?', answer: 'Follow these steps.' },
      method: 'POST', url: '/api/courses/course-1/faqs', user: { userId: 'creator-other', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 403 });
    expect(authClient.checkCreatorMutationEligibility).not.toHaveBeenCalled();
    expect(mockPrisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('denies a pending or suspended Creator credential even for the course owner', async () => {
    vi.mocked(authClient.checkCreatorMutationEligibility).mockResolvedValue({ allowed: false, statusCode: 403, message: 'Creator credential is not active' } as any);
    const response: any = await controller.createCourseFaq({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { commandId: '44444444-4444-4444-8444-444444444444', courseVersionId: 'version-1', question: 'How does this work?', answer: 'Follow these steps.' },
      method: 'POST', url: '/api/courses/course-1/faqs', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 403, message: 'Creator credential is not active' });
    expect(mockPrisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('does not expose published FAQ when its source thread or official answer was hidden', async () => {
    mockPrisma.courseFaq.findMany.mockResolvedValue([{
      id: 'faq-1', courseId: 'course-1', courseVersionId: 'version-1', question: 'How?', answer: 'Like this.',
      isPublished: true, hiddenAt: null, sourceQuestionId: 'hidden-question', sourceAnswerId: 'hidden-answer',
    }]);
    mockPrisma.question.findMany.mockResolvedValue([]);
    mockPrisma.answer.findMany.mockResolvedValue([]);

    const response: any = await controller.listCourseFaqs({
      headers: {}, params: { courseId: 'course-1' }, query: {}, method: 'GET', url: '/api/courses/course-1/faqs',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: [] });
  });

  it('returns unavailable when Course owner lookup fails instead of treating the Creator as unauthorized', async () => {
    vi.mocked(courseClient.getCourseById).mockRejectedValue(new Error('Course service unavailable'));
    const response: any = await controller.createCourseFaq({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { commandId: '55555555-5555-4555-8555-555555555555', courseVersionId: 'version-1', question: 'How does this work?', answer: 'Follow these steps.' },
      method: 'POST', url: '/api/courses/course-1/faqs', user: { userId: 'creator-1', userRole: 'CREATOR' },
    });

    expect(response).toMatchObject({ success: false, code: 503 });
    expect(mockPrisma.courseFaq.create).not.toHaveBeenCalled();
  });

  it('hides a reported FAQ with revision compare-and-set and closes the report atomically', async () => {
    mockPrisma.courseFaqReport.findUnique.mockResolvedValue({ id: 'report-1', faqId: 'faq-1', status: 'OPEN', faq: { revision: 2 } });
    mockPrisma.courseFaq.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.courseFaqReport.updateMany.mockResolvedValue({ count: 1 });

    const response: any = await controller.resolveCourseFaqReport({
      headers: {}, params: { reportId: 'report-1' }, query: {},
      body: { action: 'HIDE', reason: 'Source answer is no longer valid', expectedRevision: 2 },
      method: 'PATCH', url: '/api/admin/course-faq-reports/report-1', user: { userId: 'admin-1', userRole: 'ADMIN' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { status: 'RESOLVED', faqId: 'faq-1' } });
    expect(mockPrisma.courseFaq.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'faq-1', revision: 2, hiddenAt: null },
      data: expect.objectContaining({ isPublished: false, hiddenById: 'admin-1', revision: { increment: 1 } }),
    }));
    expect(mockPrisma.courseFaqReport.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'report-1', status: 'OPEN' },
      data: expect.objectContaining({ status: 'RESOLVED', resolvedById: 'admin-1' }),
    }));
  });

  it('preserves an open moderation report when the FAQ revision became stale', async () => {
    mockPrisma.courseFaqReport.findUnique.mockResolvedValue({ id: 'report-1', faqId: 'faq-1', status: 'OPEN', faq: { revision: 3 } });
    mockPrisma.courseFaq.updateMany.mockResolvedValue({ count: 0 });

    const response: any = await controller.resolveCourseFaqReport({
      headers: {}, params: { reportId: 'report-1' }, query: {},
      body: { action: 'HIDE', reason: 'Source answer is no longer valid', expectedRevision: 2 },
      method: 'PATCH', url: '/api/admin/course-faq-reports/report-1', user: { userId: 'admin-1', userRole: 'ADMIN' },
    });

    expect(response).toMatchObject({ success: false, code: 409 });
    expect(mockPrisma.courseFaqReport.updateMany).not.toHaveBeenCalled();
  });
});
