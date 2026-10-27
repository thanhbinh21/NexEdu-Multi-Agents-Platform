import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapView, RoadmapItem } from '@lms/types';
import { invalidatePersonalReviewCache, learningStatusLabels, personalLearningPresentation, personalReviewItems, personalSelectedPlacements } from './personal-learning';

const plan = {
  id: 'plan', title: 'Saved plan', sourceRoadmapId: 'source',
  document: {
    planNote: '', groups: [{ id: 'stage', title: 'Stage', order: 0 }],
    placements: [
      { id: 'canonical.a', ref: { kind: 'CANONICAL', itemId: 'a' }, groupId: 'stage', order: 0, importance: 'REQUIRED', context: 'A' },
      { id: 'canonical.b', ref: { kind: 'CANONICAL', itemId: 'b' }, groupId: 'stage', order: 1, importance: 'REQUIRED', context: 'B', branchId: 'branch', choiceMembership: { choiceSetId: 'choice', candidateId: 'yes' } },
      { id: 'canonical.c', ref: { kind: 'CANONICAL', itemId: 'c' }, groupId: 'stage', order: 2, importance: 'REQUIRED', context: 'C', choiceMembership: { choiceSetId: 'choice', candidateId: 'no' } },
      { id: 'private.old', ref: { kind: 'PRIVATE', privateItemId: 'old' }, groupId: 'stage', order: 3, importance: 'OPTIONAL', context: 'Old' },
    ],
    relations: [{ id: 'edge', fromPlacementId: 'canonical.a', toPlacementId: 'canonical.b', type: 'PREREQUISITE', reason: 'Foundation' }],
    branches: [{ id: 'branch', title: 'Branch', choiceSetId: 'choice' }],
    choiceSets: [{ id: 'choice', title: 'Choice', required: true, candidates: [{ id: 'yes', kind: 'BRANCH', branchId: 'branch' }, { id: 'no', kind: 'ITEM', placementId: 'canonical.c' }] }],
    privateItems: [{ id: 'old', title: 'Legacy note', description: 'Keep me' }],
  },
  progress: { statuses: { 'canonical.a': 'COMPLETED', 'canonical.b': 'LEARNING' }, cursorPlacementId: 'canonical.b', selectedChoices: { choice: 'yes' }, skippedPlacementIds: [], progressRevision: 5 },
  resolutions: ['a', 'b', 'c'].map(itemId => ({ itemId, state: 'AVAILABLE' })),
} as unknown as PersonalRoadmapView;
const items = ['a', 'b', 'c'].map(id => ({ id, title: id, content: { coreIdeas: [], reviewQuestions: [] } })) as unknown as RoadmapItem[];

describe('personal learning presentation', () => {
  it('uses consistent self-reported status labels without implying mastery', () => {
    expect(learningStatusLabels).toMatchObject({
      NOT_STARTED: 'Chưa bắt đầu',
      LEARNING: 'Đang học',
      REVIEWED: 'Đã ôn tập',
      COMPLETED: 'Đã hoàn thành',
    });
  });

  it('reuses saved topology and identities, translating only Item references for shared rendering', () => {
    const { roadmap, progress, labels } = personalLearningPresentation(plan, null);
    expect(roadmap.placements.map(p => p.id)).toEqual(plan.document.placements.map(p => p.id));
    expect(roadmap.relations).toEqual(plan.document.relations);
    expect(roadmap.choiceSets[0].candidates[1]).toEqual({ id: 'no', kind: 'ITEM', itemId: 'c' });
    expect(progress.statuses).toEqual({ a: 'COMPLETED', b: 'LEARNING' });
    expect(labels['private.old']).toBe('Legacy note');
    expect(plan.document.privateItems[0].description).toBe('Keep me');
  });
  it('uses only selected branches through the actual saved cursor, without inferring completion', () => {
    const before = JSON.stringify(plan);
    expect(personalReviewItems(plan, items, { kind: 'CURRENT' }).map(row => row.item.id)).toEqual(['a', 'b']);
    expect(JSON.stringify(plan)).toBe(before);
  });
  it('requires a real cursor on the selected route and keeps single Node review independent of branch selection', () => {
    expect(personalReviewItems({ ...plan, progress: { ...plan.progress, cursorPlacementId: null } }, items, { kind: 'CURRENT' })).toEqual([]);
    expect(personalReviewItems({ ...plan, progress: { ...plan.progress, cursorPlacementId: 'canonical.c' } }, items, { kind: 'CURRENT' })).toEqual([]);
    expect(personalReviewItems(plan, items, { kind: 'NODE', placementId: 'canonical.c' }).map(row => row.item.id)).toEqual(['c']);
  });
  it('excludes private, unavailable, and unverified content from canonical review', () => {
    const restricted = { ...plan, resolutions: [{ itemId: 'a', state: 'AVAILABLE' as const }, { itemId: 'b', state: 'UNAVAILABLE' as const }] };
    expect(personalReviewItems(restricted, items, { kind: 'ALL' }).map(row => row.item.id)).toEqual(['a']);
    expect(personalReviewItems(plan, items, { kind: 'NODE', placementId: 'private.old' })).toEqual([]);
  });
  it('prefers the current canonical item over a cached copy with the same ID', () => {
    const current = { ...items[0], title: 'Current published title' };
    const cached = { ...items[0], title: 'Cached older title' };
    const [row] = personalReviewItems(plan, [current, cached], { kind: 'NODE', placementId: 'canonical.a' });
    expect(row.item.title).toBe('Current published title');
  });
  it('invalidates same-ID and absent review extras after a catalog refresh', () => {
    const cache = new Map([
      ['a', { ...items[0], title: 'Cached old title' }],
      ['retired', { ...items[0], id: 'retired' }],
    ]);

    expect(invalidatePersonalReviewCache(cache, [{ ...items[0], title: 'Current published title' }], true)).toBe(true);
    expect(cache.size).toBe(0);
  });
  it('keeps unsupported placements visible without learning status, cursor or review content', () => {
    const unsupported = structuredClone(plan);
    unsupported.document.privateItems[0].purpose = 'UNSUPPORTED_SKILL';
    unsupported.document.privateItems[0].description = '';
    unsupported.progress.statuses = { ...unsupported.progress.statuses, 'private.old': 'COMPLETED' };
    unsupported.progress.cursorPlacementId = 'private.old';
    const presentation = personalLearningPresentation(unsupported, null);
    expect(presentation.roadmap.placements.some(placement => placement.id === 'private.old')).toBe(true);
    expect(presentation.informationalItemIds.has('private.old')).toBe(true);
    expect(presentation.progress.statuses['private.old']).toBeUndefined();
    expect(presentation.progress.cursorItemId).toBeNull();
    expect(personalReviewItems(unsupported, items, { kind: 'NODE', placementId: 'private.old' })).toEqual([]);
  });
  it('keeps parent and child group blocks ordered when sibling order values overlap', () => {
    const nested = { ...plan, document: { ...plan.document,
      groups: [{ id: 'first', title: 'First', order: 0 }, { id: 'second', title: 'Second', order: 1 }, { id: 'child', parentId: 'first', title: 'Child', order: 0 }],
      placements: plan.document.placements.map((p, i) => ({ ...p, choiceMembership: undefined, groupId: ['first', 'second', 'child', 'first'][i] })),
    } };
    expect(personalSelectedPlacements(nested).map(p => p.id)).toEqual(['canonical.a', 'private.old', 'canonical.c', 'canonical.b']);
  });
});
