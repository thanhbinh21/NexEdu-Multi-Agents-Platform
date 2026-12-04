import { describe, expect, it } from 'vitest';
import { publicRoadmapDataset, validatePersonalRoadmapDocument } from '@lms/types';
import { ROADMAP_DATASET } from '../../../../data/canonical/dataset.js';
import { blankPersonalDocument, clonePersonalTemplate, preparePersonalRoadmapEdit, reconcilePersonalDocument } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-structure.js';
const template: any = {
  id: 'roadmap.web', title: 'Web', groups: [{ id: 'group.root', title: 'Root', order: 0 }, { id: 'group.child', title: 'Child', parentId: 'group.root', order: 0 }],
  branches: [{ id: 'branch.a', title: 'A', choiceSetId: 'choice.a' }],
  choiceSets: [{ id: 'choice.a', title: 'Choose', required: true, candidates: [{ id: 'candidate.a', kind: 'BRANCH', branchId: 'branch.a' }] }],
  placements: [{ id: 'placement.a', itemId: 'item.a', groupId: 'group.root', order: 0, context: 'A', importance: 'REQUIRED' }, { id: 'placement.b', itemId: 'item.b', groupId: 'group.child', order: 1, context: 'B', importance: 'REQUIRED', branchId: 'branch.a', choiceMembership: { choiceSetId: 'choice.a', candidateId: 'candidate.a' } }],
  relations: [{ id: 'edge.a', type: 'PREREQUISITE', fromPlacementId: 'placement.a', toPlacementId: 'placement.b', reason: 'Foundation' }],
};
describe('personal structural composition', () => {
  it('previews removal by exact canonical placement and reports retained owner impacts without note text', () => {
    const document = blankPersonalDocument();
    document.groups = [{ id: 'group.backend', title: 'Backend', order: 0 }];
    document.placements = [
      { id: 'canonical.java', ref: { kind: 'CANONICAL', itemId: 'java' }, groupId: 'group.backend', order: 0, importance: 'REQUIRED', context: '' },
      { id: 'canonical.docker', ref: { kind: 'CANONICAL', itemId: 'docker' }, groupId: 'group.backend', order: 1, importance: 'REQUIRED', context: 'Container context', choiceMembership: { choiceSetId: 'choice.stack', candidateId: 'candidate.docker' } },
      { id: 'canonical.sql', ref: { kind: 'CANONICAL', itemId: 'sql' }, groupId: 'group.backend', order: 2, importance: 'REQUIRED', context: '' },
    ];
    document.placements[0]!.choiceMembership = { choiceSetId: 'choice.stack', candidateId: 'candidate.java' };
    document.choiceSets = [{ id: 'choice.stack', title: 'Runtime', required: true, candidates: [
      { id: 'candidate.java', kind: 'ITEM', placementId: 'canonical.java' },
      { id: 'candidate.docker', kind: 'ITEM', placementId: 'canonical.docker' },
    ] }];
    document.relations = [{ id: 'edge.java-docker', type: 'PREREQUISITE', fromPlacementId: 'canonical.java', toPlacementId: 'canonical.docker', reason: 'private edge detail' }];
    document.resourceSelections = [{ id: '33333333-3333-4333-8333-333333333333', placementId: 'canonical.docker', resourceId: 'resource.docker', courseId: '44444444-4444-4444-8444-444444444444',
      selector: { kind: 'LESSON', courseVersionId: '11111111-1111-4111-8111-111111111111', lessonVersionId: '22222222-2222-4222-8222-222222222222' } }];
    const learningState = { cursorPlacementId: 'canonical.docker', selectedChoices: { 'choice.stack': 'candidate.docker' },
      skippedPlacementIds: ['canonical.docker'], notes: { 'canonical.docker': 'private learner note' }, privateStatuses: {} };

    expect(validatePersonalRoadmapDocument(document).errors).toEqual([]);
    const prepared = preparePersonalRoadmapEdit(document, learningState, { commandId: 'command', planId: 'plan', expectedRevision: 1,
      mode: 'REMOVE_PLACEMENTS', placementIds: ['canonical.docker'] });

    expect(validatePersonalRoadmapDocument(prepared.document).errors).toEqual([]);
    expect(prepared.document.placements.map(({ id, order }) => ({ id, order }))).toEqual([
      { id: 'canonical.java', order: 0 }, { id: 'canonical.sql', order: 1 },
    ]);
    expect(prepared.operation).toMatchObject({ kind: 'REMOVE_PLACEMENTS', removedPlacements: [
      { placementId: 'canonical.docker', itemId: 'docker', order: 1, contextLength: 17 },
    ], removedRelations: [{ id: 'edge.java-docker', fromPlacementId: 'canonical.java', toPlacementId: 'canonical.docker' }],
    removedChoiceCandidates: [{ choiceSetId: 'choice.stack', candidateId: 'candidate.docker' }],
    archivedResourceSelections: [{ selectionId: '33333333-3333-4333-8333-333333333333', placementId: 'canonical.docker' }],
    orderChanges: [{ placementId: 'canonical.sql', beforeOrder: 2, afterOrder: 1 }],
    learningRetention: { contextNotesRetained: 1, existingNotesRetained: 1, cursorWillBeFiltered: true,
      skippedPlacementsWillBeFiltered: 1, selectedChoicesWillBeFiltered: 1, globalCanonicalProgressPreserved: true } });
    expect(JSON.stringify(prepared.operation)).not.toContain('private learner note');
    expect(prepared.document.placements.find(({ id }) => id === 'canonical.java')?.choiceMembership?.candidateId).toBe('candidate.java');
    expect(prepared.learningState).toMatchObject({ cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [],
      notes: { 'canonical.docker': expect.stringContaining('private learner note') } });
    expect((prepared.learningState as { notes: Record<string, string> }).notes['canonical.docker']).toContain('[Ghi chú bối cảnh]: Container context');
    expect(prepared.learningState).not.toEqual(learningState);
  });

  it('rejects a removal that empties a required choice route and requires a complete group permutation', () => {
    const document = blankPersonalDocument();
    document.groups = [{ id: 'group.backend', title: 'Backend', order: 0 }];
    document.placements = [{ id: 'canonical.docker', ref: { kind: 'CANONICAL', itemId: 'docker' }, groupId: 'group.backend', order: 0,
      importance: 'REQUIRED', context: '', choiceMembership: { choiceSetId: 'choice.stack', candidateId: 'candidate.docker' } }];
    document.choiceSets = [{ id: 'choice.stack', title: 'Runtime', required: true,
      candidates: [{ id: 'candidate.docker', kind: 'ITEM', placementId: 'canonical.docker' }] }];

    expect(() => preparePersonalRoadmapEdit(document, {}, { commandId: 'command', planId: 'plan', expectedRevision: 1,
      mode: 'REMOVE_PLACEMENTS', placementIds: ['canonical.docker'] })).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_COVERAGE' }));

    const valid = blankPersonalDocument();
    valid.groups = [{ id: 'group.backend', title: 'Backend', order: 0 }];
    valid.placements = ['java', 'docker'].map((itemId, order) => ({ id: `canonical.${itemId}`,
      ref: { kind: 'CANONICAL' as const, itemId }, groupId: 'group.backend', order, importance: 'REQUIRED' as const, context: '' }));
    expect(() => preparePersonalRoadmapEdit(valid, {}, { commandId: 'command', planId: 'plan', expectedRevision: 1,
      mode: 'REORDER_PLACEMENTS', groupId: 'group.backend', placementIdsInOrder: ['canonical.java'] })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });

  it('prepares exact V2 add, update, reorder and private removal diffs while retaining identity and learning state', () => {
    const document = blankPersonalDocument();
    document.groups = [{ id: 'group.backend', title: 'Backend', order: 0 }];
    document.placements = [
      { id: 'canonical.java', ref: { kind: 'CANONICAL', itemId: 'java' }, groupId: 'group.backend', order: 0, importance: 'REQUIRED', context: '' },
      { id: 'canonical.sql', ref: { kind: 'CANONICAL', itemId: 'sql' }, groupId: 'group.backend', order: 1, importance: 'RECOMMENDED', context: 'Keep this' },
      { id: 'private.01000000-0000-4000-8000-000000000001', ref: { kind: 'PRIVATE', privateItemId: '01000000-0000-4000-8000-000000000001' },
        groupId: 'group.backend', order: 2, importance: 'OPTIONAL', context: '' },
    ];
    document.privateItems = [{ id: '01000000-0000-4000-8000-000000000001', title: 'Private topic', description: 'Local detail' }];
    const state = { cursorPlacementId: 'canonical.sql', skippedPlacementIds: ['canonical.sql'], notes: { 'canonical.sql': 'Learner note' }, privateStatuses: {} };
    const base = { schemaVersion: 2 as const, commandId: 'command', planId: 'plan', expectedRevision: 2 };

    const updated = preparePersonalRoadmapEdit(document, state, { ...base, mode: 'ITEM_UPDATE', placementId: 'canonical.sql',
      importance: 'OPTIONAL', context: 'Updated context' });
    expect(updated.document.placements[1]).toMatchObject({ id: 'canonical.sql', importance: 'OPTIONAL', context: 'Updated context',
      ref: { kind: 'CANONICAL', itemId: 'sql' } });
    expect(updated.operation).toMatchObject({ kind: 'ITEM_UPDATE', importanceChanged: true, contextChanged: true,
      after: { context: 'Updated context' } });
    expect(updated.learningState).toEqual(state);

    const privateUpdated = preparePersonalRoadmapEdit(document, state, { ...base, mode: 'ITEM_UPDATE',
      placementId: 'private.01000000-0000-4000-8000-000000000001', privateOverride: { title: 'Updated private topic', description: 'Updated local detail' } });
    expect(privateUpdated.document.placements[2].ref).toEqual(document.placements[2]!.ref);
    expect(privateUpdated.document.privateItems[0]).toMatchObject({ id: document.privateItems[0]!.id,
      title: 'Updated private topic', description: 'Updated local detail' });
    expect(privateUpdated.operation).toMatchObject({ kind: 'ITEM_UPDATE', after: { privateTitle: 'Updated private topic',
      privateDescription: 'Updated local detail' } });

    const reordered = preparePersonalRoadmapEdit(document, state, { ...base, mode: 'ITEM_REORDER', groupId: 'group.backend',
      placementIdsInOrder: ['canonical.sql', 'canonical.java', 'private.01000000-0000-4000-8000-000000000001'] });
    expect(reordered.operation).toMatchObject({ kind: 'ITEM_REORDER', noOp: false });
    expect(reordered.document.placements.map((placement) => placement.id)).toEqual([
      'canonical.sql', 'canonical.java', 'private.01000000-0000-4000-8000-000000000001',
    ]);

    const removed = preparePersonalRoadmapEdit(document, state, { ...base, mode: 'ITEM_REMOVE',
      placementIds: ['private.01000000-0000-4000-8000-000000000001'] });
    expect(removed.document.privateItems).toEqual(document.privateItems);
    expect(removed.operation).toMatchObject({ kind: 'ITEM_REMOVE', removedPlacements: [{ private: true }] });
    expect(removed.learningState).toEqual(state);
  });

  it('adds one exact public placement from a verified source and rejects duplicate or mismatched source targets', () => {
    const document = blankPersonalDocument();
    document.groups = [{ id: 'group.backend', title: 'Backend', order: 0 }];
    document.placements = [{ id: 'canonical.java', ref: { kind: 'CANONICAL', itemId: 'java' }, groupId: 'group.backend', order: 0,
      importance: 'REQUIRED', context: '' }];
    const catalog = { dataset: { roadmaps: [{ id: 'roadmap.backend', status: 'SUPPORTED', placements: [
      { id: 'placement.docker', itemId: 'docker', order: 1, groupId: 'group.backend', importance: 'RECOMMENDED' },
    ], relations: [] }], items: [{ id: 'docker' }] } } as any;
    const recipe = { schemaVersion: 2 as const, commandId: 'command', planId: 'plan', expectedRevision: 2, mode: 'ITEM_ADD' as const,
      itemId: 'docker', sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker', groupId: 'group.backend',
      importance: 'RECOMMENDED' as const, context: 'Container practice' };
    const added = preparePersonalRoadmapEdit(document, {}, recipe, '', catalog);
    expect(added.document.placements.at(-1)).toMatchObject({ id: 'canonical.docker', ref: { kind: 'CANONICAL', itemId: 'docker' },
      groupId: 'group.backend', importance: 'RECOMMENDED', context: 'Container practice', origin: { roadmapId: 'roadmap.backend', placementId: 'placement.docker' } });
    expect(added.operation).toMatchObject({ kind: 'ITEM_ADD', addedPlacement: { placementId: 'canonical.docker', itemId: 'docker', context: 'Container practice' } });
    expect(() => preparePersonalRoadmapEdit(added.document, {}, recipe, '', catalog)).toThrow(/already exists/i);
    expect(() => preparePersonalRoadmapEdit(document, {}, { ...recipe, sourcePlacementId: 'placement.other' }, '', catalog)).toThrow();
  });

  it('rejects removing a retained placement’s prerequisite or the entire roadmap', () => {
    const { document } = clonePersonalTemplate(template);
    const recipe = { commandId: 'command', planId: 'plan', expectedRevision: 1, mode: 'REMOVE_PLACEMENTS' as const };
    expect(() => preparePersonalRoadmapEdit(document, {}, { ...recipe,
      placementIds: [document.placements[0]!.id] })).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_COVERAGE' }));

    const emptyable = blankPersonalDocument();
    emptyable.placements = [{ ...document.placements[0]!, groupId: emptyable.groups[0]!.id }];
    expect(() => preparePersonalRoadmapEdit(emptyable, {}, { ...recipe,
      placementIds: [emptyable.placements[0]!.id] })).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_COVERAGE' }));
  });

  it('retains verified skill coverage through customization and rejects client-fabricated provenance', () => {
    const previous = clonePersonalTemplate(template).document;
    previous.skillSources = [{ id: 'skill.sql', label: 'SQL', support: 'FULL_ROADMAP', roadmapId: 'roadmap.sql', itemIds: ['item.a', 'item.b'] }];
    const next = structuredClone(previous);
    next.placements.reverse().forEach((placement, order) => { placement.order = order; });
    expect(reconcilePersonalDocument(previous, next, null).skillSources).toEqual(previous.skillSources);
    const forged = structuredClone(next); forged.skillSources![0].label = 'Fake provenance';
    expect(() => reconcilePersonalDocument(previous, forged, null)).toThrow(/provenance/i);
  });
  it('rejects cloning a required track with no released candidates', () => {
    const pending = structuredClone(template);
    pending.choiceSets[0].required = true;
    pending.choiceSets[0].candidates = [];
    expect(() => clonePersonalTemplate(pending)).toThrow(/CHOICE_UNAVAILABLE|chưa có nhánh/i);
  });
  it('creates a known empty document with a group and no learner/content copies', () => {
    expect(blankPersonalDocument()).toMatchObject({ planNote: '', placements: [], privateItems: [], groups: [{ title: 'Chưa phân nhóm', order: 0 }] });
  });
  it('clones all identities and exact route choices while retaining canonical references', () => {
    const { document, initialSelectedChoices } = clonePersonalTemplate(template, { 'choice.a': 'candidate.a' });
    expect(document.placements.map(p => p.id)).toEqual(['canonical.item.a', 'canonical.item.b']);
    expect(document.groups[1].parentId).toBe(document.groups[0].id);
    expect(document.groups[0].id).not.toBe('group.root');
    expect(document.relations[0].fromPlacementId).toBe('canonical.item.a');
    expect(document.placements[1].origin?.prerequisites).toEqual([{ itemId: 'item.a', reason: 'Foundation' }]);
    expect(initialSelectedChoices[document.choiceSets[0].id]).toBe(document.choiceSets[0].candidates[0].id);
    expect(document.placements[1].choiceMembership).toEqual({ choiceSetId: document.choiceSets[0].id, candidateId: document.choiceSets[0].candidates[0].id });
    expect(clonePersonalTemplate(template).initialSelectedChoices).toEqual({});
  });
  it('recreates the same private structural identities for one persisted proposal seed', () => {
    const first = clonePersonalTemplate(template, { 'choice.a': 'candidate.a' }, 'proposal-a');
    const restored = clonePersonalTemplate(template, { 'choice.a': 'candidate.a' }, 'proposal-a');
    const other = clonePersonalTemplate(template, { 'choice.a': 'candidate.a' }, 'proposal-b');

    expect(restored).toEqual(first);
    expect(other.document.groups.map(group => group.id)).not.toEqual(first.document.groups.map(group => group.id));
  });
  it('clones every currently public canonical template into a valid personal document', () => {
    const catalog = publicRoadmapDataset(ROADMAP_DATASET);
    for (const roadmap of catalog.roadmaps) {
      if (roadmap.choiceSets.some(choice => choice.required && choice.candidates.length === 0)) {
        expect(() => clonePersonalTemplate(roadmap)).toThrow(/chưa có nhánh/);
        continue;
      }
      const choices = Object.fromEntries(roadmap.choiceSets.map(choice => [choice.id, choice.candidates[0].id]));
      const { document, initialSelectedChoices } = clonePersonalTemplate(roadmap, choices);
      expect(validatePersonalRoadmapDocument(document).errors, roadmap.id).toEqual([]);
      expect(Object.keys(initialSelectedChoices), roadmap.id).toHaveLength(Object.keys(choices).length);
    }
  });
  it('keeps retained missing refs editable but rejects newly injected invisible refs or fabricated provenance', () => {
    const old = clonePersonalTemplate(template).document;
    expect(reconcilePersonalDocument(old, structuredClone(old), null)).toEqual(old);
    const forged = structuredClone(old); forged.placements[1].origin!.prerequisites = [];
    expect(() => reconcilePersonalDocument(old, forged, null)).toThrow(/origin/i);
    const next = structuredClone(old); next.placements[0] = { ...next.placements[0], id: 'canonical.item.hidden', ref: { kind: 'CANONICAL', itemId: 'item.hidden' }, origin: undefined };
    expect(() => reconcilePersonalDocument(old, next, new Set())).toThrow(/Item/i);
  });
  it('retains unplaced private definitions and rejects deletion or a forged historical link', () => {
    const old = blankPersonalDocument();
    old.privateItems.push({ id: '01000000-0000-4000-8000-000000000001', title: 'Private', description: '' });
    const erased = structuredClone(old); erased.privateItems = [];
    expect(() => reconcilePersonalDocument(old, erased, null)).toThrow(/private/i);
    const forged = structuredClone(old); forged.privateItems[0].link = { kind: 'HISTORICAL', path: '/learning/history' };
    expect(() => reconcilePersonalDocument(old, forged, null)).toThrow(/historical/i);
  });

  describe('creator resource selections validation', () => {
    const validSelector = {
      kind: 'LESSON' as const,
      courseVersionId: '11111111-1111-4111-8111-111111111111',
      lessonVersionId: '22222222-2222-4222-8222-222222222222',
    };

    const mockCatalog: any = {
      dataset: {
        itemResourceMappings: [
          {
            itemId: 'item.a',
            resourceId: 'res-1',
            status: 'REVIEWED',
          },
        ],
        resources: [
          {
            id: 'res-1',
            courseSelector: validSelector,
          },
        ],
      },
    };

    it('rejects modification to existing saved resource selection (RETARGET_FORBIDDEN)', () => {
      const old = clonePersonalTemplate(template).document;
      old.resourceSelections = [
        {
          id: 'sel-1',
          placementId: 'canonical.item.a',
          resourceId: 'res-1',
          courseId: 'course-1',
          selector: validSelector,
        },
      ];

      const modified = structuredClone(old);
      modified.resourceSelections![0].courseId = 'course-different';

      expect(() => reconcilePersonalDocument(old, modified, null, mockCatalog)).toThrow(
        /Saved resource selection is immutable/,
      );
    });

    it('rejects replacing a saved selector while reusing its selection id', () => {
      const old = clonePersonalTemplate(template).document;
      old.resourceSelections = [{
        id: 'selection-fixed-id',
        placementId: 'canonical.item.a',
        resourceId: 'res-1',
        courseId: 'course-1',
        selector: validSelector,
      }];
      const modified = structuredClone(old);
      modified.resourceSelections![0].selector = {
        kind: 'LESSON',
        courseVersionId: validSelector.courseVersionId,
        lessonVersionId: '99999999-9999-4999-8999-999999999999',
      };

      expect(() => reconcilePersonalDocument(old, modified, null, mockCatalog)).toThrow(
        /Saved resource selection is immutable/,
      );
    });

    it('rejects new resource selection targeting a private placement', () => {
      const old = blankPersonalDocument();
      old.privateItems.push({
        id: '01000000-0000-4000-8000-000000000001',
        title: 'Private Item',
        description: '',
      });
      old.placements.push({
        id: 'placement.private.1',
        groupId: old.groups[0].id,
        order: 0,
        ref: { kind: 'PRIVATE', privateItemId: '01000000-0000-4000-8000-000000000001' },
      });

      const next = structuredClone(old);
      next.resourceSelections = [
        {
          id: 'sel-new',
          placementId: 'placement.private.1',
          resourceId: 'res-1',
          courseId: 'course-1',
          selector: validSelector,
        },
      ];

      expect(() => reconcilePersonalDocument(old, next, null, mockCatalog)).toThrow(
        /Private items cannot have public creator resource selections/,
      );
    });

    it('rejects new selection when resource is not mapped to item in published catalog', () => {
      const old = clonePersonalTemplate(template).document;
      const next = structuredClone(old);
      next.resourceSelections = [
        {
          id: 'sel-unmapped',
          placementId: 'canonical.item.a',
          resourceId: 'res-unmapped',
          courseId: 'course-1',
          selector: validSelector,
        },
      ];

      expect(() => reconcilePersonalDocument(old, next, null, mockCatalog)).toThrow(
        /Resource is not mapped to this canonical item in published catalog/,
      );
    });

    it('rejects new selection when selector mismatches catalog resource selector', () => {
      const old = clonePersonalTemplate(template).document;
      const next = structuredClone(old);
      next.resourceSelections = [
        {
          id: 'sel-bad-selector',
          placementId: 'canonical.item.a',
          resourceId: 'res-1',
          courseId: 'course-1',
          selector: {
            kind: 'LESSON',
            courseVersionId: '11111111-1111-4111-8111-111111111111',
            lessonVersionId: '99999999-9999-4999-8999-999999999999',
          },
        },
      ];

      expect(() => reconcilePersonalDocument(old, next, null, mockCatalog)).toThrow(
        /Selector does not match catalog resource selector/,
      );
    });

    it('accepts valid new selection matching canonical item and catalog mapping', () => {
      const old = clonePersonalTemplate(template).document;
      const next = structuredClone(old);
      next.resourceSelections = [
        {
          id: 'sel-valid',
          placementId: 'canonical.item.a',
          resourceId: 'res-1',
          courseId: 'course-1',
          selector: validSelector,
        },
      ];

      const reconciled = reconcilePersonalDocument(old, next, null, mockCatalog);
      expect(reconciled.resourceSelections).toHaveLength(1);
      expect(reconciled.resourceSelections![0].id).toBe('sel-valid');
    });
  });
});
