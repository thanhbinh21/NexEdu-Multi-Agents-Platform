import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { AgentWorkspaceDraftService } from '../../src/agent-core/agent-workspace-draft.service.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI workspace draft CAS on Development PostgreSQL', () => {
  const ownerId = randomUUID();
  const mode = 'OPERATOR' as const;
  const actor = { userId: ownerId, userRole: 'learner', traceId: 'workspace-draft-db-test' };
  let prisma: PrismaService;
  let service: AgentWorkspaceDraftService;

  beforeAll(async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    prisma = new PrismaService();
    service = new AgentWorkspaceDraftService(prisma);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.aiWorkspaceDraft.deleteMany({ where: { ownerId } });
    await prisma.$disconnect();
  });

  it('serializes concurrent creates and updates, isolates actors, preserves tombstones, and rotates expired identity', async () => {
    const createInputs = [0, 1].map(index => ({ expectedDraftId: null, expectedRevision: 0,
      requestId: randomUUID(), content: { mode, text: `Draft ${index}` } }));
    const creates = await Promise.allSettled(createInputs.map(input => service.save(actor, mode, input)));
    const created = creates.filter(result => result.status === 'fulfilled').map(result => result.value);
    const createConflicts = creates.filter(result => result.status === 'rejected');
    expect(created).toHaveLength(1);
    expect(createConflicts).toHaveLength(1);
    expect((createConflicts[0] as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409 });
    const draft = created[0]!;
    const stored = await prisma.aiWorkspaceDraft.findUniqueOrThrow({
      where: { ownerId_mode: { ownerId, mode } }, select: { lastRequestId: true },
    });
    const winningInput = createInputs.find(input => input.requestId === stored.lastRequestId)!;
    await expect(service.save(actor, mode, winningInput)).resolves.toEqual(draft);
    const foreignActor = { ...actor, userId: randomUUID() };
    await expect(service.save(foreignActor, mode, { ...winningInput, expectedDraftId: draft.id,
      expectedRevision: draft.revision })).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.get(foreignActor, mode)).resolves.toBeNull();

    const updateInputs = [0, 1].map(index => ({ expectedDraftId: draft.id, expectedRevision: draft.revision,
      requestId: randomUUID(), content: { mode, text: `Updated ${index}` } }));
    const updates = await Promise.allSettled(updateInputs.map(input => service.save(actor, mode, input)));
    const updated = updates.filter(result => result.status === 'fulfilled').map(result => result.value);
    const updateConflicts = updates.filter(result => result.status === 'rejected');
    expect(updated).toHaveLength(1);
    expect(updateConflicts).toHaveLength(1);
    expect((updateConflicts[0] as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409 });

    const current = updated[0]!;
    const deleted = await service.remove(actor, mode, { expectedDraftId: current.id, expectedRevision: current.revision, requestId: randomUUID() });
    expect(deleted).toMatchObject({ id: current.id, revision: current.revision + 1, content: null });
    await expect(service.save(actor, mode, { expectedDraftId: current.id, expectedRevision: current.revision,
      requestId: randomUUID(), content: { mode, text: 'Late tab' } })).rejects.toMatchObject({ statusCode: 409 });

    await prisma.aiWorkspaceDraft.update({ where: { id: deleted.id }, data: { expiresAt: new Date(0) } });
    await expect(service.get(actor, mode)).resolves.toBeNull();
    const fresh = await service.save(actor, mode, { expectedDraftId: null, expectedRevision: 0, requestId: randomUUID(),
      content: { mode, text: 'Fresh after expiry' } });
    expect(fresh.id).not.toBe(deleted.id);
    expect(await prisma.learningOperatorTask.count({ where: { ownerId } })).toBe(0);
    expect(await prisma.aiProviderRequest.count({ where: { requestId: { in: [...createInputs, ...updateInputs].map(input => input.requestId) } } })).toBe(0);
  }, 60_000);
});
