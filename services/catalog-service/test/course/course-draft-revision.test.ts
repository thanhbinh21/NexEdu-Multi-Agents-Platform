import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
}));

const cacheMocks = vi.hoisted(() => ({
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
}));

vi.mock('@lms/cache', () => ({
  cacheGet: vi.fn((_key: string, loader: () => unknown) => loader()),
  cacheInvalidate: cacheMocks.cacheInvalidate,
  cacheInvalidatePattern: cacheMocks.cacheInvalidatePattern,
}));

const { CourseController } = await import('../../src/modules/course/course.controller.js');

function responseRecorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    locals: {},
    status(code: number) { state.status = code; return response; },
    json(body: unknown) { state.body = body; return body; },
  };
  return { response, state };
}

function courseFixture(revision = 2) {
  return {
    id: 'course-1', title: 'Khóa học mẫu', slug: 'khoa-hoc-mau', description: null,
    thumbnail: null, price: 0, level: 'BEGINNER', status: 'DRAFT', categoryId: null,
    instructorId: 'instructor-1', totalLessons: 0, totalDuration: 0, averageRating: 0,
    ratingCount: 0, enrollmentCount: 0, draftRevision: revision,
    createdAt: new Date(), updatedAt: new Date(),
  };
}

function lockedCourseRow(course: ReturnType<typeof courseFixture>) {
  return {
    id: course.id, title: course.title, description: course.description, price: String(course.price),
    draft_price: course.draftPrice ?? null, thumbnail: course.thumbnail, level: course.level,
    status: course.status, slug: course.slug, category_id: course.categoryId,
    instructor_id: course.instructorId, draft_revision: course.draftRevision,
    draft_editor_ids: [], authoring_draft: (course as any).authoringDraft ?? null,
  };
}

