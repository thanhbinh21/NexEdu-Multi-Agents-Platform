'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, ChevronDown, GraduationCap, Monitor, Moon, PencilLine, Plus, SlidersHorizontal, Sparkles, Sun } from 'lucide-react';
import type { AiLearnerPreferenceValueV1, AiLearnerPreferenceViewV1, CompanionContextRef, OwnerRoadmapActionOperation, ResearchViewV1, ResolvedCompanionContext, RoadmapCatalogSnapshot } from '@lms/types';
import { aiLearnerPreferenceViewV1Schema, aiStudySessionViewV1Schema, companionContextRefSchema, companionConversationViewSchema, withReturnIntent } from '@lms/types';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import { AiWorkspaceAuthLoading, AiWorkspaceFrame } from '@/components/ai/ai-workspace-shell';
import {
  AI_WORKSPACE_THEME_LABELS,
  useAiWorkspaceTheme,
} from '@/components/research/ai-workspace-theme';
import { ResearchActivityDrawer } from '@/components/research/research-activity-drawer';
import { useResearchActivity } from '@/components/research/use-research-activity';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { AgentChatComposer } from './agent-chat-composer';
import { AgentChatTimeline } from './agent-chat-timeline';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { AgentWorkspaceSidebar } from './agent-workspace-sidebar';
import {
  normalizeWorkspaceUrlParams,
  parseUnifiedWorkspaceUrl,
  followWorkspaceUrlSelection,
  isWorkspaceSubmitReady,
  parseWorkspaceCommand,
  resolveWorkspaceHeaderTitle,
  shouldRenderStandaloneOperatorTask,
  ownedEditMenuOperations,
  verifyWorkflowLinkage,
  workspaceLinkUnavailable,
  type ComposerIntent,
  type UnifiedWorkspaceUrl,
} from './agent-workspace-state';
import { CompanionContextPicker } from './companion-context-picker';
import { isTaintedCompanionTurn } from './companion-turn-privacy';
import { canEditOwnedRoadmap, isOperatorTaskId } from './learning-operator-state';
import { UnifiedWorkspaceFocusPanel } from './unified-workspace-focus';
import { UnifiedWorkspaceHistory, UnifiedWorkspaceTaskList, useUnifiedWorkspaceHistory } from './unified-workspace-projections';
import { RoadmapWorkflowCard } from './roadmap-workflow-card';
import { useCompanionSession } from './use-companion-session';
import { useOperatorWorkflow } from './use-operator-workflow';

type WorkspaceParsedUrl = UnifiedWorkspaceUrl & {
  editMode?: boolean;
  editOperation?: string | null;
  editAssisted?: boolean;
  focusRoadmap?: boolean;
};

type WorkspacePath = '/ai' | '/my-roadmaps/operator';
type NavigateWorkspace = (params: URLSearchParams, push?: boolean, preserveSelection?: boolean) => void;
const unifiedRoadmapPrompt = 'Giúp tôi lập lộ trình học cho mục tiêu sau: ';
const ownedEditOperationLabels: Record<OwnerRoadmapActionOperation, string> = {
  REMOVE_PLACEMENTS: 'Xóa mục đã chọn',
  RENAME_TITLE: 'Đổi tên lộ trình',
  REORDER_PLACEMENTS: 'Sắp xếp mục trong nhóm',
  ITEM_ADD: 'Thêm mục từ lộ trình công khai',
  ITEM_REMOVE: 'Xóa tối đa 20 mục đã chọn',
  ITEM_UPDATE: 'Cập nhật một mục',
  ITEM_REORDER: 'Sắp xếp tối đa 20 mục trong nhóm',
};

function workspaceSelectionKey(url: UnifiedWorkspaceUrl) {
  return JSON.stringify([url.conversationId, url.taskId, url.requestRecoveryId, url.preselect, url.focus?.kind === 'workflow' ? url.focus.id : null]);
}

export function preferenceEditValues(preference: AiLearnerPreferenceValueV1) {
  return {
    kind: preference.kind,
    goal: preference.kind === 'GOAL' ? preference.value : '',
    availability: preference.kind === 'AVAILABILITY' ? String(preference.value) : '20',
    style: preference.kind === 'STYLE' ? preference.value : 'STEP_BY_STEP' as const,
  };
}

export function emptyPreferenceEditValues() {
  return { kind: 'GOAL' as const, goal: '', availability: '20', style: 'STEP_BY_STEP' as const };
}

export interface AgentWorkspaceProps {
  catalog: RoadmapCatalogSnapshot | null;
  returnTo?: string;
  initialTaskId?: string;
  initialConversationId?: string;
  preselect?: CompanionContextRef;
  workspacePath?: WorkspacePath;
}

