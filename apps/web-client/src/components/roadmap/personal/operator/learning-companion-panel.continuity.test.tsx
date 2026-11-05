import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { setUser } from '@/lib/redux/authSlice';
import { makeStore } from '@/lib/redux/store';
import type { CompanionConversationView } from '@lms/types';
import { claimCloneProposalLookup, hasActiveCompanionClone, markCloneLookupOnly } from './companion-clone-state';
import { cloneDecisionTurnIds, LearningCompanionPanel, parseCompanionClonePreview } from './learning-companion-panel';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

function renderPanel(authenticated: boolean) {
  const store = makeStore();
  if (authenticated) {
    store.dispatch(setUser({
      user: { id: 'learner-1', email: 'learner@example.test', name: 'Learner', username: null, role: 'LEARNER' },
      sessionRevision: 'test-revision',
    }));
  }

  return renderToStaticMarkup(<Provider store={store}><LearningCompanionPanel /></Provider>);
}

describe('Learning Companion initial render continuity', () => {
  it('keeps the first server render identical before and after client auth restoration', () => {
    const unauthenticatedMarkup = renderPanel(false);
    const authenticatedMarkup = renderPanel(true);

    expect(unauthenticatedMarkup).toBe(authenticatedMarkup);
    expect(unauthenticatedMarkup).toContain('role="status"');
    expect(unauthenticatedMarkup).toContain('Đang kiểm tra phiên đăng nhập');
    expect(unauthenticatedMarkup).not.toContain('href="/login"');
  });

  it('keeps a clone action active when the per-turn browser hint is missing', () => {
    const conversation = {
      turns: [{
        turnId: '00000000-0000-4000-8000-000000000031',
        status: 'COMPLETED',
        actionDecision: { kind: 'PREPARE_ROADMAP', destination: { kind: 'CLONE', sourceRoadmapId: 'roadmap.backend' } },
      }],
    } as unknown as CompanionConversationView;

    const originatingTurns = cloneDecisionTurnIds(conversation);
    expect(originatingTurns).toEqual(['00000000-0000-4000-8000-000000000031']);
    expect(hasActiveCompanionClone({}, originatingTurns)).toBe(true);
  });

  it('recovers a native clone from the server pending-action when the decision and local hint are absent', () => {
    const conversationId = '00000000-0000-4000-8000-000000000044';
    const turnId = '00000000-0000-4000-8000-000000000045';
    const conversation = {
      conversationId,
      turns: [{
        turnId,
        status: 'UNKNOWN',
        pendingAction: {
          version: 1, lane: 'NATIVE_CLONE', operation: 'CLONE',
          origin: { conversationId, turnId }, targetRefs: [], expiresAt: '2026-11-02T12:00:00.000Z', state: 'UNKNOWN',
          proposalId: '00000000-0000-4000-8000-000000000046', proposalRequestId: turnId,
          sourceRoadmapId: 'roadmap.backend', sourceFingerprint: 'a'.repeat(64),
        },
      }],
    } as unknown as CompanionConversationView;

    expect(cloneDecisionTurnIds(conversation)).toEqual([turnId]);
    expect(hasActiveCompanionClone({}, cloneDecisionTurnIds(conversation))).toBe(true);
  });

  it('keeps an unbound legacy clone proposal unknown and readback-only', () => {
    const flow = { kind: 'PENDING', status: 'UNKNOWN', sourceTitle: 'Backend', sourceRoadmapId: 'roadmap.backend',
      commandId: '00000000-0000-4000-8000-000000000031' } as const;

    expect(markCloneLookupOnly(flow)).toEqual({ ...flow, lookupOnly: true });
  });

  it('waits for the exact conversation clone-storage snapshot before claiming automatic recovery', () => {
    const attempted = new Set<string>();
    const conversationId = '00000000-0000-4000-8000-000000000041';
    const turnId = '00000000-0000-4000-8000-000000000042';

    expect(claimCloneProposalLookup(attempted, conversationId, turnId, false)).toBe(false);
    expect(attempted.size).toBe(0);
    expect(claimCloneProposalLookup(attempted, conversationId, turnId, true)).toBe(true);
    expect(claimCloneProposalLookup(attempted, conversationId, turnId, true)).toBe(false);
    expect(claimCloneProposalLookup(attempted, '00000000-0000-4000-8000-000000000043', turnId, true)).toBe(true);
  });

  it('accepts a rebuilt preview only for the exact source, proposal, and fingerprint', () => {
    const preview = {
      mode: 'CLONE', title: 'Backend', sourceRoadmapId: 'roadmap.backend', sourceFingerprint: 'a'.repeat(64),
      proposalId: '00000000-0000-4000-8000-000000000032', document: { placements: [], groups: [] },
      initialSelectedChoices: {}, warnings: [],
    };
    expect(parseCompanionClonePreview(preview, 'roadmap.backend', preview.proposalId)).toEqual(preview);
    expect(parseCompanionClonePreview(preview, 'roadmap.react', preview.proposalId)).toBeNull();
    expect(parseCompanionClonePreview({ ...preview, proposalId: 'different-proposal' }, 'roadmap.backend', preview.proposalId)).toBeNull();
    expect(parseCompanionClonePreview({ ...preview, sourceFingerprint: 'invalid' }, 'roadmap.backend', preview.proposalId)).toBeNull();
  });
});
