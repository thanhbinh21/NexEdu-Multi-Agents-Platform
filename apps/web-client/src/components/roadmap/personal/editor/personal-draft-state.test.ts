import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapView } from '@lms/types';
import { personalPlacementId, validatePersonalRoadmapDocument } from '@lms/types';
import {
  acknowledgePersonalCommand,
  comparePersonalDraft,
  createPersonalDraftState,
  discardPersonalDraft,
  editPersonalDraft,
  loadPersonalBase,
  receivePersonalRemote,
  reapplyPersonalDraft,
  retryPersonalCommand,
  startPersonalCommand,
  resetPersonalDraftActor,
  setPendingPersonalCreate,
  rememberPersonalPendingCreate,
  restorePersonalPendingCreate,
  getPersonalPendingCreateRecovery,
  undoPersonalDraft,
  hasUnresolvedPersonalDraft,
} from './personal-draft-state';
import { removePersonalGroup, removePersonalPlacement } from './personal-document-edit';

const view = (title = 'Plan', revision = 1): PersonalRoadmapView => ({
  id: '4e96f590-25ea-4ddc-b901-9fcbd78382c1', title, status: 'ACTIVE', revision, sourceRoadmapId: null,
  document: { planNote: '', groups: [{ id: 'group-a', title: 'Group', order: 0 }], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] },
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', archivedAt: null,
  progress: { planId: '4e96f590-25ea-4ddc-b901-9fcbd78382c1', planRevision: revision, progressRevision: 0, statuses: {}, selectedChoices: {}, skippedPlacementIds: [], evidenceType: 'SELF_REPORTED', affectsMastery: false },
  summary: { requiredTotal: 0, requiredCompleted: 0, recommendedTotal: 0, recommendedCompleted: 0, optionalTotal: 0, optionalCompleted: 0, skippedRequired: 0, unavailableRequired: 0, unresolvedRequiredChoices: [], percent: null },
  warnings: [], resolutions: [],
});

