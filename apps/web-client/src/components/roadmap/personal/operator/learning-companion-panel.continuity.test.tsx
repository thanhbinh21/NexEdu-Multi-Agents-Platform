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

  it('keeps an unbound legacy clone proposal unknown and readback-only', () => {
    const flow = { kind: 'PENDING', status: 'UNKNOWN', sourceTitle: 'Backend', sourceRoadmapId: 'roadmap.backend',
      commandId: '00000000-0000-4000-8000-000000000031' } as const;

    expect(markCloneLookupOnly(flow)).toEqual({ ...flow, lookupOnly: true });
  });

  it('claims one automatic proposal lookup per turn until the user explicitly checks again', () => {
    const attempted = new Set<string>();
    const conversationId = '00000000-0000-4000-8000-000000000041';
    const turnId = '00000000-0000-4000-8000-000000000042';

    expect(claimCloneProposalLookup(attempted, conversationId, turnId)).toBe(true);
    expect(claimCloneProposalLookup(attempted, conversationId, turnId)).toBe(false);
    expect(claimCloneProposalLookup(attempted, '00000000-0000-4000-8000-000000000043', turnId)).toBe(true);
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
