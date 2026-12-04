import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapView } from '@lms/types';
import { buildOwnerItemActionStartInput } from './use-operator-workflow';

const plan = {
  id: '528253b1-4717-4ff3-b460-bf21c3f58a22',
  title: 'Backend roadmap',
  status: 'ACTIVE',
  revision: 4,
  document: {
    groups: [{ id: 'group.backend', title: 'Backend', order: 0 }],
    placements: [
      { id: 'placement.java', ref: { kind: 'CANONICAL', itemId: 'item.java' }, groupId: 'group.backend', order: 0, importance: 'REQUIRED', context: '' },
      { id: 'placement.private', ref: { kind: 'PRIVATE', privateItemId: 'private.identity' }, groupId: 'group.backend', order: 1, importance: 'OPTIONAL', context: 'review' },
    ],
    privateItems: [{ id: 'private.identity', title: 'Local topic', description: 'Local notes' }],
  },
} as unknown as PersonalRoadmapView;
const requestId = 'f159aa8a-56e8-4493-844c-ce4736133e56';
const consent = { accepted: true as const, profileVersion: 'profile-v1', termsVersion: 'terms-v1' };

describe('owner item action start input', () => {
  it('binds ITEM_ADD to the selected source placement and exact target revision', () => {
    expect(buildOwnerItemActionStartInput({
      requestId, plan, mode: 'ITEM_ADD', consent,
      source: { roadmapId: 'roadmap.docker', placementId: 'source.docker', itemId: 'item.docker' },
      groupId: 'group.backend', importance: 'RECOMMENDED', context: 'Build images',
    })).toEqual({
      requestId, kind: 'EDIT_OWNED_ROADMAP', operations: ['ITEM_ADD'], consent,
      recipe: { schemaVersion: 2, mode: 'ITEM_ADD', planId: plan.id, expectedRevision: plan.revision, itemId: 'item.docker',
        sourceRoadmapId: 'roadmap.docker', sourcePlacementId: 'source.docker', groupId: 'group.backend', importance: 'RECOMMENDED', context: 'Build images' },
    });
  });

  it('bounds exact removals and complete group reorder placements to 20', () => {
    const removal = buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_REMOVE', consent, placementIds: ['placement.java'] });
    expect(removal && 'recipe' in removal ? removal.recipe : null).toMatchObject({ mode: 'ITEM_REMOVE', placementIds: ['placement.java'] });
    expect(buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_REMOVE', consent,
      placementIds: Array.from({ length: 21 }, (_, index) => `placement.${index}`) })).toBeNull();
    const reorder = buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_REORDER', consent,
      groupId: 'group.backend', placementIdsInOrder: ['placement.private', 'placement.java'] });
    expect(reorder && 'recipe' in reorder ? reorder.recipe : null)
      .toMatchObject({ mode: 'ITEM_REORDER', placementIdsInOrder: ['placement.private', 'placement.java'] });
    expect(buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_REORDER', consent,
      groupId: 'group.backend', placementIdsInOrder: ['placement.java'] })).toBeNull();
  });

  it('updates only owner-local item fields and rejects canonical content retargeting', () => {
    const update = buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_UPDATE', consent,
      placementId: 'placement.private', importance: 'REQUIRED', context: 'practice', privateTitle: 'Updated topic' });
    expect(update && 'recipe' in update ? update : null)
      .toMatchObject({ operations: ['ITEM_UPDATE'], recipe: { schemaVersion: 2, mode: 'ITEM_UPDATE',
        placementId: 'placement.private', importance: 'REQUIRED', context: 'practice', privateOverride: { title: 'Updated topic' } } });
    const canonicalUpdate = buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_UPDATE', consent,
      placementId: 'placement.java', importance: 'OPTIONAL', context: '', privateTitle: 'Forged canonical title' });
    expect(canonicalUpdate && 'recipe' in canonicalUpdate ? canonicalUpdate.recipe : null).not.toHaveProperty('privateOverride');
    expect(buildOwnerItemActionStartInput({ requestId, plan, mode: 'ITEM_UPDATE', consent,
      placementId: 'placement.private', importance: 'OPTIONAL', context: 'review' })).toBeNull();
  });
});
