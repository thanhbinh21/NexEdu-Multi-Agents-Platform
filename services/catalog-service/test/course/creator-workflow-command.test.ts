import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  stableJsonStringify,
  hashPayload,
  runCreatorWorkflowCommand,
} from '../../src/modules/creator-path/application/creator-workflow-command.js';
import {
  withCourseDraftLock,
  computeEffectiveCourseMetadata,
} from '../../src/modules/curriculum/application/course-authoring-command.js';

describe('creator-workflow-command', () => {
  it('computes deterministic payload hash regardless of key order', () => {
    const payload1 = { a: 1, b: 'test', c: { x: true, y: [1, 2] } };
    const payload2 = { c: { y: [1, 2], x: true }, b: 'test', a: 1 };
    expect(hashPayload(payload1)).toBe(hashPayload(payload2));
    expect(stableJsonStringify(payload1)).toBe(stableJsonStringify(payload2));
  });

  describe('runCreatorWorkflowCommand idempotency & replay', () => {
    let prismaMock: any;

    beforeEach(() => {
      prismaMock = {
        creatorWorkflowCommand: {
          findUnique: vi.fn(),
          create: vi.fn(),
        },
        $queryRaw: vi.fn().mockResolvedValue([{ id: 'course-1' }]),
        $transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => {
          return cb(prismaMock);
        }),
      };
    });

    const context = {
      actorId: 'creator-1',
      commandId: '11111111-1111-4111-8111-111111111111',
      operation: 'UPDATE_COURSE',
      subjectType: 'COURSE',
      subjectId: 'course-1',
      courseId: 'course-1',
      payload: { title: 'Updated Title' },
    };

    it('executes mutation and records command with replayed: false on first call', async () => {
      prismaMock.creatorWorkflowCommand.findUnique.mockResolvedValue(null);

      const result = await runCreatorWorkflowCommand(prismaMock, context, async () => ({
        result: { updated: true, revision: 2 },
        fromState: { revision: 1 },
        toState: { revision: 2 },
      }));

      expect(result).toEqual({ updated: true, revision: 2, replayed: false });
      expect(prismaMock.creatorWorkflowCommand.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'creator-1',
            commandId: '11111111-1111-4111-8111-111111111111',
            operation: 'UPDATE_COURSE',
          }),
        }),
      );
    });

    it('returns stored result with replayed: true on exact duplicate command', async () => {
      const requestHash = hashPayload(context.payload);
      prismaMock.creatorWorkflowCommand.findUnique.mockResolvedValue({
        actorId: 'creator-1',
        commandId: context.commandId,
        operation: 'UPDATE_COURSE',
        subjectType: 'COURSE',
        subjectId: 'course-1',
        requestHash,
        result: { updated: true, revision: 2 },
      });

      const result = await runCreatorWorkflowCommand(prismaMock, context, async () => {
        throw new Error('Should not be called on replay');
      });

      expect(result).toEqual({ updated: true, revision: 2, replayed: true });
      expect(prismaMock.creatorWorkflowCommand.create).not.toHaveBeenCalled();
    });

    it('rechecks the exact receipt after taking the Course lock for a concurrent replay', async () => {
      const requestHash = hashPayload(context.payload);
      const stored = {
        actorId: 'creator-1',
        commandId: context.commandId,
        operation: 'UPDATE_COURSE',
        subjectType: 'COURSE',
        subjectId: 'course-1',
        requestHash,
        result: { updated: true, revision: 2 },
      };
      prismaMock.creatorWorkflowCommand.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(stored);

      const execute = vi.fn(async () => ({ result: { updated: false }, fromState: {}, toState: {} }));
      const result = await runCreatorWorkflowCommand(prismaMock, context, execute);

      expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
      expect(execute).not.toHaveBeenCalled();
      expect(result).toEqual({ updated: true, revision: 2, replayed: true });
    });

    it('throws 409 COMMAND_REUSED on duplicate commandId with different payload or operation', async () => {
      prismaMock.creatorWorkflowCommand.findUnique.mockResolvedValue({
        actorId: 'creator-1',
        commandId: context.commandId,
        operation: 'UPDATE_COURSE',
        subjectType: 'COURSE',
        subjectId: 'course-1',
        requestHash: 'different-hash',
        result: { updated: true, revision: 2 },
      });

      await expect(
        runCreatorWorkflowCommand(prismaMock, context, async () => ({
          result: { updated: true },
          fromState: {},
          toState: {},
        })),
      ).rejects.toThrow('COMMAND_REUSED');
    });
  });
});

