import { describe, expect, it } from 'vitest';
import {
  isCreatorPackLifecycleMutationOutcomeUncertain,
  isCreatorPackLifecycleRecoverySource,
} from '../../apps/web-client/src/lib/creator-pack-lifecycle-recovery';

const baseIntent = {
  action: 'WITHDRAW' as const,
  versionId: 'version-1',
  sourceVersion: 4,
  userId: 'creator-1',
  userRole: 'CREATOR',
  expectedUpdatedAt: '2026-10-03T10:00:00.000Z',
  reason: 'Rights review requested continued correction.',
  commandId: 'lifecycle-command-1',
};

describe('Creator Pack lifecycle recovery source', () => {
  it('allows the same withdrawal command to reach server replay after its state timestamp changed', () => {
    expect(isCreatorPackLifecycleRecoverySource(baseIntent, {
      id: 'version-1',
      version: 4,
      ownerId: 'creator-1',
      status: 'WITHDRAWN',
      updatedAt: '2026-10-03T10:01:00.000Z',
    })).toBe(true);
  });

  it('lets the owner command resolve a changed withdrawal revision instead of silently dropping its command ID', () => {
    expect(isCreatorPackLifecycleRecoverySource(baseIntent, {
      id: 'version-1',
      version: 4,
      ownerId: 'creator-1',
      status: 'PUBLISHED',
      updatedAt: '2026-10-03T10:01:00.000Z',
    })).toBe(true);
  });

  it('allows a restore replay against the same withdrawn source after its lifecycle timestamp changed', () => {
    expect(isCreatorPackLifecycleRecoverySource({ ...baseIntent, action: 'RESTORE' }, {
      id: 'version-1',
      version: 4,
      ownerId: 'creator-1',
      status: 'WITHDRAWN',
      updatedAt: '2026-10-03T10:01:00.000Z',
    })).toBe(true);
  });

  it('rejects a source whose identity, owner, version, or lifecycle state no longer matches', () => {
    const source = {
      id: 'version-1',
      version: 4,
      ownerId: 'creator-1',
      status: 'WITHDRAWN',
      updatedAt: '2026-10-03T10:01:00.000Z',
    };

    expect(isCreatorPackLifecycleRecoverySource(baseIntent, { ...source, id: 'version-2' })).toBe(false);
    expect(isCreatorPackLifecycleRecoverySource(baseIntent, { ...source, ownerId: 'creator-2' })).toBe(false);
    expect(isCreatorPackLifecycleRecoverySource(baseIntent, { ...source, version: 5 })).toBe(false);
    expect(isCreatorPackLifecycleRecoverySource(baseIntent, { ...source, status: 'DRAFT' })).toBe(false);
  });
});

describe('Creator Pack lifecycle mutation outcomes', () => {
  it('keeps transport/server and bodyless 2xx responses uncertain', () => {
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: false, code: 0, data: null })).toBe(true);
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: false, code: 503, data: null })).toBe(true);
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: false, code: 200, data: null })).toBe(true);
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: true, code: 201, data: null })).toBe(true);
  });

  it('treats a definite owner rejection as resolved and a validated response as confirmed', () => {
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: false, code: 409, data: null })).toBe(false);
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: false, code: 403, data: null })).toBe(false);
    expect(isCreatorPackLifecycleMutationOutcomeUncertain({ success: true, code: 201, data: { id: 'version-1' } })).toBe(false);
  });
});
