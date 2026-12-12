'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  Compass,
  ExternalLink,
  Loader2,
  Paperclip,
  Route,
  Sparkles,
} from 'lucide-react';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import type {
  CompanionConversationView,
  CompanionTurnView,
  OperatorCapabilities,
  OperatorTaskView,
  ResearchDelegationViewV1,
  ResearchViewV1,
  ResolvedCompanionContext,
  RoadmapCatalogSnapshot,
} from '@lms/types';
import { ResearchDelegationCard } from '@/components/research/research-delegation-card';
import { ResearchCompletionMessage } from '@/components/research/research-completion-message';
import { useResearchActivity } from '@/components/research/use-research-activity';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { personalApi, newPersonalCommandId, notifyPersonalRoadmapMutation } from '../personal-client';
import {
  canRecoverRoadmapAction,
  shouldRenderStandaloneOperatorTask,
  verifyWorkflowLinkage,
} from './agent-workspace-state';
import {
  TIMELINE_BOTTOM_THRESHOLD_PX,
  TIMELINE_SETTLED_BOTTOM_THRESHOLD_PX,
  computeScrollTopAfterPrepend,
  isTimelineNearBottom,
  isTimelineOverflowing,
  resolveNextStickToBottomState,
  shouldShowScrollToLatestButton,
} from './agent-timeline-scroll';
import { companionClonePersistenceMessage, cloneFlowFromPendingAction, type CompanionCloneFlow, type CompanionClonePending } from './companion-clone-state';
import { CompanionMarkdown, formatCompanionDisplayText } from './companion-markdown';
import { CompanionPracticeCard } from './companion-practice-card';
import { InlineAgentActivityCard } from './inline-agent-activity-card';
import { isTaintedCompanionTurn } from './companion-turn-privacy';
import {
  companionApiBase,
  companionCloneCopy,
  companionComposedCloneCandidates,
  companionComposedCloneSelection,
  companionCompositionProgressSummary,
  companionEditHandoffHref,
  companionItemEditDecisionForTurn,
  companionRoadmapDecisionForTurn,
  companionSettledModelNarrative,
  companionSettledReadProjection,
  companionSettledResult,
  companionTurnReasons,
  pendingCompanionTurnStatus,
  visibleCompanionTurnStatus,
  type CompanionItemEditDecision,
  type CompanionRoadmapDecision,
} from './companion-workspace-helpers';
import {
  operatorAutoPollDelay,
  operatorCommandRejectionMessage,
  operatorConfirmationBody,
  operatorOutcomeMessage,
} from './learning-operator-state';

function parseOperatorTaskView(data: unknown): OperatorTaskView | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as Partial<OperatorTaskView>;
  return typeof candidate.taskId === 'string' && typeof candidate.status === 'string' ? (candidate as OperatorTaskView) : null;
}

export function shouldPromoteInlineTaskToShared(task: OperatorTaskView, linked: boolean): boolean {
  return linked && task.kind === 'GOAL_TO_SKILLS' && task.status === 'WAITING_CONFIRMATION';
}

function formatCitationBlock(
  text: string,
  citationRefs: readonly string[],
  supportingSources: ReadonlyArray<{ citationRefs: readonly string[] }>,
  conversationId: string,
  turnId: string,
) {
  const citedSourceIndexes = new Set(citationRefs.flatMap((ref) => {
    const index = supportingSources.findIndex((source) => source.citationRefs.includes(ref));
    return index >= 0 ? [index] : [];
  }));
  const inlineSourceIndexes = new Set<number>();
  const formatted = formatCompanionDisplayText(text, { citationRefs, supportingSources });
  const linkedText = formatted.split(/(```[\s\S]*?```|`[^`]+`)/g).map((part) => {
    if (part.startsWith('`')) return part;
    return part.replace(/\[(\d+)\](?!\()/gu, (_marker, number: string) => {
      const index = Number(number) - 1;
      if (!citedSourceIndexes.has(index)) return '[nguồn chưa được xác minh]';
      inlineSourceIndexes.add(index);
      return `[${number}](/ai?conversation=${encodeURIComponent(conversationId)}#source-${turnId}-${index})`;
    });
  }).join('');

  return {
    text: linkedText,
    remainingSourceIndexes: [...citedSourceIndexes].filter((index) => !inlineSourceIndexes.has(index)),
  };
}

import { RoadmapWorkflowCard } from './roadmap-workflow-card';

