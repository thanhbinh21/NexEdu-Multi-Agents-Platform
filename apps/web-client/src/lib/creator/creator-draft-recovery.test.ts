import { describe, expect, it } from 'vitest';
import { classifyLocalDraftRecovery } from './creator-draft-recovery';

describe('local Course draft recovery boundary', () => {
  const localDraft = { baseRevision: 4 };

  it('offers same-revision divergent edits for explicit recovery', () => {
    expect(classifyLocalDraftRecovery({
      localDraft,
      serverRevision: 4,
      localFingerprint: 'local',
      serverFingerprint: 'server',
      workflowStatus: 'CHANGES_REQUESTED',
    })).toBe('RECOVER');
  });

  it('preserves stale-revision edits as an explicit conflict recovery', () => {
    expect(classifyLocalDraftRecovery({
      localDraft,
      serverRevision: 5,
      localFingerprint: 'local',
      serverFingerprint: 'server',
      workflowStatus: 'CHANGES_REQUESTED',
    })).toBe('CONFLICT');
  });

  it('discards a local copy when it matches the server', () => {
    expect(classifyLocalDraftRecovery({
      localDraft,
      serverRevision: 5,
      localFingerprint: 'same',
      serverFingerprint: 'same',
      workflowStatus: 'CHANGES_REQUESTED',
    })).toBe('DISCARD');
  });

  it.each(['SUBMITTED', 'APPROVED'])('retains divergent edits while %s prevents recovery', (workflowStatus) => {
    expect(classifyLocalDraftRecovery({
      localDraft,
      serverRevision: 5,
      localFingerprint: 'local',
      serverFingerprint: 'server',
      workflowStatus,
    })).toBe('DEFER');
  });

  it('defers recovery decisions while workflow state is unavailable', () => {
    expect(classifyLocalDraftRecovery({
      localDraft,
      serverRevision: 5,
      localFingerprint: 'local',
      serverFingerprint: 'server',
      workflowStatus: null,
    })).toBe('DEFER');
  });
});
