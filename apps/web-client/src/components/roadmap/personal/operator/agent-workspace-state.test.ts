import { describe, expect, it, vi } from 'vitest';
import { readCompanionCapabilities } from './companion-workspace-helpers';
import type { PersonalRoadmapView } from '@lms/types';
import {
  canRecoverRoadmapAction,
  canNavigateFromCompanionConversation,
  canStartWorkspaceConversation,
  composeSlotFromIntent,
  isWorkspaceSubmitReady,
  normalizeWorkspaceUrlParams,
  parseUnifiedWorkspaceUrl,
  followWorkspaceUrlSelection,
  parseWorkspaceCommand,
  resolveComposerSubmitState,
  resetWorkspaceStateForActorSwitch,
  verifyWorkflowLinkage,
  unifiedHistoryHref,
  unifiedTaskHref,
  selectUnifiedWorkspaceFocusSource,
  clearUnifiedWorkspaceFocusSource,
  type ItemReorderEditPreview,
  unifiedWorkspaceFocusRequestRefs,
  ownedEditMenuOperations,
  resolveItemReorderPreviewLabels,
  clampWorkspaceSplitRatio,
  selectUnifiedWorkspaceArchiveItems,
  workspaceProjectionRefreshInterval,
  workspaceProjectionRetryDelay,
  isWorkspaceProjectionOwnerCurrent,
  projectWorkspaceProjectionState,
  commitWorkspaceProjectionState,
  mergeWorkspaceProjectionItems,
  formatWorkspaceHistoryTimestamp,
  parseStudyQuestionCountInput,
  personalizedStudyReviewGoal,
  resolveUnifiedWorkspaceEntryEffect,
  selectActiveStudySessions,
  selectWorkspaceTaskItems,
  type WorkspaceProjectionState,
} from './agent-workspace-state';

const convId = '11111111-1111-4111-8111-111111111111';
const convOther = '22222222-2222-4222-8222-222222222222';
const taskId = '33333333-3333-4333-8333-333333333333';
const taskOther = '44444444-4444-4444-8444-444444444444';

