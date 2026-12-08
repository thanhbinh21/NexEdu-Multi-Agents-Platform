import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true, statusCode: 200 })),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
}));

const { CourseController } = await import('../../src/modules/course/course.controller.js');

function recorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    status(code: number) { state.status = code; return response; },
    json(body: unknown) { state.body = body; return response; },
  };
  return { state, response };
}

describe('Course exact free selector preview', () => {
  it('returns approved captions bound to the exact free video lesson version', async () => {
    const prisma: any = {
      courseVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'version-v2', price: 150, title: 'Version 2', courseId: 'course-1',
        course: { id: 'course-1', slug: 'course', title: 'Course' },
      }) },
      lessonVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'lesson-v2-free', title: 'Free video', type: 'VIDEO', content: null,
        duration: 3, isFree: true, mediaAssetId: 'asset-v2', videoUrl: null,
        sectionVersion: { id: 'section-v2', title: 'Section' },
      }) },
      sectionVersion: { findFirst: vi.fn() },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([{ language: 'vi' }]) },
    };
    const controller = new CourseController(prisma, {} as never);
    const { state, response } = recorder();

    await controller.getExactFreeSelectorPreview({
      params: { versionId: 'version-v2' },
      query: { lessonVersionId: 'lesson-v2-free' },
      headers: {},
    } as any, response);

    expect(state.status).toBe(200);
    expect(state.body.data.lesson.captions).toEqual([{
      language: 'vi', label: 'VI',
      src: '/media/api/public/preview/course-versions/version-v2/lessons/lesson-v2-free/captions/vi',
    }]);
    expect(prisma.lessonTranscript.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        lessonVersionId: 'lesson-v2-free',
        contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] }, status: 'READY', reviewStatus: 'APPROVED',
      },
    }));
  });

  it('returns captions only for exact free lessons in a selected section', async () => {
    const prisma: any = {
      courseVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'version-v3', price: 150, title: 'Version 3', courseId: 'course-1',
        course: { id: 'course-1', slug: 'course', title: 'Course' },
      }) },
      lessonVersion: { findFirst: vi.fn() },
      sectionVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'section-v3', title: 'Section', lessons: [
          { id: 'lesson-free', title: 'Free video', type: 'VIDEO', content: null, duration: 2, isFree: true, mediaAssetId: 'asset', videoUrl: null },
          { id: 'lesson-paid', title: 'Paid video', type: 'VIDEO', content: null, duration: 2, isFree: false, mediaAssetId: 'private-asset', videoUrl: null },
        ],
      }) },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([{ lessonVersionId: 'lesson-free', language: 'en' }]) },
    };
    const controller = new CourseController(prisma, {} as never);
    const { state, response } = recorder();

    await controller.getExactFreeSelectorPreview({
      params: { versionId: 'version-v3' },
      query: { sectionVersionId: 'section-v3' },
      headers: {},
    } as any, response);

    expect(state.status).toBe(200);
    expect(state.body.data.lessons).toHaveLength(1);
    expect(state.body.data.lessons[0].captions).toEqual([{
      language: 'en', label: 'EN',
      src: '/media/api/public/preview/course-versions/version-v3/lessons/lesson-free/captions/en',
    }]);
    expect(prisma.lessonTranscript.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ lessonVersionId: { in: ['lesson-free'] } }),
    }));
  });

  it('returns an ARTICLE body only from the requested exact current version', async () => {
    const prisma: any = {
      courseVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'version-2', price: 150, title: 'Version 2', courseId: 'course-1',
        course: { id: 'course-1', slug: 'course', title: 'Course' },
      }) },
      lessonVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'lesson-v2-free', title: 'Free article', type: 'ARTICLE', content: '<p>Approved body</p>',
        duration: 3, isFree: true, mediaAssetId: null, videoUrl: null,
        sectionVersion: { id: 'section-v2', title: 'Section' },
      }) },
      sectionVersion: { findFirst: vi.fn() },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const controller = new CourseController(prisma, {} as never);
    const { state, response } = recorder();

    await controller.getExactFreeSelectorPreview({
      params: { versionId: 'version-2' },
      query: { lessonVersionId: 'lesson-v2-free' },
      headers: { 'x-trace-id': 'trace-free-preview' },
    } as any, response);

    expect(state.status).toBe(200);
    expect(state.body.data).toMatchObject({
      courseVersionId: 'version-2',
      selectorType: 'LESSON',
      selectorId: 'lesson-v2-free',
      lesson: { id: 'lesson-v2-free', type: 'ARTICLE', content: '<p>Approved body</p>' },
    });
    expect(prisma.lessonVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'lesson-v2-free', sectionVersion: { courseVersionId: 'version-2' } },
    }));
  });

  it('requires exactly one selector and denies paid-only content', async () => {
    const prisma: any = {
      courseVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'version-2', price: 150, title: 'Version 2', courseId: 'course-1',
        course: { id: 'course-1', slug: 'course', title: 'Course' },
      }) },
      lessonVersion: { findFirst: vi.fn().mockResolvedValue({
        id: 'lesson-paid', title: 'Paid article', type: 'ARTICLE', content: 'secret', duration: 1,
        isFree: false, mediaAssetId: null, videoUrl: null, sectionVersion: { id: 'section', title: 'Section' },
      }) },
      sectionVersion: { findFirst: vi.fn() },
      lessonTranscript: { findMany: vi.fn() },
    };
    const controller = new CourseController(prisma, {} as never);
    const first = recorder();
    await controller.getExactFreeSelectorPreview({ params: { versionId: 'version-2' }, query: {}, headers: {} } as any, first.response);
    expect(first.state.status).toBe(400);

    const second = recorder();
    await controller.getExactFreeSelectorPreview({
      params: { versionId: 'version-2' }, query: { lessonVersionId: 'lesson-paid' }, headers: {},
    } as any, second.response);
    expect(second.state.status).toBe(403);
    expect(second.state.body.data).toBeNull();
  });
});
