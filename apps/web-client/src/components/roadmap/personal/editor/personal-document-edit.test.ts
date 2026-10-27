import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapDocument } from '@lms/types';
import { movePersonalGroup, movePersonalPlacement, personalResourceSelectionRestoreCount, reorderPersonalPlacement, replacePersonalPlacement, removePersonalGroup, removePersonalPlacement, setPersonalGroupParent, togglePersonalResourceSelection } from './personal-document-edit';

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
  it('replaces identity at its slot while preserving choice candidates and graph topology without transferring resource selections', () => {
    const base: PersonalRoadmapDocument = { ...document, placements: [{ ...placements[0], choiceMembership: { choiceSetId: 'choice', candidateId: 'candidate' } }, ...placements.slice(1)], relations: [{ id: 'edge', type: 'PREREQUISITE', fromPlacementId: placements[0].id, toPlacementId: placements[1].id, reason: '' }], choiceSets: [{ id: 'choice', title: 'Language', required: true, candidates: [{ id: 'candidate', kind: 'ITEM', placementId: placements[0].id }] }] };
    const replacement = { ...placements[0], id: 'canonical.typescript', ref: { kind: 'CANONICAL' as const, itemId: 'typescript' }, context: 'TypeScript' };
    const next = replacePersonalPlacement(base, placements[0].id, replacement);
    expect(next.placements.map(p => p.id)).toEqual(['canonical.typescript', 'canonical.http', 'canonical.docker']);
    expect(next.placements[0].choiceMembership).toEqual(base.placements[0].choiceMembership);
    expect(next.choiceSets[0].candidates[0]).toMatchObject({ id: 'candidate', placementId: replacement.id });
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
