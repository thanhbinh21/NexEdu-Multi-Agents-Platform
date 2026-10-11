import { describe, expect, it } from 'vitest';
import { publicRoadmapDataset } from '@lms/types';
import { ROADMAP_DATASET } from '../../../../../scripts/roadmap-centric/dataset';
import { searchRoadmaps } from './roadmap-discovery';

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
});
