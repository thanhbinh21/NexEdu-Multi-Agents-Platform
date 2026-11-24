import { describe, expect, it } from 'vitest';
import { classifyBackgroundRecovery } from '../../../src/learning-operator/jobs/background-recovery.js';

describe('classifyBackgroundRecovery', () => {
  const safe = {
    checkpointSafe: true,
    providerDispatchState: 'NOT_SENT' as const,
    ownerDispatchState: 'NOT_SENT' as const,
    targetExpired: false,
    generationMatches: true,
  };

  it('retries only proven NOT_SENT work and preserves the logical delivery budget', () => {
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1 })).toEqual({ action: 'RETRY' });
  });

  it('dead letters after the bounded third execution attempt', () => {
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 3 })).toEqual({ action: 'DEAD_LETTER' });
  });

  it('never re-dispatches provider or owner uncertainty', () => {
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, providerDispatchState: 'UNKNOWN' })).toEqual({ action: 'COMPLETE_UNKNOWN' });
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, ownerDispatchState: 'UNKNOWN' })).toEqual({ action: 'COMPLETE_UNKNOWN' });
  });

  it('fences proven dispatch as UNKNOWN even when its checkpoint cannot be replayed', () => {
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, checkpointSafe: false,
      providerDispatchState: 'SENT' })).toEqual({ action: 'COMPLETE_UNKNOWN' });
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, checkpointSafe: false,
      providerDispatchState: 'UNKNOWN' })).toEqual({ action: 'COMPLETE_UNKNOWN' });
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, checkpointSafe: false,
      ownerDispatchState: 'SENT' })).toEqual({ action: 'HOLD_UNRESOLVED' });
  });

  it('holds generation mismatch until original expiry without rewriting generation', () => {
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, generationMatches: false })).toEqual({ action: 'HOLD_GENERATION' });
  });

  it('does not retry stale checkpoints, expired targets or missing journal proof', () => {
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, checkpointSafe: false })).toEqual({ action: 'HOLD_UNRESOLVED' });
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, targetExpired: true })).toEqual({ action: 'COMPLETE_EXPIRED' });
    expect(classifyBackgroundRecovery({ ...safe, executionAttempts: 1, providerDispatchState: 'UNAVAILABLE' })).toEqual({ action: 'HOLD_UNRESOLVED' });
  });
});
