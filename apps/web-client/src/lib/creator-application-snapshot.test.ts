import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cacheCreatorApplicationSnapshot,
  consumeCreatorApplicationSnapshot,
  peekCreatorApplicationSnapshot,
} from './creator-application-snapshot';

const snapshot = {
  request: null,
  eligibility: {
    eligible: false,
    role: 'CREATOR',
    accountStatus: 'ACTIVE',
    credentialStatus: 'REVOKED' as const,
    credential: null,
    applicationStatus: 'not_submitted',
    applicationId: null,
    applicationType: 'APPLICATION',
  },
};

afterEach(() => vi.useRealTimers());

describe('Creator application status handoff', () => {
  it('is isolated by account and can be consumed once', () => {
    cacheCreatorApplicationSnapshot('creator-1', snapshot);
    const handoff = peekCreatorApplicationSnapshot('creator-1');

    expect(handoff?.snapshot).toEqual(snapshot);
    expect(peekCreatorApplicationSnapshot('creator-2')).toBeNull();
    expect(consumeCreatorApplicationSnapshot('creator-2', handoff!.token)).toBe(false);
    expect(consumeCreatorApplicationSnapshot('creator-1', handoff!.token)).toBe(true);
    expect(peekCreatorApplicationSnapshot('creator-1')).toBeNull();
  });

  it('expires the navigation handoff so later visits fetch fresh status', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-20T00:00:00Z'));
    cacheCreatorApplicationSnapshot('creator-1', snapshot);

    vi.advanceTimersByTime(15_001);

    expect(peekCreatorApplicationSnapshot('creator-1')).toBeNull();
  });
});
