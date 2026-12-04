import { describe, expect, it } from 'vitest';
import type { RoadmapDataset } from '@lms/types';
import {
  addExistingItemToRoadmap,
  getCatalogOverviewCounts,
  getItemRoadmapUsage,
  isSavedRoadmapRecordId,
  parseErrorTarget,
  retireRoadmapDraft,
  prepareRoadmapItemDeletion,
  searchRoadmapItems,
} from './roadmap-editor-helpers';

const sampleDataset: RoadmapDataset = {
  id: 'sample-dataset',
  sources: [
    { id: 'src-1', title: 'Source 1', publisher: '', url: 'https://example.com', version: '', accessedAt: '', useBasis: '', language: 'en' },
  ],
  resources: [
    { id: 'res-1', sourceId: 'src-1', title: 'Resource 1', origin: 'EXTERNAL', access: 'FREE', kind: 'DOCUMENTATION', level: 'BEGINNER', language: 'en', reviewStatus: 'REVIEWED' },
    { id: 'res-2', sourceId: 'src-1', title: 'Resource 2', origin: 'EXTERNAL', access: 'FREE', kind: 'DOCUMENTATION', level: 'BEGINNER', language: 'en', reviewStatus: 'PENDING' },
  ],
  itemResourceMappings: [
    { itemId: 'item-1', resourceId: 'res-1', outcomeIds: ['out-1'], status: 'REVIEWED', supports: 'Core explanation' },
    { itemId: 'item-2', resourceId: 'res-2', outcomeIds: ['out-2'], status: 'PENDING', supports: 'Core explanation' },
  ],
  items: [
    {
      id: 'item-1',
      title: 'Item 1',
      summary: 'Summary 1',
      content: { scope: '', inScope: [], outOfScope: [], outcomes: [{ id: 'out-1', description: '' }], coreIdeas: [], sourceIds: [] },
      provenance: { derivation: 'NEXEDU_AUTHORED', topic: '', sourceIds: [], accessedAt: '', sourceRevision: '', editorId: 'actor-1' },
    },
    {
      id: 'item-2',
      title: 'Item 2',
      summary: 'Summary 2',
      content: { scope: '', inScope: [], outOfScope: [], outcomes: [{ id: 'out-2', description: '' }], coreIdeas: [], sourceIds: [] },
      provenance: { derivation: 'NEXEDU_AUTHORED', topic: '', sourceIds: [], accessedAt: '', sourceRevision: '', editorId: 'actor-1' },
    },
    {
      id: 'item-3',
      title: 'Item 3',
      summary: 'Summary 3 (Unplaced)',
      content: { scope: '', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [], sourceIds: [] },
      provenance: { derivation: 'NEXEDU_AUTHORED', topic: '', sourceIds: [], accessedAt: '', sourceRevision: '', editorId: 'actor-1' },
    },
  ],
  roadmaps: [
    {
      id: 'roadmap-backend',
      slug: 'backend',
      title: 'Backend Developer',
      description: '',
      kind: 'ROLE_BASED',
      status: 'SUPPORTED',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      groups: [{ id: 'grp-1', title: 'Foundation', order: 0 }],
      choiceSets: [{ id: 'choice-db', title: 'Database option', required: true, candidates: [{ id: 'candidate-item-1', kind: 'ITEM', itemId: 'item-1' }] }],
      branches: [
        {
          id: 'branch-java',
          title: 'Java Branch',
          choiceSetId: 'choice-1',
          status: 'PREVIEW',
          scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
          coverageManifest: { requirements: [{ id: 'req-runtime', topic: 'Runtime', importance: 'REQUIRED', status: 'PARTIAL', outcomes: [{ id: 'out-runtime', description: 'Handle asynchronous I/O', scopeOutcomeIds: [], status: 'PARTIAL', mappings: [{ itemId: 'item-2', outcomeId: 'out-2', coreIdeaIds: [], resourceIds: [] }] }] }], benchmarks: [] },
        },
      ],
      placements: [
        { id: 'p-1', itemId: 'item-1', groupId: 'grp-1', order: 0, importance: 'REQUIRED', context: 'Set up the service foundation', choiceMembership: { choiceSetId: 'choice-db', candidateId: 'candidate-item-1' } },
        { id: 'p-2', itemId: 'item-2', groupId: 'grp-1', order: 1, importance: 'REQUIRED', branchId: 'branch-java', context: '' },
      ],
      relations: [],
      links: [],
      coverageManifest: { requirements: [{ id: 'req-storage', topic: 'Storage', importance: 'REQUIRED', status: 'PARTIAL', outcomes: [{ id: 'out-storage', description: 'Persist application data', scopeOutcomeIds: [], status: 'PARTIAL', mappings: [{ itemId: 'item-1', outcomeId: 'out-1', coreIdeaIds: [], resourceIds: [] }] }] }], benchmarks: [] },
    },
    {
      id: 'roadmap-fullstack',
      slug: 'fullstack',
      title: 'Fullstack Developer',
      description: '',
      kind: 'ROLE_BASED',
      status: 'PREVIEW',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      groups: [{ id: 'grp-2', title: 'Core', order: 0 }],
      choiceSets: [],
      branches: [],
      placements: [
        { id: 'p-3', itemId: 'item-1', groupId: 'grp-2', order: 0, importance: 'REQUIRED', context: '' },
      ],
      relations: [],
      links: [],
      coverageManifest: { requirements: [], benchmarks: [] },
    },
    {
      id: 'roadmap-draft',
      slug: 'draft-plan',
      title: 'Draft Roadmap',
      description: '',
      kind: 'SKILL_BASED',
      status: 'DRAFT',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      groups: [],
      choiceSets: [],
      branches: [],
      placements: [],
      relations: [],
      links: [],
      coverageManifest: { requirements: [], benchmarks: [] },
    },
  ],
};

