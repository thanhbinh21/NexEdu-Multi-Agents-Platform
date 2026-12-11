import { describe, expect, it } from 'vitest';
import { publicRoadmapDataset, type Roadmap, type RoadmapDataset, type RoadmapPlacement } from '@lms/types';
import { ROADMAP_DATASET } from '../../../../../../data/canonical/dataset';
import { isWordMatch, parseRoadmapSort, ROADMAP_DOMAINS, searchRoadmaps } from './roadmap-discovery';

const BASE_DATASET = publicRoadmapDataset(ROADMAP_DATASET);
const TEMPLATE_ROADMAP = BASE_DATASET.roadmaps[0]!;
const TEMPLATE_PLACEMENT = TEMPLATE_ROADMAP.placements[0]!;

function makeRoadmap(overrides: Partial<Roadmap> & Pick<Roadmap, 'id' | 'slug' | 'title'>): Roadmap {
  return {
    ...TEMPLATE_ROADMAP,
    kind: 'SKILL_BASED',
    status: 'SUPPORTED',
    description: 'Mô tả lộ trình',
    branches: [],
    choiceSets: [],
    placements: [],
    ...overrides,
  };
}

function makePlacement(id: string, itemId: string): RoadmapPlacement {
  return { ...TEMPLATE_PLACEMENT, id, itemId, order: 1 };
}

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

  it('parses sort safely and sorts by topic count without mutating input dataset', () => {
    expect(parseRoadmapSort(undefined)).toBe('recommended');
    expect(parseRoadmapSort('invalid')).toBe('recommended');
    expect(parseRoadmapSort('topics_desc')).toBe('topics_desc');
    expect(parseRoadmapSort('topics_asc')).toBe('topics_asc');

    const zeroTopics = makeRoadmap({
      id: 'roadmap.zero',
      slug: 'zero',
      title: 'Alpha Zero',
      status: 'SUPPORTED',
      placements: [],
    });
    const twoTopicsA = makeRoadmap({
      id: 'roadmap.two-b',
      slug: 'two-b',
      title: 'Beta Two',
      status: 'PREVIEW',
      placements: [makePlacement('p1', 'i1'), makePlacement('p2', 'i2')],
    });
    const twoTopicsB = makeRoadmap({
      id: 'roadmap.two-a',
      slug: 'two-a',
      title: 'An Two',
      status: 'PREVIEW',
      placements: [makePlacement('p3', 'i1'), makePlacement('p4', 'i2')],
    });
    const fiveTopics = makeRoadmap({
      id: 'roadmap.five',
      slug: 'five',
      title: 'Gamma Five',
      status: 'PREVIEW',
      placements: [
        makePlacement('p5', 'i1'),
        makePlacement('p6', 'i2'),
        makePlacement('p7', 'i3'),
        makePlacement('p8', 'i4'),
        makePlacement('p9', 'i5'),
      ],
    });
    const fixture: RoadmapDataset = {
      ...dataset,
      roadmaps: [zeroTopics, twoTopicsA, fiveTopics, twoTopicsB],
      items: [],
    };
    const originalOrder = fixture.roadmaps.map((r) => r.id);

    expect(searchRoadmaps(fixture, '').roadmaps.map((r) => r.id)).toEqual([
      'roadmap.zero',
      'roadmap.two-a',
      'roadmap.two-b',
      'roadmap.five',
    ]);
    expect(searchRoadmaps(fixture, '', undefined, undefined, 'topics_desc').roadmaps.map((r) => r.id)).toEqual([
      'roadmap.five',
      'roadmap.two-a',
      'roadmap.two-b',
      'roadmap.zero',
    ]);
    expect(searchRoadmaps(fixture, '', undefined, undefined, 'topics_asc').roadmaps.map((r) => r.id)).toEqual([
      'roadmap.zero',
      'roadmap.two-a',
      'roadmap.two-b',
      'roadmap.five',
    ]);
    expect(fixture.roadmaps.map((r) => r.id)).toEqual(originalOrder);
  });
});
