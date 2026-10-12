import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapDocument } from '@lms/types';
import { movePersonalGroup, removePersonalGroup, setPersonalGroupParent, togglePersonalResourceSelection } from './personal-document-edit';

const document: PersonalRoadmapDocument = {
  planNote: '', groups: [
    { id: 'a', title: 'A', order: 0 },
    { id: 'b', title: 'B', order: 1 },
    { id: 'child', title: 'Child', order: 0, parentId: 'a' },
  ], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [],
};

describe('personal group editing', () => {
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
