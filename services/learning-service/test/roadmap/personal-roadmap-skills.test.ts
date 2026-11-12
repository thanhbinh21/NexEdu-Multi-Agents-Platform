import { describe, expect, it } from 'vitest';
import { appendSkillRoadmapDocument, prepareSkillsCreate } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-skills.js';
import { countPublicCanonicalItems, projectAgentRoadmapDetail } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';

const item = { id: 'item.sql', title: 'SQL', aliases: [], tags: [], summary: '', content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } };
const dataset: any = { id: 'catalog', items: [item], sources: [], resources: [], itemResourceMappings: [], roadmaps: [{
  id: 'roadmap.sql', slug: 'sql', title: 'SQL', description: '', kind: 'SKILL_BASED', status: 'PREVIEW',
  scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [{ id: 'group.sql', title: 'Core', order: 0 }],
  branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.sql', itemId: 'item.sql', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }],
}] };

describe('prepareSkillsCreate', () => {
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
