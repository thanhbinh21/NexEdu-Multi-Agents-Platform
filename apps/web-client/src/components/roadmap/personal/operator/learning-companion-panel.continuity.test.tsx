import type { ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { Provider } from 'react-redux';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { setUser } from '@/lib/redux/authSlice';
import { makeStore } from '@/lib/redux/store';
import type { CompanionConversationView, CompanionTurnView } from '@lms/types';
import { claimCloneProposalLookup, hasActiveCompanionClone, markCloneLookupOnly } from './companion-clone-state';
import { cloneDecisionTurnIds, companionCompositionProgressSummary, companionPendingTurnMessage, companionComposedCloneCandidates, companionComposedCloneSelectionRequest, companionComposedActionSelectionRequest, companionComposedCloneSelection, companionEditHandoffHref, companionSettledModelNarrative, companionSettledReadProjection, companionSettledResult, parseCompanionClonePreview } from './companion-workspace-helpers';
import { AgentWorkspace } from './agent-workspace';
import { AgentChatTimeline, type AgentChatTimelineProps } from './agent-chat-timeline';
import { formatContextScope, formatContextType } from './companion-context-picker';
import { formatCompanionDisplayText } from './companion-markdown';
import { InferenceRecoveryStatus } from './inference-recovery-status';

describe('durable inference recovery feedback', () => {
  it('offers public roadmap navigation on a reloaded unknown turn without a retry action', () => {
    const props = {
      conversationId: 'conversation-1', cloneFlows: {}, unavailableImages: new Set<string>(),
      conversation: { turns: [{ turnId: 'turn-1', status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', mode: 'ASK',
        harness: { state: 'FAILED', reason: 'UNAVAILABLE' } }] },
    } as unknown as AgentChatTimelineProps;
    const html = renderToStaticMarkup(<AgentChatTimeline {...props} />);
    expect(html).toContain('Hệ thống không tự gửi lại lượt này.');
    expect(html).toContain('href="/roadmaps">Khám phá Roadmap</a>');
    expect(html).not.toMatch(/Gemini|OpenRouter|HTTP 503|Gửi lại lượt hỏi/u);
  });

  it('renders safe backup progress after reload without claiming a native write', () => {
    expect(renderToStaticMarkup(<InferenceRecoveryStatus />)).toBe('');
    const running = renderToStaticMarkup(<InferenceRecoveryStatus recovery={{ mode: 'BACKUP', state: 'RUNNING' }} />);
    expect(running).toContain('role="status"');
    expect(running).toContain('Đang sử dụng dịch vụ dự phòng');
    const completed = renderToStaticMarkup(<InferenceRecoveryStatus recovery={{ mode: 'BACKUP', state: 'COMPLETED' }} />);
    expect(completed).toContain('Nội dung AI được tạo bằng dịch vụ dự phòng.');
    const failed = renderToStaticMarkup(<InferenceRecoveryStatus recovery={{ mode: 'BACKUP', state: 'FAILED' }} />);
    expect(failed).toContain('Chưa thể hoàn tất yêu cầu.');
    for (const html of [running, completed, failed]) {
      expect(html).not.toMatch(/Gemini|OpenRouter|HTTP|đã lưu/u);
    }
  });
});

describe('source picker labels', () => {
  it('labels an item by its public or owned roadmap source', () => {
    expect(formatContextType({ kind: 'ITEM', id: 'item.python' })).toBe('Mục học công khai');
    expect(formatContextType({ kind: 'ITEM', id: 'item.python', roadmapId: 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f' }))
      .toBe('Mục học riêng tư');
  });
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/my-roadmaps/operator',
}));

vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  PublicPageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  PublicState: ({ title }: { title: string }) => <p role="status">{title}</p>,
}));

function renderPanel(authenticated: boolean) {
  const store = makeStore();
  if (authenticated) {
    store.dispatch(setUser({
      user: { id: 'learner-1', email: 'learner@example.test', name: 'Learner', username: null, role: 'LEARNER' },
      sessionRevision: 'test-revision',
    }));
  }

  return renderToStaticMarkup(<Provider store={store}><AgentWorkspace catalog={null} /></Provider>);
}