describe('agent-workspace-state', () => {
  it('routes each start action to its existing request or source flow without starting a task', () => {
    expect(resolveUnifiedWorkspaceEntryEffect('chat', false)).toBe('CHAT_REQUEST');
    expect(resolveUnifiedWorkspaceEntryEffect('roadmap', false)).toBe('ROADMAP_REQUEST');
    expect(resolveUnifiedWorkspaceEntryEffect('analysis', false)).toBe('ANALYSIS_SOURCE');
    expect(resolveUnifiedWorkspaceEntryEffect('study', false)).toBe('STUDY_REQUEST');
    expect(resolveUnifiedWorkspaceEntryEffect('study', true)).toBe('STUDY_SESSION');
  });

  it('allows a new chat after a turn is acknowledged while keeping unresolved submissions locked', () => {
    expect(canNavigateFromCompanionConversation({
      busy: true, activeTurnPending: true, hasPending: false, actionPending: false, hasPendingFeedback: false,
    })).toBe(true);
    expect(canNavigateFromCompanionConversation({
      busy: true, activeTurnPending: false, hasPending: true, actionPending: false, hasPendingFeedback: false,
    })).toBe(false);
    expect(canNavigateFromCompanionConversation({
      busy: false, activeTurnPending: false, hasPending: false, actionPending: true, hasPendingFeedback: false,
    })).toBe(false);
  });

  it('clamps a resizable chat pane to both minimum widths and disables split below the minimum', () => {
    expect(clampWorkspaceSplitRatio(0, 691)).toBeNull();
    expect(clampWorkspaceSplitRatio(0, 1000)).toBeCloseTo(320 / 988);
    expect(clampWorkspaceSplitRatio(0.5, 1000)).toBe(0.5);
    expect(clampWorkspaceSplitRatio(1, 1000)).toBeCloseTo(1 - 360 / 988);
  });

  it('does not turn an untouched study count into a request override and validates explicit counts', () => {
    expect(parseStudyQuestionCountInput('')).toEqual({});
    expect(parseStudyQuestionCountInput('  ')).toEqual({});
    expect(parseStudyQuestionCountInput('8')).toEqual({ questionCount: 8 });
    for (const value of ['0', '21', '2.5', 'not a number', '999999999999999999999']) {
      expect(parseStudyQuestionCountInput(value)).toEqual({ error: 'Số câu phải là số nguyên từ 1 đến 20.' });
    }
  });

  it('builds an explicit personalized review request only from concepts with wrong answers', () => {
    expect(personalizedStudyReviewGoal([
      { focusConcept: 'HTTP cache', wrongCount: 1 },
      { focusConcept: 'HTTP cache', wrongCount: 2 },
      { focusConcept: 'Redis', wrongCount: 0 },
    ])).toBe('Ôn tiếp phần mình từng sai về HTTP cache');
    expect(personalizedStudyReviewGoal([{ focusConcept: 'Thời gian sống của khóa', wrongCount: 1 }],
      'Cho tôi 3 câu trắc nghiệm về Redis bằng tiếng Việt.')).toBe('Ôn tiếp phần mình từng sai về Redis: Thời gian sống của khóa');
    expect(personalizedStudyReviewGoal([{ focusConcept: 'HTTP cache', wrongCount: 0 }])).toBeNull();
  });

  it('shows the time only for activity on the current Vietnam calendar day', () => {
    const now = new Date('2026-12-19T07:00:00.000Z');
    expect(formatWorkspaceHistoryTimestamp('2026-12-19T06:35:00.000Z', now)).toContain('13:35');
    expect(formatWorkspaceHistoryTimestamp('2026-12-18T16:00:00.000Z', now)).not.toContain('23:00');
  });

  it('separates unique active study sessions from the history list', () => {
    const sessions = [
      { kind: 'STUDY_SESSION', id: 'active', status: 'ACTIVE' },
      { kind: 'STUDY_SESSION', id: 'active', status: 'ACTIVE' },
      { kind: 'STUDY_SESSION', id: 'completed', status: 'COMPLETED' },
      { kind: 'ARTIFACT', id: 'artifact', status: 'AVAILABLE' },
    ];
    expect(selectActiveStudySessions(sessions)).toEqual([sessions[0]]);
    expect(selectWorkspaceTaskItems([
      { kind: 'STUDY_SESSION', id: 'active', sessionId: 'active' },
      { kind: 'STUDY_COACH', id: 'coach', sessionId: 'active' },
      { kind: 'KNOWLEDGE_ANALYST', id: 'analyst' },
    ], new Set(['active']))).toEqual([{ kind: 'KNOWLEDGE_ANALYST', id: 'analyst' }]);
  });

  it('uses a bounded low-frequency idle refresh and short active or error refresh', () => {
    expect(workspaceProjectionRefreshInterval({ active: false, error: false })).toBe(20_000);
    expect(workspaceProjectionRefreshInterval({ active: true, error: false })).toBe(3_000);
    expect(workspaceProjectionRefreshInterval({ active: false, error: true })).toBe(3_000);
  });

  it('backs off transient projection reads and stops automatic retries after five failures', () => {
    expect([1, 2, 3, 4, 5].map((attempt) => workspaceProjectionRetryDelay(attempt, () => 0.5)))
      .toEqual([2_000, 4_000, 8_000, 16_000, 30_000]);
    expect(workspaceProjectionRetryDelay(1, () => 0)).toBe(1_600);
    expect(workspaceProjectionRetryDelay(6, () => 0.5)).toBeNull();
  });

  it('hides projection data immediately after an actor switch and rejects late results after switching back', () => {
    const actorA = { actorId: 'student-a', generation: 0 };
    const actorB = { actorId: 'student-b', generation: 1 };
    const actorAReturned = { actorId: 'student-a', generation: 2 };
    const actorAState: WorkspaceProjectionState<{ kind: string; id: string }> = {
      owner: actorA,
      items: [{ kind: 'CONVERSATION', id: 'private-a' }],
      nextCursor: 'cursor-a', loading: false, error: false,
    };

    expect(projectWorkspaceProjectionState(actorAState, actorB)).toEqual({
      owner: actorB, items: [], nextCursor: null, loading: true, error: false,
    });
    expect(isWorkspaceProjectionOwnerCurrent(actorA, actorB)).toBe(false);
    expect(isWorkspaceProjectionOwnerCurrent(actorA, actorAReturned)).toBe(false);
  });

  it('refuses a late projection write after actor change or return to the original actor', () => {
    const actorA = { actorId: 'student-a', generation: 0 };
    const actorB = { actorId: 'student-b', generation: 1 };
    const actorAReturned = { actorId: 'student-a', generation: 2 };
    const actorAState: WorkspaceProjectionState<{ kind: string; id: string }> = {
      owner: actorA,
      items: [{ kind: 'CONVERSATION', id: 'private-a' }],
      nextCursor: null, loading: false, error: false,
    };
    const writeLatePage = (current: typeof actorAState) => ({ ...current, items: [{ kind: 'CONVERSATION', id: 'late-a' }] });

    expect(commitWorkspaceProjectionState(actorAState, actorA, actorB, writeLatePage)).toBe(actorAState);
    expect(commitWorkspaceProjectionState(actorAState, actorA, actorAReturned, writeLatePage)).toBe(actorAState);
  });

  it('keeps a previously active conversation when pagination shifts it out and scoped refresh finds it', () => {
    const active = { kind: 'CONVERSATION', id: 'active', activity: { state: 'RUNNING' } };
    const newest = { kind: 'CONVERSATION', id: 'newest', activity: { state: 'IDLE' } };
    expect(mergeWorkspaceProjectionItems([newest], [active], [active], new Set())).toEqual([newest, active]);
  });

  it('keeps the last known active conversation visible when its scoped refresh fails', () => {
    const active = { kind: 'CONVERSATION', id: 'active', activity: { state: 'RUNNING' } };
    const newest = { kind: 'CONVERSATION', id: 'newest', activity: { state: 'IDLE' } };
    expect(mergeWorkspaceProjectionItems([newest], [active], [], new Set(['active']))).toEqual([newest, active]);
  });

  it('keeps prior sessions and results reachable outside the conversation list', () => {
    const items = [
      { kind: 'CONVERSATION', id: 'main' },
      { kind: 'STUDY_SESSION', id: 'study' },
      { kind: 'ARTIFACT', id: 'result' },
      { kind: 'LEGACY_RESEARCH', id: 'legacy' },
    ];
    expect(selectUnifiedWorkspaceArchiveItems(items)).toEqual(items.slice(1));
  });

  it('offers only supported owner edit operations from the unified workspace', () => {
    expect(ownedEditMenuOperations(true)).toEqual(['RENAME_TITLE', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE']);
    expect(ownedEditMenuOperations(false)).toEqual(['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS']);
  });

  it('resolves reorder preview names from the exact fresh target revision', () => {
    const edit: ItemReorderEditPreview = {
      planId: 'plan.backend', revision: 9,
      operation: {
        kind: 'ITEM_REORDER', noOp: false, groupId: 'group.backend',
        before: [{ placementId: 'placement.pg-types', order: 7 }, { placementId: 'placement.pg-indexes', order: 8 }],
        after: [{ placementId: 'placement.pg-types', order: 6 }, { placementId: 'placement.pg-indexes', order: 7 }],
      },
    };
    const target = {
      id: 'plan.backend', status: 'ACTIVE', revision: 9,
      document: {
        groups: [{ id: 'group.backend', title: 'PostgreSQL nâng cao', order: 0 }],
        placements: [
          { id: 'placement.pg-types', groupId: 'group.backend', order: 7, ref: { kind: 'CANONICAL', itemId: 'canonical.postgresql-advanced-types' }, context: '' },
          { id: 'placement.pg-indexes', groupId: 'group.backend', order: 8, ref: { kind: 'CANONICAL', itemId: 'canonical.postgresql-indexes' }, context: '' },
        ],
        privateItems: [],
      },
      resolutions: [
        { itemId: 'canonical.postgresql-advanced-types', state: 'AVAILABLE', title: 'PostgreSQL Advanced Types' },
        { itemId: 'canonical.postgresql-indexes', state: 'AVAILABLE', title: 'PostgreSQL Indexes' },
      ],
    } as unknown as PersonalRoadmapView;

    expect(resolveItemReorderPreviewLabels(edit, target, null)).toEqual({
      placementLabels: {
        'placement.pg-types': 'PostgreSQL Advanced Types',
        'placement.pg-indexes': 'PostgreSQL Indexes',
      },
      groupLabels: { 'group.backend': 'PostgreSQL nâng cao' },
    });
    expect(resolveItemReorderPreviewLabels(edit, { ...target, revision: 8 }, null)).toBeNull();
    expect(resolveItemReorderPreviewLabels(edit, { ...target, resolutions: [] }, null)).toBeNull();
  });

  it('binds exactly one unified focus to its URL conversation and preserves safe return intent', () => {
    expect(parseUnifiedWorkspaceUrl(new URLSearchParams({
      conversation: convId, artifact: taskId, view: 'tasks', returnTo: '/my-roadmaps',
    }))).toEqual({ conversationId: convId, focus: { kind: 'artifact', id: taskId }, view: 'tasks', returnTo: '/my-roadmaps' });
    expect(parseUnifiedWorkspaceUrl(new URLSearchParams({
      conversation: convOther, job: taskOther,
    }))).toEqual({ conversationId: convOther, focus: { kind: 'job', id: taskOther } });
    expect(parseUnifiedWorkspaceUrl(new URLSearchParams({ requestId: taskId }))).toEqual({ requestRecoveryId: taskId });
  });

  it('rejects combined or unbound focus without exposing any selection to the workspace', () => {
    for (const query of [
      `conversation=${convId}&task=${taskId}`,
      `conversation=${convId}&session=${taskId}&workflow=${taskOther}`,
      `conversation=${convId}&artifact=${taskId}&artifact=${taskOther}`,
      `job=${taskId}`,
      `conversation=${convId}&workflow=`,
    ]) {
      expect(parseUnifiedWorkspaceUrl(new URLSearchParams(query))).toEqual({
        invalidMessage: 'Không thể mở nội dung theo liên kết này.',
      });
    }
  });

  it('keeps Item and placement ownership references on an unsent contextual entry', () => {
    expect(parseUnifiedWorkspaceUrl(new URLSearchParams({
      contextKind: 'ITEM', id: 'sql-joins', roadmapId: taskId, returnTo: `/my-roadmaps/${taskId}`,
    }))).toEqual({
      preselect: { kind: 'ITEM', id: 'sql-joins', roadmapId: taskId }, returnTo: `/my-roadmaps/${taskId}`,
    });
  });

  it('keeps an in-flight local conversation binding but resets the workspace on back and forward', () => {
    const unsent = { seen: 'draft', mount: 0, local: '' };
    const admitted = followWorkspaceUrlSelection({ ...unsent, local: 'conversation-a' }, 'conversation-a');
    expect(admitted.mount).toBe(0);
    const back = followWorkspaceUrlSelection(admitted, 'draft');
    const forward = followWorkspaceUrlSelection(back, 'conversation-a');
    expect(back.mount).toBe(1);
    expect(forward.mount).toBe(2);
  });

  it('requires explicit unified availability without altering legacy chat availability', () => {
    const unifiedConsentProfile = { termsVersion: 'unified-terms', profileVersion: 'unified-profile', disclosure: 'Quyền chia sẻ' };
    expect(canStartWorkspaceConversation('UNIFIED_V1', { enabled: true })).toBe(false);
    expect(canStartWorkspaceConversation('UNIFIED_V1', { enabled: true, unifiedEnabled: false, unifiedConsentProfile })).toBe(false);
    expect(canStartWorkspaceConversation('UNIFIED_V1', { enabled: true, unifiedEnabled: true })).toBe(false);
    expect(canStartWorkspaceConversation('UNIFIED_V1', { enabled: false, unifiedEnabled: true, unifiedConsentProfile })).toBe(true);
    expect(canStartWorkspaceConversation(undefined, { enabled: true })).toBe(true);
  });

  it('retains legacy record URLs and binds child links to their original conversation', () => {
    expect(unifiedHistoryHref({ kind: 'LEGACY_RESEARCH', id: taskId, conversationId: convId })).toBe('/ai');
    expect(unifiedHistoryHref({ kind: 'LEGACY_OPERATOR', id: taskId, conversationId: convId })).toBe(`/my-roadmaps/operator?task=${taskId}`);
    expect(unifiedHistoryHref({ kind: 'ARTIFACT', id: taskId })).toBeNull();
    expect(unifiedHistoryHref({ kind: 'STUDY_SESSION', id: taskId, conversationId: convOther })).toBe(`/ai?conversation=${convOther}&session=${taskId}`);
    expect(unifiedTaskHref({ id: taskId, conversationId: convOther, status: 'RUNNING' })).toBe(`/ai?conversation=${convOther}&job=${taskId}`);
    expect(unifiedTaskHref({ id: taskId, conversationId: convOther, status: 'COMPLETED', artifactId: taskOther })).toBe(`/ai?conversation=${convOther}&artifact=${taskOther}`);
    expect(unifiedTaskHref({ id: taskId, kind: 'STUDY_SESSION', conversationId: convOther, status: 'RUNNING', sessionId: taskId })).toBe(`/ai?conversation=${convOther}&session=${taskId}`);
    expect(unifiedTaskHref({ id: taskId, kind: 'ROADMAP_WORKFLOW', conversationId: convOther, status: 'QUEUED', workflowTaskId: taskId })).toBe(`/ai?conversation=${convOther}&workflow=${taskId}`);
  });

  it('keeps selected Coach and Analyst sources together only within their conversation', () => {
    const coach = selectUnifiedWorkspaceFocusSource(null, {
      kind: 'session', conversationId: convId, id: taskId, label: 'Ôn authentication và authorization',
    });
    const both = selectUnifiedWorkspaceFocusSource(coach, {
      kind: 'artifact', conversationId: convId, id: taskOther, label: 'Kết quả phân tích SQL',
    });
    expect(both).toEqual({
      conversationId: convId,
      session: { id: taskId, label: 'Ôn authentication và authorization' },
      artifact: { id: taskOther, label: 'Kết quả phân tích SQL' },
    });
    expect(clearUnifiedWorkspaceFocusSource(both, 'session', taskId)).toEqual({
      conversationId: convId,
      artifact: { id: taskOther, label: 'Kết quả phân tích SQL' },
    });
    expect(selectUnifiedWorkspaceFocusSource(both, {
      kind: 'session', conversationId: convOther, id: taskId, label: 'Ôn SQL',
    })).toEqual({ conversationId: convOther, session: { id: taskId, label: 'Ôn SQL' } });
    expect(unifiedWorkspaceFocusRequestRefs(both, convId)).toEqual({ selectedSessionId: taskId, selectedArtifactId: taskOther });
    expect(unifiedWorkspaceFocusRequestRefs(both, convOther)).toEqual({});
  });

  it('waits for draft and selected conversation hydration before enabling submit', () => {
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: undefined, draftReady: true })).toBe(false);
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: convOther, draftReady: true })).toBe(false);
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: convId, draftReady: false })).toBe(false);
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: convId, draftReady: true })).toBe(true);
    expect(isWorkspaceSubmitReady({ conversationId: '', loadedConversationId: undefined, draftReady: true })).toBe(true);
  });

  it('parses /create-roadmap commands only at start of trimmed text outside code fences and quotes', () => {
    expect(parseWorkspaceCommand('  /create-roadmap   Học SQL phân tích dữ liệu  ')).toEqual({
      kind: 'create-roadmap',
      goal: 'Học SQL phân tích dữ liệu',
    });
    expect(parseWorkspaceCommand('/create-roadmap')).toEqual({
      kind: 'create-roadmap',
      goal: '',
    });
    expect(parseWorkspaceCommand('Hãy dùng `/create-roadmap Học SQL` cho mình')).toEqual({
      kind: 'chat',
      text: 'Hãy dùng `/create-roadmap Học SQL` cho mình',
    });
    expect(parseWorkspaceCommand('```\n/create-roadmap SQL\n```')).toEqual({
      kind: 'chat',
      text: '```\n/create-roadmap SQL\n```',
    });
    expect(parseWorkspaceCommand('> /create-roadmap SQL')).toEqual({
      kind: 'chat',
      text: '> /create-roadmap SQL',
    });
    expect(parseWorkspaceCommand('/model gemini-3.8')).toEqual({
      kind: 'unknown-command',
      command: '/model',
      argument: 'gemini-3.8',
    });
  });

  it('normalizes legacy query params once and rejects ambiguous ?conversation&task pairs', () => {
    expect(normalizeWorkspaceUrlParams({ conversation: convId, mode: 'COMPANION' })).toEqual({
      kind: 'conversation',
      conversationId: convId,
      canonicalQuery: `?conversation=${convId}`,
      shouldReplace: true,
    });
    expect(normalizeWorkspaceUrlParams({ task: taskId, mode: 'OPERATOR', view: 'tasks' })).toEqual({
      kind: 'task',
      taskId,
      canonicalQuery: `?task=${taskId}`,
      shouldReplace: true,
    });
    expect(normalizeWorkspaceUrlParams({ conversation: convId, workflow: taskId })).toEqual({
      kind: 'conversation',
      conversationId: convId,
      workflowTaskId: taskId,
      canonicalQuery: `?conversation=${convId}&workflow=${taskId}`,
      shouldReplace: false,
    });
    expect(normalizeWorkspaceUrlParams({ conversation: convId, task: taskId })).toEqual({
      kind: 'invalid',
      message: 'Chỉ mở một hội thoại hoặc một yêu cầu lộ trình mỗi lần.',
    });
  });

  it('verifies ?conversation=C&workflow=T linkage from server proof even outside initial 50 turns', () => {
    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskId,
      loadedConversationTurns: [],
      loadedTaskOrigin: { conversationId: convId, turnId: '55555555-5555-4555-8555-555555555555' },
    })).toEqual({ linked: true, taskId });

    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskId,
      loadedConversationTurns: [
        { actionRef: { kind: 'ROADMAP', taskId } },
      ],
    })).toEqual({ linked: true, taskId });

    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskId,
      loadedConversationTurns: [{ actionRef: { kind: 'ROADMAP', taskId } }],
      loadedTaskOrigin: { conversationId: convOther, turnId: '55555555-5555-4555-8555-555555555555' },
    })).toEqual({ linked: false });

    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskOther,
      loadedConversationTurns: [],
    })).toEqual({ linked: false });
  });

  it('maps ComposerIntent deterministically to the two server draft slots and supports exact/lookup recovery', () => {
    expect(composeSlotFromIntent({ kind: 'chat' })).toBe('COMPANION');
    expect(composeSlotFromIntent({ kind: 'create-roadmap' })).toBe('OPERATOR');
    expect(composeSlotFromIntent({ kind: 'workflow-input', taskId })).toBe('OPERATOR');
    expect(composeSlotFromIntent({ kind: 'workflow-feedback', taskId })).toBe('OPERATOR');
    expect(composeSlotFromIntent({ kind: 'proposal-edit', taskId })).toBe('OPERATOR');

    expect(canRecoverRoadmapAction({
      requestId: '66666666-6666-4666-8666-666666666666',
      phase: 'PREPARED',
      reviewedGoal: 'Học SQL',
      recoveryAvailable: true,
      expectedRevision: 3,
      operatorConsent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
    }, true)).toBe(true);

    expect(canRecoverRoadmapAction({
      requestId: '66666666-6666-4666-8666-666666666666',
      phase: 'PREPARED',
      reviewedGoal: 'Học SQL',
      recoveryAvailable: true,
      expectedRevision: 3,
      operatorConsent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
    }, false)).toBe(false);

    expect(canRecoverRoadmapAction({
      requestId: '66666666-6666-4666-8666-666666666666',
      phase: 'PREPARED',
      reviewedGoal: 'Học SQL',
      recoveryAvailable: true,
      taskId,
    }, false)).toBe(true);
  });

  it('resets ephemeral selection, caches, consent, and proposal state completely on actor switch', () => {
    const reset = resetWorkspaceStateForActorSwitch();
    expect(reset).toEqual({
      conversationId: null,
      conversation: null,
      activeTaskId: null,
      selectedTask: null,
      intent: { kind: 'chat' },
      contextRefs: [],
      selectedSkillRoadmapIds: [],
      proposalEdit: null,
      companionConsentAccepted: false,
      operatorConsentAccepted: false,
      backupConsentAccepted: false,
      pendingSubmit: null,
      error: '',
    });
  });

  it.each([400, 503])('recovers a transient capability GET %i without reloading', async code => {
    const read = vi.fn().mockResolvedValueOnce({ success: false, code }).mockResolvedValue({ success: true, code: 200 });
    expect(await readCompanionCapabilities(read, () => true)).toMatchObject({ success: true });
    expect(read.mock.calls.map(([path]) => path)).toEqual(['/capabilities', '/capabilities']);
  });

  it.each([401, 403, 409, 429, 503])('bounds capability recovery for %i', async code => {
    const read = vi.fn().mockResolvedValue({ success: false, code });
    expect(await readCompanionCapabilities(read, () => true)).toMatchObject({ success: false });
    expect(read).toHaveBeenCalledTimes(code === 503 ? 2 : 1);
  });

  it('does not retry a stale actor read', async () => {
    const read = vi.fn().mockResolvedValue({ success: false, code: 503 });
    await readCompanionCapabilities(read, () => false);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('allows Unified Roadmap submit without operator capabilities and explains valid blocked states', () => {
    const base = {
      actorId: 'user-1',
      usesUnifiedEngine: true,
      inWorkflowReply: false,
      composerIntentKind: 'create-roadmap' as const,
      composerSubmitReady: true,
      workflowBusy: false,
      workflowUnknown: false,
      operatorProposalEdited: false,
      companionCapabilitiesLoaded: true,
      companionCapabilitiesLoading: false,
      companionCapabilitiesEnabled: true,
      operatorCapabilitiesLoaded: true,
      operatorCapabilitiesEnabled: false,
      hasConversationOrFeedback: false,
      newConversationEnabled: true,
    };

    expect(resolveComposerSubmitState(base)).toEqual({ canSubmit: true, blockedReason: null });
    expect(resolveComposerSubmitState({ ...base, companionCapabilitiesLoaded: false })).toEqual({
      canSubmit: false, blockedReason: 'Không tải được trạng thái trợ lý. Vui lòng thử lại.',
    });
    expect(resolveComposerSubmitState({ ...base, usesUnifiedEngine: false })).toEqual({
      canSubmit: false,
      blockedReason: 'Tính năng lập lộ trình đang tạm thời chưa sẵn sàng. Vui lòng thử lại sau ít giây.',
    });
    expect(resolveComposerSubmitState({ ...base, companionCapabilitiesEnabled: false })).toEqual({
      canSubmit: false,
      blockedReason: 'Trợ lý AI đang tạm thời chưa sẵn sàng. Vui lòng thử lại sau ít giây.',
    });
    expect(resolveComposerSubmitState({ ...base, workflowBusy: true })).toEqual({
      canSubmit: false,
      blockedReason: 'Đang xử lý yêu cầu lộ trình hiện tại, vui lòng chờ hoàn tất.',
    });
    expect(resolveComposerSubmitState({ ...base, composerSubmitReady: false })).toEqual({
      canSubmit: false,
      blockedReason: 'Đang đồng bộ hội thoại và bản nháp, vui lòng chờ trong giây lát.',
    });
    expect(resolveComposerSubmitState({ ...base, newConversationEnabled: false })).toEqual({
      canSubmit: false,
      blockedReason: 'Chưa thể mở hội thoại mới lúc này. Bạn vẫn có thể xem lại lịch sử hội thoại.',
    });
    expect(resolveComposerSubmitState({ ...base, actorId: null })).toEqual({
      canSubmit: false,
      blockedReason: null,
    });
  });
});
