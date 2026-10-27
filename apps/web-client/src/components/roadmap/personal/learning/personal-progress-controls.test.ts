import { describe, expect, it } from 'vitest';
import { buildPersonalProgressChanges, mergePersonalProgressForm } from './personal-progress-controls';

describe('personal progress form refresh', () => {
  it('adopts remote values when the form has no unsaved edits', () => {
    expect(mergePersonalProgressForm(
      { status: 'LEARNING', note: 'old', skipped: false },
      { status: 'LEARNING', note: 'old', skipped: false },
      { status: 'COMPLETED', note: 'new', skipped: true },
    )).toEqual({ values: { status: 'COMPLETED', note: 'new', skipped: true }, dirty: false, conflicts: [] });
  });

  it('keeps locally edited values when the form has unsaved edits', () => {
    expect(mergePersonalProgressForm(
      { status: 'REVIEWED', note: 'local edit', skipped: false },
      { status: 'LEARNING', note: 'old', skipped: false },
      { status: 'COMPLETED', note: 'remote edit', skipped: true },
    )).toEqual({ values: { status: 'REVIEWED', note: 'local edit', skipped: true }, dirty: true, conflicts: ['status', 'note'] });
  });

  it('adopts a remote status during a local note edit and does not save the stale status', () => {
    const baseline = { status: 'LEARNING' as const, note: 'old', skipped: false };
    const local = { ...baseline, note: 'my note edit' };
    const remote = { ...baseline, status: 'COMPLETED' as const };
    const merged = mergePersonalProgressForm(local, baseline, remote);

    expect(merged).toEqual({
      values: { status: 'COMPLETED', note: 'my note edit', skipped: false },
      dirty: true,
      conflicts: [],
    });
    expect(buildPersonalProgressChanges(merged.values, remote, 'canonical.topic-a')).toEqual({
      placementContext: { placementId: 'canonical.topic-a', note: 'my note edit', skipped: false },
    });
  });
});
