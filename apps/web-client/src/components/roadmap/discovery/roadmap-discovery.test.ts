import { describe, expect, it } from 'vitest';
import { publicRoadmapDataset } from '@lms/types';
import { ROADMAP_DATASET } from '../../../../../../data/canonical/dataset';
import { isWordMatch, ROADMAP_DOMAINS, searchRoadmaps } from './roadmap-discovery';

describe('public roadmap discovery', () => {
  const dataset = publicRoadmapDataset(ROADMAP_DATASET);
  it('finds canonical Item aliases without requiring a Role', () => {
    const item = { ...dataset.items.find(item => item.id === 'java-fundamentals')!, aliases: ['development alias tiếng Việt'] };
    const fixture = { ...dataset, items: [item, ...dataset.items.filter(existing => existing.id !== item.id)] };
    const result = searchRoadmaps(fixture, item.aliases[0]);
    expect(searchRoadmaps(fixture, 'development alias tiếng Việt', 'SKILL_BASED').items.some(match => match.item.id === item.id)).toBe(true);
    expect(result.items.map(match => match.item.id)).toContain(item.id);
    expect(result.items.every(match => dataset.roadmaps.some(roadmap => roadmap.slug === match.slug && roadmap.placements.some(p => p.itemId === match.item.id)))).toBe(true);
  });
  it('normalizes Vietnamese accents, whitespace and case deterministically', () => {
    expect(searchRoadmaps(dataset, '  NỀN TẢNG  ').items.map(m => m.item.id)).toEqual(searchRoadmaps(dataset, 'nen tang').items.map(m => m.item.id));
    expect(searchRoadmaps(dataset, 'sql', 'SKILL_BASED').roadmaps.map(r => r.slug)).toContain('sql');
    expect(searchRoadmaps(dataset, 'sql', 'SKILL_BASED').roadmaps.every(r => r.kind === 'SKILL_BASED')).toBe(true);
  });

  it('classifies every canonical roadmap and lets current technologies be found inside their domains', () => {
    const domainSlugs = new Set(ROADMAP_DOMAINS.flatMap(domain => domain.slugs));
    expect(ROADMAP_DATASET.roadmaps.every(roadmap => domainSlugs.has(roadmap.slug))).toBe(true);

    for (const [query, domain, slug] of [
      ['redis', 'backend', 'redis'],
      ['ansible', 'devops', 'ansible'],
      ['postgresql', 'backend', 'postgresql'],
      ['graphql', 'backend', 'graphql'],
    ]) {
      expect(searchRoadmaps(dataset, query, 'SKILL_BASED', domain).roadmaps.map(roadmap => roadmap.slug)).toContain(slug);
    }
  });

  it('keeps alias matching and short-token boundaries when a domain is selected', () => {
    const item = { ...dataset.items.find(item => item.id === 'java-fundamentals')!, aliases: ['development alias tiếng Việt'] };
    const fixture = { ...dataset, items: [item, ...dataset.items.filter(existing => existing.id !== item.id)] };

    expect(searchRoadmaps(fixture, item.aliases[0], 'SKILL_BASED', 'backend').items.map(match => match.item.id)).toContain(item.id);
    expect(isWordMatch('JavaScript', 'java')).toBe(false);
  });
});
