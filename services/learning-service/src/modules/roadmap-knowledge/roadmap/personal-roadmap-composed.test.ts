import { describe, expect, it } from 'vitest';
import { composedRoadmapSourcePayloadV3, validatePersonalRoadmapDocument } from '@lms/types';
import type { OwnerComposedRoadmapRecipeV3, RoadmapCatalogSnapshot } from '@lms/types';
import { personalFingerprint } from './personal-roadmap-command.js';
import { prepareComposedRoadmapCreate, prepareStructureEditDocument } from './personal-roadmap-structure.js';

const commandId = '11111111-1111-4111-8111-111111111111';
function fixture() {
  const entries = [1, 2, 3, 4].map(n => ({ itemId: `item-${n}`, sourceRoadmapId: `roadmap-${n}`,
    sourcePlacementId: `placement-${n}`, importance: 'REQUIRED' as const }));
  const catalog = { dataset: {
    items: entries.map(e => ({ id: e.itemId, title: e.itemId, description: 'Public fixture' })),
    roadmaps: entries.map(e => ({ id: e.sourceRoadmapId, kind: 'SKILL_BASED', title: e.sourceRoadmapId,
      status: 'SUPPORTED', placements: [{ id: e.sourcePlacementId, itemId: e.itemId }],
      relations: [], choiceSets: [], branches: [], groups: [] })),
  } } as unknown as RoadmapCatalogSnapshot;
  const recipe: OwnerComposedRoadmapRecipeV3 = { schemaVersion: 3, commandId, mode: 'COMPOSED_ROADMAP',
    title: 'Fixture composed roadmap', planNote: 'Two explicit stages',
    items: entries, groups: [{ key: 'first', title: 'First', itemIds: ['item-2', 'item-1'] },
      { key: 'second', title: 'Second', itemIds: ['item-4', 'item-3'] }],
    sourceFingerprint: personalFingerprint(composedRoadmapSourcePayloadV3(catalog.dataset, entries)) };
  return { catalog, recipe };
}
describe('owner composed prepare and structural edit', () => {
  it('preserves exact heterogeneous selection, group order and stable preview hashes', () => {
    const { catalog, recipe } = fixture();
    const prepared = prepareComposedRoadmapCreate(catalog, recipe);
    expect(prepared.preview.coverage.sourceRoadmapCount).toBe(4);
    expect(prepared.projection.document.placements.map(p => p.ref.kind === 'CANONICAL' && p.ref.itemId))
      .toEqual(['item-2', 'item-1', 'item-4', 'item-3']);
    expect(prepared.projection.document.relations).toEqual([]);
    expect(prepared.preview.document).toEqual(prepared.projection.document);
    expect(prepared.documentHash).toBe(personalFingerprint(prepared.preview.document));
    expect(prepareComposedRoadmapCreate(catalog, recipe)).toEqual(prepared);
    expect(validatePersonalRoadmapDocument(prepared.projection.document).errors).toEqual([]);
  });
  it('rejects stale sources, forged pairs and duplicate canonical items', () => {
    const { catalog, recipe } = fixture();
    const changed = structuredClone(catalog);
    changed.dataset.items[0]!.title = 'Changed title';
    expect(() => prepareComposedRoadmapCreate(changed, recipe)).toThrow();
    expect(() => prepareComposedRoadmapCreate(catalog, { ...recipe,
      items: recipe.items.map((e, i) => i ? e : { ...e, sourceRoadmapId: 'roadmap-2' }) })).toThrow();
    expect(() => prepareComposedRoadmapCreate(catalog, { ...recipe,
      items: [...recipe.items, recipe.items[0]!] })).toThrow();
  });
  it('renames a stage without altering retained placement or learning state and rejects stale edits', () => {
    const { catalog, recipe } = fixture();
    const prepared = prepareComposedRoadmapCreate(catalog, recipe);
    const document = prepared.projection.document;
    const state = { ...prepared.projection.learningState,
      notes: { [document.placements[0]!.id]: 'Keep this note' }, cursorPlacementId: document.placements[0]!.id };
    const edit = { schemaVersion: 3 as const, commandId, mode: 'EDIT_COMPOSED_STRUCTURE' as const,
      planId: '22222222-2222-4222-8222-222222222222', expectedRevision: 1,
      sourceDocumentHash: prepared.documentHash,
      changes: [{ kind: 'GROUP_RENAME' as const, groupId: document.groups[0]!.id, title: 'New stage' }] };
    const result = prepareStructureEditDocument(document, state, edit);
    expect(result.document.groups[0]!.title).toBe('New stage');
    expect(result.document.placements).toEqual(document.placements);
    expect(result.learningState).toEqual(state);
    expect(result.resultingDocumentHash).toBe(personalFingerprint(result.document));
    expect(() => prepareStructureEditDocument(result.document, state, edit)).toThrow(expect.objectContaining({ code: 'REVISION_CONFLICT' }));
  });
});

