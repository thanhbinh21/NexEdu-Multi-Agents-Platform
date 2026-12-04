import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LearningController } from '../../src/modules/learning/learning.controller.js';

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

describe('retired Course FAQ API and Path FAQ moderation', () => {
  let controller: LearningController;
  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      enrollment: { findUnique: vi.fn() },
      creatorPathEnrollmentManifest: { findFirst: vi.fn() },
      courseFaq: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        deleteMany: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      courseFaqReport: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      question: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), findUnique: vi.fn() },
      answer: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), findUnique: vi.fn() },
      $transaction: vi.fn(async (work: (tx: any) => Promise<unknown>) => work(mockPrisma)),
    };
    controller = new LearningController(mockPrisma, {} as any);
  });

  it('keeps historical Course FAQ rows stored but does not expose them through the retired read route', async () => {
    mockPrisma.courseFaq.findMany.mockResolvedValue([{
      id: 'faq-legacy', courseId: 'legacy-content', courseVersionId: 'legacy-version',
      question: 'Historical FAQ?', answer: 'Historical answer.', isPublished: true,
    }]);
    const response: any = await controller.listCourseFaqs({
      headers: { 'x-trace-id': 'trace-legacy-faq' }, params: { courseId: 'legacy-content' },
      query: {}, method: 'GET', url: '/api/courses/legacy-content/faqs',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(response).toMatchObject({ success: true, code: 200, data: [], trace_id: 'trace-legacy-faq' });
    expect(mockPrisma.courseFaq.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.courseFaq.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects create, update, and report commands on the retired Course FAQ routes', async () => {
    const creator = { userId: 'creator-1', userRole: 'CREATOR' };
    const createResponse: any = await controller.createCourseFaq({
      headers: {}, params: { courseId: 'legacy-content' }, query: {}, body: {},
      method: 'POST', url: '/api/courses/legacy-content/faqs', user: creator,
    });
    const updateResponse: any = await controller.updateCourseFaq({
      headers: {}, params: { courseId: 'legacy-content', faqId: 'faq-legacy' }, query: {}, body: {},
      method: 'PUT', url: '/api/courses/legacy-content/faqs/faq-legacy', user: creator,
    });
    const reportResponse: any = await controller.reportCourseFaq({
      headers: {}, params: { courseId: 'legacy-content', faqId: 'faq-legacy' }, query: {}, body: {},
      method: 'POST', url: '/api/courses/legacy-content/faqs/faq-legacy/reports',
      user: { userId: 'student-1', userRole: 'STUDENT' },
    });

    expect(createResponse).toMatchObject({ success: false, code: 403, data: null });
    expect(updateResponse).toMatchObject({ success: false, code: 403, data: null });
    expect(reportResponse).toMatchObject({ success: false, code: 403, data: null });
    expect(mockPrisma.courseFaq.create).not.toHaveBeenCalled();
    expect(mockPrisma.courseFaq.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.courseFaqReport.create).not.toHaveBeenCalled();
  });

  it('hides a reported FAQ with revision compare-and-set and closes the report atomically', async () => {
    mockPrisma.courseFaqReport.findUnique.mockResolvedValue({
      id: 'report-1', faqId: 'faq-1', status: 'OPEN', faq: { revision: 2 },
    });
    mockPrisma.courseFaq.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.courseFaqReport.updateMany.mockResolvedValue({ count: 1 });

    const response: any = await controller.resolveCourseFaqReport({
      headers: {}, params: { reportId: 'report-1' }, query: {},
      body: { action: 'HIDE', reason: 'Source answer is no longer valid', expectedRevision: 2 },
      method: 'PATCH', url: '/api/admin/course-faq-reports/report-1',
      user: { userId: 'admin-1', userRole: 'ADMIN' },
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
    mockPrisma.courseFaqReport.findUnique.mockResolvedValue({
      id: 'report-1', faqId: 'faq-1', status: 'OPEN', faq: { revision: 3 },
    });
    mockPrisma.courseFaq.updateMany.mockResolvedValue({ count: 0 });

    const response: any = await controller.resolveCourseFaqReport({
      headers: {}, params: { reportId: 'report-1' }, query: {},
      body: { action: 'HIDE', reason: 'Source answer is no longer valid', expectedRevision: 2 },
      method: 'PATCH', url: '/api/admin/course-faq-reports/report-1',
      user: { userId: 'admin-1', userRole: 'ADMIN' },
    });

    expect(response).toMatchObject({ success: false, code: 409 });
    expect(mockPrisma.courseFaqReport.updateMany).not.toHaveBeenCalled();
  });
});
