import { describe, expect, it } from 'vitest';
import { ROADMAP_DATASET } from '../../data/canonical/dataset.js';
import {
  assertProductionTarget,
  classifyCatalogState,
  datasetHash,
  flattenPersonalDocument,
  resolveRoadmapTarget,
} from '../../scripts/roadmap-centric/migration-helpers.js';

const frontendDocument = () => ({
  branches: [
    { id: 'frontend.react', title: 'React' },
    { id: 'frontend.vue', title: 'Vue' },
  ],
  choiceSets: [{ id: 'frontend.framework-track', candidates: [
    { id: 'track-react', kind: 'BRANCH', branchId: 'frontend.react' },
    { id: 'track-vue', kind: 'BRANCH', branchId: 'frontend.vue' },
  ] }],
  groups: [{ id: 'frameworks', title: 'Frameworks', order: 0 }],
  placements: [
    { id: 'common', ref: { kind: 'CANONICAL', itemId: 'javascript-fundamentals' }, groupId: 'frameworks', order: 0 },
    { id: 'react', ref: { kind: 'CANONICAL', itemId: 'react-fundamentals' }, groupId: 'frameworks', order: 1, branchId: 'frontend.react', choiceMembership: { choiceSetId: 'frontend.framework-track', candidateId: 'track-react' } },
    { id: 'vue', ref: { kind: 'CANONICAL', itemId: 'vue-reactivity-composition' }, groupId: 'frameworks', order: 2, branchId: 'frontend.vue', choiceMembership: { choiceSetId: 'frontend.framework-track', candidateId: 'track-vue' } },
  ],
  relations: [
    { id: 'common-react', fromPlacementId: 'common', toPlacementId: 'react', type: 'PREREQUISITE' },
    { id: 'common-vue', fromPlacementId: 'common', toPlacementId: 'vue', type: 'PREREQUISITE' },
  ],
});

describe('roadmap split migration', () => {
  it('uses an explicit old choice or a unique cursor Item to select the replacement roadmap', () => {
    expect(resolveRoadmapTarget('roadmap.frontend', { 'frontend.framework-track': 'track-vue' }, undefined, null, ROADMAP_DATASET))
      .toBe('roadmap.frontend-vue');
    expect(resolveRoadmapTarget('roadmap.frontend', {}, undefined, 'vue-reactivity-composition', ROADMAP_DATASET))
      .toBe('roadmap.frontend-vue');
    expect(resolveRoadmapTarget('roadmap.cloud-engineer', { 'cloud.provider-choice': 'choice-cloud-agnostic' }, undefined, null, ROADMAP_DATASET))
      .toBe('roadmap.cloud-engineer-multicloud');
  });

  it('does not guess a framework for a personal plan containing both tracks', () => {
    expect(resolveRoadmapTarget('roadmap.frontend', {}, frontendDocument(), null, ROADMAP_DATASET)).toBeNull();
    expect(resolveRoadmapTarget('roadmap.frontend', {}, undefined, 'javascript-fundamentals', ROADMAP_DATASET)).toBeNull();
  });

  it('keeps an unresolved personal plan flat without changing placement identity or links', () => {
    const before = frontendDocument();
    const result = flattenPersonalDocument(before, {});

    expect(result.changed).toBe(true);
    expect(result.document.branches).toEqual([]);
    expect(result.document.choiceSets).toEqual([]);
    expect(result.document.placements.map(({ id, ref, order }) => ({ id, ref, order }))).toEqual(
      before.placements.map(({ id, ref }, order) => ({ id, ref, order })),
    );
    expect(result.document.relations.map(({ id }) => id)).toEqual(['common-react', 'common-vue']);
    expect(flattenPersonalDocument(result.document, {}).changed).toBe(false);
  });

  it('keeps only an explicitly selected branch while retaining stable placement IDs and valid relations', () => {
    const result = flattenPersonalDocument(frontendDocument(), { 'frontend.framework-track': 'track-vue' });

    expect(result.document.placements.map(({ id, ref }) => [id, ref.itemId])).toEqual([
      ['common', 'javascript-fundamentals'],
      ['vue', 'vue-reactivity-composition'],
    ]);
    expect(result.document.relations.map(({ id }) => id)).toEqual(['common-vue']);
  });

  it('requires the exact production owner target before opening a database URL', () => {
    expect(() => assertProductionTarget('catalog', 'postgres://user:secret@catalog-postgres:5432/nexedu_catalog', 'catalog-postgres:5432/nexedu_catalog')).not.toThrow();
    expect(() => assertProductionTarget('catalog', 'postgres://user:secret@catalog-postgres:5432/other', 'catalog-postgres:5432/nexedu_catalog')).toThrow(/expected target/i);
    expect(() => assertProductionTarget('learning', 'postgres://user:secret@ep-example.neon.tech/nexedu_learning?sslmode=require', 'ep-example.neon.tech:5432/nexedu_learning')).not.toThrow();
    expect(() => assertProductionTarget('learning', 'postgres://user:secret@pooler.example/nexedu_learning?sslmode=require', 'pooler.example:5432/nexedu_learning')).toThrow(/direct Neon/i);
  });

  it('allows the catalog migration only from the pinned old snapshot or the exact new snapshot', () => {
    const old = { roadmaps: ['legacy'] };
    const next = { roadmaps: ['split'] };
    const oldHash = datasetHash(old);
    const nextHash = datasetHash(next);

    expect(classifyCatalogState({ status: 'PUBLISHED', draft_dataset: old, published_dataset: old }, oldHash, nextHash)).toBe('LEGACY');
    expect(classifyCatalogState({ status: 'PUBLISHED', draft_dataset: next, published_dataset: next }, oldHash, nextHash)).toBe('CURRENT');
    expect(() => classifyCatalogState({ status: 'PUBLISHED', draft_dataset: old, published_dataset: null }, oldHash, nextHash)).toThrow(/baseline/i);
  });
});