describe('course-authoring-command withCourseDraftLock', () => {
  let txMock: any;

  beforeEach(() => {
    txMock = {
      $queryRaw: vi.fn(),
      courseReviewSubmission: {
        findFirst: vi.fn(),
      },
    };
  });

  const baseCourseRow = {
    id: 'course-1',
    title: 'Khóa học React',
    description: 'Mô tả',
    price: '0',
    draft_price: null,
    thumbnail: 'https://example.com/thumb.png',
    level: 'BEGINNER',
    status: 'DRAFT',
    slug: 'khoa-hoc-react',
    category_id: null,
    instructor_id: 'creator-1',
    draft_revision: 2,
    draft_editor_ids: ['creator-1'],
    authoring_draft: null,
  };

  it('locks course and increments revision, accumulates editorIds', async () => {
    txMock.$queryRaw.mockResolvedValue([baseCourseRow]);
    txMock.courseReviewSubmission.findFirst.mockResolvedValue(null);

    const locked = await withCourseDraftLock(txMock, 'course-1', 2, {
      userId: 'creator-2',
      userRole: 'admin',
    });

    expect(locked.currentRevision).toBe(2);
    expect(locked.nextRevision).toBe(3);
    expect(locked.editorIds).toEqual(['creator-1', 'creator-2']);
  });

  it('throws 409 SUBMISSION_LOCKED if an active submission exists in SUBMITTED or APPROVED', async () => {
    txMock.$queryRaw.mockResolvedValue([baseCourseRow]);
    txMock.courseReviewSubmission.findFirst.mockResolvedValue({
      id: 'sub-1',
      status: 'SUBMITTED',
    });

    await expect(
      withCourseDraftLock(txMock, 'course-1', 2, { userId: 'creator-1' }),
    ).rejects.toThrow('SUBMISSION_LOCKED');
  });

  it('throws 409 DRAFT_REVISION_CONFLICT if expectedRevision does not match current draftRevision', async () => {
    txMock.$queryRaw.mockResolvedValue([baseCourseRow]);
    txMock.courseReviewSubmission.findFirst.mockResolvedValue(null);

    await expect(
      withCourseDraftLock(txMock, 'course-1', 1, { userId: 'creator-1' }),
    ).rejects.toThrow('DRAFT_REVISION_CONFLICT');
  });

  it('throws 403 ForbiddenException if actor is not the course instructor nor admin', async () => {
    txMock.$queryRaw.mockResolvedValue([baseCourseRow]);

    await expect(
      withCourseDraftLock(txMock, 'course-1', 2, {
        userId: 'stranger-id',
        userRole: 'student',
      }),
    ).rejects.toThrow('Không có quyền');
  });
});

describe('computeEffectiveCourseMetadata', () => {
  it('returns base course metadata when course was never published', () => {
    const course = {
      title: 'Original Title',
      description: 'Original Desc',
      thumbnail: 'https://example.com/thumb.png',
      level: 'BEGINNER',
      categoryId: 'cat-1',
      price: 100000,
      draftPrice: null,
      authoringDraft: null,
    };

    const effective = computeEffectiveCourseMetadata(course, false);
    expect(effective.title).toBe('Original Title');
    expect(effective.price).toBe(100000);
  });

  it('overlays authoringDraft.metadata when course was previously published', () => {
    const course = {
      title: 'Published Title',
      description: 'Published Desc',
      thumbnail: 'https://example.com/old-thumb.png',
      level: 'BEGINNER',
      categoryId: 'cat-1',
      price: 200000,
      draftPrice: 250000,
      authoringDraft: {
        metadata: {
          title: 'Pending New Title',
          thumbnail: 'https://example.com/new-thumb.png',
        },
      },
    };

    const effective = computeEffectiveCourseMetadata(course, true);
    expect(effective.title).toBe('Pending New Title');
    expect(effective.thumbnail).toBe('https://example.com/new-thumb.png');
    expect(effective.description).toBe('Published Desc');
    expect(effective.price).toBe(250000);
  });
});
