import { readFileSync } from 'node:fs';
import type { CareerSkillSelection, RoadmapCatalogSnapshot, RoadmapDataset } from '@lms/types';
import { describe, expect, it } from 'vitest';
import { appendSkillRoadmapDocument, prepareCareerDraft, prepareSkillsCreate } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-skills.js';
import { countPublicCanonicalItems, projectAgentRoadmapDetail } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';

const item = { id: 'item.sql', title: 'SQL', aliases: [], tags: [], summary: '', content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } };
const dataset: any = { id: 'catalog', items: [item], sources: [], resources: [], itemResourceMappings: [], roadmaps: [{
  id: 'roadmap.sql', slug: 'sql', title: 'SQL', description: '', kind: 'SKILL_BASED', status: 'PREVIEW',
  scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [{ id: 'group.sql', title: 'Core', order: 0 }],
  branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.sql', itemId: 'item.sql', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }],
}] };

describe('prepareSkillsCreate', () => {
  it('builds an editable native career projection with flat thematic stage groups and a stable informational placeholder', async () => {
    const skills = [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' }, { id: 'skill.fixture', label: 'NexEdu Fixture Language', priority: 'NICE' }] as const;
    const source = { version: 2 as const, sourceKinds: ['CV', 'JD'] as const };
    const first = await prepareCareerDraft({ dataset }, 'actor', 'CV + JD — Backend Developer', [...skills], { ...source, sourceKinds: [...source.sourceKinds] });
    expect(first.document.groups.every(({ parentId }) => !parentId)).toBe(true);
    expect(first.document.groups.map(({ title }) => title)).toEqual(['Nền tảng & Ngôn ngữ cốt lõi', 'Kỹ năng cần bổ sung / Tự tìm hiểu']);
    expect(first.document.careerSource).toMatchObject({ version: 2, sourceKinds: ['CV', 'JD'] });
    expect(first.document.privateItems).toEqual([expect.objectContaining({ purpose: 'UNSUPPORTED_SKILL', title: 'NexEdu Fixture Language', description: '' })]);
    const placeholder = first.document.placements.find(({ ref }) => ref.kind === 'PRIVATE')!;
    const edited = await prepareCareerDraft({ dataset }, 'actor', 'Edited title', [...skills], {
      version: 2, sourceKinds: ['CV', 'JD'], removedPlacements: ['canonical.item.sql'], placeholderNotes: { [placeholder.id]: 'Tìm hiểu thêm' },
    });
    expect(edited.document.placements).toEqual([expect.objectContaining({ id: placeholder.id })]);
    expect(edited.document.groups.map(({ title }) => title)).toEqual(['Kỹ năng cần bổ sung / Tự tìm hiểu']);
    expect(edited.notes).toEqual({ [placeholder.id]: 'Tìm hiểu thêm' });
    expect(edited.sourceFingerprint).toBe(first.sourceFingerprint);
    expect(edited.draftFingerprint).not.toBe(first.draftFingerprint);
    await expect(prepareCareerDraft({ dataset }, 'actor', 'Title', [...skills], {
      version: 2, sourceKinds: ['JD'], itemPreferences: { 'skill.fixture': ['item.sql'] },
    })).rejects.toMatchObject({ code: 'SOURCE_CHANGED' });
  });

  it('revalidates normalized scope references and separates exact scoped coverage from missing scope', async () => {
    const sql = { ...item, content: { ...item.content, scope: 'Query performance tuning and indexes' } };
    const source = { dataset: { ...dataset, items: [sql] } };
    const skills = [{ id: 'scope.sql', label: 'SQL', priority: 'MUST' as const }];
    const draft = { version: 2 as const, sourceKinds: ['JD' as const], scopeReferences: { 'scope.sql': [{ terms: ['index', 'tune'], unmapped: false }] } };
    const approved = await prepareCareerDraft(source, 'actor', 'SQL performance', skills, draft);
    expect(approved.skillComposition.outcomes[0]).toMatchObject({ scopeCoverage: 'FULL', itemIds: ['item.sql'] });
    const narrower = { dataset: { ...dataset, items: [{ ...sql, content: { ...sql.content, scope: 'Read and write SQL queries' } }] } };
    await expect(prepareCareerDraft(narrower, 'actor', 'SQL performance', skills, draft)).rejects.toMatchObject({ code: 'SOURCE_CHANGED' });
  });
  it('creates a deterministic complete effective projection while excluding owner metadata', async () => {
    const input = { commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' }] as const };
    const first = await prepareSkillsCreate({ dataset }, input);
    const second = await prepareSkillsCreate({ dataset }, input);
    expect(first.effectiveHash).toBe(second.effectiveHash);
    expect(first.recipeHash).toBe(second.recipeHash);
    expect(first.documentHash).toBeDefined();
    expect(first.initStateHash).toBeDefined();
    expect(first.projection).toMatchObject({ title: 'Lộ trình SQL', status: 'ACTIVE', revision: 1, sourceRoadmapId: null, document: { placements: [{ id: 'canonical.item.sql', origin: { roadmapId: 'roadmap.sql' } }] }, learningState: { selectedChoices: {} } });
    expect(first).not.toHaveProperty('planId');
    expect(first).not.toHaveProperty('createdAt');
    expect((await prepareSkillsCreate({ dataset }, { ...input, title: 'Reviewed SQL' })).effectiveHash).not.toBe(first.effectiveHash);
    const changedSource = { ...dataset, items: [{ ...item, summary: 'Updated public source' }] };
    expect((await prepareSkillsCreate({ dataset: changedSource }, input)).sourceFingerprint).not.toBe(first.sourceFingerprint);
  });

  it('preserves selection order as part of the recipe', async () => {
    const twoItems = { ...dataset, items: [...dataset.items, { ...item, id: 'item.sql-2', title: 'SQL Joins' }], roadmaps: [{ ...dataset.roadmaps[0], id: 'roadmap.sql-2', title: 'SQL Joins', slug: 'sql-joins', placements: [{ ...dataset.roadmaps[0].placements[0], id: 'placement.sql-2', itemId: 'item.sql-2' }] }] };
    const skills = [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' as const }, { id: 'skill.joins', label: 'SQL Joins', priority: 'NICE' as const }];
    const left = await prepareSkillsCreate({ dataset: twoItems }, { commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', skills });
    const right = await prepareSkillsCreate({ dataset: twoItems }, { commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', skills: [...skills].reverse() });
    expect(left.recipeHash).not.toBe(right.recipeHash);
    expect(left.effectiveHash).not.toBe(right.effectiveHash);
  });

  it('does not prepare an effect without any public learning content', async () => {
    await expect(prepareSkillsCreate({ dataset: { id: 'empty', items: [], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] } as any }, {
      commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', skills: [{ id: 'skill.unknown', label: 'Unpublished skill', priority: 'MUST' }],
    })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
  });
});

describe('prepareCareerDraft default group order', () => {
  const react = { ...item, id: 'item.react', title: 'React' };
  const typescript = { ...item, id: 'item.typescript', title: 'TypeScript' };
  const javascript = { ...item, id: 'item.javascript', title: 'JavaScript' };
  const entries = [react, typescript, javascript];
  const source = { dataset: {
    ...dataset,
    items: entries,
    roadmaps: entries.map(({ id, title }) => ({
      ...dataset.roadmaps[0], id: `roadmap.${id}`, slug: id, title,
      placements: [{ ...dataset.roadmaps[0].placements[0], id: `placement.${id}`, itemId: id }],
    })),
  } };
  const draft = { version: 2 as const, sourceKinds: ['JD' as const] };
  const selected = (label: string, priority: 'MUST' | 'NICE' | 'UNSPECIFIED'): CareerSkillSelection => ({
    id: label.toLowerCase(), label, priority,
  });
  const groupTitles = (result: Awaited<ReturnType<typeof prepareCareerDraft>>) => result.document.groups.map(({ title }) => title);

  it('uses category as a stable tie-break for equal-priority default groups', async () => {
    const equalPriority = await prepareCareerDraft(source, 'actor', 'Career', [selected('React', 'MUST'), selected('TypeScript', 'MUST')], draft);
    expect(groupTitles(equalPriority)).toEqual(['Nền tảng & Ngôn ngữ cốt lõi', 'Framework & Phát triển ứng dụng']);
    expect(equalPriority.document.placements.map(({ ref }) => ref.kind === 'CANONICAL' ? ref.itemId : ref.privateItemId))
      .toEqual(['item.react', 'item.typescript']);
  });

  it('puts a MUST framework group before a NICE foundation group', async () => {
    const priorityWinsCategory = await prepareCareerDraft(source, 'actor', 'Career', [selected('TypeScript', 'NICE'), selected('React', 'MUST')], draft);
    expect(groupTitles(priorityWinsCategory)).toEqual(['Framework & Phát triển ứng dụng', 'Nền tảng & Ngôn ngữ cốt lõi']);
  });

  it('orders a group by its highest-priority skill', async () => {
    const mixedPriorityGroup = await prepareCareerDraft(source, 'actor', 'Career', [
      selected('React', 'UNSPECIFIED'), selected('TypeScript', 'NICE'), selected('JavaScript', 'MUST'),
    ], draft);
    expect(groupTitles(mixedPriorityGroup)).toEqual(['Nền tảng & Ngôn ngữ cốt lõi', 'Framework & Phát triển ứng dụng']);
  });

  it('uses AI stage suggestion order when it differs from skill selection order', async () => {
    const aiOrder = await prepareCareerDraft(source, 'actor', 'Career', [selected('React', 'MUST'), selected('TypeScript', 'MUST')], {
      ...draft, stageSuggestions: [
        { title: 'Foundation first', skillLabels: ['TypeScript'] }, { title: 'Framework second', skillLabels: ['React'] },
      ],
    });
    expect(groupTitles(aiOrder)).toEqual(['Foundation first', 'Framework second']);
  });

  it('preserves an explicit section order', async () => {
    const manuallySelected = [selected('TypeScript', 'MUST'), selected('React', 'MUST')];
    const manualBase = await prepareCareerDraft(source, 'actor', 'Career', manuallySelected, draft);
    const manualOrder = await prepareCareerDraft(source, 'actor', 'Career', manuallySelected, {
      ...draft, sectionOrder: [...manualBase.document.groups].reverse().map(({ id }) => id),
    });
    expect(groupTitles(manualOrder)).toEqual(['Framework & Phát triển ứng dụng', 'Nền tảng & Ngôn ngữ cốt lõi']);
  });
});

describe('prepareCareerDraft merged canonical placement importance', () => {
  it('keeps the strongest selected priority when two skills map to one Item in either order', async () => {
    const sharedItem = { ...item, id: 'item.shared', title: 'Shared web technology', aliases: ['React', 'TypeScript'] };
    const routes = [
      ['react', 'React'], ['typescript', 'TypeScript'],
    ].map(([slug, title]) => ({
      ...dataset.roadmaps[0], id: `roadmap.${slug}`, slug, title,
      placements: [{ ...dataset.roadmaps[0].placements[0], id: `placement.${slug}`, itemId: sharedItem.id }],
    }));
    const source = { dataset: { ...dataset, items: [sharedItem], roadmaps: routes } };
    const draft = { version: 2 as const, sourceKinds: ['JD' as const] };
    const niceThenMust = await prepareCareerDraft(source, 'actor', 'Career', [
      { id: 'react', label: 'React', priority: 'NICE' }, { id: 'typescript', label: 'TypeScript', priority: 'MUST' },
    ], draft);
    const mustThenNice = await prepareCareerDraft(source, 'actor', 'Career', [
      { id: 'typescript', label: 'TypeScript', priority: 'MUST' }, { id: 'react', label: 'React', priority: 'NICE' },
    ], draft);

    for (const result of [niceThenMust, mustThenNice]) {
      expect(result.document.placements).toHaveLength(1);
      expect(result.document.placements[0]).toMatchObject({ importance: 'REQUIRED', ref: { kind: 'CANONICAL', itemId: sharedItem.id } });
      expect(result.skillComposition.canonicalItems[0]).toMatchObject({ importance: 'REQUIRED', sourceSkillIds: expect.arrayContaining(['react', 'typescript']) });
      expect(result.skillComposition.canonicalItems[0]?.sourceSkillIds).toHaveLength(2);
    }
  });
});

describe('prepareCareerDraft explicit cross-stack selections', () => {
  it('retains explicitly selected technologies without adding unselected adjacent-stack skills', async () => {
    const labels = ['React', 'Next.js', 'Vue', 'Pinia', 'Node.js', 'FastAPI', 'Angular', 'Docker', 'Ansible', 'Kubernetes'];
    const skills = labels.map((label, index) => ({ id: `skill-${index}`, label, priority: 'MUST' as const }));
    const result = await prepareCareerDraft(catalog(), 'actor', 'Technology selection', skills, { version: 2, sourceKinds: ['JD'] });

    expect(result.document.skillSources!.map(({ label }) => label)).toEqual(labels);
  });
});

describe('appendSkillRoadmapDocument', () => {
  it('appends only missing public placements to a deterministic new group and preserves private roadmap data', async () => {
    const dockerItem = { ...item, id: 'item.docker', title: 'Docker' };
    const dockerDataset = { ...dataset, items: [...dataset.items, dockerItem], roadmaps: [...dataset.roadmaps, {
      ...dataset.roadmaps[0], id: 'roadmap.docker', slug: 'docker', title: 'Docker',
      groups: [{ id: 'group.docker', title: 'Containers', order: 0 }],
      placements: [
        { id: 'placement.sql', itemId: 'item.sql', groupId: 'group.docker', order: 0, importance: 'RECOMMENDED', context: '' },
        { id: 'placement.docker', itemId: 'item.docker', groupId: 'group.docker', order: 1, importance: 'REQUIRED', context: '' },
      ],
    }] };
    const source = await prepareSkillsCreate({ dataset: dockerDataset }, { commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', skills: [
      { id: 'docker', label: 'Docker', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.docker' } },
    ] });
    const privateItemId = '3f83f16e-1b71-4c8e-bc77-27d7fb8f4988';
    const base = {
      planNote: 'keep roadmap note', groups: [{ id: 'existing', title: 'Existing', order: 0 }],
      placements: [
        { id: 'canonical.item.sql', ref: { kind: 'CANONICAL' as const, itemId: 'item.sql' }, groupId: 'existing', order: 0, importance: 'REQUIRED' as const, context: 'Keep SQL' },
        { id: `private.${privateItemId}`, ref: { kind: 'PRIVATE' as const, privateItemId }, groupId: 'existing', order: 1, importance: 'OPTIONAL' as const, context: 'Keep private placement' },
      ],
      relations: [], branches: [], choiceSets: [],
      privateItems: [{ id: privateItemId, title: 'Local project', description: 'Keep private description' }],
      skillSources: [{ id: 'manual', label: 'Manual source', support: 'ITEM_ONLY' as const, itemIds: ['item.sql'] }],
    };

    const appended = appendSkillRoadmapDocument(base, source.projection.document, dockerDataset, 'f159aa8a-56e8-4493-844c-ce4736133e56');
    expect(appended).toMatchObject({
      skippedExistingCount: 1,
      addedItems: [{ itemId: 'item.docker', title: 'Docker', groupTitle: 'Docker' }],
      document: {
        planNote: 'keep roadmap note',
        privateItems: [{ id: privateItemId, title: 'Local project', description: 'Keep private description' }],
        skillSources: [{ id: 'manual', label: 'Manual source', support: 'ITEM_ONLY', itemIds: ['item.sql'] }],
      },
    });
    expect(appended.document.placements.map((placement) => placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : placement.ref.privateItemId))
      .toEqual(['item.sql', privateItemId, 'item.docker']);
    expect(appended.document.groups[1]).toMatchObject({ id: 'append.f159aa8a-56e8-4493-844c-ce4736133e56.0', title: 'Docker', order: 1 });
    expect(appendSkillRoadmapDocument(base, source.projection.document, dockerDataset, 'f159aa8a-56e8-4493-844c-ce4736133e56').document)
      .toEqual(appended.document);
  });
});

describe('projectAgentRoadmapDetail', () => {
  it('allows only public canonical structure across the owner boundary', () => {
    const dockerItem = { ...item, id: 'item.docker', title: 'Docker', summary: 'Container fundamentals' };
    const publicDataset = { ...dataset, items: [item, dockerItem], roadmaps: [
      { ...dataset.roadmaps[0], placements: [{ id: 'catalog.sql', itemId: 'item.sql', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }] },
      { ...dataset.roadmaps[0], id: 'roadmap.docker', title: 'Docker', placements: [{ id: 'catalog.docker', itemId: 'item.docker', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }] },
    ] };
    const privateItemId = '3f83f16e-1b71-4c8e-bc77-27d7fb8f4988';
    const plan = {
      id: '528253b1-4717-4ff3-b460-bf21c3f58a22', title: 'My Roadmap', status: 'ACTIVE', revision: 4,
      document: {
        planNote: 'private roadmap note', groups: [
          { id: 'local-group', title: 'Backend basics', order: 0 },
          { id: 'empty-private-group', title: 'Do not share', order: 1 },
        ],
        placements: [
          { id: 'local-placement-sql', ref: { kind: 'CANONICAL', itemId: 'item.sql' }, groupId: 'local-group', order: 0, importance: 'REQUIRED', context: 'private placement note' },
          { id: `local-placement-${privateItemId}`, ref: { kind: 'PRIVATE', privateItemId }, groupId: 'local-group', order: 1, importance: 'OPTIONAL', context: 'private placement note' },
          { id: 'local-placement-docker', ref: { kind: 'CANONICAL', itemId: 'item.docker' }, groupId: 'local-group', order: 2, importance: 'REQUIRED', context: 'private placement note' },
        ],
        relations: [
          { id: 'local-relation-safe', type: 'PREREQUISITE', fromPlacementId: 'local-placement-sql', toPlacementId: 'local-placement-docker', reason: 'private relationship note' },
          { id: 'local-relation-private', type: 'PREREQUISITE', fromPlacementId: `local-placement-${privateItemId}`, toPlacementId: 'local-placement-docker', reason: 'private relationship note' },
        ],
        branches: [], choiceSets: [], privateItems: [{ id: privateItemId, title: 'Private project', description: 'private description', link: { kind: 'EXTERNAL', url: 'https://private.example' } }],
        resourceSelections: [{ id: 'local-selection', placementId: 'local-placement-docker', resourceId: 'private-resource' }],
        skillSources: [{ id: 'private-source', label: 'private source label', itemIds: ['item.sql'] }],
      },
    };

    const projection = projectAgentRoadmapDetail(plan as any, { dataset: publicDataset } as any);
    expect(projection).toEqual({
      id: plan.id, title: plan.title, status: plan.status, revision: plan.revision,
      groups: [{ title: 'Backend basics', order: 0 }],
      items: [
        { itemId: 'item.sql', title: 'SQL', summary: '', groupTitle: 'Backend basics', order: 0, prerequisites: [] },
        { itemId: 'item.docker', title: 'Docker', summary: 'Container fundamentals', groupTitle: 'Backend basics', order: 2,
          prerequisites: [{ itemId: 'item.sql', title: 'SQL' }] },
      ],
    });
    for (const secret of [privateItemId, 'private placement note', 'private relationship note', 'private description', 'private.example', 'private-resource', 'private source label', 'local-placement-sql']) {
      expect(JSON.stringify(projection)).not.toContain(secret);
    }
  });

  it('counts unique canonical Items that are currently public and ignores private or unavailable placements', () => {
    const publicDataset = { ...dataset, roadmaps: [{ ...dataset.roadmaps[0], placements: [{ id: 'public.sql', itemId: 'item.sql', groupId: 'g', order: 0 }] }] };
    const document = { placements: [
      { ref: { kind: 'CANONICAL', itemId: 'item.sql' } },
      { ref: { kind: 'CANONICAL', itemId: 'item.sql' } },
      { ref: { kind: 'CANONICAL', itemId: 'item.private-unavailable' } },
      { ref: { kind: 'PRIVATE', privateItemId: '3f83f16e-1b71-4c8e-bc77-27d7fb8f4988' } },
    ] };
    expect(countPublicCanonicalItems(document as any, { dataset: publicDataset } as any)).toBe(1);
  });
});

const catalog = (): RoadmapCatalogSnapshot => ({ dataset: JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8')) as RoadmapDataset });
const skill: CareerSkillSelection = { id: 'sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } };
const commandId = '528253b1-4717-4ff3-b460-bf21c3f58a22';

describe('native Skills create Item pruning', () => {
  it('binds sorted exclusions into the recipe and preview while preserving remaining Items', async () => {
    const source = catalog();
    const prepared = await prepareSkillsCreate(source, { commandId, skills: [skill], excludedCanonicalItemIds: ['sql-query-plans', 'sql-query-plans'] });

    expect(prepared.recipe.excludedCanonicalItemIds).toEqual(['sql-query-plans']);
    expect(prepared.projection.document.placements.map(row => row.ref.kind === 'CANONICAL' ? row.ref.itemId : '')).not.toContain('sql-query-plans');
    expect(prepared.impacts[0]?.itemIds).not.toContain('sql-query-plans');
    expect(prepared.pruning).toEqual({ removedItems: [{ itemId: 'sql-query-plans', title: source.dataset.items.find(row => row.id === 'sql-query-plans')!.title,
      reason: 'EXCLUDED_BY_REQUEST' }] });
  });

  it('preserves legacy recipe and hash semantics when the exclusion list is empty', async () => {
    const source = catalog();
    const legacy = await prepareSkillsCreate(source, { commandId, skills: [skill] });
    const empty = await prepareSkillsCreate(source, { commandId, skills: [skill], excludedCanonicalItemIds: [] });

    expect(empty.recipe).not.toHaveProperty('excludedCanonicalItemIds');
    expect(empty.recipeHash).toBe(legacy.recipeHash);
    expect(empty.effectiveHash).toBe(legacy.effectiveHash);
  });

  it('rejects exclusions outside the selected source and never removes a Skill’s last Item', async () => {
    const source = catalog();
    await expect(prepareSkillsCreate(source, { commandId, skills: [skill], excludedCanonicalItemIds: ['docker'] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(prepareSkillsCreate(source, { commandId, skills: [skill], excludedCanonicalItemIds: source.dataset.roadmaps.find(row => row.id === 'roadmap.sql')!.placements.map(row => row.itemId) }))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('keeps prerequisite closure when pruning a source Item', async () => {
    const source = catalog();
    const roadmap = source.dataset.roadmaps.find(row => row.id === 'roadmap.sql')!;
    const relation = roadmap.relations.find(row => row.type === 'PREREQUISITE')!;
    const prerequisite = roadmap.placements.find(row => row.id === relation.fromPlacementId)!.itemId;

    await expect(prepareSkillsCreate(source, { commandId, skills: [skill], excludedCanonicalItemIds: [prerequisite] }))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});
