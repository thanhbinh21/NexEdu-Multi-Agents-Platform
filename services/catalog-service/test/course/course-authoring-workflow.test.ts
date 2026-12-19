import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true, statusCode: 200 })),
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
const { AdminController } = await import('../../src/modules/admin/admin.controller.js');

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

describe('Course Authoring Workflow & Concurrency (WP02)', () => {
  let prisma: any;
  let courseController: InstanceType<typeof CourseController>;
  let adminController: InstanceType<typeof AdminController>;

  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, data: { allowed: true } })));
    vi.clearAllMocks();
    prisma = {
      course: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      chapter: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      lesson: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        aggregate: vi.fn(),
      },
      courseVersion: {
        findFirst: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      courseReviewSubmission: {
        findFirst: vi.fn(),
      },
      creatorWorkflowCommand: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      courseModerationAction: {
        findUnique: vi.fn(),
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

    courseController = new CourseController(prisma, {} as never);
    adminController = new AdminController(prisma, {} as never);
  });

  describe('updateCourse SUBMISSION_LOCKED', () => {
    it('serializes legacy Course updates with the submission lock', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-1',
        instructorId: 'creator-1',
        status: 'DRAFT',
        draftRevision: 2,
        title: 'Original Course',
        description: null,
        thumbnail: null,
        level: 'BEGINNER',
        categoryId: null,
        price: 0,
        draftPrice: null,
        slug: 'original-course',
        authoringDraft: null,
      });
      prisma.$queryRaw.mockResolvedValue([{
        id: 'course-1',
        title: 'Original Course',
        description: null,
        price: '0',
        draft_price: null,
        thumbnail: null,
        level: 'BEGINNER',
        status: 'DRAFT',
        slug: 'original-course',
        category_id: null,
        instructor_id: 'creator-1',
        draft_revision: 2,
        draft_editor_ids: [],
        authoring_draft: null,
      }]);
      prisma.courseReviewSubmission.findFirst.mockResolvedValue(null);
      prisma.courseVersion.count.mockResolvedValue(0);
      prisma.course.updateMany.mockResolvedValue({ count: 1 });
      prisma.course.update.mockResolvedValue({
        id: 'course-1',
        title: 'Updated Course',
        status: 'DRAFT',
        price: 0,
        draftRevision: 3,
      });

      const { response, state } = responseRecorder();
      await courseController.updateCourse(
        {
          headers: { 'x-trace-id': 'trace-legacy-update-lock' },
          params: { id: 'course-1' },
          query: {},
          method: 'PUT',
          url: '',
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: { title: 'Updated Course', expectedRevision: 2 },
        } as any,
        response,
      );

      expect(state.status, JSON.stringify(state.body)).toBe(200);
      expect(prisma.$queryRaw).toHaveBeenCalled();
      expect(prisma.courseReviewSubmission.findFirst).toHaveBeenCalledWith({
        where: { courseId: 'course-1', status: { in: ['SUBMITTED', 'APPROVED'] } },
      });
    });

    it('returns 409 SUBMISSION_LOCKED if active submission is SUBMITTED or APPROVED', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-1',
        instructorId: 'creator-1',
        status: 'DRAFT',
        draftRevision: 1,
      });
      prisma.$queryRaw.mockResolvedValue([{
        id: 'course-1', title: 'Course 1', description: null, price: '0', draft_price: null,
        thumbnail: null, level: 'BEGINNER', status: 'DRAFT', slug: 'course-1', category_id: null,
        instructor_id: 'creator-1', draft_revision: 1, draft_editor_ids: [], authoring_draft: null,
      }]);
      prisma.courseReviewSubmission.findFirst.mockResolvedValue({
        id: 'sub-1',
        status: 'SUBMITTED',
      });

      const { response, state } = responseRecorder();
      await courseController.updateCourse(
        {
          headers: { 'x-trace-id': 'trace-1' },
          params: { id: 'course-1' },
          query: {},
          method: 'PUT',
          url: '',
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: { title: 'New title' },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('SUBMISSION_LOCKED');
      expect(prisma.course.update).not.toHaveBeenCalled();
    });
  });

  describe('saveInstructorCourseDraft', () => {
    it('rejects a Creator Content document with an incomplete practice before locking or writing', async () => {
      const { response, state } = responseRecorder();
      await courseController.saveInstructorCourseDraft(
        {
          headers: { 'x-trace-id': 'trace-invalid-content-practice' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '88888888-8888-4888-8888-888888888888',
            expectedRevision: 2,
            authoringDraft: {
              creatorContentDocument: {
                title: 'HTTP trong thực tế',
                description: 'Tạo một API HTTP có thể kiểm tra được.',
                lesson: {
                  stableLessonKey: 'lesson:11111111-1111-4111-8111-111111111111',
                  title: 'Gửi request và đọc response',
                  format: 'ARTICLE',
                  source: { kind: 'TEXT', body: 'HTTP truyền dữ liệu giữa client và server.' },
                },
                attachments: [],
                practice: [{
                  key: 'inspect-response', title: '  ', prompt: 'Gửi một request GET và ghi lại status code.',
                  successCriteria: ['Ghi đúng status code'], order: 0,
                }],
              },
            },
          },
        } as any,
        response,
      );

      expect(state.status).toBe(400);
      expect(state.body).toMatchObject({ success: false, code: 400 });
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      expect(prisma.course.update).not.toHaveBeenCalled();
    });

    it('stores incomplete Content privately, replays an acknowledged save and rejects a stale command', async () => {
      const partial = { values: {
        title: 'A', description: '', language: 'vi', level: 'BEGINNER', format: 'VIDEO',
        articleSource: 'TEXT', body: '', pdf: null, videoKind: 'MEDIA', mediaAssetId: '', youtubeUrl: '', attachments: [],
      }, practices: [] };
      const body = { commandId: crypto.randomUUID(), expectedRevision: 2,
        metadata: { title: 'Unfinished draft' },
        authoringDraft: { creatorContentFormat: 'VIDEO', creatorContentPartial: partial },
      };
      const row = { id: 'course-1', title: 'Live', price: '0', level: 'BEGINNER', status: 'PUBLISHED',
        creator_resource_kind: 'CONTENT', instructor_id: 'creator-1', draft_revision: 2, draft_editor_ids: [],
        authoring_draft: { creatorContentDocument: { title: 'Old' } } };
      prisma.$queryRaw.mockResolvedValue([row]);
      prisma.course.update.mockResolvedValue({ title: 'Live', price: '0', draftPrice: null });
      const submit = async (commandId: string) => {
        const { response, state } = responseRecorder();
        await courseController.saveInstructorCourseDraft({
          headers: {}, params: { id: row.id }, user: { userId: row.instructor_id, userRole: 'creator' },
          body: { ...body, commandId },
        } as any, response);
        return state;
      };
      expect((await submit(body.commandId)).status).toBe(200);
      const write = prisma.course.update.mock.calls[0][0].data;
      expect(write).not.toHaveProperty('title');
      expect(write.authoringDraft.creatorContentPartial).toEqual(partial);
      expect(write.authoringDraft).not.toHaveProperty('creatorContentDocument');
      row.draft_revision++;
      prisma.creatorWorkflowCommand.findUnique.mockResolvedValueOnce(prisma.creatorWorkflowCommand.create.mock.calls[0][0].data);
      expect((await submit(body.commandId)).body.data.replayed).toBe(true);
      expect((await submit(crypto.randomUUID())).status).toBe(409);
      expect(prisma.course.update).toHaveBeenCalledTimes(1);
    });

    it('serializes slow/repeated Content writes on PostgreSQL and preserves the winning revision', async () => {
      const db = new PrismaService();
      const controller = new CourseController(db, {} as never);
      const id = crypto.randomUUID(), userId = crypto.randomUUID();
      const submit = async (title: string, expectedRevision: number, commandId = crypto.randomUUID(), actor = userId) => {
        const { response, state } = responseRecorder();
        await controller.saveInstructorCourseDraft({
          headers: {}, params: { id }, user: { userId: actor, userRole: 'creator' },
          body: { commandId, expectedRevision, authoringDraft: { creatorContentFormat: 'ARTICLE',
            creatorContentPartial: { practices: [], values: {
              title, description: '', language: 'vi', level: 'BEGINNER', format: 'ARTICLE',
              articleSource: 'TEXT', body: '', pdf: null, videoKind: 'MEDIA', mediaAssetId: '', youtubeUrl: '', attachments: [],
            } },
          } },
        } as any, response);
        return state;
      };
      try {
        await db.course.create({ data: { id, instructorId: userId, title: 'Autosave fixture', slug: id, creatorResourceKind: 'CONTENT' } });
        expect((await submit('X', 0, crypto.randomUUID(), crypto.randomUUID())).status).toBe(403);
        const first = crypto.randomUUID();
        const replies = await Promise.all([submit('A', 0, first), submit('A', 0, first)]);
        expect(replies.map(r => r.body.data.replayed).sort()).toEqual([false, true]);
        expect((await submit('AB', 1)).status).toBe(200);
        expect((await submit('old', 0)).status).toBe(409);
        expect((await submit('A', 0, first)).body.data.replayed).toBe(true);
        expect(await db.course.findUnique({ where: { id } })).toMatchObject({
          status: 'DRAFT', draftRevision: 2, authoringDraft: { creatorContentPartial: { values: { title: 'AB' } } },
        });
      } finally {
        await db.creatorWorkflowCommand.deleteMany({ where: { courseId: id, actorId: userId } });
        await db.course.deleteMany({ where: { id, instructorId: userId } });
        await db.$disconnect();
      }
    });

    it('executes draft save atomically and returns effective metadata', async () => {
      const mockCourseRow = {
        id: 'course-1',
        title: 'Original Title',
        description: 'Original Desc',
        price: '0',
        draft_price: null,
        thumbnail: null,
        level: 'BEGINNER',
        status: 'DRAFT',
        slug: 'original-title',
        category_id: null,
        instructor_id: 'creator-1',
        draft_revision: 2,
        draft_editor_ids: ['creator-1'],
        authoring_draft: null,
      };
      prisma.$queryRaw.mockResolvedValue([mockCourseRow]);
      prisma.courseReviewSubmission.findFirst.mockResolvedValue(null);
      prisma.creatorWorkflowCommand.findUnique.mockResolvedValue(null);
      prisma.course.update.mockResolvedValue({
        id: 'course-1',
        title: 'New Draft Title',
        description: 'Original Desc',
        price: '0',
        draftPrice: null,
        thumbnail: null,
        level: 'BEGINNER',
        status: 'DRAFT',
        slug: 'original-title',
        categoryId: null,
        instructorId: 'creator-1',
        draftRevision: 3,
        draftEditorIds: ['creator-1'],
        authoringDraft: {
          creatorContent: { format: 'SINGLE_VIDEO' },
        },
      });

      const { response, state } = responseRecorder();
      await courseController.saveInstructorCourseDraft(
        {
          headers: { 'x-trace-id': 'trace-draft-save' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'instructor' },
          body: {
            commandId: '99999999-9999-4999-8999-999999999999',
            expectedRevision: 2,
            metadata: { title: 'New Draft Title' },
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.success).toBe(true);
      expect(state.body.data.replayed).toBe(false);
      expect(state.body.data.draftRevision).toBe(3);
      expect(state.body.data.effectiveMetadata.title).toBe('New Draft Title');
      expect(prisma.creatorWorkflowCommand.create).toHaveBeenCalled();
    });
  });

  describe('importCreatorSkillIntoCourse', () => {
    it('rejects a soft-deleted draft Content source without copying it into the Course', async () => {
      const creatorDeletedAt = new Date('2026-11-30T12:00:00.000Z');
      prisma.$queryRaw.mockResolvedValue([{
        id: 'course-1', title: 'Target course', description: null, price: '0', draft_price: null,
        thumbnail: null, level: 'BEGINNER', status: 'DRAFT', slug: 'target-course', category_id: null,
        creator_resource_kind: 'COURSE', creator_deleted_at: null, instructor_id: 'creator-1',
        draft_revision: 2, draft_editor_ids: [], authoring_draft: null,
      }]);
      prisma.course.findUnique.mockResolvedValue({
        id: 'content-1', title: 'Private article', instructorId: 'creator-1', creatorResourceKind: 'CONTENT',
        creatorDeletedAt, status: 'DRAFT', draftRevision: 4,
        authoringDraft: {
          creatorContentDocument: {
            title: 'Private article', description: 'A saved article used for a regression check.', priceVnd: 0,
            lesson: { stableLessonKey: 'lesson:private-article', title: 'Private article', format: 'ARTICLE', source: { kind: 'TEXT', body: 'This draft should no longer be importable.' } },
            attachments: [], practice: [],
          },
        },
      });
      prisma.chapter.findMany = vi.fn().mockResolvedValue([]);
      prisma.lesson.aggregate.mockResolvedValue({ _count: { _all: 1 }, _sum: { duration: 0 } });
      prisma.course.update.mockResolvedValue({ draftRevision: 3 });

      const { response, state } = responseRecorder();
      await courseController.importCreatorSkillIntoCourse(
        {
          headers: { 'x-trace-id': 'trace-deleted-content-import' },
          params: { id: 'course-1' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            expectedRevision: 2,
            sourceKind: 'CONTENT',
            sourceContentId: 'content-1',
            expectedSourceRevision: 4,
            replaceExisting: false,
          },
        } as any,
        response,
      );

      expect(state.status).toBe(404);
      expect(state.body).toMatchObject({ success: false, code: 404 });
      expect(prisma.chapter.create).not.toHaveBeenCalled();
      expect(prisma.lesson.create).not.toHaveBeenCalled();
      expect(prisma.course.update).not.toHaveBeenCalled();
      expect(prisma.creatorWorkflowCommand.create).not.toHaveBeenCalled();
    });
  });

  describe('Admin updateCourseStatus unreleased draft protection', () => {
    it('rejects REINSTATE with 409 if course has never been published', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-draft-only',
        status: 'ARCHIVED',
      });
      prisma.courseVersion.findFirst.mockResolvedValue(null);

      const { response, state } = responseRecorder();
      await adminController.updateCourseStatus(
        {
          headers: { 'x-trace-id': 'trace-admin-reinstate' },
          params: { id: 'course-draft-only' },
          user: { userId: 'admin-1', userRole: 'ADMIN' },
          body: {
            action: 'REINSTATE',
            reason: 'Legitimate moderation review reason for testing reinstate',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('chưa từng xuất bản phiên bản nào');
      expect(prisma.course.update).not.toHaveBeenCalled();
    });

    it('allows REINSTATE if course previously had a published version', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 'course-published-before',
        status: 'ARCHIVED',
      });
      prisma.courseVersion.findFirst.mockResolvedValue({
        id: 'version-1',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      });
      prisma.courseModerationAction.findUnique.mockResolvedValue(null);
      prisma.$queryRaw.mockResolvedValue([{
        id: 'course-published-before', creator_resource_kind: 'COURSE', creator_deleted_at: null,
      }]);
      prisma.course.update.mockResolvedValue({
        id: 'course-published-before',
        status: 'PUBLISHED',
      });

      const { response, state } = responseRecorder();
      await adminController.updateCourseStatus(
        {
          headers: { 'x-trace-id': 'trace-admin-reinstate-ok' },
          params: { id: 'course-published-before' },
          user: { userId: 'admin-1', userRole: 'ADMIN' },
          body: {
            action: 'REINSTATE',
            reason: 'Reinstate valid course after compliance clearance',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(prisma.course.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'PUBLISHED' }),
        }),
      );
    });
  });
});
