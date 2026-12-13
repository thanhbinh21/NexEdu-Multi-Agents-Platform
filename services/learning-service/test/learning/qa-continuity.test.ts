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
  getUserDisplayName: vi.fn(),
  getUsersBatch: vi.fn(),
}));

describe('LearningController - student Q&A continuity', () => {
  let controller: LearningController;
  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      enrollment: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'version-1' }]),
      },
      question: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'question-1',
            courseId: 'course-1',
            courseVersionId: 'version-1',
            lessonId: 'lesson-1',
            enrollmentId: 'enrollment-1',
            userId: 'student-1',
            title: 'Làm sao chạy bài thực hành?',
            content: 'Em chưa thấy nút chạy.',
            isAnswered: false,
            isHidden: false,
            createdAt: new Date('2026-08-30T10:00:00.000Z'),
            updatedAt: new Date('2026-08-30T10:00:00.000Z'),
            answers: [],
          },
        ]),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      answer: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
      },
      qaQuestionActivity: { create: vi.fn().mockResolvedValue({ id: 'activity-1', createdAt: new Date('2026-08-30T10:00:00.000Z') }) },
      creatorQuestionRead: { upsert: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      creatorQuestionNote: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn() },
      $queryRaw: vi.fn(),
      $transaction: vi.fn((cb) => cb(mockPrisma)),
    };
    vi.mocked(authClient.getUsersBatch).mockResolvedValue({
      'student-1': { name: 'Nguyễn Văn A', email: 'a@example.com', role: 'STUDENT' },
      'instructor-1': { name: 'Creator', email: 'creator@example.com', role: 'CREATOR' },
    });
    vi.mocked(courseClient.getCourseById).mockResolvedValue({
      id: 'course-1',
      title: 'NestJS Masterclass',
      slug: 'nestjs-masterclass',
      instructorId: 'instructor-1',
      price: 0,
      status: 'PUBLISHED',
      totalLessons: 1,
    });
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1',
      courseId: 'course-1',
      versionNumber: 1,
      sections: [{ lessons: [{ id: 'lesson-1', stableLessonKey: 'lesson:lesson-1', title: 'Cài đặt môi trường' }] }],
    });
    controller = new LearningController(mockPrisma, {} as any);
  });

  it('lists the authenticated learner questions with status filters and pagination', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    const response: any = await controller.listMyQuestions({
      headers: { 'x-trace-id': 'trace-qa-list' },
      params: {},
      query: { status: 'open', page: '2', limit: '10' },
      method: 'GET',
      url: '/api/qa/my',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-qa-list' });
    expect(response.data).toMatchObject({
      status: 'open',
      pagination: { page: 2, limit: 10, total: 1, totalPages: 1 },
    });
    expect(mockPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        userId: 'student-1',
        isHidden: false,
        state: { in: ['PENDING', 'FOLLOW_UP'] },
      }),
      skip: 10,
      take: 10,
    }));
  });

  it('returns an owned question as a deep-linkable thread with course and lesson context', async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null });
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      lessonId: 'lesson-1',
      enrollmentId: 'enrollment-1',
      userId: 'student-1',
      title: 'Làm sao chạy bài thực hành?',
      content: 'Em chưa thấy nút chạy.',
      isAnswered: true,
      isHidden: false,
      createdAt: new Date('2026-08-30T10:00:00.000Z'),
      updatedAt: new Date('2026-08-30T10:00:00.000Z'),
    });
    mockPrisma.answer.findMany.mockResolvedValue([{
      id: 'answer-1',
      userId: 'instructor-1',
      userRole: 'CREATOR',
      content: 'Em mở tab thực hành nhé.',
      isInstructor: true,
      isOfficialAnswer: true,
      isHidden: false,
      createdAt: new Date('2026-08-30T11:00:00.000Z'),
    }]);
    mockPrisma.answer.count.mockResolvedValue(1);

    const response: any = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-qa-detail' },
      params: { questionId: 'question-1' },
      query: {},
      method: 'GET',
      url: '/api/qa/question-1',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, trace_id: 'trace-qa-detail' });
    expect(response.data).toMatchObject({
      id: 'question-1',
      courseTitle: 'NestJS Masterclass',
      courseSlug: 'nestjs-masterclass',
      lessonTitle: 'Cài đặt môi trường',
      userName: 'Nguyễn Văn A',
      answers: [expect.objectContaining({ userName: 'Creator', userRole: 'CREATOR', isCreator: true, isInstructor: true })],
    });
  });

  it('does not expose a question thread to an unrelated learner', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1',
      courseId: 'course-1',
      userId: 'student-owner',
      isHidden: false,
      answers: [],
    });

    const response: any = await controller.getQuestion({
      headers: { 'x-trace-id': 'trace-qa-forbidden' },
      params: { questionId: 'question-1' },
      query: {},
      method: 'GET',
      url: '/api/qa/question-1',
      user: { userId: 'student-other', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-qa-forbidden' });
  });

  it.each([undefined, 'lesson-1'])('denies explicit NONE support before creating a question or notification (lesson=%s)', async (lessonId) => {
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' }) };
    mockPrisma.$transaction = vi.fn();
    const version = await courseClient.getCourseVersionById('version-1');
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({ ...version!, creatorContent: {
      schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1',
      tips: [], resources: [], sources: [], support: { mode: 'NONE' },
    } });
    const response: any = await controller.createQuestion({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { title: 'Question', content: 'Content', lessonId, idempotencyKey: '33333333-3333-4333-8333-333333333333' },
      method: 'POST', url: '/api/courses/course-1/qa',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });
    expect(response).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('fails closed when the pinned support policy owner is unavailable', async () => {
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' }) };
    mockPrisma.$transaction = vi.fn();
    vi.mocked(courseClient.getCourseVersionById).mockRejectedValue(new Error('Owner unavailable'));
    const response: any = await controller.createQuestion({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { title: 'Question', content: 'Content', idempotencyKey: '33333333-3333-4333-8333-333333333333' },
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });
    expect(response).toMatchObject({ success: false, code: 503 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('denies new Q&A when the pinned CourseVersion support promise is explicitly NONE', async () => {
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) };
    mockPrisma.$transaction = vi.fn();
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [],
        supportPromise: { hasDirectSupport: false, supportedTypes: [] } },
    });

    const response: any = await controller.createQuestion({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { title: 'Question', content: 'Content', idempotencyKey: '33333333-3333-4333-8333-333333333333' },
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects querying another courseVersionId than the learner pinned CourseVersion', async () => {
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) };
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [{ lessons: [{ id: 'lesson-1', stableLessonKey: 'lesson:lesson-1' }] }], creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [],
        supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] } },
    });
    mockPrisma.question.findMany.mockResolvedValue([]);

    const mismatch: any = await controller.listQuestions({
      headers: {}, params: { courseId: 'course-1' }, query: { q: 'retry', courseVersionId: 'version-2', lessonId: 'lesson-1' },
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });
    expect(mismatch).toMatchObject({ success: false, code: 409 });

    const response: any = await controller.listQuestions({
      headers: {}, params: { courseId: 'course-1' }, query: { q: 'retry', courseVersionId: 'version-1', lessonId: 'lesson-1' },
      method: 'GET', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200 });
    expect(mockPrisma.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        courseId: 'course-1', courseVersionId: 'version-1', lessonId: 'lesson-1',
        OR: [
          { title: { contains: 'retry', mode: 'insensitive' } },
          { content: { contains: 'retry', mode: 'insensitive' } },
        ],
      }),
    }));
  });

  it('replays the same question idempotency key without creating another thread or notification', async () => {
    const question = {
      id: 'question-1', courseId: 'course-1', courseVersionId: 'version-1', lessonId: null,
      creatorPathId: null, creatorPathRevision: null, videoTimestampSeconds: null,
      enrollmentId: 'enrollment-1', userId: 'student-1', title: 'Retry question', content: 'Same request content.',
      isAnswered: false, isHidden: false, createdAt: new Date(),
    };
    mockPrisma.question.findUnique.mockResolvedValue(question);
    mockPrisma.question.create = vi.fn();
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) };
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [],
        supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] } },
    });

    const response: any = await controller.createQuestion({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { idempotencyKey: '11111111-1111-4111-8111-111111111111', title: 'Retry question', content: 'Same request content.' },
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { id: 'question-1' } });
    expect(mockPrisma.question.create).not.toHaveBeenCalled();
  });

  it('replays the same answer idempotency key without inserting a duplicate answer', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', courseVersionId: 'version-1', userId: 'student-1',
      lessonId: 'lesson-1', isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) };
    mockPrisma.answer.findUnique.mockResolvedValue({ id: 'answer-1', userId: 'student-1', questionId: 'question-1', content: 'I found the setting.' });
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [],
        supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] } },
    });

    const response: any = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      body: { content: 'I found the setting.', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: { id: 'answer-1' } });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });

  it('rejects reusing a question idempotency key for different content', async () => {
    mockPrisma.question.findUnique.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', courseVersionId: 'version-1', lessonId: null,
      creatorPathId: null, creatorPathRevision: null, videoTimestampSeconds: null,
      userId: 'student-1', title: 'Original title', content: 'Original request content.',
    });
    mockPrisma.question.create = vi.fn();
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) };
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [],
        supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] } },
    });

    const response: any = await controller.createQuestion({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { idempotencyKey: '11111111-1111-4111-8111-111111111111', title: 'Changed title', content: 'Different request content.' },
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 409 });
    expect(mockPrisma.question.create).not.toHaveBeenCalled();
  });

  it('rejects reusing an answer idempotency key for different content', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({
      id: 'question-1', courseId: 'course-1', courseVersionId: 'version-1', userId: 'student-1', lessonId: null, isHidden: false, deletedAt: null,
    });
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: null }) };
    mockPrisma.answer.findUnique.mockResolvedValue({ id: 'answer-1', userId: 'student-1', questionId: 'question-1', content: 'Original answer content.' });
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({
      id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: null,
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2', requiredLessonKeys: [], requiredAssessmentKeys: [],
        supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] } },
    });

    const response: any = await controller.createAnswer({
      headers: {}, params: { courseId: 'course-1', questionId: 'question-1' }, query: {},
      body: { content: 'Different answer content.', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 409 });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });

  it('blocks a revoked enrollment before question creation', async () => {
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1', revokedAt: new Date() }) };

    const response: any = await controller.createQuestion({
      headers: {}, params: { courseId: 'course-1' }, query: {},
      body: { title: 'Question', content: 'A valid question body.', idempotencyKey: '33333333-3333-4333-8333-333333333333' },
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('denies a reply to an explicit NONE version without changing the thread', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({ id: 'question-1', courseId: 'course-1', courseVersionId: 'version-1', isHidden: false });
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' }) };
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({ id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: {
      schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], resources: [], sources: [], support: { mode: 'NONE' },
    } });
    const response: any = await controller.createAnswer({ headers: {}, params: { courseId: 'course-1', questionId: 'question-1' }, query: {}, body: { content: 'Answer', idempotencyKey: '44444444-4444-4444-8444-444444444444' },
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers', user: { userId: 'student-1', userRole: 'STUDENT' } });
    expect(response).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.answer.create).not.toHaveBeenCalled();
  });
});
