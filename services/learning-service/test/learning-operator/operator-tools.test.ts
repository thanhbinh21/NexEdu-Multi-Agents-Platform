import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { CareerSkillSelection, RoadmapCatalogSnapshot } from '@lms/types';
import { prepareSkillsCreate } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-skills.js';
import { OperatorTools, type OperatorToolContext } from '../../src/modules/agent-owner/operator/operator-tools.js';

const snapshot = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8')) as RoadmapCatalogSnapshot['dataset'];
const sql = snapshot.roadmaps.find(row => row.id === 'roadmap.sql')!;
const python = snapshot.roadmaps.find(row => row.id === 'roadmap.python')!;
const selection: CareerSkillSelection = { id: 'skill.roadmap.sql', label: sql.title, priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: sql.id } };
const prepared = {
  recipe: { commandId: 'command-1', title: 'SQL roadmap', mode: 'SKILLS' as const, skills: [selection], sourceFingerprint: 'source' },
  recipeHash: 'a'.repeat(64), sourceFingerprint: 'source', projection: { title: 'SQL roadmap', status: 'ACTIVE' as const, revision: 1 as const, sourceRoadmapId: null, document: { placements: [{ id: 'p1' }] }, learningState: {} },
  effectiveHash: 'b'.repeat(64), documentHash: 'c'.repeat(64), initStateHash: 'd'.repeat(64),
  publicSources: { roadmapIds: [sql.id], itemIds: sql.placements.map(row => row.itemId) }, impacts: [], gaps: [],
};

function context(): OperatorToolContext {
  return { actorId: 'dev-student', observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} };
}

function setup() {
  let currentSnapshot = snapshot;
  const owner = { prepareSkillsCreate: vi.fn(async () => structuredClone(prepared)) };
  const sources = {
    getPublicRoadmapCatalog: vi.fn(async () => ({ dataset: currentSnapshot })),
    getPublicRoadmapItem: vi.fn(async (itemId: string) => {
      const item = snapshot.items.find(row => row.id === itemId);
      if (!item) return null;
      return { item, sources: snapshot.sources.filter(row => item.provenance.sourceIds.includes(row.id)), resources: [], resourceMappings: [] };
    }),
  };
  return { tools: new OperatorTools(owner as any, sources), owner, sources, ctx: context(), setSnapshot: (value: typeof snapshot) => { currentSnapshot = value; } };
}