describe('roadmap-editor-helpers', () => {
  it('retires a Roadmap in the draft without removing its identity', () => {
    const result = retireRoadmapDraft(sampleDataset, 'roadmap-backend');

    expect(result?.roadmaps.find((roadmap) => roadmap.id === 'roadmap-backend')).toMatchObject({
      id: 'roadmap-backend',
      status: 'RETIRED',
    });
    expect(sampleDataset.roadmaps.find((roadmap) => roadmap.id === 'roadmap-backend')?.status).toBe('SUPPORTED');
  });

  it('restores a retired Roadmap as PREVIEW instead of publishing it directly', () => {
    const retired = retireRoadmapDraft(sampleDataset, 'roadmap-backend');
    const restored = retireRoadmapDraft(retired!, 'roadmap-backend', false);

    expect(restored?.roadmaps.find((roadmap) => roadmap.id === 'roadmap-backend')?.status).toBe('PREVIEW');
  });

  it('getItemRoadmapUsage finds all roadmaps and branches referencing an item', () => {
    const item1Usage = getItemRoadmapUsage(sampleDataset, 'item-1');
    expect(item1Usage).toHaveLength(2);
    expect(item1Usage[0].roadmapId).toBe('roadmap-backend');
    expect(item1Usage[1].roadmapId).toBe('roadmap-fullstack');
    expect(item1Usage[0]).toMatchObject({
      groupTitle: 'Foundation',
      context: 'Set up the service foundation',
      choiceTitle: 'Database option',
      candidateTitle: 'Item 1',
      coverageOutcomes: [{ topic: 'Storage', description: 'Persist application data', status: 'PARTIAL' }],
    });

    const item2Usage = getItemRoadmapUsage(sampleDataset, 'item-2');
    expect(item2Usage).toHaveLength(1);
    expect(item2Usage[0].branchTitle).toBe('Java Branch');
    expect(item2Usage[0].coverageOutcomes).toEqual([{ topic: 'Runtime', description: 'Handle asynchronous I/O', status: 'PARTIAL', branchTitle: 'Java Branch' }]);

    const item3Usage = getItemRoadmapUsage(sampleDataset, 'item-3');
    expect(item3Usage).toHaveLength(0);
  });

  it('recognizes persisted root and nested IDs while leaving draft IDs editable', () => {
    expect(isSavedRoadmapRecordId(sampleDataset, sampleDataset, ['items', '0', 'id'], 'item-1')).toBe(true);
    expect(isSavedRoadmapRecordId(sampleDataset, sampleDataset, ['items', '0', 'content', 'outcomes', '0', 'id'], 'out-1')).toBe(true);
    expect(isSavedRoadmapRecordId(sampleDataset, sampleDataset, ['items', '0', 'content', 'outcomes', '0', 'id'], 'out-new')).toBe(false);
    const draftDataset = structuredClone(sampleDataset);
    draftDataset.items.push({ ...draftDataset.items[0], id: 'item-new' });
    expect(isSavedRoadmapRecordId(sampleDataset, draftDataset, ['items', '3', 'id'], 'item-new')).toBe(false);
  });

  it('searches aliases, scope, topic, and usage while filtering draft validation and placement state', () => {
    const dataset = structuredClone(sampleDataset);
    const item = dataset.items[0];
    item.aliases = ['TS', 'Typed scripting'];
    item.tags = ['language'];
    item.content.scope = 'Typed variables and functions';
    item.provenance.topic = 'Programming';
    const filters = { topic: 'Programming', validation: 'CLEAN' as const, usage: 'USED' as const };

    expect(searchRoadmapItems(dataset, 'typed scripting', filters, []).map(value => value.id)).toEqual(['item-1']);
    expect(searchRoadmapItems(dataset, 'persist application data', { ...filters, topic: 'ALL' }, []).map(value => value.id)).toEqual(['item-1']);
    expect(searchRoadmapItems(dataset, '', { ...filters, validation: 'ISSUES' }, ['Invalid core: item-1/idea-1']).map(value => value.id)).toEqual(['item-1']);
    expect(searchRoadmapItems(dataset, '', { ...filters, usage: 'UNPLACED' }, []).map(value => value.id)).toEqual([]);
  });

  it('addExistingItemToRoadmap adds placement without increasing items count', () => {
    const initialItemCount = sampleDataset.items.length;
    const { dataset: updated, placementId } = addExistingItemToRoadmap(sampleDataset, 'roadmap-fullstack', 'item-2');

    expect(updated.items.length).toBe(initialItemCount);
    const fullstack = updated.roadmaps.find((r) => r.id === 'roadmap-fullstack');
    expect(fullstack?.placements).toHaveLength(2);
    expect(fullstack?.placements[1].id).toBe(placementId);
    expect(fullstack?.placements[1].itemId).toBe('item-2');
  });

  it('getCatalogOverviewCounts calculates status and review gap counts', () => {
    const counts = getCatalogOverviewCounts(sampleDataset);
    expect(counts.roadmapsTotal).toBe(3);
    expect(counts.roadmapsDraft).toBe(1);
    expect(counts.roadmapsPreview).toBe(1);
    expect(counts.roadmapsSupported).toBe(1);
    expect(counts.itemsTotal).toBe(3);
    expect(counts.itemsReused).toBe(1); // item-1 is in 2 roadmaps
    expect(counts.resourcesPending).toBe(1);
    expect(counts.resourcesReviewed).toBe(1);
    expect(counts.mappingsPending).toBe(1);
    expect(counts.mappingsReviewed).toBe(1);
  });

  it('prepareRoadmapItemDeletion blocks deletion when referenced in placements', () => {
    const result = prepareRoadmapItemDeletion(sampleDataset, 'item-1');
    expect(result.dataset).toBeNull();
    expect(result.blockedBy.length).toBeGreaterThan(0);

    const unplacedResult = prepareRoadmapItemDeletion(sampleDataset, 'item-3');
    expect(unplacedResult.dataset).not.toBeNull();
    expect(unplacedResult.dataset?.items.find((i) => i.id === 'item-3')).toBeUndefined();
  });

  it('parseErrorTarget extracts collection and index from validation errors', () => {
    const itemTarget = parseErrorTarget('Invalid item: item-1', sampleDataset);
    expect(itemTarget).toEqual({ collection: 'items', index: 0 });

    const roadmapTarget = parseErrorTarget('Invalid roadmap: roadmap-fullstack', sampleDataset);
    expect(roadmapTarget).toEqual({ collection: 'roadmaps', index: 1 });

    const resourceTarget = parseErrorTarget('Invalid resource: res-2', sampleDataset);
    expect(resourceTarget).toEqual({ collection: 'resources', index: 1 });

    const unknownTarget = parseErrorTarget('Random unrecognized error', sampleDataset);
    expect(unknownTarget).toBeNull();
  });
});
