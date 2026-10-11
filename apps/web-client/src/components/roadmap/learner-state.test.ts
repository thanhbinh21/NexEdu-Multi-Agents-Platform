import { describe, expect, it } from 'vitest';
import { applyReadResult, preservePendingEdit, retryUpdateFromLatest, withLatestRevision, type LearnerState } from './learner-state';

const base: LearnerState = {
  roadmapId: 'roadmap-a', actorId: 'actor-a', progress: null, phase: 'loading', busy: false,
  message: '', pendingEdit: null, conflict: false, dirty: false, requestVersion: 2,
};
const progress = { roadmapId: 'roadmap-a', revision: 7, statuses: {}, cursorItemId: null, choices: {}, skippedPlacementIds: [], notes: {}, evidenceType: 'SELF_REPORTED' as const, affectsMastery: false as const };

describe('roadmap learner state', () => {
  it('ignores a read started before a newer navigation or refresh', () => {
    const state = { ...base, requestVersion: 4 };
    const stale = { roadmapId: 'roadmap-a', actorId: 'actor-a', requestVersion: 3, result: { success: true, code: 200, message: '', data: progress, trace_id: '' } };
    expect(applyReadResult(state, stale)).toBe(state);
  });

  it('keeps the exact local edit after a failed or conflicting save', () => {
    const edit = { itemId: 'item-a', status: 'LEARNING' as const, placementId: 'placement-a', note: 'draft note' };
    const state = { ...base, pendingEdit: edit, busy: true };
    expect(preservePendingEdit(state, { success: false, code: 409, message: 'Revision conflict', data: null, trace_id: '' })).toMatchObject({
      pendingEdit: edit, conflict: true, busy: false,
    });
  });

  it('reapplies the preserved edit using the revision fetched by explicit retry', () => {
    const edit = { itemId: 'item-a', status: 'LEARNING' as const, placementId: 'placement-a', note: 'draft note' };
    expect(retryUpdateFromLatest(edit, { success: true, code: 200, message: '', data: { ...progress, revision: 12 }, trace_id: '' }))
      .toEqual({ ...edit, expectedRevision: 12 });
    expect(withLatestRevision(edit, 3)).toEqual({ ...edit, expectedRevision: 3 });
  });

  it('does not build a retry mutation when latest progress cannot be loaded', () => {
    const edit = { placementId: 'placement-a', note: 'draft note' };
    expect(retryUpdateFromLatest(edit, { success: false, code: 401, message: 'Session expired', data: null, trace_id: '' })).toBeNull();
  });

  it('keeps a pending edit when a fresh read arrives', () => {
    const edit = { cursorItemId: 'item-b' };
    const state = { ...base, pendingEdit: edit, dirty: true, requestVersion: 3 };
    const next = applyReadResult(state, {
      roadmapId: 'roadmap-a', actorId: 'actor-a', requestVersion: 3,
      result: { success: true, code: 200, message: '', trace_id: '', data: progress },
    });
    expect(next.progress).toEqual(progress);
    expect(next.pendingEdit).toBe(edit);
    expect(next.dirty).toBe(true);
  });
});
