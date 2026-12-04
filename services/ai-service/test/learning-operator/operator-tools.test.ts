import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { ownerPrepareRequestSchema } from '@lms/types';
import { stableOwnerCommandId, stableOwnerOperationId, OperatorTools, type PendingOwnerPrepare } from '../../src/learning-operator/operator-tools.js';

describe('OperatorTools owner request identity', () => {
  it('keeps Skills outside the run export scope out of search and read results', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const context = { actorId: 'learner-1', taskId: '11111111-1111-4111-8111-111111111111', traceId: 'scope-test',
      observedRefs: [], observedSkills: { python: { id: 'python', label: 'Python',
        priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.python' } } },
      observedItems: [], readSkills: [], candidates: {}, ownerControlEpoch: 1, nextProposalRevision: 1 } as const;
    const sources = { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never;
    const unrestricted = new OperatorTools({} as never, sources);
    const scoped = new OperatorTools({} as never, sources, ['roadmap.sql']);
    const search = { kind: 'tool', name: 'search_skills', args: { query: 'Python', page: 1, limit: 8 } };
    expect((await unrestricted.execute(structuredClone(context) as any, search)).sourceRefs).toContain('ROADMAP:roadmap.python');
    const result = await scoped.execute(structuredClone(context) as any, search);
    expect(result).toMatchObject({ status: 'empty', sourceRefs: [] });
    const hidden = await scoped.execute(structuredClone(context) as any, {
      kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.python', page: 1 },
    });
    expect(hidden.status).not.toBe('data');
    expect(hidden.data).toBeUndefined();
    expect((await scoped.execute(structuredClone(context) as any, { ...search, args: { ...search.args, query: 'SQL' } })).sourceRefs)
      .toEqual(['ROADMAP:roadmap.sql']);
  });

  it('revalidates retained canonical Skill IDs independently of search and rejects changed source versions', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const ctx: any = { actorId: 'learner-1', taskId: '11111111-1111-4111-8111-111111111111', traceId: 'retained-skill',
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {}, ownerControlEpoch: 1,
      nextProposalRevision: 1 };
    const tools = new OperatorTools({} as never, { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never, ['roadmap.sql']);

    const validated = await tools.revalidateSelectedSkills(ctx, ['roadmap.sql']);
    expect(validated).toMatchObject({ status: 'data', data: { results: [{ roadmapId: 'roadmap.sql' }] },
      sourceRefs: ['ROADMAP:roadmap.sql'] });
    const fingerprint = ctx.observedSkillSnapshots['roadmap.sql'];
    const unchanged = await tools.revalidateSelectedSkills(ctx, ['roadmap.sql'], { 'roadmap.sql': fingerprint });
    expect(unchanged).toMatchObject({ status: 'data', data: { results: [{ roadmapId: 'roadmap.sql',
      facts: { items: expect.arrayContaining([expect.objectContaining({ kind: 'ITEM' })]) } }] } });
    expect(ctx.readSkills).toContain('roadmap.sql');
    expect(ctx.observedSkillItems['roadmap.sql']?.length).toBeGreaterThan(0);
    const stale = await tools.revalidateSelectedSkills(ctx, ['roadmap.sql'], { 'roadmap.sql': '0'.repeat(64) });
    expect(stale).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL', data: { staleIds: ['roadmap.sql'] } });
    const persist = vi.fn();
    await expect(tools.prepareSkills(ctx, ['roadmap.sql'], 'New title', persist, { 'roadmap.sql': '0'.repeat(64) }))
      .resolves.toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    await expect(tools.prepareSkills(ctx, ['roadmap.sql'], 'New title', persist, {}))
      .resolves.toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    await expect(tools.revalidateSelectedSkills(ctx, ['roadmap.sql', 'roadmap.removed']))
      .resolves.toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL', data: { staleIds: ['roadmap.removed'] } });
    expect(persist).not.toHaveBeenCalled();
  });

  it('searches and revalidates retained Skills against one current Catalog snapshot', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const getPublicRoadmapSnapshot = vi.fn(async () => ({ dataset }));
    const ctx: any = { actorId: 'learner-1', taskId: '11111111-1111-4111-8111-111111111111', traceId: 'combined-catalog-read',
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {}, ownerControlEpoch: 1,
      nextProposalRevision: 1 };
    const tools = new OperatorTools({} as never, { getPublicRoadmapSnapshot } as never, ['roadmap.sql', 'roadmap.python']);

    const result = await tools.searchAndRevalidateSelectedSkills(ctx,
      { kind: 'tool', name: 'search_skills', args: { query: 'Python', page: 1, limit: 8 } },
      ['roadmap.sql'], { 'roadmap.sql': '0'.repeat(64) });

    expect(getPublicRoadmapSnapshot).toHaveBeenCalledTimes(1);
    expect(result.search).toMatchObject({ status: 'data', sourceRefs: ['ROADMAP:roadmap.python'] });
    expect(result.revalidation).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL',
      data: { staleIds: ['roadmap.sql'] } });
  });

  it('compares scope-only evidence with paged evidence without confusing native validation with disclosure', async () => {
    const itemIds = ['item.sql.1', 'item.sql.2', 'item.sql.3', 'item.sql.4', 'item.sql.5', 'item.sql.6', 'item.sql.7'];
    const roadmap = {
      id: 'roadmap.sql', kind: 'SKILL_BASED', status: 'SUPPORTED', title: 'SQL', slug: 'sql',
      description: 'Learn relational querying and schema design.',
      scope: { audience: 'Beginners', inScope: ['SELECT', 'JOIN'], outOfScope: ['DB internals'], entryAssumptions: [], outcomes: [] },
      placements: itemIds.map((itemId, index) => ({ id: `pl.sql.${index + 1}`, itemId, groupId: 'grp.sql', order: index + 1 })),
    };
    const dataset = {
      roadmaps: [roadmap],
      items: itemIds.map((id, index) => ({
        id, title: `SQL Topic ${index + 1}`, summary: `Summary for SQL topic ${index + 1}`,
        content: { scope: `Scope ${index + 1}`, inScope: ['SQL'], outOfScope: [], outcomes: [], coreIdeas: [], sourceIds: ['src.sql'] },
        provenance: { sourceIds: ['src.sql'], updatedAt: '2026-12-01T00:00:00Z' },
      })),
      sources: [{ id: 'src.sql', title: 'SQL Docs', useBasis: 'PUBLIC_REFERENCE' }],
    };
    const context = () => ({ actorId: 'learner-1', taskId: '11111111-1111-4111-8111-111111111111',
      observedRefs: [], observedSkills: { sql: { id: 'skill.sql', label: roadmap.title,
        priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: roadmap.id } } },
      observedItems: [], readSkills: [], candidates: {} } as any);
    const tools = new OperatorTools({} as never, { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never);
    const scopeContext = context();
    const pagedContext = context();
    const scope = await tools.execute(scopeContext, { kind: 'tool', name: 'read_skill', args: { roadmapId: roadmap.id } });
    const paged = await tools.execute(pagedContext, { kind: 'tool', name: 'read_skill', args: { roadmapId: roadmap.id, page: 1 } });
    expect(scope.status).toBe('data');
    expect(paged.status).toBe('data');
    expect(scope.data).toMatchObject({ status: 'SUPPORTED' });
    expect(paged.data).toMatchObject({ status: 'SUPPORTED' });
    expect(scopeContext.observedSkillItems).toEqual(pagedContext.observedSkillItems);
    expect(scopeContext.observedSkillSnapshots).toEqual(pagedContext.observedSkillSnapshots);
    expect(scopeContext.observedItems).toEqual([]);
    expect(pagedContext.observedItems.length).toBeGreaterThan(0);
    expect((scope.data as any).items).toBeUndefined();
    expect((paged.data as any).items[0].id).toBe(roadmap.placements[0].itemId);
    expect(Buffer.byteLength(JSON.stringify(scope))).toBeLessThan(Buffer.byteLength(JSON.stringify(paged)));
    const undisclosed = await tools.execute(scopeContext, { kind: 'tool', name: 'read_item',
      args: { itemId: roadmap.placements[0].itemId } });
    expect(undisclosed.status).toBe('denied');
    expect({ scopeBytes: Buffer.byteLength(JSON.stringify(scope)),
      pagedBytes: Buffer.byteLength(JSON.stringify(paged)), scopeReadCalls: 1, pagedReadCalls: 1,
      nativeItems: scopeContext.observedSkillItems[roadmap.id].length,
      disclosedScopeItems: scopeContext.observedItems.length, disclosedPagedItems: pagedContext.observedItems.length }).toEqual({
      disclosedPagedItems: 7,
      disclosedScopeItems: 0,
      nativeItems: 7,
      pagedBytes: Buffer.byteLength(JSON.stringify(paged)),
      pagedReadCalls: 1,
      scopeBytes: Buffer.byteLength(JSON.stringify(scope)),
      scopeReadCalls: 1,
    });
  });

  it('uses the readable default title when preparing Skills without a title', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1, nextProposalRevision: 1 };
    const owner = { prepare: vi.fn(async () => { throw new Error('stop after capture'); }) };
    const tools = new OperatorTools(owner as never, { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never);

    const persist = vi.fn(async () => {
      expect(owner.prepare).not.toHaveBeenCalled();
    });
    await expect(tools.prepareSkills(ctx, ['roadmap.sql'], undefined, persist)).rejects.toThrow('stop after capture');

    expect(owner.prepare.mock.calls[0]?.[0].recipe.title).toBe('Lộ trình SQL');
    const request = owner.prepare.mock.calls[0]?.[0];
    expect(persist).toHaveBeenCalledWith({ request, requestHash: serviceBodyHash(request),
      args: { roadmapIds: ['roadmap.sql'] }, origin: 'MANUAL' });
  });

  it('keeps provider-visible catalog text within Unicode and UTF-8 budgets', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const roadmap = dataset.roadmaps.find((row: any) => row.id === 'roadmap.sql');
    const item = dataset.items.find((row: any) => row.id === roadmap.placements[0].itemId);
    roadmap.title = `${'R'.repeat(119)}e\u0301🙂tail`;
    roadmap.description = `${'D'.repeat(155)}\n"\\🙂tail`;
    roadmap.scope.audience = `${'e\u0301'.repeat(47)}🙂tail`;
    roadmap.scope.inScope[0] = `${'I'.repeat(78)}🙂tail`;
    roadmap.scope.outOfScope[0] = `${'o'.repeat(79)}e\u0301tail`;
    item.title = `${'T'.repeat(118)}🙂tail`;
    item.summary = `${'S'.repeat(94)}🙂tail`;
    item.content.scope = `${'P'.repeat(236)}🙂\uD800tail`;
    item.content.inScope[0] = `${'N'.repeat(94)}🙂tail`;
    item.content.outcomes[0].description = `${'O'.repeat(118)}🙂tail`;
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1, nextProposalRevision: 1,
      observedRefs: [], observedSkills: { 'skill.sql': { id: 'skill.sql', label: roadmap.title, priority: 'UNSPECIFIED',
        catalogRef: { kind: 'ROADMAP', id: roadmap.id } } }, observedItems: [], readSkills: [], candidates: {} };
    const tools = new OperatorTools({} as never, { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never);

    const skill = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: roadmap.id, page: 1, limit: 1 } });
    expect(skill.status).toBe('data');
    const projectedRoadmap = skill.data as any;
    expect(projectedRoadmap.title).toBe('R'.repeat(119));
    expect(projectedRoadmap.summary).toBe(`${'D'.repeat(155)}\n"\\🙂`);
    expect(projectedRoadmap.scope.audience).toBe(`${'e\u0301'.repeat(47)}🙂`);
    expect(projectedRoadmap.scope.inScope[0]).toBe(`${'I'.repeat(78)}🙂`);
    expect(projectedRoadmap.scope.outOfScope[0]).toBe('o'.repeat(79));
    expect(projectedRoadmap.items[0].title).toBe(`${'T'.repeat(118)}🙂`);
    expect(projectedRoadmap.items[0].summary).toBe(`${'S'.repeat(94)}🙂`);

    const detail = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: item.id } });
    expect((detail.data as any).scope).toBe(`${'P'.repeat(236)}🙂`);
    expect((detail.data as any).inScope[0]).toBe(`${'N'.repeat(94)}🙂`);
    expect((detail.data as any).outcomes[0].description).toBe(`${'O'.repeat(118)}🙂`);
    expect(JSON.stringify({ skill, detail })).not.toContain('\uFFFD');
    expect(Buffer.byteLength(JSON.stringify({ skill, detail }), 'utf8')).toBeLessThanOrEqual(32 * 1024);
  });

  it('does not cut a Vietnamese combining sequence in a default Owner title', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const roadmap = dataset.roadmaps.find((row: any) => row.id === 'roadmap.sql');
    roadmap.title = `${'x'.repeat(191)}e\u0301🙂`;
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1, nextProposalRevision: 1 };
    const owner = { prepare: vi.fn(async () => { throw new Error('stop after capture'); }) };
    const tools = new OperatorTools(owner as never, { getPublicRoadmapSnapshot: async () => ({ dataset }) } as never);

    const persist = async () => {};
    await expect(tools.prepareSkills(ctx, [roadmap.id], undefined, persist)).rejects.toThrow('stop after capture');

    const title = owner.prepare.mock.calls[0]?.[0].recipe.title as string;
    expect(Array.from(title)).toHaveLength(200);
    expect(title.endsWith('e')).toBe(false);
    expect(title.endsWith('\u0301')).toBe(false);
    expect(ownerPrepareRequestSchema.parse(owner.prepare.mock.calls[0]?.[0]).recipe.title).toBe(title);

    roadmap.title = '🙂'.repeat(100);
    await expect(tools.prepareSkills(ctx, [roadmap.id], undefined, persist)).rejects.toThrow('stop after capture');
    const astralTitle = owner.prepare.mock.calls[1]?.[0].recipe.title as string;
    expect(astralTitle.length).toBeLessThanOrEqual(200);
    expect(Array.from(astralTitle).length).toBeLessThanOrEqual(200);
    expect(ownerPrepareRequestSchema.parse(owner.prepare.mock.calls[1]?.[0]).recipe.title).toBe(astralTitle);
  });

  it('reuses one owner operation id for the same task proposal revision', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const first = stableOwnerOperationId(taskId, 2);
    expect(first).toBe(stableOwnerOperationId(taskId, 2));
    expect(first).not.toBe(stableOwnerOperationId(taskId, 3));
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it.each(['before owner call', 'after owner commit'])('resumes the original manual preview after interruption %s', async window => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ids = ['roadmap.sql', 'roadmap.python'];
    const itemIds = ids.map(id => dataset.roadmaps.find((roadmap: any) => roadmap.id === id).placements[0].itemId);
    const ctx: any = { taskId, traceId: 'manual-recovery', nextProposalRevision: 2, ownerControlEpoch: 2, candidates: {} };
    const snapshot = vi.fn(async () => ({ dataset }));
    const records = new Map<string, { request: PendingOwnerPrepare['request']; proposal: unknown }>();
    let interrupted = window === 'after owner commit';
    const owner = { prepare: vi.fn(async (request: PendingOwnerPrepare['request']) => {
      const prior = records.get(request.recipe.commandId);
      if (prior) {
        expect(request).toEqual(prior.request);
        return prior.proposal;
      }
      const proposal = { taskId, operationId: request.operationId, proposalRevision: 2, controlEpoch: 2,
        commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64),
        sourceFingerprint: request.recipe.mode === 'SKILLS' && request.recipe.sourceFingerprint,
        documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: { kind: 'SKILLS', title: request.recipe.title,
          document: {}, publicSources: { roadmapIds: [...ids].sort(), itemIds }, gaps: [] } };
      records.set(request.recipe.commandId, { request, proposal });
      if (interrupted) {
        interrupted = false;
        throw new Error('fixture interrupted');
      }
      return proposal;
    }) };
    const tools = new OperatorTools(owner as never, { getPublicRoadmapSnapshot: snapshot } as never);
    let checkpoint: { context: typeof ctx; pending: PendingOwnerPrepare } | undefined;

    await expect(tools.prepareSkills(ctx, ids, 'Exact manual edit', async pending => {
      checkpoint = JSON.parse(JSON.stringify({ context: ctx, pending }));
      if (window === 'before owner call') throw new Error('fixture interrupted');
    })).rejects.toThrow('fixture interrupted');
    expect(checkpoint?.pending.origin).toBe('MANUAL');
    expect(Object.keys(checkpoint?.context.observedSkillSnapshots ?? {})).toEqual(ids);
    expect(records.size).toBe(window === 'before owner call' ? 0 : 1);

    const { context, pending } = checkpoint!;
    const resumed = new OperatorTools(owner as never, { getPublicRoadmapSnapshot: snapshot } as never);
    const observation = await resumed.reconcilePendingPrepare(context, pending);
    expect(observation).toMatchObject({ status: 'data', data: { title: 'Exact manual edit', skillRoadmapIds: ids } });
    expect(records.size).toBe(1);
    expect(owner.prepare).toHaveBeenLastCalledWith(pending.request, { traceId: 'manual-recovery' });
    expect(snapshot).toHaveBeenCalledTimes(2);
    const changed = structuredClone(dataset);
    changed.items.find((item: any) => item.id === itemIds[0]).summary = 'Changed since manual preparation';
    snapshot.mockResolvedValueOnce({ dataset: changed });
    owner.prepare.mockClear();
    await expect(resumed.reconcilePendingPrepare(context, pending)).rejects.toThrow('STALE_PROPOSAL');
    expect(owner.prepare).not.toHaveBeenCalled();
    expect(records.size).toBe(1);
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

    const prunedRequest = { ...request, recipe: { ...request.recipe, excludedCanonicalItemIds: ['item.sql.optional'] } };
    const itemPruning = { removedItems: [{ itemId: 'item.sql.optional', title: 'Optional SQL', reason: 'EXCLUDED_BY_REQUEST' }] };
    const prunedPending = { request: prunedRequest, requestHash: serviceBodyHash(prunedRequest),
      args: { ...pending.args, excludedCanonicalItemIds: ['item.sql.optional'] } };
    const previousResponse = await owner.prepare.mock.results[0]!.value;
    owner.prepare.mockResolvedValueOnce({ ...previousResponse, recipeHash: serviceBodyHash(prunedRequest.recipe),
      preview: { ...previousResponse.preview, itemPruning } } as typeof previousResponse);
    const pruned = await tools.reconcilePendingPrepare(ctx, prunedPending);
    expect(pruned.data).toMatchObject({ itemPruning, itemCount: 1 });
    expect(ctx.candidates[pruned.candidateId!].projection.itemPruning).toEqual(itemPruning);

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

  it('shares one snapshot across read-only search_skills and read_skill while reading fresh on preview_skills', async () => {
    const dataset = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const skill = dataset.roadmaps.find((row: any) => row.id === 'roadmap.sql');
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1, nextProposalRevision: 1,
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} };
    const getPublicRoadmapSnapshot = vi.fn(async () => ({ dataset }));
    const owner = { prepare: vi.fn(async (request: any) => ({
      taskId, operationId: request.operationId, proposalRevision: request.proposalRevision, controlEpoch: request.expectedControlEpoch,
      commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64),
      sourceFingerprint: request.recipe.sourceFingerprint, documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      preview: { kind: 'SKILLS', title: request.recipe.title, document: {}, publicSources: { roadmapIds: [skill.id], itemIds: [] }, impacts: [], gaps: [] },
    })) };
    const tools = new OperatorTools(owner as never, { getPublicRoadmapSnapshot } as never);

    await (tools as any).withReadSnapshotCache(async () => {
      await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } });
      await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: skill.id } });
      await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [skill.id] } }, async () => undefined);
    });

    expect(getPublicRoadmapSnapshot).toHaveBeenCalledTimes(2);
    expect(owner.prepare).toHaveBeenCalledOnce();
  });
});

