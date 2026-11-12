import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { personalFingerprint } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { verifyOperatorSnapshot } from '../../src/modules/agent-owner/operator/operator-write-boundary.js';
import { fixtureCatalog } from './fixtures.js';

vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({
  getPublicRoadmapCatalog: vi.fn(async () => structuredClone(fixtureCatalog)),
  getPublicRoadmapItem: vi.fn(async () => null),
}));

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('native owner boundary transaction with real Learning database', () => {
  const ownerId = `operator-boundary-${randomUUID()}`;
  let prisma: PrismaService;
  let owner: PersonalRoadmapService;

  beforeAll(() => {
    prisma = new PrismaService();
    owner = new PersonalRoadmapService(prisma);
  });

  afterAll(async () => {
    if (!prisma) return;
    const plans = await prisma.personalRoadmap.findMany({ where: { ownerId, status: 'ACTIVE' } });
    for (const plan of plans) await owner.archive(ownerId, plan.id, { commandId: randomUUID(), expectedRevision: plan.revision });
    await prisma.roadmapItemProgress.deleteMany({ where: { userId: ownerId } });
    await prisma.roadmapProgressState.deleteMany({ where: { userId: ownerId } });
    await prisma.$disconnect();
  });

  async function recipe(commandId = randomUUID(), title = `Boundary ${ownerId} ${randomUUID()}`) {
    return (await owner.prepareSkillsCreate(ownerId, { commandId, title, skills: [{
      id: 'skill.roadmap.sql', label: 'SQL', priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' },
    }] })).recipe;
  }

  it('rolls back the owner plan and receipt when commit-proof persistence fails', async () => {
    const input = await recipe();
    const boundary = {
      authorize: async () => {},
      afterReceipt: async () => { throw new Error('technical fixture proof failure'); },
    };

    await expect(owner.createSkillsWithBoundary(ownerId, input, boundary)).rejects.toThrow('technical fixture proof failure');
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(0);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: input.commandId } })).toBe(0);
  });

  it('serializes concurrent identical owner commands into one plan and one receipt', async () => {
    const input = await recipe();
    const boundary = { authorize: async () => {}, afterReceipt: async () => {} };

    const results = await Promise.all([
      owner.createSkillsWithBoundary(ownerId, input, boundary),
      owner.createSkillsWithBoundary(ownerId, input, boundary),
    ]);

    expect(new Set(results.map((result) => result.planId)).size).toBe(1);
    expect(results.filter((result) => result.replayed)).toHaveLength(1);
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(1);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: input.commandId } })).toBe(1);
  });

  it('keeps pre-existing shared completion outside create integrity and detects a later local learning epoch', async () => {
    await prisma.roadmapItemProgress.upsert({ where: { userId_itemId: { userId: ownerId, itemId: 'item.sql' } },
      create: { userId: ownerId, itemId: 'item.sql', status: 'COMPLETED' }, update: { status: 'COMPLETED' } });
    const input = await recipe();
    const ack = await owner.createSkillsWithBoundary(ownerId, input, { authorize: async () => {}, afterReceipt: async () => {} });
    const committed = await owner.readVerificationSnapshot(ownerId, ack.planId);
    const proof = { ownerId, planId: ack.planId, planRevision: committed.planRevision, progressRevision: committed.progressRevision,
      title: committed.title, status: committed.status, documentHash: personalFingerprint(committed.document),
      initStateHash: personalFingerprint(committed.learningState) };

    expect(await prisma.roadmapItemProgress.findUnique({ where: { userId_itemId: { userId: ownerId, itemId: 'item.sql' } } }))
      .toMatchObject({ status: 'COMPLETED' });
    expect(verifyOperatorSnapshot(proof, committed).kind).toBe('COMPLETE');

    const document = committed.document as { placements: Array<{ id: string }> };
    await owner.updateProgress(ownerId, ack.planId, { commandId: randomUUID(), expectedPlanRevision: committed.planRevision,
      expectedProgressRevision: committed.progressRevision, placementContext: { placementId: document.placements[0]!.id, note: 'learner note' } });
    const later = await owner.readVerificationSnapshot(ownerId, ack.planId);
    expect(later.planRevision).toBe(committed.planRevision);
    expect(later.progressRevision).toBeGreaterThan(committed.progressRevision);
    expect(verifyOperatorSnapshot(proof, later)).toMatchObject({ kind: 'APPLIED_THEN_LEARNING_CHANGED', reason: 'LATER_LEARNING_EPOCH' });
    expect(await prisma.roadmapItemProgress.findUnique({ where: { userId_itemId: { userId: ownerId, itemId: 'item.sql' } } }))
      .toMatchObject({ status: 'COMPLETED' });
  });
});