function renderOperatorPanel(authenticated: boolean) {
  return renderPanel(authenticated);
}

describe('Learning Companion initial render continuity', () => {
  it('keeps the first server render identical before and after client auth restoration', () => {
    const unauthenticatedMarkup = renderPanel(false);
    const authenticatedMarkup = renderPanel(true);

    expect(unauthenticatedMarkup).toBe(authenticatedMarkup);
    expect(unauthenticatedMarkup).toContain('role="status"');
    expect(unauthenticatedMarkup).toContain('Đang kiểm tra phiên đăng nhập');
    expect(unauthenticatedMarkup).not.toContain('href="/login"');
    expect(unauthenticatedMarkup).not.toContain('Chưa có hội thoại nào được lưu.');
  });

  it('keeps the pending public-roadmap fallback title readable in Vietnamese', () => {
    const source = readFileSync(new URL('./companion-workspace-helpers.ts', import.meta.url), 'utf8');

    expect(source).toContain("publicRoadmap: 'Lộ trình công khai'");
    expect(source).not.toContain('Lá»™ trÃ¬nh cÃ´ng khai');
  });

  it('projects only settled read candidates for the current conversation without exposing checkpoint fingerprints', () => {
    const conversationId = '00000000-0000-4000-8000-000000000101';
    const turnId = '00000000-0000-4000-8000-000000000102';
    const turn = {
      turnId, revision: 4, status: 'COMPLETED', answerPurpose: 'CATALOG_LOOKUP',
      result: { groundingStatus: 'GROUNDED', readView: { version: 1, searchCapability: 'search_public_roadmaps',
        queryFingerprint: 'a'.repeat(64), complete: false, nextCursor: 'opaque-cursor', candidates: [{
          id: 'roadmap.python', type: 'PUBLIC_ROADMAP', scope: 'PUBLIC', kind: 'SKILL_BASED', title: 'Lộ trình Python',
          status: 'SUPPORTED', revisionOrFingerprint: 'b'.repeat(64), matchedItems: [{
            itemRef: { kind: 'ITEM', id: 'item.python.variables' }, title: 'Biến và kiểu dữ liệu', matchBasis: 'TITLE',
          }],
        }] } },
    } as unknown as CompanionTurnView;
    const conversation = { conversationId, turns: [turn] } as unknown as CompanionConversationView;
    expect(companionSettledReadProjection(turn, conversation, conversationId)).toEqual({ complete: false, candidates: [{
      title: 'Lộ trình Python', id: 'roadmap.python', type: 'PUBLIC_ROADMAP', kind: 'SKILL_BASED',
      status: 'SUPPORTED', matchedItems: ['Biến và kiểu dữ liệu'],
    }] });
    expect(JSON.stringify(companionSettledReadProjection(turn, conversation, conversationId))).not.toMatch(/fingerprint|opaque-cursor|item\.python/u);
    expect(companionSettledReadProjection({ ...turn, status: 'UNKNOWN' } as CompanionTurnView, conversation, conversationId)).toBeNull();
    expect(companionSettledReadProjection(turn, { ...conversation, conversationId: '00000000-0000-4000-8000-000000000103' }, conversationId)).toBeNull();
    expect(companionSettledReadProjection({ ...turn, contextSummary: [{ providerDisposition: 'LOCAL_ONLY' }] } as CompanionTurnView, conversation, conversationId)).toBeNull();
    expect(companionSettledReadProjection(turn, { ...conversation, turns: [{ ...turn, revision: turn.revision + 1 }] } as CompanionConversationView, conversationId)).toBeNull();
  });

  it('hides an attached result payload until its turn is settled', () => {
    const result = { blocks: [{ text: 'hidden checkpoint content', evidence: 'GENERAL', citationRefs: [] }],
      supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL' } as unknown as CompanionTurnView['result'];

    expect(companionSettledResult({ status: 'UNKNOWN', result } as CompanionTurnView)).toBeUndefined();
    expect(companionSettledResult({ status: 'COMPLETED', result } as CompanionTurnView)).toBe(result);
  });

  it('keeps grounded model narrative separate and hides it when the answer is not grounded', () => {
    const narrative = { targetRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.python' }], blocks: [{
      text: 'Lộ trình tập trung vào Python.', evidence: 'GROUNDED', citationRefs: ['source-python'],
    }] };
    const turn = { status: 'COMPLETED', result: { groundingStatus: 'GROUNDED', modelNarrative: narrative } } as unknown as CompanionTurnView;

    expect(companionSettledModelNarrative(turn)).toBe(narrative);
    expect(companionSettledModelNarrative({ ...turn, result: { ...turn.result!, groundingStatus: 'GENERAL' } })).toBeUndefined();
    expect(companionSettledModelNarrative({ ...turn, status: 'UNKNOWN' })).toBeUndefined();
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

  it('projects only safe composition progress and resolves the exact selected candidate title', () => {
    const turn = {
      composition: {
        version: 1, id: '00000000-0000-4000-8000-000000000051', revision: 3, status: 'WAITING_CONFIRMATION',
        origin: { conversationId: '00000000-0000-4000-8000-000000000052', turnId: '00000000-0000-4000-8000-000000000051', conversationRevision: 2 },
        displayedSetFingerprint: 'a'.repeat(64),
        selection: { operation: 'CLONE', ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' }, sourceFingerprint: 'b'.repeat(64) },
        steps: [
          { id: 'read', kind: 'READ', state: 'COMPLETED' },
          { id: 'confirm', kind: 'AWAIT_CONFIRMATION', state: 'WAITING_CONFIRMATION' },
        ],
      },
      result: { readView: { version: 1, searchCapability: 'search_public_roadmaps', queryFingerprint: 'c'.repeat(64), complete: true,
        candidates: [{ id: 'roadmap.backend', type: 'PUBLIC_ROADMAP', scope: 'PUBLIC', kind: 'ROLE_BASED', title: 'Backend Engineering',
          status: 'SUPPORTED', revisionOrFingerprint: 1, matchedItems: [] }] } },
    } as unknown as CompanionTurnView;

    expect(companionCompositionProgressSummary(turn)).toEqual({
      statusLabel: 'Chờ bạn xác nhận', operationLabel: 'Sao chép lộ trình công khai', sourceTitle: 'Backend Engineering',
      steps: [{ key: 'read', label: 'Đọc lộ trình phù hợp', statusLabel: 'Đã hoàn tất' },
        { key: 'confirm', label: 'Chờ bạn xác nhận', statusLabel: 'Chờ bạn xác nhận' }],
    });
    expect(JSON.stringify(companionCompositionProgressSummary(turn))).not.toContain('sourceFingerprint');
    const receipt = { kind: 'RECEIPT', planId: 'p', title: 'T', commandId: 'c', sourceTitle: 'Backend Engineering', sourceRoadmapId: 'roadmap.backend', proposalId: 'x' } as unknown as Parameters<typeof companionCompositionProgressSummary>[1];
    const done = companionCompositionProgressSummary(turn, receipt);
    expect(done?.statusLabel).toBe('Đã hoàn tất');
    expect(done?.steps.every(step => step.statusLabel === 'Đã hoàn tất')).toBe(true);
    expect(companionCompositionProgressSummary(turn, { ...receipt, sourceRoadmapId: 'roadmap.other' } as typeof receipt)?.statusLabel).toBe('Chờ bạn xác nhận');
  });

  it('offers only public candidates from the exact waiting composition and conversation', () => {
    const conversationId = '00000000-0000-4000-8000-000000000061';
    const turnId = '00000000-0000-4000-8000-000000000062';
    const turn = {
      turnId, revision: 5, status: 'COMPLETED',
      composition: {
        version: 1, id: turnId, revision: 3, status: 'WAITING_INPUT',
        origin: { conversationId, turnId, conversationRevision: 4 },
        displayedSetFingerprint: 'a'.repeat(64),
        steps: [{ id: 'choose', kind: 'CHOOSE', state: 'WAITING_INPUT' }],
      },
      result: { readView: { version: 1, searchCapability: 'search_public_roadmaps', queryFingerprint: 'b'.repeat(64), complete: true,
        candidates: [
          { id: 'roadmap.backend', type: 'PUBLIC_ROADMAP', scope: 'PUBLIC', kind: 'ROLE_BASED', title: 'Backend Engineering',
            status: 'SUPPORTED', revisionOrFingerprint: 'c'.repeat(64), matchedItems: [] },
          { id: '00000000-0000-4000-8000-000000000063', type: 'MY_ROADMAP', scope: 'OWNED', title: 'Private plan',
            status: 'ACTIVE', revisionOrFingerprint: 2, matchedItems: [] },
        ] } },
    } as unknown as CompanionTurnView;

    expect(companionComposedCloneCandidates(turn, conversationId).map(candidate => candidate.id)).toEqual(['roadmap.backend']);
    expect(companionComposedCloneCandidates(turn, '00000000-0000-4000-8000-000000000064')).toEqual([]);
    expect(companionComposedCloneCandidates({ ...turn, composition: { ...turn.composition!, selection: {
      operation: 'CLONE', ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' }, sourceFingerprint: 'c'.repeat(64),
    } } }, conversationId)).toEqual([]);
  });

  it('binds clone selection to the current conversation, turn, composition, and displayed candidate set', () => {
    const conversationId = '00000000-0000-4000-8000-000000000071';
    const turnId = '00000000-0000-4000-8000-000000000072';
    const requestId = '00000000-0000-4000-8000-000000000073';
    const turn = {
      turnId, revision: 5, status: 'COMPLETED',
      composition: {
        version: 1, id: turnId, revision: 3, status: 'WAITING_INPUT',
        origin: { conversationId, turnId, conversationRevision: 4 },
        displayedSetFingerprint: 'a'.repeat(64),
        steps: [{ id: 'choose', kind: 'CHOOSE', state: 'WAITING_INPUT' }],
      },
      result: { readView: { version: 1, searchCapability: 'search_public_roadmaps', queryFingerprint: 'b'.repeat(64), complete: true,
        candidates: [{ id: 'roadmap.backend', type: 'PUBLIC_ROADMAP', scope: 'PUBLIC', kind: 'ROLE_BASED', title: 'Backend Engineering',
          status: 'SUPPORTED', revisionOrFingerprint: 'c'.repeat(64), matchedItems: [] }] } },
    } as unknown as CompanionTurnView;
    const conversation = { conversationId, revision: 7 } as CompanionConversationView;

    expect(companionComposedCloneSelectionRequest(conversation, turn, 'roadmap.backend', requestId)).toEqual({
      action: 'SELECT_COMPOSED_ACTION', requestId, expectedRevision: 7,
      selection: { originTurnId: turnId, expectedTurnRevision: 5, compositionRevision: 3,
        displayedSetFingerprint: 'a'.repeat(64), ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' } },
      operation: 'CLONE',
    });
    expect(companionComposedCloneSelectionRequest(conversation, turn, 'roadmap.other', requestId)).toBeNull();
    expect(companionComposedCloneSelectionRequest({ ...conversation, conversationId: '00000000-0000-4000-8000-000000000074' }, turn, 'roadmap.backend', requestId)).toBeNull();
  });

  it('resumes only the exact server-selected public clone from its origin turn', () => {
    const conversationId = '00000000-0000-4000-8000-000000000081';
    const turnId = '00000000-0000-4000-8000-000000000082';
    const turn = {
      turnId, status: 'COMPLETED',
      composition: {
        version: 1, id: turnId, revision: 4, status: 'WAITING_CONFIRMATION',
        origin: { conversationId, turnId, conversationRevision: 4 },
        selection: { operation: 'CLONE', ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' }, sourceFingerprint: 'd'.repeat(64) },
        steps: [{ id: 'prepare', kind: 'PREPARE', state: 'WAITING_CONFIRMATION' }],
      },
      result: { readView: { candidates: [{ id: 'roadmap.backend', type: 'PUBLIC_ROADMAP', title: 'Backend Engineering' }] } },
    } as unknown as CompanionTurnView;

    expect(companionComposedCloneSelection(turn, conversationId)).toEqual({
      sourceRoadmapId: 'roadmap.backend', sourceTitle: 'Backend Engineering',
    });
    expect(companionComposedCloneSelection(turn, '00000000-0000-4000-8000-000000000083')).toBeNull();
    expect(companionComposedCloneSelection({ ...turn, status: 'UNKNOWN' }, conversationId)).toBeNull();
    for (const status of ['CANCELLED', 'EXPIRED', 'FAILED', 'UNKNOWN', 'PARTIAL'] as const) {
      expect(companionComposedCloneSelection({ ...turn, composition: { ...turn.composition!, status } }, conversationId)).toBeNull();
    }
  });

  it('binds CREATE and APPEND to exact public selections, consent, and owned destination revision', () => {
    const conversationId = '00000000-0000-4000-8000-000000000091';
    const turnId = '00000000-0000-4000-8000-000000000092';
    const requestId = '00000000-0000-4000-8000-000000000093';
    const turn = {
      turnId, revision: 5, status: 'COMPLETED',
      composition: {
        version: 1, id: turnId, revision: 3, status: 'WAITING_INPUT',
        origin: { conversationId, turnId, conversationRevision: 4 },
        displayedSetFingerprint: 'a'.repeat(64),
        steps: [{ id: 'choose', kind: 'CHOOSE', state: 'WAITING_INPUT' }],
      },
      result: { readView: { version: 1, searchCapability: 'search_public_roadmaps', queryFingerprint: 'b'.repeat(64), complete: true,
        candidates: [{ id: 'roadmap.python', type: 'PUBLIC_ROADMAP', scope: 'PUBLIC', kind: 'SKILL_BASED', title: 'Python',
          status: 'SUPPORTED', revisionOrFingerprint: 'c'.repeat(64), matchedItems: [] }] } },
    } as unknown as CompanionTurnView;
    const conversation = { conversationId, revision: 7 } as CompanionConversationView;
    const consent = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const };
    const destination = { kind: 'APPEND' as const, planId: '00000000-0000-4000-8000-000000000094', expectedRevision: 6 };

    expect(companionComposedActionSelectionRequest(conversation, turn, 'roadmap.python', requestId, 'CREATE', consent)).toMatchObject({
      action: 'SELECT_COMPOSED_ACTION', operation: 'CREATE', expectedRevision: 7, operatorConsent: consent,
      selection: { originTurnId: turnId, expectedTurnRevision: 5, compositionRevision: 3,
        displayedSetFingerprint: 'a'.repeat(64), ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.python' } },
    });
    expect(companionComposedActionSelectionRequest(conversation, turn, 'roadmap.python', requestId, 'APPEND', consent, destination)).toMatchObject({
      operation: 'APPEND', operatorConsent: consent, destination,
      selection: { ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.python' } },
    });
    expect(companionComposedActionSelectionRequest(conversation, turn, 'roadmap.python', requestId, 'APPEND', consent)).toBeNull();
    expect(companionComposedActionSelectionRequest(conversation, turn, 'roadmap.python', requestId, 'CREATE')).toBeNull();
  });

  it('offers a read-and-explicit-choice handoff only for supported update and remove intents', () => {
    const turn = (attemptedOperation: 'UPDATE' | 'REMOVE' | 'OTHER', status = 'COMPLETED') => ({
      status, actionDecision: { kind: 'UNSUPPORTED', attemptedOperation, message: 'safe message' },
    } as unknown as CompanionTurnView);

    expect(companionEditHandoffHref(turn('REMOVE'))).toBe('/my-roadmaps/operator?view=tasks&edit=1&assisted=1&operation=REMOVE_PLACEMENTS');
    expect(companionEditHandoffHref(turn('UPDATE'))).toBe('/my-roadmaps/operator?view=tasks&edit=1&assisted=1');
    expect(companionEditHandoffHref(turn('OTHER'))).toBeNull();
    expect(companionEditHandoffHref(turn('REMOVE', 'UNKNOWN'))).toBeNull();
  });
});

describe('Operator and Companion panel regressions', () => {
  it('keeps Operator deep-link server markup identical before and after auth restoration', () => {
    const guest = renderOperatorPanel(false);
    const authenticated = renderOperatorPanel(true);
    expect(guest).toBe(authenticated);
    expect(guest).toContain('Đang kiểm tra phiên đăng nhập');
    expect(guest).not.toContain('Chưa tìm thấy yêu cầu đã gửi');
  });

  it('does not show action progress for a chat turn without composition and keeps valid CHAT composition progress', () => {
    const withoutComposition = { status: 'QUEUED', harness: { phase: 'CHAT' } } as unknown as CompanionTurnView;
    expect(companionCompositionProgressSummary(withoutComposition)).toBeNull();
    expect(companionPendingTurnMessage('QUEUED')).toBe('Yêu cầu đang được xử lý…');

    const withComposition = { status: 'COMPLETED', harness: { phase: 'CHAT' }, composition: {
      id: 'turn-1', origin: { conversationId: 'conversation-1', turnId: 'turn-1' }, status: 'WAITING_INPUT',
      steps: [{ id: 'step-1', kind: 'CHOOSE', state: 'WAITING_INPUT' }],
    } } as unknown as CompanionTurnView;
    expect(companionCompositionProgressSummary(withComposition)?.statusLabel).toBe('Cần thêm thông tin');
  });

  it('localizes and bounds selected context scope copy', () => {
    expect(formatContextScope('MY_ROADMAP', 'Personal roadmap with 7 canonical placements; private content is omitted.'))
      .toBe('Lộ trình cá nhân gồm 7 môn học; thông tin riêng tư được bảo vệ.');
    expect(formatContextScope('PUBLIC_ROADMAP', 'internal provider scope')).toBe('Thông tin đã được kiểm tra.');
  });

  it('hides raw inline citation UUIDs in Companion prose while preserving code blocks and supporting source links', () => {
    const refId = 'd993a3a7-8a04-4ccd-8ccb-bd13e5b78c84';
    const sources = [{ kind: 'SKILL' as const, sourceId: 'roadmap.python', title: 'Python', href: '/roadmaps/python', citationRefs: [refId] }];

    const cleaned = formatCompanionDisplayText(
      `Đoạn trước cho biết if/else ở giai đoạn "Cú pháp" [${refId}].\n\`\`\`python\n# [${refId}]\nprint(1)\n\`\`\``,
      { citationRefs: [refId], supportingSources: sources },
    );
    expect(cleaned).toContain('ở giai đoạn "Cú pháp".');
    expect(cleaned).not.toContain(`"Cú pháp" [${refId}]`);
    expect(cleaned).toContain(`# [${refId}]`);

    const mapped = formatCompanionDisplayText(
      `Xem hướng dẫn [${refId}].`,
      { citationRefs: [], supportingSources: sources },
    );
    expect(mapped).toBe('Xem hướng dẫn [1].');

    const timelineSource = readFileSync(new URL('./agent-chat-timeline.tsx', import.meta.url), 'utf8');
    const helpersSource = readFileSync(new URL('./companion-workspace-helpers.ts', import.meta.url), 'utf8');
    expect(timelineSource).toContain('formatCompanionDisplayText');
    expect(timelineSource).not.toContain('>{source.id}<');
    expect(timelineSource).not.toContain('>{skillId}<');
    expect(helpersSource).toContain("UNKNOWN: 'Chưa xác định được kết quả'");
  });
});
