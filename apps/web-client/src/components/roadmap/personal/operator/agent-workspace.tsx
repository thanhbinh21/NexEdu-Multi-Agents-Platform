'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, ChevronDown, Loader2, PanelLeft, PencilLine, Plus } from 'lucide-react';
import type { CompanionContextRef, OwnerEditOperationV1, ResolvedCompanionContext, RoadmapCatalogSnapshot } from '@lms/types';
import { companionContextRefSchema } from '@lms/types';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { newPersonalCommandId } from '../personal-client';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { AgentChatComposer } from './agent-chat-composer';
import { AgentChatTimeline } from './agent-chat-timeline';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { AgentWorkspaceSidebar } from './agent-workspace-sidebar';
import {
  normalizeWorkspaceUrlParams,
  parseWorkspaceCommand,
  resolveWorkspaceHeaderTitle,
  shouldRenderStandaloneOperatorTask,
  type ComposerIntent,
} from './agent-workspace-state';
import { CompanionContextPicker } from './companion-context-picker';
import { canEditOwnedRoadmap } from './learning-operator-state';
import { useCompanionSession } from './use-companion-session';
import { useOperatorWorkflow } from './use-operator-workflow';

type WorkspaceParsedUrl = {
  taskId?: string;
  conversationId?: string;
  workflowTaskId?: string;
  requestRecoveryId?: string;
  editMode: boolean;
  editOperation: string | null;
  editAssisted: boolean;
  focusRoadmap: boolean;
  preselect?: CompanionContextRef;
  returnTo?: string;
  invalidMessage?: string;
  shouldReplace?: boolean;
  canonicalQuery?: string;
};

export interface AgentWorkspaceProps {
  catalog: RoadmapCatalogSnapshot | null;
  returnTo?: string;
  initialTaskId?: string;
  initialConversationId?: string;
  preselect?: CompanionContextRef;
}

