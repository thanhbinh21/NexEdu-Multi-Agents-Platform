import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildCareerSkillComposition,
  isCareerSkillSelections,
  type CareerSkillSelection,
} from '../src/career-skill-composition.js';
import type { RoadmapDataset } from '../src/roadmap.js';
import { personalRoadmapProgressSummary } from '../src/personal-roadmap.js';

function catalog(): RoadmapDataset {
  return JSON.parse(readFileSync(new URL('../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8')) as RoadmapDataset;
}

function reverseObjectKeyOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseObjectKeyOrder);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reverseObjectKeyOrder(child)]));
}

const selection = (id: string, label: string, catalogRef?: CareerSkillSelection['catalogRef'], priority: CareerSkillSelection['priority'] = 'MUST'): CareerSkillSelection => ({
  id, label, priority, ...(catalogRef ? { catalogRef } : {}),
});

describe('career skill composition', () => {
  it('upgrades a catalog Item choice to the whole corresponding Skill Roadmap when one exists', async () => {
    const result = await buildCareerSkillComposition(catalog(), [selection('manual-sql', 'SQL', { kind: 'ITEM', id: 'sql' })]);
    expect(result.outcomes[0]).toMatchObject({ status: 'FULL_ROADMAP', roadmapId: 'roadmap.sql' });
    expect(result.outcomes[0]?.itemIds).toHaveLength(8);
  });
  it('gives a selected CV or manual skill a completable learning path without a JD priority', async () => {
    const composition = await buildCareerSkillComposition(catalog(), [selection('cv-sql', 'SQL', undefined, 'UNSPECIFIED')]);
    const document = { planNote: '', groups: composition.groups.map((group, order) => ({ id: group.id, title: group.title, order })),
      placements: composition.canonicalItems.map((item, order) => ({ id: `canonical.${item.itemId}`, ref: { kind: 'CANONICAL' as const, itemId: item.itemId },
        groupId: item.groupId, order, importance: item.importance, context: '' })), relations: [], branches: [], choiceSets: [], privateItems: [] };
    const statuses = Object.fromEntries(document.placements.map(placement => [placement.id, 'COMPLETED' as const]));
    expect(personalRoadmapProgressSummary(document, { selectedChoices: {}, skippedPlacementIds: [], statuses }).percent).toBe(100);
  });
  it('includes every public canonical Item from each selected whole Skill-based Roadmap', async () => {
    const result = await buildCareerSkillComposition(catalog(), [
      selection('sql', 'SQL'), selection('typescript', 'TypeScript', undefined, 'UNSPECIFIED'),
      selection('docker', 'Docker', undefined, 'NICE'), selection('git', 'Git'),
    ]);

    expect(result.outcomes.map(({ status }) => status)).toEqual(['FULL_ROADMAP', 'FULL_ROADMAP', 'FULL_ROADMAP', 'FULL_ROADMAP']);
    expect(result.outcomes[0]?.itemIds).toEqual([
      'data-modeling-fundamentals', 'sql', 'sql-views-constraints-triggers', 'sql-schema-evolution',
      'sql-advanced-queries', 'sql-safe-queries', 'sql-transactions', 'sql-query-plans',
    ]);
    expect(result.outcomes[1]?.itemIds).toEqual([
      'javascript-fundamentals', 'js-scope-closures-oop', 'typescript-fundamentals',
      'ts-type-system-generics', 'ts-tsconfig-zod-boundaries',
      'nodejs-backend-fundamentals', 'frontend-state-security-build', 'software-testing',
    ]);
    expect(result.outcomes[2]?.itemIds).toEqual([
      'linux-fundamentals', 'docker', 'docker-multistage-buildkit',
      'docker-networking-volumes', 'docker-compose-orchestration', 'docker-security-best-practices',
    ]);
    expect(result.outcomes[3]?.roadmapId).toBe('roadmap.git-github');
    expect(result.outcomes[3]?.itemIds).toEqual([
      'git-collaboration', 'git-branching-strategies', 'git-recovery',
      'git-github-workflow', 'git-repository-hygiene',
    ]);
    expect(result.canonicalItems.map(({ itemId }) => itemId)).toHaveLength(27);
    expect(result.canonicalItems.filter(({ itemId }) => result.outcomes[0]!.itemIds.includes(itemId)).every(({ importance }) => importance === 'REQUIRED')).toBe(true);
    expect(result.canonicalItems.filter(({ itemId }) => result.outcomes[1]!.itemIds.includes(itemId)).every(({ importance }) => importance === 'REQUIRED')).toBe(true);
    expect(result.canonicalItems.filter(({ itemId }) => result.outcomes[2]!.itemIds.includes(itemId)).every(({ importance }) => importance === 'OPTIONAL')).toBe(true);
  });

  it('maps a scoped SQL label through the existing skill registry to the complete SQL roadmap', async () => {
    const result = await buildCareerSkillComposition(catalog(), [selection('sql-advanced', 'SQL náng cao')]);

    expect(result.outcomes[0]).toMatchObject({ status: 'FULL_ROADMAP', roadmapId: 'roadmap.sql' });
    expect(result.outcomes[0]?.itemIds).toHaveLength(8);
  });

  it.each([
    ['K8s', 'roadmap.kubernetes'], ['Nest.js', 'roadmap.nestjs'], ['Postgres', 'roadmap.postgresql'],
    ['Git', 'roadmap.git-github'], ['Kafka', 'roadmap.apache-kafka'], ['Node.js', 'roadmap.nodejs'],
  ])('maps the existing registry alias %s to every Item in %s', async (label, roadmapId) => {
    const dataset = catalog();
    const result = await buildCareerSkillComposition(dataset, [selection('alias-skill', label)]);
    expect(result.outcomes[0]).toMatchObject({ status: 'FULL_ROADMAP', roadmapId });
    expect(new Set(result.outcomes[0]!.itemIds)).toEqual(new Set(dataset.roadmaps.find(roadmap => roadmap.id === roadmapId)!.placements.map(p => p.itemId)));
  });

  it('deduplicates shared canonical Items and retains every selected skill as provenance', async () => {
    const result = await buildCareerSkillComposition(catalog(), [selection('sql', 'SQL'), selection('mysql', 'MySQL', undefined, 'NICE')]);
    const shared = result.canonicalItems.find(({ itemId }) => itemId === 'sql');

    expect(result.canonicalItems.filter(({ itemId }) => itemId === 'sql')).toHaveLength(1);
    expect(shared?.sourceSkillIds).toEqual(['mysql', 'sql']);
    expect(shared?.sourceRoadmapIds).toEqual(['roadmap.mysql', 'roadmap.sql']);
    expect(shared?.importance).toBe('REQUIRED');
    expect(result.outcomes.map(({ itemIds }) => itemIds.includes('sql'))).toEqual([true, true]);
  });

  it('reports item-only coverage truthfully and does not create items for unsupported skills', async () => {
    const source = catalog();
    const dataset: RoadmapDataset = {
      ...source,
      roadmaps: source.roadmaps.filter(({ id }) => id !== 'roadmap.sql'),
    };
    const result = await buildCareerSkillComposition(dataset, [
      selection('known', 'SQL'), selection('unknown', 'Made-up skill'),
    ]);

    expect(result.outcomes.map(({ status }) => status)).toEqual(['ITEM_ONLY', 'UNSUPPORTED']);
    expect(result.outcomes[0]?.itemIds).toEqual(['sql']);
    expect(result.outcomes[1]?.itemIds).toEqual([]);
    expect(result.canonicalItems.map(({ itemId }) => itemId)).toEqual(['sql']);
  });

  it('recognizes a public Item available only through a Role-based Roadmap as item-only', async () => {
    const source = catalog();
    const role = source.roadmaps.find(({ kind, status }) => kind === 'ROLE_BASED' && ['PREVIEW', 'SUPPORTED'].includes(status))!;
    const item = { ...source.items[0]!, id: 'role-only-item', title: 'Unique role knowledge' };
    const dataset: RoadmapDataset = {
      id: 'role-only', items: [item], sources: [], resources: [], itemResourceMappings: [],
      roadmaps: [{ ...role, id: 'role.only', kind: 'ROLE_BASED', choiceSets: [], branches: [], relations: [],
        placements: [{ ...role.placements.find(({ branchId }) => !branchId)!, id: 'role.only.p1', itemId: item.id }] }],
    };
    const result = await buildCareerSkillComposition(dataset, [selection('role-only', item.title)]);

    expect(result.outcomes[0]).toMatchObject({ status: 'ITEM_ONLY', itemIds: [item.id] });
    expect(result.groups).toMatchObject([{ title: item.title }]);
  });

  it('marks duplicate exact Skill-roadmap matches ambiguous instead of choosing one', async () => {
    const source = catalog();
    const sqlRoadmap = source.roadmaps.find(({ id }) => id === 'roadmap.sql')!;
    const result = await buildCareerSkillComposition({
      ...source,
      roadmaps: [...source.roadmaps, { ...sqlRoadmap, id: 'roadmap.sql-copy', slug: 'sql-copy' }],
    }, [selection('sql', 'SQL')]);

    expect(result.outcomes[0]).toMatchObject({ status: 'AMBIGUOUS', itemIds: [] });
    expect(result.canonicalItems).toEqual([]);
  });

  it('prefers an exact Skill-roadmap title over a registry alias match', async () => {
    const source = catalog();
    const react = source.roadmaps.find(({ id }) => id === 'roadmap.react')!;
    const result = await buildCareerSkillComposition({
      ...source, roadmaps: [...source.roadmaps, { ...react, id: 'roadmap.react-native', slug: 'react-native', title: 'React Native' }],
    }, [selection('react', 'React')]);

    expect(result.outcomes[0]).toMatchObject({ status: 'FULL_ROADMAP', roadmapId: 'roadmap.react' });
  });

  it('rejects a catalog reference that claims a different skill or a non-skill roadmap', async () => {
    const source = catalog();

    await expect(buildCareerSkillComposition(source, [selection('sql', 'Docker', { kind: 'ROADMAP', id: 'roadmap.sql' })]))
      .rejects.toThrow('does not match');
    await expect(buildCareerSkillComposition(source, [selection('backend', 'Backend Developer', { kind: 'ROADMAP', id: 'roadmap.backend' })]))
      .rejects.toThrow('not public');
  });

  it('includes each public Skill-based roadmap placement and deduplicates shared Items across the catalog', async () => {
    const source = catalog();
    const publicSkills = source.roadmaps.filter(({ kind, status }) => kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(status));
    const selections = publicSkills.map((roadmap) => selection(`select-${roadmap.id.replaceAll('.', '-')}`, roadmap.title,
      { kind: 'ROADMAP', id: roadmap.id }));
    const expectedItemIds = new Set(publicSkills.flatMap((roadmap) => {
      const branches = new Set(roadmap.branches.filter(({ status }) => ['PREVIEW', 'SUPPORTED'].includes(status)).map(({ id }) => id));
      return roadmap.placements.filter(({ branchId }) => !branchId || branches.has(branchId)).map(({ itemId }) => itemId);
    }));
    const result = await buildCareerSkillComposition(source, selections);

    expect(publicSkills).toHaveLength(45);
    expect(result.groups).toHaveLength(publicSkills.length);
    expect(result.groups.length).toBeLessThanOrEqual(100);
    expect(result.canonicalItems.length).toBeLessThanOrEqual(500);
    expect(new Set(result.canonicalItems.map(({ itemId }) => itemId))).toEqual(expectedItemIds);
    expect(result.canonicalItems).toHaveLength(expectedItemIds.size);
    expect(result.outcomes.every(({ status }) => status === 'FULL_ROADMAP')).toBe(true);
  });

  it('only accepts explicit public catalog references and rejects malformed or duplicate selections', () => {
    expect(isCareerSkillSelections([
      selection('manual-sql', 'SQL', { kind: 'ROADMAP', id: 'roadmap.sql' }),
      selection('manual-item', 'PostgreSQL', { kind: 'ITEM', id: 'postgresql' }),
    ])).toBe(true);
    expect(isCareerSkillSelections([
      selection('manual-sql', 'SQL', { kind: 'ROADMAP', id: 'roadmap.sql' }),
      selection('manual-sql', 'SQL'),
    ])).toBe(false);
    expect(isCareerSkillSelections([{ id: '__proto__', label: 'SQL', priority: 'MUST' }])).toBe(false);
    expect(isCareerSkillSelections([{ id: 'free-text', label: 'x\u0000y', priority: 'MUST' }])).toBe(false);
    expect(isCareerSkillSelections([{ id: 'free-text', label: 'SQL', priority: 'MUST', fabricatedItemId: 'fake' }])).toBe(false);
    expect(isCareerSkillSelections(Array.from({ length: 101 }, (_, index) => selection(`skill-${index}`, 'SQL')))).toBe(false);
  });

  it('revalidates catalog content and resources with a deterministic composition fingerprint', async () => {
    const source = catalog();
    const selections = [selection('sql', 'SQL')];
    const before = await buildCareerSkillComposition(source, selections);
    const stable = await buildCareerSkillComposition(source, selections);
    const reordered = await buildCareerSkillComposition(reverseObjectKeyOrder(source) as RoadmapDataset, [
      { priority: 'MUST', label: 'SQL', id: 'sql' },
    ]);
    const changedItem = structuredClone(source);
    changedItem.items.find(({ id }) => id === 'sql')!.content.scope += ' updated';
    const changed = await buildCareerSkillComposition(changedItem, selections);
    const changedResource = structuredClone(source);
    changedResource.resources.find(({ id }) => id === 'resource.postgresql.18.tutorial')!.title += ' updated';
    const changedResources = await buildCareerSkillComposition(changedResource, selections);

    expect(before.fingerprint).toBe(stable.fingerprint);
    expect(reordered.fingerprint).toBe(before.fingerprint);
    expect(changed.fingerprint).not.toBe(before.fingerprint);
    expect(changedResources.fingerprint).not.toBe(before.fingerprint);
  });
});
