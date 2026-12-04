import { describe, expect, it, vi } from 'vitest';
import { inspectPendingRoadmapAction, isSafeRoadmapPrepareCommand, pendingSubmitForConversation } from './companion-action-recovery-state';

const conversationId = '11111111-1111-4111-8111-111111111111';
const requestId = '22222222-2222-4222-8222-222222222222';
const turnId = '33333333-3333-4333-8333-333333333333';
const prepare = { requestId, expectedRevision: 7, goal: 'Create a SQL roadmap',
  operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const } };

describe('Companion action recovery state', () => {
  it('keeps the restored pending command bound to its original conversation after a workspace switch', () => {
    const pendingSubmit = { kind: 'ROADMAP_ACTION' as const, requestId, command: prepare };
    expect(pendingSubmitForConversation({ conversationId, pendingSubmit }, conversationId)).toEqual(pendingSubmit);
    expect(pendingSubmitForConversation({ conversationId, pendingSubmit }, '44444444-4444-4444-8444-444444444444')).toBeUndefined();
    expect(pendingSubmitForConversation({ conversationId, pendingSubmit }, undefined)).toBeUndefined();
  });

  it('retries only read lookups for a racing 404, then exposes NOT_FOUND for explicit continuation', async () => {
    const lookup = vi.fn()
      .mockResolvedValueOnce({ success: false, code: 404 })
      .mockResolvedValueOnce({ success: false, code: 404 })
      .mockResolvedValueOnce({ success: false, code: 404 });
    const readTurn = vi.fn();
    const wait = vi.fn(async () => {});

    await expect(inspectPendingRoadmapAction({ conversationId, requestId, lookup, readTurn, wait }))
      .resolves.toEqual({ kind: 'NOT_FOUND' });
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(readTurn).not.toHaveBeenCalled();
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it('keeps an accepted request pending when its turn detail is temporarily unreadable', async () => {
    const lookup = vi.fn().mockResolvedValue({ success: true, code: 200,
      data: { conversationId, turnId, revision: 8 } });
    const readTurn = vi.fn().mockResolvedValue(null);

    await expect(inspectPendingRoadmapAction({ conversationId, requestId, lookup, readTurn, wait: async () => {} }))
      .resolves.toEqual({ kind: 'UNREFRESHABLE_ACCEPTED' });
    expect(lookup).toHaveBeenCalledOnce();
    expect(readTurn).toHaveBeenCalledWith(turnId);
  });

  it('allows same-body replay only for idempotent CREATE and item-edit PREPARE bodies', () => {
    expect(isSafeRoadmapPrepareCommand(prepare)).toBe(true);
    expect(isSafeRoadmapPrepareCommand({ action: 'PREPARE_ITEM_EDIT', requestId, expectedRevision: 2,
      unifiedTurnId: turnId, operation: 'ITEM_ADD', recipe: { schemaVersion: 2, planId: conversationId, expectedRevision: 1,
        mode: 'ITEM_ADD', itemId: 'docker', sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker',
        groupId: '44444444-4444-4444-8444-444444444444', importance: 'RECOMMENDED' },
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } })).toBe(true);
    expect(isSafeRoadmapPrepareCommand({ recovery: true, requestId })).toBe(false);
    expect(isSafeRoadmapPrepareCommand({ action: 'SELECT_COMPOSED_ACTION', requestId })).toBe(false);
  });
});
