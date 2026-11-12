import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { Prisma } from '../../src/generated/prisma/index.js';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { OperatorTaskService, operatorJson } from '../../src/modules/agent-owner/operator/operator-task.service.js';
import { OperatorWriteBoundary } from '../../src/modules/agent-owner/operator/operator-write-boundary.js';
import { personalFingerprint } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { fixtureCatalog, syntheticConsent, technicalPolicy } from './fixtures.js';
import * as sources from '../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js';

vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({ getPublicRoadmapCatalog: vi.fn(), getPublicRoadmapItem: vi.fn() }));

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('atomic Operator grants with the real owner database', () => {
  const owners = Array.from({ length: 6 }, () => `operator-grant-${randomUUID()}`);
  const actor = (i: number) => ({ userId: owners[i], userRole: 'learner', traceId: 'technical-fixture' });
  let prisma: PrismaService;
  let owner: PersonalRoadmapService;
  let tasks: OperatorTaskService;
  let boundary: OperatorWriteBoundary;
  beforeAll(() => {
    prisma = new PrismaService(); owner = new PersonalRoadmapService(prisma);
    tasks = new OperatorTaskService(prisma, technicalPolicy(owners));
    boundary = new OperatorWriteBoundary(prisma, owner, tasks.policy, async () => {});
    vi.mocked(sources.getPublicRoadmapCatalog).mockReset().mockImplementation(async () => structuredClone(fixtureCatalog));
  });
  afterAll(async () => {
    if (!prisma) return;
    for (const task of await prisma.learningOperatorTask.findMany({ where: { ownerId: { in: owners }, status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] } } })) {
      await tasks.control({ userId: task.ownerId, userRole: 'learner', traceId: 'fixture-cleanup' }, task.id, randomUUID(), { expectedTaskRevision: task.taskRevision }, 'cancel');
    }
    for (const plan of await prisma.personalRoadmap.findMany({ where: { ownerId: { in: owners }, status: 'ACTIVE' } })) {
      await owner.archive(plan.ownerId, plan.id, { commandId: randomUUID(), expectedRevision: plan.revision });
    }
    await prisma.learningOperatorTask.deleteMany({ where: { ownerId: { in: owners }, operations: { none: { status: 'COMMITTED' } } } });
    await prisma.$disconnect();
  });
  async function review(i: number) {
    const task = await tasks.start(actor(i), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic SQL goal', consent: syntheticConsent });
    const prepared = await owner.prepareSkillsCreate(owners[i], { commandId: randomUUID(), title: `SQL ${owners[i]}`,
      skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }] });
    const op = await prisma.learningOperatorOperation.create({ data: { taskId: task.id, ownerId: owners[i], proposalRevision: 1, kind: task.kind,
      commandId: prepared.recipe.commandId, payload: operatorJson(prepared.recipe), projection: operatorJson(prepared.projection),
      recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
      documentHash: prepared.documentHash, initStateHash: prepared.initStateHash } });
    const reviewed = await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id, status: 'WAITING_CONFIRMATION' } });
    return { task: reviewed, op, prepared };
  }
  async function confirm(i: number, r: Awaited<ReturnType<typeof review>>) {
    await tasks.control(actor(i), r.task.id, randomUUID(), { expectedTaskRevision: r.task.taskRevision, operationId: r.op.id,
      proposalRevision: 1, recipeHash: r.op.recipeHash, effectiveHash: r.op.effectiveHash }, 'confirm');
    return (await tasks.claim())!;
  }
  it('unconfirmed, foreign, stale hash and cancelled grants produce zero effects', async () => {
    const r = await review(0);
    await expect(tasks.control(actor(0), r.task.id, randomUUID(), { expectedTaskRevision: 1, operationId: r.op.id,
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: r.op.effectiveHash }, 'confirm')).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    await expect(tasks.control(actor(1), r.task.id, randomUUID(), { expectedTaskRevision: 1 }, 'cancel')).rejects.toMatchObject({ statusCode: 404 });
    const lease = await confirm(0, r);
    await tasks.control(actor(0), r.task.id, randomUUID(), { expectedTaskRevision: 1 }, 'cancel');
    await expect(boundary.execute(actor(0), r.task.id, r.op.id, lease)).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: owners[0] } })).toBe(0);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: owners[0] } })).toBe(0);
  }, 60_000);
  it('native source drift after confirmation rolls back the entire effect lane', async () => {
    const r = await review(1); const lease = await confirm(1, r);
    const changed = structuredClone(fixtureCatalog); changed.dataset.items[0].summary = 'Changed source';
    vi.mocked(sources.getPublicRoadmapCatalog).mockResolvedValueOnce(changed);
    await expect(boundary.execute(actor(1), r.task.id, r.op.id, lease)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: owners[1] } })).toBe(0);
    expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: r.op.id } })).status).toBe('CONFIRMED');
    await tasks.control(actor(1), r.task.id, randomUUID(), { expectedTaskRevision: 1 }, 'cancel');
  }, 60_000);
  it('committed receipt survives cancel, lost ACK, source outage and payload purge without duplication', async () => {
    const r = await review(2); const lease = await confirm(2, r);
    const ack = await boundary.execute(actor(2), r.task.id, r.op.id, lease);
    const inactive = new OperatorWriteBoundary(prisma, owner, tasks.policy, async () => { throw new Error('account became inactive'); });
    await expect(inactive.execute(actor(2), r.task.id, r.op.id, lease)).rejects.toThrow('account became inactive');
    await tasks.control(actor(2), r.task.id, randomUUID(), { expectedTaskRevision: 1 }, 'cancel');
    const cancelled = await tasks.get(actor(2), r.task.id);
    expect(cancelled.status).not.toBe('CANCELLED');
    await prisma.learningOperatorOperation.update({ where: { id: r.op.id }, data: { payload: Prisma.DbNull, projection: Prisma.DbNull } });
    vi.mocked(sources.getPublicRoadmapCatalog).mockRejectedValueOnce(new Error('Unavailable'));
    expect(await boundary.execute(actor(2), r.task.id, r.op.id, lease)).toMatchObject({ planId: ack.planId, replayed: true });
    expect(await boundary.verify(actor(2), r.task.id, r.op.id)).toMatchObject({ kind: 'COMPLETE', planId: ack.planId });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: owners[2] } })).toBe(1);
    vi.mocked(sources.getPublicRoadmapCatalog).mockReset().mockImplementation(async () => structuredClone(fixtureCatalog));
  }, 60_000);
  it('expiry and stale confirmation revisions are denied without native writes', async () => {
    const r = await review(3);
    await prisma.learningOperatorTask.update({ where: { id: r.task.id }, data: { expiresAt: new Date(0) } });
    await expect(confirm(3, r)).rejects.toMatchObject({ code: 'EXPIRED' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: owners[3] } })).toBe(0);
  }, 60_000);
  it('rejects archive when progress changes after the reviewed proposal without changing plan revision', async () => {
    const created = await review(4); const createLease = await confirm(4, created);
    const createdAck = await boundary.execute(actor(4), created.task.id, created.op.id, createLease);
    await tasks.updateLease(createLease, { status: 'COMPLETED' }, true);

    const task = await tasks.start(actor(4), { requestId: randomUUID(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: created.task.id });
    const snapshot = await owner.readVerificationSnapshot(owners[4], createdAck.planId);
    const recipe = { commandId: randomUUID(), expectedRevision: snapshot.planRevision };
    const reviewedStateHash = personalFingerprint({ document: snapshot.document, learningState: snapshot.learningState, progressRevision: snapshot.progressRevision });
    const projection = { planId: snapshot.planId, title: snapshot.title, revision: snapshot.planRevision + 1, status: 'ARCHIVED', reviewedStateHash };
    const sourceOp = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: created.op.id } });
    const op = await prisma.learningOperatorOperation.create({ data: { taskId: task.id, ownerId: owners[4], proposalRevision: 1, kind: task.kind,
      planId: snapshot.planId,
      commandId: recipe.commandId, payload: operatorJson(recipe), projection: operatorJson(projection), recipeHash: personalFingerprint(recipe),
      effectiveHash: personalFingerprint(projection), sourceFingerprint: sourceOp.receiptKey!, documentHash: personalFingerprint(snapshot.document),
      initStateHash: personalFingerprint(snapshot.learningState) } });
    const reviewed = await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id, status: 'WAITING_CONFIRMATION' } });
    await tasks.control(actor(4), task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision, operationId: op.id,
      proposalRevision: 1, recipeHash: op.recipeHash, effectiveHash: op.effectiveHash }, 'confirm');
    const archiveLease = (await tasks.claim())!;

    const placementId = (snapshot.document as { placements: Array<{ id: string }> }).placements[0]!.id;
    await owner.updateProgress(owners[4], snapshot.planId, { commandId: randomUUID(), expectedPlanRevision: snapshot.planRevision,
      expectedProgressRevision: snapshot.progressRevision, placementContext: { placementId, note: 'learner edit after archive review' } });
    await expect(boundary.execute(actor(4), task.id, op.id, archiveLease)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(await prisma.personalRoadmap.findUniqueOrThrow({ where: { id: snapshot.planId } })).toMatchObject({ status: 'ACTIVE', revision: snapshot.planRevision });
    expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: op.id } })).status).toBe('CONFIRMED');
  }, 60_000);
  it('rechecks active account after owner preparation and before opening the write transaction', async () => {
    const r = await review(5); const lease = await confirm(5, r);
    let checks = 0;
    const revoked = new OperatorWriteBoundary(prisma, owner, tasks.policy, async () => {
      checks++;
      if (checks === 2) throw new Error('account became inactive during preparation');
    });
    await expect(revoked.execute(actor(5), r.task.id, r.op.id, lease)).rejects.toThrow('account became inactive during preparation');
    expect(checks).toBe(2);
    expect(await prisma.personalRoadmap.count({ where: { ownerId: owners[5] } })).toBe(0);
    expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: r.op.id } })).status).toBe('CONFIRMED');
  }, 60_000);
});
