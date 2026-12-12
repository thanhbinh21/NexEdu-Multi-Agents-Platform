import { describe, expect, it } from 'vitest';
import { searchCareerCatalog } from '../src/career-catalog-search.js';
import type { RoadmapDataset } from '../src/roadmap.js';

const dataset = {
  id: 'catalog', items: [
    { id: 'item.sql', title: 'SQL', aliases: [], tags: [], summary: '', content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } },
    { id: 'item.sql-other', title: 'SQL Indexes', aliases: [], tags: [], summary: '', content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } },
    { id: 'item.kubernetes', title: 'Kubernetes', aliases: ['K8s'], tags: [], summary: '', content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } },
  ], roadmaps: [
    { id: 'roadmap.sql', slug: 'sql', title: 'SQL', description: '', kind: 'SKILL_BASED', status: 'PREVIEW', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.sql', itemId: 'item.sql', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }] },
    { id: 'roadmap.sql-role', slug: 'sql-backend', title: 'SQL Backend Engineer', description: '', kind: 'ROLE_BASED', status: 'SUPPORTED', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.sql-role', itemId: 'item.sql', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }] },
  ], sources: [], resources: [], itemResourceMappings: [],
} as unknown as RoadmapDataset;

describe('shared career catalog search', () => {
  it('filters to allowed roadmaps before ranking and result cap', () => {
    expect(searchCareerCatalog(dataset, 'sql', 1, { roadmapIds: ['roadmap.sql'], includeItems: false }))
      .toEqual([{ kind: 'ROADMAP', id: 'roadmap.sql', label: 'SQL', itemCount: 1, detail: expect.any(String) }]);
  });

  it('keeps original three-argument behavior including item results', () => {
    expect(searchCareerCatalog(dataset, 'K8s').some(result => result.kind === 'ITEM')).toBe(true);
  });

  it('keeps topic matches alongside strong roadmap matches when requested', () => {
    expect(searchCareerCatalog(dataset, 'sql', 8, { roadmapKinds: ['ROLE_BASED', 'SKILL_BASED'], includeItems: true })
      .map(({ kind, id }) => [kind, id])).toEqual([
      ['ROADMAP', 'roadmap.sql'],
      ['ITEM', 'item.sql'],
      ['ROADMAP', 'roadmap.sql-role'],
      ['ITEM', 'item.sql-other'],
    ]);
  });

  it('defaults roadmap search to Skill and labels explicitly requested Role results', () => {
    expect(searchCareerCatalog(dataset, 'sql', 8, { includeItems: false }).map(({ id }) => id)).toEqual(['roadmap.sql']);
    expect(searchCareerCatalog(dataset, 'sql', 8, { roadmapKinds: ['ROLE_BASED'], includeItems: false })).toEqual([
      { kind: 'ROADMAP', id: 'roadmap.sql-role', label: 'SQL Backend Engineer', itemCount: 1,
        detail: 'Lộ trình nghề nghiệp · 1 chủ đề NexEdu' },
    ]);
  });
});
