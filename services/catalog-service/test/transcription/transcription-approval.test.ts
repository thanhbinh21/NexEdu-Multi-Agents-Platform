import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);
vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: vi.fn() }));

import { fetchInternalMediaReadiness } from '../../src/infrastructure/clients/media-client.js';
import { TranscriptionService } from '../../src/modules/transcription/transcription.service.js';

const actor = { userId: 'creator-1', userRole: 'CREATOR' };
const command = { commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 7, decision: 'APPROVED' as const };
const digest = 'a'.repeat(64);

function createPrisma({ failApprovalUpdate = false } = {}) {
  let state: any = {
    course: { id: 'course-1', instructorId: actor.userId, draftRevision: 7, draftEditorIds: [actor.userId] },
    lesson: {
      id: 'lesson-1', mediaAssetId: 'asset-1', transcriptSelections: { en: 'older-transcript' }, draftRemovedAt: null,
      chapter: { courseId: 'course-1', draftRemovedAt: null, course: { id: 'course-1', instructorId: actor.userId, draftRevision: 7, status: 'DRAFT' } },
    },
    transcript: {
      id: 'transcript-1', lessonId: 'lesson-1', lessonVersionId: null, contentKind: 'VERBATIM_TRANSCRIPT',
      status: 'READY', reviewStatus: 'PENDING', mediaAssetId: 'asset-1', videoHash: digest, language: 'en',
    },
    receipts: [],
  };
  const events: string[] = [];
  const courseLockRow = (current: any) => [{
    id: current.course.id, title: 'Course', description: null, price: '0', draft_price: null, thumbnail: null,
    level: 'BEGINNER', status: 'DRAFT', slug: 'course', category_id: null, creator_resource_kind: 'COURSE',
    creator_deleted_at: null, instructor_id: current.course.instructorId, draft_revision: current.course.draftRevision,
    draft_editor_ids: current.course.draftEditorIds, authoring_draft: null,
  }];
  const client = (getState: () => any, inTransaction = false): any => ({
    creatorWorkflowCommand: {
      findUnique: vi.fn(async ({ where }: any) => structuredClone(getState().receipts.find((row: any) =>
        row.actorId === where.actorId_commandId.actorId && row.commandId === where.actorId_commandId.commandId) || null)),
      create: vi.fn(async ({ data }: any) => { getState().receipts.push(structuredClone(data)); return data; }),
    },
    $queryRaw: vi.fn(async () => courseLockRow(getState())),
    courseReviewSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
    lesson: {
      findFirst: vi.fn(async ({ where }: any) => {
        const current = getState();
        if (where.id !== current.lesson.id || where.chapter?.courseId && where.chapter.courseId !== current.course.id
          || where.chapter?.course?.instructorId && where.chapter.course.instructorId !== current.course.instructorId) return null;
        return structuredClone(current.lesson);
      }),
      update: vi.fn(async ({ data }: any) => {
        if (inTransaction) events.push('select');
        getState().lesson = { ...getState().lesson, ...structuredClone(data) };
        return getState().lesson;
      }),
    },
    lessonTranscript: {
      findFirst: vi.fn(async ({ where }: any) => {
        const row = getState().transcript;
        return row.id === where.id && row.lessonId === where.lessonId && row.lessonVersionId === null && row.status === 'READY'
          ? structuredClone(row) : null;
      }),
      update: vi.fn(async ({ data }: any) => {
        if (inTransaction && data.reviewStatus === 'APPROVED') {
          events.push('approve');
          if (failApprovalUpdate) throw new Error('injected approval write failure');
        }
        getState().transcript = { ...getState().transcript, ...structuredClone(data) };
        return getState().transcript;
      }),
    },
    course: {
      update: vi.fn(async ({ data }: any) => {
        getState().course = { ...getState().course, ...structuredClone(data) };
        return getState().course;
      }),
    },
  });
  const prisma: any = client(() => state);
  prisma.$transaction = vi.fn(async (callback: (tx: any) => Promise<unknown>) => {
    const working = structuredClone(state);
    const result = await callback(client(() => working, true));
    state = working;
    return result;
  });
  return { prisma, state: () => structuredClone(state), events };
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true, eligibility: {
    role: 'CREATOR', accountStatus: 'ACTIVE', eligible: true, credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' },
  } });
  vi.mocked(fetchInternalMediaReadiness).mockResolvedValue(new Map([['asset-1', {
    id: 'asset-1', contentSha256: digest, uploaderId: actor.userId, courseId: 'course-1', lessonId: 'lesson-1',
    type: 'VIDEO', status: 'UPLOADED',
  }]]) as Awaited<ReturnType<typeof fetchInternalMediaReadiness>>);
});

