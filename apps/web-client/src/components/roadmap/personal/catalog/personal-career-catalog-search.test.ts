import { describe, expect, it } from 'vitest';
import type { RoadmapDataset } from '@lms/types';
import { searchCareerCatalog } from './personal-career-catalog-search';

const dataset = {
  id: 'catalog',
  items: [
    { id: 'item.sql', title: 'SQL', aliases: ['Structured Query Language'], summary: 'Queries', tags: [], content: {}, provenance: {} },
    { id: 'item.sql.advanced', title: 'SQL nâng cao', aliases: [], summary: 'CTE', tags: [], content: {}, provenance: {} },
    { id: 'item.kubernetes', title: 'Kubernetes', aliases: ['K8s'], summary: 'Container orchestration', tags: [], content: {}, provenance: {} },
  ],
  roadmaps: [
    {
      id: 'roadmap.sql', slug: 'sql', kind: 'SKILL_BASED', title: 'SQL', description: 'Cơ sở dữ liệu quan hệ', status: 'PREVIEW',
      scope: { audience: '', inScope: [], outOfScope: ['SQL', 'PostgreSQL'], entryAssumptions: [], outcomes: [] }, groups: [], choiceSets: [], branches: [],
      placements: [
        { id: 'sql-1', itemId: 'item.sql', groupId: 'g', order: 1, importance: 'REQUIRED', context: '' },
        { id: 'sql-2', itemId: 'item.sql.advanced', groupId: 'g', order: 2, importance: 'RECOMMENDED', context: '' },
      ],
      relations: [], links: [], coverageManifest: {},
    },
    {
      id: 'roadmap.backend', slug: 'backend', kind: 'ROLE_BASED', title: 'Backend Developer', description: 'Uses SQL', status: 'PREVIEW',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], choiceSets: [], branches: [], placements: [],
      relations: [], links: [], coverageManifest: {},
    },
    {
      id: 'roadmap.unrelated', slug: 'unrelated', kind: 'SKILL_BASED', title: 'Unrelated skill', description: '', status: 'PREVIEW',
      scope: { audience: '', inScope: [], outOfScope: ['SQL'], entryAssumptions: [], outcomes: [] }, groups: [], choiceSets: [], branches: [], placements: [],
      relations: [], links: [], coverageManifest: {},
    },
    {
      id: 'roadmap.backend-sql', slug: 'backend-sql', kind: 'SKILL_BASED', title: 'Backend SQL patterns', description: 'Advanced SQL practices', status: 'PREVIEW',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], choiceSets: [], branches: [], placements: [],
      relations: [], links: [], coverageManifest: {},
    },
  ],
  sources: [], resources: [], itemResourceMappings: [],
} as unknown as RoadmapDataset;

describe('manual career catalog search', () => {
  it('prefers the complete Skill-based Roadmap over same-name Items', () => {
    expect(searchCareerCatalog(dataset, 'sql').slice(0, 1)).toEqual([
      { kind: 'ROADMAP', id: 'roadmap.sql', label: 'SQL', itemCount: 2, detail: 'Lộ trình kỹ năng · 2 chủ đề NexEdu' },
    ]);
  });

  it('uses registry aliases and title relevance before descriptive metadata', () => {
    expect(searchCareerCatalog(dataset, 'K8s')[0]).toMatchObject({ kind: 'ITEM', id: 'item.kubernetes' });
    expect(searchCareerCatalog(dataset, 'sql').map(({ id }) => id).indexOf('roadmap.sql'))
      .toBeLessThan(searchCareerCatalog(dataset, 'sql').map(({ id }) => id).indexOf('roadmap.backend-sql'));
  });

  it('offers an Item-only result when no matching Skill-based Roadmap exists', () => {
    expect(searchCareerCatalog(dataset, 'K8s')).toContainEqual({
      kind: 'ITEM', id: 'item.kubernetes', label: 'Kubernetes', itemCount: 1,
      detail: 'Chủ đề NexEdu · phạm vi sẽ được xác nhận ở bản xem trước',
    });
  });

  it('does not offer Role-based Roadmaps or match out-of-scope text', () => {
    expect(searchCareerCatalog(dataset, 'Developer')).toEqual([]);
    expect(searchCareerCatalog(dataset, 'sql').map(({ id }) => id)).not.toContain('roadmap.unrelated');
    expect(searchCareerCatalog(dataset, '   ')).toEqual([]);
  });
});
