import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapView, RoadmapDataset, SkillSupportRequestView } from '@lms/types';
import { personalPlacementId } from '@lms/types';
import {
  buildUnsupportedRelinkCommand,
  findExistingCanonicalPlacement,
  parseUnsupportedRelinkRecovery,
  skillSupportLookupPath,
  unsupportedSkillRequestState,
  unsupportedRelinkStorageKey,
} from './unsupported-skill-info-utils';

const plan: PersonalRoadmapView = {
  id: 'plan-1', title: 'My roadmap', status: 'ACTIVE', revision: 4, sourceRoadmapId: null,
  createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-02T00:00:00.000Z', archivedAt: null,
  document: {
    planNote: 'personal plan note',
    groups: [{ id: 'group-a', title: 'Group', order: 0 }],
    placements: [
      { id: 'private.placeholder-1', ref: { kind: 'PRIVATE', privateItemId: 'private-1' }, groupId: 'group-a', order: 0, importance: 'REQUIRED', context: 'Learn this for my current project' },
      { id: 'canonical.other', ref: { kind: 'CANONICAL', itemId: 'item.other' }, groupId: 'group-a', order: 1, importance: 'RECOMMENDED', context: 'Keep after placeholder' },
    ],
    relations: [{ id: 'relation-a', fromPlacementId: 'private.placeholder-1', toPlacementId: 'canonical.other', type: 'PREREQUISITE', reason: 'Local order' }],
    branches: [], choiceSets: [],
    privateItems: [{ id: 'private-1', title: 'Redis', description: '', purpose: 'UNSUPPORTED_SKILL' }],
  },
  progress: { planId: 'plan-1', planRevision: 4, progressRevision: 2, cursorPlacementId: 'private.placeholder-1', selectedChoices: {}, skippedPlacementIds: [], notes: { 'private.placeholder-1': 'Private note' }, statuses: {}, evidenceType: 'SELF_REPORTED', affectsMastery: false },
  summary: { requiredTotal: 0, requiredCompleted: 0, recommendedTotal: 1, recommendedCompleted: 0, optionalTotal: 0, optionalCompleted: 0, skippedRequired: 0, unavailableRequired: 0, unresolvedRequiredChoices: [], percent: null },
  warnings: [], resolutions: [],
};

const dataset = {
  items: [{ id: 'item.redis', title: 'Redis fundamentals' }],
  roadmaps: [
    { id: 'roadmap-old', status: 'SUPPORTED', placements: [{ id: 'old-source', itemId: 'item.redis' }] },
    { id: 'roadmap-current', status: 'PREVIEW', placements: [{ id: 'current-source', itemId: 'item.redis' }] },
  ],
} as unknown as RoadmapDataset;

const request = (status: SkillSupportRequestView['status'], resolvedCanonicalItemIds?: string[]): SkillSupportRequestView => ({
  id: 'request-1', label: 'Spring   Boot', status, createdAt: '', updatedAt: '',
  ...(resolvedCanonicalItemIds ? { resolvedCanonicalItemIds } : {}),
});

describe('unsupported skill support flow', () => {
  it('uses the shared normalization contract for owner-scoped lookup', () => {
    expect(skillSupportLookupPath('  Ｓｐｒｉｎｇ   Boot  '))
      .toBe('/api/skill-support-requests/lookup?skillLabel=spring+boot');
  });

  it('keeps CLOSED and empty RESOLVED distinct from OPEN and linked RESOLVED', () => {
    expect(unsupportedSkillRequestState(request('OPEN'))).toBe('OPEN');
    expect(unsupportedSkillRequestState(request('CLOSED'))).toBe('CLOSED');
    expect(unsupportedSkillRequestState(request('RESOLVED'))).toBe('RESOLVED_WITHOUT_ITEMS');
    expect(unsupportedSkillRequestState(request('RESOLVED', ['item.redis']))).toBe('RESOLVED');
    expect(unsupportedSkillRequestState(null)).toBe('NONE');
  });

  it('keeps the personal cue and local topology while submitting current catalog origin and progress remapping', () => {
    const command = buildUnsupportedRelinkCommand(plan, 'private.placeholder-1', 'item.redis', 'Redis fundamentals', dataset, 'command-1');
    expect(command).not.toBeNull();
    expect(command?.newPlacementId).toBe(personalPlacementId({ kind: 'CANONICAL', itemId: 'item.redis' }));
    expect(command?.body.originRequests).toEqual([{ placementId: command?.newPlacementId, roadmapId: 'roadmap-current', sourcePlacementId: 'current-source' }]);
    expect(command?.body.placementReplacements).toEqual([{ fromPlacementId: 'private.placeholder-1', toPlacementId: command?.newPlacementId }]);
    expect(command?.requiredDelta).toBe(1);
    expect(command?.phase).toBe('confirm');
    expect(command?.body.document.planNote).toBe('personal plan note');
    expect(command?.body.document.placements[0]).toMatchObject({
      id: command?.newPlacementId, importance: 'REQUIRED', context: 'Learn this for my current project', groupId: 'group-a', order: 0,
    });
    expect(command?.body.document.relations[0]).toMatchObject({ fromPlacementId: command?.newPlacementId, toPlacementId: 'canonical.other' });
  });

  it('finds an existing canonical placement instead of building a duplicate', () => {
    expect(findExistingCanonicalPlacement(plan.document, 'item.other')).toBe('canonical.other');
    expect(findExistingCanonicalPlacement(plan.document, 'item.redis')).toBeNull();
  });

  it('scopes uncertain-command recovery to actor, plan, and source placement', () => {
    const key = unsupportedRelinkStorageKey('actor-1', 'plan-1', 'private.placeholder-1');
    const built = buildUnsupportedRelinkCommand(plan, 'private.placeholder-1', 'item.redis', 'Redis fundamentals', dataset, 'command-1')!;
    const recovery = { actorId: 'actor-1', planId: 'plan-1', sourcePlacementId: 'private.placeholder-1', command: { ...built, phase: 'submitted' as const } };
    expect(parseUnsupportedRelinkRecovery(JSON.stringify(recovery), { actorId: 'actor-1', planId: 'plan-1', sourcePlacementId: 'private.placeholder-1' })).toEqual(recovery);
    expect(parseUnsupportedRelinkRecovery(JSON.stringify(recovery), { actorId: 'actor-2', planId: 'plan-1', sourcePlacementId: 'private.placeholder-1' })).toBeNull();
    expect(parseUnsupportedRelinkRecovery('{broken', { actorId: 'actor-1', planId: 'plan-1', sourcePlacementId: 'private.placeholder-1' })).toBeNull();
    expect(key).toContain('actor-1');
  });
});
