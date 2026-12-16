import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapDocument } from '@lms/types';
import { insertPersonalPlacements, movePersonalGroup, movePersonalPlacement, personalResourceSelectionRestoreCount, reorderPersonalPlacement, replacePersonalPlacement, removePersonalGroup, removePersonalPlacement, setPersonalGroupParent, togglePersonalResourceSelection } from './personal-document-edit';

const document: PersonalRoadmapDocument = {
  planNote: '', groups: [
    { id: 'a', title: 'A', order: 0 },
    { id: 'b', title: 'B', order: 1 },
    { id: 'child', title: 'Child', order: 0, parentId: 'a' },
  ], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [],
};

describe('personal group editing', () => {
  it('counts only resource selections restored by the server after a save', () => {
    const submitted = { ...document, resourceSelections: [{ id: 'kept', placementId: 'canonical.item', resourceId: 'resource', courseId: 'course', selector: { kind: 'RESOURCE' as const, courseVersionId: 'version', resourceKey: 'article' } }] };
    const saved = { ...submitted, resourceSelections: [...submitted.resourceSelections, { ...submitted.resourceSelections[0], id: 'restored', placementId: 'canonical.same-item' }] };

    expect(personalResourceSelectionRestoreCount(submitted, saved)).toBe(1);
    expect(personalResourceSelectionRestoreCount(saved, saved)).toBe(0);
    expect(personalResourceSelectionRestoreCount(null, saved)).toBe(2);
  });

  it('saves and removes a resource at one canonical placement without touching other selections or structure', () => {
    const selection = { id: 'selection-new', placementId: 'canonical.item', resourceId: 'resource', courseId: 'course', selector: { kind: 'RESOURCE' as const, courseVersionId: 'version', resourceKey: 'article' } };
    const other = { ...selection, id: 'selection-other', placementId: 'canonical.other' };
    const base: PersonalRoadmapDocument = { ...document, placements: [{ id: 'canonical.item', ref: { kind: 'CANONICAL', itemId: 'item' }, groupId: 'a', order: 0, importance: 'OPTIONAL', context: '' }], resourceSelections: [other] };
    const saved = togglePersonalResourceSelection(base, selection);
    expect(saved.resourceSelections).toEqual([other, selection]);
    expect(saved.placements).toBe(base.placements);
    expect(togglePersonalResourceSelection(saved, { ...selection, id: 'retry' }).resourceSelections).toEqual([other]);
    expect(togglePersonalResourceSelection(base, { ...selection, placementId: 'missing' })).toBe(base);
  });
  it('changes parent and reindexes both sibling groups', () => {
    const changed = setPersonalGroupParent(document, 'child', 'b');
    expect(changed.groups.find((group) => group.id === 'child')).toMatchObject({ parentId: 'b', order: 0 });
    expect(changed.groups.find((group) => group.id === 'a')?.order).toBe(0);
  });

  it('rejects moving a parent beneath its descendant', () => {
    expect(setPersonalGroupParent(document, 'a', 'child')).toBe(document);
  });

  it('moves only among siblings and keeps sibling order dense', () => {
    const changed = movePersonalGroup(document, 'b', -1);
    expect(changed.groups.filter((group) => !group.parentId).sort((a, b) => a.order - b.order).map((group) => group.id)).toEqual(['b', 'a']);
    expect(movePersonalGroup(document, 'child', -1)).toBe(document);
  });

  it('promotes a descendant when removing its parent and keeps every parent reference valid', () => {
    const changed = removePersonalGroup(document, 'a', 'child');
    expect(changed.groups.find((group) => group.id === 'child')).toMatchObject({ order: 0 });
    expect(changed.groups.find((group) => group.id === 'child')?.parentId).toBeUndefined();
    expect(changed.groups.every((group) => !group.parentId || changed.groups.some((parent) => parent.id === group.parentId))).toBe(true);
  });
});

