import { beforeEach, describe, expect, it, vi } from 'vitest';

const media = vi.hoisted(() => ({ fetchInternalMediaReadiness: vi.fn() }));
vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: media.fetchInternalMediaReadiness }));

const { InternalController } = await import('../../src/internal/internal.controller.js');
const { PreviewAccessService } = await import('../../src/modules/transcription/application/preview-access.service.js');

function recorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    status(code: number) { state.status = code; return response; },
    json(body: unknown) { state.body = body; return response; },
  };
  return { state, response };
}

describe('Course exact free preview proof', () => {
  let prisma: any;
  let controller: InstanceType<typeof InternalController>;

  beforeEach(() => {
    prisma = {
      courseVersion: { findFirst: vi.fn() },
      lessonVersion: { findFirst: vi.fn() },
      lessonTranscript: { findFirst: vi.fn() },
    };
    media.fetchInternalMediaReadiness.mockReset();
    controller = new InternalController(prisma, {} as never, undefined as never, new PreviewAccessService(prisma), undefined as never, undefined as never);
  });

  it('proves only a free selector belonging to the exact current version', async () => {
    prisma.courseVersion.findFirst.mockResolvedValue({
      id: 'version-current', courseId: 'course-1', status: 'PUBLISHED', price: 100,
      creatorContent: null,
      course: { id: 'course-1', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', instructorId: 'owner-1' },
    });
    prisma.lessonVersion.findFirst.mockResolvedValue({
      id: 'lesson-free', stableLessonKey: 'lesson:lesson-free', type: 'VIDEO', mediaAssetId: 'asset-1', isFree: true,
    });
    media.fetchInternalMediaReadiness.mockResolvedValue(new Map([['asset-1', {
      id: 'asset-1', type: 'VIDEO', status: 'PROCESSED', accessClass: 'COURSE_CONTENT',
      courseId: 'course-1', lessonId: 'lesson-free', uploaderId: 'owner-1',
    }]]));
    const { state, response } = recorder();

    await controller.getExactFreePreviewProof({
      params: { versionId: 'version-current' },
      query: { selectorType: 'LESSON', selectorId: 'lesson-free' },
      headers: { 'x-trace-id': 'trace-proof' },
    } as any, response);

    expect(state.status).toBe(200);
    expect(state.body.data).toMatchObject({
      courseVersionId: 'version-current', courseId: 'course-1',
      selectorType: 'LESSON', selectorId: 'lesson-free', access: 'FREE',
      publicationStatus: 'PUBLISHED', servingStatus: 'AVAILABLE',
      mediaAssetId: 'asset-1', mediaType: 'VIDEO',
    });
    expect(prisma.lessonVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'lesson-free', sectionVersion: { courseVersionId: 'version-current' } },
    }));
  });

  it('denies a paid lesson even when its ID exists in the selected version', async () => {
    prisma.courseVersion.findFirst.mockResolvedValue({
      id: 'version-current', courseId: 'course-1', status: 'PUBLISHED', price: 100,
      creatorContent: null,
      course: { id: 'course-1', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
    });
    prisma.lessonVersion.findFirst.mockResolvedValue({ id: 'lesson-paid', type: 'ARTICLE', mediaAssetId: null, isFree: false });
    const { state, response } = recorder();

    await controller.getExactFreePreviewProof({
      params: { versionId: 'version-current' },
      query: { selectorType: 'LESSON', selectorId: 'lesson-paid' },
      headers: {},
    } as any, response);

    expect(state.status).toBe(403);
    expect(state.body.data).toBeNull();
  });

  it('denies a free selector whose Media asset provenance does not match the Course owner', async () => {
    prisma.courseVersion.findFirst.mockResolvedValue({
      id: 'version-current', courseId: 'course-1', status: 'PUBLISHED', price: 0,
      creatorContent: null,
      course: { id: 'course-1', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', instructorId: 'owner-1' },
    });
    prisma.lessonVersion.findFirst.mockResolvedValue({
      id: 'lesson-free', stableLessonKey: 'lesson:lesson-1', type: 'VIDEO', mediaAssetId: 'asset-1', isFree: true,
    });
    media.fetchInternalMediaReadiness.mockResolvedValue(new Map([['asset-1', {
      id: 'asset-1', type: 'VIDEO', status: 'PROCESSED', accessClass: 'COURSE_CONTENT',
      courseId: 'other-course', lessonId: 'lesson-1', uploaderId: 'owner-1',
    }]]));
    const { state, response } = recorder();

    await controller.getExactFreePreviewProof({
      params: { versionId: 'version-current' },
      query: { selectorType: 'LESSON', selectorId: 'lesson-free' },
      headers: { 'x-trace-id': 'trace-foreign-media' },
    } as any, response);

    expect(state.status).toBe(403);
    expect(state.body.data).toBeNull();
  });
});
