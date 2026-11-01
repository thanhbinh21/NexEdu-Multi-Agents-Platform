import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash, type VerifiedUserIntent } from '@lms/nestjs-common';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PersonalRoadmapService } from '../../src/roadmap/personal-roadmap.service.js';
import { AgentOwnerService } from '../../src/agent-owner/agent-owner.service.js';
import { fixtureCatalog, technicalPolicy } from '../learning-operator/fixtures.js';
import * as sources from '../../src/roadmap/course-roadmap-client.js';

vi.mock('../../src/roadmap/course-roadmap-client.js', () => ({ getPublicRoadmapCatalog: vi.fn() }));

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
    await prisma.personalRoadmapCommand.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.personalRoadmap.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.agentOwnerCommand.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.agentOwnerTaskFence.deleteMany({ where: { ownerId: { in: owners } } });
    await prisma.roadmapItemProgress.deleteMany({ where: { userId: { in: owners } } });
    await prisma.roadmapProgressState.deleteMany({ where: { userId: { in: owners } } });
    await prisma.$disconnect();
  });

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
    await expect(service.execute({ traceId: 'technical-fixture' }, command)).rejects.toBeDefined();
    expect((await owner.get(ownerId, created.planId)).revision).toBe(saved.revision);
    const confirmation = { taskId: input.taskId, requestId: randomUUID(), expectedTaskRevision: 1,
      operationId: proposal.operationId, proposalRevision: 1, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    await service.confirm(intent(ownerId, confirmation, 'agent-owner:confirm', `/internal/agent-owner/tasks/${input.taskId}/confirm`), confirmation);
    const acknowledgements = await Promise.all([service.execute({ traceId: 'technical-fixture' }, command), service.execute({ traceId: 'technical-fixture' }, command)]);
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
  }, 20_000);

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
  });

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
  });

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
  });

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
    const [first, second] = await Promise.all([
      service.execute({ traceId: 'technical-fixture' }, command), service.execute({ traceId: 'technical-fixture' }, command),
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

    await prisma.agentOwnerTaskFence.update({ where: { taskId: input.taskId }, data: { expiresAt: new Date(0) } });
    await prisma.agentOwnerCommand.update({ where: { ownerId_commandId: { ownerId, commandId: proposal.commandId } },
      data: { grantExpiresAt: new Date(0) } });
    const catalog = vi.mocked(sources.getPublicRoadmapCatalog);
    const callsBeforeReplay = catalog.mock.calls.length;
    catalog.mockRejectedValueOnce(new Error('source unavailable'));
    try {
      await expect(service.execute({ traceId: 'technical-fixture' }, command)).resolves.toMatchObject({ planId: first.planId, replayed: true });
      expect(catalog).toHaveBeenCalledTimes(callsBeforeReplay);
    } finally {
      catalog.mockReset().mockImplementation(async () => structuredClone(fixtureCatalog));
    }

    const inactive = new AgentOwnerService(prisma, owner, technicalPolicy(owners), async () => { throw new Error('account became inactive'); });
    await expect(inactive.execute({ traceId: 'technical-fixture' }, command)).rejects.toThrow('account became inactive');
    await expect(inactive.receipt({ traceId: 'technical-fixture' }, { taskId: input.taskId, commandId: proposal.commandId }))
      .rejects.toThrow('account became inactive');
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(1);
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
        service.execute({ traceId: 'technical-fixture' }, command),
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
    const command = { taskId: prepared.input.taskId, commandId: prepared.proposal.commandId,
      operationId: prepared.proposal.operationId, proposalRevision: 1, recipeHash: prepared.proposal.recipeHash,
      effectiveHash: prepared.proposal.effectiveHash, controlEpoch: 1 };
    const changed = structuredClone(fixtureCatalog);
    changed.dataset.items[0].summary = 'Changed source';
    vi.mocked(sources.getPublicRoadmapCatalog).mockResolvedValueOnce(changed);
    await expect(service.execute({ traceId: 'technical-fixture' }, command)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    await prisma.agentOwnerCommand.update({ where: { ownerId_commandId: { ownerId: prepared.ownerId, commandId: prepared.proposal.commandId } },
      data: { grantExpiresAt: new Date(0) } });
    await expect(service.execute({ traceId: 'technical-fixture' }, command)).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(0);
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
    const createdAck = await service.execute({ traceId: 'technical-fixture' }, createCommand);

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
    const archived = await service.execute({ traceId: 'technical-fixture' }, { taskId: archiveRequest.taskId,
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
      await expect(service.execute({ traceId: 'technical-fixture' }, command)).rejects.toThrow('fixture proof persistence failure');
    } finally {
      persistProof.mockRestore();
    }

    expect(await prisma.personalRoadmap.count({ where: { ownerId: prepared.ownerId } })).toBe(0);
    expect(await prisma.personalRoadmapCommand.count({ where: { ownerId: prepared.ownerId, commandId: command.commandId } })).toBe(0);
    expect(await prisma.agentOwnerCommand.findUnique({ where: { ownerId_commandId: {
      ownerId: prepared.ownerId, commandId: command.commandId } } })).toMatchObject({ state: 'CONFIRMED', nativeReceiptRef: null, commitProof: null });
    expect(await prisma.agentOwnerTaskFence.findUnique({ where: { taskId: command.taskId } })).toMatchObject({ status: 'ACTIVE' });
  }, 60_000);
});