describe('atomic transcript approval', () => {
  it('selects and approves the same draft artifact in one retry-safe revision', async () => {
    const { prisma, state } = createPrisma();
    const service = new TranscriptionService(prisma);

    const result = await service.mutate('course-1', 'lesson-1', 'transcript-1', 'review', command, actor);

    expect(result).toMatchObject({ transcriptId: 'transcript-1', revision: 8, replayed: false });
    expect(state().lesson.transcriptSelections).toEqual({ en: 'transcript-1' });
    expect(state().transcript).toMatchObject({ reviewStatus: 'APPROVED', reviewedBy: actor.userId });
    expect(state().course.draftRevision).toBe(8);
    expect(state().receipts).toHaveLength(1);

    await expect(service.mutate('course-1', 'lesson-1', 'transcript-1', 'review', command, actor))
      .resolves.toMatchObject({ transcriptId: 'transcript-1', revision: 8, replayed: true });
    expect(state().course.draftRevision).toBe(8);
    expect(state().receipts).toHaveLength(1);
  });

  it('rolls back draft selection when approval fails after selection was written', async () => {
    const { prisma, state, events } = createPrisma({ failApprovalUpdate: true });
    const service = new TranscriptionService(prisma);

    await expect(service.mutate('course-1', 'lesson-1', 'transcript-1', 'review', command, actor))
      .rejects.toThrow('injected approval write failure');

    expect(events).toEqual(['select', 'approve']);
    expect(state().lesson.transcriptSelections).toEqual({ en: 'older-transcript' });
    expect(state().transcript.reviewStatus).toBe('PENDING');
    expect(state().course.draftRevision).toBe(7);
    expect(state().receipts).toHaveLength(0);
  });

  it('rejects a stale draft revision before changing transcript or selection', async () => {
    const { prisma, state } = createPrisma();
    const service = new TranscriptionService(prisma);

    await expect(service.mutate('course-1', 'lesson-1', 'transcript-1', 'review', { ...command, expectedRevision: 6 }, actor))
      .rejects.toThrow('DRAFT_REVISION_CONFLICT');
    expect(state().lesson.transcriptSelections).toEqual({ en: 'older-transcript' });
    expect(state().transcript.reviewStatus).toBe('PENDING');
    expect(state().receipts).toHaveLength(0);
  });

  it('denies a Creator who does not own the course before starting a transaction', async () => {
    const { prisma } = createPrisma();
    const service = new TranscriptionService(prisma);

    await expect(service.mutate('course-1', 'lesson-1', 'transcript-1', 'review', command, { ...actor, userId: 'other-creator' }))
      .rejects.toThrow('Không tìm thấy lesson của Creator');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires an active Creator credential', async () => {
    auth.checkCreatorMutationEligibility.mockResolvedValueOnce({ allowed: false, statusCode: 403 });
    const { prisma } = createPrisma();
    const service = new TranscriptionService(prisma);

    await expect(service.mutate('course-1', 'lesson-1', 'transcript-1', 'review', command, actor))
      .rejects.toThrow('không hoạt động');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
