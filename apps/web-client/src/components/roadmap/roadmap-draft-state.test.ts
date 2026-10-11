import { describe, expect, it } from 'vitest';
import { clearSavedDraftFields, createRoadmapDraftOwner, hasDirtyRoadmapDrafts, type ItemDraft } from './roadmap-draft-state';

const draft: ItemDraft = { status: 'LEARNING', note: 'unsaved private note', skipped: false, dirtyStatus: false, dirtyNote: true, dirtySkip: false };

describe('roadmap draft owner', () => {
  it('retains roadmap drafts across provider remounts while separating roadmaps', () => {
    const owner = createRoadmapDraftOwner('actor-a');
    owner.forRoadmap('roadmap-a').set('placement-a', draft);

    expect(owner.forRoadmap('roadmap-a').get('placement-a')).toEqual(draft);
    expect(owner.forRoadmap('roadmap-b').has('placement-a')).toBe(false);
  });

  it('starts empty after logout or actor change', () => {
    const firstActor = createRoadmapDraftOwner('actor-a');
    firstActor.forRoadmap('roadmap-a').set('placement-a', draft);
    const switchedActor = createRoadmapDraftOwner('actor-b');
    const loggedOut = createRoadmapDraftOwner(null);

    expect(switchedActor.forRoadmap('roadmap-a').size).toBe(0);
    expect(loggedOut.forRoadmap('roadmap-a').size).toBe(0);
    expect(loggedOut.hasDirtyDrafts()).toBe(false);
  });

  it('detects dirty drafts across all mounted and previously visited roadmaps', () => {
    const owner = createRoadmapDraftOwner('actor-a');
    owner.forRoadmap('roadmap-a').set('placement-a', draft);
    expect(hasDirtyRoadmapDrafts(owner)).toBe(true);
    owner.forRoadmap('roadmap-a').set('placement-a', { ...draft, dirtyNote: false });
    expect(hasDirtyRoadmapDrafts(owner)).toBe(false);
  });

  it('clears only the submitted Item placement when recovery is shown from another Item', () => {
    const owner = createRoadmapDraftOwner('actor-a');
    const drafts = owner.forRoadmap('roadmap-a');
    drafts.set('placement-a', { ...draft, note: 'saved note' });
    drafts.set('placement-b', { ...draft, note: 'keep this edit', dirtyNote: true, dirtyStatus: false });
    clearSavedDraftFields(drafts, { placementId: 'placement-a', note: 'saved note' }, new Map([['placement-a', 'item-a'], ['placement-b', 'item-b']]), 'placement-b');

    expect(drafts.get('placement-a')).toMatchObject({ dirtyNote: false });
    expect(drafts.get('placement-b')).toMatchObject({ note: 'keep this edit', dirtyNote: true });
    expect(owner.hasDirtyDrafts()).toBe(true);
  });
});
