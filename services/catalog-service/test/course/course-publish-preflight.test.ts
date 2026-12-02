import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { CourseModule } from '../../src/modules/course/course.module.js';
import { CoursePublishService } from '../../src/modules/course/application/course-publish.service.js';
import { CourseVersionService } from '../../src/modules/course/application/course-version.service.js';
import { CreatorReviewService } from '../../src/modules/course/application/creator-review.service.js';
import { CreatorPathModule } from '../../src/modules/creator-path/creator-path.module.js';
import { CreatorLearningPathController } from '../../src/modules/creator-path/api/creator-learning-path.controller.js';
import { CreatorLearningPathService } from '../../src/modules/creator-path/application/creator-learning-path.service.js';
import { CreatorAssistanceModule } from '../../src/modules/creator-assistance/creator-assistance.module.js';
import { CourseMetadataAssistanceModule } from '../../src/modules/creator-assistance/course-metadata/course-metadata-assistance.module.js';
import { CreatorMetadataAssistanceController } from '../../src/modules/creator-assistance/course-metadata/creator-metadata-assistance.controller.js';
import { CreatorMetadataAssistanceService } from '../../src/modules/creator-assistance/course-metadata/creator-metadata-assistance.service.js';
import { AppModule } from '../../src/app.module.js';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(async () => ({ eligible: true })),
}));
const { CourseController } = await import('../../src/modules/course/course.controller.js');
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