function InlineTurnWorkflowLoader({
  taskId,
  conversationId,
  turnLink,
  actorId,
  catalog,
  capabilities,
  actionRead,
  onSelectFeedback,
  sharedOperatorTask,
  sharedOperatorHandlers,
  onSelectSharedTask,
}: {
  taskId: string;
  conversationId: string;
  turnLink: Pick<CompanionTurnView, 'actionRef' | 'actionRecovery'>;
  actorId: string | null;
  catalog?: RoadmapCatalogSnapshot | null;
  capabilities: OperatorCapabilities | null;
  actionRead: number;
  onSelectFeedback?: (task: OperatorTaskView) => void;
  sharedOperatorTask?: OperatorTaskView | null;
  onSelectSharedTask: (taskId: string) => void;
  sharedOperatorHandlers?: {
    busy: boolean;
    pending: boolean;
    proposalTitle: string;
    selectedSkills: string[];
    proposalEdited: boolean;
    previewLabels: Record<string, string>;
    previewGroupLabels?: Record<string, string>;
    previewEditIdentityReady?: boolean;
    previewResolutions: React.ComponentProps<typeof RoadmapWorkflowCard>['previewResolutions'];
    previewCatalogComplete: boolean;
    outcomeMessage: string;
    commandError?: string;
    onEditProposal: (title: string, skills: string[]) => void;
    onReviseProposal: () => void;
    onConfirm: () => void;
    onCancel: () => void;
    onRecover: () => void;
    onRefresh: () => void;
    onSubmitInput?: (answer: string) => void;
    onArchive: (id: string) => void;
  };
}) {
  const [localTask, setLocalTask] = useState<OperatorTaskView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [localReadRevision, setLocalReadRevision] = useState(0);
  const pendingCmd = useRef<{ action: 'cancel' | 'confirm' | 'recover'; body: Record<string, unknown>; expectedRevision: number } | null>(null);

  const sharedTaskLinked = Boolean(sharedOperatorTask?.taskId === taskId && verifyWorkflowLinkage({
    requestedConversationId: conversationId,
    requestedWorkflowTaskId: taskId,
    loadedConversationTurns: [turnLink],
    loadedTaskOrigin: sharedOperatorTask.pendingAction?.origin ?? null,
  }).linked);
  const usingShared = Boolean(sharedTaskLinked && sharedOperatorHandlers);
  const task = usingShared ? sharedOperatorTask! : localTask;

  useEffect(() => {
    if (usingShared || !actorId || !taskId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;

    const poll = async () => {
      try {
        const res = await personalApi<unknown>(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`, undefined, actorId);
        if (!active) return;
        const parsed = res.success ? parseOperatorTaskView(res.data) : null;
        const linked = parsed && verifyWorkflowLinkage({
          requestedConversationId: conversationId,
          requestedWorkflowTaskId: taskId,
          loadedConversationTurns: [turnLink],
          loadedTaskOrigin: parsed.pendingAction?.origin ?? null,
        }).linked;
        if (parsed && linked) {
          setLocalTask(parsed);
          if (shouldPromoteInlineTaskToShared(parsed, linked)) onSelectSharedTask(parsed.taskId);
          if (pendingCmd.current && parsed.revision > pendingCmd.current.expectedRevision) {
            pendingCmd.current = null;
            if (['WAITING_CONFIRMATION', 'WAITING_INPUT'].includes(parsed.status)) {
              setError('Trạng thái đã thay đổi. Hãy kiểm tra đề xuất mới.');
            } else {
              setError('');
            }
          } else if (!pendingCmd.current || ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(parsed.status)) {
            pendingCmd.current = null;
            setError('');
          }
          const delay = operatorAutoPollDelay(parsed, attempts);
          if (delay !== null && attempts++ < 20) timer = setTimeout(poll, delay);
        } else {
          setError(operatorCommandRejectionMessage(res.code, res.data) ?? 'Không thể tải trạng thái lộ trình.');
        }
      } catch {
        if (active) setError('Lỗi kết nối khi tải trạng thái lộ trình.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [actionRead, actorId, conversationId, localReadRevision, onSelectSharedTask, taskId, turnLink, usingShared]);

  const runLocalAction = async (action: 'cancel' | 'confirm' | 'recover') => {
    if (!actorId || actionBusy || !localTask) return;
    let command = pendingCmd.current;
    if (command && command.action !== action) return;
    if (!command) {
      const requestId = newPersonalCommandId();
      command = {
        action,
        expectedRevision: localTask.revision,
        body: action !== 'confirm'
          ? { requestId, expectedTaskRevision: localTask.revision }
          : operatorConfirmationBody(localTask, requestId),
      };
      pendingCmd.current = command;
    }
    setActionBusy(true); setError('');
    try {
      const res = await personalApi(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/${action}`, {
        method: 'POST', body: JSON.stringify(command.body),
      }, actorId);
      if (res.success || (res.code >= 400 && res.code < 500)) {
        pendingCmd.current = null;
        if (!res.success) setError(operatorCommandRejectionMessage(res.code, res.data) ?? 'Yêu cầu bị từ chối.');
      } else {
        setError('Chưa xác định kết quả. Thử lại sẽ dùng cùng mã yêu cầu.');
      }
      const updated = await personalApi<unknown>(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`, undefined, actorId);
      const parsed = updated.success ? parseOperatorTaskView(updated.data) : null;
      if (parsed) {
        setLocalTask(parsed);
        const planId = parsed.outcome && 'planId' in parsed.outcome ? parsed.outcome.planId : undefined;
        if (action === 'confirm' && typeof planId === 'string') notifyPersonalRoadmapMutation(actorId, { kind: 'lifecycle', planId });
      }
    } finally {
      setActionBusy(false);
      setLocalReadRevision(v => v + 1);
    }
  };

  if (!usingShared && loading && !localTask) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 text-xs text-muted-foreground shadow-2xs">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
        Đang tải đề xuất My Roadmap...
      </div>
    );
  }
  if (!task) {
    return error ? <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive">{error}</div> : null;
  }

  if (!usingShared && shouldPromoteInlineTaskToShared(task, true)) {
    return (
      <p role="status" className="rounded-xl border border-border bg-card/80 p-3 text-xs text-muted-foreground">
        Đang đồng bộ đề xuất để mở phần chỉnh sửa và xác minh nguồn.
      </p>
    );
  }

  return (
    <div className="grid gap-2">
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <RoadmapWorkflowCard
        embedded
        task={task}
        actorId={actorId}
        capabilities={capabilities}
        catalog={catalog ?? null}
        busy={usingShared ? sharedOperatorHandlers!.busy : actionBusy}
        pending={usingShared ? sharedOperatorHandlers!.pending : Boolean(pendingCmd.current)}
        proposalTitle={usingShared ? sharedOperatorHandlers!.proposalTitle : task.proposal?.title}
        selectedSkills={usingShared ? sharedOperatorHandlers!.selectedSkills : task.proposal?.skillRoadmapIds}
        proposalEdited={usingShared ? sharedOperatorHandlers!.proposalEdited : false}
        previewLabels={usingShared ? sharedOperatorHandlers!.previewLabels : undefined}
        previewGroupLabels={usingShared ? sharedOperatorHandlers!.previewGroupLabels : undefined}
        previewEditIdentityReady={usingShared ? sharedOperatorHandlers!.previewEditIdentityReady : false}
        previewResolutions={usingShared ? sharedOperatorHandlers!.previewResolutions : undefined}
        previewCatalogComplete={usingShared ? sharedOperatorHandlers!.previewCatalogComplete : true}
        outcomeMessage={usingShared ? sharedOperatorHandlers!.outcomeMessage : operatorOutcomeMessage(task)}
        commandError={usingShared ? sharedOperatorHandlers!.commandError : (error || undefined)}
        onEditProposal={usingShared ? sharedOperatorHandlers!.onEditProposal : undefined}
        onReviseProposal={usingShared ? sharedOperatorHandlers!.onReviseProposal : () => undefined}
        onConfirm={usingShared ? sharedOperatorHandlers!.onConfirm : () => void runLocalAction('confirm')}
        onCancel={usingShared ? sharedOperatorHandlers!.onCancel : () => void runLocalAction('cancel')}
        onRecover={usingShared ? sharedOperatorHandlers!.onRecover : () => void runLocalAction('recover')}
        onRefresh={usingShared ? sharedOperatorHandlers!.onRefresh : () => setLocalReadRevision(v => v + 1)}
        onSubmitInput={usingShared ? sharedOperatorHandlers!.onSubmitInput : undefined}
        onArchive={usingShared ? sharedOperatorHandlers!.onArchive : undefined}
      />
      {!usingShared && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status) && onSelectFeedback && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="ghost" className="text-xs" onClick={() => onSelectFeedback(task)}>
            {task.status === 'WAITING_INPUT' ? 'Trả lời yêu cầu qua khung chat' : 'Nhắn điều chỉnh qua khung chat'}
          </Button>
          <Button asChild type="button" size="sm" variant="link" className="text-xs">
            <Link href={`/my-roadmaps/operator?task=${encodeURIComponent(taskId)}`}>Mở bộ công cụ chỉnh sửa đầy đủ</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

export interface AgentChatTimelineProps {
  actorId: string | null;
  authReady: boolean;
  loading: boolean;
  conversation: CompanionConversationView | null;
  conversationId: string;
  catalog?: RoadmapCatalogSnapshot | null;
  companionEnabled?: boolean;
  companionActionsEnabled: boolean;
  developmentPreview?: boolean;
  operatorCapabilities: OperatorCapabilities | null;
  cloneFlows: Record<string, CompanionCloneFlow>;
  busy: boolean;
  actionPending: boolean;
  activeTurnPending: boolean;
  activeTurnId?: string;
  hasPending: boolean;
  optimisticTurn: {
    text: string;
    contexts: Pick<ResolvedCompanionContext, 'ref' | 'title' | 'providerDisposition'>[];
    status: 'SENDING' | 'UNKNOWN';
    message?: string;
  } | null;
  hasPendingFeedback: boolean;
  unavailableImages: Set<string>;
  turnCursor?: string;
  turnsLoading: boolean;
  actionRead: number;
  error: string;
  operatorTask: OperatorTaskView | null;
  operatorWorkflowHandlers: React.ComponentProps<typeof InlineTurnWorkflowLoader>['sharedOperatorHandlers'];
  onSelectSharedTask: (taskId: string) => void;
  operatorCommandError: string;
  operatorRecoveryNotFound: boolean;
  requestRecoveryId?: string;
  onRetryRecoveryLookup: () => void;
  onLoadOlderTurns: () => void;
  onQuickPrompt: (text: string, createMode?: boolean) => void;
  onRetryTurn: () => void;
  onSetUnavailableImage: (attachmentId: string, add: boolean) => void;
  onSaveCloneFlow: (conversationId: string, turnId: string, flow: CompanionCloneFlow) => void;
  onConfirmClone: (conversationId: string, turnId: string, flow: CompanionClonePending) => void;
  onCancelClone: (conversationId: string, turnId: string, flow: CompanionClonePending) => void;
  onCheckClone: (conversationId: string, turnId: string, flow: CompanionClonePending) => void;
  onPrepareClone: (conversationId: string, turnId: string, sourceRoadmapId: string, defaultTitle: string) => void;
  onSelectComposedClone: (turn: CompanionTurnView, candidateId: string) => void;
  onOpenComposedOperatorSelection: (turn: CompanionTurnView, candidateId: string, operation: 'CREATE' | 'APPEND') => void;
  onPrepareRoadmapRecovery: (recovery: { conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']> }, requiresForm: boolean) => void;
  onOpenRoadmapDecision: (turn: CompanionTurnView, decision: CompanionRoadmapDecision, cloneTitle: string | null) => void;
  onOpenItemEditDecision?: (turn: CompanionTurnView, decision: CompanionItemEditDecision) => void;
  onSelectFeedbackTask: (task: OperatorTaskView) => void;
  onPracticeReveal: (turnId: string, questionId: string, stage: string) => void;
  delegations?: readonly ResearchDelegationViewV1[];
  onOpenResearchActivity?: () => void;
  onRequestCancelResearchTask?: (task: ResearchViewV1) => void;
  onDelegationSettled?: () => void;
  onOpenArtifact?: (artifactId: string) => void;
  onOpenStudySession?: (sessionId: string) => void;
  roadmapWorkflowStage?: string;
  autoPreparingTurnId?: string | null;
  onClarificationReply?: (answer: string) => void;
}

export function AgentChatTimeline(props: AgentChatTimelineProps) {
  const {
    actorId,
    loading,
    conversation,
    conversationId,
    catalog,
    companionEnabled,
    companionActionsEnabled,
    developmentPreview,
    operatorCapabilities,
    cloneFlows,
    busy,
    actionPending,
    activeTurnPending,
    activeTurnId,
    hasPending,
    optimisticTurn,
    hasPendingFeedback,
    unavailableImages,
    turnCursor,
    turnsLoading,
    actionRead,
    error,
    operatorTask,
    operatorWorkflowHandlers,
    onSelectSharedTask,
    operatorCommandError,
    operatorRecoveryNotFound,
    requestRecoveryId,
    onRetryRecoveryLookup,
    onLoadOlderTurns,
    onQuickPrompt,
    onRetryTurn,
    onSetUnavailableImage,
    onSaveCloneFlow,
    onConfirmClone,
    onCancelClone,
    onCheckClone,
    onPrepareClone,
    onSelectComposedClone,
    onOpenComposedOperatorSelection,
    onPrepareRoadmapRecovery,
    onOpenRoadmapDecision,
    onOpenItemEditDecision,
    onSelectFeedbackTask,
    onPracticeReveal,
    delegations,
    onOpenResearchActivity,
    onRequestCancelResearchTask,
    onDelegationSettled,
    onOpenArtifact,
    onOpenStudySession,
    roadmapWorkflowStage,
    autoPreparingTurnId,
    onClarificationReply,
  } = props;
  const [clarifyInputs, setClarifyInputs] = useState<Record<string, string>>({});
  const researchActivity = useResearchActivity();
  const handleJumpToOriginTurn = useCallback((originTurnId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(`turn-${originTurnId}`);
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const programmaticScrollActiveRef = useRef(false);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingHistoryAnchorRef = useRef<{ previousScrollHeight: number; previousScrollTop: number } | null>(null);
  const prevTurnsCountRef = useRef(0);
  const prevFirstTurnIdRef = useRef<string | undefined>(undefined);
  const prevActiveTurnPendingRef = useRef(activeTurnPending);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [cloneAction, setCloneAction] = useState<{
    kind: 'save' | 'cancel';
    conversationId: string;
    turnId: string;
    flow: CompanionClonePending;
  } | null>(null);
  const currentClone = cloneAction && cloneFlows[cloneAction.turnId];
  const canConfirmClone = !!cloneAction && !busy && conversation?.conversationId === cloneAction.conversationId
    && currentClone?.kind === 'PENDING' && currentClone.status === 'READY' && !currentClone.lookupOnly
    && currentClone.proposalId === cloneAction.flow.proposalId && currentClone.previewHash === cloneAction.flow.previewHash
    && currentClone.command?.commandId === cloneAction.flow.command?.commandId
    && currentClone.command?.sourceFingerprint === cloneAction.flow.command?.sourceFingerprint
    && currentClone.command?.title === cloneAction.flow.command?.title;

  const clearProgrammaticScroll = useCallback(() => {
    programmaticScrollActiveRef.current = false;
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  }, []);

  const syncScrollMetrics = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = isTimelineNearBottom(el, TIMELINE_BOTTOM_THRESHOLD_PX);
    const overflowing = isTimelineOverflowing(el, TIMELINE_BOTTOM_THRESHOLD_PX);
    setIsAtBottom(atBottom);
    setIsOverflowing(overflowing);
  }, []);

  const snapToBottomInstant = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
    setIsAtBottom(true);
    setIsOverflowing(isTimelineOverflowing(el, TIMELINE_BOTTOM_THRESHOLD_PX));
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const prevScrollTop = lastScrollTopRef.current;
    const nextScrollTop = el.scrollTop;
    lastScrollTopRef.current = nextScrollTop;
    const overflowing = isTimelineOverflowing(el, TIMELINE_BOTTOM_THRESHOLD_PX);
    setIsOverflowing(overflowing);
    if (programmaticScrollActiveRef.current) {
      if (isTimelineNearBottom(el, TIMELINE_SETTLED_BOTTOM_THRESHOLD_PX)) {
        clearProgrammaticScroll();
        setIsAtBottom(true);
      }
      return;
    }
    const atBottom = isTimelineNearBottom(el, TIMELINE_BOTTOM_THRESHOLD_PX);
    const nextStick = resolveNextStickToBottomState({
      currentStickToBottom: stickToBottomRef.current,
      nearBottom: atBottom,
      scrollTop: nextScrollTop,
      previousScrollTop: prevScrollTop,
    });
    stickToBottomRef.current = nextStick;
    if (nextStick && !atBottom) {
      snapToBottomInstant();
      return;
    }
    setIsAtBottom(atBottom);
  }, [clearProgrammaticScroll, snapToBottomInstant]);

  const handleManualScrollIntent = useCallback(() => {
    if (programmaticScrollActiveRef.current) {
      clearProgrammaticScroll();
      const el = containerRef.current;
      if (el) {
        const atBottom = isTimelineNearBottom(el, TIMELINE_BOTTOM_THRESHOLD_PX);
        stickToBottomRef.current = atBottom;
        setIsAtBottom(atBottom);
      }
    }
  }, [clearProgrammaticScroll]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = containerRef.current;
    if (!el) return;
    clearProgrammaticScroll();
    stickToBottomRef.current = true;
    setIsAtBottom(true);
    if (behavior === 'auto') {
      snapToBottomInstant();
      return;
    }
    programmaticScrollActiveRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    programmaticTimerRef.current = setTimeout(() => {
      clearProgrammaticScroll();
      if (stickToBottomRef.current) {
        snapToBottomInstant();
      } else {
        syncScrollMetrics();
      }
    }, 650);
  }, [clearProgrammaticScroll, snapToBottomInstant, syncScrollMetrics]);

  // Check if operatorTask is already linked inside conversation turns
  const operatorTaskLinkedInConversation = Boolean(
    operatorTask && conversation?.turns.some(
      (turn) => !isTaintedCompanionTurn(turn) && turn.actionRef?.kind === 'ROADMAP' && turn.actionRef.taskId === operatorTask.taskId,
    ),
  );
  const showStandaloneOperator = shouldRenderStandaloneOperatorTask({
    operatorTask,
    conversationId,
    linkedInConversation: operatorTaskLinkedInConversation,
  });
  const optimisticTurnAlreadyPersisted = Boolean(
    optimisticTurn?.status === 'SENDING' && activeTurnPending && activeTurnId
    && conversation?.turns.some((turn) => turn.turnId === activeTurnId),
  );
  const hasTurnOutcomeMessage = Boolean(conversation?.turns.some((turn) => {
    const status = visibleCompanionTurnStatus(turn);
    return status === 'FAILED' || status === 'UNKNOWN';
  }));

  const isEmpty = !conversation?.turns.length && !optimisticTurn && !activeTurnPending && !showStandaloneOperator && !requestRecoveryId;
  const standaloneTaskId = showStandaloneOperator ? operatorTask?.taskId : undefined;

  useLayoutEffect(() => {
    clearProgrammaticScroll();
    pendingHistoryAnchorRef.current = null;
    stickToBottomRef.current = true;
    prevTurnsCountRef.current = 0;
    prevFirstTurnIdRef.current = undefined;
    snapToBottomInstant();
    const frame = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => {
          if (stickToBottomRef.current) snapToBottomInstant();
        })
      : undefined;
    return () => {
      if (frame !== undefined && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    };
  }, [conversationId, standaloneTaskId, clearProgrammaticScroll, snapToBottomInstant]);

  useEffect(() => {
    const wasPending = prevActiveTurnPendingRef.current;
    prevActiveTurnPendingRef.current = activeTurnPending;
    if (!wasPending && activeTurnPending) {
      stickToBottomRef.current = true;
      snapToBottomInstant();
    }
  }, [activeTurnPending, snapToBottomInstant]);

  const turnsLength = conversation?.turns.length ?? 0;
  const firstTurnId = conversation?.turns[0]?.turnId;

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (pendingHistoryAnchorRef.current && turnsLength > prevTurnsCountRef.current && firstTurnId !== prevFirstTurnIdRef.current) {
      el.scrollTop = computeScrollTopAfterPrepend({
        ...pendingHistoryAnchorRef.current,
        nextScrollHeight: el.scrollHeight,
      });
      lastScrollTopRef.current = el.scrollTop;
      pendingHistoryAnchorRef.current = null;
      stickToBottomRef.current = false;
      syncScrollMetrics();
    } else if (stickToBottomRef.current && (turnsLength > 0 || activeTurnPending || showStandaloneOperator)) {
      snapToBottomInstant();
    } else {
      syncScrollMetrics();
    }
    prevTurnsCountRef.current = turnsLength;
    prevFirstTurnIdRef.current = firstTurnId;
  }, [turnsLength, firstTurnId, activeTurnPending, showStandaloneOperator, snapToBottomInstant, syncScrollMetrics]);

  useEffect(() => {
    if (!turnsLoading) pendingHistoryAnchorRef.current = null;
  }, [turnsLoading]);

  useEffect(() => {
    const el = containerRef.current;
    const contentEl = contentRef.current;
    if (!el) return;
    const onScrollEnd = () => {
      if (!programmaticScrollActiveRef.current) return;
      clearProgrammaticScroll();
      if (stickToBottomRef.current) {
        snapToBottomInstant();
      } else {
        syncScrollMetrics();
      }
    };
    el.addEventListener('scrollend', onScrollEnd);
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (pendingHistoryAnchorRef.current) return;
          if (stickToBottomRef.current) {
            snapToBottomInstant();
          } else {
            syncScrollMetrics();
          }
        })
      : null;
    if (observer) {
      observer.observe(el);
      if (contentEl) observer.observe(contentEl);
    }
    return () => {
      el.removeEventListener('scrollend', onScrollEnd);
      observer?.disconnect();
      clearProgrammaticScroll();
    };
  }, [clearProgrammaticScroll, snapToBottomInstant, syncScrollMetrics]);

  const handleLoadOlderTurns = useCallback(() => {
    const el = containerRef.current;
    if (el) {
      pendingHistoryAnchorRef.current = {
        previousScrollHeight: el.scrollHeight,
        previousScrollTop: el.scrollTop,
      };
    }
    stickToBottomRef.current = false;
    onLoadOlderTurns();
  }, [onLoadOlderTurns]);

  const showScrollToLatest = shouldShowScrollToLatestButton({
    isAtBottom,
    stickToBottom: stickToBottomRef.current,
    loading,
    hasContent: !isEmpty || activeTurnPending,
    isOverflowing,
    programmaticScrollActive: programmaticScrollActiveRef.current,
  });

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        onWheel={handleManualScrollIntent}
        onTouchMove={handleManualScrollIntent}
        className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4 sm:px-6"
      >
        <div ref={contentRef} className="mx-auto flex min-h-full w-full max-w-4xl flex-col gap-4">
          {developmentPreview && (
            <Alert>
              <AlertDescription className="text-xs">
                Một số phản hồi minh họa đang dùng dữ liệu kiểm thử cục bộ; nguồn học liên kết được lấy từ catalog NexEdu.
              </AlertDescription>
            </Alert>
          )}

          {requestRecoveryId && !operatorTask && (
            <Alert variant="warning">
              <AlertTitle>{operatorRecoveryNotFound ? 'Chưa tìm thấy yêu cầu đã gửi' : 'Đang khôi phục yêu cầu đã gửi'}</AlertTitle>
              <AlertDescription className="text-xs">
                {operatorRecoveryNotFound
                  ? 'Máy chủ chưa ghi nhận tác vụ cho mã này. Có thể kiểm tra lại trước khi gửi yêu cầu mới.'
                  : 'Đang tra cứu trạng thái theo đúng mã yêu cầu đã gửi.'}
                <div className="mt-2">
                  <Button type="button" size="sm" variant="outline" onClick={onRetryRecoveryLookup}>
                    Tra lại yêu cầu
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {isEmpty && (
            <div className="my-auto flex flex-col items-center justify-center px-2 py-6 text-center sm:py-12">
              <Agent1Avatar className="mb-4 size-14" />
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Hôm nay bạn muốn học hay lập lộ trình nào?
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                Hỏi đáp kiến thức công nghệ, nhờ AI phân tích chuyên sâu, ôn tập cùng Study Coach hoặc yêu cầu lập My Roadmap ngay trong hội thoại.
              </p>
              <div className="mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
                {['Java khác JavaScript thế nào?', 'Giải thích JOIN trong SQL'].map((text) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => onQuickPrompt(text, false)}
                    className="inline-flex min-h-9 items-center rounded-full border border-border/80 bg-card/80 px-3.5 py-1.5 text-xs font-medium text-foreground/85 shadow-2xs transition-colors hover:border-primary/40 hover:bg-secondary hover:text-foreground"
                  >
                    {text}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onQuickPrompt('Lập lộ trình học SQL từ con số 0', true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-2xs transition-colors hover:bg-primary/15"
                >
                  <Route className="size-3.5" aria-hidden="true" />
                  Lập lộ trình học SQL
                </button>
              </div>
            </div>
          )}

          {turnCursor && (
            <div className="flex justify-center">
              <Button type="button" variant="outline" size="sm" disabled={turnsLoading} loading={turnsLoading} onClick={handleLoadOlderTurns}>
                {turnsLoading ? 'Đang tải tin nhắn...' : 'Tải thêm tin nhắn cũ'}
              </Button>
            </div>
          )}

          {/* Conversation turns */}
          {conversation?.turns.map((turn, turnIndex) => {
            const isLatestTurn = turnIndex === (conversation?.turns.length ?? 0) - 1;
            const hasSubsequentRoadmapAction = Boolean(
              conversation?.turns.slice(turnIndex + 1).some((later) => later.actionRef?.kind === 'ROADMAP'),
            );
            const decision = companionRoadmapDecisionForTurn(turn);
            const itemEditDecision = companionItemEditDecisionForTurn(turn);
            const runStatus = visibleCompanionTurnStatus(turn);
            const nativeCloneAction = !isTaintedCompanionTurn(turn)
              ? cloneFlowFromPendingAction(turn.pendingAction, conversationId, turn.turnId) : null;
            const selectedComposedClone = companionComposedCloneSelection(turn, conversationId);
            const composedCloneCandidates = companionComposedCloneCandidates(turn, conversationId);
            const append = decision?.destination.kind === 'APPEND' ? decision.destination : null;
            const clone = decision?.destination.kind === 'CLONE' ? decision.destination
              : nativeCloneAction ? { kind: 'CLONE' as const, sourceRoadmapId: nativeCloneAction.sourceRoadmapId! }
                : selectedComposedClone ? { kind: 'CLONE' as const, sourceRoadmapId: selectedComposedClone.sourceRoadmapId } : null;
            const createGoal = decision && 'goal' in decision ? decision.goal : '';
            const safeResult = companionSettledResult(turn);
            const modelNarrative = companionSettledModelNarrative(turn);
            const readProjection = companionSettledReadProjection(turn, conversation, conversationId);
            const skillTitle = append
              ? catalog?.dataset.roadmaps.find((roadmap) => roadmap.id === append.skillRoadmapId)?.title ?? 'Skill công khai'
              : null;
            const cloneTitle = clone
              ? catalog?.dataset.roadmaps.find((roadmap) => roadmap.id === clone.sourceRoadmapId)?.title ?? selectedComposedClone?.sourceTitle ?? companionCloneCopy.publicRoadmap
              : null;
            const cloneFlow = clone ? cloneFlows[turn.turnId] ?? nativeCloneAction : undefined;
            const compositionProgress = companionCompositionProgressSummary(turn, cloneFlow);
            const ownedEditHandoffHref = companionEditHandoffHref(turn);
            const researchPresentation =
              turn.presentation &&
              (turn.presentation.kind === 'RESEARCH_RESULT' || turn.presentation.kind === 'RESEARCH_RESULT_EXPIRED')
                ? turn.presentation
                : null;
            const boundDelegation = turn.researchDelegationRef
              ? delegations?.find((d) => d.id === turn.researchDelegationRef?.delegationId) ??
                researchActivity.getDelegationById(conversationId, turn.researchDelegationRef.delegationId) ??
                null
              : null;

            return (
              <article id={`turn-${turn.turnId}`} key={turn.turnId} className="flex min-w-0 flex-col gap-3.5">
                {researchPresentation ? (
                  <ResearchCompletionMessage
                    presentation={researchPresentation}
                    onJumpToOrigin={handleJumpToOriginTurn}
                  />
                ) : (
                  <>
                {compositionProgress && !isTaintedCompanionTurn(turn) && (
                  <section aria-label="Tiến độ tác vụ đã chọn" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/25 bg-primary/5 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-foreground">Đang theo dõi yêu cầu của bạn</h3>
                      <span role="status" className="rounded-full bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        {compositionProgress.statusLabel}
                      </span>
                    </div>
                    {compositionProgress.operationLabel && (
                      <p className="mt-1.5 text-xs font-medium text-primary">
                        {compositionProgress.operationLabel}{compositionProgress.sourceTitle ? `: ${compositionProgress.sourceTitle}` : ''}
                      </p>
                    )}
                    <ol className="mt-2.5 grid gap-1.5" aria-label="Các bước xử lý">
                      {compositionProgress.steps.map((step) => (
                        <li key={step.key} className="flex items-center justify-between gap-3 rounded-lg bg-background/80 px-3 py-1.5 text-xs">
                          <span className="text-foreground">{step.label}</span>
                          <span className="shrink-0 text-muted-foreground">{step.statusLabel}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {turn.reason === 'ATTACHMENT_UNAVAILABLE' && (
                  <p role="status" className="rounded-xl border border-border/60 bg-card/60 px-4 py-3 text-xs text-muted-foreground">
                    Ảnh đã hết hạn hoặc bị thu hồi. Hãy gửi câu hỏi mới nếu bạn cần phân tích tiếp.
                  </p>
                )}

                {(turn.inputText || turn.imageRefs?.length) && (
                  <div className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-xs bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-xs sm:max-w-[78%]">
                    {turn.imageRefs && turn.imageRefs.length > 0 && (
                      <div className="mb-2 flex flex-col gap-1.5">
                        {!unavailableImages.has(turn.imageRefs[0]!.attachmentId) ? (
                          <Image
                            src={`${companionApiBase}/conversations/${conversationId}/attachments/${turn.imageRefs[0]!.attachmentId}/content`}
                            alt={turn.imageRefs[0]?.filename || 'Ảnh đính kèm'}
                            width={512}
                            height={384}
                            unoptimized
                            className="max-h-48 max-w-full rounded-lg object-contain"
                            onError={() => onSetUnavailableImage(turn.imageRefs![0]!.attachmentId, true)}
                          />
                        ) : (
                          <div className="flex items-center gap-2 text-xs">
                            <span>Ảnh không tải được hoặc đã hết hạn.</span>
                            <button type="button" className="underline" onClick={() => onSetUnavailableImage(turn.imageRefs![0]!.attachmentId, false)}>
                              Thử lại
                            </button>
                          </div>
                        )}
                        <span className="flex items-center gap-1.5 rounded-lg bg-primary-foreground/15 px-2.5 py-1 text-xs font-medium">
                          <Paperclip className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{turn.imageRefs[0]?.filename || 'Hình ảnh đính kèm'}</span>
                        </span>
                      </div>
                    )}
                    {turn.inputText || (!turn.imageRefs?.length ? '' : 'Nội dung câu hỏi không còn khả dụng.')}
                  </div>
                )}

                {turn.actionRef && turn.actionRef.kind === 'ROADMAP' && !isTaintedCompanionTurn(turn) && (
                  <InlineTurnWorkflowLoader
                    key={`${turn.actionRef.taskId}:${actionRead}`}
                    taskId={turn.actionRef.taskId}
                    conversationId={conversationId}
                    turnLink={turn}
                    actorId={actorId}
                    catalog={catalog}
                    capabilities={operatorCapabilities}
                    actionRead={actionRead}
                    onSelectFeedback={onSelectFeedbackTask}
                    sharedOperatorTask={operatorTask}
                    sharedOperatorHandlers={operatorWorkflowHandlers}
                    onSelectSharedTask={onSelectSharedTask}
                  />
                )}

                {((turn.status === 'COMPLETED' && (Boolean(decision) || Boolean(itemEditDecision) || Boolean(selectedComposedClone))) || Boolean(nativeCloneAction)) && (decision || itemEditDecision || nativeCloneAction || selectedComposedClone) && (
                  cloneFlow?.kind === 'RECEIPT' ? (
                    <section aria-label={companionCloneCopy.receipt} className="mr-auto w-full max-w-lg rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 shadow-2xs">
                      <div className="flex items-center gap-2 font-semibold text-success">
                        <Sparkles className="size-4 shrink-0" aria-hidden="true" />
                        <span>{companionCloneCopy.receipt}</span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-foreground">{cloneFlow.title}</p>
                      <div className="mt-3">
                        <Link
                          href={`/my-roadmaps/${encodeURIComponent(cloneFlow.planId)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                        >
                          {companionCloneCopy.openRoadmap}
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </section>
                  ) : clone && cloneFlow?.kind === 'PENDING' ? (
                    <section aria-label={companionCloneCopy.preview} className="mr-auto w-full max-w-lg rounded-2xl border border-primary/40 bg-primary/10 p-4 shadow-sm">
                      <div className="flex items-center gap-2 font-semibold text-primary">
                        <Sparkles className="size-4 shrink-0" aria-hidden="true" />
                        <span>
                          {cloneFlow.status === 'CANCELLED' ? companionCloneCopy.cancelled
                            : cloneFlow.status === 'EXPIRED' ? companionCloneCopy.expired
                              : cloneFlow.status === 'UNKNOWN' ? companionCloneCopy.checking
                                : `${companionCloneCopy.preview}: ${cloneFlow.sourceTitle ?? cloneTitle ?? companionCloneCopy.publicRoadmap}`}
                        </span>
                      </div>
                      {cloneFlow.itemCount !== undefined && cloneFlow.groupCount !== undefined && (
                        <p className="mt-1.5 text-xs text-foreground/90">
                          {companionCloneCopy.structurePrefix} <strong>{cloneFlow.groupCount}</strong> {companionCloneCopy.structureMiddle}{' '}
                          <strong>{cloneFlow.itemCount}</strong> {companionCloneCopy.structureSuffix}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {cloneFlow.status === 'UNKNOWN' ? companionCloneCopy.unknown
                          : cloneFlow.status === 'CANCELLED' ? companionCloneCopy.cancelledDescription
                            : cloneFlow.status === 'EXPIRED' ? companionCloneCopy.expiredDescription
                              : companionCloneCopy.notSaved}
                      </p>
                      {cloneFlow.command && (
                        <label className="mt-3 grid gap-1.5 text-xs font-medium text-foreground" htmlFor={`clone-title-${turn.turnId}`}>
                          {companionCloneCopy.title}
                          <input
                            id={`clone-title-${turn.turnId}`}
                            value={cloneFlow.command.title}
                            maxLength={200}
                            disabled={busy || cloneFlow.status !== 'READY'}
                            onChange={(event) => onSaveCloneFlow(conversation.conversationId, turn.turnId, {
                              ...cloneFlow,
                              titleConflict: false,
                              command: { ...cloneFlow.command!, title: event.target.value },
                            })}
                            className="min-h-10 rounded-lg border border-input bg-background px-3 text-sm font-normal"
                          />
                        </label>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {cloneFlow.status === 'READY' && cloneFlow.command && (
                          <>
                            <Button
                              type="button" size="sm"
                              disabled={busy || !cloneFlow.command.title.trim() || cloneFlow.lookupOnly}
                              loading={busy}
                              onClick={() => setCloneAction({ kind: 'save', conversationId: conversation.conversationId, turnId: turn.turnId, flow: cloneFlow })}
                            >
                              {companionCloneCopy.confirm}
                            </Button>
                            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setCloneAction({ kind: 'cancel', conversationId: conversation.conversationId, turnId: turn.turnId, flow: cloneFlow })}>
                              {companionCloneCopy.cancel}
                            </Button>
                          </>
                        )}
                        {cloneFlow.status === 'UNKNOWN' && (
                          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onCheckClone(conversation.conversationId, turn.turnId, cloneFlow)}>
                            {companionCloneCopy.check}
                          </Button>
                        )}
                      </div>
                    </section>
                  ) : selectedComposedClone ? (
                    <section aria-label="Tiếp tục bản sao đã chọn" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4">
                      <p className="text-sm font-medium text-foreground">Đã chọn lộ trình {selectedComposedClone.sourceTitle}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Mở lại bản xem trước cho đúng yêu cầu này.</p>
                      {companionEnabled !== false && (
                        <Button
                          type="button" size="sm" className="mt-3"
                          disabled={busy || actionPending || activeTurnPending || hasPending}
                          onClick={() => onPrepareClone(conversationId, turn.turnId, selectedComposedClone.sourceRoadmapId, selectedComposedClone.sourceTitle)}
                        >
                          Tiếp tục xem trước
                        </Button>
                      )}
                    </section>
                  ) : decision && companionActionsEnabled && !hasSubsequentRoadmapAction ? (
                    autoPreparingTurnId === turn.turnId ? (
                      <section aria-label="Đang tạo bản xem trước My Roadmap" className="mr-auto flex w-full max-w-lg items-center gap-2.5 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
                        <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
                        <span>Đang tạo bản xem trước My Roadmap về {createGoal || 'mục tiêu đã chọn'}...</span>
                      </section>
                    ) : (
                      <section aria-label="Đề xuất My Roadmap" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4">
                        <p className="text-sm font-medium text-foreground">
                          {append
                            ? `Xem trước việc thêm ${skillTitle} vào My Roadmap`
                            : clone
                              ? `Xem trước việc sao chép ${cloneTitle} vào My Roadmap`
                              : `Xem trước My Roadmap về ${createGoal || 'mục tiêu đã chọn'}`}
                        </p>
                        <Button
                          type="button" size="sm" className="mt-3"
                          disabled={busy || actionPending || activeTurnPending || hasPending || (!clone && !operatorCapabilities?.enabled)}
                          onClick={() => onOpenRoadmapDecision(turn, decision, cloneTitle)}
                        >
                          <Sparkles className="mr-1.5 size-4" aria-hidden="true" />
                          Chuẩn bị bản xem trước
                        </Button>
                      </section>
                    )
                  ) : itemEditDecision && companionActionsEnabled && onOpenItemEditDecision ? (
                    <section aria-label="Đề xuất chỉnh sửa My Roadmap" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4">
                      <p className="text-sm font-medium text-foreground">
                        Xem trước chỉnh sửa My Roadmap ({itemEditDecision.operation === 'ITEM_ADD' ? 'Thêm mục'
                          : itemEditDecision.operation === 'ITEM_REMOVE' ? 'Xóa mục'
                            : itemEditDecision.operation === 'ITEM_UPDATE' ? 'Cập nhật mục'
                              : itemEditDecision.operation === 'ITEM_REORDER' ? 'Sắp xếp mục'
                                : itemEditDecision.operation === 'EDIT_COMPOSED_STRUCTURE' ? 'Tổ chức lại giai đoạn & mục'
                                  : 'Đổi tên lộ trình'})
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">{itemEditDecision.summary}</p>
                      <Button
                        type="button" size="sm" className="mt-3"
                        disabled={busy || actionPending || activeTurnPending || hasPending || !operatorCapabilities?.enabled}
                        onClick={() => onOpenItemEditDecision(turn, itemEditDecision)}
                      >
                        <Sparkles className="mr-1.5 size-4" aria-hidden="true" />
                        Chuẩn bị bản xem trước chỉnh sửa
                      </Button>
                    </section>
                  ) : null
                )}

                {turn.actionRecovery && turn.actionRecovery.phase === 'PREPARED' && !isTaintedCompanionTurn(turn) && (
                  <div className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4 text-xs">
                    <p className="font-semibold text-primary">Đang chờ hoàn tất chuẩn bị lộ trình</p>
                    <p className="mt-1 text-muted-foreground">Mục tiêu: {turn.actionRecovery.reviewedGoal}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {canRecoverRoadmapAction(turn.actionRecovery, Boolean(operatorCapabilities?.enabled)) ? (
                        <Button
                          type="button" size="sm" disabled={busy}
                          onClick={() => onPrepareRoadmapRecovery(
                            { conversationId: conversation.conversationId, recovery: turn.actionRecovery! },
                            Boolean(turn.actionRecovery!.expectedRevision !== undefined && turn.actionRecovery!.operatorConsent),
                          )}
                        >
                          {turn.actionRecovery.expectedRevision !== undefined && turn.actionRecovery.operatorConsent
                            ? 'Tiếp tục chuẩn bị'
                            : 'Kết nối yêu cầu đã có'}
                        </Button>
                      ) : (
                        <p className="text-muted-foreground">Yêu cầu cũ thiếu dữ liệu khôi phục an toàn.</p>
                      )}
                    </div>
                  </div>
                )}

                {turn.practice && (
                  <CompanionPracticeCard
                    practice={turn.practice}
                    busy={busy}
                    interactive={false}
                    onReveal={(questionId, stage) => onPracticeReveal(turn.turnId, questionId, stage)}
                  />
                )}

                {safeResult && (
                  <div className="mr-auto w-full min-w-0 rounded-2xl border border-border/70 bg-card/85 p-4 shadow-xs backdrop-blur-md sm:p-5">
                    <div className="mb-3 flex items-center gap-2 border-b border-border/40 pb-2.5">
                      <Agent1Avatar className="size-6" />
                      <h2 className="text-xs font-semibold text-foreground">
                        {turn.answerPurpose === 'CATALOG_LOOKUP'
                          ? 'Kết quả tra cứu NexEdu'
                          : turn.contextSummary?.some((c) => c.providerDisposition === 'LOCAL_ONLY')
                            ? 'NexEdu · Ngữ cảnh cục bộ'
                            : 'Trợ lý học tập NexEdu'}
                      </h2>
                    </div>

                    {turn.contextSummary?.length ? (
                      <p className="mb-3 text-xs text-muted-foreground">
                        {turn.contextSummary.map(context =>
                          `${context.title} (${context.providerDisposition === 'LOCAL_ONLY'
                            ? (context.ref.kind === 'MY_ROADMAP' ? 'Theo quyền truy cập' : 'Chỉ dùng trong NexEdu')
                            : 'Có thể dùng với AI'})`,
                        ).join(' · ')}
                      </p>
                    ) : null}

                    <div className="flex min-w-0 flex-col gap-3 text-sm leading-relaxed">
                      {safeResult.blocks.map((block, index) => {
                        const citationDisplay = formatCitationBlock(
                          block.text, block.citationRefs, safeResult.supportingSources, conversationId, turn.turnId,
                        );
                        return (
                          <div key={index} className="min-w-0">
                            <CompanionMarkdown text={citationDisplay.text} />
                            {citationDisplay.remainingSourceIndexes.map((sourceIndex) => (
                              <a key={sourceIndex} href={`#source-${turn.turnId}-${sourceIndex}`} className="ml-1 text-xs text-primary underline" aria-label={`Nguồn hỗ trợ ${sourceIndex + 1}`}>
                                [{sourceIndex + 1}]
                              </a>
                            ))}
                          </div>
                        );
                      })}
                    </div>

                    {modelNarrative && (
                      <section aria-label="Phần AI tổng hợp từ nguồn đã đọc" className="mt-4 border-t border-border/40 pt-3">
                        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">AI tổng hợp từ các nguồn đã đọc</h3>
                        <div className="flex flex-col gap-2.5 text-sm">
                          {modelNarrative.blocks.map((block, index) => {
                            const citationDisplay = formatCitationBlock(
                              block.text, block.citationRefs, safeResult.supportingSources, conversationId, turn.turnId,
                            );
                            return (
                              <div key={index}>
                                <CompanionMarkdown text={citationDisplay.text} />
                                {citationDisplay.remainingSourceIndexes.map((sourceIndex) => (
                                  <a key={sourceIndex} href={`#source-${turn.turnId}-${sourceIndex}`} className="ml-1 text-xs text-primary underline" aria-label={`Nguồn hỗ trợ ${sourceIndex + 1}`}>
                                    [{sourceIndex + 1}]
                                  </a>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {safeResult.supportingSources.length > 0 && (
                      <div className="mt-4 border-t border-border/40 pt-3">
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nguồn hỗ trợ</h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {safeResult.supportingSources.map((source, index) => (
                            <Link
                              id={`source-${turn.turnId}-${index}`}
                              key={'itemId' in source ? `ITEM:${source.itemId}` : `${source.kind}:${source.sourceId}`}
                              href={source.href}
                              target={source.href.startsWith('http') ? '_blank' : undefined}
                              rel={source.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                              className="truncate rounded-xl border border-border/60 bg-background/60 p-2.5 text-xs transition-colors hover:bg-secondary"
                            >
                              <span className="font-semibold text-primary">[{index + 1}]</span> {source.title}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {safeResult.relatedLearning?.length ? (
                      <div className="mt-4 border-t border-border/40 pt-3">
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Học thêm trên NexEdu</h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {safeResult.relatedLearning.map((resource) => (
                            <Link
                              key={resource.roadmapId}
                              href={resource.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group flex items-start justify-between gap-2 rounded-xl border border-border/60 bg-background/60 p-3 text-xs transition-colors hover:border-primary/30 hover:bg-secondary/70"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold text-foreground group-hover:text-primary">{resource.title}</span>
                                <p className="mt-0.5 line-clamp-1 text-muted-foreground">{resource.reason}</p>
                              </div>
                              <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {safeResult.groundingStatus !== 'GROUNDED' && (
                      <p className="mt-3 text-[11px] text-muted-foreground">
                        {turn.actionDecision && ['PREPARE_ROADMAP', 'PREPARE_CREATE', 'PREPARE_CLONE', 'PREPARE_APPEND'].includes(turn.actionDecision.kind)
                          ? companionClonePersistenceMessage(cloneFlow)
                          : safeResult.groundingStatus === 'GENERAL'
                            ? 'Giải thích từ kiến thức chung của AI; hãy kiểm chứng nội dung quan trọng.'
                            : 'Chưa đủ nguồn NexEdu để xác minh nội dung này.'}
                      </p>
                    )}
                  </div>
                )}

                {turn.status === 'COMPLETED' && !turn.actionRef && !decision && !itemEditDecision && !hasSubsequentRoadmapAction
                  && (turn.result?.actionDecision?.kind === 'CLARIFY' || (isLatestTurn && roadmapWorkflowStage === 'WAITING_INPUT'))
                  && onClarificationReply && (() => {
                    const draftReply = clarifyInputs[turn.turnId] ?? '';
                    const clarifyDisabled = busy || actionPending || activeTurnPending || hasPending;
                    return (
                      <section role="region" aria-label="Cần làm rõ thông tin lộ trình" className="mr-auto grid w-full max-w-lg gap-2.5 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-primary">Cần làm rõ thông tin</span>
                          <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Chờ bổ sung</span>
                        </div>
                        <form
                          className="flex flex-col gap-2 sm:flex-row sm:items-center"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const trimmed = draftReply.trim();
                            if (!trimmed || clarifyDisabled) return;
                            setClarifyInputs((prev) => ({ ...prev, [turn.turnId]: '' }));
                            onClarificationReply(trimmed);
                          }}
                        >
                          <input
                            type="text"
                            aria-label="Trả lời bổ sung cho lộ trình"
                            value={draftReply}
                            disabled={clarifyDisabled}
                            onChange={(event) => setClarifyInputs((prev) => ({ ...prev, [turn.turnId]: event.target.value }))}
                            placeholder="Nhập câu trả lời ngắn để tạo lộ trình..."
                            className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-xs text-foreground"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            <Button type="submit" size="sm" disabled={clarifyDisabled || !draftReply.trim()}>
                              Gửi trả lời
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={clarifyDisabled}
                              onClick={() => {
                                setClarifyInputs((prev) => ({ ...prev, [turn.turnId]: '' }));
                                onClarificationReply('Bạn tự đề xuất hợp lý dựa trên catalog công khai giúp tôi.');
                              }}
                            >
                              Tự đề xuất hợp lý
                            </Button>
                          </div>
                        </form>
                      </section>
                    );
                  })()}

                {turn.agentActivity && (
                  <InlineAgentActivityCard
                    activity={turn.agentActivity}
                    onOpenArtifact={onOpenArtifact}
                    onOpenSession={onOpenStudySession}
                    onOpenTasks={onOpenResearchActivity}
                  />
                )}

                {turn.researchDelegationRef && conversationId && (
                  <ResearchDelegationCard
                    conversationId={conversationId}
                    delegationId={turn.researchDelegationRef.delegationId}
                    delegation={boundDelegation}
                    task={
                      boundDelegation?.researchTaskId
                        ? researchActivity.getTask(boundDelegation.researchTaskId) ?? null
                        : null
                    }
                    onOpenActivity={onOpenResearchActivity}
                    onRequestCancelTask={onRequestCancelResearchTask}
                    onDelegationSettled={onDelegationSettled}
                  />
                )}

                {readProjection && (
                  <section aria-label="Nguồn đã đọc" className="mr-auto w-full max-w-lg rounded-2xl border border-border/70 bg-card/80 p-4 text-xs">
                    <h3 className="text-sm font-semibold text-foreground">Nguồn đã đọc</h3>
                    {readProjection.candidates.length > 0 ? (
                      <ul className="mt-2.5 grid gap-2">
                        {readProjection.candidates.map((candidate, index) => (
                          <li key={index} className="rounded-lg border border-border/60 bg-background/80 px-3 py-2">
                            <p className="font-medium text-foreground">{candidate.title}</p>
                            {candidate.matchedItems.length > 0 && (
                              <p className="mt-1 text-muted-foreground">{candidate.matchedItems.join(' · ')}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-muted-foreground">Chưa tìm thấy lộ trình phù hợp.</p>
                    )}
                  </section>
                )}

                {composedCloneCandidates.length > 0 && (
                  <section aria-label="Chọn lộ trình để sao chép" className="mr-auto w-full max-w-lg rounded-2xl border border-border/70 bg-card/80 p-4">
                    <h3 className="text-sm font-semibold text-foreground">Chọn lộ trình công khai</h3>
                    <ul className="mt-2.5 grid gap-2">
                      {composedCloneCandidates.map((candidate) => (
                        <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/80 px-3 py-2">
                          <span className="text-sm font-medium">{candidate.title}</span>
                          {companionEnabled !== false && (
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                type="button" size="sm"
                                disabled={busy || actionPending || activeTurnPending || hasPending || hasPendingFeedback}
                                onClick={() => onSelectComposedClone(turn, candidate.id)}
                              >
                                Sao chép
                              </Button>
                              {companionActionsEnabled && operatorCapabilities?.enabled && (
                                <Button
                                  type="button" size="sm" variant="outline"
                                  disabled={busy || actionPending || activeTurnPending || hasPending}
                                  onClick={() => onOpenComposedOperatorSelection(turn, candidate.id, candidate.kind === 'SKILL_BASED' ? 'APPEND' : 'CREATE')}
                                >
                                  {candidate.kind === 'SKILL_BASED' ? 'Thêm vào My Roadmap' : 'Tạo My Roadmap'}
                                </Button>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {ownedEditHandoffHref && (
                  <section aria-label="Chỉnh sửa My Roadmap" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/25 bg-primary/5 p-4 text-xs">
                    <p className="text-sm font-medium text-foreground">Bạn có thể chọn chính xác My Roadmap và mục cần chỉnh sửa.</p>
                    <Button asChild size="sm" className="mt-2.5">
                      <Link href={ownedEditHandoffHref}>Chọn mục cần chỉnh sửa</Link>
                    </Button>
                  </section>
                )}

                {pendingCompanionTurnStatus(runStatus) && (
                  <div role="status" className="mr-auto flex min-w-0 items-center gap-2 py-1 text-xs text-muted-foreground">
                    <Agent1Avatar className="size-4 shrink-0" />
                    <span>NexEdu AI đang trả lời...</span>
                    <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
                  </div>
                )}

                {['FAILED', 'UNKNOWN', 'CANCELLED'].includes(runStatus)
                  && !(optimisticTurn?.status === 'UNKNOWN' && hasPending) && (
                  <div role={runStatus === 'CANCELLED' ? 'status' : 'group'} aria-label={runStatus === 'CANCELLED' ? undefined : 'Trạng thái câu trả lời'} className="mr-auto flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 py-1 text-xs text-muted-foreground">
                    <Agent1Avatar className="size-4 shrink-0" />
                    <span>
                      {runStatus === 'CANCELLED'
                        ? 'Đã dừng lượt trả lời.'
                        : (turn.reason && companionTurnReasons[turn.reason]) ||
                          (runStatus === 'UNKNOWN'
                            ? companionTurnReasons.UNKNOWN_OUTCOME
                            : 'Câu trả lời chưa hoàn tất.')}
                    </span>
                    {runStatus === 'UNKNOWN' && (
                      <Link href="/roadmaps" className="font-medium text-primary underline">
                        Khám phá Roadmap
                      </Link>
                    )}
                  </div>
                )}
                  </>
                )}
              </article>
            );
          })}

          {optimisticTurn && !optimisticTurnAlreadyPersisted && (
            <article className="flex min-w-0 flex-col gap-3.5" aria-label="Tin nhắn đang gửi">
              <p className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-xs bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground">
                {optimisticTurn.text}
              </p>
              {optimisticTurn.status === 'SENDING' ? (
                <div role="status" className="mr-auto flex min-w-0 items-center gap-2 py-1 text-xs text-muted-foreground">
                  <Agent1Avatar className="size-4 shrink-0" />
                  <span>NexEdu AI đang trả lời...</span>
                  <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
                </div>
              ) : (
                <div role="group" aria-label="Trạng thái câu trả lời" className="mr-auto flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 py-1 text-xs text-muted-foreground">
                  <Agent1Avatar className="size-4 shrink-0" />
                  <span>Chưa nhận được phản hồi.</span>
                  <Button type="button" variant="link" size="sm" className="h-auto min-h-8 px-1 py-0 text-xs" disabled={busy} onClick={onRetryTurn}>
                    Thử lại
                  </Button>
                </div>
              )}
            </article>
          )}

          {(error || operatorCommandError) && !optimisticTurn && !hasTurnOutcomeMessage && (
            <p role="alert" className="mr-auto max-w-full break-words py-1 text-xs text-muted-foreground">
              {operatorCommandError || error}
            </p>
          )}

          {/* Standalone / Deep-linked Operator Task (strictly excluded from unrelated conversations) */}
          {showStandaloneOperator && operatorTask && (
            <div className="flex flex-col gap-3">
              {operatorTask.kind === 'GOAL_TO_SKILLS' && operatorTask.messages?.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    'max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                    message.role === 'user'
                      ? 'ml-auto rounded-tr-xs bg-primary text-primary-foreground'
                      : 'mr-auto rounded-tl-xs border border-border/70 bg-card/85 text-foreground',
                  )}
                >
                  {message.text}
                </div>
              ))}
              {operatorWorkflowHandlers && (
                <RoadmapWorkflowCard
                  task={operatorTask}
                  actorId={actorId}
                  capabilities={operatorCapabilities}
                  catalog={catalog ?? null}
                  {...operatorWorkflowHandlers}
                  onChooseSuggestion={(goal) => onQuickPrompt(`Lập lộ trình ${goal}`, true)}
                />
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <ConfirmDialog
        isOpen={!!cloneAction}
        onClose={() => setCloneAction(null)}
        title={cloneAction?.kind === 'cancel' ? 'Hủy đề xuất sao chép?' : 'Lưu bản sao lộ trình?'}
        message={!canConfirmClone ? 'Đề xuất đã thay đổi hoặc đang được xử lý. Hãy mở lại bản xem trước.'
          : cloneAction?.kind === 'cancel' ? 'Bản xem trước này sẽ bị hủy.'
            : `“${cloneAction?.flow.command?.title.trim()}” sẽ được thêm vào Lộ trình của tôi.`}
        confirmLabel={cloneAction?.kind === 'cancel' ? 'Xác nhận hủy' : 'Xác nhận lưu'}
        confirmDisabled={!canConfirmClone}
        onConfirm={() => {
          if (!cloneAction || !canConfirmClone) return false;
          const act = cloneAction.kind === 'cancel' ? onCancelClone : onConfirmClone;
          act(cloneAction.conversationId, cloneAction.turnId, cloneAction.flow);
        }}
      />

      {/* Scroll to latest */}
      {showScrollToLatest && (
        <div className="pointer-events-none absolute right-5 bottom-4 z-20">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Cuộn xuống tin nhắn mới nhất"
            className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-md hover:bg-primary/90"
          >
            <ArrowDown className="size-3.5" aria-hidden="true" />
            <span>Xuống mới nhất</span>
          </button>
        </div>
      )}
    </div>
  );
}
