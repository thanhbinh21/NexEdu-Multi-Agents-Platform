import { describe, expect, it } from 'vitest';
import { clearSubmittedDraft, mayReplayPendingTurnAfterLookup, settledCompanionDraft } from './companion-workspace-helpers';

describe('pending companion turn retry', () => {
  it('replays the exact pending request only after the owner lookup confirms absence', () => {
    expect(mayReplayPendingTurnAfterLookup({ success: false, code: 404 })).toBe(true);
    expect(mayReplayPendingTurnAfterLookup({ success: true, code: 200 })).toBe(false);
    expect(mayReplayPendingTurnAfterLookup({ success: false, code: 500 })).toBe(false);
    expect(mayReplayPendingTurnAfterLookup({ success: false, code: 0 })).toBe(false);
  });

  it('preserves a newer draft typed while retry lookup is pending', () => {
    expect(clearSubmittedDraft('original question', 'original question')).toBe('');
    expect(clearSubmittedDraft('original question\n', 'original question')).toBe('');
    expect(clearSubmittedDraft('new draft', 'original question')).toBe('new draft');
  });

  it('clears only pending metadata when a retry is confirmed and keeps the newer draft and source refs', () => {
    expect(settledCompanionDraft({ text: 'new draft', conversationId: 'conversation-id',
      contextRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.sql' }],
      pendingSubmit: { requestId: 'request-id' } }, 'original question')).toEqual({ mode: 'COMPANION', text: 'new draft',
      conversationId: 'conversation-id', contextRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.sql' }] });
    expect(settledCompanionDraft({ text: 'original question', conversationId: 'conversation-id',
      contextRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.sql' }] }, 'original question')).toBeNull();
  });
});
