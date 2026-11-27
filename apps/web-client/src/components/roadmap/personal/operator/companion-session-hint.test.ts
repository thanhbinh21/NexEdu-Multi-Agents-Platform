import { describe, expect, it } from 'vitest';
import { clearPendingImageTurn, readCompanionSessionHint, serializeCompanionSessionHint, type PendingImageTurn } from './companion-session-hint';

const conversationId = '00000000-0000-4000-8000-000000000001';
const body: PendingImageTurn = {
  requestId: '00000000-0000-4000-8000-000000000002',
  expectedRevision: 3,
  text: 'Help me understand this code',
  imageRefs: [{ attachmentId: '00000000-0000-4000-8000-000000000003' }],
  imageConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
};

describe('companion image turn session hint', () => {
  it('round-trips the exact pending image body and keeps legacy hints readable', () => {
    const hint = { conversationId, pendingImageTurn: body };
    expect(readCompanionSessionHint(serializeCompanionSessionHint(hint))).toEqual(hint);
    expect(readCompanionSessionHint(JSON.stringify({ conversationId }))).toEqual({ conversationId });
    expect(readCompanionSessionHint(JSON.stringify({ conversationId, acceptedTurnId: body.requestId })))
      .toEqual({ conversationId, acceptedTurnId: body.requestId });
  });

  it('clears only the pending image payload and rejects non-image/private-context payloads', () => {
    const cleared = clearPendingImageTurn({ conversationId, acceptedTurnId: body.requestId, pendingImageTurn: body });
    expect(cleared).toEqual({ conversationId, acceptedTurnId: body.requestId });
    expect(readCompanionSessionHint(serializeCompanionSessionHint(cleared))).toEqual(cleared);
    expect(readCompanionSessionHint(JSON.stringify({ conversationId, pendingImageTurn: { ...body, contextRefs: [{ kind: 'ITEM', id: 'private.context' }] } }))?.pendingImageTurn)
      .toBeUndefined();
  });
});