describe('CourseController draft revision', () => {
  let prisma: any;
  let controller: InstanceType<typeof CourseController>;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      course: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      courseReviewSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
      courseVersion: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([lockedCourseRow(courseFixture())]),
      $transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
    };
    prisma.course.update.mockImplementation(async ({ data }: any) => ({ ...courseFixture(3), ...data }));
    controller = new CourseController(prisma, {} as never);
  });

  it('returns 409 without writing when expectedRevision is stale', async () => {
    prisma.course.findUnique.mockResolvedValue(courseFixture(2));
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-conflict' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
      body: { description: 'Bản mô tả hợp lệ', expectedRevision: 1 },
    }, response);

    expect(state.status).toBe(409);
    expect(state.body).toMatchObject({ success: false, code: 409 });
    expect(prisma.course.updateMany).not.toHaveBeenCalled();
  });

  it('increments the draft revision with a compare-and-set update', async () => {
    prisma.course.findUnique.mockResolvedValue(courseFixture(2));
    prisma.course.update.mockResolvedValue({ ...courseFixture(3), description: 'Bản mô tả mới' });
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-save' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
      body: { description: 'Bản mô tả mới', expectedRevision: 2 },
    }, response);

    expect(prisma.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1' },
      data: expect.objectContaining({ draftRevision: 3 }),
    }));
    expect(state.status).toBe(200);
    expect(state.body).toMatchObject({ success: true, data: { draftRevision: 3 } });
  });

  it('persists authoring promise and outcome mappings in the owner draft with revision control', async () => {
    const authoringDraft = {
      promise: {
        outcomes: ['Explain safe retries'], targetLearners: ['Backend developers'], prerequisites: [],
        workload: 'One short lesson', guidedLearningMinutes: 20, optionalPracticeMinutes: null,
        language: 'en', completionSummary: 'Read and pass the check.', accessibilitySummary: '',
      },
      completionPolicy: {
        requiredAssessmentKeys: [],
        outcomeMappings: [{ outcome: 'Explain safe retries', lessonKeys: ['retry-basics'], assessmentVersionIds: [], assessmentEvidence: [] }],
      },
    };
    prisma.course.findUnique.mockResolvedValue(courseFixture(2));
    prisma.$queryRaw.mockResolvedValue([lockedCourseRow({ ...courseFixture(2), authoringDraft })]);
    prisma.course.update.mockResolvedValue({ ...courseFixture(3), authoringDraft });
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-authoring-draft' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
      body: { authoringDraft, expectedRevision: 2 },
    }, response);

    expect(prisma.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1' },
      data: expect.objectContaining({ authoringDraft, draftRevision: 3 }),
    }));
    expect(state.status).toBe(200);
    expect(state.body).toMatchObject({ success: true, data: { draftRevision: 3, authoringDraft } });
  });

  it('requires a draft revision when saving authoring fields', async () => {
    prisma.course.findUnique.mockResolvedValue(courseFixture(2));
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-authoring-draft-revision' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
      body: {
        authoringDraft: {
          promise: {
            outcomes: [], targetLearners: [], prerequisites: [], workload: '', guidedLearningMinutes: null,
            optionalPracticeMinutes: null, language: 'en', completionSummary: '',
          },
          completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
        },
      },
    }, response);

    expect(state.status).toBe(400);
    expect(state.body).toMatchObject({ success: false, code: 400 });
    expect(prisma.course.updateMany).not.toHaveBeenCalled();
    expect(prisma.course.update).not.toHaveBeenCalled();
  });

  it('rejects a Creator Content document whose lesson format conflicts with the selected format', async () => {
    const { response, state } = responseRecorder();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-content-format-mismatch' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'CREATOR' },
      body: {
        expectedRevision: 2,
        authoringDraft: {
          creatorContentFormat: 'VIDEO',
          creatorContentDocument: {
            title: 'HTTP trong thực tế',
            description: 'Tạo một API HTTP có thể kiểm tra được.',
            lesson: {
              stableLessonKey: 'lesson:11111111-1111-4111-8111-111111111111',
              title: 'Đọc một response HTTP',
              format: 'ARTICLE',
              source: { kind: 'TEXT', body: 'HTTP truyền dữ liệu giữa client và server.' },
            },
            attachments: [], practice: [],
          },
          promise: {
            outcomes: [], targetLearners: [], prerequisites: [], workload: 'Một bài học',
            guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: '',
          },
          completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
        },
      },
    }, response);

    expect(state.status).toBe(400);
    expect(state.body).toMatchObject({ success: false, code: 400 });
    expect(prisma.course.findUnique).not.toHaveBeenCalled();
    expect(prisma.course.update).not.toHaveBeenCalled();
  });

  it('returns the saved authoring draft only from the owner course projection', async () => {
    const authoringDraft = {
      promise: { outcomes: ['Explain safe retries'], targetLearners: [], prerequisites: [], workload: '', language: 'en', completionSummary: '' },
      completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
    };
    prisma.course.findUnique.mockResolvedValue({
      ...courseFixture(3), authoringDraft, versions: [], _count: { chapters: 0 },
    });
    const { response, state } = responseRecorder();

    await controller.getInstructorCourseById({
      headers: { 'x-trace-id': 'trace-owner-draft' }, params: { id: 'course-1' },
      user: { userId: 'instructor-1' },
    } as any, response);

    expect(state.status).toBe(200);
    expect(state.body).toMatchObject({ success: true, data: { authoringDraft } });
    expect(prisma.course.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1', instructorId: 'instructor-1', creatorDeletedAt: null },
    }));
  });

  it('returns only published CourseVersion metadata for version-scoped Creator FAQ editing', async () => {
    const publishedAt = new Date();
    const publishedVersions = [{ id: 'version-2', versionNumber: 2, title: 'Published history', status: 'RETIRED', publishedAt, sections: [] }];
    prisma.course.findUnique.mockResolvedValue({
      ...courseFixture(3), authoringDraft: null, versions: [{ id: 'version-3', versionNumber: 3, title: 'Current', completionPolicy: null }], _count: { chapters: 0 },
    });
    prisma.courseVersion.findMany.mockResolvedValue(publishedVersions);
    const { response, state } = responseRecorder();

    await controller.getInstructorCourseById({
      headers: { 'x-trace-id': 'trace-course-faq-version-list' }, params: { id: 'course-1' },
      user: { userId: 'instructor-1' },
    } as any, response);

    expect(state.status).toBe(200);
    expect(state.body.data.publishedVersions).toEqual([{ id: 'version-2', versionNumber: 2, title: 'Published history', status: 'RETIRED', publishedAt, lessons: [] }]);
    expect(prisma.courseVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { courseId: 'course-1', publishedAt: { not: null } },
      orderBy: { versionNumber: 'desc' }, take: 50,
    }));
  });

  it('keeps the live price while storing a pending offer change on a published course', async () => {
    const published = { ...courseFixture(2), status: 'PUBLISHED', price: 100, draftPrice: null };
    prisma.course.findUnique.mockResolvedValue(published);
    prisma.$queryRaw.mockResolvedValue([lockedCourseRow(published)]);
    prisma.courseVersion.count.mockResolvedValue(1);
    prisma.course.update.mockResolvedValue({ ...published, draftPrice: 200, draftRevision: 3 });
    const { response, state } = responseRecorder();
    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-price' }, params: { id: 'course-1' }, query: {}, method: 'PUT', url: '',
      user: { userId: 'instructor-1', userRole: 'CREATOR' }, body: { price: 200, expectedRevision: 2 },
    }, response);
    expect(state.status).toBe(200);
    expect(state.body).toMatchObject({ success: true, data: { price: 100, draftPrice: 200, draftRevision: 3 } });
    expect(prisma.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1' },
      data: expect.objectContaining({ draftPrice: 200, draftRevision: 3 }),
    }));
  });
});
