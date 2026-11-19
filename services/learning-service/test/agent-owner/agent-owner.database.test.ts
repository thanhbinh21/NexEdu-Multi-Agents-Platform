import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash, type VerifiedUserIntent } from '@lms/nestjs-common';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { AgentOwnerService } from '../../src/modules/agent-owner/agent-owner.service.js';
import { fixtureCatalog, technicalPolicy } from '../learning-operator/fixtures.js';
import * as sources from '../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js';

vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({ getPublicRoadmapCatalog: vi.fn() }));

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Learning agent owner boundary with the real owner database', () => {
  const owners = Array.from({ length: 8 }, () => randomUUID());
  const admission = (taskId = randomUUID(), requestId = randomUUID()) => ({
    taskId, requestId, requestHash: 'a'.repeat(64), kind: 'GOAL_TO_SKILLS', profileVersion: 'scripted-v1',
    consent: { termsVersion: 'technical-fixture-v1', profileVersion: 'scripted-v1', accepted: true as const },
  });
  const intent = (ownerId: string, body: Record<string, unknown>, purpose: string, path: string): VerifiedUserIntent => ({
    keyId: 'fixture', issuer: 'learning-service', audience: 'ai-service', actorId: ownerId, taskId: String(body.taskId),
    requestId: String(body.requestId), purpose, method: 'POST', path, bodyHash: serviceBodyHash(body), body,
    issuedAt: Math.floor(Date.now() / 1000), expiresAt: Math.floor(Date.now() / 1000) + 30,
  });
  async function prepareSkills(index: number) {
    const ownerId = owners[index]!;
    const input = admission();
    await service.admit(intent(ownerId, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), input);
    const draft = await owner.prepareSkillsCreate(ownerId, { commandId: randomUUID(), title: `Agent owner ${input.taskId}`,
      skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }] });
    const proposal = await service.prepare({ traceId: 'technical-fixture' }, { taskId: input.taskId, operationId: randomUUID(),
      proposalRevision: 1, expectedControlEpoch: 1, recipe: draft.recipe });
    return { ownerId, input, proposal };
  }
  async function confirmSkills(prepared: Awaited<ReturnType<typeof prepareSkills>>, requestId = randomUUID()) {
    const confirmation = { taskId: prepared.input.taskId, requestId, expectedTaskRevision: 1,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    await service.confirm(intent(prepared.ownerId, confirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/confirm`), confirmation);
    return confirmation;
  }
  const permits = new Map<string, { taskId: string; writerGeneration: number; leaseToken: number; permitId: string; expiresAt: string }>();
  async function commandWithPermit<T extends { taskId: string }>(command: T) {
    let permit = permits.get(command.taskId);
    if (!permit) {
      const input = { taskId: command.taskId, requestId: randomUUID(), writerGeneration: 1, leaseToken: 1,
        permitId: randomUUID(), leaseExpiresAt: new Date(Date.now() + 30_000).toISOString() };
      const result = await service.activateWriter({ traceId: 'technical-fixture' }, input);
      permit = { taskId: result.taskId, writerGeneration: result.writerGeneration, leaseToken: result.leaseToken,
        permitId: result.permitId, expiresAt: result.expiresAt };
      permits.set(command.taskId, permit);
    }
    return { ...command, writerPermit: permit };
  }
  async function executeOwner(target: AgentOwnerService, command: { taskId: string }) {
    return target.execute({ traceId: 'technical-fixture' }, await commandWithPermit(command));
  }

  const profile = {
    capability: 'operator-decision' as const,
    enabled: true,
    configured: true,
    provider: 'disabled' as const,
    model: null,
    profileVersion: 'scripted-v1',
    termsVersion: 'technical-fixture-v1',
    policyVersion: 'scripted-v1',
    maxOutputTokens: 2000,
    requiredScope: 'ai:operator:use',
  };

  let prisma: PrismaService;
  let owner: PersonalRoadmapService;
  let service: AgentOwnerService;
  beforeAll(() => {
    prisma = new PrismaService(); owner = new PersonalRoadmapService(prisma);
    service = new AgentOwnerService(prisma, owner, technicalPolicy(owners), async () => {}, undefined, async () => profile);
    vi.mocked(sources.getPublicRoadmapCatalog).mockReset().mockImplementation(async () => structuredClone(fixtureCatalog));
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.personalRoadmapCommand.deleteMany({ where: { OR: [{ ownerId: { in: owners } }, { plan: { ownerId: { in: owners } } }] } });
    await prisma.personalRoadmap.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.agentOwnerCommand.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.agentOwnerWriterPermitRequest.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.agentOwnerTaskFence.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.roadmapItemProgress.deleteMany({ where: { userId: { in: owners } } });
    await prisma.roadmapProgressState.deleteMany({ where: { userId: { in: owners } } });
    await prisma.$disconnect();
  });

  it('blocks fresh Operator admission when AI capability is unavailable but preserves exact replay', async () => {
    const ownerId = owners[6]!;
    const accepted = admission();
    const proof = intent(ownerId, accepted, 'agent-owner:admit', '/internal/agent-owner/tasks/admit');
    const original = await service.admit(proof, accepted);
    const unavailable = new AgentOwnerService(prisma, owner, technicalPolicy(owners), async () => {}, undefined,
      async () => ({ ...profile, enabled: false }));

    await expect(unavailable.admit(proof, accepted)).resolves.toMatchObject({ taskId: original.taskId, replayed: true });
    const blocked = admission();
    await expect(unavailable.admit(intent(ownerId, blocked, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), blocked))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(await prisma.agentOwnerTaskFence.findUnique({ where: { taskId: blocked.taskId } })).toBeNull();
  });

  it('reconciles a lost prepare ACK by original identity and denies a changed Catalog source', async () => {
    const ownerId = owners[7]!;
    const input = admission();
    const previewOnly = new AgentOwnerService(prisma, owner, { ...technicalPolicy(owners), allowApply: false },
      async () => {}, undefined, async () => profile);
    await previewOnly.admit(intent(ownerId, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), input);
    const { recipe } = await owner.prepareSkillsCreate(ownerId, { commandId: randomUUID(), title: 'Lost ACK preview',
      skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }] });
    const request = { taskId: input.taskId, operationId: randomUUID(), proposalRevision: 1, expectedControlEpoch: 1, recipe };
    const serviceActor = { traceId: 'technical-fixture' };
    try {
      const dispatchWithLostAck = async () => {
        await previewOnly.prepare(serviceActor, request);
        throw new Error('fixture ACK lost');
      };
      await expect(dispatchWithLostAck()).rejects.toThrow('fixture ACK lost');
      const command = await prisma.agentOwnerCommand.findFirstOrThrow({ where: { ownerId, taskId: input.taskId } });
      await expect(previewOnly.prepare(serviceActor, request)).resolves.toMatchObject({ operationId: request.operationId,
        commandId: recipe.commandId, proposalRevision: 1, recipeHash: command.recipeHash });

      const changedCatalog = structuredClone(fixtureCatalog);
      changedCatalog.dataset.items[0].summary = 'New publication';
      vi.mocked(sources.getPublicRoadmapCatalog).mockResolvedValueOnce(changedCatalog);
      await expect(previewOnly.prepare(serviceActor, request)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
      expect(await prisma.agentOwnerCommand.findMany({ where: { ownerId, taskId: input.taskId } })).toEqual([command]);
      expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: recipe.commandId } })).toBe(0);
      expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(0);
    } finally {
      await prisma.agentOwnerCommand.deleteMany({ where: { ownerId, taskId: input.taskId, commandId: recipe.commandId, state: 'PREPARED' } });
      await prisma.agentOwnerTaskFence.deleteMany({ where: { ownerId, taskId: input.taskId } });
    }
  });

  it('returns the same Owner grant for concurrent exact confirmation requests', async () => {
    const prepared = await prepareSkills(0);
    const confirmation = { taskId: prepared.input.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
      operationId: prepared.proposal.operationId, proposalRevision: prepared.proposal.proposalRevision,
      recipeHash: prepared.proposal.recipeHash, effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const proof = intent(prepared.ownerId, confirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/confirm`);

    const grants = await Promise.all([service.confirm(proof, confirmation), service.confirm(proof, confirmation)]);

    expect(grants.map(grant => grant.replayed).sort()).toEqual([false, true]);
    expect(new Set(grants.map(grant => `${grant.operationId}:${grant.controlEpoch}:${grant.expiresAt}`)).size).toBe(1);
    expect(await prisma.agentOwnerCommand.count({ where: { taskId: prepared.input.taskId, state: 'CONFIRMED' } })).toBe(1);
  }, 20_000);

  it('appends a public Skill once through exact confirmation, preserving private content and a native SAVE receipt', async () => {
    const ownerId = owners[7]!;
    const created = await owner.create(ownerId, { commandId: randomUUID(), title: 'Technical append fixture', mode: 'BLANK' });
    const initial = await owner.get(ownerId, created.planId);
    const document = structuredClone(initial.document);
    document.planNote = 'Private development note must remain owner-local';
    const saved = await owner.save(ownerId, created.planId, { commandId: randomUUID(), expectedRevision: initial.revision,
      title: initial.title, document });
    const input = admission();
    await service.admit(intent(ownerId, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), input);
    const recipe = { commandId: randomUUID(), mode: 'ADD_SKILL' as const, planId: created.planId,
      expectedRevision: saved.revision, skillRoadmapId: 'roadmap.sql' };
    const proposal = await service.prepare({ traceId: 'technical-fixture' }, { taskId: input.taskId, operationId: randomUUID(),
      proposalRevision: 1, expectedControlEpoch: 1, recipe });
    expect(proposal.preview).toMatchObject({ kind: 'ADD_SKILL', planId: created.planId, skillRoadmapId: 'roadmap.sql' });
    expect(JSON.stringify(proposal)).not.toContain(document.planNote);
    const command = { taskId: input.taskId, commandId: proposal.commandId, operationId: proposal.operationId, proposalRevision: 1,
      recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    await expect(executeOwner(service, command)).rejects.toBeDefined();
    expect((await owner.get(ownerId, created.planId)).revision).toBe(saved.revision);
    const confirmation = { taskId: input.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
      operationId: proposal.operationId, proposalRevision: 1, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    await service.confirm(intent(ownerId, confirmation, 'agent-owner:confirm', `/internal/agent-owner/tasks/${input.taskId}/confirm`), confirmation);
    const permittedCommand = await commandWithPermit(command);
    const acknowledgements = await Promise.all([
      service.execute({ traceId: 'technical-fixture' }, permittedCommand),
      service.execute({ traceId: 'technical-fixture' }, permittedCommand),
    ]);
    expect(acknowledgements.filter(ack => ack.replayed)).toHaveLength(1);
    const current = await owner.get(ownerId, created.planId);
    expect(current.revision).toBe(saved.revision + 1);
    expect(current.document.planNote).toBe(document.planNote);
    expect(current.document.placements.length).toBeGreaterThan(initial.document.placements.length);
    expect(new Set(current.document.placements.filter(p => p.ref.kind === 'CANONICAL').map(p => p.ref.kind === 'CANONICAL' ? p.ref.itemId : ''))
      .size).toBe(current.document.placements.length);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: recipe.commandId, operation: 'SAVE' } })).toBe(1);
    await expect(service.readback({ traceId: 'technical-fixture' }, { taskId: input.taskId, commandId: recipe.commandId }))
      .resolves.toMatchObject({ kind: 'COMPLETE', planId: created.planId, committedRevision: current.revision });
  }, 45_000);

  it('replays only the same actor and request hash for owner admission', async () => {
    const ownerId = owners[0]!;
    const input = admission();
    const proof = intent(ownerId, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit');
    const admitted = await service.admit(proof, input);
    const replay = await service.admit(proof, input);

    expect(admitted).toMatchObject({ taskId: input.taskId, requestId: input.requestId, status: 'QUEUED', controlEpoch: 1, replayed: false });
    expect(replay).toMatchObject({ ...admitted, replayed: true });
    const changed = { ...input, requestHash: 'c'.repeat(64) };
    await expect(service.admit(intent(ownerId, changed, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), changed))
      .rejects.toMatchObject({ statusCode: 409 });
    await expect(service.admit(intent(owners[1]!, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), input)).rejects.toMatchObject({ statusCode: 404 });
    expect(await prisma.agentOwnerTaskFence.count({ where: { ownerId, taskId: input.taskId } })).toBe(1);
  }, 30_000);

  it('invalidates a prepared proposal before accepting the next exact confirmation at the new fence epoch', async () => {
    const prepared = await prepareSkills(4);
    const invalidation = { taskId: prepared.input.taskId, requestId: randomUUID(), expectedTaskRevision: 2,
      operationId: prepared.proposal.operationId, proposalRevision: 1, action: 'NEW_PROPOSAL' as const, controlEpoch: 1 };
    const ack = await service.invalidate(intent(prepared.ownerId, invalidation, 'agent-owner:invalidate',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/invalidate`), invalidation);
    expect(ack).toMatchObject({ status: 'INVALIDATED', controlEpoch: 2, action: 'NEW_PROPOSAL' });

    const staleConfirmation = { taskId: prepared.input.taskId, requestId: randomUUID(), expectedTaskRevision: 2,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    await expect(service.confirm(intent(prepared.ownerId, staleConfirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/confirm`), staleConfirmation)).rejects.toMatchObject({ code: 'STALE_TASK' });

    const revisedDraft = await owner.prepareSkillsCreate(prepared.ownerId, { commandId: randomUUID(), title: 'Revised SQL roadmap',
      skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }] });
    const revised = await service.prepare({ traceId: 'technical-fixture' }, { taskId: prepared.input.taskId, operationId: randomUUID(),
      proposalRevision: 2, expectedControlEpoch: ack.controlEpoch, recipe: revisedDraft.recipe });
    const confirmation = { taskId: prepared.input.taskId, requestId: randomUUID(), expectedTaskRevision: 3,
      operationId: revised.operationId, proposalRevision: 2, recipeHash: revised.recipeHash, effectiveHash: revised.effectiveHash,
      controlEpoch: ack.controlEpoch };
    await service.confirm(intent(prepared.ownerId, confirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/confirm`), confirmation);
    expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: { ownerId: prepared.ownerId, commandId: revised.commandId } } }))
      .toMatchObject({ state: 'CONFIRMED', grantControlEpoch: 2 });
  }, 30_000);

  it('does not let feedback revoke a confirmation that already won the owner fence', async () => {
    const prepared = await prepareSkills(5);
    await confirmSkills(prepared);
    const invalidation = { taskId: prepared.input.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
      operationId: prepared.proposal.operationId, proposalRevision: 1, action: 'FEEDBACK' as const, controlEpoch: 1 };

    await expect(service.invalidate(intent(prepared.ownerId, invalidation, 'agent-owner:invalidate',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/invalidate`), invalidation)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(await prisma.agentOwnerCommand.findFirst({ where: {
      taskId: prepared.input.taskId, operationId: prepared.proposal.operationId,
    } })).toMatchObject({ state: 'CONFIRMED', grantControlEpoch: 1 });
  }, 30_000);

  it('serializes concurrent executes into one native effect and replays its proof after expiry only after account auth', async () => {
    const ownerId = owners[1]!;
    const input = admission();
    const proof = intent(ownerId, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit');
    await service.admit(proof, input);
    const draft = await owner.prepareSkillsCreate(ownerId, { commandId: randomUUID(), title: `Agent owner ${input.taskId}`,
      skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }] });
    const proposal = await service.prepare({ traceId: 'technical-fixture' }, { taskId: input.taskId, operationId: randomUUID(),
      proposalRevision: 1, expectedControlEpoch: 1, recipe: draft.recipe });
    const confirmRequestId = randomUUID();
    const confirmation = { taskId: input.taskId, requestId: confirmRequestId,
      expectedTaskRevision: 1, operationId: proposal.operationId, proposalRevision: 1, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    await service.confirm(intent(ownerId, confirmation, 'agent-owner:confirm', `/internal/agent-owner/tasks/${input.taskId}/confirm`), confirmation);

    const command = { taskId: input.taskId, commandId: proposal.commandId, operationId: proposal.operationId, proposalRevision: 1,
      recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    const permittedCommand = await commandWithPermit(command);
    const [first, second] = await Promise.all([
      service.execute({ traceId: 'technical-fixture' }, permittedCommand),
      service.execute({ traceId: 'technical-fixture' }, permittedCommand),
    ]);

    expect(new Set([first.planId, second.planId]).size).toBe(1);
    expect([first, second].filter(result => result.replayed)).toHaveLength(1);
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(1);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: proposal.commandId } })).toBe(1);
    expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: { ownerId, commandId: proposal.commandId } } }))
      .toMatchObject({ state: 'COMMITTED', nativeReceiptRef: proposal.commandId, commitProof: expect.any(Object) });
    await expect(service.receipt({ traceId: 'technical-fixture' }, { taskId: input.taskId, commandId: proposal.commandId }))
      .resolves.toMatchObject({ status: 'COMMITTED', ack: { planId: first.planId, commandId: proposal.commandId } });
    await expect(service.readback({ traceId: 'technical-fixture' }, { taskId: input.taskId, commandId: proposal.commandId }))
      .resolves.toMatchObject({ kind: 'COMPLETE', planId: first.planId });

    const oldPermit = permits.get(input.taskId)!;
    await expect(service.activateWriter({ traceId: 'technical-fixture' }, { taskId: input.taskId, requestId: randomUUID(),
      writerGeneration: oldPermit.writerGeneration, leaseToken: oldPermit.leaseToken + 1, permitId: randomUUID(),
      leaseExpiresAt: new Date(Date.now() + 20_000).toISOString() })).rejects.toMatchObject({ code: 'STALE_TASK' });

    await prisma.agentOwnerTaskFence.update({ where: { taskId: input.taskId }, data: { expiresAt: new Date(0) } });
    await prisma.agentOwnerCommand.update({ where: { ownerId_commandId: { ownerId, commandId: proposal.commandId } },
      data: { grantExpiresAt: new Date(0) } });
    const catalog = vi.mocked(sources.getPublicRoadmapCatalog);
    const callsBeforeReplay = catalog.mock.calls.length;
    catalog.mockRejectedValueOnce(new Error('source unavailable'));
    try {
      await expect(executeOwner(service, command)).resolves.toMatchObject({ planId: first.planId, replayed: true });
      expect(catalog).toHaveBeenCalledTimes(callsBeforeReplay);
    } finally {
      catalog.mockReset().mockImplementation(async () => structuredClone(fixtureCatalog));
    }

    const inactive = new AgentOwnerService(prisma, owner, technicalPolicy(owners), async () => { throw new Error('account became inactive'); });
    await expect(executeOwner(inactive, command)).rejects.toThrow('account became inactive');
    await expect(inactive.receipt({ traceId: 'technical-fixture' }, { taskId: input.taskId, commandId: proposal.commandId }))
      .rejects.toThrow('account became inactive');
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(1);
  }, 60_000);

  it('fences the prior writer at a newer-owner takeover and rejects its delayed renewal and execute', async () => {
    const prepared = await prepareSkills(4);
    await confirmSkills(prepared);
    const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const old = await commandWithPermit(command);
    const next = { taskId: command.taskId, requestId: randomUUID(), writerGeneration: old.writerPermit.writerGeneration + 1,
      leaseToken: 1, permitId: randomUUID(), leaseExpiresAt: new Date(Date.now() + 20_000).toISOString() };
    const activated = await service.activateWriter({ traceId: 'technical-fixture' }, next);

    await expect(service.activateWriter({ traceId: 'technical-fixture' }, { taskId: command.taskId, requestId: randomUUID(),
      writerGeneration: old.writerPermit.writerGeneration, leaseToken: old.writerPermit.leaseToken,
      permitId: old.writerPermit.permitId, leaseExpiresAt: new Date(Date.now() + 20_000).toISOString() }))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    await expect(service.renewWriter({ traceId: 'technical-fixture' }, { ...next, requestId: randomUUID(),
      writerGeneration: old.writerPermit.writerGeneration, leaseToken: old.writerPermit.leaseToken,
      permitId: old.writerPermit.permitId })).rejects.toMatchObject({ code: 'STALE_TASK' });
    await expect(service.execute({ traceId: 'technical-fixture' }, old)).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(0);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(0);

    await expect(service.execute({ traceId: 'technical-fixture' }, { ...command, writerPermit: {
      taskId: activated.taskId, writerGeneration: activated.writerGeneration, leaseToken: activated.leaseToken,
      permitId: activated.permitId, expiresAt: activated.expiresAt,
    } })).resolves.toMatchObject({ commandId: command.commandId, replayed: false });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(1);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(1);
  }, 60_000);

  it('fences a delayed activation before proving no effect, then permits the same command under a newer writer', async () => {
    const prepared = await prepareSkills(3);
    await confirmSkills(prepared);
    const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const expectedWriterPermit = { taskId: command.taskId, writerGeneration: 2, leaseToken: 3, permitId: randomUUID(),
      expiresAt: new Date(Date.now() + 30_000).toISOString() };

    await expect(service.resolveDispatch({ traceId: 'technical-fixture' }, { ...command, writerPermit: expectedWriterPermit }))
      .resolves.toMatchObject({ kind: 'NO_EFFECT_FENCED', taskId: command.taskId, commandId: command.commandId,
        expectedWriterPermit, fencedThrough: { writerGeneration: 2, leaseToken: 3 } });
    await expect(service.activateWriter({ traceId: 'technical-fixture' }, { taskId: command.taskId, requestId: randomUUID(),
      writerGeneration: expectedWriterPermit.writerGeneration, leaseToken: expectedWriterPermit.leaseToken,
      permitId: expectedWriterPermit.permitId, leaseExpiresAt: expectedWriterPermit.expiresAt })).rejects.toMatchObject({ code: 'STALE_TASK' });
    await expect(service.execute({ traceId: 'technical-fixture' }, { ...command, writerPermit: expectedWriterPermit }))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(0);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(0);

    const activated = await service.activateWriter({ traceId: 'technical-fixture' }, { taskId: command.taskId, requestId: randomUUID(),
      writerGeneration: expectedWriterPermit.writerGeneration, leaseToken: expectedWriterPermit.leaseToken + 1, permitId: randomUUID(),
      leaseExpiresAt: new Date(Date.now() + 30_000).toISOString() });
    await expect(service.execute({ traceId: 'technical-fixture' }, { ...command, writerPermit: { taskId: command.taskId,
      writerGeneration: activated.writerGeneration, leaseToken: activated.leaseToken, permitId: activated.permitId, expiresAt: activated.expiresAt } }))
      .resolves.toMatchObject({ commandId: command.commandId, replayed: false });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(1);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(1);
  }, 60_000);

  it('returns the original committed receipt and readback when dispatch acknowledgement was lost', async () => {
    const prepared = await prepareSkills(2);
    await confirmSkills(prepared);
    const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const dispatched = await commandWithPermit(command);
    await service.execute({ traceId: 'technical-fixture' }, dispatched);

    await expect(service.resolveDispatch({ traceId: 'technical-fixture' }, dispatched)).resolves.toMatchObject({
      kind: 'COMMITTED', commandId: command.commandId,
      evidence: { receipt: { status: 'COMMITTED', commandId: command.commandId,
        ack: { commandId: command.commandId, planId: expect.any(String), proofLocator: expect.any(String) } },
        readback: { kind: 'COMPLETE' } },
    });
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(1);
  }, 60_000);

  it('proves an expired exact command had no effect after its original writer was revoked', async () => {
    const prepared = await prepareSkills(7);
    await confirmSkills(prepared);
    const proposal = prepared.proposal;
    const command = await commandWithPermit({ taskId: prepared.input.taskId, commandId: proposal.commandId,
      operationId: proposal.operationId, proposalRevision: 1, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, controlEpoch: 1 });
    const { expiresAt: _expiry, ...writer } = command.writerPermit;
    await service.revokeWriter({ traceId: 'technical-fixture' }, { ...writer, requestId: randomUUID() });
    await prisma.agentOwnerCommand.update({ where: { ownerId_commandId: { ownerId: prepared.ownerId, commandId: command.commandId } },
      data: { grantExpiresAt: new Date(Date.now() - 1000) } });
    const readOnlyPolicy = new AgentOwnerService(prisma, owner, { ...technicalPolicy(owners), allowApply: false },
      async () => {});
    const wrongWriter = { ...command, writerPermit: { ...command.writerPermit, permitId: randomUUID() } };
    await expect(readOnlyPolicy.resolveDispatch({ traceId: 'technical-fixture' }, wrongWriter)).resolves.toMatchObject({ kind: 'UNRESOLVED' });
    await expect(readOnlyPolicy.resolveDispatch({ traceId: 'technical-fixture' }, command))
      .resolves.toMatchObject({ kind: 'NO_EFFECT_FENCED', taskId: command.taskId, commandId: command.commandId,
        expectedWriterPermit: command.writerPermit, fencedThrough: { writerGeneration: writer.writerGeneration, leaseToken: writer.leaseToken } });
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(0);
  }, 60_000);

  it('rejects executor-only confirmation and serializes cancellation against a concurrent execution', async () => {
    const prepared = await prepareSkills(2);
    const confirmationId = randomUUID();
    const confirmation = { taskId: prepared.input.taskId, requestId: confirmationId, expectedTaskRevision: 1,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const invalidIntent = { ...intent(prepared.ownerId, confirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${prepared.input.taskId}/confirm`), bodyHash: '0'.repeat(64) };
    await expect(service.confirm(invalidIntent, confirmation)).rejects.toMatchObject({ statusCode: 401 });
    expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: { ownerId: prepared.ownerId,
      commandId: prepared.proposal.commandId } } })).toMatchObject({ state: 'PREPARED' });

    const granted = await confirmSkills(prepared, confirmationId);
    const peerPrisma = new PrismaService();
    const peerOwner = new PersonalRoadmapService(peerPrisma);
    const peer = new AgentOwnerService(peerPrisma, peerOwner, technicalPolicy(owners), async () => {}, undefined, async () => profile);
    try {
      const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
        operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
        effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
      const cancel = { taskId: prepared.input.taskId, requestId: randomUUID(), expectedTaskRevision: 2,
        operationId: prepared.proposal.operationId, proposalRevision: 1, action: 'CANCEL' as const, controlEpoch: 1 };
      const [invalidated, executed] = await Promise.allSettled([
        peer.invalidate(intent(prepared.ownerId, cancel, 'agent-owner:invalidate',
          `/internal/agent-owner/tasks/${prepared.input.taskId}/invalidate`), cancel),
        executeOwner(service, command),
      ]);
      expect(invalidated.status).toBe('fulfilled');
      const journal = await prisma.agentOwnerCommand.findUniqueOrThrow({ where: { ownerId_commandId: {
        ownerId: prepared.ownerId, commandId: prepared.proposal.commandId } } });
      const fence = await prisma.agentOwnerTaskFence.findUniqueOrThrow({ where: { taskId: prepared.input.taskId } });
      if (journal.state === 'COMMITTED') {
        expect(invalidated).toMatchObject({ status: 'fulfilled', value: { status: 'COMMITTED' } });
        expect(executed.status).toBe('fulfilled');
        expect(fence.status).toBe('CLOSED');
        expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: prepared.proposal.commandId } })).toBe(1);
      } else {
        expect(journal.state).toBe('REVOKED');
        expect(fence.status).toBe('CANCELLED');
        expect(executed.status).toBe('rejected');
        expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: prepared.proposal.commandId } })).toBe(0);
      }
    } finally {
      await peerPrisma.$disconnect();
    }
    expect(granted.requestId).toBe(confirmationId);
  }, 60_000);

  it('rejects changed sources and an expired grant without creating a roadmap receipt', async () => {
    const prepared = await prepareSkills(3);
    await confirmSkills(prepared);
    const roadmapsBefore = await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } });
    const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const changed = structuredClone(fixtureCatalog);
    changed.dataset.items[0].summary = 'Changed source';
    vi.mocked(sources.getPublicRoadmapCatalog).mockResolvedValueOnce(changed);
    await expect(executeOwner(service, command)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    await prisma.agentOwnerCommand.update({ where: { ownerId_commandId: { ownerId: prepared.ownerId, commandId: prepared.proposal.commandId } },
      data: { grantExpiresAt: new Date(0) } });
    await expect(executeOwner(service, command)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(roadmapsBefore);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: prepared.proposal.commandId } })).toBe(0);
  }, 60_000);

  it('accepts only complete public Skill-roadmap sources at the owner boundary', async () => {
    const ownerId = owners[4]!;
    const input = admission();
    await service.admit(intent(ownerId, input, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), input);
    await expect(service.prepare({ traceId: 'technical-fixture' }, { taskId: input.taskId, operationId: randomUUID(),
      proposalRevision: 1, expectedControlEpoch: 1, recipe: { commandId: randomUUID(), title: 'SQL', mode: 'SKILLS',
        skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ITEM', id: 'item.sql' } }],
        sourceFingerprint: 'a'.repeat(64) } })).rejects.toMatchObject({ statusCode: 403 });
    expect(await prisma.agentOwnerCommand.count({ where: { taskId: input.taskId } })).toBe(0);
    expect(await prisma.agentOwnerTaskFence.findUniqueOrThrow({ where: { taskId: input.taskId } }))
      .toMatchObject({ currentOperationId: null, status: 'ADMITTED' });
  });

  it('archives only a plan committed by the source owner task and writes the native archive receipt with its owner proof', async () => {
    const created = await prepareSkills(5);
    await confirmSkills(created);
    const createCommand = { taskId: created.input.taskId, commandId: created.proposal.commandId,
      operationId: created.proposal.operationId, proposalRevision: 1, recipeHash: created.proposal.recipeHash,
      effectiveHash: created.proposal.effectiveHash, controlEpoch: 1 };
    const createdAck = await executeOwner(service, createCommand);

    const archiveRequest = { taskId: randomUUID(), requestId: randomUUID(), requestHash: 'd'.repeat(64),
      kind: 'ARCHIVE_CREATED_PLAN' as const, sourceTaskId: created.input.taskId };
    const archiveIntent = intent(created.ownerId, archiveRequest, 'agent-owner:admit', '/internal/agent-owner/tasks/admit');
    await service.admit(archiveIntent, archiveRequest);
    await service.admit(archiveIntent, archiveRequest);
    const archiveProposal = await service.prepare({ traceId: 'technical-fixture' }, { taskId: archiveRequest.taskId,
      operationId: randomUUID(), proposalRevision: 1, expectedControlEpoch: 1,
      recipe: { commandId: randomUUID(), mode: 'ARCHIVE', planId: createdAck.planId, expectedRevision: createdAck.revision } });
    expect(archiveProposal.preview).toMatchObject({ kind: 'ARCHIVE', planId: createdAck.planId, status: 'ACTIVE' });

    const confirmation = { taskId: archiveRequest.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
      operationId: archiveProposal.operationId, proposalRevision: 1, recipeHash: archiveProposal.recipeHash,
      effectiveHash: archiveProposal.effectiveHash, controlEpoch: 1 };
    await service.confirm(intent(created.ownerId, confirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${archiveRequest.taskId}/confirm`), confirmation);
    const archived = await executeOwner(service, { taskId: archiveRequest.taskId,
      commandId: archiveProposal.commandId, operationId: archiveProposal.operationId, proposalRevision: 1,
      recipeHash: archiveProposal.recipeHash, effectiveHash: archiveProposal.effectiveHash, controlEpoch: 1 });

    expect(archived).toMatchObject({ planId: createdAck.planId, revision: createdAck.revision + 1, replayed: false,
      readback: { kind: 'COMPLETE' } });
    expect(await prisma.personalRoadmap.findUnique({ where: { id: createdAck.planId } })).toMatchObject({ ownerId: created.ownerId, status: 'ARCHIVED' });
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: created.ownerId } })).toBe(2);
    expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: {
      ownerId: created.ownerId, commandId: archiveProposal.commandId } } })).toMatchObject({ state: 'COMMITTED', kind: 'ARCHIVE',
        nativeReceiptRef: archiveProposal.commandId, commitProof: expect.any(Object) });

    const otherTaskRequest = { ...archiveRequest, taskId: randomUUID(), requestId: randomUUID(), sourceTaskId: randomUUID() };
    await service.admit(intent(created.ownerId, otherTaskRequest, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), otherTaskRequest);
    await expect(service.prepare({ traceId: 'technical-fixture' }, { taskId: otherTaskRequest.taskId,
      operationId: randomUUID(), proposalRevision: 1, expectedControlEpoch: 1,
      recipe: { commandId: randomUUID(), mode: 'ARCHIVE', planId: createdAck.planId, expectedRevision: createdAck.revision + 1 } }))
      .rejects.toMatchObject({ statusCode: 403 });
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: created.ownerId } })).toBe(2);
  }, 60_000);

  it('rolls back the native effect and receipt when owner proof persistence fails', async () => {
    const prepared = await prepareSkills(6);
    await confirmSkills(prepared);
    const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const internals = service as unknown as { persistOwnerProof: (...args: unknown[]) => Promise<unknown> };
    const persistProof = vi.spyOn(internals, 'persistOwnerProof').mockRejectedValueOnce(new Error('fixture proof persistence failure'));
    try {
      await expect(executeOwner(service, command)).rejects.toThrow('fixture proof persistence failure');
    } finally {
      persistProof.mockRestore();
    }

    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(0);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(0);
    expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: {
      ownerId: prepared.ownerId, commandId: command.commandId } } })).toMatchObject({ state: 'CONFIRMED', nativeReceiptRef: null, commitProof: null });
    expect(await prisma.agentOwnerTaskFence.findUnique({ where: { taskId: command.taskId } })).toMatchObject({ status: 'ACTIVE' });
  }, 60_000);

  it('commits exact roadmap removal, title rename, and group reorder through native SAVE receipts', async () => {
    const ownerId = owners[5]!;
    const catalog = structuredClone(fixtureCatalog);
    const baseItem = catalog.dataset.items[0];
    const addItem = (id: string, title: string) => ({ ...structuredClone(baseItem), id, title,
      content: { ...structuredClone(baseItem.content), scope: `${title} technical fixture`, outcomes: [{ id: `outcome.${id}`, description: `Understand ${title}` }] } });
    catalog.dataset.items.push(addItem('item.java', 'Java'), addItem('item.docker', 'Docker'));
    const selectionSelector = { kind: 'LESSON' as const, courseVersionId: randomUUID(), lessonVersionId: randomUUID() };
    catalog.dataset.resources.push({ id: 'resource.docker', sourceId: 'source.owner-fixture', title: 'Docker lesson', origin: 'CREATOR',
      kind: 'COURSE', language: 'en', level: 'Beginner', reviewStatus: 'REVIEWED', access: 'FREE', courseSelector: selectionSelector,
      creatorId: randomUUID() });
    catalog.dataset.itemResourceMappings.push({ itemId: 'item.docker', resourceId: 'resource.docker', supports: 'Docker lesson',
      outcomeIds: ['outcome.item.docker'], status: 'REVIEWED' });
    vi.mocked(sources.getPublicRoadmapCatalog).mockReset().mockResolvedValue(catalog);

    const created = await owner.create(ownerId, { commandId: randomUUID(), title: 'A5 owner fixture', mode: 'BLANK' });
    const sibling = await owner.create(ownerId, { commandId: randomUUID(), title: 'A5 untouched sibling', mode: 'BLANK' });
    const initial = await owner.get(ownerId, created.planId);
    const document = structuredClone(initial.document);
    const groupId = document.groups[0]!.id;
    const choiceSetId = 'choice.a5.stack';
    const javaId = 'canonical.item.java';
    const dockerId = 'canonical.item.docker';
    const sqlId = 'canonical.item.sql';
    document.planNote = 'PRIVATE_A5_PLAN_NOTE';
    document.placements = [
      { id: javaId, ref: { kind: 'CANONICAL', itemId: 'item.java' }, groupId, order: 0, importance: 'REQUIRED', context: '' },
      { id: dockerId, ref: { kind: 'CANONICAL', itemId: 'item.docker' }, groupId, order: 1, importance: 'REQUIRED', context: 'PRIVATE_A5_CONTEXT',
        choiceMembership: { choiceSetId, candidateId: 'candidate.docker' } },
      { id: sqlId, ref: { kind: 'CANONICAL', itemId: 'item.sql' }, groupId, order: 2, importance: 'REQUIRED', context: '',
        choiceMembership: { choiceSetId, candidateId: 'candidate.sql' } },
    ];
    document.choiceSets = [{ id: choiceSetId, title: 'Runtime option', required: false, candidates: [
      { id: 'candidate.docker', kind: 'ITEM', placementId: dockerId },
      { id: 'candidate.sql', kind: 'ITEM', placementId: sqlId },
    ] }];
    document.relations = [{ id: 'relation.java-docker', type: 'PREREQUISITE', fromPlacementId: javaId,
      toPlacementId: dockerId, reason: 'Java foundation' }];
    const selectionId = randomUUID();
    document.resourceSelections = [{ id: selectionId, placementId: dockerId, resourceId: 'resource.docker', courseId: randomUUID(), selector: selectionSelector }];
    const saved = await owner.save(ownerId, created.planId, { commandId: randomUUID(), expectedRevision: initial.revision,
      title: initial.title, document });
    await owner.updateProgress(ownerId, created.planId, { commandId: randomUUID(), expectedPlanRevision: saved.revision,
      expectedProgressRevision: 0, statusChange: { placementId: javaId, status: 'COMPLETED' }, cursorPlacementId: dockerId,
      choiceChanges: { [choiceSetId]: 'candidate.docker' }, placementContext: { placementId: dockerId, skipped: true, note: 'PRIVATE_A5_LEARNER_NOTE' } });
    const progressBefore = await prisma.roadmapProgressState.findUniqueOrThrow({ where: { userId: ownerId } });
    const globalItemProgressBefore = await prisma.roadmapItemProgress.findUniqueOrThrow({ where: { userId_itemId: { userId: ownerId, itemId: 'item.java' } } });
    const consent = { termsVersion: 'technical-fixture-v1', profileVersion: 'scripted-v1', accepted: true as const };

    async function prepareEdit(mode: 'REMOVE_PLACEMENTS' | 'RENAME_TITLE' | 'REORDER_PLACEMENTS', expectedRevision: number,
      fields: Record<string, unknown>) {
      const taskId = randomUUID();
      const requestId = randomUUID();
      const operations = [mode];
      const inputRecipe = { mode, planId: created.planId, expectedRevision, ...fields };
      const admissionRequest = { taskId, requestId, requestHash: serviceBodyHash({ taskId, requestId, kind: 'EDIT_OWNED_ROADMAP', operations,
        recipe: inputRecipe, consent }), kind: 'EDIT_OWNED_ROADMAP' as const, operations, profileVersion: 'scripted-v1', consent };
      await service.admit(intent(ownerId, admissionRequest, 'agent-owner:admit', '/internal/agent-owner/tasks/admit'), admissionRequest);
      if (mode === 'REMOVE_PLACEMENTS') {
        await expect(service.prepare({ traceId: 'technical-fixture' }, { taskId, operationId: randomUUID(), proposalRevision: 1,
          expectedControlEpoch: 1, recipe: { commandId: taskId, mode: 'RENAME_TITLE', planId: created.planId,
            expectedRevision, title: 'Unapproved rename' } })).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
        expect(await prisma.agentOwnerCommand.count({ where: { taskId } })).toBe(0);
      }
      const recipe = { commandId: taskId, ...inputRecipe };
      const proposal = await service.prepare({ traceId: 'technical-fixture' }, { taskId, operationId: randomUUID(), proposalRevision: 1,
        expectedControlEpoch: 1, recipe: recipe as never });
      expect(proposal.preview).toMatchObject({ kind: 'EDIT_OWNED_ROADMAP', planId: created.planId, status: 'ACTIVE', revision: expectedRevision,
        operation: { kind: mode } });
      return { taskId, proposal, recipe };
    }
    async function commitEdit(prepared: Awaited<ReturnType<typeof prepareEdit>>) {
      const confirmation = { taskId: prepared.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
        operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
        effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
      await service.confirm(intent(ownerId, confirmation, 'agent-owner:confirm',
        `/internal/agent-owner/tasks/${prepared.taskId}/confirm`), confirmation);
      const command = { taskId: prepared.taskId, commandId: prepared.proposal.commandId, operationId: prepared.proposal.operationId,
        proposalRevision: 1, recipeHash: prepared.proposal.recipeHash, effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
      const ack = await executeOwner(service, command);
      expect(ack).toMatchObject({ planId: created.planId, commandId: prepared.proposal.commandId, replayed: false });
      await expect(service.receipt({ traceId: 'technical-fixture' }, { taskId: prepared.taskId, commandId: prepared.proposal.commandId }))
        .resolves.toMatchObject({ status: 'COMMITTED', ack: { planId: created.planId, commandId: prepared.proposal.commandId } });
      await expect(service.readback({ traceId: 'technical-fixture' }, { taskId: prepared.taskId, commandId: prepared.proposal.commandId }))
        .resolves.toMatchObject({ kind: 'COMPLETE', planId: created.planId, committedRevision: ack.revision });
      await expect(executeOwner(service, command)).resolves.toMatchObject({ commandId: prepared.proposal.commandId, replayed: true });
      expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: prepared.proposal.commandId, operation: 'SAVE' } })).toBe(1);
      expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: { ownerId, commandId: prepared.proposal.commandId } } }))
        .toMatchObject({ state: 'COMMITTED', nativeReceiptRef: prepared.proposal.commandId, commitProof: expect.any(Object) });
      return ack;
    }

    const remove = await prepareEdit('REMOVE_PLACEMENTS', saved.revision, { placementIds: [dockerId] });
    expect(remove.proposal.preview).toMatchObject({ operation: { removedPlacements: [{ placementId: dockerId, itemId: 'item.docker' }],
      removedRelations: [{ id: 'relation.java-docker' }], removedChoiceCandidates: [{ choiceSetId, candidateId: 'candidate.docker' }],
      archivedResourceSelections: [{ selectionId, placementId: dockerId }],
      learningRetention: { cursorWillBeFiltered: true, skippedPlacementsWillBeFiltered: 1, selectedChoicesWillBeFiltered: 1 } } });
    expect(JSON.stringify(remove.proposal)).not.toContain('PRIVATE_A5_');
    const removedAck = await commitEdit(remove);
    const afterRemove = await owner.get(ownerId, created.planId);
    expect(afterRemove).toMatchObject({ revision: removedAck.revision, title: 'A5 owner fixture', document: {
      planNote: 'PRIVATE_A5_PLAN_NOTE', placements: [{ id: javaId, order: 0 }, { id: sqlId, order: 1 }],
      relations: [], resourceSelections: [], choiceSets: [{ id: choiceSetId, candidates: [{ id: 'candidate.sql', placementId: sqlId }] }],
    } });
    const afterRemoveState = await owner.readVerificationSnapshot(ownerId, created.planId);
    expect(afterRemoveState.learningState).toMatchObject({ cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [],
      notes: { [dockerId]: expect.stringContaining('PRIVATE_A5_LEARNER_NOTE') } });
    expect((afterRemoveState.learningState as { notes: Record<string, string> }).notes[dockerId]).toContain('PRIVATE_A5_CONTEXT');
    expect(await prisma.roadmapProgressState.findUniqueOrThrow({ where: { userId: ownerId } })).toMatchObject({ revision: progressBefore.revision });
    expect(await prisma.roadmapItemProgress.findUniqueOrThrow({ where: { userId_itemId: { userId: ownerId, itemId: 'item.java' } } }))
      .toMatchObject({ status: globalItemProgressBefore.status });

    const rename = await prepareEdit('RENAME_TITLE', removedAck.revision, { title: 'A5 owner renamed' });
    const renamedAck = await commitEdit(rename);
    expect(await owner.get(ownerId, created.planId)).toMatchObject({ revision: renamedAck.revision, title: 'A5 owner renamed' });

    const reorder = await prepareEdit('REORDER_PLACEMENTS', renamedAck.revision,
      { groupId, placementIdsInOrder: [sqlId, javaId] });
    const reorderedAck = await commitEdit(reorder);
    expect(await owner.get(ownerId, created.planId)).toMatchObject({ revision: reorderedAck.revision, title: 'A5 owner renamed',
      document: { placements: [{ id: sqlId, order: 0 }, { id: javaId, order: 1 }] } });
    expect(await owner.get(ownerId, sibling.planId)).toMatchObject({ revision: sibling.revision, title: 'A5 untouched sibling', document: { placements: [] } });

    const stale = await prepareEdit('RENAME_TITLE', reorderedAck.revision, { title: 'Must not apply stale edit' });
    const staleConfirmation = { taskId: stale.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
      operationId: stale.proposal.operationId, proposalRevision: 1, recipeHash: stale.proposal.recipeHash,
      effectiveHash: stale.proposal.effectiveHash, controlEpoch: 1 };
    await service.confirm(intent(ownerId, staleConfirmation, 'agent-owner:confirm',
      `/internal/agent-owner/tasks/${stale.taskId}/confirm`), staleConfirmation);
    const progressAtGrant = await prisma.roadmapProgressState.findUniqueOrThrow({ where: { userId: ownerId } });
    await owner.updateProgress(ownerId, created.planId, { commandId: randomUUID(), expectedPlanRevision: reorderedAck.revision,
      expectedProgressRevision: progressAtGrant.revision,
      placementContext: { placementId: javaId, note: 'Changed after edit confirmation' } });
    const afterLearningChange = await owner.readVerificationSnapshot(ownerId, created.planId);
    await expect(executeOwner(service, { taskId: stale.taskId, commandId: stale.proposal.commandId,
      operationId: stale.proposal.operationId, proposalRevision: 1, recipeHash: stale.proposal.recipeHash,
      effectiveHash: stale.proposal.effectiveHash, controlEpoch: 1 })).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(await owner.readVerificationSnapshot(ownerId, created.planId)).toEqual(afterLearningChange);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId, commandId: stale.proposal.commandId } })).toBe(0);
  }, 120_000);
});