describe('Operator V2 Personal Roadmap item actions', () => {
  const taskId = '11111111-1111-4111-8111-111111111111';
  const planId = '22222222-2222-4222-8222-222222222222';
  const sourceRoadmapId = 'roadmap.backend';
  const sourcePlacementId = 'source-placement';
  const existingPlacements = [
    { placementId: 'target-placement-1', group: { id: 'group.backend', title: 'Backend', order: 0 },
      itemRef: { kind: 'ITEM', id: 'item.existing' }, itemTitle: 'Existing Item', itemSummary: '', order: 0,
      importance: 'REQUIRED', relations: [] },
    { placementId: 'target-placement-2', group: { id: 'group.backend', title: 'Backend', order: 0 },
      itemRef: { kind: 'ITEM', id: 'item.other' }, itemTitle: 'Other Item', itemSummary: '', order: 1,
      importance: 'RECOMMENDED', relations: [] },
  ];
  const sourceDataset = () => ({ dataset: {
    roadmaps: [{ id: sourceRoadmapId, status: 'SUPPORTED', placements: [
      { id: sourcePlacementId, itemId: 'item.new', groupId: 'group.source', order: 0 },
    ] }],
    items: [{ id: 'item.new' }],
  } });
  const ownerReadPage = (revision = 4) => ({ version: 1 as const, status: 'OK' as const, data: existingPlacements,
    provenance: { owner: 'LEARNING' as const, entityRefs: [{ kind: 'MY_ROADMAP' as const, id: planId }],
      revisionOrFingerprint: 'a'.repeat(64), roadmapRevision: revision, fetchedAt: '2026-11-05T00:00:00.000Z',
      exportDisposition: 'OWNER_SCOPED_READ' as const }, omissions: [] as [], complete: true as const });
  const recipeFor = (mode: string): any => mode === 'ITEM_ADD' ? {
    schemaVersion: 2, mode, planId, expectedRevision: 4, itemId: 'item.new', sourceRoadmapId, sourcePlacementId,
    groupId: 'group.backend', importance: 'RECOMMENDED', context: 'Practice containers',
  } : mode === 'ITEM_REMOVE' ? {
    schemaVersion: 2, mode, planId, expectedRevision: 4, placementIds: ['target-placement-1'],
  } : mode === 'ITEM_UPDATE' ? {
    schemaVersion: 2, mode, planId, expectedRevision: 4, placementId: 'target-placement-1', context: 'Review later',
  } : {
    schemaVersion: 2, mode, planId, expectedRevision: 4, groupId: 'group.backend',
    placementIdsInOrder: ['target-placement-2', 'target-placement-1'],
  };
  const previewOperationFor = (recipe: any) => recipe.mode === 'ITEM_ADD' ? {
    kind: 'ITEM_ADD', noOp: false, addedPlacement: { placementId: 'new-placement', itemId: recipe.itemId,
      groupId: recipe.groupId, order: 2, importance: recipe.importance, context: recipe.context },
  } : recipe.mode === 'ITEM_REMOVE' ? {
    kind: 'ITEM_REMOVE', noOp: false, removedPlacements: [{ placementId: 'target-placement-1', itemId: 'item.existing',
      private: false, groupId: 'group.backend', order: 0, importance: 'REQUIRED', contextLength: 0 }], removedRelations: [],
    removedChoiceCandidates: [], archivedResourceSelections: [], orderChanges: [], learningRetention: {
      contextNotesRetained: 0, existingNotesRetained: 0, cursorWillBeFiltered: false, skippedPlacementsWillBeFiltered: 0,
      selectedChoicesWillBeFiltered: 0, globalCanonicalProgressPreserved: true,
    },
  } : recipe.mode === 'ITEM_UPDATE' ? {
    kind: 'ITEM_UPDATE', noOp: false, placementId: recipe.placementId, importanceChanged: false, contextChanged: true,
    before: { importance: 'REQUIRED', contextLength: 0, privateTitleChanged: false, privateDescriptionLength: 0 },
    after: { importance: 'REQUIRED', contextLength: 12, privateTitleChanged: false, privateDescriptionLength: 0, context: recipe.context },
  } : {
    kind: 'ITEM_REORDER', noOp: false, groupId: recipe.groupId,
    before: [{ placementId: 'target-placement-1', order: 0 }, { placementId: 'target-placement-2', order: 1 }],
    after: [{ placementId: 'target-placement-2', order: 0 }, { placementId: 'target-placement-1', order: 1 }],
    orderChanges: [{ placementId: 'target-placement-1', beforeOrder: 0, afterOrder: 1 },
      { placementId: 'target-placement-2', beforeOrder: 1, afterOrder: 0 }],
    learningRetention: { contextNotesRetained: 0, existingNotesRetained: 0, cursorWillBeFiltered: false,
      skippedPlacementsWillBeFiltered: 0, selectedChoicesWillBeFiltered: 0, globalCanonicalProgressPreserved: true },
  };
  const harness = (options: { operations?: string[]; targetPlanId?: string; targetRevision?: number; pageRevision?: number;
    dataset?: ReturnType<typeof sourceDataset>['dataset'] } = {}) => {
    const events: string[] = [];
    const owner = {
      getUserRoadmapReadPage: vi.fn(async () => { events.push('read'); return ownerReadPage(options.pageRevision); }),
      prepare: vi.fn(async (request: any) => {
        events.push('prepare');
        return { taskId, operationId: request.operationId, proposalRevision: request.proposalRevision,
          controlEpoch: request.expectedControlEpoch, commandId: request.recipe.commandId,
          recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
          documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), expiresAt: '2026-11-05T00:00:00.000Z',
          preview: { kind: 'EDIT_OWNED_ROADMAP', planId: request.recipe.planId, title: 'My Roadmap', status: 'ACTIVE',
            revision: request.recipe.expectedRevision, operation: previewOperationFor(request.recipe) } };
      }),
    };
    const tools = new OperatorTools(owner as never, { getPublicRoadmapSnapshot: vi.fn(async () => {
      events.push('catalog'); return { dataset: options.dataset ?? sourceDataset().dataset };
    }) } as never, [sourceRoadmapId]);
    const ctx: any = { actorId: 'learner-1', taskId, traceId: 'v2-test', ownerControlEpoch: 3, nextProposalRevision: 1,
      observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {},
      ownerEditOperations: options.operations ?? ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'],
      editTarget: { planId: options.targetPlanId ?? planId, expectedRevision: options.targetRevision ?? 4 } };
    return { tools, owner, ctx, events };
  };

  it.each(['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'])('prepares %s through the existing Owner prepare path', async mode => {
    const { tools, owner, ctx, events } = harness();
    const persisted: PendingOwnerPrepare[] = [];
    const prepared = await tools.prepareEditRecipe(ctx, recipeFor(mode), pending => {
      events.push('persist'); persisted.push(pending);
    }, async () => undefined);

    expect(events.slice(-2)).toEqual(['persist', 'prepare']);
    expect(owner.getUserRoadmapReadPage).toHaveBeenCalledOnce();
    expect(owner.prepare).toHaveBeenCalledOnce();
    const request = owner.prepare.mock.calls[0]![0];
    expect(request).toMatchObject({ taskId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { schemaVersion: 2, mode, commandId: stableOwnerCommandId(taskId, 1), planId, expectedRevision: 4 } });
    expect(persisted[0]?.request).toEqual(request);
    expect(prepared).toMatchObject({ operationId: stableOwnerOperationId(taskId, 1), commandId: stableOwnerCommandId(taskId, 1),
      preview: { kind: 'EDIT_OWNED_ROADMAP', planId, revision: 4, operation: { kind: mode } } });
  });

  it('rejects an unadmitted V2 action before reading or preparing the roadmap', async () => {
    const { tools, owner, ctx } = harness({ operations: ['ITEM_REMOVE'] });

    await expect(tools.prepareEditRecipe(ctx, recipeFor('ITEM_ADD'), async () => undefined, async () => undefined))
      .rejects.toThrow('OUTSIDE_SCOPE');
    expect(owner.getUserRoadmapReadPage).not.toHaveBeenCalled();
    expect(owner.prepare).not.toHaveBeenCalled();
  });

  it('rejects a recipe for a different exact owner target before reading or preparing', async () => {
    const { tools, owner, ctx } = harness({ targetPlanId: '33333333-3333-4333-8333-333333333333' });

    await expect(tools.prepareEditRecipe(ctx, recipeFor('ITEM_ADD'), async () => undefined, async () => undefined))
      .rejects.toThrow('OUTSIDE_SCOPE');
    expect(owner.getUserRoadmapReadPage).not.toHaveBeenCalled();
    expect(owner.prepare).not.toHaveBeenCalled();
  });

  it('rejects a stale owner revision before preparing', async () => {
    const { tools, owner, ctx } = harness({ pageRevision: 3 });

    await expect(tools.prepareEditRecipe(ctx, recipeFor('ITEM_REMOVE'), async () => undefined, async () => undefined))
      .rejects.toThrow('STALE_PROPOSAL');
    expect(owner.prepare).not.toHaveBeenCalled();
  });

  it('rejects missing placement IDs and stale ITEM_ADD source placements without preparing', async () => {
    const missingSource = sourceDataset().dataset;
    missingSource.roadmaps[0]!.placements = [];
    const add = harness({ dataset: missingSource });
    await expect(add.tools.prepareEditRecipe(add.ctx, recipeFor('ITEM_ADD'), async () => undefined, async () => undefined))
      .rejects.toThrow('STALE_PROPOSAL');
    expect(add.owner.prepare).not.toHaveBeenCalled();

    const missingOwnedPlacement = harness();
    await expect(missingOwnedPlacement.tools.prepareEditRecipe(missingOwnedPlacement.ctx,
      { ...recipeFor('ITEM_REMOVE'), placementIds: ['unknown-placement'] }, async () => undefined, async () => undefined))
      .rejects.toThrow('OUTSIDE_SCOPE');
    expect(missingOwnedPlacement.owner.prepare).not.toHaveBeenCalled();

    await expect(missingOwnedPlacement.tools.prepareEditRecipe(missingOwnedPlacement.ctx,
      { ...recipeFor('ITEM_UPDATE'), placementId: 'unknown-placement' }, async () => undefined, async () => undefined))
      .rejects.toThrow('OUTSIDE_SCOPE');
    await expect(missingOwnedPlacement.tools.prepareEditRecipe(missingOwnedPlacement.ctx,
      { ...recipeFor('ITEM_REORDER'), placementIdsInOrder: ['target-placement-1'] }, async () => undefined, async () => undefined))
      .rejects.toThrow('OUTSIDE_SCOPE');
    expect(missingOwnedPlacement.owner.prepare).not.toHaveBeenCalled();
  });

  it('replays only the pinned V2 Owner prepare after fresh target and source validation', async () => {
    const { tools, owner, ctx } = harness();
    const persisted: PendingOwnerPrepare[] = [];
    const input = recipeFor('ITEM_ADD');
    await tools.prepareEditRecipe(ctx, input, pending => { persisted.push(pending); }, async () => undefined);
    const pending = persisted[0]!;
    owner.prepare.mockClear();

    await tools.reconcilePendingEdit(ctx, pending, input, async () => undefined);

    expect(owner.getUserRoadmapReadPage).toHaveBeenCalledTimes(2);
    expect(owner.prepare).toHaveBeenCalledOnce();
    expect(owner.prepare).toHaveBeenCalledWith(pending.request, { traceId: ctx.traceId });

    owner.prepare.mockClear();
    await expect(tools.reconcilePendingEdit(ctx, { ...pending, requestHash: '0'.repeat(64) }, input,
      async () => undefined)).rejects.toThrow('UNKNOWN_OUTCOME');
    expect(owner.prepare).not.toHaveBeenCalled();
  });

  it('refuses V2 Owner prepare recovery when the public source placement has gone stale', async () => {
    const dataset = sourceDataset().dataset;
    const { tools, owner, ctx } = harness({ dataset });
    const persisted: PendingOwnerPrepare[] = [];
    const input = recipeFor('ITEM_ADD');
    await tools.prepareEditRecipe(ctx, input, pending => { persisted.push(pending); }, async () => undefined);
    owner.prepare.mockClear();
    dataset.roadmaps[0]!.placements = [];

    await expect(tools.reconcilePendingEdit(ctx, persisted[0], input, async () => undefined)).rejects.toThrow('STALE_PROPOSAL');
    expect(owner.getUserRoadmapReadPage).toHaveBeenCalledTimes(2);
    expect(owner.prepare).not.toHaveBeenCalled();
  });
});
