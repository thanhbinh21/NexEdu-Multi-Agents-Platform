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
  it('clones every currently public canonical template into a valid personal document', () => {
    const catalog = publicRoadmapDataset(ROADMAP_DATASET);
    for (const roadmap of catalog.roadmaps) {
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
});
