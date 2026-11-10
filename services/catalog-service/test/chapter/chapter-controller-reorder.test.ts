import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
const authoring = vi.hoisted(() => ({ withCourseDraftLock: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);
vi.mock('../../src/modules/curriculum/application/course-authoring-command.js', () => authoring);

import { ConflictException } from '@nestjs/common';
import { ChapterController } from '../../src/modules/curriculum/api/chapter.controller.js';

function responseMock() {
  const response: any = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

const skillComposition = {
  schemaVersion: 1,
  imports: [
    {
      sourceSkillId: 'skill-a', sourceSkillTitle: 'Skill A', sourceVersionId: 'version-a',
      sourceVersionNumber: 1, sourceFingerprint: 'fingerprint-a',
      targetSectionKeys: ['section:00000000-0000-4000-8000-000000000002', 'section:00000000-0000-4000-8000-000000000003'],
      targetLessonKeys: ['lesson:a-1', 'lesson:a-2'],
    },
    {
      sourceSkillId: 'skill-b', sourceSkillTitle: 'Skill B', sourceVersionId: 'version-b',
      sourceVersionNumber: 1, sourceFingerprint: 'fingerprint-b',
      targetSectionKeys: ['section:00000000-0000-4000-8000-000000000005'], targetLessonKeys: ['lesson:b-1'],
    },
  ],
};

describe('Course chapter reorder transaction', () => {
  const chapters = [
    { id: '00000000-0000-4000-8000-000000000001', order: 0 },
    { id: '00000000-0000-4000-8000-000000000002', order: 1 },
    { id: '00000000-0000-4000-8000-000000000003', order: 2 },
    { id: '00000000-0000-4000-8000-000000000004', order: 3 },
    { id: '00000000-0000-4000-8000-000000000005', order: 4 },
  ];
  const tx = {
    chapter: { findMany: vi.fn(), updateMany: vi.fn() },
    course: { update: vi.fn() },
  };
  const prisma = { $transaction: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    const storedOrders = new Map(chapters.map(({ id, order }) => [id, order]));
    tx.chapter.findMany.mockResolvedValue(chapters);
    tx.chapter.updateMany.mockImplementation(async ({ where, data }: any) => {
      if (storedOrders.has(where.id)) storedOrders.set(where.id, data.order);
      return { count: 1 };
    });
    tx.course.update.mockImplementation(async ({ data }: any) => ({ data }));
    prisma.$transaction.mockImplementation(async (work: (transaction: typeof tx) => Promise<unknown>) => work(tx));
    authoring.withCourseDraftLock.mockResolvedValue({
      course: {
        id: 'course-1',
        creatorResourceKind: 'COURSE',
        authoringDraft: { creatorComposition: skillComposition, authoringNote: 'keep this draft metadata' },
      },
      currentRevision: 7,
      nextRevision: 8,
      editorIds: ['creator-1'],
    });
    auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
  });

  function request(chapterIds: string[], expectedRevision = 7) {
    return {
      headers: { 'x-trace-id': 'trace-reorder' },
      params: { courseId: 'course-1' },
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: {
        expectedRevision,
        chapters: chapterIds.map((id, order) => ({ id, order })),
      },
    };
  }

  it('applies a whole Skill move and its composition order under the supplied draft revision', async () => {
    const res = responseMock();

    await new ChapterController(prisma as never).reorderChapters(request(
      ['00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004'],
    ) as never, res);

    expect(authoring.withCourseDraftLock).toHaveBeenCalledWith(
      tx,
      'course-1',
      7,
      { userId: 'creator-1', userRole: 'CREATOR' },
    );
    expect(tx.chapter.updateMany.mock.calls.map(([call]) => [call.where.id, call.data.order])).toEqual([
      ['00000000-0000-4000-8000-000000000005', 0],
      ['00000000-0000-4000-8000-000000000001', 1],
      ['00000000-0000-4000-8000-000000000002', 2],
      ['00000000-0000-4000-8000-000000000003', 3],
      ['00000000-0000-4000-8000-000000000004', 4],
    ]);
    expect(tx.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1' },
      data: expect.objectContaining({
        draftRevision: 8,
        authoringDraft: {
          authoringNote: 'keep this draft metadata',
          creatorComposition: expect.objectContaining({ imports: [
            expect.objectContaining({ sourceSkillId: 'skill-b' }),
            expect.objectContaining({ sourceSkillId: 'skill-a' }),
          ] }),
        },
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('accepts legacy non-UUID chapter IDs when moving a Skill block in a mixed curriculum', async () => {
    const legacyCourseChapters = [
      { id: 'nexedu-canonical-course-1-chapter-1', order: 0 },
      { id: '00000000-0000-4000-8000-000000000002', order: 1 },
      { id: '00000000-0000-4000-8000-000000000003', order: 2 },
      { id: 'nexedu-canonical-course-1-chapter-3', order: 3 },
    ];
    const importedSkillComposition = {
      schemaVersion: 1,
      imports: [{
        sourceSkillId: 'skill-a', sourceSkillTitle: 'Skill A', sourceVersionId: 'version-a',
        sourceVersionNumber: 1, sourceFingerprint: 'fingerprint-a',
        targetSectionKeys: ['section:00000000-0000-4000-8000-000000000002', 'section:00000000-0000-4000-8000-000000000003'],
        targetLessonKeys: ['lesson:a-1', 'lesson:a-2'],
      }],
    };
    tx.chapter.findMany.mockResolvedValue(legacyCourseChapters);
    authoring.withCourseDraftLock.mockResolvedValue({
      course: {
        id: 'course-1',
        creatorResourceKind: 'COURSE',
        authoringDraft: { creatorComposition: importedSkillComposition },
      },
      currentRevision: 7,
      nextRevision: 8,
      editorIds: ['creator-1'],
    });
    const res = responseMock();

    await new ChapterController(prisma as never).reorderChapters(request([
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
      'nexedu-canonical-course-1-chapter-1',
      'nexedu-canonical-course-1-chapter-3',
    ]) as never, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(tx.chapter.updateMany.mock.calls.map(([call]) => [call.where.id, call.data.order])).toEqual([
      ['00000000-0000-4000-8000-000000000002', 0],
      ['00000000-0000-4000-8000-000000000003', 1],
      ['nexedu-canonical-course-1-chapter-1', 2],
      ['nexedu-canonical-course-1-chapter-3', 3],
    ]);
  });

  it('still rejects an opaque chapter ID that is not owned by the target Course', async () => {
    const res = responseMock();

    await new ChapterController(prisma as never).reorderChapters(request([
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
      '00000000-0000-4000-8000-000000000004',
      'nexedu-canonical-course-foreign-chapter-1',
    ]) as never, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.chapter.updateMany).not.toHaveBeenCalled();
    expect(tx.course.update).not.toHaveBeenCalled();
  });

  it('rejects a split Skill block without writing chapter order or draft metadata', async () => {
    const res = responseMock();

    await new ChapterController(prisma as never).reorderChapters(request(
      ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000005'],
    ) as never, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.chapter.updateMany).not.toHaveBeenCalled();
    expect(tx.course.update).not.toHaveBeenCalled();
  });

  it('returns a revision conflict without writing when the draft changed', async () => {
    authoring.withCourseDraftLock.mockRejectedValueOnce(new ConflictException('DRAFT_REVISION_CONFLICT'));
    const res = responseMock();

    await new ChapterController(prisma as never).reorderChapters(request(
      ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000005'], 6,
    ) as never, res);

    expect(authoring.withCourseDraftLock).toHaveBeenCalledWith(
      tx,
      'course-1',
      6,
      { userId: 'creator-1', userRole: 'CREATOR' },
    );
    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.chapter.updateMany).not.toHaveBeenCalled();
    expect(tx.course.update).not.toHaveBeenCalled();
  });

  it('rejects reorder payloads without the expected revision before opening a transaction', async () => {
    const res = responseMock();
    const req = request(['00000000-0000-4000-8000-000000000001']);
    delete (req.body as Partial<typeof req.body>).expectedRevision;

    await new ChapterController(prisma as never).reorderChapters(req as never, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