function AgentWorkspaceForActor({
  actorId,
  catalog,
  returnTo,
  urlParams,
  workspacePath,
  navigateWorkspace,
}: {
  actorId: string | null;
  catalog: RoadmapCatalogSnapshot | null;
  returnTo?: string;
  urlParams: WorkspaceParsedUrl;
  workspacePath: WorkspacePath;
  navigateWorkspace: NavigateWorkspace;
}) {
  const unified = workspacePath === '/ai';
  const router = useRouter();
  const { preference: themePreference, resolvedTheme, cyclePreference } = useAiWorkspaceTheme();
  const researchActivity = useResearchActivity();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const [intentKind, setIntentKind] = useState<ComposerIntent['kind']>(urlParams.focusRoadmap && !urlParams.taskId ? 'create-roadmap' : 'chat');
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [commandMenuIndex, setCommandMenuIndex] = useState(0);
  const [activeOverlay, setActiveOverlay] = useState<
    'NONE' | 'SIDEBAR' | 'SOURCES' | 'CONTEXT' | 'RESEARCH_ACTIVITY' | 'CANCEL_CONFIRMATION'
  >('NONE');
  const [researchCancelTarget, setResearchCancelTarget] = useState<ResearchViewV1 | null>(null);
  const [researchCancelError, setResearchCancelError] = useState<string | null>(null);
  const contextDrawerOpen = activeOverlay === 'CONTEXT';
  const researchActivityOpen = activeOverlay === 'RESEARCH_ACTIVITY';
  const [contextSelectionDraft, setContextSelectionDraft] = useState<ResolvedCompanionContext[]>([]);
  const [privacyDialogOpen, setPrivacyDialogOpen] = useState(false);
  const [combinedConsentOpen, setCombinedConsentOpen] = useState(false);
  const [pendingConsentAction, setPendingConsentAction] = useState<'CHAT' | 'CREATE_ROADMAP' | null>(null);
  const [consentProfileAtOpen, setConsentProfileAtOpen] = useState<string | null>(null);
  const [privacyExpanded, setPrivacyExpanded] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState('');
  const [operatorConsentCheckedProfile, setOperatorConsentCheckedProfile] = useState('');
  const [activeTurnCancelTarget, setActiveTurnCancelTarget] = useState<{ actorId: string; conversationId: string; turnId: string; revision: number } | null>(null);
  const [activeTurnCancelChanged, setActiveTurnCancelChanged] = useState(false);
  const [studyDialogOpen, setStudyDialogOpen] = useState(false);
  const [studyGoal, setStudyGoal] = useState('');
  const [studyTimebox, setStudyTimebox] = useState('10');
  const [studyBusy, setStudyBusy] = useState(false);
  const [studyError, setStudyError] = useState('');
  const [prefsDialogOpen, setPrefsDialogOpen] = useState(false);
  const [prefsItems, setPrefsItems] = useState<AiLearnerPreferenceViewV1[]>([]);
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [prefsError, setPrefsError] = useState('');
  const [editingPreferenceId, setEditingPreferenceId] = useState<string | null>(null);
  const [prefKind, setPrefKind] = useState<AiLearnerPreferenceValueV1['kind']>('GOAL');
  const [prefGoalValue, setPrefGoalValue] = useState('');
  const [prefAvailValue, setPrefAvailValue] = useState('20');
  const [prefStyleValue, setPrefStyleValue] = useState<'BRIEF' | 'STEP_BY_STEP' | 'PRACTICE_FIRST'>('STEP_BY_STEP');
  const [prefConfirmed, setPrefConfirmed] = useState(false);
  const prefsLoadGeneration = useRef(0);
  const prefsActorIdRef = useRef(actorId);
  prefsActorIdRef.current = actorId;
  const clearPreferenceDraft = useCallback(() => {
    const empty = emptyPreferenceEditValues();
    setEditingPreferenceId(null);
    setPrefKind(empty.kind);
    setPrefGoalValue(empty.goal);
    setPrefAvailValue(empty.availability);
    setPrefStyleValue(empty.style);
    setPrefConfirmed(false);
  }, []);

  const composerRef = useRef<HTMLTextAreaElement>(null);
  const focusReturnRequested = useRef(false);
  const projectedSelection = useRef(0);
  useEffect(() => () => { projectedSelection.current += 1; }, []);

  const openContextPicker = () => {
    setContextSelectionDraft(companion.selectedContexts);
    setResearchCancelTarget(null);
    setActiveOverlay('CONTEXT');
  };

  const cancelContextPicker = () => {
    setActiveOverlay((prev) => (prev === 'CONTEXT' ? 'NONE' : prev));
  };

  const confirmContextPicker = () => {
    companion.setSelectedContexts(contextSelectionDraft);
    setActiveOverlay((prev) => (prev === 'CONTEXT' ? 'NONE' : prev));
  };

  const openResearchActivity = useCallback(() => {
    setResearchCancelTarget(null);
    setResearchCancelError(null);
    setPrivacyDialogOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    setActiveOverlay('RESEARCH_ACTIVITY');
  }, []);

  const syncWorkspaceView = useCallback((view?: UnifiedWorkspaceUrl['view'], push = false) => {
    if (!unified) return;
    const query = new URLSearchParams(window.location.search);
    if (view) query.set('view', view);
    else query.delete('view');
    navigateWorkspace(query, push);
  }, [navigateWorkspace, unified]);

  const openActivityDrawer = useCallback(() => {
    syncWorkspaceView('tasks', true);
    openResearchActivity();
  }, [openResearchActivity, syncWorkspaceView]);

  const closeResearchActivity = useCallback(() => {
    setActiveOverlay((prev) => (prev === 'RESEARCH_ACTIVITY' ? 'NONE' : prev));
    if (urlParams.view === 'tasks') syncWorkspaceView();
  }, [syncWorkspaceView, urlParams.view]);

  const loadPreferences = useCallback(async () => {
    if (!actorId) return;
    const requestActorId = actorId;
    const requestGeneration = ++prefsLoadGeneration.current;
    setPrefsLoading(true);
    setPrefsError('');
    const result = await personalApi<{ items?: unknown[] }>('/api/learning-companion/preferences', { method: 'GET' }, requestActorId);
    if (requestGeneration !== prefsLoadGeneration.current || prefsActorIdRef.current !== requestActorId) return;
    setPrefsLoading(false);
    if (!result.success || !Array.isArray(result.data?.items)) {
      setPrefsError(result.code < 500 && result.message ? result.message : 'Chưa thể tải tùy chọn học tập lúc này.');
      return;
    }
    const parsed = result.data.items.flatMap((item) => {
      const check = aiLearnerPreferenceViewV1Schema.safeParse(item);
      return check.success ? [check.data] : [];
    });
    setPrefsItems(parsed);
  }, [actorId]);

  const openPreferencesDialog = useCallback(() => {
    setPrefsError('');
    clearPreferenceDraft();
    setPrefsDialogOpen(true);
    void loadPreferences();
  }, [clearPreferenceDraft, loadPreferences]);

  const closePreferencesDialog = useCallback(() => {
    setPrefsDialogOpen(false);
    prefsLoadGeneration.current += 1;
    setPrefsLoading(false);
    clearPreferenceDraft();
    if (urlParams.view === 'preferences') syncWorkspaceView();
  }, [clearPreferenceDraft, syncWorkspaceView, urlParams.view]);

  useEffect(() => {
    if (!unified) return;
    if (urlParams.view === 'tasks') openResearchActivity();
    else {
      setActiveOverlay((prev) => prev === 'RESEARCH_ACTIVITY' ? 'NONE' : prev);
      if (urlParams.view === 'history') setSidebarOpen(true);
      if (urlParams.view === 'preferences') openPreferencesDialog();
    }
  }, [openPreferencesDialog, openResearchActivity, unified, urlParams.view]);

  const requestCancelResearchTask = useCallback((task: ResearchViewV1) => {
    // Overlay exclusivity (§14.4): close activity drawer BEFORE opening ConfirmDialog
    setResearchCancelError(null);
    setResearchCancelTarget(task);
    setActiveOverlay('CANCEL_CONFIRMATION');
  }, []);

  const closeCancelResearchTask = useCallback(() => {
    setResearchCancelTarget(null);
    setResearchCancelError(null);
    setActiveOverlay((prev) => (prev === 'CANCEL_CONFIRMATION' ? 'NONE' : prev));
  }, []);

  const confirmCancelResearchTask = useCallback(async () => {
    if (!researchCancelTarget) return true;
    const res = await researchActivity.cancelTask(
      researchCancelTarget.id,
      researchCancelTarget.conversationId,
    );
    if (!res.ok) {
      setResearchCancelError(res.error ?? 'Không thể dừng nghiên cứu lúc này. Vui lòng thử lại.');
      return false;
    }
    setResearchCancelTarget(null);
    setResearchCancelError(null);
    setActiveOverlay('NONE');
    return true;
  }, [researchActivity, researchCancelTarget]);

  const syncUrlConversation = useCallback((conversationId: string | null, pushUrl?: boolean) => {
    const query = new URLSearchParams();
    if (conversationId) query.set('conversation', conversationId);
    if (returnTo) query.set('returnTo', returnTo);
    navigateWorkspace(query, pushUrl);
  }, [navigateWorkspace, returnTo]);

  const syncUrlTask = useCallback((taskId: string | null, pushUrl?: boolean) => {
    const query = new URLSearchParams();
    if (taskId) query.set('task', taskId);
    if (returnTo) query.set('returnTo', returnTo);
    navigateWorkspace(query, pushUrl);
  }, [navigateWorkspace, returnTo]);

  const workflowFocusId = urlParams.focus?.kind === 'workflow' ? urlParams.focus.id : undefined;
  const readbackFocus = urlParams.focus?.kind !== 'workflow' ? urlParams.focus : undefined;
  const focusConversationId = urlParams.conversationId;

  useEffect(() => {
    if (!readbackFocus && focusReturnRequested.current) {
      focusReturnRequested.current = false;
      composerRef.current?.focus();
    }
  }, [readbackFocus]);

  const selectFocus = (focus?: UnifiedWorkspaceUrl['focus']) => {
    if (!focusConversationId) return;
    const query = new URLSearchParams({ conversation: focusConversationId });
    if (focus) query.set(focus.kind, focus.id);
    if (returnTo) query.set('returnTo', returnTo);
    navigateWorkspace(query, Boolean(focus), !workflowFocusId);
  };

  const operatorWorkflow = useOperatorWorkflow({
    actorId,
    initialTaskId: urlParams.taskId ?? workflowFocusId,
    suppressDraftTaskRestore: !urlParams.taskId,
    requestRecoveryId: urlParams.requestRecoveryId,
    editModeRequested: urlParams.editMode,
    editOperationParam: urlParams.editOperation,
    assistedEditRequested: urlParams.editAssisted,
    enableOwnerItemActions: unified,
    dataset: catalog?.dataset ?? null,
    onSyncUrlTask: syncUrlTask,
    onPrepareConversationItemEdit: async ({ conversationId, goal, request }): Promise<boolean> => {
      if (companion.conversationId !== conversationId) return false;
      operatorWorkflow.setEditFormOpen(false);
      return companion.prepareRoadmapInConversation({ goalText: goal, unifiedTurnId: request.unifiedTurnId,
        itemEdit: request, operatorConsentAccepted: true });
    },
  });

  const companion = useCompanionSession({
    actorId,
    initialConversationId: urlParams.conversationId,
    suppressDraftConversationRestore: !urlParams.conversationId,
    allowImageTurnReplay: !unified,
    newConversationEngine: unified ? 'UNIFIED_V1' : undefined,
    preselect: urlParams.preselect,
    returnTo,
    catalog,
    operatorCapabilities: operatorWorkflow.capabilities,
    onSyncUrlConversation: syncUrlConversation,
    onNavigateToTask: (taskId) => {
      operatorWorkflow.selectTask(taskId);
    },
  });

  const canUseUnifiedFocusAction = Boolean(
    unified && companion.usesUnifiedEngine && focusConversationId && companion.conversationId === focusConversationId,
  );

  const unifiedHistory = useUnifiedWorkspaceHistory(unified ? actorId : null,
    `${companion.historyList[0]?.id ?? ''}:${companion.historyList.length}`);

  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), []);

  const delegationSyncKey = useMemo(
    () =>
      (companion.conversation?.turns ?? [])
        .filter((turn) => Boolean(turn.researchDelegationRef?.delegationId) || turn.actionDecision?.kind === 'DELEGATE_RESEARCH')
        .map((turn) => `${turn.turnId}:${turn.revision}:${turn.researchDelegationRef?.delegationId ?? ''}`)
        .join('|'),
    [companion.conversation?.turns],
  );

  // Load delegations for the active conversation & auto-refresh turns when delegated research joins (§14.3)
  useEffect(() => {
    if (!actorId || !companion.conversationId) return;
    void researchActivity.loadConversationDelegations(companion.conversationId);
  }, [actorId, companion.conversationId, companion.conversation?.revision, delegationSyncKey, researchActivity.loadConversationDelegations]);

  useEffect(() => {
    if (!actorId || !companion.conversationId) return;
    const convId = companion.conversationId;
    return researchActivity.registerConversationRefreshListener(convId, () => {
      void companion.refreshConversation(true);
      void researchActivity.loadConversationDelegations(convId);
    });
  }, [
    actorId,
    companion.conversationId,
    companion.refreshConversation,
    researchActivity.loadConversationDelegations,
    researchActivity.registerConversationRefreshListener,
  ]);

  const currentConversationDelegations = companion.conversationId
    ? researchActivity.getDelegationsForConversation(companion.conversationId)
    : [];

  const workflowLinked = Boolean(workflowFocusId && focusConversationId && operatorWorkflow.task?.taskId === workflowFocusId
    && companion.conversation?.conversationId === focusConversationId && verifyWorkflowLinkage({
      requestedConversationId: focusConversationId,
      requestedWorkflowTaskId: workflowFocusId,
      loadedConversationTurns: companion.conversation.turns.filter((turn) => !isTaintedCompanionTurn(turn)),
      loadedTaskOrigin: operatorWorkflow.task.pendingAction?.origin,
    }).linked);
  const activeWorkflowTask = workflowFocusId && !workflowLinked ? null : operatorWorkflow.task;
  const workflowReadPending = companion.loading || operatorWorkflow.loading
    || (!operatorWorkflow.task && !operatorWorkflow.error && !operatorWorkflow.taskLookupTerminal);
  const operatorTaskLinkedInConversation = Boolean(
    activeWorkflowTask && companion.conversation?.turns.some(
      (turn) => turn.actionRef?.kind === 'ROADMAP' && turn.actionRef.taskId === activeWorkflowTask.taskId,
    ),
  );
  const showStandaloneOperator = shouldRenderStandaloneOperatorTask({
    operatorTask: activeWorkflowTask,
    conversationId: companion.conversationId,
    linkedInConversation: operatorTaskLinkedInConversation,
  });

  const {
    restoredFromDraft: operatorRestoredFromDraft,
    startAnotherTask: clearOperatorWorkflowTask,
    taskId: operatorTaskId,
  } = operatorWorkflow;

  const standaloneOrigin = urlParams.taskId === activeWorkflowTask?.taskId
    ? activeWorkflowTask?.pendingAction?.origin?.conversationId
    : undefined;
  useEffect(() => {
    if (!unified || !actorId || !urlParams.taskId || !isOperatorTaskId(standaloneOrigin)) return;
    const controller = new AbortController();
    const workflowId = urlParams.taskId;
    void personalApi<unknown>(`/api/learning-companion/conversations/${standaloneOrigin}?limit=1`, {
      signal: controller.signal,
    }, actorId).then((result) => {
      if (controller.signal.aborted || !result.success) return;
      const parent = companionConversationViewSchema.safeParse(result.data);
      if (!parent.success || parent.data.conversationId !== standaloneOrigin) return;
      const query = new URLSearchParams({ conversation: standaloneOrigin, workflow: workflowId });
      if (returnTo) query.set('returnTo', returnTo);
      navigateWorkspace(query, false, false);
    });
    return () => controller.abort();
  }, [actorId, navigateWorkspace, returnTo, standaloneOrigin, unified, urlParams.taskId]);

  useEffect(() => {
    if (!companion.conversationId || urlParams.taskId || urlParams.requestRecoveryId || !operatorRestoredFromDraft) {
      return;
    }
    const taskOriginConv = activeWorkflowTask?.pendingAction?.origin?.conversationId;
    if (activeWorkflowTask && taskOriginConv === companion.conversationId) return;
    if (activeWorkflowTask || !operatorTaskId) {
      clearOperatorWorkflowTask({ syncUrl: false });
    }
  }, [
    activeWorkflowTask,
    clearOperatorWorkflowTask,
    companion.conversationId,
    operatorRestoredFromDraft,
    operatorTaskId,
    urlParams.requestRecoveryId,
    urlParams.taskId,
  ]);

  const requestStopActiveTurn = () => {
    const conversation = companion.conversation;
    const turn = companion.activeTurn;
    if (!actorId || !conversation || !turn || !companion.activeTurnPending) return;
    setActiveTurnCancelChanged(false);
    setActiveTurnCancelTarget({ actorId, conversationId: conversation.conversationId, turnId: turn.turnId, revision: conversation.revision });
  };
  const confirmStopActiveTurn = () => {
    const target = activeTurnCancelTarget;
    const conversation = companion.conversation;
    const turn = companion.activeTurn;
    if (!target || !actorId || target.actorId !== actorId || target.conversationId !== conversation?.conversationId
      || target.turnId !== turn?.turnId || target.revision !== conversation?.revision || !companion.activeTurnPending) {
      setActiveTurnCancelTarget(null);
      setActiveTurnCancelChanged(true);
      return;
    }
    setActiveTurnCancelTarget(null);
    setActiveTurnCancelChanged(false);
    void companion.stopActiveTurn();
  };
  const workflowBusy = Boolean(
    activeWorkflowTask && ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(activeWorkflowTask.status),
  );
  const workflowUnknown = Boolean(
    activeWorkflowTask && (activeWorkflowTask.status === 'UNKNOWN' || activeWorkflowTask.harness?.state === 'UNKNOWN'),
  );
  const inWorkflowReply = Boolean(
    (showStandaloneOperator || (unified && workflowLinked))
    && activeWorkflowTask && activeWorkflowTask.kind === 'GOAL_TO_SKILLS'
    && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(activeWorkflowTask.status),
  );
  const activeValue = inWorkflowReply ? operatorWorkflow.composer : companion.draft;
  const unifiedStartUnavailable = unified && Boolean(companion.capabilities) && !companion.newConversationEnabled
    && !companion.conversationId && !urlParams.taskId && !urlParams.requestRecoveryId;
  const composerSubmitReady = isWorkspaceSubmitReady({
    conversationId: inWorkflowReply ? '' : companion.conversationId,
    loadedConversationId: inWorkflowReply ? undefined : companion.conversation?.conversationId,
    draftReady: inWorkflowReply
      ? operatorWorkflow.workspaceDraft.loaded && !['loading', 'error', 'conflict'].includes(operatorWorkflow.workspaceDraft.status)
      : companion.workspaceDraft.loaded && !['loading', 'error', 'conflict'].includes(companion.workspaceDraftStatus),
  });

  const startRoadmapPrompt = (goal: string) => {
    if (companion.usesUnifiedEngine) {
      setIntentKind('chat');
      companion.setDraft(goal.startsWith(unifiedRoadmapPrompt) ? goal : `${unifiedRoadmapPrompt}${goal}`);
    } else {
      setIntentKind('create-roadmap');
      companion.setDraft(goal);
    }
    composerRef.current?.focus();
  };

  const prepareRoadmapFromFocus = (kind: 'session' | 'artifact', id: string, label: string, summary: string) => {
    if (!unified || !companion.usesUnifiedEngine || !focusConversationId || companion.conversationId !== focusConversationId) return;
    companion.selectFocusSource(focusConversationId, kind, id, label);
    focusReturnRequested.current = true;
    selectFocus();
    startRoadmapPrompt(summary);
  };

  const handleStartStudySession = async () => {
    if (!actorId || !companion.conversation || studyBusy) return;
    const trimmedGoal = studyGoal.trim();
    if (!trimmedGoal) {
      setStudyError('Hãy nhập mục tiêu hoặc nội dung bạn muốn ôn tập.');
      return;
    }
    const minutes = studyTimebox.trim() ? Number(studyTimebox.trim()) : undefined;
    if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > 120)) {
      setStudyError('Thời lượng ôn tập phải từ 1 đến 120 phút.');
      return;
    }
    const sourceRefs = companion.selectedContexts
      .map((ctx) => ctx.ref)
      .filter((ref): ref is { kind: 'ITEM'; id: string } => ref.kind === 'ITEM' && !ref.roadmapId)
      .slice(0, 3);
    setStudyBusy(true);
    setStudyError('');
    const result = await personalApi<unknown>(
      `/api/learning-companion/conversations/${encodeURIComponent(companion.conversation.conversationId)}/sessions`,
      {
        method: 'POST',
        body: JSON.stringify({
          schemaVersion: 1,
          requestId: newPersonalCommandId(),
          expectedRevision: companion.conversation.revision,
          goal: trimmedGoal,
          ...(sourceRefs.length ? { sourceRefs } : {}),
          ...(minutes !== undefined ? { timeboxMinutes: minutes } : {}),
        }),
      },
      actorId,
    );
    setStudyBusy(false);
    const parsed = result.success ? aiStudySessionViewV1Schema.safeParse(result.data) : null;
    if (!parsed?.success) {
      setStudyError(!result.success && result.code < 500 && result.message
        ? result.message
        : 'Chưa thể bắt đầu phiên ôn tập lúc này. Hãy kiểm tra nguồn học hoặc thử lại.');
      return;
    }
    setStudyDialogOpen(false);
    setStudyGoal('');
    void companion.refreshConversation(true);
    void unifiedHistory.loadPage();
    selectFocus({ kind: 'session', id: parsed.data.id });
  };

  const handleSavePreference = async () => {
    if (!actorId || prefsBusy || !prefConfirmed) return;
    let preference: AiLearnerPreferenceValueV1;
    if (prefKind === 'GOAL') {
      const value = prefGoalValue.trim();
      if (!value) {
        setPrefsError('Hãy nhập mục tiêu học tập.');
        return;
      }
      preference = { kind: 'GOAL', value };
    } else if (prefKind === 'AVAILABILITY') {
      const value = Number(prefAvailValue.trim());
      if (!Number.isInteger(value) || value < 1 || value > 1440) {
        setPrefsError('Thời gian học mỗi ngày phải từ 1 đến 1440 phút.');
        return;
      }
      preference = { kind: 'AVAILABILITY', value };
    } else {
      preference = { kind: 'STYLE', value: prefStyleValue };
    }
    const existing = prefsItems.find((item) => item.preference.kind === prefKind);
    setPrefsBusy(true);
    setPrefsError('');
    const result = await personalApi<{ items?: unknown[] }>(
      '/api/learning-companion/preferences',
      {
        method: 'POST',
        body: JSON.stringify({
          schemaVersion: 1,
          requestId: newPersonalCommandId(),
          expectedRevision: existing?.revision ?? 0,
          confirmed: true,
          preference,
        }),
      },
      actorId,
    );
    setPrefsBusy(false);
    if (!result.success) {
      setPrefsError(result.code < 500 && result.message ? result.message : 'Chưa thể lưu tùy chọn lúc này.');
      return;
    }
    clearPreferenceDraft();
    void loadPreferences();
  };

  const handleEditPreference = (item: AiLearnerPreferenceViewV1) => {
    const values = preferenceEditValues(item.preference);
    setEditingPreferenceId(item.id);
    setPrefKind(values.kind);
    setPrefGoalValue(values.goal);
    setPrefAvailValue(values.availability);
    setPrefStyleValue(values.style);
    setPrefConfirmed(false);
    setPrefsError('');
  };

  const handleForgetPreference = async (item: AiLearnerPreferenceViewV1) => {
    if (!actorId || prefsBusy) return;
    setPrefsBusy(true);
    setPrefsError('');
    const result = await personalApi<unknown>(
      `/api/learning-companion/preferences/${encodeURIComponent(item.id)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({
          schemaVersion: 1,
          requestId: newPersonalCommandId(),
          expectedRevision: item.revision,
        }),
      },
      actorId,
    );
    setPrefsBusy(false);
    if (!result.success) {
      setPrefsError(result.code < 500 && result.message ? result.message : 'Chưa thể xóa tùy chọn lúc này.');
      return;
    }
    if (editingPreferenceId === item.id) clearPreferenceDraft();
    void loadPreferences();
  };

  const setActiveValue = (next: string) => {
    if (next.startsWith('/')) {
      setCommandMenuOpen(true);
      setCommandMenuIndex(0);
    } else if (commandMenuOpen) {
      setCommandMenuOpen(false);
    }
    const parsed = parseWorkspaceCommand(next);
    if (parsed.kind === 'create-roadmap' && next.trim().toLowerCase() === '/create-roadmap') {
      startRoadmapPrompt('');
      setCommandMenuOpen(false);
      return;
    }
    if (inWorkflowReply) {
      operatorWorkflow.setComposer(next);
    } else {
      companion.setDraft(next);
    }
  };

  const handleSelectSlashCommand = (cmdId: 'create-roadmap' | 'ask') => {
    setCommandMenuOpen(false);
    const stripped = activeValue.replace(/^\/\S*\s*/, '');
    if (cmdId === 'create-roadmap') {
      startRoadmapPrompt(stripped);
    } else {
      setIntentKind('chat');
      companion.setDraft(stripped);
    }
    composerRef.current?.focus();
  };

  const operatorProfile = operatorWorkflow.capabilities?.termsVersion && operatorWorkflow.capabilities.profileVersion
    ? JSON.stringify([operatorWorkflow.capabilities.profileVersion, operatorWorkflow.capabilities.termsVersion]) : '';
  const operatorConsentChecked = Boolean(operatorProfile && operatorConsentCheckedProfile === operatorProfile);
  const consentProfile = () => {
    return JSON.stringify([companion.capabilities?.profileVersion, companion.capabilities?.termsVersion,
      operatorProfile || null]);
  };

  const executeSubmit = async (consentFromSheet = false) => {
    if (workflowBusy || workflowUnknown) return;
    if (inWorkflowReply) {
      if (!activeValue.trim()) return;
      const sent = activeWorkflowTask?.status === 'WAITING_INPUT'
        ? operatorWorkflow.sendInput(activeValue)
        : operatorWorkflow.sendMessage(activeValue);
      if (!sent && operatorWorkflow.proposalEdited) {
        companion.setError('Hãy cập nhật bản xem trước hoặc bỏ thay đổi trước khi nhắn tiếp.');
      }
      return;
    }

    if (!companion.conversationId && !companion.feedbackTask && !companion.newConversationEnabled) return;

    const parsedCmd = parseWorkspaceCommand(companion.draft);
    const effectiveCreate = !companion.usesUnifiedEngine && (intentKind === 'create-roadmap' || parsedCmd.kind === 'create-roadmap');
    const cleanText = effectiveCreate && parsedCmd.kind === 'create-roadmap' ? parsedCmd.goal : companion.draft;
    if (!cleanText.trim()) return;
    if (consentFromSheet && pendingConsentAction !== (effectiveCreate ? 'CREATE_ROADMAP' : 'CHAT')) return;

    const needsConversationConsent = effectiveCreate
      ? !companion.roadmapConsentAcceptedForConversation
      : !companion.consentAcceptedForConversation;
    if (needsConversationConsent && !consentFromSheet) {
      const action = effectiveCreate ? 'CREATE_ROADMAP' : 'CHAT';
      setPendingConsentAction(action);
      setConsentProfileAtOpen(consentProfile());
      setCombinedConsentOpen(true);
      return;
    }
    if (consentFromSheet && !await companion.acceptConversationConsent()) return;

    if (effectiveCreate) {
      if (!operatorProfile) return;
      await companion.prepareRoadmapInConversation({
        goalText: cleanText,
        skillRoadmapIds: companion.selectedSkillRoadmapIds,
        operatorConsentAccepted: consentFromSheet || companion.roadmapConsentAcceptedForConversation,
        operatorBackupAccepted: false,
        companionConsentAccepted: consentFromSheet || companion.consentAcceptedForConversation,
      });
      setIntentKind('chat');
    } else {
      await companion.sendTurn(cleanText, consentFromSheet || companion.consentAcceptedForConversation, false);
    }
  };

  const handleSelectImageFile = (file: File) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { companion.setError('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.'); return; }
    if (!companion.imagePolicy || file.size < 1 || file.size > companion.imagePolicy.maxBytes) {
      companion.setError('Ảnh phải lớn hơn 0 byte và không vượt quá 5MB.');
      return;
    }
    companion.setError('');
    companion.clearSelectedImage();
    companion.setSelectedContexts([]);
    companion.setDraft('');
    companion.setSelectedImage({
      file,
      previewUrl: URL.createObjectURL(file),
      filename: file.name,
      size: file.size,
      mimeType: file.type,
      requestId: newPersonalCommandId(),
    });
  };

  const operatorSharedHandlers = activeWorkflowTask ? {
    busy: operatorWorkflow.busy,
    pending: Boolean(operatorWorkflow.pending),
    taskLookupTerminal: operatorWorkflow.taskLookupTerminal,
    recoveryExhausted: operatorWorkflow.recoveryExhausted,
    proposalTitle: operatorWorkflow.title,
    selectedSkills: operatorWorkflow.selectedSkills,
    proposalEdited: operatorWorkflow.proposalEdited,
    previewLabels: operatorWorkflow.previewLabels,
    previewGroupLabels: operatorWorkflow.previewGroupLabels,
    previewEditIdentityReady: operatorWorkflow.previewEditIdentityReady,
    previewResolutions: operatorWorkflow.previewResolutions,
    previewCatalogComplete: operatorWorkflow.previewCatalogComplete,
    outcomeMessage: operatorWorkflow.outcomeMessage,
    onEditProposal: operatorWorkflow.editProposal,
    onReviseProposal: operatorWorkflow.reviseProposal,
    onConfirm: operatorWorkflow.confirmProposal,
    onCancel: operatorWorkflow.cancelTask,
    onRecover: operatorWorkflow.recoverTask,
    onRefresh: () => void operatorWorkflow.refreshTask(),
    onArchive: operatorWorkflow.archiveCreatedPlan,
  } : undefined;

  if (operatorWorkflow.sessionChanged) {
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto max-w-md rounded-2xl border border-destructive/30 bg-card p-6 text-center shadow-sm">
          <h2 className="text-base font-bold text-foreground">Phiên đăng nhập đã thay đổi</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Đã ẩn dữ liệu của phiên trước. Hãy tải lại trang để tiếp tục với tài khoản hiện tại.
          </p>
          <Button type="button" className="mt-4" onClick={() => window.location.reload()}>
            Tải lại trang
          </Button>
        </div>
      </AppShell>
    );
  }

  const handleNewChat = () => {
    void companion.beforeSwitch().then((ok) => {
      if (!ok) return;
      setIntentKind('chat');
      operatorWorkflow.startAnotherTask({ syncUrl: false });
      companion.resetConversation({ syncUrl: true, pushUrl: unified, clearPersistedDraft: !unified });
      composerRef.current?.focus();
    });
  };

  const handleSelectConversation = (id: string) => {
    void companion.beforeSwitch().then((ok) => {
      if (!ok) return;
      setIntentKind('chat');
      operatorWorkflow.startAnotherTask({ syncUrl: false });
      companion.selectConversation(id, true, unified);
    });
  };

  const handleOpenProjectedHref = async (href: string) => {
    const selection = ++projectedSelection.current;
    const source = window.location.href;
    const draftReady = await companion.beforeSwitch() && await operatorWorkflow.beforeSwitch();
    if (!draftReady || selection !== projectedSelection.current || source !== window.location.href) return;
    const destination = new URL(href, window.location.origin);
    setActiveOverlay('NONE');
    if (window.innerWidth < 768) setSidebarOpen(false);
    if (destination.pathname === '/ai') {
      if (returnTo) destination.searchParams.set('returnTo', returnTo);
      navigateWorkspace(destination.searchParams, true, false);
    } else router.push(href);
  };

  return (
    <>
    <AiWorkspaceFrame
      sidebarOpen={sidebarOpen}
      onOpenSidebar={handleOpenSidebar}
      onCloseSidebar={handleCloseSidebar}
      sidebarId="agent-workspace-sidebar"
      sidebarLabel="Thanh điều hướng trợ lý học tập"
      sidebarToggleRef={sidebarToggleRef}
      sidebarContent={
        <AgentWorkspaceSidebar
          embedded
          workspaceTitle={unified ? 'NexEdu AI' : undefined}
          historyContent={unified && !unifiedHistory.error ? (
            <UnifiedWorkspaceHistory
              history={unifiedHistory}
              conversations={companion.historyList}
              currentConversationId={companion.conversationId}
              canDelete={!(companion.busy || companion.activeTurnPending || companion.hasPending || companion.actionPending || companion.hasPendingFeedback)}
              onOpen={(item, href) => {
                if (item.kind === 'CONVERSATION') {
                  handleSelectConversation(item.id);
                  if (window.innerWidth < 768) setSidebarOpen(false);
                } else void handleOpenProjectedHref(href);
              }}
              onDelete={setDeleteTargetId}
            />
          ) : undefined}
          historyNotice={unified && unifiedHistory.error ? (
            <div role="alert" className="space-y-1 px-2 text-xs text-muted-foreground">
              <p>Không tải được toàn bộ lịch sử NexEdu AI.</p>
              <Button type="button" size="sm" variant="link" className="h-auto px-0" onClick={() => void unifiedHistory.loadPage()}>
                Tải lại lịch sử AI
              </Button>
            </div>
          ) : undefined}
          open={sidebarOpen}
          onClose={handleCloseSidebar}
          onNewChat={handleNewChat}
          onStartCreateRoadmap={() => {
            void companion.beforeSwitch().then((ok) => {
              if (!ok) return;
              operatorWorkflow.startAnotherTask({ syncUrl: false });
              if (companion.usesUnifiedEngine) startRoadmapPrompt(companion.draft);
              else {
                setIntentKind('create-roadmap');
                composerRef.current?.focus();
              }
            });
          }}
          newChatDisabled={companion.busy || companion.activeTurnPending || companion.hasPending || companion.actionPending || companion.hasPendingFeedback}
          conversations={companion.historyList}
          activeConversationId={companion.conversationId}
          historyLoaded={companion.historyLoaded}
          historyLoading={companion.historyLoading}
          historyError={companion.historyError}
          historyCursor={companion.historyCursor}
          onReloadHistory={() => void companion.loadHistory(companion.historyCursor)}
          onSelectConversation={handleSelectConversation}
          onDeleteConversation={(id) => setDeleteTargetId(id)}
          activeTasks={operatorWorkflow.activeTasks}
          activeTasksLoading={operatorWorkflow.activeTasksLoading}
          activeTasksCursor={operatorWorkflow.activeTasksNextCursor}
          activeTaskId={operatorWorkflow.taskId}
          onSelectTask={(id) => {
            void operatorWorkflow.beforeSwitch().then((ok) => {
              if (!ok) return;
              setIntentKind('chat');
              companion.resetConversation({ syncUrl: false, clearPersistedDraft: !unified });
              operatorWorkflow.selectTask(id, unified);
            });
          }}
          onLoadMoreTasks={() => {
            if (operatorWorkflow.activeTasksNextCursor) void operatorWorkflow.loadActiveTasks(operatorWorkflow.activeTasksNextCursor);
          }}
          companionDraftContent={companion.workspaceDraft.view?.content ?? null}
          operatorDraftContent={operatorWorkflow.workspaceDraft.view?.content ?? null}
          onResumeDraftSlot={(slot) => {
            if (slot === 'COMPANION') {
              void operatorWorkflow.beforeSwitch().then(ok => {
                if (!ok) return;
                operatorWorkflow.startAnotherTask({ syncUrl: false });
                setIntentKind('chat');
                companion.resumeSavedDraft();
              });
            } else {
              void companion.beforeSwitch().then(ok => {
                if (!ok) return;
                const draft = operatorWorkflow.workspaceDraft.view?.content;
                if (draft?.mode !== 'OPERATOR') return;
                if (draft.taskId) {
                  companion.resetConversation({ syncUrl: false, clearPersistedDraft: !unified });
                  operatorWorkflow.selectTask(draft.taskId, unified);
                  operatorWorkflow.setComposer(draft.text);
                } else if (draft.pendingSubmit) {
                  companion.resetConversation({ syncUrl: false, clearPersistedDraft: !unified });
                  const query = new URLSearchParams({ requestId: draft.pendingSubmit.requestId });
                  if (returnTo) query.set('returnTo', returnTo);
                  navigateWorkspace(query, unified, false);
                } else {
                  setIntentKind('create-roadmap');
                  companion.setDraft(draft.text);
                  companion.setSelectedSkillRoadmapIds(draft.selectedSkillRoadmapIds ?? []);
                }
              });
            }
          }}
          onClearDraftSlot={(slot) => {
            if (slot === 'COMPANION') void companion.workspaceDraft.clear(null);
            else void operatorWorkflow.workspaceDraft.clear(null);
          }}
          onOpenPrivacy={() => setPrivacyDialogOpen(true)}
          researchCountByConversation={researchActivity.getActiveCountForConversation}
        />
      }
      headerAvatar={<Agent1Avatar className="size-8" />}
      headerTitle={resolveWorkspaceHeaderTitle({
        operatorTask: activeWorkflowTask,
        showStandaloneOperator,
        workspaceTitle: unified ? 'NexEdu AI' : undefined,
      })}
      headerSubtitle={
        companion.selectedContexts.length
          ? `${companion.selectedContexts.length} nguồn học đã chọn`
          : companion.conversation?.turns.length
            ? `${companion.conversation.turns.length} lượt trao đổi`
            : 'Hỏi đáp kiến thức & lập My Roadmap'
      }
      headerActions={
        <>
          <Button
            type="button"
            variant={researchActivity.activeTasks.length > 0 ? 'secondary' : 'ghost'}
            size="sm"
            data-testid="workspace-research-activity-trigger"
            className="inline-flex h-8 gap-1.5 px-2.5 text-xs"
            title={unified ? 'Xem các tác vụ AI' : 'Xem các yêu cầu nghiên cứu sâu'}
            aria-expanded={researchActivityOpen}
            onClick={openActivityDrawer}
          >
            <Sparkles className="size-3.5 shrink-0 text-info" aria-hidden="true" />
            <span>
              {unified ? 'Tác vụ' : researchActivity.activeTasks.length > 0
                ? `Đang hỗ trợ: ${researchActivity.activeTasks.length}`
                : 'Nghiên cứu'}
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="workspace-theme-toggle"
            aria-label={`Giao diện: ${AI_WORKSPACE_THEME_LABELS[themePreference]}. Bấm để đổi giao diện`}
            title={`Giao diện: ${AI_WORKSPACE_THEME_LABELS[themePreference]}`}
            onClick={cyclePreference}
            className="inline-flex h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {themePreference === 'dark' ? (
              <Moon className="size-3.5 shrink-0" aria-hidden="true" />
            ) : themePreference === 'system' ? (
              <Monitor className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Sun className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden md:inline">Giao diện</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="inline-flex h-8 gap-1.5 px-2 text-xs"
            title="Quản lý nguồn học đã chọn"
            onClick={openContextPicker}
          >
            <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="hidden sm:inline">Nguồn ({companion.selectedContexts.length}/5)</span>
          </Button>
          {unified && companion.conversation && companion.usesUnifiedEngine && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="workspace-study-trigger"
              className="inline-flex h-8 gap-1.5 px-2 text-xs"
              title="Bắt đầu phiên ôn tập"
              onClick={() => {
                setStudyError('');
                setStudyDialogOpen(true);
              }}
            >
              <GraduationCap className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Ôn tập</span>
            </Button>
          )}
          {unified && actorId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="workspace-preferences-trigger"
              className="inline-flex h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
              title="Quản lý tùy chọn học tập"
              onClick={openPreferencesDialog}
            >
              <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Tùy chọn</span>
            </Button>
          )}
          {returnTo && (
            <Link href={returnTo} className={cn('text-xs font-medium text-primary underline', !unified && 'hidden sm:inline-flex')}>
              Quay lại
            </Link>
          )}
          {canEditOwnedRoadmap(operatorWorkflow.capabilities) && (!unified || companion.newConversationEnabled) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              title="Chỉnh sửa My Roadmap hiện có"
              onClick={() => {
                operatorWorkflow.setEditFormOpen(true);
                if (!operatorWorkflow.ownedEditPlansLoaded) void operatorWorkflow.loadOwnedEditPlans();
              }}
            >
              <PencilLine className="size-3.5 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Sửa My Roadmap</span>
            </Button>
          )}
          {!sidebarOpen && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Hội thoại mới"
              title="Hội thoại mới"
              className="size-8"
              onClick={handleNewChat}
            >
              <Plus className="size-4" />
            </Button>
          )}
        </>
      }
    >
      {readbackFocus && readbackFocus.kind !== 'workflow' && focusConversationId && actorId ? (
        <UnifiedWorkspaceFocusPanel
          key={JSON.stringify([actorId, focusConversationId, readbackFocus.kind, readbackFocus.id])}
          actorId={actorId}
          conversationId={focusConversationId}
          kind={readbackFocus.kind}
          id={readbackFocus.id}
          onClose={() => {
            focusReturnRequested.current = true;
            selectFocus();
          }}
          onSelectArtifact={(id) => selectFocus({ kind: 'artifact', id })}
          onUseStudySummary={canUseUnifiedFocusAction
            ? (summary, id, label) => prepareRoadmapFromFocus('session', id, label, summary)
            : undefined}
          onPrepareRoadmapFromArtifact={canUseUnifiedFocusAction
            ? (summary, id, label) => prepareRoadmapFromFocus('artifact', id, label, summary)
            : undefined}
          onArtifactDeleted={() => void unifiedHistory.loadPage()}
        />
      ) : <>
          {workflowFocusId && unified ? (
            <section aria-label="Yêu cầu lộ trình" className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
              <div className="mx-auto flex max-w-4xl flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-h2">Yêu cầu lộ trình</h2>
                  <Button type="button" size="sm" variant="outline" onClick={() => selectFocus()}>Quay lại hội thoại</Button>
                </div>
                {workflowLinked && activeWorkflowTask && operatorSharedHandlers ? (
                  <RoadmapWorkflowCard
                    task={activeWorkflowTask}
                    actorId={actorId}
                    capabilities={operatorWorkflow.capabilities}
                    catalog={catalog}
                    {...operatorSharedHandlers}
                  />
                ) : (
                  <p role={workflowReadPending ? 'status' : 'alert'} className="text-sm text-muted-foreground">
                    {workflowReadPending ? 'Đang tải yêu cầu lộ trình…' : workspaceLinkUnavailable}
                  </p>
                )}
              </div>
            </section>
          ) : (
          <AgentChatTimeline
            actorId={actorId}
            authReady
            loading={companion.loading || operatorWorkflow.loading}
            conversation={companion.conversation}
            conversationId={companion.conversationId}
            catalog={catalog}
            companionEnabled={companion.capabilities?.enabled}
            companionActionsEnabled={companion.capabilities?.features.actions === true}
            developmentPreview={companion.capabilities?.developmentPreview}
            operatorCapabilities={operatorWorkflow.capabilities}
            cloneFlows={companion.cloneFlows}
            busy={companion.busy || operatorWorkflow.busy}
            actionPending={companion.actionPending}
            activeTurnPending={companion.activeTurnPending}
            activeTurnId={companion.activeTurn?.turnId}
            hasPending={companion.hasPending}
            optimisticTurn={companion.optimisticTurn}
            hasPendingFeedback={companion.hasPendingFeedback}
            unavailableImages={companion.unavailableImages}
            turnCursor={companion.turnCursor}
            turnsLoading={companion.turnsLoading}
            actionRead={companion.actionRead}
            error={showStandaloneOperator ? (companion.error || operatorWorkflow.error) : companion.error}
            operatorTask={showStandaloneOperator || operatorTaskLinkedInConversation ? operatorWorkflow.task : null}
            operatorWorkflowHandlers={showStandaloneOperator || operatorTaskLinkedInConversation ? operatorSharedHandlers : undefined}
            operatorCommandError={showStandaloneOperator ? operatorWorkflow.commandError : ''}
            operatorRecoveryNotFound={operatorWorkflow.recoveryNotFound}
            requestRecoveryId={urlParams.requestRecoveryId}
            onRetryRecoveryLookup={operatorWorkflow.retryRecoveryLookup}
            onLoadOlderTurns={() => void companion.loadOlderTurns()}
            onQuickPrompt={(text, createMode) => {
              const parsed = parseWorkspaceCommand(text);
              if (createMode || parsed.kind === 'create-roadmap') {
                startRoadmapPrompt(parsed.kind === 'create-roadmap' ? parsed.goal : text);
              } else {
                setIntentKind('chat');
                companion.setDraft(text);
              }
              composerRef.current?.focus();
            }}
            onRetryTurn={() => {
              if (companion.optimisticTurn) void companion.sendTurn(companion.optimisticTurn.text, companion.consentAcceptedForConversation);
            }}
            onSetUnavailableImage={(attId, add) => companion.setUnavailableImages((prev) => {
              const next = new Set(prev);
              if (add) next.add(attId); else next.delete(attId);
              return next;
            })}
            onSaveCloneFlow={companion.saveCloneFlow}
            onConfirmClone={(cid, tid, flow) => void companion.handleConfirmClone(cid, tid, flow)}
            onCancelClone={(cid, tid, flow) => void companion.handleCancelClone(cid, tid, flow)}
            onCheckClone={(cid, tid, flow) => void companion.handleCheckClone(cid, tid, flow)}
            onPrepareClone={(cid, tid, rid, title) => void companion.handlePrepareClone(cid, tid, rid, title)}
            onSelectComposedClone={(turn, cid) => void companion.handleSelectComposedClone(turn, cid)}
            onOpenComposedOperatorSelection={(turn, candidateId, operation) => {
              if (!companion.conversation) return;
              const candidateTitle = turn.result?.readView?.candidates.find((c) => c.id === candidateId)?.title ?? 'Lộ trình công khai';
              companion.setComposedOperatorSelection({ turnId: turn.turnId, candidateId, sourceTitle: candidateTitle, operation });
              setOperatorConsentCheckedProfile('');
              companion.setRoadmapDialogOpen(true);
              if (operation === 'APPEND') void companion.loadComposedAppendTargets();
            }}
            onPrepareRoadmapRecovery={(recovery, needsModal) => {
              if (!needsModal) {
                void companion.prepareRoadmapInConversation({ goalText: '', operatorConsentAccepted: true, recovery });
                return;
              }
              companion.setRecoveryAction(recovery);
              companion.setDraft(recovery.recovery.reviewedGoal);
              setOperatorConsentCheckedProfile('');
              companion.setRoadmapDialogOpen(true);
            }}
            onOpenRoadmapDecision={(turn, decision, cloneTitle) => {
              if (decision.destination.kind === 'CLONE') {
                void companion.handlePrepareClone(companion.conversationId, turn.turnId, decision.destination.sourceRoadmapId, cloneTitle ?? 'Lộ trình');
                return;
              }
              companion.setCompanionRoadmapAction({ conversationId: companion.conversationId, turnId: turn.turnId, decision });
              setOperatorConsentCheckedProfile('');
              companion.setRoadmapDialogOpen(true);
            }}
            onOpenItemEditDecision={(turn, decision) => {
              operatorWorkflow.openOwnedEditForTarget(
                decision.target.planId,
                decision.operation,
                decision.summary,
                companion.conversation
                  ? { conversationId: companion.conversation.conversationId, turnId: turn.turnId, conversationRevision: companion.conversation.revision }
                  : undefined,
              );
            }}
            onSelectFeedbackTask={(t) => {
              companion.setSelectedContexts([]);
              operatorWorkflow.selectTask(t.taskId);
              if (t.status === 'WAITING_CONFIRMATION') companion.setFeedbackTask(t);
              composerRef.current?.focus();
            }}
            onPracticeReveal={(tid, qid, stg) => void companion.handlePracticeReveal(tid, qid, stg)}
            delegations={currentConversationDelegations}
            onOpenResearchActivity={openActivityDrawer}
            onRequestCancelResearchTask={requestCancelResearchTask}
            onDelegationSettled={() => {
              if (companion.conversationId) {
                void companion.refreshConversation(true);
                void researchActivity.loadConversationDelegations(companion.conversationId);
              }
            }}
          />
          )}

          {/* Bottom Composer */}
          {unifiedStartUnavailable && (
            <p role="status" className="px-4 pb-2 text-sm text-muted-foreground sm:px-6">
              Chưa thể mở hội thoại mới lúc này. Bạn vẫn có thể xem lại lịch sử hội thoại.
            </p>
          )}
          {(!workflowFocusId || !unified || inWorkflowReply) && <AgentChatComposer
            textareaRef={composerRef}
            value={activeValue}
            intentKind={intentKind}
            actorId={actorId}
            busy={companion.busy || operatorWorkflow.busy}
            hasPending={companion.hasPending || Boolean(operatorWorkflow.pending)}
            activeTurn={companion.activeTurn}
            activeTurnPending={companion.activeTurnPending}
            canSubmit={
              composerSubmitReady && !workflowBusy && !workflowUnknown && (
                inWorkflowReply
                  ? Boolean(operatorWorkflow.capabilities?.enabled) && !operatorWorkflow.proposalEdited
                  : Boolean(companion.capabilities?.enabled)
                    && (Boolean(companion.conversationId || companion.feedbackTask) || companion.newConversationEnabled)
                    && (intentKind !== 'create-roadmap' || Boolean(operatorWorkflow.capabilities?.enabled))
              )
            }
            selectedImage={companion.selectedImage}
            imageConsentAccepted={companion.imageConsentAccepted}
            imagePolicy={companion.imagePolicy}
            canAttachImages={Boolean(companion.capabilities?.features.images)}
            selectedContexts={companion.selectedContexts}
            selectedFocusSources={unified ? companion.selectedFocusSources : null}
            selectedSkillIds={companion.selectedSkillRoadmapIds}
            catalog={catalog}
            feedbackTask={companion.feedbackTask}
            activeWorkflowTask={activeWorkflowTask}
            commandMenuOpen={commandMenuOpen}
            commandMenuIndex={commandMenuIndex}
            draftStatusNode={actorId ? (
              <AgentWorkspaceDraftStatus
                content={companion.workspaceContent}
                status={companion.workspaceDraftStatus}
                remoteView={companion.workspaceDraft.remoteView}
                onRetry={() => void companion.workspaceDraft.retrySave(companion.workspaceContent)}
                onUseRemote={companion.workspaceDraft.useRemote}
                onOverwrite={companion.workspaceDraft.overwriteRemote}
                onClear={() => void companion.workspaceDraft.clear()}
              />
            ) : null}
            onChangeValue={setActiveValue}
            onSelectCommand={handleSelectSlashCommand}
            onCloseCommandMenu={() => setCommandMenuOpen(false)}
            onMoveCommandMenu={setCommandMenuIndex}
            onToggleIntent={(kind) => {
              if (kind === 'create-roadmap' && companion.usesUnifiedEngine) {
                startRoadmapPrompt(companion.draft);
                return;
              }
              setIntentKind(kind);
              composerRef.current?.focus();
            }}
            onToggleSkillId={(skillId) => companion.setSelectedSkillRoadmapIds((prev) =>
              prev.includes(skillId) ? prev.filter((id) => id !== skillId) : prev.length >= 3 ? prev : [...prev, skillId],
            )}
            onOpenContextPicker={openContextPicker}
            onClearContext={(context) => companion.setSelectedContexts(companion.selectedContexts.filter((item) => JSON.stringify(item.ref) !== JSON.stringify(context.ref)))}
            onClearFocusSource={companion.clearFocusSource}
            onSelectImageFile={handleSelectImageFile}
            onClearImage={() => companion.clearSelectedImage()}
            onToggleImageConsent={(acc) => companion.setImageConsentVersion(acc ? companion.imagePolicyVersion : '')}
            onClearFeedbackTask={() => {
              companion.setFeedbackTask(null);
              companion.setDraft('');
            }}
            onCancelActiveTurn={requestStopActiveTurn}
            onSubmit={() => {
              if (companion.actionPending) {
                void companion.retryPendingRoadmapAction();
                return;
              }
              if (operatorWorkflow.pending) {
                operatorWorkflow.retryPendingCommand();
                return;
              }
              void executeSubmit(false);
            }}
          />}
      </>}
    </AiWorkspaceFrame>

        <Dialog
          open={contextDrawerOpen}
          onOpenChange={(open) => { if (open) openContextPicker(); else cancelContextPicker(); }}
          aria-labelledby="companion-context-dialog-title"
          workspaceTheme={resolvedTheme}
        >
          <DialogContent onClose={cancelContextPicker} className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
            <div className="space-y-1 pr-8">
              <DialogTitle id="companion-context-dialog-title">Nguồn cho câu hỏi</DialogTitle>
              <DialogDescription>Chọn tối đa 5 nguồn học, xem trước từng nguồn và bỏ nguồn bất cứ lúc nào.</DialogDescription>
            </div>
            <div className="mt-5 max-h-[65dvh] overflow-y-auto">
              {actorId && (
                <CompanionContextPicker
                  key={companion.contextEpoch}
                  actorId={actorId}
                  preselect={companion.selectedImage ? undefined : urlParams.preselect}
                  defaultOpen
                  disabled={companion.busy || companion.activeTurnPending || companion.hasPending || companion.actionPending || Boolean(companion.selectedImage)}
                  selectedContexts={contextSelectionDraft}
                  initialCatalog={catalog}
                  onChange={setContextSelectionDraft}
                />
              )}
            </div>
            <div className="mt-4 flex justify-end border-t border-border/70 pt-3">
              <Button type="button" onClick={confirmContextPicker}>Hoàn tất</Button>
            </div>
          </DialogContent>
        </Dialog>

      <ConfirmDialog
        isOpen={combinedConsentOpen}
        onClose={() => setCombinedConsentOpen(false)}
        workspaceTheme={resolvedTheme}
        title="Xác nhận sử dụng AI"
        message={companion.consentDisclosure ?? 'Một số thông tin học tập có thể được gửi đến dịch vụ AI để hỗ trợ trả lời câu hỏi và đề xuất lộ trình phù hợp với bạn.'}
        cancelLabel="Không đồng ý"
        confirmLabel="Đồng ý và tiếp tục"
        confirmDisabled={consentProfileAtOpen !== consentProfile()
          || pendingConsentAction === 'CREATE_ROADMAP' && !operatorProfile}
        onConfirm={() => {
          if (consentProfileAtOpen !== consentProfile()) return false;
          setCombinedConsentOpen(false);
          void executeSubmit(true).catch(() => companion.setError('Không thể gửi yêu cầu lúc này. Nội dung vẫn được giữ để bạn thử lại.'));
        }}
      >
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={!!activeTurnCancelTarget}
        onClose={() => setActiveTurnCancelTarget(null)}
        workspaceTheme={resolvedTheme}
        title="Dừng câu trả lời đang tạo?"
        message="NexEdu sẽ gửi yêu cầu dừng cho câu trả lời đang hiển thị. Nếu cuộc trò chuyện hoặc lượt trả lời đã đổi, yêu cầu sẽ không được gửi."
        confirmLabel="Dừng câu trả lời"
        onConfirm={confirmStopActiveTurn}
      />
      {activeTurnCancelChanged && <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">Lượt trả lời đã thay đổi. Hãy kiểm tra trạng thái trước khi thử lại.</p>}

      {/* Secondary / Composed / Append Roadmap Preparation Dialog */}
      <Dialog
        open={companion.roadmapDialogOpen}
        workspaceTheme={resolvedTheme}
        onOpenChange={(open) => {
          companion.setRoadmapDialogOpen(open);
          if (!open) {
            companion.setRecoveryAction(null);
            companion.setCompanionRoadmapAction(null);
            companion.setComposedOperatorSelection(null);
          }
        }}
        aria-labelledby="composed-roadmap-title"
      >
        <DialogContent className="max-w-md">
          <DialogTitle id="composed-roadmap-title">
            {companion.recoveryAction ? 'Khôi phục chuẩn bị My Roadmap'
              : companion.composedOperatorSelection?.operation === 'APPEND' ? 'Thêm Skill vào My Roadmap'
                : 'Chuẩn bị đề xuất My Roadmap'}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
            {companion.recoveryAction
              ? 'Hệ thống dùng lại đúng mã yêu cầu và mục tiêu đã lưu trước đó.'
              : 'Bạn sẽ kiểm tra bản xem trước và tự xác nhận trước khi bất kỳ thay đổi nào được lưu.'}
          </DialogDescription>
          {companion.composedOperatorSelection?.operation === 'APPEND' && (
            <div className="my-2 grid gap-2 text-xs">
              <label htmlFor="composed-append-target" className="font-medium">Chọn My Roadmap đích</label>
              <select
                id="composed-append-target"
                value={companion.composedAppendPlanId}
                onChange={(e) => companion.setComposedAppendPlanId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                <option value="">Chọn My Roadmap</option>
                {companion.composedAppendPlans?.entries.map((p) => (
                  <option key={p.id} value={p.id}>{p.title} · phiên bản {p.revision}</option>
                ))}
              </select>
              {companion.composedAppendPlansLoading && <p className="text-muted-foreground">Đang tải danh sách...</p>}
              {companion.composedAppendPlansError && <p className="text-destructive">{companion.composedAppendPlansError}</p>}
            </div>
          )}
          <label className="my-2 flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={operatorConsentChecked}
              onChange={(e) => setOperatorConsentCheckedProfile(e.target.checked ? operatorProfile : '')}
              className="mt-0.5 accent-primary"
            />
            <span>Tôi đồng ý chuẩn bị bản xem trước và sẽ kiểm tra lại trước khi lưu vào My Roadmap.</span>
          </label>
          {operatorWorkflow.capabilities?.disclosure &&
            <p className="mb-2 text-xs text-muted-foreground">{operatorWorkflow.capabilities.disclosure}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => companion.setRoadmapDialogOpen(false)}>Hủy</Button>
            <Button
              type="button"
              size="sm"
              disabled={!operatorConsentChecked || companion.busy}
              loading={companion.busy}
              onClick={() => {
                if (companion.composedOperatorSelection) {
                  void companion.handleSelectComposedOperatorAction(operatorConsentChecked);
                } else if (companion.companionRoadmapAction?.decision.destination.kind === 'APPEND') {
                  void companion.handlePrepareAppend(operatorConsentChecked);
                } else {
                  const decisionGoal = companion.companionRoadmapAction?.decision && 'goal' in companion.companionRoadmapAction.decision
                    ? companion.companionRoadmapAction.decision.goal
                    : '';
                  void companion.prepareRoadmapInConversation({
                    goalText: decisionGoal || companion.draft,
                    unifiedTurnId: companion.companionRoadmapAction?.decision.unifiedTurnId,
                    operatorConsentAccepted: operatorConsentChecked,
                    recovery: companion.recoveryAction ?? undefined,
                  });
                }
              }}
            >
              Tiếp tục
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Privacy & Data Dialog */}
      <Dialog open={privacyDialogOpen} onOpenChange={setPrivacyDialogOpen} workspaceTheme={resolvedTheme} aria-labelledby="privacy-info-title">
        <DialogContent className="max-w-md">
          <DialogTitle id="privacy-info-title">Quyền riêng tư &amp; dữ liệu</DialogTitle>
          <div className="my-2 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
            <p>• Nội dung câu hỏi được dùng để trả lời và tra cứu Skill công khai trong catalog NexEdu.</p>
            <p>• Hội thoại được lưu tối đa 7 ngày (metadata 30 ngày); bạn có thể xóa bất kỳ lúc nào.</p>
            <p>• Tài liệu cá nhân của bạn chỉ dùng theo quyền truy cập đã xác minh; ảnh gửi lên lưu tối đa 24 giờ.</p>
            <p>• Không nhập mật khẩu, khóa bảo mật hoặc thông tin cá nhân nhạy cảm vào khung chat.</p>
            <button
              type="button"
              onClick={() => setPrivacyExpanded((v) => !v)}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <span>Xem thêm lưu ý</span>
              <ChevronDown className={cn('size-3.5 transition-transform', privacyExpanded && 'rotate-180')} />
            </button>
            {privacyExpanded && (
              <p className="rounded-lg bg-muted/50 p-2.5">
                Mọi thao tác ghi hoặc sửa đổi My Roadmap đều tách biệt và chỉ thực thi khi bạn xác nhận bản xem trước cuối cùng.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" size="sm" onClick={() => setPrivacyDialogOpen(false)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Owned Roadmap Edit Modal (preserves full EDIT_OWNED_ROADMAP feature parity) */}
      <Dialog open={operatorWorkflow.editFormOpen} onOpenChange={operatorWorkflow.setEditFormOpen} workspaceTheme={resolvedTheme} aria-labelledby="owned-edit-title">
        <DialogContent className="max-h-[88dvh] max-w-2xl overflow-y-auto">
          <DialogTitle id="owned-edit-title">Chỉnh sửa My Roadmap hiện có</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Chọn My Roadmap đang hoạt động và thao tác cụ thể. Mọi thay đổi đều phải qua bản xem trước trước khi lưu.
          </DialogDescription>
          <div className="my-2 grid gap-4 text-sm">
            {operatorWorkflow.ownedEditLoading && !operatorWorkflow.ownedEditPlan && (
              <p role="status" className="text-xs text-muted-foreground">Đang tải danh sách My Roadmap...</p>
            )}
            {operatorWorkflow.ownedEditPlans.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label htmlFor="owned-edit-plan" className="grid gap-1.5 text-xs font-medium">
                  My Roadmap cần sửa
                  <select
                    id="owned-edit-plan"
                    value={operatorWorkflow.ownedEditPlanId}
                    onChange={(e) => void operatorWorkflow.loadOwnedEditPlan(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn My Roadmap</option>
                    {operatorWorkflow.ownedEditPlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>{plan.title} · phiên bản {plan.revision}</option>
                    ))}
                  </select>
                </label>
                <label htmlFor="owned-edit-op" className="grid gap-1.5 text-xs font-medium">
                  Thao tác
                  <select
                    id="owned-edit-op"
                    value={operatorWorkflow.ownedEditMode ?? ''}
                    disabled={!operatorWorkflow.ownedEditPlan}
                    onChange={(e) => {
                      const mode = e.target.value ? e.target.value as OwnerRoadmapActionOperation : null;
                      operatorWorkflow.setOwnedEditMode(mode);
                      operatorWorkflow.setOwnedEditPlacementIds([]);
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn thao tác</option>
                    {ownedEditMenuOperations(unified).map((operation) => (
                      <option key={operation} value={operation}>{ownedEditOperationLabels[operation]}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {unified && operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'ITEM_ADD' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label htmlFor="owned-edit-source-roadmap" className="grid gap-1.5 text-xs font-medium">
                  Lộ trình nguồn
                  <select
                    id="owned-edit-source-roadmap"
                    value={operatorWorkflow.ownedEditSourceRoadmapId}
                    onChange={(e) => {
                      operatorWorkflow.setOwnedEditSourceRoadmapId(e.target.value);
                      operatorWorkflow.setOwnedEditSourcePlacementId('');
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn lộ trình nguồn</option>
                    {operatorWorkflow.ownedEditSourceRoadmaps.map((roadmap) => (
                      <option key={roadmap.id} value={roadmap.id}>{roadmap.title}</option>
                    ))}
                  </select>
                </label>
                <label htmlFor="owned-edit-source-placement" className="grid gap-1.5 text-xs font-medium">
                  Mục cần thêm
                  <select
                    id="owned-edit-source-placement"
                    value={operatorWorkflow.ownedEditSourcePlacementId}
                    disabled={!operatorWorkflow.ownedEditSourceRoadmapId}
                    onChange={(e) => operatorWorkflow.setOwnedEditSourcePlacementId(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn mục nguồn</option>
                    {operatorWorkflow.ownedEditSourcePlacements.map((placement) => {
                      const source = operatorWorkflow.ownedEditSourceRoadmaps.find((roadmap) => roadmap.id === operatorWorkflow.ownedEditSourceRoadmapId);
                      const item = catalog?.dataset.items.find((candidate) => candidate.id === placement.itemId);
                      const group = source?.groups.find((candidate) => candidate.id === placement.groupId);
                      return <option key={placement.id} value={placement.id}>{item?.title ?? 'Mục kiến thức'} · {group?.title ?? 'Nhóm'} · {placement.order + 1}</option>;
                    })}
                  </select>
                  {operatorWorkflow.ownedEditSourceRoadmapId && !operatorWorkflow.ownedEditSourcePlacements.length && (
                    <span className="font-normal text-muted-foreground">Không còn mục nguồn phù hợp để thêm vào lộ trình này.</span>
                  )}
                </label>
                <label htmlFor="owned-edit-target-group" className="grid gap-1.5 text-xs font-medium">
                  Nhóm đích
                  <select
                    id="owned-edit-target-group"
                    value={operatorWorkflow.ownedEditGroupId}
                    onChange={(e) => operatorWorkflow.selectOwnedEditGroup(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn nhóm đích</option>
                    {operatorWorkflow.ownedEditGroups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}
                  </select>
                </label>
                <label htmlFor="owned-edit-item-importance" className="grid gap-1.5 text-xs font-medium">
                  Độ ưu tiên
                  <select
                    id="owned-edit-item-importance"
                    value={operatorWorkflow.ownedEditImportance}
                    onChange={(e) => operatorWorkflow.setOwnedEditImportance(e.target.value as 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL')}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="REQUIRED">Bắt buộc</option>
                    <option value="RECOMMENDED">Nên học</option>
                    <option value="OPTIONAL">Tùy chọn</option>
                  </select>
                </label>
                <label htmlFor="owned-edit-item-context" className="grid gap-1.5 text-xs font-medium sm:col-span-2">
                  Bối cảnh riêng (không bắt buộc)
                  <Textarea id="owned-edit-item-context" maxLength={5000} value={operatorWorkflow.ownedEditItemContext}
                    onChange={(e) => operatorWorkflow.setOwnedEditItemContext(e.target.value)} />
                </label>
              </div>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'RENAME_TITLE' && (
              <label htmlFor="owned-edit-title-input" className="grid gap-1.5 text-xs font-medium">
                Tên mới
                <Input
                  id="owned-edit-title-input"
                  value={operatorWorkflow.ownedEditTitle}
                  onChange={(e) => operatorWorkflow.setOwnedEditTitle(e.target.value)}
                />
              </label>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted
              && (operatorWorkflow.ownedEditMode === 'REMOVE_PLACEMENTS' || unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE') && (
              <div className="grid max-h-52 gap-1.5 overflow-y-auto rounded-lg border p-2.5 text-xs">
                {unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE' && <p className="text-muted-foreground">Chọn tối đa 20 mục.</p>}
                {operatorWorkflow.ownedEditPlan.document.placements.map((placement, idx) => {
                  const checked = operatorWorkflow.ownedEditPlacementIds.includes(placement.id);
                  return (
                    <label key={placement.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE' && !checked && operatorWorkflow.ownedEditPlacementIds.length >= 20}
                        onChange={() => operatorWorkflow.setOwnedEditPlacementIds((cur) =>
                          checked ? cur.filter((id) => id !== placement.id)
                            : unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE' && cur.length >= 20 ? cur : [...cur, placement.id],
                        )}
                      />
                      <span>{operatorWorkflow.ownedEditPlacementLabel(placement.id, idx)}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {unified && operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'ITEM_UPDATE' && (
              <div className="grid gap-3">
                <label htmlFor="owned-edit-update-placement" className="grid gap-1.5 text-xs font-medium">
                  Mục cần cập nhật
                  <select id="owned-edit-update-placement" value={operatorWorkflow.ownedEditUpdatePlacementId}
                    onChange={(e) => operatorWorkflow.selectOwnedEditUpdatePlacement(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
                    <option value="">Chọn mục</option>
                    {operatorWorkflow.ownedEditPlan.document.placements.map((placement, idx) => (
                      <option key={placement.id} value={placement.id}>{operatorWorkflow.ownedEditPlacementLabel(placement.id, idx)}</option>
                    ))}
                  </select>
                </label>
                {operatorWorkflow.ownedEditUpdatePlacement && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label htmlFor="owned-edit-update-importance" className="grid gap-1.5 text-xs font-medium">
                      Độ ưu tiên
                      <select id="owned-edit-update-importance" value={operatorWorkflow.ownedEditImportance}
                        onChange={(e) => operatorWorkflow.setOwnedEditImportance(e.target.value as 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL')}
                        className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
                        <option value="REQUIRED">Bắt buộc</option>
                        <option value="RECOMMENDED">Nên học</option>
                        <option value="OPTIONAL">Tùy chọn</option>
                      </select>
                    </label>
                    <label htmlFor="owned-edit-update-context" className="grid gap-1.5 text-xs font-medium sm:col-span-2">
                      Bối cảnh riêng
                      <Textarea id="owned-edit-update-context" maxLength={5000} value={operatorWorkflow.ownedEditItemContext}
                        onChange={(e) => operatorWorkflow.setOwnedEditItemContext(e.target.value)} />
                    </label>
                    {operatorWorkflow.ownedEditUpdatePlacement.ref.kind === 'PRIVATE' && (
                      <>
                        <label htmlFor="owned-edit-private-title" className="grid gap-1.5 text-xs font-medium">
                          Tiêu đề mục cá nhân
                          <Input id="owned-edit-private-title" maxLength={200} value={operatorWorkflow.ownedEditPrivateTitle}
                            onChange={(e) => operatorWorkflow.setOwnedEditPrivateTitle(e.target.value)} />
                        </label>
                        <label htmlFor="owned-edit-private-description" className="grid gap-1.5 text-xs font-medium sm:col-span-2">
                          Mô tả mục cá nhân
                          <Textarea id="owned-edit-private-description" maxLength={5000} value={operatorWorkflow.ownedEditPrivateDescription}
                            onChange={(e) => operatorWorkflow.setOwnedEditPrivateDescription(e.target.value)} />
                        </label>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted
              && (operatorWorkflow.ownedEditMode === 'REORDER_PLACEMENTS' || unified && operatorWorkflow.ownedEditMode === 'ITEM_REORDER') && (
              <>
                {operatorWorkflow.ownedEditMode === 'ITEM_REORDER' && (
                  <label htmlFor="owned-edit-reorder-group" className="grid gap-1.5 text-xs font-medium">
                    Nhóm cần sắp xếp
                    <select id="owned-edit-reorder-group" value={operatorWorkflow.ownedEditGroupId}
                      onChange={(e) => operatorWorkflow.selectOwnedEditGroup(e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
                      <option value="">Chọn nhóm</option>
                      {operatorWorkflow.ownedEditGroups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}
                    </select>
                    <span className="font-normal text-muted-foreground">Chỉ các nhóm có tối đa 20 mục được hỗ trợ.</span>
                  </label>
                )}
                {operatorWorkflow.ownedEditMode === 'ITEM_REORDER' && !operatorWorkflow.ownedEditGroups.length && (
                  <p role="status" className="text-xs text-muted-foreground">Không có nhóm phù hợp để sắp xếp tối đa 20 mục.</p>
                )}
                <ol className="grid gap-1.5 text-xs">
                  {operatorWorkflow.ownedEditOrder.map((placementId, idx) => (
                    <li key={placementId} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                      <span>{idx + 1}. {operatorWorkflow.ownedEditPlacementLabel(placementId, idx)}</span>
                      <span className="flex gap-1">
                        <Button type="button" size="sm" variant="outline" disabled={idx === 0} onClick={() => operatorWorkflow.moveOwnedEditPlacement(idx, -1)}>Lên</Button>
                        <Button type="button" size="sm" variant="outline" disabled={idx === operatorWorkflow.ownedEditOrder.length - 1} onClick={() => operatorWorkflow.moveOwnedEditPlacement(idx, 1)}>Xuống</Button>
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            )}

            {operatorWorkflow.ownedEditPlan && (
              <>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={operatorWorkflow.ownedEditAssisted}
                    onChange={(e) => operatorWorkflow.setOwnedEditAssisted(e.target.checked)}
                  />
                  <span>Nhờ trợ lý chuẩn bị từ mô tả của tôi</span>
                </label>
                {operatorWorkflow.ownedEditAssisted && (
                  <label htmlFor="owned-edit-assisted-goal" className="grid gap-1.5 text-xs font-medium">
                    Mô tả thay đổi mong muốn
                    <Textarea
                      id="owned-edit-assisted-goal"
                      value={operatorWorkflow.ownedEditGoal}
                      onChange={(e) => operatorWorkflow.setOwnedEditGoal(e.target.value)}
                      placeholder="Mô tả thay đổi mong muốn..."
                    />
                  </label>
                )}
                <label className="flex items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={operatorWorkflow.ownedEditConsent}
                    onChange={(e) => operatorWorkflow.setOwnedEditConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Tôi đồng ý xem trước thao tác cho My Roadmap đã chọn trước khi xác nhận lưu.</span>
                </label>
              </>
            )}

            {operatorWorkflow.ownedEditError && <p role="alert" className="text-xs text-destructive">{operatorWorkflow.ownedEditError}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => operatorWorkflow.setEditFormOpen(false)}>Đóng</Button>
            <Button
              type="button"
              size="sm"
              disabled={!operatorWorkflow.ownedEditPlan || !operatorWorkflow.ownedEditMode || !operatorWorkflow.ownedEditConsent || operatorWorkflow.busy}
              loading={operatorWorkflow.busy}
              onClick={() => void operatorWorkflow.startOwnedRoadmapEdit()}
            >
              Chuẩn bị bản xem trước
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Conversation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId('')}
        title="Xóa hội thoại này?"
        message="Lịch sử hỏi đáp trong hội thoại này sẽ bị xóa. Các My Roadmap đã lưu vẫn được giữ an toàn."
        variant="danger"
        confirmLabel="Xóa hội thoại"
        workspaceTheme={resolvedTheme}
        onConfirm={async () => {
          const deleted = await companion.deleteConversation(deleteTargetId);
          if (deleted && unified) void unifiedHistory.loadPage();
          return deleted;
        }}
      />

      {/* Multi-Task Research Activity Drawer (single overlay exclusivity §14.4) */}
      <ResearchActivityDrawer
        open={researchActivityOpen}
        onClose={closeResearchActivity}
        currentConversationId={companion.conversationId}
        onSelectConversation={handleSelectConversation}
        onRequestCancelTask={requestCancelResearchTask}
        unifiedTaskList={unified && actorId ? (
          <UnifiedWorkspaceTaskList actorId={actorId} onOpen={(href) => void handleOpenProjectedHref(href)} />
        ) : undefined}
      />

      {/* Task-specific Research Cancel Confirmation (closes drawer first §14.4) */}
      <ConfirmDialog
        isOpen={Boolean(researchCancelTarget)}
        onClose={closeCancelResearchTask}
        title={
          researchCancelTarget
            ? `Dừng nghiên cứu "${researchCancelTarget.goal.slice(0, 64)}"?`
            : 'Dừng nghiên cứu này?'
        }
        message="Hệ thống sẽ gửi yêu cầu dừng xử lý tiếp. Nếu nghiên cứu đã hoàn tất trước khi dừng, kết quả đã lưu vẫn được giữ lại."
        variant="danger"
        confirmLabel="Dừng nghiên cứu"
        loadingLabel="Đang gửi yêu cầu dừng..."
        workspaceTheme={resolvedTheme}
        onConfirm={confirmCancelResearchTask}
      >
        {researchCancelError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {researchCancelError}
          </p>
        )}
      </ConfirmDialog>

      {/* Unified Study Session Starter Dialog */}
      <Dialog
        open={studyDialogOpen}
        onOpenChange={(open) => {
          setStudyDialogOpen(open);
          if (!open) setStudyError('');
        }}
        workspaceTheme={resolvedTheme}
        aria-labelledby="unified-study-dialog-title"
      >
        <DialogContent className="max-w-md">
          <DialogTitle id="unified-study-dialog-title">Bắt đầu phiên ôn tập</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Study Coach sẽ đặt câu hỏi tình huống, gợi ý theo câu trả lời của bạn và dẫn lại nguồn kiến thức đã chọn.
          </DialogDescription>
          <div className="my-2 grid gap-3 text-xs">
            <label htmlFor="unified-study-goal" className="grid gap-1 font-medium">
              Chủ đề hoặc điểm dễ nhầm cần ôn
              <Textarea
                id="unified-study-goal"
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                placeholder="Ví dụ: Phân biệt authentication và authorization..."
                rows={3}
              />
            </label>
            <label htmlFor="unified-study-timebox" className="grid gap-1 font-medium">
              Thời lượng dự kiến (phút, tùy chọn)
              <Input
                id="unified-study-timebox"
                type="number"
                min={1}
                max={120}
                value={studyTimebox}
                onChange={(e) => setStudyTimebox(e.target.value)}
              />
            </label>
            <p className="text-muted-foreground">
              Nguồn đang chọn: {companion.selectedContexts.filter((c) => c.ref.kind === 'ITEM' && !c.ref.roadmapId).length}/3 mục kiến thức công khai (nếu bỏ trống hệ thống tự tìm mục phù hợp).
            </p>
            {studyError && <p role="alert" className="text-destructive">{studyError}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setStudyDialogOpen(false)}>Hủy</Button>
            <Button type="button" size="sm" disabled={studyBusy} loading={studyBusy} onClick={() => void handleStartStudySession()}>
              Bắt đầu ôn tập
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unified Learner Preferences Dialog */}
      <Dialog
        open={prefsDialogOpen}
        onOpenChange={(open) => {
          if (open) setPrefsDialogOpen(true);
          else closePreferencesDialog();
        }}
        workspaceTheme={resolvedTheme}
        aria-labelledby="unified-prefs-dialog-title"
      >
        <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto">
          <DialogTitle id="unified-prefs-dialog-title">Tùy chọn AI và học tập</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Chỉ lưu mục tiêu, thời lượng và phong cách giải thích bạn xác nhận (tối đa 90 ngày). Đây không phải nơi quản lý hội thoại hoặc lịch sử sử dụng.
          </DialogDescription>
          <div className="my-2 space-y-4 text-xs">
            {prefsLoading && <p role="status" className="text-muted-foreground">Đang tải tùy chọn…</p>}
            {!prefsLoading && prefsItems.length === 0 && <p className="text-muted-foreground">Chưa có tùy chọn nào được lưu.</p>}
            {prefsItems.length > 0 && (
              <ul className="space-y-2">
                {prefsItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
                    <div>
                      <p className="font-medium">
                        {item.preference.kind === 'GOAL' ? `Mục tiêu: ${item.preference.value}`
                          : item.preference.kind === 'AVAILABILITY' ? `Thời gian học: ${item.preference.value} phút/ngày`
                            : `Phong cách: ${item.preference.value === 'BRIEF' ? 'Ngắn gọn' : item.preference.value === 'STEP_BY_STEP' ? 'Từng bước' : 'Thực hành trước'}`}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Hết hạn: {new Date(item.expiresAt).toLocaleDateString('vi-VN')}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button type="button" size="sm" variant="ghost" disabled={prefsBusy} aria-label={`Sửa tùy chọn ${item.preference.kind}`} onClick={() => handleEditPreference(item)}>
                        Sửa
                      </Button>
                      <Button type="button" size="sm" variant="ghost" disabled={prefsBusy} onClick={() => void handleForgetPreference(item)}>
                        Quên
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-2.5 border-t border-border/60 pt-3">
              <p className="font-semibold">{editingPreferenceId ? 'Sửa tùy chọn đã lưu' : 'Thêm tùy chọn'}</p>
              <label htmlFor="pref-kind-select" className="grid gap-1 font-medium">
                Loại tùy chọn
                <select
                  id="pref-kind-select"
                  value={prefKind}
                  disabled={Boolean(editingPreferenceId)}
                  onChange={(e) => setPrefKind(e.target.value as AiLearnerPreferenceValueV1['kind'])}
                  className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                >
                  <option value="GOAL">Mục tiêu học tập</option>
                  <option value="AVAILABILITY">Thời gian học mỗi ngày (phút)</option>
                  <option value="STYLE">Phong cách giải thích</option>
                </select>
              </label>
              {prefKind === 'GOAL' && (
                <Input
                  aria-label="Giá trị mục tiêu học tập"
                  value={prefGoalValue}
                  onChange={(e) => setPrefGoalValue(e.target.value)}
                  placeholder="Ví dụ: Ôn phỏng vấn Backend Java trong 4 tuần"
                />
              )}
              {prefKind === 'AVAILABILITY' && (
                <Input
                  aria-label="Số phút học mỗi ngày"
                  type="number"
                  min={1}
                  max={1440}
                  value={prefAvailValue}
                  onChange={(e) => setPrefAvailValue(e.target.value)}
                />
              )}
              {prefKind === 'STYLE' && (
                <select
                  aria-label="Phong cách giải thích"
                  value={prefStyleValue}
                  onChange={(e) => setPrefStyleValue(e.target.value as 'BRIEF' | 'STEP_BY_STEP' | 'PRACTICE_FIRST')}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                >
                  <option value="STEP_BY_STEP">Từng bước rõ ràng</option>
                  <option value="BRIEF">Ngắn gọn trọng tâm</option>
                  <option value="PRACTICE_FIRST">Thực hành trước</option>
                </select>
              )}
              <label className="flex items-start gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={prefConfirmed}
                  onChange={(e) => setPrefConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Tôi xác nhận lưu tùy chọn này để cá nhân hóa gợi ý học tập.</span>
              </label>
              {prefsError && <p role="alert" className="text-destructive">{prefsError}</p>}
              <Button type="button" size="sm" disabled={!prefConfirmed || prefsBusy} loading={prefsBusy} onClick={() => void handleSavePreference()}>
                {editingPreferenceId ? 'Cập nhật tùy chọn' : 'Lưu tùy chọn'}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={closePreferencesDialog}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AgentWorkspace({
  catalog,
  returnTo: initialReturnTo,
  initialTaskId,
  initialConversationId,
  preselect: initialPreselect,
  workspacePath = '/my-roadmaps/operator',
}: AgentWorkspaceProps) {
  const actorId = usePersonalActorId();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const searchParams = useSearchParams();
  const router = useRouter();
  const authReady = hydrated && !authLoading;
  const unified = workspacePath === '/ai';

  const urlParams = useMemo<WorkspaceParsedUrl>(() => {
    if (unified) return parseUnifiedWorkspaceUrl(searchParams);

    const preselectResult = companionContextRefSchema.safeParse(
      searchParams.get('contextKind') === 'LESSON'
        ? { kind: 'LESSON', courseId: searchParams.get('courseId'), lessonId: searchParams.get('lessonId') }
        : { kind: searchParams.get('contextKind'), id: searchParams.get('id') },
    );
    const normalized = normalizeWorkspaceUrlParams({
      task: searchParams.get('task') ?? initialTaskId,
      conversation: searchParams.get('conversation') ?? initialConversationId,
      workflow: searchParams.get('workflow') ?? undefined,
      mode: searchParams.get('mode') ?? undefined,
      view: searchParams.get('view') ?? undefined,
    });
    const mode = searchParams.get('mode');
    return {
      taskId: normalized.kind === 'task' ? normalized.taskId : undefined,
      conversationId: normalized.kind === 'conversation' ? normalized.conversationId : undefined,
      focus: normalized.kind === 'conversation' && normalized.workflowTaskId ? { kind: 'workflow', id: normalized.workflowTaskId } : undefined,
      invalidMessage: normalized.kind === 'invalid' ? normalized.message : undefined,
      requestRecoveryId: searchParams.get('requestId') ?? undefined,
      editMode: searchParams.get('edit') === '1',
      editOperation: searchParams.get('operation'),
      editAssisted: searchParams.get('assisted') === '1',
      focusRoadmap: mode === 'OPERATOR',
      preselect: preselectResult.success ? preselectResult.data as CompanionContextRef : initialPreselect,
      returnTo: initialReturnTo,
    };
  }, [initialConversationId, initialPreselect, initialReturnTo, initialTaskId, searchParams, unified]);

  const selection = unified ? workspaceSelectionKey(urlParams) : workspacePath;
  const [navigation, setNavigation] = useState({ seen: selection, mount: 0, local: '' });
  if (navigation.seen !== selection) {
    setNavigation(followWorkspaceUrlSelection(navigation, selection));
  }

  const navigateWorkspace = useCallback<NavigateWorkspace>((params, push = false, preserveSelection = true) => {
    const query = params.toString();
    const href = query ? `${workspacePath}?${query}` : workspacePath;
    if (!unified) {
      router.replace(href, { scroll: false });
      return;
    }
    const next = parseUnifiedWorkspaceUrl(params);
    if (next.invalidMessage || href === `${window.location.pathname}${window.location.search}`) return;
    const local = preserveSelection ? workspaceSelectionKey(next) : '';
    setNavigation((previous) => ({ ...previous, local }));
    if (push) window.history.pushState(null, '', href);
    else window.history.replaceState(null, '', href);
  }, [router, unified, workspacePath]);

  if (!authReady) {
    return <AiWorkspaceAuthLoading />;
  }

  if (urlParams.invalidMessage || (unified && !actorId)) {
    const query = searchParams.toString();
    const requestedHref = query ? `${workspacePath}?${query}` : workspacePath;
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto max-w-md rounded-2xl border border-border/70 bg-card p-6 text-center shadow-sm">
          {unified && <h1 className="text-h1">NexEdu AI</h1>}
          {urlParams.invalidMessage ? (
            <>
              <p role="alert" className="mt-2 text-sm font-medium text-foreground">{urlParams.invalidMessage}</p>
              <Button asChild className="mt-4" size="sm">
                <Link href={workspacePath}>{unified ? 'Về lịch sử hội thoại' : 'Mở trợ lý mới'}</Link>
              </Button>
            </>
          ) : (
            <Button asChild className="mt-4" size="sm">
              <Link href={withReturnIntent('/login', requestedHref)}>Đăng nhập để tiếp tục</Link>
            </Button>
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AgentWorkspaceForActor
      key={JSON.stringify([actorId, navigation.mount])}
      actorId={actorId}
      catalog={catalog}
      returnTo={urlParams.returnTo}
      urlParams={urlParams}
      workspacePath={workspacePath}
      navigateWorkspace={navigateWorkspace}
    />
  );
}
