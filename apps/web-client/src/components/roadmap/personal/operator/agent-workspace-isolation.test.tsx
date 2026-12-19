import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { aiUnifiedArtifactViewV1Schema, type AiCriterionArtifactViewV1, type AiStudySessionViewV1, type CompanionConversationView, type OperatorCapabilities, type OperatorTaskView, type RoadmapCatalogSnapshot } from '@lms/types';
import { AgentChatTimeline } from './agent-chat-timeline';
import type { AgentChatTimelineProps } from './agent-chat-timeline';
import { RoadmapWorkflowCard } from './roadmap-workflow-card';
import { CompanionMarkdown, formatCompanionDisplayText } from './companion-markdown';
import { CriterionVerificationSection, canRevealCoachExplanation, canRespondToStudyStage, legacyFocusSourceLabel, readUnifiedWorkspaceFocus, readUnifiedWorkspaceFocusOutcome, safeFocusErrorMessage, studyQuizTopicResultLabel, studyResponseActionLabel, studySummaryAction } from './unified-workspace-focus';
import { operatorOutcomeMessage, operatorTaskNeedsRecovery, operatorVisibleStatus } from './learning-operator-state';
import {
  resolveWorkspaceHeaderTitle,
  shouldPersistOperatorTaskDraft,
  shouldRenderStandaloneOperatorTask,
  shouldRestoreOperatorDraftTask,
} from './agent-workspace-state';
import {
  computeScrollTopAfterPrepend,
  isTimelineNearBottom,
  resolveNextStickToBottomState,
  shouldShowScrollToLatestButton,
} from './agent-timeline-scroll';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

