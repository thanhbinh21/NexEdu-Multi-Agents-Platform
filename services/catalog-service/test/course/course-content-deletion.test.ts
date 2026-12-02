import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true, statusCode: 200 })),
}));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);

const cache = vi.hoisted(() => ({ cacheInvalidatePattern: vi.fn() }));
vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: cache.cacheInvalidatePattern }));

import { CourseManagementService } from '../../src/modules/course/application/course-management.service.js';
import { withCourseDraftLock } from '../../src/modules/curriculum/application/course-authoring-command.js';
import { AdminModerationService } from '../../src/modules/admin/application/admin-moderation.service.js';

const actor = { courseId: 'content-1', instructorId: 'creator-1', userRole: 'CREATOR', traceId: 'trace-1' };

function setup(initial: Record<string, unknown>, current = initial) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: actor.courseId }]),
    course: {
      findUnique: vi.fn().mockResolvedValue(current),
      update: vi.fn().mockResolvedValue({ ...current, creatorDeletedAt: new Date() }),
      delete: vi.fn(),
    },
  };
  const prisma = {
    course: { findUnique: vi.fn().mockResolvedValue(initial) },
    $transaction: vi.fn(async (callback: (value: typeof tx) => unknown) => callback(tx)),
  };
  return { service: new CourseManagementService(prisma as never), prisma, tx };
}

function content(status: 'DRAFT' | 'ARCHIVED' | 'PUBLISHED', creatorDeletedAt: Date | null = null) {
  return {
    id: actor.courseId,
    instructorId: actor.instructorId,
    creatorResourceKind: 'CONTENT',
    creatorDeletedAt,
    status,
    versions: [{ id: 'published-version-1' }],
    enrollmentSignals: [{ id: 'learner-history-1' }],
    reviews: [{ id: 'review-1' }],
    certificateTemplates: [],
    reviewSubmissions: [],
    workflowCommands: [],
  };
}

describe('Creator Content soft deletion', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['DRAFT', 'ARCHIVED'] as const)('tombstones owned %s Content without changing history or serving fields', async (status) => {
    const { service, tx } = setup(content(status));

    await expect(service.deleteDraftCourse(actor)).resolves.toEqual({ kind: 'content-deleted' });

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.course.update).toHaveBeenCalledWith({
      where: { id: actor.courseId },
      data: { creatorDeletedAt: expect.any(Date) },
    });
    expect(tx.course.delete).not.toHaveBeenCalled();
  });

  it('treats a repeated Content delete as idempotent under the row lock', async () => {
    const tombstone = new Date('2026-12-01T00:00:00.000Z');
    const { service, tx } = setup(content('ARCHIVED'), content('ARCHIVED', tombstone));

    await expect(service.deleteDraftCourse(actor)).resolves.toEqual({ kind: 'content-deleted' });
    expect(tx.course.update).not.toHaveBeenCalled();
    expect(tx.course.delete).not.toHaveBeenCalled();
  });

  it('rechecks status after locking and leaves a changed Content untouched', async () => {
    const { service, tx } = setup(content('DRAFT'), content('PUBLISHED'));

    await expect(service.deleteDraftCourse(actor)).resolves.toEqual({ kind: 'status-forbidden' });
    expect(tx.course.update).not.toHaveBeenCalled();
    expect(tx.course.delete).not.toHaveBeenCalled();
  });

  it('rechecks Creator ownership under the lock even for an Admin caller', async () => {
    const { service, tx } = setup(content('DRAFT'), { ...content('DRAFT'), instructorId: 'creator-2' });

    await expect(service.deleteDraftCourse({ ...actor, userRole: 'ADMIN' })).resolves.toEqual({ kind: 'ownership-changed' });
    expect(tx.course.update).not.toHaveBeenCalled();
    expect(tx.course.delete).not.toHaveBeenCalled();
  });

  it('retains legacy hard delete behavior for non-Content DRAFT resources', async () => {
    const legacy = {
      id: actor.courseId,
      instructorId: actor.instructorId,
      creatorResourceKind: 'COURSE',
      status: 'DRAFT',
      versions: [], enrollmentSignals: [], reviews: [], certificateTemplates: [], reviewSubmissions: [], workflowCommands: [],
    };
    const { service, tx } = setup(legacy);

    await expect(service.deleteDraftCourse(actor)).resolves.toEqual({ kind: 'deleted' });
    expect(tx.course.delete).toHaveBeenCalledWith({ where: { id: actor.courseId } });
    expect(tx.course.update).not.toHaveBeenCalled();
  });

  it('rejects stale draft mutations after the tombstone is set', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{
        id: actor.courseId,
        title: 'Deleted Content',
        description: null,
        price: 0,
        draft_price: null,
        thumbnail: null,
        level: 'BEGINNER',
        status: 'ARCHIVED',
        slug: 'deleted-content',
        category_id: null,
        creator_resource_kind: 'CONTENT',
        creator_deleted_at: new Date(),
        instructor_id: actor.instructorId,
        draft_revision: 0,
        draft_editor_ids: [],
        authoring_draft: null,
      }]),
      courseReviewSubmission: { findFirst: vi.fn() },
    };

    await expect(withCourseDraftLock(tx as never, actor.courseId, 0, { userId: actor.instructorId, userRole: 'CREATOR' }))
      .rejects.toMatchObject({ status: 404 });
    expect(tx.courseReviewSubmission.findFirst).not.toHaveBeenCalled();
  });

  it('prevents Admin from reinstating tombstoned Content under the Course row lock', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{
        id: actor.courseId, creator_resource_kind: 'CONTENT', creator_deleted_at: new Date(),
      }]),
      course: { update: vi.fn() },
      courseModerationAction: { create: vi.fn() },
    };
    const prisma = { $transaction: vi.fn(async (callback: (value: typeof tx) => unknown) => callback(tx)) };
    const moderation = new AdminModerationService(prisma as never);

    await expect(moderation.applyCourseModeration({
      id: actor.courseId,
      previousStatus: 'ARCHIVED',
      nextStatus: 'PUBLISHED',
      reinstate: true,
      reason: 'Review completed',
      commandId: '22222222-2222-4222-8222-222222222222',
      actorId: 'admin-1',
      actorRole: 'ADMIN',
      traceId: 'trace-2',
    })).rejects.toMatchObject({ status: 409 });
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.course.update).not.toHaveBeenCalled();
  });
});
