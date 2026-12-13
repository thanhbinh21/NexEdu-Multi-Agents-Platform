import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true, statusCode: 200 })),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
}));

const cacheMocks = vi.hoisted(() => ({
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
}));

const mediaMocks = vi.hoisted(() => ({ fetchInternalMediaReadiness: vi.fn() }));

vi.mock('@lms/cache', () => ({
  cacheGet: vi.fn((_key: string, loader: () => unknown) => loader()),
  cacheInvalidate: cacheMocks.cacheInvalidate,
  cacheInvalidatePattern: cacheMocks.cacheInvalidatePattern,
}));

vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: mediaMocks.fetchInternalMediaReadiness }));

const { CourseController } = await import('../../src/modules/course/course.controller.js');
const { AdminController } = await import('../../src/modules/admin/admin.controller.js');
const { CreatorReviewService } = await import('../../src/modules/course/application/creator-review.service.js');

function responseRecorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    locals: {},
    status(code: number) {
      state.status = code;
      return response;
    },
    json(body: unknown) {
      state.body = body;
      return body;
    },
  };
  return { response, state };
}

describe('Creator Review & Sole Publish Workflow (WP03)', () => {
  let prisma: any;
  let reviewService: InstanceType<typeof CreatorReviewService>;
  let courseController: InstanceType<typeof CourseController>;
  let adminController: InstanceType<typeof AdminController>;

  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, data: { allowed: true } })));
    vi.clearAllMocks();
    prisma = {
      course: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      chapter: {
        findFirst: vi.fn(),
        updateMany: vi.fn(),
      },
      lesson: {
        findFirst: vi.fn(),
        updateMany: vi.fn(),
      },
      courseVersion: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        aggregate: vi.fn().mockResolvedValue({ _max: { versionNumber: 1 } }),
      },
      sectionVersion: { findMany: vi.fn().mockResolvedValue([]) },
      courseReviewSubmission: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
        update: vi.fn(),
      },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), create: vi.fn() },
      creatorWorkflowCommand: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => {
        if (typeof cb === 'function') {
          return cb(prisma);
        }
        return Promise.all(cb);
      }),
      $queryRaw: vi.fn(),
    };

    reviewService = new CreatorReviewService(prisma);
    courseController = new CourseController(prisma, {} as never, reviewService);
    adminController = new AdminController(prisma, reviewService);
  });

  describe('Submit draft for review (POST /api/instructor/courses/:id/submissions)', () => {
    it('freezes the Creator resource kind and Skill composition in the reviewed CourseVersion', async () => {
      const composition = {
        schemaVersion: 1,
        imports: [{
          sourceSkillId: 'skill-1',
          sourceSkillTitle: 'TypeScript Skill',
          sourceVersionId: 'skill-version-1',
          sourceVersionNumber: 1,
          sourceFingerprint: 'skill-fingerprint',
          targetSectionKeys: ['section:imported'],
          targetLessonKeys: ['lesson:imported'],
        }],
      };
      prisma.$queryRaw.mockResolvedValue([{
        id: 'course-1', title: 'Skill', status: 'DRAFT', instructor_id: 'creator-1',
        draft_revision: 3, draft_editor_ids: ['creator-1'],
      }]);
      prisma.courseReviewSubmission.findFirst.mockResolvedValue(null);
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-1', instructorId: 'creator-1', creatorResourceKind: 'SKILL',
        title: 'Skill', description: 'Description', thumbnail: 'https://example.test/thumbnail.png',
        price: 0, draftPrice: null, level: 'BEGINNER', categoryId: 'typescript',
        authoringDraft: { creatorComposition: composition },
        chapters: [{ id: 'imported', title: 'Imported Skill', order: 0, lessons: [{
          id: 'lesson-1', title: 'Lesson', order: 0, sourceType: 'UPLOAD', videoUrl: null,
          content: 'A complete text lesson for review.', duration: 0, isFree: true, transcripts: [],
        }] }],
      });
      prisma.courseVersion.findFirst.mockResolvedValue(null);
      prisma.courseVersion.create.mockResolvedValue({ id: 'version-1' });
      prisma.courseReviewSubmission.create.mockResolvedValue({ id: 'submission-1' });

      await reviewService.createSubmission('course-1', 'creator-1', 'CREATOR', {
        commandId: '88888888-8888-4888-8888-888888888888',
        expectedRevision: 3,
        publishInput: {
          completionMode: 'CONTENT_ONLY',
          promise: {
            outcomes: ['Apply TypeScript union narrowing'],
            targetLearners: ['Frontend developers'],
            prerequisites: [],
            workload: 'One hour',
            language: 'vi',
            completionSummary: 'Read the lesson',
          },
          outcomeMappings: [{
            outcome: 'Apply TypeScript union narrowing',
            lessonKeys: ['lesson:lesson-1'],
            assessmentVersionIds: [],
          }],
        },
      }, 'trace-skill-submission');

      expect(prisma.courseVersion.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          creatorResourceKind: 'SKILL',
          creatorComposition: composition,
        }),
      }));
    });

    it('rejects with 409 SUBMISSION_LOCKED if active submission already exists', async () => {
      const mockCourseRow = {
        id: 'course-1',
        title: 'Course 1',
        instructor_id: 'creator-1',
        status: 'DRAFT',
        draft_revision: 2,
        draft_editor_ids: ['creator-1'],
      };
      prisma.$queryRaw.mockResolvedValue([mockCourseRow]);
      prisma.courseReviewSubmission.findFirst.mockResolvedValue({
        id: 'sub-active',
        status: 'SUBMITTED',
      });

      const { response, state } = responseRecorder();
      await courseController.submitCourseForReview(
        {
          headers: { 'x-trace-id': 'trace-sub-1' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '11111111-1111-4111-8111-111111111111',
            expectedRevision: 2,
            publishInput: {
              promise: {
                outcomes: ['Understand closures'],
                targetLearners: ['Beginners'],
                prerequisites: [],
                workload: '1 hour',
                language: 'vi',
                completionSummary: 'Watch lesson and finish',
              },
            },
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('SUBMISSION_LOCKED');
      expect(prisma.courseReviewSubmission.create).not.toHaveBeenCalled();
    });

    it('rejects with 409 REVISION_CONFLICT if draftRevision does not match expectedRevision', async () => {
      const mockCourseRow = {
        id: 'course-1',
        title: 'Course 1',
        instructor_id: 'creator-1',
        status: 'DRAFT',
        draft_revision: 5,
        draft_editor_ids: ['creator-1'],
      };
      prisma.$queryRaw.mockResolvedValue([mockCourseRow]);
      prisma.courseReviewSubmission.findFirst.mockResolvedValue(null);

      const { response, state } = responseRecorder();
      await courseController.submitCourseForReview(
        {
          headers: { 'x-trace-id': 'trace-sub-2' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '22222222-2222-4222-8222-222222222222',
            expectedRevision: 4, // stale revision
            publishInput: {
              promise: {
                outcomes: ['Understand closures'],
                targetLearners: ['Beginners'],
                prerequisites: [],
                workload: '1 hour',
                language: 'vi',
                completionSummary: 'Watch lesson',
              },
            },
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('REVISION_CONFLICT');
    });
  });

  describe('Withdraw submission (POST /api/instructor/submissions/:id/withdraw)', () => {
    it('allows submitter to withdraw SUBMITTED submission', async () => {
      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        courseId: 'course-1',
        submittedBy: 'creator-1',
        status: 'SUBMITTED',
        revision: 1,
        course: { id: 'course-1', instructorId: 'creator-1' },
      });
      prisma.$queryRaw.mockResolvedValue([{ id: 'course-1' }]);
      prisma.courseReviewSubmission.update.mockResolvedValue({
        id: 'sub-1',
        status: 'WITHDRAWN',
        revision: 2,
      });

      const { response, state } = responseRecorder();
      await courseController.withdrawCourseSubmission(
        {
          headers: { 'x-trace-id': 'trace-withdraw-1' },
          params: { id: 'sub-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '33333333-3333-4333-8333-333333333333',
            expectedRevision: 1,
            reason: 'Need to add more resources before review',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.data.result.status).toBe('WITHDRAWN');
      expect(prisma.courseReviewSubmission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sub-1' },
          data: expect.objectContaining({ status: 'WITHDRAWN' }),
        }),
      );
    });

    it('rejects with 409 if submission is already terminal (REJECTED or PUBLISHED)', async () => {
      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-terminal',
        courseId: 'course-1',
        submittedBy: 'creator-1',
        status: 'REJECTED',
        revision: 2,
        course: { id: 'course-1', instructorId: 'creator-1' },
      });
      prisma.$queryRaw.mockResolvedValue([{ id: 'course-1' }]);

      const { response, state } = responseRecorder();
      await courseController.withdrawCourseSubmission(
        {
          headers: { 'x-trace-id': 'trace-withdraw-terminal' },
          params: { id: 'sub-terminal' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '44444444-4444-4444-8444-444444444444',
            expectedRevision: 2,
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('INVALID_STATE');
      expect(prisma.courseReviewSubmission.update).not.toHaveBeenCalled();
    });
  });

  describe('Admin review with Separation of Duties (POST /api/admin/course-submissions/:id/review)', () => {
    it('blocks self-review with 403 if admin was submitter or editor', async () => {
      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        courseId: 'course-1',
        submittedBy: 'admin-author',
        editorIds: ['admin-author', 'creator-1'],
        status: 'SUBMITTED',
        revision: 1,
      });

      const { response, state } = responseRecorder();
      await adminController.reviewAdminCourseSubmission(
        {
          headers: { 'x-trace-id': 'trace-review-self' },
          params: { id: 'sub-1' },
          user: { userId: 'admin-author', userRole: 'ADMIN' },
          body: {
            commandId: '55555555-5555-4555-8555-555555555555',
            expectedRevision: 1,
            decision: 'APPROVE',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(403);
      expect(state.body.message).toContain('FORBIDDEN_SELF_REVIEW');
      expect(prisma.courseReviewSubmission.update).not.toHaveBeenCalled();
    });

    it('allows independent admin to APPROVE submission', async () => {
      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        courseId: 'course-1',
        submittedBy: 'creator-1',
        editorIds: ['creator-1'],
        status: 'SUBMITTED',
        revision: 1,
        sourceFingerprint: 'f'.repeat(64),
      });
      prisma.$queryRaw.mockResolvedValue([{ id: 'course-1' }]);
      prisma.courseReviewSubmission.update.mockResolvedValue({
        id: 'sub-1',
        status: 'APPROVED',
        revision: 2,
        reviewedBy: 'independent-admin',
        reviewedAt: new Date(),
      });

      const { response, state } = responseRecorder();
      await adminController.reviewAdminCourseSubmission(
        {
          headers: { 'x-trace-id': 'trace-review-approve' },
          params: { id: 'sub-1' },
          user: { userId: 'independent-admin', userRole: 'ADMIN' },
          body: {
            commandId: '66666666-6666-4666-8666-666666666666',
            expectedRevision: 1,
            decision: 'APPROVE',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.data.result.status).toBe('APPROVED');
      expect(prisma.courseReviewSubmission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sub-1' },
          data: expect.objectContaining({
            status: 'APPROVED',
            reviewedBy: 'independent-admin',
          }),
        }),
      );
    });

    it('requires minimum 5-character reason when REQUEST_CHANGES', async () => {
      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        courseId: 'course-1',
        submittedBy: 'creator-1',
        editorIds: ['creator-1'],
        status: 'SUBMITTED',
        revision: 1,
      });

      const { response, state } = responseRecorder();
      await adminController.reviewAdminCourseSubmission(
        {
          headers: { 'x-trace-id': 'trace-review-changes-no-reason' },
          params: { id: 'sub-1' },
          user: { userId: 'independent-admin', userRole: 'ADMIN' },
          body: {
            commandId: '77777777-7777-4777-8777-777777777777',
            expectedRevision: 1,
            decision: 'REQUEST_CHANGES',
            reason: 'bad', // too short
          },
        } as any,
        response,
      );

      expect(state.status).toBe(400);
      expect(state.body.message).toContain('Lý do');
    });
  });

  describe('Admin submission detail snapshot', () => {
    it('returns only version-bound approved captions with the submitted LessonVersion', async () => {
      const lesson = { id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'Lesson' };
      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        courseId: 'course-1',
        courseVersionId: 'version-1',
        courseVersion: { id: 'version-1', sections: [{ id: 'section-1', lessons: [lesson] }] },
      });
      prisma.courseVersion.findFirst.mockResolvedValue(null);
      prisma.courseReviewSubmission.findMany.mockResolvedValue([]);
      const transcript = {
        id: 'caption-1', lessonId: 'lesson-1', lessonVersionId: 'lesson-version-1',
        contentKind: 'VERBATIM_TRANSCRIPT', status: 'READY', reviewStatus: 'APPROVED',
        language: 'vi', fullText: 'Approved exact-version captions', segments: [], contentHash: 'caption-hash',
      };
      prisma.lessonTranscript.findMany.mockResolvedValue([transcript]);

      const detail = await reviewService.getAdminSubmissionDetail('sub-1');

      expect(detail.submission.courseVersion.sections[0].lessons[0].transcripts).toEqual([transcript]);
      expect(prisma.lessonTranscript.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ lessonVersionId: { in: ['lesson-version-1'] }, status: 'READY', reviewStatus: 'APPROVED' }),
      }));
    });
  });

  describe('Sole publish from APPROVED submission (POST /api/courses/:id/publish)', () => {
    it('cannot publish a submission withdrawn before the locked state recheck', async () => {
      const approved = {
        id: 'sub-race', courseId: 'course-race', courseVersionId: 'version-race',
        status: 'APPROVED', revision: 3, sourceFingerprint: 'c'.repeat(64),
        course: { id: 'course-race', instructorId: 'creator-1' },
        courseVersion: { sections: [{ lessons: [] }] },
      };
      prisma.courseReviewSubmission.findUnique
        .mockResolvedValueOnce(approved)
        .mockResolvedValueOnce({ ...approved, status: 'WITHDRAWN', revision: 4 });
      prisma.$queryRaw.mockResolvedValue([{ id: 'course-race', status: 'PUBLISHED', draft_revision: 4 }]);

      await expect(reviewService.publishApprovedSubmission(
        'course-race', 'creator-1', 'instructor', {
          commandId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          submissionId: 'sub-race', expectedRevision: 3,
        }, 'trace-publish-withdraw-race',
      )).rejects.toThrow('SUBMISSION_STATE_CONFLICT');
      expect(prisma.courseVersion.update).not.toHaveBeenCalled();
      expect(prisma.courseVersion.updateMany).not.toHaveBeenCalled();
    });

    it('rechecks approved snapshot media readiness before publication', async () => {
      const submission = {
        id: 'sub-media',
        courseId: 'course-media',
        courseVersionId: 'version-media',
        submittedBy: 'creator-1',
        editorIds: ['creator-1'],
        status: 'APPROVED',
        revision: 2,
        sourceFingerprint: 'f'.repeat(64),
        course: { id: 'course-media', instructorId: 'creator-1' },
        courseVersion: {
          sections: [{ lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', type: 'VIDEO', videoSource: 'UPLOAD', mediaAssetId: 'asset-1', title: 'Video' }] }],
        },
      };
      prisma.courseReviewSubmission.findUnique
        .mockResolvedValueOnce(submission)
        .mockResolvedValueOnce(submission);
      prisma.$queryRaw.mockResolvedValue([{ id: 'course-media', status: 'DRAFT', draft_revision: 4 }]);
      mediaMocks.fetchInternalMediaReadiness.mockResolvedValue(new Map([['asset-1', {
        id: 'asset-1', type: 'VIDEO', status: 'FAILED', accessClass: 'COURSE_CONTENT',
        courseId: 'course-media', lessonId: 'lesson-1', uploaderId: 'creator-1',
      }]]));

      await expect(reviewService.publishApprovedSubmission(
        'course-media',
        'creator-1',
        'instructor',
        {
          commandId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          submissionId: 'sub-media',
          expectedRevision: 2,
          expectedSourceFingerprint: 'f'.repeat(64),
        },
        'trace-publish-media',
      )).rejects.toThrow('MEDIA_NOT_READY');
      expect(prisma.courseVersion.update).not.toHaveBeenCalled();
      expect(mediaMocks.fetchInternalMediaReadiness).toHaveBeenCalledWith(['asset-1'], 'trace-publish-media');
    });

    it('rejects a valid legacy publish payload without an approved submission ID', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-legacy',
        instructorId: 'creator-1',
        status: 'DRAFT',
      });

      const { response, state } = responseRecorder();
      await courseController.publishCourse(
        {
          headers: { 'x-trace-id': 'trace-direct-publish-blocked' },
          params: { id: 'course-legacy' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            promise: {
              outcomes: ['Understand the course'],
              targetLearners: ['Beginners'],
              prerequisites: [],
              workload: 'One hour',
              language: 'en',
              completionSummary: 'Complete the lesson.',
            },
          },
        } as any,
        response,
      );

      expect(state.status).toBe(403);
      expect(state.body.message).toContain('Direct publication is available only to an eligible Creator');
      expect(prisma.courseVersion.create).not.toHaveBeenCalled();
    });

    it('publishes course and updates previous versions to RETIRED and submission to PUBLISHED', async () => {
      prisma.course.findUnique
        .mockResolvedValueOnce({
          id: 'course-1',
          instructorId: 'creator-1',
          status: 'DRAFT',
          price: 0,
        })
        .mockResolvedValueOnce({
          id: 'course-1',
          title: 'Course 1',
          status: 'PUBLISHED',
          price: 0,
          thumbnail: 'https://example.com/thumb.jpg',
        });

      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-approved',
        courseId: 'course-1',
        courseVersionId: 'version-draft-1',
        status: 'APPROVED',
        sourceFingerprint: 'f'.repeat(64),
        course: { id: 'course-1', instructorId: 'creator-1' },
        courseVersion: {
          id: 'version-draft-1',
          thumbnail: 'https://example.com/thumb.jpg',
          price: 0,
          sections: [{ lessons: [{ id: 'l1' }] }],
        },
      });

      prisma.$queryRaw.mockResolvedValue([
        {
          id: 'course-1',
          status: 'DRAFT',
          draft_revision: 3,
        },
      ]);

      prisma.courseVersion.update.mockResolvedValue({
        id: 'version-draft-1',
        versionNumber: 2,
        status: 'PUBLISHED',
        thumbnail: 'https://example.com/thumb.jpg',
        price: 0,
        sections: [{ lessons: [{ id: 'l1' }] }],
      });

      const { response, state } = responseRecorder();
      await courseController.publishCourse(
        {
          headers: { 'x-trace-id': 'trace-publish-sole' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '88888888-8888-4888-8888-888888888888',
            submissionId: 'sub-approved',
            expectedSourceFingerprint: 'f'.repeat(64),
          },
        } as any,
        response,
      );

      expect(cacheMocks.cacheInvalidate).toHaveBeenCalledWith(
        'cache:courses:price-range', 'cache:courses:price-range:public-v2',
        'cache:categories:all', 'cache:categories:public-v2',
      );
      expect(state.status).toBe(200);
      expect(state.body.data.status).toBe('PUBLISHED');
      expect(prisma.courseVersion.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            courseId: 'course-1',
            status: 'PUBLISHED',
            id: { not: 'version-draft-1' },
          }),
          data: { status: 'RETIRED' },
        }),
      );
      expect(prisma.courseReviewSubmission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sub-approved' },
          data: expect.objectContaining({ status: 'PUBLISHED' }),
        }),
      );
    });

    it('rejects publishing if submission is NOT in APPROVED state', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-1',
        instructorId: 'creator-1',
        status: 'DRAFT',
      });

      prisma.courseReviewSubmission.findUnique.mockResolvedValue({
        id: 'sub-pending',
        courseId: 'course-1',
        status: 'SUBMITTED', // not approved!
        course: { id: 'course-1', instructorId: 'creator-1' },
      });

      const { response, state } = responseRecorder();
      await courseController.publishCourse(
        {
          headers: { 'x-trace-id': 'trace-publish-unapproved' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '99999999-9999-4999-8999-999999999999',
            submissionId: 'sub-pending',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('SUBMISSION_NOT_APPROVED');
      expect(prisma.courseVersion.update).not.toHaveBeenCalled();
    });
  });
});
