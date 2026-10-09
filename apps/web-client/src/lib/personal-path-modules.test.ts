import { describe, expect, it } from 'vitest';
import { getMissingModuleCandidates, groupContiguousPathItems, insertCreatorPathItem, movePathItem, movePathModule, removePathModule } from './personal-path-modules';

const moduleIdentity = { sourceCatalogVersionId: 'catalog-1', sourceModuleKey: 'request-recovery' };
const first = { itemId: 'first', kind: 'KNOWLEDGE' as const, packVersionId: 'pack-1', unitId: 'unit-1', unitKey: 'HTTP', ...moduleIdentity };
const second = { itemId: 'second', kind: 'KNOWLEDGE' as const, packVersionId: 'pack-1', unitId: 'unit-2', unitKey: 'RETRY', ...moduleIdentity };
const creator = { itemId: 'creator', kind: 'CREATOR' as const, courseId: 'course-1', courseVersionId: 'version-1', attachedToItemId: 'first' };
const standalone = { itemId: 'standalone', kind: 'CREATOR' as const, courseId: 'course-2', courseVersionId: 'version-2' };

describe('personal path module editing', () => {
  it('inserts an anchored Creator item after its parent and existing attached items', () => {
    const secondCreator = { ...creator, itemId: 'creator-2', resourceKey: 'resource-2' };
    expect(insertCreatorPathItem([first, creator, second, standalone], secondCreator, first.itemId)).toEqual([
      first, creator, secondCreator, second, standalone,
    ]);
  });

  it('requires explicit detachment before moving an attached Creator item', () => {
    const items = [first, creator, second];
    expect(movePathItem(items, creator.itemId, 1)).toEqual({ items, confirmation: 'DETACH_CREATOR' });
    expect(movePathItem(items, creator.itemId, 1, true)).toEqual({
      items: [first, second, { ...creator, attachedToItemId: undefined }], confirmation: null,
    });
  });

  it('requires explicit confirmation before moving a knowledge item with attached Creator resources', () => {
    const items = [first, creator, standalone, second];
    expect(movePathItem(items, first.itemId, 1)).toEqual({ items, confirmation: 'MOVE_WITH_CREATOR_RESOURCES' });
    expect(movePathItem(items, first.itemId, 1, true)).toEqual({ items: [standalone, first, creator, second], confirmation: null });
  });

  it('returns only missing exact references from the selected module', () => {
    const candidate = { ...second, itemId: '', title: 'Retry', sourceModuleTitle: 'Request recovery' };
    const unrelated = { ...candidate, unitId: 'unit-3', unitKey: 'ERRORS', sourceModuleKey: 'error-states' };
    expect(getMissingModuleCandidates([first], [candidate, unrelated], moduleIdentity)).toEqual([candidate]);
  });

  it('removes a module while detaching its Creator children and retaining standalone items', () => {
    expect(removePathModule([first, creator, standalone, second], moduleIdentity)).toEqual([
      { ...creator, attachedToItemId: undefined }, standalone,
    ]);
  });

  it('moves all module references together and keeps each Creator child with its anchor', () => {
    const items = [first, creator, standalone, second];
    expect(movePathModule(items, moduleIdentity, 1)).toEqual([standalone, first, creator, second]);
    expect(movePathModule(items, moduleIdentity, -1)).toEqual(items);
  });

  it('moves a module past the complete visible standalone Creator group', () => {
    const standaloneTwo = { ...standalone, itemId: 'standalone-2' };
    const items = [first, creator, standalone, standaloneTwo, second];
    expect(movePathModule(items, moduleIdentity, 1)).toEqual([
      standalone, standaloneTwo, first, creator, second,
    ]);
  });

  it('moves a module past the complete visible standalone knowledge group', () => {
    const generalFirst = { ...first, itemId: 'general-1', sourceCatalogVersionId: undefined, sourceModuleKey: undefined };
    const generalSecond = { ...second, itemId: 'general-2', sourceCatalogVersionId: undefined, sourceModuleKey: undefined };
    const items = [first, generalFirst, generalSecond, second];
    expect(movePathModule(items, moduleIdentity, 1)).toEqual([
      generalFirst, generalSecond, first, second,
    ]);
  });

  it('keeps a module split into separate runs around another module', () => {
    const moduleTwo = { ...second, itemId: 'module-two', sourceCatalogVersionId: 'catalog-2', sourceModuleKey: 'error-states' };
    const moved = movePathItem([first, second, moduleTwo], second.itemId, 1).items;

    const groups = groupContiguousPathItems(moved, (item) => `${item.sourceCatalogVersionId}:${item.sourceModuleKey}`);

    expect(moved.map((item) => item.itemId)).toEqual(['first', 'module-two', 'second']);
    expect(groups.map((group) => group.items.map(({ item }) => item.itemId))).toEqual([
      ['first'], ['module-two'], ['second'],
    ]);
    expect(new Set(groups.map((group) => group.key)).size).toBe(3);
  });
});
