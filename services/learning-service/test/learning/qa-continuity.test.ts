import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LearningController } from '../../src/learning/learning.controller.js';
import * as courseClient from '../../src/lib/course-client.js';
import * as authClient from '../../src/lib/auth-client.js';

vi.mock('../../src/lib/course-client.js', () => ({
  getCourseById: vi.fn(),
  getLessonById: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

vi.mock('../../src/lib/auth-client.js', () => ({
  getUserDisplayName: vi.fn(),
  getUsersBatch: vi.fn(),
}));

describe('LearningController - student Q&A continuity', () => {
  let controller: LearningController;
  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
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
      },
    };
    vi.mocked(authClient.getUsersBatch).mockResolvedValue({
      'student-1': { name: 'Nguyễn Văn A', email: 'a@example.com', role: 'STUDENT' },
      'instructor-1': { name: 'Giảng viên', email: 'instructor@example.com', role: 'INSTRUCTOR' },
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
        answers: { none: {} },
      }),
      skip: 10,
      take: 10,
    }));
  });

  it('returns an owned question as a deep-linkable thread with course and lesson context', async () => {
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
      answers: [{
        id: 'answer-1',
        userId: 'instructor-1',
        userRole: 'INSTRUCTOR',
        content: 'Em mở tab thực hành nhé.',
        isInstructor: true,
        isHidden: false,
        createdAt: new Date('2026-08-30T11:00:00.000Z'),
      }],
    });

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
      answers: [expect.objectContaining({ userName: 'Giảng viên', isInstructor: true })],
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
      body: { title: 'Question', content: 'Content', lessonId },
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
      headers: {}, params: { courseId: 'course-1' }, query: {}, body: { title: 'Question', content: 'Content' },
      method: 'POST', url: '/api/courses/course-1/qa', user: { userId: 'student-1', userRole: 'STUDENT' },
    });
    expect(response).toMatchObject({ success: false, code: 503 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('denies a reply to an explicit NONE version without changing the thread', async () => {
    mockPrisma.question.findFirst.mockResolvedValue({ id: 'question-1', courseId: 'course-1', courseVersionId: 'version-1', isHidden: false });
    mockPrisma.enrollment = { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-1', courseVersionId: 'version-1' }) };
    mockPrisma.$transaction = vi.fn();
    vi.mocked(courseClient.getCourseVersionById).mockResolvedValue({ id: 'version-1', courseId: 'course-1', versionNumber: 1, sections: [], creatorContent: {
      schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], resources: [], sources: [], support: { mode: 'NONE' },
    } });
    const response: any = await controller.createAnswer({ headers: {}, params: { courseId: 'course-1', questionId: 'question-1' }, query: {}, body: { content: 'Answer' },
      method: 'POST', url: '/api/courses/course-1/qa/question-1/answers', user: { userId: 'student-1', userRole: 'STUDENT' } });
    expect(response).toMatchObject({ success: false, code: 403 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });
});