describe('OperatorTools', () => {
  it('refuses Agent edit tools in the legacy Skills-only runner', async () => {
    const { tools, ctx, owner, sources } = setup();
    expect(await tools.execute(ctx, { kind: 'tool', name: 'prepare_rename_title', args: {
      planId: '11111111-1111-4111-8111-111111111111', expectedRevision: 1, title: 'Java Backend',
    } })).toMatchObject({ status: 'denied', reason: 'OUTSIDE_SCOPE' });
    expect(owner.prepareSkillsCreate).not.toHaveBeenCalled();
    expect(sources.getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });
  it('discovers a newly published Rust roadmap without changing task configuration', async () => {
    const { tools, ctx, owner, setSnapshot } = setup();
    owner.prepareSkillsCreate.mockImplementation(async (_actor: string, input: any, catalog: any) => prepareSkillsCreate(catalog, input) as any);
    const empty = structuredClone(snapshot);
    empty.roadmaps = [];
    setSnapshot(empty);
    const call = { kind: 'tool' as const, name: 'search_skills' as const, args: { query: 'Rust', page: 1, limit: 8 } };
    expect(await tools.execute(ctx, call)).toMatchObject({ status: 'empty' });
    const published = structuredClone(snapshot);
    published.roadmaps = [{ ...structuredClone(sql), id: 'roadmap.rust', slug: 'rust', title: 'Rust', aliases: [] }];
    setSnapshot(published);
    expect(await tools.execute(ctx, call)).toMatchObject({ status: 'data', data: { results: [{ roadmapId: 'roadmap.rust' }] } });
    expect(await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.rust' } })).toMatchObject({ status: 'data' });
    const preview = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.rust'] } });
    expect(preview).toMatchObject({ status: 'data', data: { skillRoadmapIds: ['roadmap.rust'] } });
    expect(ctx.candidates[preview.candidateId!].recipe.skills[0].catalogRef?.id).toBe('roadmap.rust');
    setSnapshot(empty);
    expect(await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.rust'] } })).toMatchObject({ status: 'unavailable' });
  });

  it('preserves distinct node identities and decision boundaries for similarly named Skills', async () => {
    const { tools, ctx, setSnapshot } = setup();
    const similar = structuredClone(snapshot);
    similar.roadmaps = [
      { ...structuredClone(sql), id: 'roadmap.java', slug: 'java', title: 'Java', aliases: ['JVM'], description: 'Java on the JVM',
        scope: { ...sql.scope, inScope: ['JVM classes and backend applications'], outOfScope: ['Browser JavaScript'] } },
      { ...structuredClone(sql), id: 'roadmap.javascript', slug: 'javascript', title: 'JavaScript', aliases: ['Browser scripting'], description: 'JavaScript in browsers',
        scope: { ...sql.scope, inScope: ['Browser scripting and asynchronous JavaScript'], outOfScope: ['Java JVM applications'] } },
    ];
    setSnapshot(similar);
    for (const query of ['Java', 'JavaScript']) await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query, page: 1, limit: 8 } });
    const java = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.java' } });
    const javascript = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.javascript' } });
    expect(java.data).toMatchObject({ id: 'roadmap.java', title: 'Java', scope: { outOfScope: ['Browser JavaScript'] } });
    expect(javascript.data).toMatchObject({ id: 'roadmap.javascript', title: 'JavaScript', scope: { outOfScope: ['Java JVM applications'] } });
    expect(java.data).not.toHaveProperty('items');
    expect(javascript.data).not.toHaveProperty('items');
  });

  it('discloses only the selected Skill scope by default while retaining full backend validation', async () => {
    const { tools, ctx, owner } = setup();
    const search = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    expect(JSON.stringify(search)).not.toContain('itemCount');
    const scope = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id } });
    expect(scope.status).toBe('data');
    expect(scope.data).not.toHaveProperty('items');
    expect(scope.data).toMatchObject({ id: sql.id, kind: 'SKILL_BASED', title: sql.title });
    expect(Buffer.byteLength(JSON.stringify(scope))).toBeLessThan(1800);
    expect(JSON.stringify(scope)).not.toMatch(/coreIdeas|publisher|accessedAt|useBasis/);
    expect(ctx.observedItems).toEqual([]);
    expect(scope.sourceRefs).toEqual([`ROADMAP:${sql.id}`]);
    const preview = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(preview.status).toBe('data');
    expect(owner.prepareSkillsCreate).toHaveBeenCalledWith(ctx.actorId, expect.objectContaining({ skills: [selection] }), { dataset: snapshot });
    expect(ctx.candidates[preview.candidateId!].publicSources.itemIds).toEqual(prepared.publicSources.itemIds);
  });

  it('reveals compact Item nodes only when explicitly requested and details only for an observed Item', async () => {
    const { tools, ctx } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id } });
    expect(await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } })).toMatchObject({ status: 'denied' });
    const nodes = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    expect((nodes.data as any).items).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sql', kind: 'ITEM' })]));
    expect(JSON.stringify(nodes)).not.toMatch(/coreIdeas|publisher|accessedAt|useBasis/);
    expect(Buffer.byteLength(JSON.stringify(nodes))).toBeLessThan(4000);
    const item = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(item.sourceRefs).toContain('ITEM:sql');
    expect(item.data).toHaveProperty('scope');
    expect(JSON.stringify(item)).not.toMatch(/coreIdeas|publisher|accessedAt|useBasis/);
  });

  it('rejects actor fields and unknown arguments before loading public data', async () => {
    const { tools, sources, ctx } = setup();
    const result = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8, actorId: 'forged' } } as any);
    expect(result).toMatchObject({ status: 'denied', reason: 'INVALID_INPUT' });
    expect(sources.getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('searches published Skill roadmaps and records trusted selections and refs', async () => {
    const { tools, ctx } = setup();
    const result = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    expect(result.status).toBe('data');
    expect((result.data as any).results).toEqual(expect.arrayContaining([expect.objectContaining({ roadmapId: sql.id, kind: 'SKILL_BASED', title: sql.title })]));
    expect(ctx.observedSkills[selection.id]).toEqual(selection);
    expect(ctx.observedRefs).toContain(`ROADMAP:${sql.id}`);
    expect(JSON.stringify(result)).not.toContain('answer');
  });

  it('finds a published Java Skill for a Vietnamese goal without a configured ID list', async () => {
    const javaRoadmap = { ...structuredClone(sql), id: 'roadmap.java', slug: 'java', title: 'Java', aliases: ['JVM'] };
    const { tools, ctx, setSnapshot } = setup();
    const current = structuredClone(snapshot);
    current.roadmaps = [javaRoadmap];
    setSnapshot(current);

    const result = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'Tôi muốn học Java từ con số 0', page: 1, limit: 8 } });

    expect(result.status).toBe('data');
    expect((result.data as any).results).toEqual([expect.objectContaining({ roadmapId: javaRoadmap.id, title: 'Java' })]);
    expect(ctx.observedRefs).toContain(`ROADMAP:${javaRoadmap.id}`);
  });

  it('finds an eligible public Skill title inside a longer query without a configured ID list', async () => {
    const rustRoadmap = { ...structuredClone(sql), id: 'roadmap.rust', slug: 'rust', title: 'Rust', aliases: [] };
    const csharpRoadmap = { ...structuredClone(sql), id: 'roadmap.csharp', slug: 'c-sharp', title: 'C#', aliases: [] };
    const current = structuredClone(snapshot);
    current.roadmaps = [rustRoadmap, csharpRoadmap];

    const allowed = setup();
    allowed.setSnapshot(current);
    const result = await allowed.tools.execute(allowed.ctx, { kind: 'tool', name: 'search_skills', args: { query: 'Rust programming', page: 1, limit: 8 } });
    expect(result.status).toBe('data');
    expect((result.data as any).results).toEqual([expect.objectContaining({ roadmapId: rustRoadmap.id, title: rustRoadmap.title })]);
    expect(allowed.ctx.observedRefs).toContain(`ROADMAP:${rustRoadmap.id}`);
    const csharp = await allowed.tools.execute(allowed.ctx, { kind: 'tool', name: 'search_skills', args: { query: 'C# programming', page: 1, limit: 8 } });
    expect((csharp.data as any).results).toEqual([expect.objectContaining({ roadmapId: csharpRoadmap.id, title: csharpRoadmap.title })]);

  });

  it('matches title phrases on word boundaries without merging language names', async () => {
    const cases = [
      { id: 'roadmap.rust', slug: 'rust', title: 'Rust', query: 'Trust' },
      { id: 'roadmap.rust', slug: 'rust', title: 'Rust', query: 'Crust' },
      { id: 'roadmap.java', slug: 'java', title: 'Java', query: 'JavaScript programming' },
      { id: 'roadmap.cpp', slug: 'c-plus-plus', title: 'C++', query: 'C# programming' },
    ];

    for (const entry of cases) {
      const roadmap = { ...structuredClone(sql), id: entry.id, slug: entry.slug, title: entry.title, aliases: [] };
      const { tools, ctx, setSnapshot } = setup();
      const current = structuredClone(snapshot);
      current.roadmaps = [roadmap];
      setSnapshot(current);

      const result = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: entry.query, page: 1, limit: 8 } });
      expect(result).toMatchObject({ status: 'empty', reason: 'NO_MATCHING_SKILL', data: { results: [] }, sourceRefs: [] });
      expect(ctx.observedSkills).toEqual({});
    }
  });

  it('does not expose a Skill absent from the published snapshot', async () => {
    const javaRoadmap = { ...structuredClone(sql), id: 'roadmap.java', slug: 'java', title: 'Java', aliases: ['JVM'] };
    const { tools, ctx, setSnapshot } = setup();
    const current = structuredClone(snapshot);
    current.roadmaps = [structuredClone(sql)];
    setSnapshot(current);

    const result = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'Java', page: 1, limit: 8 } });

    expect(result).toMatchObject({ status: 'empty', reason: 'NO_MATCHING_SKILL', data: { results: [] }, sourceRefs: [] });
    expect(JSON.stringify(result)).not.toContain(javaRoadmap.id);
    expect(ctx.observedSkills).toEqual({});
  });

  it('reports no match for an unknown public Skill', async () => {
    const { tools, ctx } = setup();

    const result = await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'carpentry', page: 1, limit: 8 } });

    expect(result).toMatchObject({ status: 'empty', reason: 'NO_MATCHING_SKILL', data: { results: [] }, sourceRefs: [] });
  });

  it('denies an unobserved roadmap before reading source content', async () => {
    const { tools, sources, ctx } = setup();
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id } });
    expect(result).toMatchObject({ status: 'denied', reason: 'OUTSIDE_SCOPE' });
    expect(sources.getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('discloses compact Item nodes without reading their teaching content or source metadata', async () => {
    const { tools, ctx } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    expect(result.status).toBe('data');
    expect(ctx.readSkills).toContain(sql.id);
    expect(ctx.observedRefs.some(ref => ref.startsWith('SOURCE:'))).toBe(false);
    expect((result.data as any).items).toHaveLength(Math.min(sql.placements.length, 8));
    expect(new TextEncoder().encode(JSON.stringify(result)).byteLength).toBeLessThanOrEqual(32 * 1024);
    expect(JSON.stringify(result)).not.toContain('correctOption');
    expect(JSON.stringify(result)).not.toContain('answer');
  });

  it('denies unobserved Items and strips assessment answers from public Item reads', async () => {
    const { tools, ctx, sources } = setup();
    const denied = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(denied).toMatchObject({ status: 'denied', reason: 'OUTSIDE_SCOPE' });
    expect(sources.getPublicRoadmapItem).not.toHaveBeenCalled();

    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(result.status).toBe('data');
    expect(result.data).not.toHaveProperty('reviewQuestions');
    expect(result.data).not.toHaveProperty('answer');
    expect(result.sourceRefs).toContain('ITEM:sql');
    expect(ctx.observedRefs.some(ref => ref.startsWith('SOURCE:'))).toBe(true);
    expect(sources.getPublicRoadmapItem).not.toHaveBeenCalled();
  });

  it('requires reread when an observed Item changes before a detailed read', async () => {
    const { tools, ctx, setSnapshot, sources } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const changed = structuredClone(snapshot);
    changed.items.find(row => row.id === 'sql')!.title += ' revised';
    setSnapshot(changed);
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(result).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    expect(ctx.readSkills).not.toContain(sql.id);
    expect(sources.getPublicRoadmapItem).not.toHaveBeenCalled();
  });

  it('does not reuse a stale global Item ref through another unobserved Skill', async () => {
    const { tools, ctx, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const changed = structuredClone(snapshot);
    changed.roadmaps.find(row => row.id === sql.id)!.title += ' revised';
    changed.roadmaps.find(row => row.id === python.id)!.placements.push({ ...python.placements[0]!, itemId: 'sql' });
    setSnapshot(changed);
    const stale = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(stale).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    const retry = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(retry).toMatchObject({ status: 'denied', reason: 'OUTSIDE_SCOPE' });
    expect(ctx.observedItems).not.toContain('sql');
    expect(ctx.observedRefs).not.toContain('ITEM:sql');
  });

  it('requires observed public Item refs and returns only a server-held preview candidate', async () => {
    const { tools, ctx, owner } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const result = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id], title: 'SQL roadmap' } });
    expect(result.status).toBe('data');
    expect(result.candidateId).toBeTruthy();
    expect(Object.keys(ctx.candidates)).toEqual([result.candidateId]);
    expect(ctx.candidates[result.candidateId!]).toMatchObject({ effectiveHash: prepared.effectiveHash });
    expect(owner.prepareSkillsCreate).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ title: 'SQL roadmap', skills: [selection] }), expect.any(Object));
    expect(JSON.stringify(result)).not.toContain('placements');
  });

  it('validates the whole Skill server-side even when only one page is disclosed to the model', async () => {
    const { tools, ctx, owner } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    const read = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 1 } });
    expect(read.nextPage).toBe(2);
    const result = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(result.status).toBe('data');
    expect(ctx.observedItems).toHaveLength(1);
    expect(ctx.observedSkillItems![sql.id]).toHaveLength(sql.placements.length);
    expect(owner.prepareSkillsCreate).toHaveBeenCalledWith(ctx.actorId, expect.anything(), { dataset: snapshot });
  });

  it('requires complete per-Skill validation for legacy checkpoints, not borrowed global Item refs', async () => {
    const { tools, ctx, owner } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    const read = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 1 } });
    expect(read.nextPage).toBe(2);
    // A separately observed Skill can make these IDs globally observed, but must not satisfy this Skill's unread pages.
    ctx.observedItems.push(...sql.placements.slice(1).map(row => row.itemId));
    ctx.observedSkillItems![sql.id] = [sql.placements[0]!.itemId];
    const result = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(result.status).toBe('needs-input');
    expect(owner.prepareSkillsCreate).not.toHaveBeenCalled();
  });

  it('requires reread when the public Skill or its selected Item content drifts after read', async () => {
    const { tools, ctx, owner, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const changed = structuredClone(snapshot);
    const changedRoadmap = changed.roadmaps.find(row => row.id === sql.id)!;
    changedRoadmap.title += ' revised';
    setSnapshot(changed);
    const result = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(result).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    expect(owner.prepareSkillsCreate).not.toHaveBeenCalled();
  });

  it('discards preview candidates when their observed Skill changes', async () => {
    const { tools, ctx, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const candidate = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(candidate.candidateId).toBeTruthy();
    expect(ctx.candidates[candidate.candidateId!]).toBeDefined();

    const changed = structuredClone(snapshot);
    changed.roadmaps.find(row => row.id === sql.id)!.title += ' revised';
    setSnapshot(changed);
    const stale = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });

    expect(stale).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    expect(ctx.candidates[candidate.candidateId!]).toBeUndefined();
  });

  it('discards candidates when another invalidation discovers their Skill is stale', async () => {
    const { tools, ctx, owner, setSnapshot } = setup();
    owner.prepareSkillsCreate.mockImplementation(async (_actorId, input) => ({
      ...structuredClone(prepared),
      recipe: { ...prepared.recipe, skills: input.skills },
      publicSources: {
        roadmapIds: input.skills.map(skill => skill.catalogRef!.id),
        itemIds: input.skills.flatMap(skill => snapshot.roadmaps.find(roadmap => roadmap.id === skill.catalogRef!.id)!.placements.map(placement => placement.itemId)),
      },
    }) as any);
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'python', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: python.id, page: 1, limit: 8 } });
    const candidate = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [python.id] } });
    expect(ctx.candidates[candidate.candidateId!]).toBeDefined();

    const changed = structuredClone(snapshot);
    changed.roadmaps.find(row => row.id === sql.id)!.title += ' revised';
    changed.roadmaps.find(row => row.id === python.id)!.title += ' revised';
    setSnapshot(changed);
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });

    expect(ctx.readSkills).not.toContain(python.id);
    expect(ctx.candidates[candidate.candidateId!]).toBeUndefined();
  });

  it('discards preview candidates when a selected Skill becomes unavailable', async () => {
    const { tools, ctx, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const candidate = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(ctx.candidates[candidate.candidateId!]).toBeDefined();

    const unavailable = structuredClone(snapshot);
    unavailable.roadmaps.find(row => row.id === sql.id)!.status = 'ARCHIVED' as any;
    setSnapshot(unavailable);
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id } });

    expect(result).toMatchObject({ status: 'unavailable', reason: 'UNAVAILABLE' });
    expect(ctx.candidates[candidate.candidateId!]).toBeUndefined();
  });

  it('requires a fresh selection when a resumed checkpoint has no Skill fingerprint', async () => {
    const { tools, ctx } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const candidate = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    delete ctx.observedSkillSnapshots;

    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id } });

    expect(result).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    expect(ctx.candidates[candidate.candidateId!]).toBeUndefined();
    expect(ctx.readSkills).not.toContain(sql.id);
  });

  it('invalidates the old selection when a Skill changes before a reread', async () => {
    const { tools, ctx, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    const changed = structuredClone(snapshot);
    changed.roadmaps.find(row => row.id === sql.id)!.title += ' revised';
    setSnapshot(changed);
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id } });
    expect(result).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    expect(ctx.observedSkills[selection.id]).toBeUndefined();
  });

  it('resets previous page observations when search refreshes a changed Skill', async () => {
    const { tools, ctx, owner, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const changed = structuredClone(snapshot);
    changed.roadmaps.find(row => row.id === sql.id)!.title += ' revised';
    setSnapshot(changed);
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    const result = await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(result).toMatchObject({ status: 'needs-input', reason: 'INVALID_INPUT' });
    expect(owner.prepareSkillsCreate).not.toHaveBeenCalled();
  });

  it('does not read an Item from a retired observed Skill even if another published Skill shares it', async () => {
    const { tools, ctx, sources, setSnapshot } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page: 1, limit: 8 } });
    const retired = structuredClone(snapshot);
    retired.roadmaps.find(row => row.id === sql.id)!.status = 'ARCHIVED' as any;
    setSnapshot(retired);
    const result = await tools.execute(ctx, { kind: 'tool', name: 'read_item', args: { itemId: 'sql' } });
    expect(result).toMatchObject({ status: 'needs-input', reason: 'STALE_PROPOSAL' });
    expect(sources.getPublicRoadmapItem).not.toHaveBeenCalled();
  });

  it('prepares a preview from the exact public snapshot whose scope the Agent observed', async () => {
    const { tools, ctx, owner } = setup();
    await tools.execute(ctx, { kind: 'tool', name: 'search_skills', args: { query: 'sql', page: 1, limit: 8 } });
    let page = 1;
    let nextPage: number | undefined = 1;
    while (nextPage !== undefined) {
      const result = await tools.execute(ctx, { kind: 'tool', name: 'read_skill', args: { roadmapId: sql.id, page } });
      nextPage = result.nextPage;
      if (nextPage !== undefined) page = nextPage;
    }
    await tools.execute(ctx, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [sql.id] } });
    expect(owner.prepareSkillsCreate).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ skills: [selection] }), { dataset: snapshot });
  });
});
