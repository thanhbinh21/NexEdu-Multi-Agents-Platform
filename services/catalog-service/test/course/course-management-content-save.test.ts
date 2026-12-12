import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
}));

vi.mock('@lms/cache', () => ({
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
}));

const { CourseManagementService } = await import('../../src/modules/course/application/course-management.service.js');

const creatorContentDocument = {
  title: 'HTTP trong thực tế',
  description: 'Tạo một API HTTP có thể kiểm tra được.',
  lesson: {
    stableLessonKey: 'lesson:legacy-or-foreign-key',
    title: 'Đọc một response HTTP',
    format: 'ARTICLE' as const,
    source: { kind: 'TEXT' as const, body: 'HTTP truyền dữ liệu giữa client và server.' },
  },
  attachments: [],
  practice: [],
};

function lockedCourseRow(authoringDraft: Record<string, unknown>) {
  return [{
    id: 'content-1', title: 'HTTP trong thực tế', description: 'Mô tả cũ', price: '0', draft_price: null,
    thumbnail: null, level: 'BEGINNER', status: 'DRAFT', slug: 'http-trong-thuc-te', category_id: 'legacy-category',
    creator_resource_kind: 'CONTENT', creator_deleted_at: null, instructor_id: 'creator-1',
    draft_revision: 2, draft_editor_ids: ['creator-1'], authoring_draft: authoringDraft,
  }];
}

