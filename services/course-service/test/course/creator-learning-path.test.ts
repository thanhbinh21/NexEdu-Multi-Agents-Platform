import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  fetchInternalUsersBatch: vi.fn(),
}));

vi.mock('../../src/lib/auth-client.js', () => auth);

import { CreatorLearningPathService } from '../../src/course/creator-learning-path.service.js';

const actor = { id: 'creator-current', role: 'CREATOR', traceId: 'trace-1' };
const emptyDocument = {
  title: 'Lộ trình cơ bản', description: '', goal: '', targetAudience: '',
  prerequisites: [], estimatedHours: null, stages: [],
};
const createInput = {
  commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0, document: emptyDocument,
};

function setup() {
  const receipts = new Map<string, any>();
  const path = {
    id: 'path-1', slug: 'lo-trinh-co-ban-path-1', creatorId: actor.id, status: 'DRAFT',
    draftDocument: emptyDocument, draftRevision: 0, publicSnapshot: null, publicRevision: null,
    publicFingerprint: null, publishedAt: null, archivedAt: null, updatedAt: new Date('2026-10-21T00:00:00.000Z'),
  };
  const commandFindUnique = vi.fn(async ({ where }: any) => receipts.get(`${where.actorId_commandId.actorId}:${where.actorId_commandId.commandId}`) ?? null);
  const commandCreate = vi.fn(async ({ data }: any) => {
    receipts.set(`${data.actorId}:${data.commandId}`, { ...data });
    return data;
  });
  const tx: any = {
    creatorLearningPathCommand: { findUnique: commandFindUnique, create: commandCreate },
    creatorLearningPath: {
      create: vi.fn(async ({ data }: any) => ({ ...path, ...data, updatedAt: new Date('2026-10-21T00:00:00.000Z') })),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    creatorLearningPathSubmission: { updateMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    creatorLearningPathAudit: { create: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([{ id: path.id }]),
  };
  const prisma: any = {
    ...tx,
    creatorLearningPathCommand: { findUnique: commandFindUnique, create: commandCreate },
    creatorLearningPath: {
      ...tx.creatorLearningPath,
      findMany: vi.fn().mockResolvedValue([]),
    },
    course: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(async (callback: (value: any) => Promise<unknown>) => callback(tx)),
  };
  const roadmaps = { getPublicItemReference: vi.fn().mockResolvedValue({ title: 'HTML', href: '/roadmaps/web/items/web.html' }) };
  return { service: new CreatorLearningPathService(prisma, roadmaps as any), prisma, tx, path, receipts };
}

describe('Creator learning path owner API service', () => {
  beforeEach(() => {
    auth.checkCreatorMutationEligibility.mockReset().mockResolvedValue({ allowed: true });
    auth.fetchInternalUsersBatch.mockReset().mockResolvedValue({});
  });

  it('creates using the authenticated Creator identity and replays the same create command without duplication', async () => {
    const { service, prisma } = setup();
    const first = await service.create(actor, createInput);
    const replay = await service.create(actor, createInput);

    expect(first).toMatchObject({ creatorId: actor.id, draftRevision: 0, replayed: false });
    expect(replay).toMatchObject({ id: first.id, creatorId: actor.id, replayed: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the current Creator credential is not eligible', async () => {
    const { service, prisma } = setup();
    auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: false, statusCode: 403, message: 'Credential is revoked' });

    await expect(service.create(actor, createInput)).rejects.toMatchObject({ status: 403 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.creatorLearningPath.create).not.toHaveBeenCalled();
  });

  it('keeps another Creator from reading a private draft', async () => {
    const { service, prisma } = setup();
    prisma.creatorLearningPath.findFirst.mockResolvedValue(null);

    await expect(service.getOwner(actor, 'private-path')).rejects.toMatchObject({ status: 404 });
    expect(prisma.creatorLearningPath.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'private-path', creatorId: actor.id } }));
  });

  it('returns 409 for a stale expected revision and does not write', async () => {
    const { service, tx } = setup();
    tx.creatorLearningPath.findFirst.mockResolvedValue({ ...setup().path, draftRevision: 4 });

    await expect(service.save(actor, 'path-1', {
      commandId: '22222222-2222-4222-8222-222222222222', expectedRevision: 3, document: emptyDocument,
    })).rejects.toMatchObject({ status: 409 });
    expect(tx.creatorLearningPath.update).not.toHaveBeenCalled();
  });

  it('only accepts currently published Courses owned by the authenticated Creator', async () => {
    const { service, prisma } = setup();
    const document = {
      ...emptyDocument,
      stages: [{ id: 'stage-one', title: 'Nền tảng', entries: [{ id: 'entry-course', kind: 'COURSE', courseId: '11111111-1111-4111-8111-111111111111', context: 'Học khóa này' }] }],
    };
    prisma.course.findMany.mockResolvedValue([]);

    await expect(service.create(actor, { ...createInput, document })).rejects.toMatchObject({ status: 400 });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ instructorId: actor.id, status: 'PUBLISHED' }),
    }));
  });

  it('invalidates approval when the Creator changes the draft after review', async () => {
    const { service, prisma, tx, path } = setup();
    const approved = { ...path, status: 'APPROVED', draftRevision: 2 };
    prisma.creatorLearningPath.findFirst.mockResolvedValue(approved);
    tx.creatorLearningPath.findFirst.mockResolvedValue(approved);
    tx.creatorLearningPath.update.mockResolvedValue({ ...approved, status: 'DRAFT', draftRevision: 3 });

    await service.save(actor, 'path-1', {
      commandId: '33333333-3333-4333-8333-333333333333', expectedRevision: 2, document: emptyDocument,
    });

    expect(tx.creatorLearningPathSubmission.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { pathId: 'path-1', status: { in: ['SUBMITTED', 'APPROVED'] } },
      data: expect.objectContaining({ status: 'WITHDRAWN' }),
    }));
  });

  it('lists only active published snapshots in the public catalog query', async () => {
    const { service, prisma } = setup();

    await service.listPublic({ limit: 10 }, 'trace-1');

    expect(prisma.creatorLearningPath.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { publishedAt: { not: null }, archivedAt: null },
    }));
  });
});