describe('Course publish preflight endpoint', () => {
  let prisma: any;
  let versionService: any;
  let controller: InstanceType<typeof CourseController>;

  beforeEach(() => {
    prisma = {
      course: { findUnique: vi.fn().mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', thumbnail: 'https://example.test/cover.png', price: 0 }) },
      lesson: { count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0), findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn((queries) => Promise.all(queries)),
    };
    versionService = { preflight: vi.fn(), publish: vi.fn() };
    controller = new CourseController(prisma, versionService);
  });

  it('registers the sole publish workflow with its Course-owned dependencies', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CourseModule)).toEqual(expect.arrayContaining([
      CoursePublishService, CourseVersionService, CreatorReviewService,
    ]));
    expect(Reflect.getMetadata('design:paramtypes', CourseController)[5]).toBe(CoursePublishService);
  });

  it('registers Creator Path routes and service in their owner module', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, CourseModule)).toContain(CreatorPathModule);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, CreatorPathModule)).toContain(CreatorLearningPathController);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CreatorPathModule)).toContain(CreatorLearningPathService);
  });

  it('keeps Course metadata assistance in its owner module', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule)).toContain(CreatorAssistanceModule);
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, CreatorAssistanceModule)).toEqual([CourseMetadataAssistanceModule]);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, CourseMetadataAssistanceModule)).toContain(CreatorMetadataAssistanceController);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CourseMetadataAssistanceModule)).toContain(CreatorMetadataAssistanceService);
  });

  function request() {
    return {
      headers: { 'x-trace-id': 'trace-preflight' },
      params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'ADMIN' },
      body: {
        promise: {
          outcomes: ['Explain safe retry'], targetLearners: ['Web developers'], prerequisites: [],
          workload: 'One short lesson', language: 'vi', completionSummary: 'Read the lesson and pass the check.',
        },
        requiredAssessmentKeys: ['assessment-1'],
      },
    };
  }

  it('returns publisher readiness without publishing or creating a version', async () => {
    versionService.preflight.mockResolvedValue({ ready: true, sourceFingerprint: 'a'.repeat(64), lessonCount: 1, assessmentCount: 1 });
    const res = response();

    await controller.preflightCoursePublish(request() as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200, data: { ready: true, blockers: [], lessonCount: 1 } });
    expect(versionService.preflight).toHaveBeenCalledWith('course-1', expect.objectContaining({ requiredAssessmentKeys: ['assessment-1'] }));
    expect(versionService.publish).not.toHaveBeenCalled();
  });

  it('returns the same publisher validation error as an actionable blocker', async () => {
    versionService.preflight.mockRejectedValue(new UnprocessableEntityException('Approved transcript required for lesson lesson-1'));
    const res = response();

    await controller.preflightCoursePublish(request() as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { ready: false, blockers: [{ code: 'PUBLISH_CONTRACT_INVALID', message: 'Approved transcript required for lesson lesson-1' }] } });
    expect(versionService.publish).not.toHaveBeenCalled();
  });

  it.each([
    { kind: 'CONTENT', publicCover: null, draftCover: null, status: 'DRAFT' },
    { kind: 'SKILL', publicCover: 'https://example.test/previous.png', draftCover: 'https://example.test/edited.png', status: 'PUBLISHED' },
  ])('uses the saved $kind thumbnail from fresh readiness', async ({ kind, publicCover, draftCover, status }) => {
    const req = request();
    const promise = req.body.promise;
    const lesson = { id: 'lesson-1', title: 'Practice example', order: 1, sourceType: 'UPLOAD', content: 'Read this worked example.', isFree: true, duration: 0 };
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', title: 'Read an example', level: 'BEGINNER', price: 0,
      status, creatorResourceKind: kind, draftRevision: 7, thumbnail: publicCover,
      authoringDraft: { creatorContentFormat: 'ARTICLE', ...(draftCover ? { metadata: { thumbnail: draftCover } } : {}) },
      chapters: [{ id: 'chapter-1', title: 'Examples', order: 1, lessons: [lesson] }],
    });
    const tx = {
      $queryRaw: async () => [{ id: 'course-1', draft_revision: 7 }],
      courseVersion: {
        findFirst: async () => null, updateMany: vi.fn(), aggregate: async () => ({ _max: { versionNumber: 1 } }),
      create: vi.fn(async ({ data }: { data: { thumbnail: string | null } }) => ({ id: 'version-2', versionNumber: 2, thumbnail: data.thumbnail, sections: [] })),
      },
      course: { update: vi.fn() }, chapter: { updateMany: vi.fn() }, lesson: { updateMany: vi.fn() },
    };
    prisma.$transaction.mockImplementation((operation: any) => typeof operation === 'function' ? operation(tx) : Promise.all(operation));
    controller = new CourseController(prisma, new CourseVersionService(prisma));
    const body = { promise, completionMode: 'CONTENT_ONLY', outcomeMappings: [{ outcome: promise.outcomes[0], lessonKeys: ['lesson:lesson-1'], assessmentVersionIds: [] }] };
    const creator = { ...req, user: { ...req.user, userRole: 'CREATOR' }, body };
    const readiness = response();
    await controller.preflightCoursePublish(creator as any, readiness);
    expect(readiness.body.data).toMatchObject({ ready: true, draftRevision: 7 });
    const { sourceFingerprint, draftRevision } = readiness.body.data;
    const result = response();
    await controller.publishCourse({ ...creator, body: { ...body, expectedDraftRevision: draftRevision, expectedSourceFingerprint: sourceFingerprint } } as any, result);
    if (kind === 'CONTENT') {
      expect(result.statusCode).toBe(403);
      expect(result.body).toMatchObject({ success: false, code: 403, data: null });
      expect(tx.courseVersion.create).not.toHaveBeenCalled();
      expect(tx.course.update).not.toHaveBeenCalled();
      expect(tx.chapter.updateMany).not.toHaveBeenCalled();
      expect(tx.lesson.updateMany).not.toHaveBeenCalled();
      return;
    }
    expect(result.body).toMatchObject({ code: 200, data: { commandResult: { thumbnail: draftCover } } });
  });

  it('requires a saved thumbnail for a Skill even when the caller submits a cover', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'SKILL', thumbnail: null, price: 0 });
    versionService.preflight.mockResolvedValue({ ready: true, sourceFingerprint: 'a'.repeat(64), draftRevision: 0 });
    const req = request();
    const res = response();
    await controller.preflightCoursePublish({ ...req, body: { ...req.body, thumbnail: 'https://example.test/unsaved.png' } } as any, res);
    expect(res.body.data).toMatchObject({ ready: false, blockers: [{ code: 'COURSE_CONTENT_NOT_READY' }] });
  });

  it('validates paid lessons against the pending offer price while the public price stays unchanged', async () => {
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1', instructorId: 'owner-1', status: 'PUBLISHED',
      thumbnail: 'https://example.test/cover.png', price: 0, draftPrice: 450,
    });
    prisma.lesson.count.mockReset().mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    versionService.preflight.mockResolvedValue({ ready: true, lessonCount: 1, assessmentCount: 1 });
    const res = response();

    await controller.preflightCoursePublish(request() as any, res);

    expect(res.body.data).toMatchObject({ ready: true, blockers: [] });
    expect(versionService.preflight).toHaveBeenCalledOnce();
    expect(versionService.publish).not.toHaveBeenCalled();
  });

  it('requires fresh readiness when the draft changes between the cover guard and fingerprint', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', creatorResourceKind: 'SKILL', thumbnail: 'https://example.test/cover.png', price: 0, draftRevision: 7 });
    versionService.preflight.mockResolvedValue({ ready: true, draftRevision: 8, sourceFingerprint: 'a'.repeat(64) });
    const res = response();
    await controller.preflightCoursePublish(request() as any, res);
    expect(res.body.data).toMatchObject({ ready: false, blockers: [{ code: 'COURSE_DRAFT_CHANGED' }] });
  });

  it('returns 503 without running preflight when Creator eligibility is unavailable', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    const res = response();

    await controller.preflightCoursePublish({
      ...request(), user: { userId: 'owner-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(503);
    expect(versionService.preflight).not.toHaveBeenCalled();
  });
});