describe('unified focus readback', () => {
  const actorId = 'actor-a';
  const conversationId = '11111111-1111-4111-8111-111111111111';
  const otherConversationId = '22222222-2222-4222-8222-222222222222';
  const focus = { kind: 'artifact', id: '33333333-3333-4333-8333-333333333333' } as const;
  const artifact = {
    schemaVersion: 1, id: focus.id, conversationId, revision: 2, kind: 'KNOWLEDGE_ANALYSIS', status: 'AVAILABLE',
    createdAt: '2026-12-03T08:00:00.000Z', expiresAt: '2099-12-04T08:00:00.000Z',
    resultHash: 'a'.repeat(64), title: 'Kết quả học SQL', summary: 'Bản tóm tắt', body: 'Nội dung', sources: [], limitations: [],
  };

  it('requests only the actor-bound conversation path and discards a mismatched readback', async () => {
    const signal = new AbortController().signal;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ success: true, code: 200, message: '', data: { ...artifact, conversationId: otherConversationId } }))
      .mockResolvedValueOnce(Response.json({ success: true, code: 200, message: '', data: artifact }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(readUnifiedWorkspaceFocus(actorId, conversationId, focus, signal)).resolves.toBeNull();
      await expect(readUnifiedWorkspaceFocus(actorId, conversationId, focus, signal)).resolves.toEqual({ kind: 'artifact', data: artifact });
      expect(fetchMock).toHaveBeenCalledWith(`/api/learning-companion/conversations/${conversationId}/artifacts/${focus.id}`, expect.objectContaining({
        method: 'GET', cache: 'no-store', signal, headers: { 'x-expected-user-id': actorId },
      }));
    } finally { vi.unstubAllGlobals(); }
  });

  it('ignores a previously authorized response after navigation aborts its focus read', async () => {
    const controller = new AbortController();
    vi.stubGlobal('fetch', vi.fn(async () => {
      controller.abort();
      return Response.json({ success: true, code: 200, message: '', data: artifact });
    }));
    try {
      await expect(readUnifiedWorkspaceFocus(actorId, conversationId, focus, controller.signal)).resolves.toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('preserves the status code so permission loss can stop polling and clear prior content', async () => {
    const fetchMock = vi.fn(async () => Response.json({
      success: false, code: 403, message: 'private owner detail', data: null, trace_id: 'trace',
    }, { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(readUnifiedWorkspaceFocusOutcome(actorId, conversationId, focus, new AbortController().signal))
        .resolves.toEqual({ kind: 'failure', code: 403 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it('cross-checks a missing task against the actor-scoped task list before giving up', async () => {
    const task = {
      schemaVersion: 1, id: focus.id, conversationId, revision: 2, createdAt: '2026-12-03T08:00:00.000Z',
      kind: 'KNOWLEDGE_ANALYST', status: 'RUNNING',
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ success: false, code: 404, message: 'missing', data: null, trace_id: '' }, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ success: true, code: 200, message: '', data: { schemaVersion: 1, items: [task], nextCursor: null }, trace_id: '' }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(readUnifiedWorkspaceFocusOutcome(actorId, conversationId, { kind: 'job', id: focus.id }, new AbortController().signal))
        .resolves.toEqual({ kind: 'success', result: { kind: 'job', data: task } });
      expect(fetchMock).toHaveBeenNthCalledWith(2,
        '/api/learning-companion/tasks?limit=50&conversationId=11111111-1111-4111-8111-111111111111',
        expect.objectContaining({ method: 'GET' }));
    } finally { vi.unstubAllGlobals(); }
  });

  it('lets a revealed Coach answer complete the session summary stage', () => {
    expect(canRespondToStudyStage('QUESTION')).toBe(true);
    expect(canRespondToStudyStage('FEEDBACK')).toBe(true);
    expect(canRespondToStudyStage('REVEALED')).toBe(true);
    expect(canRespondToStudyStage('SUMMARY')).toBe(false);
    expect(studyResponseActionLabel('REVEALED')).toBe('Kết thúc & xem tổng kết');
  });

  it('keeps explanation available after the second Coach response while respecting the stage and pending state', () => {
    const session = {
      schemaVersion: 1, sessionVersion: 2, id: focus.id, conversationId, revision: 8, status: 'ACTIVE', stage: 'FEEDBACK',
      createdAt: '2026-12-03T08:00:00.000Z', expiresAt: '2099-12-04T08:00:00.000Z',
      question: { id: 'question-1', prompt: 'Explain the answer.' }, currentQuestionAttemptCount: 2,
      questionTarget: 4, currentQuestionIndex: 1,
    } as AiStudySessionViewV1;
    expect(canRevealCoachExplanation(session)).toBe(true);
    expect(canRevealCoachExplanation({ ...session, currentQuestionAttemptCount: 1 })).toBe(false);
    expect(canRevealCoachExplanation({ ...session, pendingTurnId: 'turn-1' })).toBe(false);
    expect(canRevealCoachExplanation({ ...session, stage: 'REVEALED' })).toBe(false);
    expect(canRevealCoachExplanation({ ...session, stage: 'SUMMARY' })).toBe(false);
    expect(canRevealCoachExplanation({ ...session, status: 'COMPLETED' })).toBe(false);
  });

  it('maps focus failures to safe status copy and never renders raw service messages', () => {
    const privateMessage = 'database password=private; SQL details';
    const safe = safeFocusErrorMessage({ code: 409, message: privateMessage });
    expect(safe).toBe('Nội dung đã thay đổi. Hãy tải lại rồi thử lại.');
    expect(safe).not.toContain(privateMessage);
    expect(safeFocusErrorMessage({ code: 418, message: privateMessage })).not.toContain(privateMessage);
    const topicError = (reason: string) => safeFocusErrorMessage({ code: 400, data: { reason }, message: privateMessage });
    expect(topicError('STUDY_TOPIC_REQUIRED')).toBe('Bạn muốn ôn tập chủ đề nào?');
    expect(topicError('STUDY_TOPIC_UNSUPPORTED')).toContain('NexEdu hiện chưa hỗ trợ chủ đề này.');
    expect(topicError(privateMessage)).not.toContain(privateMessage);
  });

  it('uses a generic label when legacy source display metadata is absent', () => {
    const entityId = 'private-entity-id';
    const locator = 'private.locator.name';
    const label = legacyFocusSourceLabel({
      schemaVersion: 1, refId: 'private-ref-id', sourceOwner: 'CATALOG', entityId,
      sectionLocator: locator, contentFingerprint: 'a'.repeat(64),
    });
    expect(label).toBe('Nguồn NexEdu chưa thể xác minh');
    expect(label).not.toContain(entityId);
    expect(label).not.toContain(locator);
  });

  it('offers the completed Coach summary with its selected session reference', () => {
    const session = {
      schemaVersion: 1, id: focus.id, conversationId, revision: 5, status: 'COMPLETED', stage: 'SUMMARY',
      createdAt: '2026-12-03T08:00:00.000Z', expiresAt: '2099-12-04T08:00:00.000Z',
      summary: 'Tổng kết phiên ôn tập.',
    } as AiStudySessionViewV1;
    expect(studySummaryAction(session)).toEqual({ sessionId: focus.id, summary: 'Tổng kết phiên ôn tập.' });
    expect(studySummaryAction({ ...session, status: 'ACTIVE' })).toBeNull();
  });

  it('describes one correct answer as a result from this session, not mastery', () => {
    expect(studyQuizTopicResultLabel({ correctCount: 1, wrongCount: 0, unansweredCount: 0 })).toBe('Đúng trong phiên này');
    expect(studyQuizTopicResultLabel({ correctCount: 1, wrongCount: 1, unansweredCount: 0 })).toBe('Cần luyện thêm');
    expect(studyQuizTopicResultLabel({ correctCount: 0, wrongCount: 0, unansweredCount: 1 })).toBe('Chưa kiểm tra đủ');
  });
});

const fullCapabilities = {
  enabled: true,
  executionMode: 'OPERATOR',
  allowApply: true,
  createAuthorized: true,
  bounds: { skills: 3, calls: 2, tools: 4, activeMs: 60000 },
  supportedKinds: ['GOAL_TO_SKILLS', 'EDIT_OWNED_ROADMAP'],
} as unknown as OperatorCapabilities;

const sampleCatalog = {
  dataset: {
    roadmaps: [
      {
        id: 'roadmap.sql',
        title: 'SQL',
        kind: 'SKILL_BASED',
        slug: 'sql',
        description: 'Học SQL từ cơ bản đến nâng cao',
        scope: {
          audience: 'Người mới bắt đầu SQL',
          inScope: ['SELECT', 'JOIN'],
          outOfScope: [],
          entryAssumptions: [],
        },
        coverageManifest: { requirements: [] },
      },
    ],
    items: [],
  },
} as unknown as RoadmapCatalogSnapshot;

function makeCompletedOperatorTask(overrides: Partial<OperatorTaskView> = {}): OperatorTaskView {
  const taskId = 'ad2fb431-5e04-89e5-ba19-97fce436b6ef';
  const operationId = '552b3ae6-b357-8411-bdc5-edb7066fb131';
  const planId = 'fa1662c1-a9e1-444d-b9cc-ed54fff9f58c';
  const recipeHash = 'b'.repeat(64);
  const effectiveHash = 'c'.repeat(64);
  const receiptRef = '8'.repeat(64);
  return {
    taskId,
    revision: 6,
    kind: 'GOAL_TO_SKILLS',
    executionMode: 'OPERATOR',
    status: 'COMPLETED',
    reviewedGoal: 'tạo cho tôi 1 lộ trình chỉ học về database thôi',
    budget: { reservedUsdMicros: '0', actualUsdMicros: '0' },
    counters: { decisions: 1, tools: 1 },
    messages: [
      { id: 'm-1', role: 'user', text: 'tạo cho tôi 1 lộ trình chỉ học về database thôi', createdAt: '2026-11-25T23:42:00.000Z' },
      { id: 'm-2', role: 'assistant', text: 'Mình đã chuẩn bị các Skill liên quan có trong Catalog.', createdAt: '2026-11-25T23:43:00.000Z' },
    ],
    proposal: {
      operationId,
      revision: 1,
      operationStatus: 'COMMITTED',
      title: 'Lộ trình học Database',
      skillRoadmapIds: ['roadmap.sql'],
      document: {
        planNote: '',
        groups: [{ id: 'g1', title: 'Nền tảng SQL', order: 0 }],
        branches: [],
        placements: [],
        privateItems: [],
        relations: [],
        choiceSets: [],
      },
      recipeHash,
      effectiveHash,
    },
    outcome: {
      kind: 'COMPLETE',
      planId,
      reason: 'OWNER_READBACK_VERIFIED',
      committedRevision: 1,
      currentRevision: 1,
    },
    pendingAction: {
      version: 1,
      lane: 'OPERATOR',
      operation: 'CREATE',
      origin: {
        conversationId: 'dc85d5c2-5737-4457-8ea7-f9e6e43fca48',
        turnId: '51922a12-d4fd-4360-b833-606e37856986',
      },
      targetRefs: [{ kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }],
      expiresAt: '2026-11-27T06:42:22.103Z',
      state: 'COMPLETED',
      taskId,
      taskRevision: 6,
      operationId,
      proposalRevision: 1,
      recipeHash,
      effectiveHash,
      verification: {
        status: 'VERIFIED',
        receiptRef,
        proofRef: operationId,
        appliedRevision: 1,
      },
    },
    harness: {
      version: 1,
      runId: taskId,
      phase: 'OWNER_VERIFY',
      state: 'COMPLETED',
      availability: 'AVAILABLE',
      dispatchCertainty: 'SENT',
      resultStatus: 'OWNER_VERIFIED',
    },
    toolTrace: [{ name: 'search_skills', status: 'data', sourceRefs: ['ROADMAP:roadmap.sql'] }],
    ...overrides,
  };
}

function makeConversation(conversationId: string): CompanionConversationView {
  return {
    conversationId,
    status: 'ACTIVE',
    revision: 2,
    nextCursor: null,
    turns: [
      {
        turnId: 'turn-sql-1',
        sequence: 1,
        status: 'COMPLETED',
        revision: 1,
        createdAt: '2026-11-26T05:00:00.000Z',
        inputText: 'Giải thích khi nào dùng LEFT JOIN trong SQL.',
        result: {
          groundingStatus: 'GENERAL',
          blocks: [
            { text: 'LEFT JOIN lấy tất cả bản ghi từ bảng bên trái.', evidence: 'GENERAL', citationRefs: [] },
          ],
          supportingSources: [],
          relatedResources: [],
        },
      },
    ],
  };
}

const noopHandlers = {
  busy: false,
  pending: false,
  proposalTitle: '',
  selectedSkills: [],
  proposalEdited: false,
  previewLabels: {} as Record<string, string>,
  previewResolutions: undefined,
  previewCatalogComplete: true,
  outcomeMessage: '',
  onEditProposal: vi.fn(),
  onReviseProposal: vi.fn(),
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
  onRecover: vi.fn(),
  onRefresh: vi.fn(),
  onArchive: vi.fn(),
};

function renderChatTimeline(overrides: Partial<AgentChatTimelineProps> = {}) {
  const props: AgentChatTimelineProps = {
    actorId: 'learner-1',
    authReady: true,
    loading: false,
    conversation: null,
    conversationId: '',
    catalog: sampleCatalog,
    companionEnabled: true,
    companionActionsEnabled: true,
    operatorCapabilities: fullCapabilities,
    cloneFlows: {},
    busy: false,
    actionPending: false,
    activeTurnPending: false,
    hasPending: false,
    optimisticTurn: null,
    hasPendingFeedback: false,
    unavailableImages: new Set<string>(),
    turnsLoading: false,
    actionRead: 0,
    error: '',
    operatorTask: null,
    operatorWorkflowHandlers: noopHandlers,
    operatorCommandError: '',
    operatorRecoveryNotFound: false,
    onRetryRecoveryLookup: vi.fn(),
    onLoadOlderTurns: vi.fn(),
    onStartAction: vi.fn(),
    onQuickPrompt: vi.fn(),
    onRetryTurn: vi.fn(),
    onSetUnavailableImage: vi.fn(),
    onSaveCloneFlow: vi.fn(),
    onConfirmClone: vi.fn(),
    onCancelClone: vi.fn(),
    onCheckClone: vi.fn(),
    onPrepareClone: vi.fn(),
    onSelectComposedClone: vi.fn(),
    onOpenComposedOperatorSelection: vi.fn(),
    onPrepareRoadmapRecovery: vi.fn(),
    onOpenRoadmapDecision: vi.fn(),
    onSelectFeedbackTask: vi.fn(),
    onSelectSharedTask: vi.fn(),
    onPracticeReveal: vi.fn(),
  };
  return renderToStaticMarkup(<AgentChatTimeline {...props} {...overrides} />);
}

describe('NexEdu AI workspace', () => {
  it('renders four named start actions with a short function description', () => {
    const html = renderChatTimeline();
    for (const [action, label, description] of [
      ['chat', 'Hỏi đáp', 'Trao đổi về kiến thức công nghệ'],
      ['roadmap', 'Tạo lộ trình', 'Chia mục tiêu thành các mốc học'],
      ['analysis', 'Phân tích', 'Chọn nội dung cần phân tích'],
      ['study', 'Ôn tập', 'Ôn theo mục tiêu hoặc nguồn đã chọn'],
    ]) {
      expect(html).toContain(`data-testid="workspace-entry-${action}"`);
      expect(html).toContain(`aria-label="${label}"`);
      expect(html).toContain(description);
    }
  });

});

describe('Unified Item edit proposal', () => {
  it('renders the preview action for a completed Item update without a create decision', () => {
    const conversation = makeConversation('conversation-sql');
    conversation.turns[0]!.actionDecision = { kind: 'PREPARE_ITEM_EDIT', operation: 'ITEM_UPDATE',
      summary: 'Review SQL context from the selected Coach and Analyst results.',
      target: { kind: 'MY_ROADMAP', planId: '11111111-1111-4111-8111-111111111111', expectedRevision: 6 } };
    const html = renderChatTimeline({ conversation, conversationId: conversation.conversationId,
      onOpenItemEditDecision: vi.fn() });
    expect(html).toContain('Đề xuất chỉnh sửa My Roadmap');
    expect(html).toContain('Chuẩn bị bản xem trước chỉnh sửa');
    expect(renderChatTimeline({ conversation, companionActionsEnabled: false,
      onOpenItemEditDecision: vi.fn() })).not.toContain('Chuẩn bị bản xem trước chỉnh sửa');
  });
});

describe('RoadmapWorkflowCard status consistency (Bug #4)', () => {
  it('renders single verified COMPLETE status without UNKNOWN or APPLIED_THEN_CHANGED warnings', () => {
    const task = makeCompletedOperatorTask();
    const html = renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={task}
        actorId="learner-1"
        capabilities={fullCapabilities}
        catalog={sampleCatalog}
        {...noopHandlers}
        outcomeMessage={operatorOutcomeMessage(task)}
      />,
    );

    expect(html).toContain('Đã hoàn tất');
    expect(html).toContain('Đã lưu và xác minh My Roadmap mới.');
    expect(html).not.toContain('Chưa xác định được kết quả');
    expect(html).not.toContain('Đã áp dụng nhưng dữ liệu đã thay đổi sau đó');
    expect(html).not.toContain('Đang kiểm tra kết quả để xác minh an toàn.');
    expect(html).not.toContain('Kiểm tra trạng thái lại');
  });

  it('never shows COMPLETE verified green card together with APPLIED_THEN_CHANGED recovery alert even if pendingAction is UNKNOWN', () => {
    const task = makeCompletedOperatorTask({
      pendingAction: {
        ...makeCompletedOperatorTask().pendingAction!,
        state: 'UNKNOWN',
        verification: { status: 'UNKNOWN', receiptRef: '8'.repeat(64), appliedRevision: 1 },
      },
    });
    const html = renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={task}
        actorId="learner-1"
        capabilities={fullCapabilities}
        catalog={sampleCatalog}
        {...noopHandlers}
        outcomeMessage={operatorOutcomeMessage(task)}
      />,
    );

    expect(html).not.toContain('Đã áp dụng nhưng dữ liệu đã thay đổi sau đó');
    const hasGreenSaved = html.includes('Đã lưu và xác minh My Roadmap mới.');
    const hasRecoveryAlert = html.includes('Chưa xác minh đầy đủ kết quả');
    expect(hasGreenSaved && hasRecoveryAlert).toBe(false);
  });

  it('renders APPLIED_THEN_CHANGED and APPLIED_THEN_LEARNING_CHANGED with single post-apply notice and no UNKNOWN/recovery conflict', () => {
    for (const kind of ['APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'] as const) {
      const task = makeCompletedOperatorTask({
        outcome: {
          kind,
          planId: 'fa1662c1-a9e1-444d-b9cc-ed54fff9f58c',
          reason: 'OWNER_REVISION_CHANGED',
          committedRevision: 1,
          currentRevision: 2,
        },
        pendingAction: {
          ...makeCompletedOperatorTask().pendingAction!,
          state: 'PARTIAL',
          verification: {
            status: 'APPLIED_THEN_CHANGED',
            receiptRef: '8'.repeat(64),
            proofRef: '552b3ae6-b357-8411-bdc5-edb7066fb131',
            appliedRevision: 1,
          },
        },
      });
      expect(operatorTaskNeedsRecovery(task)).toBe(false);
      expect(operatorVisibleStatus(task)).not.toBe('UNKNOWN');

      const html = renderToStaticMarkup(
        <RoadmapWorkflowCard
          task={task}
          actorId="learner-1"
          capabilities={fullCapabilities}
          catalog={sampleCatalog}
          {...noopHandlers}
          outcomeMessage={operatorOutcomeMessage(task)}
        />,
      );

      expect(html).toContain('Mở lộ trình đã lưu');
      expect(html).not.toContain('Đã lưu và xác minh My Roadmap mới.');
      expect(html).not.toContain('Chưa xác định được kết quả');
      expect(html).not.toContain('Đang kiểm tra kết quả để xác minh an toàn.');
      expect(html).not.toContain('chưa có lộ trình nào được xác minh là đã lưu');
    }
  });

  it('renders genuine UNKNOWN / APPLIED_UNVERIFIED recovery without verified or applied-then-changed contradictions', () => {
    const unknownTask = makeCompletedOperatorTask({
      status: 'UNKNOWN',
      outcome: { kind: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' },
      pendingAction: {
        ...makeCompletedOperatorTask().pendingAction!,
        state: 'UNKNOWN',
        verification: { status: 'UNKNOWN' },
      },
      harness: {
        ...makeCompletedOperatorTask().harness!,
        state: 'UNKNOWN',
        resultStatus: 'UNKNOWN',
      },
    });
    const html = renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={unknownTask}
        actorId="learner-1"
        capabilities={fullCapabilities}
        catalog={sampleCatalog}
        {...noopHandlers}
        outcomeMessage={operatorOutcomeMessage(unknownTask)}
      />,
    );
    expect(html).toContain('Chưa xác định được kết quả');
    expect(html).toContain('Chưa xác minh đầy đủ kết quả');
    expect(html).toContain('Kiểm tra trạng thái lại');
    expect(html).not.toContain('Đã lưu và xác minh My Roadmap mới.');
    expect(html).not.toContain('Đã áp dụng nhưng dữ liệu đã thay đổi sau đó');
  });
});

describe('Conversation / Draft / Task isolation & Scroll state (Bugs #1, #2, #3)', () => {
  it('renders one minimal NexEdu AI status when persisted and optimistic turns overlap during timeline refresh', () => {
    const text = 'Giải thích JOIN trong SQL.';
    const conversation = {
      conversationId: 'ab1d8645-0e99-477d-ab6b-89b3717c2b16',
      status: 'ACTIVE',
      revision: 3,
      nextCursor: null,
      turns: [{
        turnId: 'turn-pending',
        sequence: 1,
        status: 'RUNNING',
        revision: 1,
        createdAt: '2026-11-29T12:00:00.000Z',
        inputText: text,
      }],
    } as unknown as CompanionConversationView;
    const html = renderChatTimeline({
      loading: true,
      conversation,
      conversationId: conversation.conversationId,
      activeTurnPending: true,
      activeTurnId: 'turn-pending',
      optimisticTurn: { text, contexts: [], status: 'SENDING' },
    });

    expect(html.match(/NexEdu AI đang trả lời\.\.\./gu) ?? []).toHaveLength(1);
    expect(html.match(/Giải thích JOIN trong SQL\./gu) ?? []).toHaveLength(1);
    expect(html).not.toContain('Đang kiểm tra trạng thái trợ lý');
    expect(html).not.toContain('AI đang suy nghĩ và soạn câu trả lời');
    expect(html).not.toContain('rounded-2xl border border-border/60 bg-card/70');
  });

  it('keeps an uncertain reply neutral and exposes only the existing safe retry action', () => {
    const html = renderChatTimeline({
      optimisticTurn: {
        text: 'Câu hỏi đã gửi',
        contexts: [],
        status: 'UNKNOWN',
        message: 'Chưa xác định được kết quả. Hãy tra lại trạng thái trước khi thử lại.',
      },
    });

    expect(html).toContain('Chưa nhận được phản hồi.');
    expect(html).toContain('Thử lại');
    expect(html).not.toContain('Chưa xác định được kết quả. Hãy tra lại trạng thái');
    expect(html).not.toContain('bg-destructive/5');
  });

  it('never renders an unrelated standalone operatorTask inside an active Companion conversation', () => {
    const convAId = 'ab1d8645-0e99-477d-ab6b-89b3717c2b16';
    const unrelatedTask = makeCompletedOperatorTask(); // belongs to dc85d5c2-...
    const html = renderToStaticMarkup(
      <AgentChatTimeline
        actorId="learner-1"
        authReady={true}
        loading={false}
        conversation={makeConversation(convAId)}
        conversationId={convAId}
        catalog={sampleCatalog}
        companionEnabled={true}
        companionActionsEnabled={true}
        operatorCapabilities={fullCapabilities}
        cloneFlows={{}}
        busy={false}
        actionPending={false}
        activeTurnPending={false}
        hasPending={false}
        optimisticTurn={{
          text: 'Mở đầu bằng câu hỏi tối ưu truy vấn.',
          contexts: [{ ref: { kind: 'MY_ROADMAP', id: 'private-roadmap' }, title: 'My Roadmap riêng tư', providerDisposition: 'LOCAL_ONLY' }],
          status: 'UNKNOWN',
          message: 'Chưa xác định được kết quả.',
        }}
        hasPendingFeedback={false}
        unavailableImages={new Set()}
        turnsLoading={false}
        actionRead={0}
        error=""
        operatorTask={unrelatedTask}
        operatorWorkflowHandlers={noopHandlers}
        operatorCommandError=""
        operatorRecoveryNotFound={false}
        onRetryRecoveryLookup={vi.fn()}
        onLoadOlderTurns={vi.fn()}
        onStartAction={vi.fn()}
        onQuickPrompt={vi.fn()}
        onRetryTurn={vi.fn()}
        onSetUnavailableImage={vi.fn()}
        onSaveCloneFlow={vi.fn()}
        onConfirmClone={vi.fn()}
        onCancelClone={vi.fn()}
        onCheckClone={vi.fn()}
        onPrepareClone={vi.fn()}
        onSelectComposedClone={vi.fn()}
        onOpenComposedOperatorSelection={vi.fn()}
        onPrepareRoadmapRecovery={vi.fn()}
        onOpenRoadmapDecision={vi.fn()}
        onSelectFeedbackTask={vi.fn()}
        onSelectSharedTask={vi.fn()}
        onPracticeReveal={vi.fn()}
      />,
    );

    expect(html).toContain('LEFT JOIN');
    expect(html).not.toContain('Lộ trình học Database');
    expect(html).not.toContain('tạo cho tôi 1 lộ trình chỉ học về database thôi');
    expect(html).not.toContain('Tiến trình lập lộ trình');
    expect(html).not.toContain('Xuống mới nhất');
    expect(html).toContain('Mở đầu bằng câu hỏi tối ưu truy vấn.');
    expect(html).toContain('Chưa nhận được phản hồi.');
    expect(html).not.toContain('Nguồn đã chọn:');
    expect(html).toContain('Thử lại');
  });

  it('prevents OPERATOR draft hydration into Companion conversations and protects header title', () => {
    const unrelatedTask = makeCompletedOperatorTask();
    expect(shouldRestoreOperatorDraftTask({
      requestedTaskId: undefined,
      requestedConversationId: 'ab1d8645-0e99-477d-ab6b-89b3717c2b16',
      activeConversationId: 'ab1d8645-0e99-477d-ab6b-89b3717c2b16',
      draftTaskId: unrelatedTask.taskId,
      currentTaskId: '',
    })).toBe(false);

    expect(shouldRestoreOperatorDraftTask({
      requestedTaskId: undefined,
      requestedConversationId: undefined,
      activeConversationId: 'ab1d8645-0e99-477d-ab6b-89b3717c2b16',
      draftTaskId: unrelatedTask.taskId,
      currentTaskId: '',
    })).toBe(false);

    expect(shouldRestoreOperatorDraftTask({
      requestedTaskId: undefined,
      requestedConversationId: undefined,
      activeConversationId: '',
      draftTaskId: unrelatedTask.taskId,
      currentTaskId: '',
    })).toBe(true);

    expect(shouldRenderStandaloneOperatorTask({
      operatorTask: unrelatedTask,
      conversationId: 'ab1d8645-0e99-477d-ab6b-89b3717c2b16',
      linkedInConversation: false,
    })).toBe(false);

    expect(shouldRenderStandaloneOperatorTask({
      operatorTask: unrelatedTask,
      conversationId: '',
      linkedInConversation: false,
    })).toBe(true);

    expect(resolveWorkspaceHeaderTitle({
      operatorTask: unrelatedTask,
      showStandaloneOperator: false,
    })).toBe('NexEdu Learning Copilot');

    expect(shouldPersistOperatorTaskDraft(unrelatedTask.taskId, unrelatedTask, false)).toBe(false);
    expect(shouldPersistOperatorTaskDraft(unrelatedTask.taskId, unrelatedTask, true)).toBe(true);
    expect(shouldPersistOperatorTaskDraft(unrelatedTask.taskId, { status: 'WAITING_CONFIRMATION' }, false)).toBe(true);
  });

  it('keeps "Xuống mới nhất" deterministic and preserves scroll position when prepending older history', () => {
    expect(isTimelineNearBottom({ scrollHeight: 1200, scrollTop: 700, clientHeight: 400 }, 120)).toBe(true);
    expect(isTimelineNearBottom({ scrollHeight: 1200, scrollTop: 500, clientHeight: 400 }, 120)).toBe(false);

    expect(shouldShowScrollToLatestButton({
      isAtBottom: false,
      stickToBottom: true,
      loading: false,
      hasContent: true,
      isOverflowing: true,
      programmaticScrollActive: false,
    })).toBe(false);

    expect(shouldShowScrollToLatestButton({
      isAtBottom: false,
      stickToBottom: false,
      loading: false,
      hasContent: true,
      isOverflowing: true,
      programmaticScrollActive: true,
    })).toBe(false);

    expect(shouldShowScrollToLatestButton({
      isAtBottom: false,
      stickToBottom: false,
      loading: false,
      hasContent: true,
      isOverflowing: true,
      programmaticScrollActive: false,
    })).toBe(true);

    expect(computeScrollTopAfterPrepend({
      previousScrollHeight: 1000,
      previousScrollTop: 60,
      nextScrollHeight: 1650,
    })).toBe(710);

    expect(resolveNextStickToBottomState({
      currentStickToBottom: true,
      nearBottom: false,
      scrollTop: 451,
      previousScrollTop: 429,
    })).toBe(true);
    expect(resolveNextStickToBottomState({
      currentStickToBottom: true,
      nearBottom: false,
      scrollTop: 320,
      previousScrollTop: 429,
    })).toBe(false);
    expect(resolveNextStickToBottomState({
      currentStickToBottom: false,
      nearBottom: true,
      scrollTop: 700,
      previousScrollTop: 500,
    })).toBe(true);
    expect(resolveNextStickToBottomState({
      currentStickToBottom: false,
      nearBottom: false,
      scrollTop: 350,
      previousScrollTop: 300,
    })).toBe(false);
  });

  it('renders criterionVerification cleanly for RECOMMEND and DEFER without SSRC wording and preserves historical artifacts', () => {
    const verification: AiCriterionArtifactViewV1 = {
      methodVersion: 'criterion-evidence-v2',
      packetHash: 'a'.repeat(64),
      assessmentHash: 'b'.repeat(64),
      asOf: '2026-12-03T08:00:00.000Z',
      options: [
        { id: 'pg-16', productId: 'postgresql', release: '16' },
        { id: 'pg-17', productId: 'postgresql', release: '17' },
      ],
      criteria: [{ id: 'c1', text: 'Native JSON_TABLE support' }],
      evidence: [{
        id: 'ev-17',
        url: 'https://www.postgresql.org/docs/17/release-17.html',
        publisherKey: 'postgresql-docs',
        productId: 'postgresql',
        release: '17',
        metadataBasis: 'PINNED_URL',
      }],
      cells: [
        {
          optionId: 'pg-16',
          criterionId: 'c1',
          rawVerdict: 'SUPPORTED',
          effectiveVerdict: 'INSUFFICIENT',
          anchors: [],
          reasonSummaries: ['Chưa có trích đoạn xác thực cho phương án này.'],
        },
        {
          optionId: 'pg-17',
          criterionId: 'c1',
          rawVerdict: 'SUPPORTED',
          effectiveVerdict: 'SUPPORTED',
          anchors: [{
            evidenceId: 'ev-17',
            quote: 'PostgreSQL 17 supports JSON_TABLE.',
            relation: 'SUPPORTS',
            valid: true,
            resolvedSpan: { start: 0, end: 34 },
            checks: [
              { guard: 'P_id', status: 'PASS' },
              { guard: 'P_exp', status: 'PASS' },
              { guard: 'P_span', status: 'PASS' },
              { guard: 'P_opt', status: 'PASS' },
              { guard: 'P_ver', status: 'PASS' },
              { guard: 'P_scope', status: 'NOT_REQUIRED' },
            ],
          }],
          reasonSummaries: [],
        },
      ],
      decision: {
        type: 'RECOMMEND',
        optionId: 'pg-17',
        reason: 'KEEP',
        summary: 'Đề xuất pg-17 vì đáp ứng tiêu chí bắt buộc.',
      },
      structuralNotice: 'Kiểm chứng cấu trúc xác minh trích dẫn, quyền sử dụng nguồn và phạm vi phiên bản.',
    };

    const defaultHtml = renderToStaticMarkup(<CriterionVerificationSection verification={verification} />);
    expect(defaultHtml).toContain('Xem bảng so sánh');
    expect(defaultHtml).not.toContain('PostgreSQL 17 supports JSON_TABLE.');
    expect(defaultHtml).not.toContain('Định danh nguồn');
    expect(defaultHtml).not.toContain('Nhận định ban đầu');
    expect(defaultHtml).not.toContain('SSRC');

    const recommendHtml = renderToStaticMarkup(
      <CriterionVerificationSection
        verification={verification}
        optionLabels={{ 'pg-16': 'PostgreSQL 16', 'pg-17': 'PostgreSQL 17' }}
        defaultExpanded
      />,
    );
    expect(recommendHtml).toContain('Ẩn bảng so sánh');
    expect(recommendHtml).toContain('Kiểm chứng bằng chứng');
    expect(recommendHtml).toContain('<table');
    expect(recommendHtml).toContain('PostgreSQL 17');
    expect(recommendHtml).not.toContain('>pg-17<');
    expect(recommendHtml).toContain('PostgreSQL 17 supports JSON_TABLE.');
    expect(recommendHtml).toContain('phiên bản 17');
    expect(recommendHtml).toContain('Định danh nguồn');
    expect(recommendHtml).toContain('Khớp dải phiên bản');
    expect(recommendHtml).toContain('Nhận định ban đầu');
    expect(recommendHtml).not.toContain('SSRC');

    const deferHtml = renderToStaticMarkup(
      <CriterionVerificationSection
        defaultExpanded
        optionLabels={{ 'pg-16': 'PostgreSQL 16', 'pg-17': 'PostgreSQL 17' }}
        verification={{
          ...verification,
          decision: {
            type: 'DEFER',
            reason: 'INSUFFICIENT',
            blockingCells: [{ optionId: 'pg-16', criterionId: 'c1' }],
            summary: 'Một số tiêu chí bắt buộc chưa đủ bằng chứng xác thực.',
          },
        }}
      />,
    );
    expect(deferHtml).toContain('Kiểm chứng bằng chứng');
    expect(deferHtml).not.toContain('Chưa thể chốt lựa chọn');
    expect(deferHtml).not.toContain('Hoãn kết luận');
    expect(deferHtml).toContain('PostgreSQL 16 · Native JSON_TABLE support');

    const legacy = aiUnifiedArtifactViewV1Schema.parse({
      schemaVersion: 1,
      id: '33333333-3333-4333-8333-333333333333',
      conversationId: '11111111-1111-4111-8111-111111111111',
      revision: 2,
      kind: 'KNOWLEDGE_ANALYSIS',
      status: 'AVAILABLE',
      createdAt: '2026-12-03T08:00:00.000Z',
      expiresAt: '2099-12-04T08:00:00.000Z',
      resultHash: 'a'.repeat(64),
      title: 'Kết quả học SQL',
      summary: 'Bản tóm tắt',
      body: 'Nội dung',
      sources: [],
      limitations: [],
    });
    expect(legacy.criterionVerification).toBeUndefined();
  });

  it('validates long canonical hrefs up to 1000 chars, renders recommendation citations via CompanionMarkdown, and strips javascript: URLs in CriterionVerificationSection', () => {
    const longHref = `https://www.postgresql.org/docs/18/${'a'.repeat(850)}.html`;
    const evId = '55555555-5555-4555-8555-555555555555';
    const parsed = aiUnifiedArtifactViewV1Schema.parse({
      schemaVersion: 1,
      id: '33333333-3333-4333-8333-333333333333',
      conversationId: '11111111-1111-4111-8111-111111111111',
      revision: 3,
      kind: 'KNOWLEDGE_ANALYSIS',
      status: 'AVAILABLE',
      createdAt: '2026-12-03T08:00:00.000Z',
      expiresAt: '2099-12-04T08:00:00.000Z',
      resultHash: 'a'.repeat(64),
      title: 'Phân tích PostgreSQL',
      summary: 'Ưu tiên PostgreSQL 18.',
      body: `Nội dung [${evId}].`,
      sources: [{
        schemaVersion: 2,
        refId: evId,
        sourceOwner: 'EXTERNAL',
        publisherKey: 'postgresql-docs',
        entityId: 'postgresql.18.ddl-generated-columns',
        normalizedUrl: longHref,
        sectionLocator: 'ddl-generated-columns',
        contentFingerprint: 'a'.repeat(64),
        rightsRef: 'PUBLIC',
        fetchedAt: '2026-12-03T08:00:00.000Z',
        expiresAt: '2099-12-04T08:00:00.000Z',
      }],
      displaySources: [{
        refId: evId,
        aliasRefIds: [evId],
        label: 'Tài liệu PostgreSQL 18',
        sectionLabel: 'Mục Virtual Generated Columns',
        kind: 'EXTERNAL_DOC',
        href: longHref,
      }],
      recommendation: {
        optionIds: ['opt-pg18'],
        summary: `Chọn PostgreSQL 18 cho virtual generated columns [${evId}].`,
        conditions: [{ text: 'Kiểm tra quyền nâng cấp.', optionId: 'opt-pg18', criterionId: 'c1' }],
        sourceRefIds: [evId],
      },
      limitations: [],
    });
    expect(parsed.displaySources?.[0]?.href).toBe(longHref);

    const recHtml = renderToStaticMarkup(
      <CompanionMarkdown
        text={formatCompanionDisplayText(parsed.recommendation!.summary, {
          displaySources: parsed.displaySources,
        })}
      />,
    );
    expect(recHtml).toContain('>1</a>');
    expect(recHtml).toContain(longHref);

    const unsafeHtml = renderToStaticMarkup(
      <CriterionVerificationSection
        defaultExpanded
        optionLabels={{ 'opt-pg18': 'PostgreSQL 18' }}
        verification={{
          methodVersion: 'criterion-evidence-v2',
          packetHash: 'a'.repeat(64),
          assessmentHash: 'b'.repeat(64),
          asOf: '2026-12-03T08:00:00.000Z',
          options: [{ id: 'opt-pg18', productId: 'postgresql', release: '18' }],
          criteria: [{ id: 'c1', text: 'Hỗ trợ virtual generated columns' }],
          evidence: [{
            id: evId,
            url: 'javascript:alert(1)',
            publisherKey: 'postgresql-docs',
            productId: 'postgresql',
            release: '18',
            metadataBasis: 'PINNED_URL',
          }],
          cells: [{
            optionId: 'opt-pg18',
            criterionId: 'c1',
            rawVerdict: 'INSUFFICIENT',
            effectiveVerdict: 'INSUFFICIENT',
            anchors: [{
              evidenceId: evId,
              quote: 'PostgreSQL 18 virtual columns',
              relation: 'CONTRADICTS',
              valid: false,
              checks: [],
            }],
            reasonSummaries: ['Đang kiểm tra trích dẫn.'],
          }],
          decision: {
            type: 'DEFER',
            reason: 'INSUFFICIENT',
            blockingCells: [{ optionId: 'opt-pg18', criterionId: 'c1' }],
            summary: 'Chưa đủ bằng chứng.',
          },
          structuralNotice: 'Kiểm chứng cấu trúc xác minh trích dẫn, quyền sử dụng nguồn và phạm vi phiên bản.',
        }}
      />,
    );
    expect(unsafeHtml).not.toContain('<a ');
    expect(unsafeHtml).not.toContain('href=');
    expect(unsafeHtml).toContain('PostgreSQL 18 virtual columns');
  });
});
