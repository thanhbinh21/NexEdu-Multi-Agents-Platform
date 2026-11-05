import { describe, expect, it } from 'vitest';
import { publicRoadmapDataset, validatePersonalRoadmapDocument } from '@lms/types';
import { ROADMAP_DATASET } from '../../../../data/canonical/dataset.js';
import { blankPersonalDocument, clonePersonalTemplate, reconcilePersonalDocument } from '../../src/roadmap/personal-roadmap-structure.js';
const template: any = {
  id: 'roadmap.web', title: 'Web', groups: [{ id: 'group.root', title: 'Root', order: 0 }, { id: 'group.child', title: 'Child', parentId: 'group.root', order: 0 }],
  branches: [{ id: 'branch.a', title: 'A', choiceSetId: 'choice.a' }],
  choiceSets: [{ id: 'choice.a', title: 'Choose', required: true, candidates: [{ id: 'candidate.a', kind: 'BRANCH', branchId: 'branch.a' }] }],
  placements: [{ id: 'placement.a', itemId: 'item.a', groupId: 'group.root', order: 0, context: 'A', importance: 'REQUIRED' }, { id: 'placement.b', itemId: 'item.b', groupId: 'group.child', order: 1, context: 'B', importance: 'REQUIRED', branchId: 'branch.a', choiceMembership: { choiceSetId: 'choice.a', candidateId: 'candidate.a' } }],
  relations: [{ id: 'edge.a', type: 'PREREQUISITE', fromPlacementId: 'placement.a', toPlacementId: 'placement.b', reason: 'Foundation' }],
};
describe('personal structural composition', () => {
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