describe('direct node customization', () => {
  const placements: PersonalRoadmapDocument['placements'] = ['java', 'http', 'docker'].map((itemId, order) => ({ id: `canonical.${itemId}`, ref: { kind: 'CANONICAL', itemId }, groupId: order === 1 ? 'b' : 'a', order, importance: 'REQUIRED', context: itemId }));
  it('replaces identity at its slot while preserving graph topology without transferring resource selections', () => {
    const base: PersonalRoadmapDocument = { ...document, placements, relations: [{ id: 'edge', type: 'PREREQUISITE', fromPlacementId: placements[0].id, toPlacementId: placements[1].id, reason: '' }] };
    const replacement = { ...placements[0], id: 'canonical.typescript', ref: { kind: 'CANONICAL' as const, itemId: 'typescript' }, context: 'TypeScript' };
    const next = replacePersonalPlacement(base, placements[0].id, replacement);
    expect(next.placements.map(p => p.id)).toEqual(['canonical.typescript', 'canonical.http', 'canonical.docker']);
    expect(next.placements[0].choiceMembership).toBeUndefined();
    expect(next.choiceSets).toEqual([]);
    expect(next.relations[0]).toMatchObject({ id: 'edge', fromPlacementId: replacement.id });
    expect(next.placements[1]).toBe(base.placements[1]);
    expect(base.placements[0].id).toBe('canonical.java');
    expect(replacePersonalPlacement(base, placements[0].id, placements[1])).toBe(base);
  });
  it('moves only within the visible stage and keeps dense global ordering', () => {
    const base = { ...document, placements };
    expect(movePersonalPlacement(base, 'canonical.java', 1).placements.map(p => p.id)).toEqual(['canonical.docker', 'canonical.http', 'canonical.java']);
    expect(movePersonalPlacement(base, 'canonical.http', 1)).toBe(base);
  });
  it('reorders a placement only within its existing group and branch', () => {
    const base = { ...document, placements };
    expect(reorderPersonalPlacement(base, 'canonical.java', { groupId: 'a', branchId: null, index: 1 }).placements.map(p => p.id)).toEqual(['canonical.docker', 'canonical.http', 'canonical.java']);
    expect(reorderPersonalPlacement(base, 'canonical.java', { groupId: 'b', branchId: null, index: 0 })).toBe(base);
  });
  it('clears old membership when restoring a previously saved branch Item into a common slot', () => {
    const base = { ...document, placements };
    const restored = { ...placements[0], id: 'canonical.restored', ref: { kind: 'CANONICAL' as const, itemId: 'restored' }, branchId: 'removed-branch', choiceMembership: { choiceSetId: 'removed-choice', candidateId: 'removed-candidate' } };
    const next = replacePersonalPlacement(base, placements[1].id, restored);
    expect(next.placements[1].branchId).toBeUndefined();
    expect(next.placements[1].choiceMembership).toBeUndefined();
  });
  it('drops only resource selections tied to the removed or replaced Item', () => {
    const selection = { id: 'selection', placementId: placements[0].id, resourceId: 'resource', courseId: 'course', selector: { kind: 'RESOURCE' as const, courseVersionId: 'version', resourceKey: 'article' } };
    const retained = { ...selection, id: 'other', placementId: placements[1].id };
    const base = { ...document, placements, resourceSelections: [selection, retained] };
    const replacement = { ...placements[0], id: 'canonical.new', ref: { kind: 'CANONICAL' as const, itemId: 'new' } };
    expect(replacePersonalPlacement(base, placements[0].id, replacement).resourceSelections).toEqual([retained]);
    expect(removePersonalPlacement(base, placements[0].id).resourceSelections).toEqual([retained]);
    expect(base.resourceSelections).toEqual([selection, retained]);
  });
});

describe('batch placement insertion', () => {
  const placement = (itemId: string, groupId: string, order: number) => ({
    id: `canonical.${itemId}`, ref: { kind: 'CANONICAL' as const, itemId }, groupId, order, importance: 'REQUIRED' as const, context: itemId,
  });

  it('inserts a whole batch after the target placement and keeps dense order', () => {
    const base = { ...document, placements: [placement('first', 'a', 0), placement('other', 'b', 1), placement('last', 'a', 2)] };
    const next = insertPersonalPlacements(base, { groupId: 'a', afterId: 'canonical.first' }, [placement('new-one', 'b', 40), placement('new-two', 'b', 41)]);

    expect(next?.placements.map(({ id, groupId, order }) => [id, groupId, order])).toEqual([
      ['canonical.first', 'a', 0], ['canonical.new-one', 'a', 1], ['canonical.new-two', 'a', 2],
      ['canonical.other', 'b', 3], ['canonical.last', 'a', 4],
    ]);
    expect(base.placements.map(item => item.id)).toEqual(['canonical.first', 'canonical.other', 'canonical.last']);
  });

  it('appends a batch to an empty group after existing roadmap items', () => {
    const base = { ...document, placements: [placement('existing', 'a', 0)] };
    const next = insertPersonalPlacements(base, { groupId: 'b' }, [placement('new-one', 'a', 0), placement('new-two', 'a', 1)]);

    expect(next?.placements.map(({ id, groupId, order }) => [id, groupId, order])).toEqual([
      ['canonical.existing', 'a', 0], ['canonical.new-one', 'b', 1], ['canonical.new-two', 'b', 2],
    ]);
  });

  it('rejects an invalid group or after target', () => {
    const base = { ...document, placements: [placement('existing', 'a', 0)] };
    const additions = [placement('new', 'a', 0)];

    expect(insertPersonalPlacements(base, { groupId: 'missing' }, additions)).toBeNull();
    expect(insertPersonalPlacements(base, { groupId: 'a', afterId: 'missing' }, additions)).toBeNull();
    expect(insertPersonalPlacements(base, { groupId: 'b', afterId: 'canonical.existing' }, additions)).toBeNull();
  });

  it('rejects duplicate placements already in the roadmap or repeated in the batch', () => {
    const base = { ...document, placements: [placement('existing', 'a', 0)] };

    expect(insertPersonalPlacements(base, { groupId: 'a' }, [placement('existing', 'a', 1)])).toBeNull();
    expect(insertPersonalPlacements(base, { groupId: 'a' }, [placement('new', 'a', 1), placement('new', 'a', 2)])).toBeNull();
    expect(insertPersonalPlacements({ ...document, placements: [placement('topic', 'a', 0)] }, { groupId: 'a' }, [
      { ...placement('same-ref-different-id', 'a', 1), ref: { kind: 'CANONICAL', itemId: 'topic' } },
    ])).toBeNull();
  });

  it('rejects batches that exceed the placement limit', () => {
    const placements = Array.from({ length: 500 }, (_, index) => placement(`item-${index}`, 'a', index));

    expect(insertPersonalPlacements({ ...document, placements }, { groupId: 'a' }, [placement('overflow', 'a', 500)])).toBeNull();
  });
});
