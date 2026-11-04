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
});
