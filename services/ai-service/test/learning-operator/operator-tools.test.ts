import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { stableOwnerCommandId, stableOwnerOperationId, OperatorTools } from '../../src/learning-operator/operator-tools.js';

describe('OperatorTools owner request identity', () => {
  it('reuses one owner operation id for the same task proposal revision', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const first = stableOwnerOperationId(taskId, 2);
    expect(first).toBe(stableOwnerOperationId(taskId, 2));
    expect(first).not.toBe(stableOwnerOperationId(taskId, 3));
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it('checkpoints the exact Owner prepare request before dispatch and preserves uncertainty on failure', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const skill = dataset.roadmaps.find((row: any) => row.id === 'roadmap.sql');
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1, nextProposalRevision: 1,
      observedRefs: [], observedSkills: { sql: { id: 'skill.sql', label: 'SQL', priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } } },
      observedItems: [], readSkills: [], candidates: {} };
    const events: string[] = [];
    const owner = { prepare: vi.fn(async () => { events.push('owner'); throw new Error('connection lost'); }) };
    const tools = new OperatorTools(owner as never, { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never);
    const call = { kind: 'tool', name: 'read_skill', args: { roadmapId: skill.id } } as const;
    const scope = await tools.execute(ctx, call);
    expect(scope.status).toBe('data');
    const pending: unknown[] = [];

    await expect(tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [skill.id] } }, async request => {
      events.push('persist');
      pending.push(request);
    })).rejects.toThrow();

    expect(events).toEqual(['persist', 'owner']);
    expect(pending[0]).toMatchObject({ request: {
      taskId, operationId: stableOwnerOperationId(taskId, 1), proposalRevision: 1, expectedControlEpoch: 1,
      recipe: { mode: 'SKILLS', commandId: expect.any(String), skills: [{ catalogRef: { kind: 'ROADMAP', id: skill.id } }] },
    } });
  });

  it('reconciles only the unchanged prepare request for its pinned task, revision, and fence', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const request = { taskId, operationId: stableOwnerOperationId(taskId, 1), proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { mode: 'SKILLS', commandId: stableOwnerCommandId(taskId, 1), title: 'SQL', skills: [
        { id: 'skill.sql', label: 'SQL', priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } },
      ], sourceFingerprint: 'a'.repeat(64) } };
    const pending = { request, requestHash: serviceBodyHash(request), args: { roadmapIds: ['roadmap.sql'] } };
    const ctx: any = { taskId, traceId: 'trace-1', ownerControlEpoch: 3, nextProposalRevision: 1, candidates: {},
      observedSkillItems: { 'roadmap.sql': ['item.sql'] } };
    const owner = { prepare: vi.fn(async () => ({ taskId, operationId: request.operationId, proposalRevision: 1, controlEpoch: 3,
      commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64), sourceFingerprint: 'a'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: { kind: 'SKILLS', title: 'SQL', document: {},
        publicSources: { roadmapIds: ['roadmap.sql'], itemIds: ['item.sql'] }, impacts: [], gaps: [] } })) };
    const tools = new OperatorTools(owner as never, {} as never);

    const observation = await (tools as any).reconcilePendingPrepare(ctx, pending);
    expect(observation).toMatchObject({ status: 'data', sourceRefs: ['ROADMAP:roadmap.sql'] });
    expect(owner.prepare).toHaveBeenCalledOnce();
    expect(owner.prepare).toHaveBeenCalledWith(request, { traceId: 'trace-1' });

    owner.prepare.mockResolvedValueOnce({ taskId, operationId: stableOwnerOperationId(taskId, 2), proposalRevision: 2, controlEpoch: 3,
      commandId: stableOwnerCommandId(taskId, 2), recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64), sourceFingerprint: 'a'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: { kind: 'SKILLS', title: 'SQL', document: {},
        publicSources: { roadmapIds: ['roadmap.sql'], itemIds: ['item.sql'] }, impacts: [], gaps: [] } });
    await expect((tools as any).reconcilePendingPrepare(ctx, pending)).rejects.toThrow();

    owner.prepare.mockResolvedValueOnce({ taskId, operationId: request.operationId, proposalRevision: 1, controlEpoch: 3,
      commandId: request.recipe.commandId, recipeHash: 'f'.repeat(64), effectiveHash: 'c'.repeat(64), sourceFingerprint: 'a'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: { kind: 'SKILLS', title: 'SQL', document: {},
        publicSources: { roadmapIds: ['roadmap.sql'], itemIds: ['item.sql'] }, impacts: [], gaps: [] } });
    await expect((tools as any).reconcilePendingPrepare(ctx, pending)).rejects.toThrow();

    owner.prepare.mockClear();
    await expect((tools as any).reconcilePendingPrepare(ctx, { ...pending, requestHash: '0'.repeat(64) })).rejects.toThrow();
    await expect((tools as any).reconcilePendingPrepare({ ...ctx, ownerControlEpoch: 4 }, pending)).rejects.toThrow();
    await expect((tools as any).reconcilePendingPrepare({ ...ctx, nextProposalRevision: 2 }, pending)).rejects.toThrow();
    expect(owner.prepare).not.toHaveBeenCalled();
  });

  it('prepares an exact owner edit through the authoritative Owner boundary without lossy context reads', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '22222222-2222-4222-8222-222222222222';
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 3, nextProposalRevision: 1,
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {},
      ownerEditOperations: ['REMOVE_PLACEMENTS'] };
    const events: string[] = [];
    const owner = {
      getUserRoadmapReadPage: vi.fn(async () => { events.push('read'); throw new Error('context read unavailable'); }),
      prepare: vi.fn(async (request: any) => {
        events.push('owner');
        return { taskId, operationId: request.operationId, proposalRevision: request.proposalRevision, controlEpoch: request.expectedControlEpoch,
          commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64),
          sourceFingerprint: 'a'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), expiresAt: '2026-11-05T00:00:00.000Z',
          preview: { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'Roadmap', status: 'ACTIVE', revision: 3,
            operation: { kind: 'REMOVE_PLACEMENTS', removedPlacementIds: ['placement-1'], noOp: false } } };
      }),
    };
    const tools = new OperatorTools(owner as never, {} as never);
    const persisted: any[] = [];

    const prepared = await tools.prepareEditRecipe(ctx, { mode: 'REMOVE_PLACEMENTS', planId, expectedRevision: 3,
      placementIds: ['placement-1'] }, async pending => { events.push('persist'); persisted.push(pending); });

    expect(events).toEqual(['persist', 'owner']);
    expect(owner.getUserRoadmapReadPage).not.toHaveBeenCalled();
    expect(persisted[0]).toMatchObject({ request: { taskId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { commandId: stableOwnerCommandId(taskId, 1), mode: 'REMOVE_PLACEMENTS', planId, expectedRevision: 3,
        placementIds: ['placement-1'] } } });
    expect(prepared).toMatchObject({ operationId: stableOwnerOperationId(taskId, 1),
      preview: { kind: 'EDIT_OWNED_ROADMAP', revision: 3 } });

    const replay = await tools.reconcilePendingEdit(ctx, persisted[0], { mode: 'REMOVE_PLACEMENTS', planId, expectedRevision: 3,
      placementIds: ['placement-1'] });
    expect(replay).toMatchObject({ operationId: stableOwnerOperationId(taskId, 1), commandId: stableOwnerCommandId(taskId, 1) });
    expect(owner.prepare).toHaveBeenCalledTimes(2);
    expect(owner.prepare.mock.calls[0]?.[0]).toEqual(owner.prepare.mock.calls[1]?.[0]);
    expect(owner.getUserRoadmapReadPage).not.toHaveBeenCalled();
  });

  it('allows only title edits when the safe owner projection omits native placements', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '22222222-2222-4222-8222-222222222222';
    const row = { placementId: 'public-placement', group: { id: 'public-group', title: 'Group', order: 0 },
      itemRef: { kind: 'ITEM', id: 'item.docker' }, itemTitle: 'Docker', itemSummary: '', order: 0,
      importance: 'REQUIRED', relations: [] };
    const page = { version: 1 as const, status: 'OK' as const, data: [row],
      provenance: { owner: 'LEARNING' as const, entityRefs: [{ kind: 'MY_ROADMAP' as const, id: planId }],
        revisionOrFingerprint: 'a'.repeat(64), roadmapRevision: 3, fetchedAt: '2026-11-05T00:00:00.000Z',
        exportDisposition: 'OWNER_SCOPED_READ' as const }, omissions: [{ reason: 'PRIVATE_FIELDS' as const, count: 1 }], complete: true };
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 3, nextProposalRevision: 1,
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {},
      ownerEditOperations: ['REMOVE_PLACEMENTS', 'RENAME_TITLE'] };
    const owner = { getUserRoadmapReadPage: vi.fn(async () => page), prepare: vi.fn(async (request: any) => ({
      taskId, operationId: request.operationId, proposalRevision: request.proposalRevision, controlEpoch: request.expectedControlEpoch,
      commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64),
      sourceFingerprint: 'a'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), expiresAt: '2026-11-05T00:00:00.000Z',
      preview: { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'Roadmap', status: 'ACTIVE', revision: 3,
        operation: { kind: request.recipe.mode, noOp: false } },
    })) };
    const tools = new OperatorTools(owner as never, {} as never);
    const reserveOwnerRead = vi.fn(async () => undefined);

    const remove = await tools.execute(ctx, { kind: 'tool', name: 'prepare_remove_placements',
      args: { planId, expectedRevision: 3, placementIds: ['public-placement'] } }, async () => undefined, reserveOwnerRead);
    expect(remove).toMatchObject({ status: 'denied', reason: 'OUTSIDE_SCOPE' });
    expect(owner.prepare).not.toHaveBeenCalled();

    const rename = await tools.execute(ctx, { kind: 'tool', name: 'prepare_rename_title',
      args: { planId, expectedRevision: 3, title: 'New title' } }, async () => undefined, reserveOwnerRead);
    expect(rename.status).toBe('data');
    expect(owner.prepare).toHaveBeenCalledOnce();
  });

  it('accepts empty safe detail pages with a separate numeric roadmap revision', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '22222222-2222-4222-8222-222222222222';
    const page = { version: 1 as const, status: 'NO_MATCH' as const, data: [] as [],
      provenance: { owner: 'LEARNING' as const, entityRefs: [{ kind: 'MY_ROADMAP' as const, id: planId }],
        revisionOrFingerprint: 'a'.repeat(64), roadmapRevision: 3, fetchedAt: '2026-11-05T00:00:00.000Z',
        exportDisposition: 'OWNER_SCOPED_READ' as const }, omissions: [] as [], complete: true as const };
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 3, nextProposalRevision: 1,
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {}, ownerEditOperations: ['RENAME_TITLE'] };
    const owner = { getUserRoadmapReadPage: vi.fn(async () => page), prepare: vi.fn(async (request: any) => ({
      taskId, operationId: request.operationId, proposalRevision: request.proposalRevision, controlEpoch: request.expectedControlEpoch,
      commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64),
      sourceFingerprint: 'a'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), expiresAt: '2026-11-05T00:00:00.000Z',
      preview: { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'Roadmap', status: 'ACTIVE', revision: 3,
        operation: { kind: 'RENAME_TITLE', noOp: false } },
    })) };
    const tools = new OperatorTools(owner as never, {} as never);

    const rename = await tools.execute(ctx, { kind: 'tool', name: 'prepare_rename_title',
      args: { planId, expectedRevision: 3, title: 'New title' } }, async () => undefined, async () => undefined);

    expect(rename.status).toBe('data');
    expect(owner.prepare).toHaveBeenCalledOnce();
  });
});
