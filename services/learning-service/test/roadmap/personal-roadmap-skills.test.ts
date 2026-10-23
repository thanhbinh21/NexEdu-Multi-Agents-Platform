import { describe, expect, it } from 'vitest';
import { prepareSkillsCreate } from '../../src/roadmap/personal-roadmap-skills.js';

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
