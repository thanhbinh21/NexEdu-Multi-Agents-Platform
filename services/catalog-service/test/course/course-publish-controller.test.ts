import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';
import { Prisma } from '../../src/generated/prisma/index.js';
import { handlePrismaError } from '../../src/lib/prisma-errors.js';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn().mockResolvedValue({ allowed: true }),
  fetchPublicCreators: vi.fn().mockResolvedValue({ available: true, creatorIds: [] }),
}));
const { CourseController } = await import('../../src/modules/course/course.controller.js');

const promise = {
  outcomes: ['Explain retry safety'], targetLearners: ['Backend developers'], prerequisites: [],
  workload: '20 minutes', language: 'en', completionSummary: 'Complete required activities',
};

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

describe('Course publish command', () => {
  let prisma: any;
  let publisher: any;
  let reviewService: any;
  let controller: InstanceType<typeof CourseController>;
  beforeEach(() => {
    prisma = {
      course: {
        findUnique: vi.fn().mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', thumbnail: 'cover.jpg', price: 0 }),
        findMany: vi.fn(),
      },
      lesson: { count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0), findMany: vi.fn() },
      $transaction: vi.fn((queries) => Promise.all(queries)),
    };
    publisher = { publish: vi.fn() };
    reviewService = { publishApprovedSubmission: vi.fn() };
    controller = new CourseController(prisma, publisher, reviewService);
  });

  it('returns a safe retry response when the publication transaction expires', () => {
    const res = response();
    const expired = new Prisma.PrismaClientKnownRequestError('prisma.chapter.updateMany: transaction already closed', {
      code: 'P2028', clientVersion: 'test',
    });
    handlePrismaError(expired, res, 'trace-1', 'publishCourse');
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false, code: 503, trace_id: 'trace-1' });
    expect(res.body.message).not.toContain('prisma.chapter');
  });

  it('requires an idempotency key when a Creator creates a new Course', async () => {
    prisma.course.create = vi.fn();
    const res = response();
    await controller.createCourse({
      headers: {}, params: {}, user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: { title: 'Creator course', price: 0 }, query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(prisma.course.create).not.toHaveBeenCalled();
  });

  it('does not classify a canonical uploaded video without a public URL as an empty article', async () => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Private video', content: null, sourceType: 'UPLOAD', mediaAssetId: 'asset-1' }]);
    const guard = await (controller as any).coursePublishService.getGuard('course-1', 'owner-1', 'CREATOR');
    expect(guard.emptyArticleLessonTitles).toEqual([]);
  });

  it('accepts the imported Content PDF snapshot as the primary source during Course publish preflight', async () => {
    prisma.lesson.findMany.mockResolvedValue([{ id: 'target-lesson', title: 'Private PDF', content: null, sourceType: 'UPLOAD', mediaAssetId: null }]);
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE', price: 0,
      authoringDraft: { creatorComposition: { schemaVersion: 1, imports: [{
        sourceKind: 'CONTENT', sourceSkillId: 'content-1', sourceSkillTitle: 'Private PDF', sourceVersionId: 'content-1', sourceVersionNumber: 5,
        sourceDraftRevision: 4, sourceFingerprint: 'fingerprint-4',
        sourceContentDocument: {
          title: 'Private PDF', description: 'A valid description for the private PDF.', priceVnd: 0,
          lesson: { stableLessonKey: 'lesson:source', title: 'Private PDF', format: 'ARTICLE', source: { kind: 'PDF', mediaAssetId: '123e4567-e89b-42d3-a456-426614174000', filename: 'lesson.pdf' } },
          attachments: [], practice: [],
        },
        targetSectionKeys: ['section:target'], targetLessonKeys: ['lesson:target-lesson'],
      }] } },
    });

    const guard = await (controller as any).coursePublishService.getGuard('course-1', 'owner-1', 'CREATOR');

    expect(guard.emptyArticleLessonTitles).toEqual([]);
  });

  it.each([
    {
      title: 'Text Content',
      source: { kind: 'TEXT', body: '<p>Readable lesson content</p>' },
    },
    {
      title: 'PDF Content',
      source: { kind: 'PDF', mediaAssetId: '123e4567-e89b-42d3-a456-426614174000', filename: 'lesson.pdf' },
    },
  ])('accepts the primary $title body from a Creator Content snapshot', async ({ title, source }) => {
    prisma.lesson.findMany.mockResolvedValue([{ id: 'primary', title, content: null, sourceType: 'TEXT', mediaAssetId: null }]);
    const courseContext = {
      creatorResourceKind: 'CONTENT',
      authoringDraft: {
        creatorContentDocument: {
          title,
          description: 'A valid description for this lesson.',
          priceVnd: 0,
          lesson: { stableLessonKey: 'lesson:primary', title, format: 'ARTICLE', source },
          practice: [],
        },
      },
    };

    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', price: 0, ...courseContext });
    const guard = await (controller as any).coursePublishService.getGuard('course-1', 'owner-1', 'CREATOR');

    expect(guard.emptyArticleLessonTitles).toEqual([]);
  });

  it('does not allow Creator accounts to create a new SKILL resource', async () => {
    let stored: any = null;
    const tx = {
      course: {
        create: vi.fn(async ({ data }: any) => (stored = {
          ...data, draftPrice: null, totalLessons: 0, draftRevision: 0,
          createdAt: new Date(), updatedAt: new Date(), status: 'DRAFT',
        })),
        update: vi.fn(async ({ data }: any) => {
          stored = { ...stored, ...data };
          return stored;
        }),
      },
      chapter: { create: vi.fn(async ({ data }: any) => ({ ...data, id: 'chapter-1' })) },
      lesson: { create: vi.fn(async ({ data }: any) => ({ ...data, id: 'lesson-1' })) },
    };
    const findUnique = vi.fn(async () => stored);
    prisma = {
      course: { findUnique, findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    controller = new CourseController(prisma, publisher);
    const request = { headers: {}, params: {}, user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: { title: 'Retry budgets', description: 'A practical retry guide.', price: 0, creatorResourceKind: 'SKILL', idempotencyKey: '22222222-2222-4222-8222-222222222222' },
      query: {}, method: 'POST', url: '' };
    const first = response();
    await controller.createCourse(request as any, first);

    expect(first.statusCode).toBe(403);
    expect(first.body).toMatchObject({ success: false, code: 403 });
    expect(tx.chapter.create).not.toHaveBeenCalled();
    expect(tx.lesson.create).not.toHaveBeenCalled();
  });

  it('creates a new Creator Course with a stable idempotency key', async () => {
    prisma.course.findUnique.mockResolvedValue(null);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.course.create = vi.fn().mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333', instructorId: 'owner-1', creatorResourceKind: 'COURSE',
      title: 'Retry budgets', description: 'A practical retry guide.', price: 0, level: 'BEGINNER', categoryId: null,
    });
    const res = response();

    await controller.createCourse({
      headers: {}, params: {}, user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: { title: 'Retry budgets', description: 'A practical retry guide.', price: 0, idempotencyKey: '33333333-3333-4333-8333-333333333333' },
      query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(201);
    expect(prisma.course.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ id: '33333333-3333-4333-8333-333333333333', creatorResourceKind: 'COURSE' }) }));
  });

  it.each([
    { contentFormat: 'VIDEO' },
    { contentFormat: 'ARTICLE' },
  ] as const)('creates a flat $contentFormat Content draft with one primary lesson and idempotent replay', async ({ contentFormat }) => {
    let stored: any = null;
    const tx = {
      course: {
        create: vi.fn(async ({ data }: any) => (stored = {
          ...data, draftPrice: null, totalLessons: 0, draftRevision: 0,
          createdAt: new Date(), updatedAt: new Date(), status: 'DRAFT',
        })),
        update: vi.fn(async ({ data }: any) => { stored = { ...stored, ...data }; return stored; }),
      },
      chapter: { create: vi.fn(async ({ data }: any) => ({ ...data, id: 'chapter-1' })) },
      lesson: { create: vi.fn(async ({ data }: any) => ({ ...data, id: 'lesson-1' })) },
    };
    const key = contentFormat === 'VIDEO' ? '33333333-3333-4333-8333-333333333333' : '44444444-4444-4444-8444-444444444444';
    const findUnique = vi.fn(async () => stored);
    prisma = {
      course: { findUnique, findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    controller = new CourseController(prisma, publisher);
    const request = {
      headers: {}, params: {}, user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: { title: 'HTTP basics', description: 'Learn the HTTP request lifecycle.', price: 0, creatorResourceKind: 'CONTENT', contentFormat, idempotencyKey: key },
      query: {}, method: 'POST', url: '',
    };

    const first = response();
    await controller.createCourse(request as any, first);

    expect(first.statusCode).toBe(201);
    expect(tx.chapter.create).toHaveBeenCalledTimes(1);
    expect(tx.lesson.create).toHaveBeenCalledTimes(1);
    expect(tx.lesson.create.mock.calls[0][0].data).toMatchObject({ isFree: false, content: null });
    expect(stored).toMatchObject({
      id: key,
      creatorResourceKind: 'CONTENT',
      totalLessons: 1,
      authoringDraft: { creatorContentFormat: contentFormat, completionPolicy: { completionMode: 'CONTENT_ONLY' } },
    });

    const retry = response();
    await controller.createCourse(request as any, retry);
    expect(retry.statusCode).toBe(200);
    expect(tx.chapter.create).toHaveBeenCalledTimes(1);
    expect(tx.lesson.create).toHaveBeenCalledTimes(1);
    const mismatchedFormat = response();
    await controller.createCourse({ ...request, body: { ...request.body, contentFormat: contentFormat === 'VIDEO' ? 'ARTICLE' : 'VIDEO' } } as any, mismatchedFormat);
    expect(mismatchedFormat.statusCode).toBe(409);
  });

  it('replays a matching Content draft after a concurrent create wins the idempotency key', async () => {
    const key = '55555555-5555-4555-8555-555555555555';
    const committed = {
      id: key, instructorId: 'owner-1', creatorResourceKind: 'CONTENT', title: 'HTTP basics',
      description: 'Learn the HTTP request lifecycle.', price: 0,
      authoringDraft: { creatorContentFormat: 'ARTICLE' },
    };
    const courseCreate = vi.fn().mockRejectedValue(new Error('unique conflict'));
    const chapterCreate = vi.fn();
    const lessonCreate = vi.fn();
    const tx = {
      course: { create: courseCreate, update: vi.fn() },
      chapter: { create: chapterCreate },
      lesson: { create: lessonCreate },
    };
    const findUnique = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(committed);
    prisma = {
      course: { findUnique, findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    controller = new CourseController(prisma, publisher);
    const res = response();

    await controller.createCourse({
      headers: {}, params: {}, user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: {
        title: committed.title, description: committed.description, price: 0,
        creatorResourceKind: 'CONTENT', contentFormat: 'ARTICLE', idempotencyKey: key,
      },
      query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, message: 'Content draft already exists', data: { id: key } });
    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(courseCreate).toHaveBeenCalledOnce();
    expect(chapterCreate).not.toHaveBeenCalled();
    expect(lessonCreate).not.toHaveBeenCalled();
  });

  it('does not allow a SINGLE_VIDEO draft update to drop its explicit format snapshot', async () => {
    const creatorContent = {
      schemaVersion: 1,
      format: 'SINGLE_VIDEO',
      primaryLessonKey: 'lesson:lesson-1',
      tips: [], resources: [], sources: [], support: { mode: 'NONE' },
    };
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', slug: 'single-video', price: 0, status: 'DRAFT',
      draftRevision: 1,
      authoringDraft: { creatorContent },
    });
    prisma.courseReviewSubmission = { findFirst: vi.fn().mockResolvedValue(null) };
    prisma.courseVersion = { count: vi.fn().mockResolvedValue(0) };
    prisma.$queryRaw = vi.fn().mockResolvedValue([{
      id: 'course-1', title: 'Single Video', description: null, price: '0', draft_price: null,
      thumbnail: null, level: 'BEGINNER', status: 'DRAFT', slug: 'single-video', category_id: null,
      instructor_id: 'owner-1', draft_revision: 1, draft_editor_ids: [],
      authoring_draft: { creatorContent },
    }]);
    prisma.$transaction = vi.fn(async (callback: any) => callback(prisma));
    prisma.course.update = vi.fn();
    const res = response();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-format-preservation' },
      params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: {
        authoringDraft: {
          promise: {
            outcomes: [], targetLearners: [], prerequisites: [], workload: '20 minutes',
            guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: 'Watch the video.',
          },
          completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
        },
        expectedRevision: 1,
      },
      query: {}, method: 'PUT', url: '',
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('format metadata must remain');
    expect(prisma.course.update).not.toHaveBeenCalled();
  });

  it.each([0, 99000])('projects only permitted SINGLE_VIDEO public preview for price %s', async (price) => {
    const creatorContent = {
      schemaVersion: 1,
      format: 'SINGLE_VIDEO',
      primaryLessonKey: 'lesson:lesson-1',
      tips: ['Check the timeout before retrying.'],
      resources: [
        { key: 'sample', title: 'Example', kind: 'CODE', uri: 'https://example.test/retry', description: 'Private code notes' },
        { key: 'worksheet', title: 'Worksheet', kind: 'FILE', mediaAssetId: '22222222-2222-4222-8222-222222222222' },
      ],
      sources: [{ title: 'Retry guide', uri: 'https://example.test/source' }],
      support: { mode: 'NONE' },
    };
    prisma.course.findFirst = vi.fn().mockResolvedValue({
      id: 'course-1', slug: 'retry-safely', categoryId: null, instructorId: 'owner-1', status: 'PUBLISHED',
      createdAt: new Date('2026-10-01T00:00:00Z'), updatedAt: new Date('2026-10-02T00:00:00Z'),
      averageRating: 0, ratingCount: 0, enrollmentCount: 0, totalLessons: 1, totalDuration: 60, category: null,
      versions: [{
        id: 'version-1', versionNumber: 1, title: 'Retry safely', description: 'A short retry guide.',
        thumbnail: 'https://example.test/cover.png', price, level: 'BEGINNER', outcomes: [], targetLearners: ['Developers'],
        prerequisites: [], workload: '20 minutes', workloadBreakdown: {}, language: 'vi',
        completionSummary: 'Watch the video.', accessibilitySummary: null,
        completionPolicy: { schemaVersion: 2, completionMode: 'CONTENT_ONLY', certificateEligible: false, requiredLessonKeys: ['lesson:lesson-1'], requiredAssessmentKeys: [] },
        creatorContent,
        sections: [{ id: 'section-1', title: 'Primary video', order: 0, lessons: [{
          id: 'lesson-version-1', title: 'Retry safely', order: 0, duration: 60, isFree: true,
          videoSource: 'UPLOAD', type: 'VIDEO', isRequired: true, completionRule: { type: 'WATCH_THRESHOLD', thresholdPercent: 80 },
        }] }],
      }],
    });
    prisma.instructorProfile = { findUnique: vi.fn().mockResolvedValue({ displayName: 'Creator', bio: null, avatar: null, slug: 'creator' }) };
    const res = response();

    await controller.getCourseBySlug({ headers: { 'x-trace-id': 'trace-public-single-video' }, params: { slug: 'retry-safely' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.creatorContent).toMatchObject({
      format: 'SINGLE_VIDEO', tips: price > 0 ? [] : creatorContent.tips, sources: creatorContent.sources, support: { mode: 'NONE' },
    });
    expect(res.body.data.creatorContent.resources).toEqual([
      price > 0 ? { key: 'sample', title: 'Example', kind: 'CODE' } : creatorContent.resources[0],
      { key: 'worksheet', title: 'Worksheet', kind: 'FILE' },
    ]);
    expect(res.body.data.creatorContent.resources[1]).not.toHaveProperty('mediaAssetId');
    expect(res.body.data.completionPolicy).toMatchObject({ schemaVersion: 2, certificateEligible: false });
    expect(res.body.data).not.toHaveProperty('authoringDraft');
    expect(res.body.data).not.toHaveProperty('creatorContentDocument');
    expect(res.body.data.chapters[0].lessons[0]).not.toHaveProperty('content');
    expect(prisma.course.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({
        versions: expect.objectContaining({ select: expect.objectContaining({ creatorContent: true }) }),
      }),
    }));
  });

  function request() {
    return { headers: { 'x-trace-id': 'trace-publish' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'ADMIN' }, body: { promise }, query: {}, method: 'POST', url: '' };
  }

  it('accepts a canonical category ID returned by the category API', async () => {
    const categoryId = 'nexedu-canonical-category-2';
    prisma.course.findMany.mockResolvedValue([]);
    prisma.course.create = vi.fn().mockResolvedValue({
      id: 'course-1', title: 'Canonical category course', slug: 'canonical-category-course',
      categoryId, instructorId: 'owner-1', price: 0,
    });
    const res = response();

    await controller.createCourse({
      headers: { 'x-trace-id': 'trace-category' },
      params: {},
      user: { userId: 'owner-1', userRole: 'ADMIN' },
      body: { title: 'Canonical category course', categoryId },
      query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.data.categoryId).toBe(categoryId);
    expect(prisma.course.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ categoryId }),
    }));
  });

  it('prevents Creators from creating new legacy SKILL resources', async () => {
    prisma.course.create = vi.fn();
    const res = response();

    await controller.createCourse({
      headers: { 'x-trace-id': 'trace-creator-legacy-create' },
      params: {},
      user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: {
        title: 'Legacy resource',
        creatorResourceKind: 'SKILL',
        idempotencyKey: '55555555-5555-4555-8555-555555555555',
      },
      query: {}, method: 'POST', url: '',
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(prisma.course.create).not.toHaveBeenCalled();
  });

  it('returns lesson totals in the instructor course list projection', async () => {
    prisma.course.findMany.mockResolvedValue([{
      id: 'course-1', title: 'Foundation course', slug: 'foundation-course', status: 'PUBLISHED', price: 0,
      thumbnail: null, enrollmentCount: 3, totalLessons: 4, totalDuration: 900, level: 'BEGINNER',
      updatedAt: new Date('2026-09-26T00:00:00Z'), createdAt: new Date('2026-09-20T00:00:00Z'),
      _count: { chapters: 2 },
      versions: [],
    }]);
    const res = response();

    await controller.getInstructorCourses({ headers: {}, user: { userId: 'owner-1' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data[0]).toMatchObject({ totalLessons: 4, totalDuration: 900 });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ totalLessons: true, totalDuration: true }),
    }));
  });

  it.each([null, '', ' \n\t', '\u00a0'])('classifies empty article %j in preflight guard', async (content) => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Empty article', content }]);
    const guard = await (controller as any).coursePublishService.getGuard('course-1', 'owner-1', 'CREATOR');
    expect(guard.emptyArticleLessonTitles).toEqual(['Empty article']);
  });

  it('keeps private Content out of the direct publish command', async () => {
      const creatorResourceKind = 'CONTENT';
      const draft = {
        id: 'course-1', instructorId: 'owner-1', creatorResourceKind,
        thumbnail: 'cover.jpg', price: creatorResourceKind === 'COURSE' ? 99000 : 0, status: 'DRAFT',
      };
      prisma.course.findUnique.mockReset().mockResolvedValueOnce(draft);
      const res = response();

      await controller.publishCourse({
        ...request(),
        user: { userId: 'owner-1', userRole: 'CREATOR' },
        body: { promise, expectedSourceFingerprint: 'a'.repeat(64) },
      } as any, res);

      expect(res.statusCode).toBe(403);
      expect(res.body).toMatchObject({ success: false, code: 403 });
      expect(publisher.publish).not.toHaveBeenCalled();
      expect(reviewService.publishApprovedSubmission).not.toHaveBeenCalled();
  });

  it('passes the Creator Course Q&A policy from the authenticated role into preflight', async () => {
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE',
      thumbnail: 'cover.jpg', price: 99000, draftPrice: 99000, draftRevision: 3,
    });
    prisma.lesson.findMany.mockResolvedValue([]);
    publisher.preflight = vi.fn().mockResolvedValue({ ready: true, sourceFingerprint: 'a'.repeat(64), lessonCount: 1, assessmentCount: 1 });
    const res = response();

    await controller.preflightCoursePublish({
      headers: { 'x-trace-id': 'trace-paid-creator-preflight' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'CREATOR' }, body: { promise },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(publisher.preflight).toHaveBeenCalledWith('course-1', expect.objectContaining({
      requirePaidCreatorQa: true,
      promise,
    }));
  });

  it('keeps direct publish closed without an approved review submission while allowing Creator single-video Courses', async () => {
    const res = response();
    await controller.publishCourse({
      ...request(),
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('require an approved review submission');

    prisma.course.findUnique.mockResolvedValueOnce({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE', status: 'DRAFT',
      authoringDraft: { creatorContent: { format: 'SINGLE_VIDEO' } },
    }).mockResolvedValueOnce({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE', status: 'PUBLISHED',
    });
    publisher.publish.mockResolvedValueOnce({ id: 'version-video-1', versionNumber: 1, status: 'PUBLISHED' });
    const singleVideoRes = response();
    await controller.publishCourse({
      ...request(),
      user: { userId: 'owner-1', userRole: 'CREATOR' },
      body: { promise, expectedSourceFingerprint: 'b'.repeat(64) },
    } as any, singleVideoRes);
    expect(singleVideoRes.statusCode).toBe(200);
    expect(publisher.publish).toHaveBeenCalledWith('course-1', expect.objectContaining({
      promise,
      expectedSourceFingerprint: 'b'.repeat(64),
    }));
    expect(reviewService.publishApprovedSubmission).not.toHaveBeenCalled();
  });

  it('requires an active Creator credential before direct publishing', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false, statusCode: 403, message: 'Current Creator credential is not active',
    } as any);
    prisma.course.findUnique.mockResolvedValueOnce({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE',
    });
    const res = response();

    await controller.publishCourse({
      ...request(),
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('Current Creator credential');
    expect(publisher.publish).not.toHaveBeenCalled();
  });

  it('uses the trusted identity headers for Creator eligibility when request identity fields are absent', async () => {
    prisma.course.findUnique.mockResolvedValueOnce({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE',
    });
    reviewService.publishApprovedSubmission.mockResolvedValue({ publishedVersionId: 'version-1', versionNumber: 1 });
    const res = response();

    await controller.publishCourse({
      headers: { 'x-user-id': 'admin-header', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-header-identity' },
      params: { id: 'course-1' }, user: { userRole: 'ADMIN' },
      body: { submissionId: 'submission-1' },
    } as any, res);

    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('admin-header', 'ADMIN', 'trace-header-identity');
    expect(reviewService.publishApprovedSubmission).toHaveBeenCalledWith(
      'course-1', '', 'ADMIN', expect.objectContaining({ submissionId: 'submission-1' }), 'trace-header-identity',
    );
  });

  it('requires a preflight source fingerprint for direct Creator publication', async () => {
    prisma.course.findUnique.mockResolvedValueOnce({
      id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'COURSE',
    });
    const res = response();

    await controller.publishCourse({
      ...request(),
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('readiness');
    expect(publisher.publish).not.toHaveBeenCalled();
  });

  it('rejects a direct Creator publication for a Course owned by another account', async () => {
    prisma.course.findUnique.mockResolvedValueOnce({
      id: 'course-1', instructorId: 'creator-2', creatorResourceKind: 'COURSE',
    });
    const res = response();
    await controller.publishCourse({
      ...request(),
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('khong phai khoa hoc cua ban');
    expect(publisher.publish).not.toHaveBeenCalled();
    expect(reviewService.publishApprovedSubmission).not.toHaveBeenCalled();
  });

  it('preserves readiness errors from the publisher instead of returning 500', async () => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Article', content: 'Useful text' }]);
    reviewService.publishApprovedSubmission.mockRejectedValue(new UnprocessableEntityException('Video media is not ready for publish'));
    const res = response();
    await controller.publishCourse({
      ...request(),
      body: { ...request().body, submissionId: 'sub-1' },
    }, res);
    expect(res.statusCode).toBe(422);
    expect(res.body).toEqual({ success: false, code: 422, message: 'Video media is not ready for publish', data: null, trace_id: 'trace-publish' });
  });

  it('returns the committed course projection after publish updates lesson totals', async () => {
    const draft = {
      id: 'course-1', instructorId: 'owner-1', thumbnail: 'cover.jpg', price: 0,
      status: 'DRAFT', totalLessons: 0, totalDuration: 0,
    };
    const published = { ...draft, status: 'PUBLISHED', totalLessons: 2, totalDuration: 900 };
    prisma.course.findUnique.mockReset().mockResolvedValueOnce(draft).mockResolvedValueOnce(published);
    prisma.lesson.count.mockReset().mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    prisma.lesson.findMany.mockResolvedValue([]);
    reviewService.publishApprovedSubmission.mockResolvedValue({
      courseId: 'course-1', submissionId: 'sub-1', publishedVersionId: 'version-1',
      versionNumber: 1, status: 'PUBLISHED', price: 0, replayed: false,
    });

    const res = response();
    await controller.publishCourse({
      ...request(),
      body: { ...request().body, submissionId: 'sub-1' },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'PUBLISHED',
      totalLessons: 2,
      totalDuration: 900,
      activeVersionId: 'version-1',
      activeVersionNumber: 1,
    });
    expect(prisma.course.findUnique).toHaveBeenCalledTimes(2);
  });

  it('rejects generic lifecycle status changes so ARCHIVED cannot hide published history from deletion guards', async () => {
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', slug: 'retry-safely', status: 'DRAFT', draftRevision: 0,
    });
    prisma.course.update = vi.fn();
    const res = response();

    await controller.updateCourse({
      headers: { 'x-trace-id': 'trace-generic-archive' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'CREATOR' }, body: { status: 'ARCHIVED' },
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(prisma.course.update).not.toHaveBeenCalled();
  });

  it('preserves an archived Course root and its immutable snapshots on hard-delete attempts', async () => {
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', status: 'ARCHIVED',
    });
    prisma.course.delete = vi.fn();
    const res = response();

    await controller.deleteCourse({
      headers: { 'x-trace-id': 'trace-archived-delete' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(prisma.course.delete).not.toHaveBeenCalled();
  });

  it('rechecks retained versions under the Course row lock before deleting a draft root', async () => {
    const courseDelete = vi.fn();
    const tx = {
      course: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'course-1', instructorId: 'owner-1', status: 'DRAFT',
          versions: [{ id: 'retired-version-1' }], enrollmentSignals: [], reviews: [],
          certificateTemplates: [],
        }),
        delete: courseDelete,
      },
    };
    const rowLock = vi.fn().mockResolvedValue([{ id: 'course-1' }]);
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', status: 'DRAFT' });
    prisma.$transaction = vi.fn(async (operation: (value: typeof tx) => unknown) => operation({
      ...tx,
      $queryRaw: rowLock,
    } as any));
    const res = response();

    await controller.deleteCourse({
      headers: { 'x-trace-id': 'trace-retired-delete' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(rowLock).toHaveBeenCalledOnce();
    expect(courseDelete).not.toHaveBeenCalled();
  });

  it('deletes a never-published draft when no local history or obligation exists', async () => {
    const courseDelete = vi.fn();
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'course-1' }]),
      course: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'course-1', instructorId: 'owner-1', status: 'DRAFT', versions: [], enrollmentSignals: [],
          reviews: [], certificateTemplates: [],
        }),
        delete: courseDelete,
      },
    };
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', status: 'DRAFT' });
    prisma.$transaction = vi.fn(async (operation: (value: typeof tx) => unknown) => operation(tx));
    const res = response();

    await controller.deleteCourse({
      headers: { 'x-trace-id': 'trace-disposable-draft-delete' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(courseDelete).toHaveBeenCalledWith({ where: { id: 'course-1' } });
  });
});