describe('personal roadmap draft state', () => {
  it('blocks a new create when a title-only draft is still unsaved', () => {
    const clean = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const renamed = editPersonalDraft(clean, (draft) => ({ ...draft, title: 'Unsaved title' }));

    expect(hasUnresolvedPersonalDraft(clean)).toBe(false);
    expect(hasUnresolvedPersonalDraft(renamed)).toBe(true);
  });

  it('restores an uncertain create only to its owning actor after account switches', () => {
    const command = { commandId: 'cmd-create', method: 'POST' as const, path: '/api/my-roadmaps', body: { mode: 'BLANK', title: 'Private' } };
    const pending = setPendingPersonalCreate(createPersonalDraftState('actor-a'), command);
    expect(pending.pendingCreate).toEqual(command);
    const cache = new Map<string, { command: typeof command; metadata: { setup: { requirements: { scope?: string; sourceText: string }[] } } | null }>();
    const setup = { setup: { requirements: [{ scope: 'Advanced SQL query planning', sourceText: '' }] } };
    rememberPersonalPendingCreate(cache, 'actor-a', pending.pendingCreate, setup);
    const actorB = restorePersonalPendingCreate(cache, pending, 'actor-b');
    expect(actorB.actorId).toBe('actor-b');
    expect(actorB.pendingCreate).toBeNull();
    expect(restorePersonalPendingCreate(cache, actorB, 'actor-a').pendingCreate).toEqual(command);
    expect(getPersonalPendingCreateRecovery(cache, 'actor-a')).toEqual({ command, metadata: setup });
    expect(getPersonalPendingCreateRecovery(cache, 'actor-a')?.metadata?.setup.requirements[0].scope).toBe('Advanced SQL query planning');
    expect(getPersonalPendingCreateRecovery(cache, 'actor-b')).toBeNull();
    expect(resetPersonalDraftActor(pending, 'actor-b').pendingCreate).toBeNull();
  });

  it('refreshes shared progress without turning a dirty draft into a structure conflict', () => {
    const base = view();
    const dirty = editPersonalDraft(loadPersonalBase(createPersonalDraftState('actor-a', base.id), 'actor-a', base), (draft) => ({ ...draft, title: 'Unsaved title' }));
    const remoteProgress = {
      ...base,
      progress: { ...base.progress, progressRevision: 1, statuses: { 'canonical.topic-a': 'COMPLETED' as const } },
      summary: { ...base.summary, requiredTotal: 1, requiredCompleted: 1, percent: 100 },
    };

    const refreshed = loadPersonalBase(dirty, 'actor-a', remoteProgress);

    expect(refreshed.draft).toEqual(dirty.draft);
    expect(refreshed.remote).toBeNull();
    expect(refreshed.base?.document).toEqual(base.document);
    expect(refreshed.base?.progress).toEqual(remoteProgress.progress);
    expect(refreshed.base?.summary).toEqual(remoteProgress.summary);
  });

  it('keeps stable IDs through local undo and blocks edits while an exact command is pending', () => {
    const base = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const changed = editPersonalDraft(base, (draft) => ({ ...draft, title: 'Changed' }));
    const command = { commandId: 'cmd-a', method: 'PUT' as const, path: `/api/my-roadmaps/${view().id}`, body: { revision: 1, title: 'Changed' } };
    const pending = startPersonalCommand(changed, command);
    expect(retryPersonalCommand(pending)).toEqual(command);
    expect(editPersonalDraft(pending, (draft) => ({ ...draft, title: 'other' }))).toBe(pending);
    expect(undoPersonalDraft(changed).draft?.title).toBe('Plan');
    expect(acknowledgePersonalCommand(pending, 'other')).toBe(pending);
  });

  it('keeps an acknowledged draft as the base when the follow-up refresh fails', () => {
    const base = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const changed = editPersonalDraft(base, (draft) => ({ ...draft, title: 'Saved title' }));
    const pending = startPersonalCommand(changed, { commandId: 'cmd-save', method: 'PUT', path: '/api/my-roadmaps/plan', body: { expectedRevision: 1, title: 'Saved title' } });

    const acknowledged = acknowledgePersonalCommand(pending, 'cmd-save', 2);

    expect(acknowledged.pending).toBeNull();
    expect(acknowledged.base?.revision).toBe(2);
    expect(acknowledged.base?.title).toBe('Saved title');
    expect(acknowledged.draft?.title).toBe('Saved title');
    expect(loadPersonalBase(acknowledged, 'actor-a', view('Saved title', 2))).toMatchObject({ base: { revision: 2 }, draft: { title: 'Saved title' } });
  });

  it('keeps a dirty draft bound to its original plan when the shared provider navigates elsewhere', () => {
    const first = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const edited = editPersonalDraft(first, (draft) => ({ ...draft, title: 'Private title from plan A' }));
    const other = { ...view('Plan B'), id: 'plan-b' };
    const loaded = loadPersonalBase(edited, 'actor-a', other);
    expect(loaded.planId).toBe(view().id);
    expect(loaded.draft?.title).toBe('Private title from plan A');
    expect(loaded.base?.title).toBe('Plan');
  });

  it('discards a conflicted local draft onto the latest remote revision', () => {
    const base = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const local = editPersonalDraft(base, (draft) => ({ ...draft, title: 'Local title' }));
    const latest = view('Remote title', 2);
    const conflicted = receivePersonalRemote(local, latest, local.generation);

    const discarded = discardPersonalDraft(conflicted);

    expect(discarded.base).toEqual(latest);
    expect(discarded.draft).toEqual({ title: 'Remote title', document: latest.document });
    expect(discarded.remote).toBeNull();
    expect(discarded.undo).toEqual([]);
  });

  it('keeps local work and the conflict snapshot when reapply would make invalid group order', () => {
    const base = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const local = editPersonalDraft(base, (draft) => ({ ...draft, document: {
      ...draft.document, groups: [...draft.document.groups, { id: 'local-group', title: 'Local', order: 1 }],
    } }));
    const latest = view('Plan', 2);
    latest.document.groups.push({ id: 'remote-group', title: 'Remote', order: 1 });
    const conflicted = receivePersonalRemote(local, latest, local.generation);

    const result = reapplyPersonalDraft(conflicted);

    expect(result.base).toBe(conflicted.base);
    expect(result.draft).toBe(conflicted.draft);
    expect(result.remote).toBe(conflicted.remote);
    expect(result.undo).toEqual(conflicted.undo);
    expect(result.message).toContain('không hợp lệ');
  });

  it('clears stale undo snapshots when replacing a clean base with a newer revision', () => {
    const base = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const edited = editPersonalDraft(base, (draft) => ({ ...draft, title: 'Temporary title' }));
    const cleanWithHistory = editPersonalDraft(edited, (draft) => ({ ...draft, title: 'Plan' }));
    expect(cleanWithHistory.undo).toHaveLength(2);

    const latest = loadPersonalBase(cleanWithHistory, 'actor-a', view('Remote title', 2));

    expect(latest.draft?.title).toBe('Remote title');
    expect(latest.base?.revision).toBe(2);
    expect(latest.undo).toEqual([]);
  });

  it('reapplies nonconflicting stable-ID edits and requires explicit choices for same-field conflicts', () => {
    const base = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const changed = editPersonalDraft(base, (draft) => ({
      ...draft,
      document: { ...draft.document, groups: [{ ...draft.document.groups[0], title: 'Local group' }] },
    }));
    const remoteView = view('Remote title', 2);
    remoteView.document.groups[0].title = 'Remote group';
    const remote = receivePersonalRemote(changed, remoteView, changed.generation);

    expect(comparePersonalDraft({ title: base.base!.title, document: base.base!.document }, changed.draft!, remoteView).conflicts).toContain('document.groups:group-a.title');
    const withoutChoice = reapplyPersonalDraft(remote);
    expect(withoutChoice.draft?.title).toBe('Remote title');
    expect(withoutChoice.draft?.document.groups[0].title).toBe('Remote group');
    expect(withoutChoice.message).toContain('lựa chọn');

    const keepingGroup = reapplyPersonalDraft(remote, new Set(['document.groups:group-a.title']));
    expect(keepingGroup.draft?.document.groups[0].title).toBe('Local group');
    expect(keepingGroup.draft?.title).toBe('Remote title');
  });

  it('retries the frozen command body and id unchanged after an unknown save result', () => {
    const body = { commandId: 'cmd-save', expectedRevision: 7, title: 'Saved title', document: { placements: [{ id: 'stable-placement' }] } };
    const pending = startPersonalCommand(createPersonalDraftState('actor-a'), { commandId: 'cmd-save', method: 'PUT', path: '/api/my-roadmaps/plan', body });
    expect(retryPersonalCommand(pending)).toEqual({ commandId: 'cmd-save', method: 'PUT', path: '/api/my-roadmaps/plan', body });
    expect(retryPersonalCommand(pending)?.body).toBeDefined();
  });

  it('drops obsolete branch metadata from legacy drafts when removing either placement', () => {
    const routeA = personalPlacementId({ kind: 'CANONICAL', itemId: 'item-a' });
    const routeB = personalPlacementId({ kind: 'CANONICAL', itemId: 'item-b' });
    const document = {
      ...view().document,
      placements: [
        { id: routeA, ref: { kind: 'CANONICAL' as const, itemId: 'item-a' }, groupId: 'group-a', order: 0, importance: 'REQUIRED' as const, context: 'A', choiceMembership: { choiceSetId: 'choice-a', candidateId: 'candidate-a' } },
        { id: routeB, ref: { kind: 'CANONICAL' as const, itemId: 'item-b' }, groupId: 'group-a', order: 1, importance: 'REQUIRED' as const, context: 'B', branchId: 'branch-b', choiceMembership: { choiceSetId: 'choice-a', candidateId: 'candidate-b' } },
      ],
      choiceSets: [{ id: 'choice-a', title: 'Pick', required: true, candidates: [{ id: 'candidate-a', kind: 'ITEM' as const, placementId: routeA }, { id: 'candidate-b', kind: 'BRANCH' as const, branchId: 'branch-b' }] }],
      branches: [{ id: 'branch-b', title: 'B', choiceSetId: 'choice-a' }],
    };
    const result = removePersonalPlacement(document, routeA);
    expect(result.placements.map((item) => item.id)).toEqual([routeB]);
    expect(result.choiceSets).toEqual([]);
    expect(result.branches).toEqual([]);
    expect(result.placements[0]).toMatchObject({ order: 0, context: 'B' });
    expect(validatePersonalRoadmapDocument(result).errors).toEqual([]);
    const withoutLastBranchRoute = removePersonalPlacement(document, routeB);
    expect(withoutLastBranchRoute.branches).toEqual([]);
    expect(withoutLastBranchRoute.choiceSets).toEqual([]);
    expect(withoutLastBranchRoute.placements.map(item => item.id)).toEqual([routeA]);
    expect(validatePersonalRoadmapDocument(withoutLastBranchRoute).errors).toEqual([]);
  });

  it('normalizes sibling order and reparents children when removing a group', () => {
    const placementId = personalPlacementId({ kind: 'CANONICAL', itemId: 'item-a' });
    const document = {
      ...view().document,
      groups: [
        { id: 'root-a', title: 'A', order: 0 },
        { id: 'root-b', title: 'B', order: 1 },
        { id: 'child-a', title: 'Child', order: 0, parentId: 'root-a' },
      ],
      placements: [{ id: placementId, ref: { kind: 'CANONICAL' as const, itemId: 'item-a' }, groupId: 'root-a', order: 0, importance: 'REQUIRED' as const, context: '' }],
    };
    const result = removePersonalGroup(document, 'root-a', 'root-b');
    expect(result.groups).toEqual([{ id: 'root-b', title: 'B', order: 0 }, { id: 'child-a', title: 'Child', order: 1 }]);
    expect(result.placements[0].groupId).toBe('root-b');
    expect(validatePersonalRoadmapDocument(result).errors).toEqual([]);
  });

  it('ignores late reads across actors and stale generations, then rebases explicit intent', () => {
    const state = loadPersonalBase(createPersonalDraftState('actor-a', view().id), 'actor-a', view());
    const changed = editPersonalDraft(state, (draft) => ({ ...draft, title: 'Local title' }));
    expect(loadPersonalBase(changed, 'actor-b', view())).toBe(changed);
    expect(receivePersonalRemote(changed, view('Remote title', 2), 4)).toBe(changed);
    const remote = receivePersonalRemote(changed, view('Remote title', 2), 0);
    const rebased = reapplyPersonalDraft(remote, new Set(['title']));
    expect(rebased.base?.revision).toBe(2);
    expect(rebased.draft?.title).toBe('Local title');
  });
});