function AgentWorkspaceForActor({
  actorId,
  catalog,
  returnTo,
  urlParams,
}: {
  actorId: string | null;
  catalog: RoadmapCatalogSnapshot | null;
  returnTo?: string;
  urlParams: WorkspaceParsedUrl;
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const [intentKind, setIntentKind] = useState<ComposerIntent['kind']>(urlParams.focusRoadmap && !urlParams.taskId ? 'create-roadmap' : 'chat');
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [commandMenuIndex, setCommandMenuIndex] = useState(0);
  const [contextDrawerOpen, setContextDrawerOpen] = useState(false);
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

  const composerRef = useRef<HTMLTextAreaElement>(null);

  const openContextPicker = () => {
    setContextSelectionDraft(companion.selectedContexts);
    setContextDrawerOpen(true);
  };

  const cancelContextPicker = () => setContextDrawerOpen(false);

  const confirmContextPicker = () => {
    companion.setSelectedContexts(contextSelectionDraft);
    setContextDrawerOpen(false);
  };

  const syncUrlConversation = useCallback((conversationId: string | null) => {
    const query = new URLSearchParams();
    if (conversationId) query.set('conversation', conversationId);
    if (returnTo) query.set('returnTo', returnTo);
    const qs = query.toString();
    router.replace(qs ? `/my-roadmaps/operator?${qs}` : '/my-roadmaps/operator', { scroll: false });
  }, [returnTo, router]);

  const syncUrlTask = useCallback((taskId: string | null) => {
    const query = new URLSearchParams();
    if (taskId) query.set('task', taskId);
    if (returnTo) query.set('returnTo', returnTo);
    const qs = query.toString();
    router.replace(qs ? `/my-roadmaps/operator?${qs}` : '/my-roadmaps/operator', { scroll: false });
  }, [returnTo, router]);

  const operatorWorkflow = useOperatorWorkflow({
    actorId,
    initialTaskId: urlParams.taskId,
    suppressDraftTaskRestore: !urlParams.taskId,
    requestRecoveryId: urlParams.requestRecoveryId,
    editModeRequested: urlParams.editMode,
    editOperationParam: urlParams.editOperation,
    assistedEditRequested: urlParams.editAssisted,
    dataset: catalog?.dataset ?? null,
    onSyncUrlTask: syncUrlTask,
  });

  const companion = useCompanionSession({
    actorId,
    initialConversationId: urlParams.conversationId,
    suppressDraftConversationRestore: !urlParams.conversationId,
    preselect: urlParams.preselect,
    returnTo,
    catalog,
    operatorCapabilities: operatorWorkflow.capabilities,
    onSyncUrlConversation: syncUrlConversation,
    onNavigateToTask: (taskId) => {
      operatorWorkflow.selectTask(taskId);
    },
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const syncDrawer = (matches: boolean) => {
      if (!matches) setSidebarOpen(false);
    };
    syncDrawer(mq.matches);
    const onChange = (event: MediaQueryListEvent) => syncDrawer(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (sidebarOpen && window.innerWidth < 768) {
        setSidebarOpen(false);
        setTimeout(() => sidebarToggleRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const activeWorkflowTask = operatorWorkflow.task;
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
    showStandaloneOperator
    && activeWorkflowTask && activeWorkflowTask.kind === 'GOAL_TO_SKILLS'
    && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(activeWorkflowTask.status),
  );
  const activeValue = inWorkflowReply ? operatorWorkflow.composer : companion.draft;

  const setActiveValue = (next: string) => {
    if (next.startsWith('/')) {
      setCommandMenuOpen(true);
      setCommandMenuIndex(0);
    } else if (commandMenuOpen) {
      setCommandMenuOpen(false);
    }
    const parsed = parseWorkspaceCommand(next);
    if (parsed.kind === 'create-roadmap' && next.trim().toLowerCase() === '/create-roadmap') {
      setIntentKind('create-roadmap');
      companion.setDraft('');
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
      setIntentKind('create-roadmap');
      companion.setDraft(stripped);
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

    const parsedCmd = parseWorkspaceCommand(companion.draft);
    const effectiveCreate = intentKind === 'create-roadmap' || parsedCmd.kind === 'create-roadmap';
    const cleanText = parsedCmd.kind === 'create-roadmap' ? parsedCmd.goal : companion.draft;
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

  if (urlParams.invalidMessage) {
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto max-w-md rounded-2xl border border-border/70 bg-card p-6 text-center shadow-sm">
          <p role="alert" className="text-sm font-medium text-foreground">{urlParams.invalidMessage}</p>
          <Button asChild className="mt-4" size="sm">
            <Link href="/my-roadmaps/operator">Mở trợ lý mới</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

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
      companion.resetConversation({ syncUrl: true });
      composerRef.current?.focus();
    });
  };

  return (
    <AppShell constrainedViewport withFooter={false}>
      <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card/70 shadow-lg backdrop-blur-xl">
        <AgentWorkspaceSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNewChat={handleNewChat}
          onStartCreateRoadmap={() => {
            void companion.beforeSwitch().then((ok) => {
              if (!ok) return;
              setIntentKind('create-roadmap');
              operatorWorkflow.startAnotherTask({ syncUrl: false });
              composerRef.current?.focus();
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
          onSelectConversation={(id) => {
            void companion.beforeSwitch().then((ok) => {
              if (!ok) return;
              setIntentKind('chat');
              operatorWorkflow.startAnotherTask({ syncUrl: false });
              companion.selectConversation(id);
            });
          }}
          onDeleteConversation={(id) => setDeleteTargetId(id)}
          activeTasks={operatorWorkflow.activeTasks}
          activeTasksLoading={operatorWorkflow.activeTasksLoading}
          activeTasksCursor={operatorWorkflow.activeTasksNextCursor}
          activeTaskId={operatorWorkflow.taskId}
          onSelectTask={(id) => {
            void operatorWorkflow.beforeSwitch().then((ok) => {
              if (!ok) return;
              setIntentKind('chat');
              companion.resetConversation({ syncUrl: false });
              operatorWorkflow.selectTask(id);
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
                  companion.resetConversation({ syncUrl: false });
                  operatorWorkflow.selectTask(draft.taskId);
                  operatorWorkflow.setComposer(draft.text);
                } else if (draft.pendingSubmit) {
                  companion.resetConversation({ syncUrl: false });
                  router.replace(`/my-roadmaps/operator?requestId=${encodeURIComponent(draft.pendingSubmit.requestId)}`);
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
        />

        {/* Central Chat Area */}
        <section className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/45">
          {/* Top Bar */}
          <header className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-card/85 px-3.5 py-2.5 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2.5">
              {!sidebarOpen && (
                <Button
                  ref={sidebarToggleRef}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Mở thanh bên"
                  aria-expanded={sidebarOpen}
                  aria-controls="agent-workspace-sidebar"
                  className="size-8 shrink-0"
                  onClick={() => setSidebarOpen(true)}
                >
                  <PanelLeft className="size-4" />
                </Button>
              )}
              <Agent1Avatar className="size-8" />
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold text-foreground">
                  {resolveWorkspaceHeaderTitle({
                    operatorTask: activeWorkflowTask,
                    showStandaloneOperator,
                  })}
                </h1>
                <p className="truncate text-[11px] text-muted-foreground">
                  {companion.selectedContexts.length
                    ? `${companion.selectedContexts.length} nguồn học đã chọn`
                    : companion.conversation?.turns.length
                      ? `${companion.conversation.turns.length} lượt trao đổi`
                      : 'Hỏi đáp kiến thức & lập My Roadmap'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Button type="button" variant="secondary" size="sm" className="inline-flex h-8 gap-1.5 px-2 text-xs"
                title="Quản lý nguồn học đã chọn" onClick={openContextPicker}>
                <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="hidden sm:inline">Nguồn ({companion.selectedContexts.length}/5)</span>
              </Button>
              {returnTo && (
                <Link href={returnTo} className="hidden text-xs font-medium text-primary underline sm:inline-flex">
                  Quay lại
                </Link>
              )}
              {canEditOwnedRoadmap(operatorWorkflow.capabilities) && (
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
            </div>
          </header>

          {/* Timeline */}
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
                setIntentKind('create-roadmap');
                companion.setDraft(parsed.kind === 'create-roadmap' ? parsed.goal : text);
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
            onSelectFeedbackTask={(t) => {
              companion.setSelectedContexts([]);
              operatorWorkflow.selectTask(t.taskId);
              if (t.status === 'WAITING_CONFIRMATION') companion.setFeedbackTask(t);
              composerRef.current?.focus();
            }}
            onPracticeReveal={(tid, qid, stg) => void companion.handlePracticeReveal(tid, qid, stg)}
          />

          {/* Bottom Composer */}
          <AgentChatComposer
            textareaRef={composerRef}
            value={activeValue}
            intentKind={intentKind}
            actorId={actorId}
            busy={companion.busy || operatorWorkflow.busy}
            hasPending={companion.hasPending || Boolean(operatorWorkflow.pending)}
            activeTurn={companion.activeTurn}
            activeTurnPending={companion.activeTurnPending}
            canSubmit={
              !workflowBusy && !workflowUnknown && (
                inWorkflowReply
                  ? Boolean(operatorWorkflow.capabilities?.enabled) && !operatorWorkflow.proposalEdited
                  : Boolean(companion.capabilities?.enabled) && (intentKind !== 'create-roadmap' || Boolean(operatorWorkflow.capabilities?.enabled))
              )
            }
            selectedImage={companion.selectedImage}
            imageConsentAccepted={companion.imageConsentAccepted}
            imagePolicy={companion.imagePolicy}
            canAttachImages={Boolean(companion.capabilities?.features.images)}
            selectedContexts={companion.selectedContexts}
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
              setIntentKind(kind);
              composerRef.current?.focus();
            }}
            onToggleSkillId={(skillId) => companion.setSelectedSkillRoadmapIds((prev) =>
              prev.includes(skillId) ? prev.filter((id) => id !== skillId) : prev.length >= 3 ? prev : [...prev, skillId],
            )}
            onOpenContextPicker={openContextPicker}
            onClearContext={(context) => companion.setSelectedContexts(companion.selectedContexts.filter((item) => JSON.stringify(item.ref) !== JSON.stringify(context.ref)))}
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
          />
        </section>

        <Dialog open={contextDrawerOpen} onOpenChange={(open) => { if (open) openContextPicker(); else cancelContextPicker(); }} aria-labelledby="companion-context-dialog-title">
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
      </div>

      <ConfirmDialog
        isOpen={combinedConsentOpen}
        onClose={() => setCombinedConsentOpen(false)}
        title="Xác nhận sử dụng AI"
        message="Một số thông tin học tập có thể được gửi đến dịch vụ AI để hỗ trợ trả lời câu hỏi và đề xuất lộ trình phù hợp với bạn."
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
        title="Dừng câu trả lời đang tạo?"
        message="NexEdu sẽ gửi yêu cầu dừng cho câu trả lời đang hiển thị. Nếu cuộc trò chuyện hoặc lượt trả lời đã đổi, yêu cầu sẽ không được gửi."
        confirmLabel="Dừng câu trả lời"
        onConfirm={confirmStopActiveTurn}
      />
      {activeTurnCancelChanged && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950">Lượt trả lời đã thay đổi. Hãy kiểm tra trạng thái trước khi thử lại.</p>}

      {/* Secondary / Composed / Append Roadmap Preparation Dialog */}
      <Dialog
        open={companion.roadmapDialogOpen}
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
      <Dialog open={privacyDialogOpen} onOpenChange={setPrivacyDialogOpen} aria-labelledby="privacy-info-title">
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
      <Dialog open={operatorWorkflow.editFormOpen} onOpenChange={operatorWorkflow.setEditFormOpen} aria-labelledby="owned-edit-title">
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
                      const mode = e.target.value ? e.target.value as OwnerEditOperationV1 : null;
                      operatorWorkflow.setOwnedEditMode(mode);
                      operatorWorkflow.setOwnedEditPlacementIds([]);
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn thao tác</option>
                    <option value="REMOVE_PLACEMENTS">Xóa mục đã chọn</option>
                    <option value="RENAME_TITLE">Đổi tên lộ trình</option>
                    <option value="REORDER_PLACEMENTS">Sắp xếp mục trong nhóm</option>
                  </select>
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

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'REMOVE_PLACEMENTS' && (
              <div className="grid max-h-52 gap-1.5 overflow-y-auto rounded-lg border p-2.5 text-xs">
                {operatorWorkflow.ownedEditPlan.document.placements.map((placement, idx) => {
                  const checked = operatorWorkflow.ownedEditPlacementIds.includes(placement.id);
                  return (
                    <label key={placement.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => operatorWorkflow.setOwnedEditPlacementIds((cur) =>
                          checked ? cur.filter((id) => id !== placement.id) : [...cur, placement.id],
                        )}
                      />
                      <span>{operatorWorkflow.ownedEditPlacementLabel(placement.id, idx)}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'REORDER_PLACEMENTS' && (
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
                  <Textarea
                    value={operatorWorkflow.ownedEditGoal}
                    onChange={(e) => operatorWorkflow.setOwnedEditGoal(e.target.value)}
                    placeholder="Mô tả thay đổi mong muốn..."
                  />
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
        onConfirm={() => companion.deleteConversation(deleteTargetId)}
      />
    </AppShell>
  );
}

export function AgentWorkspace({
  catalog,
  returnTo: initialReturnTo,
  initialTaskId,
  initialConversationId,
  preselect: initialPreselect,
}: AgentWorkspaceProps) {
  const actorId = usePersonalActorId();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const searchParams = useSearchParams();
  const authReady = hydrated && !authLoading;

  const urlParams = useMemo<WorkspaceParsedUrl>(() => {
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
      workflowTaskId: normalized.kind === 'conversation' ? normalized.workflowTaskId : undefined,
      invalidMessage: normalized.kind === 'invalid' ? normalized.message : undefined,
      shouldReplace: normalized.shouldReplace,
      canonicalQuery: normalized.canonicalQuery,
      requestRecoveryId: searchParams.get('requestId') ?? undefined,
      editMode: searchParams.get('edit') === '1',
      editOperation: searchParams.get('operation'),
      editAssisted: searchParams.get('assisted') === '1',
      focusRoadmap: mode === 'OPERATOR',
      preselect: preselectResult.success ? preselectResult.data as CompanionContextRef : initialPreselect,
      returnTo: initialReturnTo,
    };
  }, [initialConversationId, initialPreselect, initialReturnTo, initialTaskId, searchParams]);

  if (!authReady) {
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto flex items-center gap-2 rounded-2xl border border-border/60 bg-card/70 px-5 py-4 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
          <p role="status">Đang kiểm tra phiên đăng nhập…</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AgentWorkspaceForActor
      key={actorId ?? 'guest'}
      actorId={actorId}
      catalog={catalog}
      returnTo={urlParams.returnTo}
      urlParams={urlParams}
    />
  );
}