describe('CourseManagementService Creator Content saves', () => {
  let prisma: any;
  let service: InstanceType<typeof CourseManagementService>;

  beforeEach(() => {
    vi.clearAllMocks();
    const authoringDraft = {
      creatorContentFormat: 'ARTICLE', creatorContentDocument: null,
      promise: { outcomes: [], targetLearners: [], prerequisites: [], workload: 'Một bài học', language: 'vi', completionSummary: '' },
      completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
    };
    const lesson = {
      id: '11111111-1111-4111-8111-111111111111', title: 'Đọc bài học cũ', sourceType: 'UPLOAD',
      videoUrl: null, mediaAssetId: null, content: 'Nội dung cũ', draftRemovedAt: null,
    };
    prisma = {
      course: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue({
          id: 'content-1', instructorId: 'creator-1', creatorResourceKind: 'CONTENT', status: 'DRAFT',
          draftRevision: 2, title: 'HTTP trong thực tế', description: 'Mô tả cũ', thumbnail: null,
          level: 'BEGINNER', categoryId: 'legacy-category', price: 0, draftPrice: null, slug: 'http-trong-thuc-te',
          authoringDraft,
        }),
        update: vi.fn(async ({ data }: any) => ({ ...data, id: 'content-1' })),
      },
      courseVersion: { count: vi.fn().mockResolvedValue(0) },
      courseReviewSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
      lesson: {
        findMany: vi.fn().mockResolvedValue([lesson]),
        update: vi.fn(async ({ data }: any) => ({ ...lesson, ...data })),
      },
      lessonTranscript: { updateMany: vi.fn() },
      transcriptJob: { updateMany: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue(lockedCourseRow(authoringDraft)),
      $transaction: vi.fn(async (callback: (tx: any) => Promise<unknown>) => callback(prisma)),
    };
    service = new CourseManagementService(prisma as never);
  });

  it('saves the Content document and its primary article source in one revision transaction', async () => {
    const authoringDraft = {
      creatorContentFormat: 'ARTICLE', creatorContentDocument,
      promise: { outcomes: [], targetLearners: [], prerequisites: [], workload: 'Một bài học', language: 'vi', completionSummary: '' },
      completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
    };
    prisma.$queryRaw.mockResolvedValue(lockedCourseRow(authoringDraft));

    await service.updateCourse({
      courseId: 'content-1', instructorId: 'creator-1', userRole: 'CREATOR', traceId: 'trace-content-save',
      validated: { expectedRevision: 2, title: creatorContentDocument.title, description: creatorContentDocument.description, authoringDraft },
    });

    const normalizedAuthoringDraft = {
      ...authoringDraft,
      creatorContentDocument: {
        ...creatorContentDocument,
        lesson: { ...creatorContentDocument.lesson, stableLessonKey: 'lesson:11111111-1111-4111-8111-111111111111' },
      },
    };

    expect(prisma.lesson.update).toHaveBeenCalledWith({
      where: { id: '11111111-1111-4111-8111-111111111111' },
      data: {
        title: 'Đọc một response HTTP', sourceType: 'UPLOAD', videoUrl: null,
        mediaAssetId: null, content: 'HTTP truyền dữ liệu giữa client và server.',
      },
    });
    expect(prisma.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'content-1' },
      data: expect.objectContaining({ draftRevision: 3, authoringDraft: normalizedAuthoringDraft }),
    }));
    expect(prisma.lessonTranscript.updateMany).not.toHaveBeenCalled();
  });

  it('stales draft transcripts when a saved video Content changes its media source', async () => {
    const videoDocument = {
      ...creatorContentDocument,
      lesson: {
        stableLessonKey: creatorContentDocument.lesson.stableLessonKey,
        title: 'Video HTTP', format: 'VIDEO' as const,
        source: { kind: 'YOUTUBE' as const, url: 'https://youtu.be/abcdefghijk' },
      },
    };
    const authoringDraft = {
      creatorContentFormat: 'VIDEO', creatorContentDocument: videoDocument,
      promise: { outcomes: [], targetLearners: [], prerequisites: [], workload: 'Một bài học', language: 'vi', completionSummary: '' },
      completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
    };
    const priorDraft = { ...authoringDraft, creatorContentDocument: null };
    prisma.course.findUnique.mockResolvedValue({
      id: 'content-1', instructorId: 'creator-1', creatorResourceKind: 'CONTENT', status: 'DRAFT',
      draftRevision: 2, title: 'HTTP trong thực tế', description: 'Mô tả cũ', thumbnail: null,
      level: 'BEGINNER', categoryId: 'legacy-category', price: 0, draftPrice: null, slug: 'http-trong-thuc-te',
      authoringDraft: priorDraft,
    });
    prisma.$queryRaw.mockResolvedValue(lockedCourseRow(priorDraft));

    await service.updateCourse({
      courseId: 'content-1', instructorId: 'creator-1', userRole: 'CREATOR', traceId: 'trace-content-video-save',
      validated: { expectedRevision: 2, authoringDraft },
    });

    expect(prisma.lesson.update).toHaveBeenCalledWith({
      where: { id: '11111111-1111-4111-8111-111111111111' },
      data: { title: 'Video HTTP', sourceType: 'YOUTUBE', videoUrl: 'https://youtu.be/abcdefghijk', mediaAssetId: null, content: null },
    });
    expect(prisma.lessonTranscript.updateMany).toHaveBeenCalledWith({
      where: { lessonId: '11111111-1111-4111-8111-111111111111', lessonVersionId: null }, data: { status: 'STALE' },
    });
    expect(prisma.transcriptJob.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { lessonId: '11111111-1111-4111-8111-111111111111', status: { in: ['QUEUED', 'PROCESSING'] } },
      data: expect.objectContaining({ status: 'STALE', phase: 'STALE', lastError: 'STALE_MEDIA' }),
    }));
  });

  it('rejects a Content document when its course has no primary lesson to synchronize', async () => {
    prisma.lesson.findMany.mockResolvedValue([]);
    const authoringDraft = {
      creatorContentFormat: 'ARTICLE', creatorContentDocument,
      promise: { outcomes: [], targetLearners: [], prerequisites: [], workload: 'Một bài học', language: 'vi', completionSummary: '' },
      completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
    };
    prisma.$queryRaw.mockResolvedValue(lockedCourseRow(authoringDraft));

    await expect(service.updateCourse({
      courseId: 'content-1', instructorId: 'creator-1', userRole: 'CREATOR', traceId: 'trace-content-no-lesson',
      validated: { expectedRevision: 2, authoringDraft },
    })).rejects.toThrow('Creator Content must contain exactly one primary lesson.');

    expect(prisma.course.update).not.toHaveBeenCalled();
  });

  it('does not overwrite a historical Content category when the new editor omits it', async () => {
    const result = await service.updateCourse({
      courseId: 'content-1', instructorId: 'creator-1', userRole: 'CREATOR', traceId: 'trace-content-category',
      validated: { expectedRevision: 2, title: 'HTTP mới' },
    });

    expect(result.kind).toBe('updated');
    expect(prisma.course.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.not.objectContaining({ categoryId: null }),
    }));
  });
});
