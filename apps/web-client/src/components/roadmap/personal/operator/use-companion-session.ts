'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompanionAccountConsent,
  CompanionCapabilities,
  CompanionConsentScope,
  CompanionContextRef,
  CompanionContextResolution,
  CompanionConversationList,
  CompanionConversationCreated,
  CompanionConversationSummary,
  CompanionConversationView,
  CompanionRoadmapActionAccepted,
  CompanionTurnAccepted,
  CompanionTurnView,
  CreateCompanionTextTurnRequest,
  OperatorCapabilities,
  OperatorTaskView,
  PersonalRoadmapListResult,
  PersonalRoadmapPreview,
  PersonalRoadmapView,
  PrepareCompanionItemEditActionRequest,
  ResolvedCompanionContext,
  RoadmapCatalogSnapshot,
  SelectComposedActionV1,
  StartOperatorTaskInput,
} from '@lms/types';
import {
  COMPANION_SHARED_CONSENT_SCOPE,
  companionAccountConsentSchema,
  companionAttachmentViewSchema,
  companionCapabilitiesSchema,
  companionContextResolutionSchema,
  companionConversationViewSchema,
  companionRoadmapActionAcceptedSchema,
  companionRoadmapActionRequestSchema,
  companionTurnAcceptedSchema,
  companionTurnViewSchema,
  initCompanionAttachmentResponseSchema,
  selectComposedActionResultV1Schema,
} from '@lms/types';
import type { CreateCompanionClarificationReplyRequest } from '@lms/types';
import { personalApi, newPersonalCommandId } from '../personal-client';
import {
  canClearClonePreviewMarker,
  canRestoreCloneProposalCommand,
  classifyCloneFailure,
  classifyCloneProposalLookup,
  cloneFlowFromPendingAction,
  cloneProposalResolution,
  cloneReadbackMatches,
  conversationAfterCloneCancellation,
  hasActiveCompanionClone,
  isCompanionAssent,
  isSafeCloneProposalAbsence,
  markCloneLookupOnly,
  parseCloneProposalView,
  readCompanionCloneFlows,
  restoreCloneProposalPreview,
  serializeCompanionCloneFlows,
  shouldIgnoreCloneProposalView,
  type CloneProposalLookup,
  type CompanionCloneFlow,
  type CompanionClonePending,
} from './companion-clone-state';
import {
  clearBrowserCompanionDraftSnapshot,
  readBrowserCompanionDraftSnapshot,
  writeBrowserCompanionDraftSnapshot,
} from './companion-draft-snapshots';
import { clearPendingImageTurn, readCompanionSessionHint, serializeCompanionSessionHint, type PendingImageTurn } from './companion-session-hint';
import {
  agentBackupConsent,
  agentConsentVersion,
  isOperatorAuthContextChanged,
  isOperatorTaskId,
  operatorCommandRejectionMessage,
} from './learning-operator-state';
import { isRetryableImageTurnResponse, ownsActiveImageSend, shouldRevokeLateAllocation } from './image-send-lifecycle';
import {
  canRecoverRoadmapAction,
  canNavigateFromCompanionConversation,
  canStartWorkspaceConversation,
  clearUnifiedWorkspaceFocusSource,
  isWorkspaceSubmitReady,
  selectUnifiedWorkspaceFocusSource,
  unifiedWorkspaceFocusRequestRefs,
  type UnifiedWorkspaceFocusSourceKind,
  type UnifiedWorkspaceFocusSources,
} from './agent-workspace-state';
import { useAgentWorkspaceDraft, isDeepLinkWorkspaceDraftDetached, type WorkspaceDraftContent } from './use-agent-workspace-draft';
import { inspectPendingRoadmapAction, isSafeRoadmapPrepareCommand, pendingSubmitForConversation } from './companion-action-recovery-state';
import {
  cloneDecisionTurnIds,
  companionApiBase,
  readCompanionCapabilities,
  companionCloneCopy,
  companionComposedActionSelectionRequest,
  companionComposedCloneCandidates,
  type CompanionRoadmapDecision,
  companionRoadmapDecisionForTurn,
  companionTurnReasons,
  clearSubmittedDraft,
  contextResolutionMatchesRefs,
  latestAcceptedContextRefForRestore,
  mayReplayPendingTurnAfterLookup,
  parseCompanionClonePreview,
  pendingCompanionTurnStatus,
  persistPendingComposedSelection,
  readPendingComposedSelection,
  settledCompanionDraft,
  visibleCompanionTurnStatus,
} from './companion-workspace-helpers';

export type SelectedImageDraft = {
  file: File;
  previewUrl: string;
  filename: string;
  size: number;
  mimeType: string;
  requestId: string;
  attachmentId?: string;
};

export type OptimisticCompanionTurn = {
  text: string;
  contexts: Pick<ResolvedCompanionContext, 'ref' | 'title' | 'providerDisposition'>[];
  status: 'SENDING' | 'UNKNOWN';
  message?: string;
};

export type ComposedOperatorSelection = {
  turnId: string;
  candidateId: string;
  sourceTitle: string;
  operation: 'CREATE' | 'APPEND';
};

export type PendingRoadmapWorkflowConfig = {
  workflowMode: 'ROADMAP';
  sourcePreference: 'SUGGESTED' | 'SELECTED';
  targetDepth: 'SIMPLE' | 'STANDARD' | 'DETAILED';
  targetPlanId?: string;
};

async function boundedPendingTurnLookup<T>(lookup: () => Promise<{ success: boolean; code: number; data?: T | null }>, signal?: AbortSignal) {
  let result: { success: boolean; code: number; data?: T | null } = { success: false, code: 503 };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    result = await lookup();
    if (result.success || ![404, 502, 503, 504].includes(result.code) || attempt === 2 || signal?.aborted) return result;
    await new Promise<void>(resolve => setTimeout(resolve, 200 * (attempt + 1)));
    if (signal?.aborted) return result;
  }
  return result;
}

export function useCompanionSession(params: {
  actorId: string | null;
  initialConversationId?: string;
  suppressDraftConversationRestore?: boolean;
  allowImageTurnReplay?: boolean;
  newConversationEngine?: 'UNIFIED_V1';
  preselect?: CompanionContextRef;
  returnTo?: string;
  catalog?: RoadmapCatalogSnapshot | null;
  operatorCapabilities: OperatorCapabilities | null;
  onSyncUrlConversation: (conversationId: string | null, pushUrl?: boolean) => void;
  onNavigateToTask: (taskId: string) => void;
}) {
  const {
    actorId,
    initialConversationId,
    suppressDraftConversationRestore = false,
    allowImageTurnReplay = true,
    newConversationEngine,
    preselect,
    catalog,
    operatorCapabilities,
    onSyncUrlConversation,
    onNavigateToTask,
  } = params;

  const storageKey = actorId ? `nexedu.companion.conversation:${actorId}` : 'nexedu.companion.conversation';
  const [capabilitySnapshot, setCapabilities] = useState<CompanionCapabilities | null>(null);
  const [conversationId, setConversationId] = useState(initialConversationId ?? '');
  const [conversation, setConversation] = useState<CompanionConversationView | null>(null);
  const newConversationEnabled = canStartWorkspaceConversation(newConversationEngine, capabilitySnapshot);
  const useUnifiedConsent = conversation ? conversation.engineVersion === 'UNIFIED_V1' : newConversationEngine === 'UNIFIED_V1';
  const unifiedConsentProfile = useUnifiedConsent && capabilitySnapshot?.unifiedEnabled ? capabilitySnapshot.unifiedConsentProfile : undefined;
  const capabilities = useMemo(() => useUnifiedConsent && capabilitySnapshot ? {
    ...capabilitySnapshot,
    enabled: Boolean(unifiedConsentProfile),
    termsVersion: unifiedConsentProfile?.termsVersion ?? null,
    profileVersion: unifiedConsentProfile?.profileVersion ?? null,
    backupConsentProfile: undefined,
    features: { ...capabilitySnapshot.features, actions: Boolean(unifiedConsentProfile && operatorCapabilities?.enabled), images: false, practice: false },
    imagePolicy: undefined,
    practicePolicy: undefined,
  } : capabilitySnapshot, [capabilitySnapshot, unifiedConsentProfile, useUnifiedConsent, operatorCapabilities?.enabled]);
  const [historyList, setHistoryList] = useState<CompanionConversationSummary[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyLoadedRef = useRef(false);
  const [historyError, setHistoryError] = useState(false);
  const [historyCursor, setHistoryCursor] = useState<string | undefined>(undefined);
  const [turnCursor, setTurnCursor] = useState<string | undefined>(undefined);
  const [turnsLoading, setTurnsLoading] = useState(false);

  const [draft, setDraft] = useState('');
  const [optimisticTurn, setOptimisticTurn] = useState<OptimisticCompanionTurn | null>(null);
  const [selectedSkillRoadmapIds, setSelectedSkillRoadmapIds] = useState<string[]>([]);
  const [selectedContexts, setSelectedContexts] = useState<ResolvedCompanionContext[]>([]);
  const [selectedFocusSources, setSelectedFocusSources] = useState<UnifiedWorkspaceFocusSources | null>(null);
  const [restoringWorkspaceContext, setRestoringWorkspaceContext] = useState(false);
  const [draftContextRefsToRestore, setDraftContextRefsToRestore] = useState<CompanionContextRef[]>();
  const [selectedImage, setSelectedImage] = useState<SelectedImageDraft | null>(null);
  const [unavailableImages, setUnavailableImages] = useState<Set<string>>(() => new Set());
  const [consentVersion, setConsentVersion] = useState('');
  const [backupConsentVersion, setBackupConsentVersion] = useState('');
  const [imageConsentVersion, setImageConsentVersion] = useState('');

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(actorId));
  const [error, setError] = useState('');
  const [capabilityRetry, setCapabilityRetry] = useState(0);
  const [pollEpoch, setPollEpoch] = useState(0);
  const capabilitiesLoadedRef = useRef(false);
  const [hasPending, setHasPending] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [pendingActionRecovery, setPendingActionRecovery] = useState(false);
  const [pendingImageReplay, setPendingImageReplay] = useState(false);
  const [imageTurnDispatching, setImageTurnDispatching] = useState(false);
  const [acceptedTurnId, setAcceptedTurnId] = useState<string | null>(null);
  const [contextEpoch, setContextEpoch] = useState(0);
  const [actionRead, setActionRead] = useState(0);

  const [cloneFlows, setCloneFlows] = useState<Record<string, CompanionCloneFlow>>({});
  const [composedOperatorSelection, setComposedOperatorSelection] = useState<ComposedOperatorSelection | null>(null);
  const [composedAppendPlans, setComposedAppendPlans] = useState<PersonalRoadmapListResult | null>(null);
  const [composedAppendPlanId, setComposedAppendPlanId] = useState('');
  const [composedAppendPlansLoading, setComposedAppendPlansLoading] = useState(false);
  const [composedAppendPlansError, setComposedAppendPlansError] = useState('');
  const [roadmapDialogOpen, setRoadmapDialogOpen] = useState(false);
  const [companionRoadmapAction, setCompanionRoadmapAction] = useState<{
    conversationId: string;
    turnId: string;
    decision: CompanionRoadmapDecision;
  } | null>(null);
  const [recoveryAction, setRecoveryAction] = useState<{
    conversationId: string;
    recovery: NonNullable<CompanionTurnView['actionRecovery']>;
  } | null>(null);
  const [feedbackTask, setFeedbackTask] = useState<OperatorTaskView | null>(null);
  const [hasPendingFeedback, setHasPendingFeedback] = useState(false);
  const [pendingRoadmapConfig, setPendingRoadmapConfig] = useState<PendingRoadmapWorkflowConfig | null>(null);

  const chatDraftBackup = useRef<{ conversationId: string; draft: string; contexts: ResolvedCompanionContext[] } | null>(null);
  const alive = useRef(true);
  const requests = useRef(new Set<AbortController>());
  const imageUploadController = useRef<AbortController | null>(null);
  const conversationRefreshes = useRef(new Map<string, Promise<CompanionConversationView | null>>());
  const currentConversationId = useRef(initialConversationId ?? '');
  const initialConversationIdRef = useRef(initialConversationId);
  initialConversationIdRef.current = initialConversationId;
  const composerDraftActor = useRef(actorId);
  const composerDraftStorageReady = useRef(!actorId);
  const browserDraftRestoreKey = useRef<string | null>(null);
  const pendingBrowserDraftRestore = useRef<{ actorId: string; text: string; contextRefs?: CompanionContextRef[] } | null>(null);
  const conversationGeneration = useRef(0);
  const turnPaginationConversation = useRef('');
  const contextSelectionVersion = useRef(0);
  const contextRestoreAttempts = useRef(new Set<string>());
  const proposalChecks = useRef(new Set<string>());
  const cloneFlowsRef = useRef<Record<string, CompanionCloneFlow>>({});
  const cloneFlowsHydratedFor = useRef<string | null>(null);
  const clonePreviewRequestsInFlight = useRef(new Set<string>());
  const composedSelectionRequestsInFlight = useRef(new Set<string>());
  const commandLock = useRef(false);
  const creationId = useRef('');
  const creationConsentGrant = useRef<{ scope: CompanionConsentScope; operatorConsent?: { termsVersion: string; profileVersion: string; accepted: true } } | null>(null);
  const pending = useRef<CreateCompanionTextTurnRequest | null>(null);
  const pendingAction = useRef<{ conversationId: string; body: Record<string, unknown> } | null>(null);
  const pendingRoadmapRecoveryLookup = useRef(false);
  const pendingRoadmapActionEditVersion = useRef<{ requestId: string; version: number } | null>(null);
  const pendingAppendTask = useRef<{ turnId: string; body: StartOperatorTaskInput } | null>(null);
  const pendingFeedback = useRef<{ taskId: string; body: { requestId: string; expectedTaskRevision: number; text: string } } | null>(null);
  const selectedImageRef = useRef<SelectedImageDraft | null>(null);
  const sessionSubmittedTurnsRef = useRef<Set<string>>(new Set());

  const versions = capabilities ? agentConsentVersion({ ...capabilities, backupConsentProfile: undefined }) : '';
  const imagePolicy = capabilities?.imagePolicy;
  const imagePolicyVersion = imagePolicy ? `${imagePolicy.termsVersion}:${imagePolicy.profileVersion}` : '';
  const imageConsentAccepted = Boolean(imagePolicyVersion && imageConsentVersion === imagePolicyVersion);
  const serverConsent = conversation?.conversationId === conversationId && conversation.status === 'ACTIVE' ? conversation.consent : undefined;
  const accountConsentMatches = Boolean(
    capabilities?.termsVersion
    && capabilities?.profileVersion
    && capabilitySnapshot?.accountConsent?.accepted === true
    && capabilitySnapshot.accountConsent.termsVersion === capabilities.termsVersion
    && capabilitySnapshot.accountConsent.profileVersion === capabilities.profileVersion,
  );
  const accountConsentAccepted = Boolean(versions && (consentVersion === versions || accountConsentMatches));
  const consentAcceptedForConversation = accountConsentAccepted;
  const roadmapConsentAcceptedForConversation = Boolean(versions && serverConsent?.scope === COMPANION_SHARED_CONSENT_SCOPE
    && serverConsent.operatorConsent?.termsVersion === operatorCapabilities?.termsVersion
    && serverConsent.operatorConsent?.profileVersion === operatorCapabilities?.profileVersion
    && Date.parse(serverConsent.expiresAt) > Date.now() && agentConsentVersion(serverConsent) === versions);

  const activeTurn = useMemo(() => {
    const running = conversation?.turns.find(turn => pendingCompanionTurnStatus(visibleCompanionTurnStatus(turn))) ?? null;
    if (running) return running;
    return acceptedTurnId ? conversation?.turns.find(turn => turn.turnId === acceptedTurnId && pendingCompanionTurnStatus(visibleCompanionTurnStatus(turn))) ?? null : null;
  }, [conversation, acceptedTurnId]);
  const activeTurnId = activeTurn?.turnId ?? acceptedTurnId ?? undefined;
  const activeTurnPending = Boolean(activeTurnId);

  const cloneStorageKey = useCallback((id: string) => `${storageKey}:clones:${id}`, [storageKey]);
  const composedSelectionStorageKey = useCallback((id: string, turnId: string) => `${storageKey}:composed-selection:${id}:${turnId}`, [storageKey]);
  const persistContextCleared = useCallback((id: string, cleared: boolean) => {
    if (!id) return;
    try {
      const key = `${storageKey}:context-cleared:${id}`;
      if (cleared) sessionStorage.setItem(key, '1');
      else sessionStorage.removeItem(key);
    } catch { /* Non-fatal session storage error. */ }
  }, [storageKey]);

  const replaceCloneFlows = useCallback((flows: Record<string, CompanionCloneFlow>) => {
    cloneFlowsRef.current = flows;
    setCloneFlows(flows);
  }, []);

  const loadCloneFlows = useCallback((id: string) => {
    if (!id) { cloneFlowsHydratedFor.current = null; replaceCloneFlows({}); return; }
    const key = cloneStorageKey(id);
    let parsed: Record<string, CompanionCloneFlow> = {};
    try { parsed = readCompanionCloneFlows(sessionStorage.getItem(key)); } catch { parsed = {}; }
    const reset = Object.fromEntries(Object.entries(parsed).map(([turnId, flow]) => [
      turnId,
      flow.kind === 'PENDING' ? { ...flow, status: 'UNKNOWN' as const } : flow,
    ]));
    cloneFlowsHydratedFor.current = key;
    replaceCloneFlows(reset);
  }, [cloneStorageKey, replaceCloneFlows]);

  const saveCloneFlow = useCallback((targetConversationId: string, turnId: string, flow: CompanionCloneFlow | null) => {
    if (!targetConversationId) return;
    const key = cloneStorageKey(targetConversationId);
    let currentFlows: Record<string, CompanionCloneFlow> = cloneFlowsRef.current;
    if (cloneFlowsHydratedFor.current !== key) {
      try { currentFlows = readCompanionCloneFlows(sessionStorage.getItem(key)); } catch { currentFlows = {}; }
    }
    const next = { ...currentFlows };
    if (flow) next[turnId] = flow;
    else delete next[turnId];
    if (currentConversationId.current === targetConversationId) {
      cloneFlowsHydratedFor.current = key;
      replaceCloneFlows(next);
    }
    try {
      if (Object.keys(next).length) sessionStorage.setItem(key, serializeCompanionCloneFlows(next));
      else sessionStorage.removeItem(key);
    } catch { /* Non-fatal storage persistence failure. */ }
  }, [cloneStorageKey, replaceCloneFlows]);

  const api = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const controller = new AbortController();
    requests.current.add(controller);
    try {
      const signal = init?.signal ? AbortSignal.any([controller.signal, init.signal]) : controller.signal;
      const result = await personalApi<T>(path.startsWith('/api/') ? path : companionApiBase + path, { ...init, signal }, actorId);
      if (alive.current && isOperatorAuthContextChanged(result)) {
        alive.current = false;
        for (const req of requests.current) req.abort();
        const img = selectedImageRef.current;
        if (img) {
          URL.revokeObjectURL(img.previewUrl);
          const pendingImgId = pending.current?.imageRefs?.[0]?.attachmentId;
          if (img.attachmentId && img.attachmentId !== pendingImgId && currentConversationId.current) {
            void fetch(`${companionApiBase}/conversations/${currentConversationId.current}/attachments/${img.attachmentId}`, {
              method: 'DELETE', headers: { 'x-expected-user-id': actorId ?? '' }, credentials: 'same-origin', keepalive: true,
            }).catch(() => undefined);
          }
        }
        selectedImageRef.current = null;
        setSelectedImage(null);
        setImageConsentVersion('');
        setAcceptedTurnId(null);
        currentConversationId.current = '';
        try { sessionStorage.removeItem(storageKey); } catch {}
        pending.current = null; creationId.current = '';
        pendingAction.current = null; pendingAppendTask.current = null; pendingFeedback.current = null;
        replaceCloneFlows({}); cloneFlowsHydratedFor.current = null;
        setActionPending(false); setPendingActionRecovery(false); setHasPending(false); setHasPendingFeedback(false);
        setComposedOperatorSelection(null); setComposedAppendPlans(null); setComposedAppendPlanId('');
        setComposedAppendPlansLoading(false); setComposedAppendPlansError(''); setRoadmapDialogOpen(false);
        setSelectedContexts([]); setSelectedFocusSources(null); setFeedbackTask(null);
        setConversation(null); setConversationId(''); setDraft(''); setCapabilities(null);
        setOptimisticTurn(null);
        setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
      }
      return result;
    } finally { requests.current.delete(controller); }
  }, [actorId, replaceCloneFlows, storageKey]);

  const suppressDraftRestoreRef = useRef(suppressDraftConversationRestore);
  suppressDraftRestoreRef.current = suppressDraftConversationRestore;

  const restoreWorkspaceDraft = useCallback((content: Extract<WorkspaceDraftContent, { mode: 'COMPANION' }> | null) => {
    if (composerDraftActor.current !== actorId) return;
    const activeTargetId = currentConversationId.current || initialConversationId;
    if (draftEditVersionRef.current > 0) return;
    if (suppressDraftRestoreRef.current && !activeTargetId && content?.conversationId) {
      const newConversationSnapshot = actorId ? readBrowserCompanionDraftSnapshot(actorId, '') : null;
      setDraft(newConversationSnapshot?.text ?? '');
      setDraftContextRefsToRestore(newConversationSnapshot?.contextRefs);
      setRestoringWorkspaceContext(Boolean(newConversationSnapshot?.contextRefs?.length));
      composerDraftStorageReady.current = true;
      return;
    }
    if (activeTargetId && content && content.conversationId !== activeTargetId) {
      const targetSnapshot = actorId ? readBrowserCompanionDraftSnapshot(actorId, activeTargetId) : null;
      setDraft(targetSnapshot?.text ?? '');
      setDraftContextRefsToRestore(targetSnapshot?.contextRefs);
      setRestoringWorkspaceContext(Boolean(targetSnapshot?.contextRefs?.length));
      composerDraftStorageReady.current = true;
      return;
    }
    const targetId = activeTargetId || content?.conversationId || '';
    const snapshot = actorId ? readBrowserCompanionDraftSnapshot(actorId, targetId) : null;
    setDraft(snapshot?.text ?? content?.text ?? '');
    const contextRefs = snapshot?.contextRefs ?? content?.contextRefs;
    setDraftContextRefsToRestore(contextRefs);
    setRestoringWorkspaceContext(Boolean(contextRefs?.length));
    composerDraftStorageReady.current = true;
    if (content?.conversationId && !initialConversationId && !currentConversationId.current && !suppressDraftRestoreRef.current) {
      currentConversationId.current = content.conversationId;
      setConversationId(content.conversationId);
    }
    const pendingSubmit = content?.pendingSubmit;
    if (pendingSubmit?.kind === 'ROADMAP_ACTION') {
      const command = pendingSubmit.command;
      const parsedCommand = command && companionRoadmapActionRequestSchema.safeParse(command);
      pendingAction.current = parsedCommand?.success && parsedCommand.data.requestId === pendingSubmit.requestId && content?.conversationId
        ? { conversationId: content.conversationId, body: parsedCommand.data }
        : null;
      setActionPending(true);
    } else {
      pendingAction.current = null;
      setActionPending(false);
    }
    setHasPending(Boolean(content?.pendingSubmit?.requestId));
  }, [actorId, initialConversationId]);

  const workspaceDraft = useAgentWorkspaceDraft('COMPANION', actorId, restoreWorkspaceDraft);
  const { save: saveWorkspaceDraft, clear: clearWorkspaceDraft, editVersion: draftEditVersion, status: workspaceDraftStatus } = workspaceDraft;
  const [editBaseline, setEditBaseline] = useState(0);
  const draftEditVersionRef = useRef(0);
  draftEditVersionRef.current = draftEditVersion;

  useEffect(() => {
    if (composerDraftActor.current === actorId) return;
    composerDraftActor.current = actorId;
    composerDraftStorageReady.current = !actorId;
    browserDraftRestoreKey.current = null;
    pendingBrowserDraftRestore.current = null;
  }, [actorId]);

  const restoreBrowserDraftFromSession = useCallback(() => {
    if (!actorId || composerDraftActor.current !== actorId) return;
    const targetConversationId = currentConversationId.current || initialConversationIdRef.current || '';
    const restoreKey = `${actorId}:${targetConversationId || 'new'}`;
    if (browserDraftRestoreKey.current === restoreKey) return;
    browserDraftRestoreKey.current = restoreKey;
    if (draftEditVersionRef.current > 0) return;
    const snapshot = readBrowserCompanionDraftSnapshot(actorId, targetConversationId);
    if (!snapshot) return;
    pendingBrowserDraftRestore.current = { actorId, ...snapshot };
    setDraft(snapshot.text);
    setDraftContextRefsToRestore(snapshot.contextRefs);
    setRestoringWorkspaceContext(Boolean(snapshot.contextRefs?.length));
  }, [actorId]);

  useEffect(() => {
    restoreBrowserDraftFromSession();
  }, [restoreBrowserDraftFromSession]);

  useEffect(() => {
    const pendingSnapshot = pendingBrowserDraftRestore.current;
    if (!pendingSnapshot || pendingSnapshot.actorId !== actorId || draft !== pendingSnapshot.text
      || JSON.stringify(draftContextRefsToRestore ?? []) !== JSON.stringify(pendingSnapshot.contextRefs ?? [])) return;
    composerDraftStorageReady.current = true;
    pendingBrowserDraftRestore.current = null;
  }, [actorId, draft, draftContextRefsToRestore]);

  const selectedPublicContextRefs = useMemo(() => selectedContexts.flatMap(({ ref }) =>
    ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP' || ref.kind === 'ITEM' && !ref.roadmapId ? [ref] : []), [selectedContexts]);
  const workspaceContextRefs = selectedPublicContextRefs.length ? selectedPublicContextRefs
    : restoringWorkspaceContext && workspaceDraft.view?.content?.mode === 'COMPANION'
      ? workspaceDraft.view.content.contextRefs : undefined;
  const savedCompanionDraft = workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content : undefined;
  const pendingWorkspaceSubmit = pendingSubmitForConversation(savedCompanionDraft, conversationId || undefined);
  const workspaceContent = useMemo<Extract<WorkspaceDraftContent, { mode: 'COMPANION' }>>(() => ({
    mode: 'COMPANION',
    text: draft,
    ...(conversationId ? { conversationId } : {}),
    ...(workspaceContextRefs?.length ? { contextRefs: workspaceContextRefs } : {}),
    ...(pendingWorkspaceSubmit ? { pendingSubmit: pendingWorkspaceSubmit } : {}),
  }), [draft, conversationId, workspaceContextRefs, pendingWorkspaceSubmit]);
  const workspaceContentRef = useRef(workspaceContent);
  workspaceContentRef.current = workspaceContent;
  const deepLinkDraftDetached = isDeepLinkWorkspaceDraftDetached({
    loaded: workspaceDraft.loaded,
    targetId: conversationId || initialConversationId || '',
    draftTargetId: savedCompanionDraft?.conversationId,
    hasSavedDraft: Boolean(savedCompanionDraft),
    hasLocalEdit: draftEditVersion > editBaseline,
  });
  const hasDraftContent = Boolean(workspaceContent.text.trim()) || Boolean(workspaceContent.pendingSubmit);
  const workspaceContentChanged = !deepLinkDraftDetached && Boolean(workspaceDraft.loaded)
    && JSON.stringify(workspaceContent) !== JSON.stringify(workspaceDraft.view?.content ?? null)
    && hasDraftContent;
  const shouldClearEmptyDraft = !deepLinkDraftDetached && Boolean(workspaceDraft.loaded)
    && !hasDraftContent && workspaceDraft.view?.content !== null && draftEditVersion > editBaseline;

  const beforeSwitch = useCallback(async () => {
    if (!canNavigateFromCompanionConversation({
      busy,
      activeTurnPending,
      hasPending: hasPending || Boolean(pending.current),
      actionPending,
      hasPendingFeedback,
    })) {
      setError('Đang xác nhận yêu cầu hiện tại. Hãy chờ trạng thái được đồng bộ trước khi chuyển.');
      return false;
    }
    if (!workspaceContentChanged) return true;
    const saved = await saveWorkspaceDraft(workspaceContent);
    if (!saved) setError('Chưa lưu được bản nháp. Hãy giải quyết trạng thái lưu trước khi chuyển.');
    return saved;
  }, [actionPending, activeTurnPending, busy, hasPending, hasPendingFeedback, workspaceContentChanged, workspaceContent, saveWorkspaceDraft]);

  useEffect(() => {
    if (!actorId || composerDraftActor.current !== actorId || !composerDraftStorageReady.current) return;
    const contextRefs = selectedContexts.length
      ? selectedContexts.map(({ ref }) => ref)
      : restoringWorkspaceContext ? draftContextRefsToRestore : undefined;
    writeBrowserCompanionDraftSnapshot(actorId, conversationId, {
      text: draft,
      ...(contextRefs ? { contextRefs } : {}),
    });
  }, [actorId, conversationId, draft, draftContextRefsToRestore, restoringWorkspaceContext, selectedContexts]);

  useEffect(() => {
    if (['conflict', 'saving', 'error', 'loading'].includes(workspaceDraftStatus)) return;
    if (workspaceContentChanged) {
      const timer = setTimeout(() => { void saveWorkspaceDraft(workspaceContent); }, 500);
      return () => clearTimeout(timer);
    }
    if (shouldClearEmptyDraft) {
      const targetVersion = draftEditVersion;
      const timer = setTimeout(() => { void clearWorkspaceDraft(targetVersion); }, 500);
      return () => clearTimeout(timer);
    }
  }, [clearWorkspaceDraft, draftEditVersion, saveWorkspaceDraft, shouldClearEmptyDraft, workspaceContent, workspaceContentChanged, workspaceDraftStatus]);

  useEffect(() => {
    const refs = draftContextRefsToRestore ?? (workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content.contextRefs : undefined);
    if (!restoringWorkspaceContext || !refs?.length || selectedContexts.length) return;
    const selectionVersion = contextSelectionVersion.current;
    void api<CompanionContextResolution>('/contexts/resolve', { method: 'POST', body: JSON.stringify({ refs }) }).then(result => {
      if (!alive.current || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (parsed?.success && contextResolutionMatchesRefs(parsed.data, refs)) {
        setSelectedContexts(parsed.data.contexts);
        setDraftContextRefsToRestore(undefined);
      } else {
        setError('Ngữ cảnh đã lưu không còn khả dụng. Hãy chọn lại nguồn công khai nếu cần.');
        setDraftContextRefsToRestore(undefined);
        void saveWorkspaceDraft({
          mode: 'COMPANION',
          text: workspaceContent.text,
          ...(workspaceContent.conversationId ? { conversationId: workspaceContent.conversationId } : {}),
        });
      }
      setRestoringWorkspaceContext(false);
    }).catch(() => {
      if (alive.current && contextSelectionVersion.current === selectionVersion) {
        setDraftContextRefsToRestore(undefined);
        setRestoringWorkspaceContext(false);
        setError('Chưa xác minh được ngữ cảnh đã lưu. Hãy chọn lại nguồn công khai trước khi gửi.');
      }
    });
  }, [api, draftContextRefsToRestore, restoringWorkspaceContext, selectedContexts, workspaceDraft.view, saveWorkspaceDraft, workspaceContent]);

  const restoreContextFromConversation = useCallback(async (view: CompanionConversationView) => {
    if (!actorId || preselect) return;
    const latest = view.turns[view.turns.length - 1];
    const refs = latestAcceptedContextRefForRestore(view.turns);
    if (!latest || !refs) return;
    try {
      if (sessionStorage.getItem(`${storageKey}:context-cleared:${view.conversationId}`) === '1') return;
    } catch { /* Non-fatal storage check. */ }
    const key = `${view.conversationId}:${latest.turnId}`;
    if (contextRestoreAttempts.current.has(key)) return;
    contextRestoreAttempts.current.add(key);
    if (!refs.length) {
      setSelectedContexts([]);
      return;
    }
    const selectionVersion = contextSelectionVersion.current;
    try {
      const result = await api<CompanionContextResolution>('/contexts/resolve', { method: 'POST', body: JSON.stringify({ refs }) });
      if (!alive.current || currentConversationId.current !== view.conversationId || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (!parsed?.success || !contextResolutionMatchesRefs(parsed.data, refs)) {
        setError('Ngữ cảnh trước chưa được xác minh. Hãy chọn lại nguồn nếu muốn tiếp tục.');
        return;
      }
      setSelectedContexts(parsed.data.contexts);
    } catch {
      if (alive.current && currentConversationId.current === view.conversationId && contextSelectionVersion.current === selectionVersion) {
        setError('Ngữ cảnh trước chưa được xác minh. Hãy chọn lại nguồn nếu muốn tiếp tục.');
      }
    }
  }, [actorId, api, preselect, storageKey]);

  const clearSelectedImage = useCallback((revoke = true) => {
    imageUploadController.current?.abort();
    imageUploadController.current = null;
    const image = selectedImageRef.current;
    if (image) {
      URL.revokeObjectURL(image.previewUrl);
      if (revoke && image.attachmentId && currentConversationId.current) {
        void api(`/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, { method: 'DELETE' });
      }
    }
    selectedImageRef.current = null;
    setSelectedImage(null);
    setImageConsentVersion('');
    setImageTurnDispatching(false);
  }, [api]);

  const rememberAcceptedTurn = useCallback((turnId: string | null) => {
    setAcceptedTurnId(turnId);
    if (turnId) sessionSubmittedTurnsRef.current.add(turnId);
    const id = currentConversationId.current;
    if (!id) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ conversationId: id, ...(turnId ? { acceptedTurnId: turnId } : {}) }));
    } catch { /* Non-fatal session hint failure. */ }
  }, [storageKey]);

  const clearPendingImageHint = useCallback((id: string) => {
    try {
      const hint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      if (hint?.conversationId === id) sessionStorage.setItem(storageKey, serializeCompanionSessionHint(clearPendingImageTurn(hint)));
    } catch { /* Non-fatal session hint failure. */ }
  }, [storageKey]);

  useEffect(() => {
    alive.current = true;
    const controllers = requests.current;
    const refreshes = conversationRefreshes.current;
    return () => {
      alive.current = false;
      controllers.forEach(req => req.abort());
      refreshes.clear();
      const pendingImageId = pending.current?.imageRefs?.[0]?.attachmentId;
      pending.current = null;
      creationConsentGrant.current = null;
      const image = selectedImageRef.current;
      if (image) {
        URL.revokeObjectURL(image.previewUrl);
        if (image.attachmentId && image.attachmentId !== pendingImageId && currentConversationId.current) {
          void fetch(`${companionApiBase}/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, {
            method: 'DELETE', headers: { 'x-expected-user-id': actorId ?? '' }, credentials: 'same-origin', keepalive: true,
          }).catch(() => undefined);
        }
      }
      selectedImageRef.current = null;
    };
  }, [actorId]);

  const loadHistory = useCallback(async (cursor?: string) => {
    if (!actorId) return;
    if (cursor || !historyLoadedRef.current) setHistoryLoading(true);
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}&limit=20` : '?limit=20';
      const res = await api<CompanionConversationList>(`/conversations${query}`);
      if (!alive.current) return;
      const data = res.data;
      if (res.success && data) {
        historyLoadedRef.current = true;
        setHistoryLoaded(true);
        setHistoryError(false);
        setHistoryList(prev => cursor ? [...prev, ...data.items] : data.items);
        setHistoryCursor(data.nextCursor ?? undefined);
      } else {
        setHistoryError(true);
      }
    } catch {
      if (alive.current) setHistoryError(true);
    } finally {
      if (alive.current) setHistoryLoading(false);
    }
  }, [actorId, api]);

  useEffect(() => {
    if (!actorId) {
      setLoading(false);
      capabilitiesLoadedRef.current = false;
      return;
    }
    let current = true;
    let loadingCapabilities = false;
    const capabilityError = 'Không tải được trạng thái trợ lý. Vui lòng thử lại.';
    const fetchCaps = async () => {
      if (loadingCapabilities) return;
      loadingCapabilities = true;
      try {
        const result = await readCompanionCapabilities(api, () => current && alive.current);
        if (!current || !alive.current) return;
        const parsed = companionCapabilitiesSchema.safeParse(result.data);
        if (result.success && parsed.success) {
          capabilitiesLoadedRef.current = true;
          setCapabilities(parsed.data);
          setError(previous => previous === capabilityError ? '' : previous);
        } else {
          setCapabilities(null);
          setError(capabilityError);
        }
      } catch {
        if (current && alive.current) setError(capabilityError);
      } finally {
        loadingCapabilities = false;
        if (current) setLoading(false);
      }
    };
    if (!capabilitiesLoadedRef.current) {
      setLoading(true);
    }
    void fetchCaps();
    void loadHistory();
    if (alive.current) {
      let stored: ReturnType<typeof readCompanionSessionHint> = null;
      try { stored = readCompanionSessionHint(sessionStorage.getItem(storageKey)); } catch { /* Optional hint. */ }
      if (!suppressDraftRestoreRef.current && stored && !initialConversationIdRef.current && !currentConversationId.current) {
        currentConversationId.current = stored.conversationId;
        setConversationId(stored.conversationId);
      }
      const targetConversationId = initialConversationIdRef.current ?? currentConversationId.current;
      if (targetConversationId) loadCloneFlows(targetConversationId);
      if (stored?.conversationId === targetConversationId && stored.acceptedTurnId) setAcceptedTurnId(stored.acceptedTurnId);
      if (allowImageTurnReplay && stored?.conversationId === targetConversationId && stored.pendingImageTurn) {
        pending.current = stored.pendingImageTurn;
        setHasPending(true);
        setDraft(stored.pendingImageTurn.text);
        setPendingImageReplay(true);
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchCaps();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', fetchCaps);
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      current = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', fetchCaps);
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [actorId, allowImageTurnReplay, api, storageKey, capabilityRetry, loadHistory, loadCloneFlows]);

  useEffect(() => {
    if (!actorId || !initialConversationId) return;
    try {
      const stored = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      if (!stored || stored.conversationId !== initialConversationId) {
        sessionStorage.setItem(storageKey, serializeCompanionSessionHint({ conversationId: initialConversationId }));
      }
    } catch { /* Optional hint. */ }
    if (cloneFlowsHydratedFor.current !== cloneStorageKey(initialConversationId)) {
      loadCloneFlows(initialConversationId);
    }
  }, [actorId, cloneStorageKey, initialConversationId, loadCloneFlows, storageKey]);

  const refresh = useCallback(async (id: string, force = false) => {
    const existing = conversationRefreshes.current.get(id);
    if (existing && !force) return existing;
    const operation: Promise<CompanionConversationView | null> = api<unknown>(`/conversations/${id}?limit=50`).then(result => {
      if (!alive.current || currentConversationId.current !== id || conversationRefreshes.current.get(id) !== operation) return null;
      const parsed = companionConversationViewSchema.safeParse(result.data);
      if (result.success && parsed.success) {
        const view = parsed.data;
        if (turnPaginationConversation.current !== id) {
          turnPaginationConversation.current = id;
          setTurnCursor(view.nextCursor ?? undefined);
        }
        void restoreContextFromConversation(view);
        setConversation(previous => {
          if (!previous || previous.conversationId !== id) return view;
          if (view.status === 'ACTIVE' && view.revision < previous.revision) return previous;
          const turns = new globalThis.Map([...previous.turns, ...view.turns].map(turn => [turn.turnId, turn]));
          return { ...view, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
        });
        if (parsed.data.status !== 'ACTIVE') setError('Hội thoại đã xóa hoặc hết hạn. Hãy bắt đầu cuộc trò chuyện mới.');
        return view;
      }
      setError('Không đọc được hội thoại. Hãy tải lại trạng thái trước khi tiếp tục.');
      return null;
    });
    conversationRefreshes.current.set(id, operation);
    try { return await operation; }
    finally { if (conversationRefreshes.current.get(id) === operation) conversationRefreshes.current.delete(id); }
  }, [api, restoreContextFromConversation]);

  const createConversationConsent = () => {
    const grant = creationConsentGrant.current;
    return {
      termsVersion: capabilities!.termsVersion,
      profileVersion: capabilities!.profileVersion,
      accepted: true as const,
      scope: grant?.scope ?? 'CHAT_ONLY' as CompanionConsentScope,
      ...(grant?.operatorConsent ? { operatorConsent: grant.operatorConsent } : {}),
    };
  };

  const acceptConversationConsent = useCallback(async () => {
    if (!actorId || !capabilities?.termsVersion || !capabilities.profileVersion) return false;
    const accountSaved = await api<CompanionAccountConsent>('/consent', {
      method: 'POST',
      body: JSON.stringify({
        termsVersion: capabilities.termsVersion,
        profileVersion: capabilities.profileVersion,
        accepted: true,
      }),
    });
    const parsedAccountConsent = companionAccountConsentSchema.safeParse(accountSaved.data);
    if (!accountSaved.success || !parsedAccountConsent.success || !parsedAccountConsent.data.accepted) {
      setError(accountSaved.message || 'Không thể lưu đồng ý sử dụng AI cho tài khoản. Hãy thử lại.');
      return false;
    }
    setCapabilities(previous => previous ? { ...previous, accountConsent: parsedAccountConsent.data } : previous);
    const hasRoadmapCapability = !useUnifiedConsent
      && Boolean(operatorCapabilities?.enabled && operatorCapabilities.termsVersion && operatorCapabilities.profileVersion);
    const scope: CompanionConsentScope = hasRoadmapCapability ? COMPANION_SHARED_CONSENT_SCOPE : 'CHAT_ONLY';
    const operatorConsent = hasRoadmapCapability ? {
      termsVersion: operatorCapabilities!.termsVersion!,
      profileVersion: operatorCapabilities!.profileVersion!,
      accepted: true as const,
    } : undefined;
    const consent = {
      termsVersion: capabilities.termsVersion,
      profileVersion: capabilities.profileVersion,
      accepted: true as const,
      scope,
      ...(operatorConsent ? { operatorConsent } : {}),
    };
    if (conversationId && conversation?.conversationId === conversationId) {
      const updated = await api<CompanionConversationCreated>(`/conversations/${conversationId}/consent`, {
        method: 'POST',
        body: JSON.stringify({ expectedRevision: conversation.revision, consent }),
      });
      if (!updated.success || updated.data?.conversationId !== conversationId) {
        setError(updated.message || 'Không thể lưu đồng ý cho hội thoại. Hãy kiểm tra trạng thái rồi thử lại.');
        return false;
      }
      const view = await refresh(conversationId, true);
      if (!view?.consent || view.consent.scope !== scope) {
        setError('Chưa xác minh được đồng ý đã lưu. Hãy kiểm tra trạng thái trước khi gửi.');
        return false;
      }
    } else {
      creationConsentGrant.current = { scope, ...(operatorConsent ? { operatorConsent } : {}) };
    }
    setConsentVersion(agentConsentVersion({ ...capabilities, backupConsentProfile: undefined }));
    setError('');
    return true;
  }, [actorId, api, capabilities, conversation, conversationId, operatorCapabilities, refresh, useUnifiedConsent]);

  const revokeAccountConsent = useCallback(async () => {
    if (!actorId) return false;
    const result = await api<CompanionAccountConsent>('/consent', { method: 'DELETE' });
    const parsed = companionAccountConsentSchema.safeParse(result.data);
    if (!result.success || !parsed.success) {
      setError(result.message || 'Không thể thu hồi đồng ý sử dụng AI lúc này. Vui lòng thử lại.');
      return false;
    }
    setConsentVersion('');
    creationConsentGrant.current = null;
    setCapabilities(previous => previous ? { ...previous, accountConsent: parsed.data } : previous);
    setError('');
    return true;
  }, [actorId, api]);

  useEffect(() => {
    if (!actorId || !conversationId || conversation?.conversationId === conversationId) return;
    void refresh(conversationId);
  }, [actorId, conversationId, conversation?.conversationId, refresh]);

  const loadOlderTurns = useCallback(async () => {
    if (!turnCursor || !conversation || turnsLoading) return;
    const targetConvId = conversation.conversationId;
    const gen = conversationGeneration.current;
    setTurnsLoading(true);
    try {
      const result = await api<unknown>(`/conversations/${targetConvId}?limit=50&cursor=${encodeURIComponent(turnCursor)}`);
      const parsed = companionConversationViewSchema.safeParse(result.data);
      if (!alive.current || conversationGeneration.current !== gen || currentConversationId.current !== targetConvId) return;
      if (!result.success || !parsed.success || parsed.data.conversationId !== targetConvId) {
        setError(result.message || 'Không tải được các tin nhắn cũ hơn.');
        return;
      }
      setConversation(previous => {
        if (!previous || previous.conversationId !== parsed.data.conversationId) return previous;
        const turns = new globalThis.Map([...previous.turns, ...parsed.data.turns].map(turn => [turn.turnId, turn]));
        return { ...previous, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
      });
      setTurnCursor(parsed.data.nextCursor ?? undefined);
    } finally {
      if (alive.current && conversationGeneration.current === gen) setTurnsLoading(false);
    }
  }, [api, conversation, turnCursor, turnsLoading]);

  const refreshActiveTurn = useCallback(async (id: string, turnId: string) => {
    const result = await api<unknown>(`/conversations/${id}/turns/${turnId}`);
    const parsed = companionTurnViewSchema.safeParse(result.data);
    if (!result.success || !parsed.success || currentConversationId.current !== id) return null;
    setConversation(previous => {
      if (!previous || previous.conversationId !== id) return previous;
      const turns = new globalThis.Map(previous.turns.map(turn => [turn.turnId, turn]));
      turns.set(turnId, parsed.data);
      return { ...previous, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
    });
    return parsed.data;
  }, [api]);

  const lookupCloneProposal = useCallback(async (turnId: string, flow: CompanionClonePending): Promise<CloneProposalLookup> => {
    if (!actorId) return { kind: 'UNKNOWN' };
    const proposalId = flow.proposalId ?? flow.command?.proposalId;
    const path = proposalId
      ? `/api/my-roadmaps/proposals/${encodeURIComponent(proposalId)}`
      : `/api/my-roadmaps/proposals/by-turn/${encodeURIComponent(turnId)}`;
    const result = await personalApi<unknown>(path, undefined, actorId);
    return classifyCloneProposalLookup(result, !proposalId);
  }, [actorId]);

  const applyCloneProposalView = useCallback(async (
    targetConversationId: string,
    turnId: string,
    flow: CompanionClonePending,
    proposal: NonNullable<ReturnType<typeof parseCloneProposalView>>,
  ) => {
    if (!actorId || shouldIgnoreCloneProposalView(flow, proposal)) return;
    const resolution = cloneProposalResolution(proposal);
    const confirmedPlanId = proposal.status === 'CONFIRMED' ? proposal.planId : undefined;
    if (resolution === 'READBACK' && confirmedPlanId) {
      const readback = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(confirmedPlanId)}`, undefined, actorId);
      if (!alive.current || currentConversationId.current !== targetConversationId) return;
      if (!readback.success || !readback.data || !cloneReadbackMatches(readback.data, {
        planId: confirmedPlanId,
        sourceRoadmapId: flow.sourceRoadmapId ?? proposal.sourceRoadmapId ?? '',
      })) {
        saveCloneFlow(targetConversationId, turnId, markCloneLookupOnly(flow));
        return;
      }
      saveCloneFlow(targetConversationId, turnId, {
        kind: 'RECEIPT',
        planId: readback.data.id,
        title: readback.data.title,
        sourceTitle: flow.sourceTitle ?? companionCloneCopy.publicRoadmap,
        commandId: proposal.originatingTurnId ?? turnId,
        proposalId: proposal.proposalId,
        sourceRoadmapId: flow.sourceRoadmapId ?? proposal.sourceRoadmapId ?? '',
      });
      return;
    }
    if (resolution === 'TERMINAL') {
      saveCloneFlow(targetConversationId, turnId, {
        ...flow,
        status: proposal.status === 'CANCELLED' ? 'CANCELLED' : 'EXPIRED',
        proposalId: proposal.proposalId,
        lookupOnly: true,
        sourceTitle: flow.sourceTitle ?? companionCloneCopy.publicRoadmap,
      });
      return;
    }
    if (!canRestoreCloneProposalCommand(flow, proposal, turnId)) {
      const restored = restoreCloneProposalPreview(flow, proposal, turnId);
      if (!restored) {
        saveCloneFlow(targetConversationId, turnId, markCloneLookupOnly({ ...flow, proposalId: proposal.proposalId }));
        return;
      }
      saveCloneFlow(targetConversationId, turnId, restored);
      return;
    }
    saveCloneFlow(targetConversationId, turnId, {
      ...flow,
      status: 'READY',
      lookupOnly: false,
      proposalId: proposal.proposalId,
      command: flow.command ? { ...flow.command, proposalId: proposal.proposalId } : flow.command,
    });
  }, [actorId, saveCloneFlow]);

  const selectConversation = useCallback((id: string, resetTarget = true, pushUrl = false) => {
    const turnId = currentConversationId.current === id ? acceptedTurnId : null;
    if (resetTarget && currentConversationId.current !== id) {
      const currentId = currentConversationId.current;
      if (actorId) {
        writeBrowserCompanionDraftSnapshot(actorId, currentId, {
          text: draft,
          contextRefs: selectedContexts.length
            ? selectedContexts.map(({ ref }) => ref)
            : restoringWorkspaceContext ? draftContextRefsToRestore ?? [] : [],
        });
      }
      const savedDraft = workspaceDraft.view?.content?.mode === 'COMPANION'
        && workspaceDraft.view.content.conversationId === id ? workspaceDraft.view.content : null;
      const targetSnapshot = actorId ? readBrowserCompanionDraftSnapshot(actorId, id) : null;
      const restoredContextRefs = targetSnapshot?.contextRefs ?? savedDraft?.contextRefs;
      conversationGeneration.current += 1;
      clearSelectedImage();
      contextSelectionVersion.current += 1;
      setEditBaseline(draftEditVersionRef.current);
      setFeedbackTask(null);
      setError('');
      setDraft(targetSnapshot?.text ?? savedDraft?.text ?? '');
      setOptimisticTurn(null);
      setBackupConsentVersion('');
      setSelectedContexts([]);
      setSelectedFocusSources(null);
      setDraftContextRefsToRestore(restoredContextRefs);
      setRestoringWorkspaceContext(Boolean(restoredContextRefs?.length));
      setContextEpoch(value => value + 1);
      setConversation(null);
      setTurnCursor(undefined);
      setTurnsLoading(false);
      turnPaginationConversation.current = id;
      pending.current = null;
      creationConsentGrant.current = null;
      pendingAction.current = null;
      setActionPending(false);
      setPendingActionRecovery(false);
      setHasPending(false);
      setPendingImageReplay(false);
      creationId.current = '';
      setAcceptedTurnId(null);
      setComposedOperatorSelection(null);
      setComposedAppendPlans(null);
      setComposedAppendPlanId('');
      setComposedAppendPlansLoading(false);
      setComposedAppendPlansError('');
      setRoadmapDialogOpen(false);
      setPendingRoadmapConfig(null);
    }
    if (currentConversationId.current !== id) loadCloneFlows(id);
    currentConversationId.current = id;
    setConversationId(id);
    onSyncUrlConversation(id, pushUrl);
    try {
      const existingHint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      const pendingImg = existingHint?.conversationId === id ? existingHint.pendingImageTurn : undefined;
      sessionStorage.setItem(storageKey, serializeCompanionSessionHint({
        conversationId: id,
        ...(turnId ? { acceptedTurnId: turnId } : {}),
        ...(pendingImg ? { pendingImageTurn: pendingImg } : {}),
      }));
    } catch { /* Best-effort session hint. */ }
  }, [acceptedTurnId, actorId, clearSelectedImage, draft, draftContextRefsToRestore, loadCloneFlows, onSyncUrlConversation,
    restoringWorkspaceContext, selectedContexts, storageKey, workspaceDraft.view]);

  const resetConversation = useCallback((options?: { syncUrl?: boolean; clearPersistedDraft?: boolean; pushUrl?: boolean }) => {
    if (!canNavigateFromCompanionConversation({
      busy,
      activeTurnPending,
      hasPending: hasPending || Boolean(pending.current),
      actionPending,
      hasPendingFeedback,
    })) return;
    if (actorId) {
      writeBrowserCompanionDraftSnapshot(actorId, currentConversationId.current, {
        text: draft,
        contextRefs: selectedContexts.length
          ? selectedContexts.map(({ ref }) => ref)
          : restoringWorkspaceContext ? draftContextRefsToRestore ?? [] : [],
      });
    }
    const newConversationSnapshot = actorId ? readBrowserCompanionDraftSnapshot(actorId, '') : null;
    conversationGeneration.current += 1;
    clearSelectedImage();
    setConversation(null);
    setConversationId('');
    setBackupConsentVersion('');
    setError('');
    setDraft(newConversationSnapshot?.text ?? '');
    setOptimisticTurn(null);
    setHasPending(false);
    setTurnsLoading(false);
    setTurnCursor(undefined);
    setDraftContextRefsToRestore(newConversationSnapshot?.contextRefs);
    setRestoringWorkspaceContext(Boolean(newConversationSnapshot?.contextRefs?.length));
    setEditBaseline(draftEditVersionRef.current);
    setComposedOperatorSelection(null);
    setComposedAppendPlans(null);
    setComposedAppendPlanId('');
    setComposedAppendPlansLoading(false);
    setComposedAppendPlansError('');
    contextSelectionVersion.current += 1;
    setFeedbackTask(null);
    setSelectedContexts([]);
    setSelectedFocusSources(null);
    setContextEpoch(value => value + 1);
    creationId.current = '';
    pending.current = null;
    creationConsentGrant.current = null;
    setPendingImageReplay(false);
    setAcceptedTurnId(null);
    setPendingRoadmapConfig(null);
    currentConversationId.current = '';
    replaceCloneFlows({});
    turnPaginationConversation.current = '';
    try { sessionStorage.removeItem(storageKey); } catch { /* Best effort. */ }
    if (options?.clearPersistedDraft !== false) {
      void clearWorkspaceDraft(null);
    }
    if (options?.syncUrl !== false) {
      onSyncUrlConversation(null, options?.pushUrl);
    }
  }, [actionPending, activeTurnPending, actorId, busy, clearSelectedImage, clearWorkspaceDraft, draft, draftContextRefsToRestore,
    hasPending, hasPendingFeedback, onSyncUrlConversation, replaceCloneFlows, restoringWorkspaceContext, selectedContexts, storageKey]);

  const prevInitialConversationIdRef = useRef(initialConversationId);
  useEffect(() => {
    const prev = prevInitialConversationIdRef.current;
    prevInitialConversationIdRef.current = initialConversationId;
    if (prev === initialConversationId) return;
    if (initialConversationId && initialConversationId !== currentConversationId.current) {
      selectConversation(initialConversationId, true, false);
    } else if (!initialConversationId && currentConversationId.current && !busy && !activeTurnPending && !hasPending && !actionPending && !hasPendingFeedback) {
      resetConversation({ syncUrl: false, clearPersistedDraft: false });
    }
  }, [actionPending, activeTurnPending, busy, hasPending, hasPendingFeedback, initialConversationId, resetConversation, selectConversation]);

  const revokeCompanionClones = useCallback(async (targetConversationId: string): Promise<{ ok: true; conversation: CompanionConversationView | null } | { ok: false }> => {
    if (!actorId) return { ok: false };
    let current = conversation?.conversationId === targetConversationId ? conversation : null;
    const candidates: [string, CompanionCloneFlow][] = Object.entries(cloneFlowsRef.current);
    for (const turn of current?.turns ?? []) {
      const projectedFlow = cloneFlowFromPendingAction(turn.pendingAction, targetConversationId, turn.turnId);
      const destination = companionRoadmapDecisionForTurn(turn)?.destination;
      const sourceRoadmapId = projectedFlow?.sourceRoadmapId ?? (destination?.kind === 'CLONE' ? destination.sourceRoadmapId : undefined);
      if (!sourceRoadmapId || turn.status !== 'COMPLETED' && !projectedFlow || candidates.some(([id]) => id === turn.turnId)) continue;
      const sourceTitle = catalog?.dataset.roadmaps.find(roadmap => roadmap.id === sourceRoadmapId)?.title;
      candidates.push([turn.turnId, projectedFlow ?? { kind: 'PENDING', status: 'UNKNOWN', sourceTitle, sourceRoadmapId, commandId: turn.turnId, lookupOnly: true }]);
    }
    for (const [turnId, initialFlow] of candidates) {
      if (initialFlow.kind !== 'PENDING' || initialFlow.status === 'CANCELLED' || initialFlow.status === 'EXPIRED') continue;
      const persistedFlow = cloneFlowsRef.current[turnId];
      let flow: CompanionClonePending = persistedFlow?.kind === 'PENDING' ? persistedFlow : initialFlow;
      if (flow.status !== 'READY') {
        const lookup = await lookupCloneProposal(turnId, flow);
        if (lookup.kind === 'UNKNOWN') return { ok: false };
        if (lookup.kind === 'ABSENT') {
          if (isSafeCloneProposalAbsence(lookup, Boolean(persistedFlow), clonePreviewRequestsInFlight.current.has(`${targetConversationId}:${turnId}`))) continue;
          return { ok: false };
        }
        if (!persistedFlow) {
          flow = { ...flow, proposalId: lookup.proposal.proposalId };
          saveCloneFlow(targetConversationId, turnId, flow);
        }
        await applyCloneProposalView(targetConversationId, turnId, flow, lookup.proposal);
        const latestFlow = cloneFlowsRef.current[turnId];
        if (latestFlow?.kind === 'RECEIPT') continue;
        if (latestFlow?.kind === 'PENDING') flow = latestFlow;
        if (flow.status === 'CANCELLED' || flow.status === 'EXPIRED') continue;
        if (flow.status !== 'READY') return { ok: false };
      }
      const proposalId = flow.proposalId ?? flow.command?.proposalId;
      if (!proposalId || flow.lookupOnly) return { ok: false };
      saveCloneFlow(targetConversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true });
      const result = await personalApi<unknown>(
        `/api/my-roadmaps/proposals/${encodeURIComponent(proposalId)}/cancel`,
        { method: 'POST', body: JSON.stringify({ requestId: proposalId }) },
        actorId,
      );
      const proposal = result.success ? parseCloneProposalView(result.data) : null;
      if (!proposal || proposal.proposalId !== proposalId || proposal.originatingTurnId && proposal.originatingTurnId !== turnId) return { ok: false };
      await applyCloneProposalView(targetConversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true }, proposal);
      const after = cloneFlowsRef.current[turnId];
      if (after?.kind === 'RECEIPT') continue;
      if (after?.kind !== 'PENDING' || after.status !== 'CANCELLED' && after.status !== 'EXPIRED') return { ok: false };
      if (current) {
        const cancelledTurn = await api(`/conversations/${targetConversationId}/turns/${turnId}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: current.revision }),
        });
        const refreshed = await refresh(targetConversationId, true);
        const latest = conversationAfterCloneCancellation(current, refreshed);
        if (!cancelledTurn.success || !latest) return { ok: false };
        current = latest;
      }
    }
    return { ok: true, conversation: current };
  }, [actorId, api, applyCloneProposalView, catalog, conversation, lookupCloneProposal, refresh, saveCloneFlow]);

  const sendTurn = useCallback(async (textToSend: string, consentAccepted: boolean, backupAccepted = false) => {
    const startedWithoutConversation = !currentConversationId.current;
    if (actionPending) return false;
    if (!actorId || !textToSend.trim() || !capabilities?.enabled || commandLock.current || activeTurnPending && !pending.current) return false;
    if (!currentConversationId.current && !feedbackTask && !newConversationEnabled) return false;
    if (!isWorkspaceSubmitReady({
      conversationId,
      loadedConversationId: conversation?.conversationId,
      draftReady: workspaceDraft.loaded && !['loading', 'error', 'conflict'].includes(workspaceDraft.status),
    })) return false;
    if (pendingWorkspaceSubmit && !pending.current) { setPollEpoch(value => value + 1); return false; }
    if (pending.current && pending.current.text !== textToSend.trim()) {
      setError('Hãy kiểm tra lần gửi đang chờ trước khi bắt đầu câu hỏi mới.');
      return false;
    }
    const retryingExistingRequest = Boolean(pending.current);
    const submittedText = textToSend.trim();
    if (selectedImage && (!imagePolicy || !capabilities.features.images || !imageConsentAccepted || feedbackTask)) {
      setError(feedbackTask ? 'Góp ý lộ trình không hỗ trợ gửi ảnh.' : 'Vui lòng đọc và đồng ý riêng với thông tin xử lý ảnh trước khi gửi.');
      return false;
    }
    if (!feedbackTask && !consentAccepted && !accountConsentAccepted) return false;
    let submitEditVersion = draftEditVersionRef.current;
    if (!feedbackTask) {
      commandLock.current = true;
      setOptimisticTurn((current) => retryingExistingRequest && current
        ? { ...current, status: 'SENDING', message: undefined }
        : {
            text: submittedText,
            contexts: selectedContexts.map(({ ref, title, providerDisposition }) => ({ ref, title, providerDisposition })),
            status: 'SENDING',
          });
      submitEditVersion = workspaceDraft.markEdited();
      if (!retryingExistingRequest) setDraft((currentText) => clearSubmittedDraft(currentText, submittedText));
      setBusy(true);
    }
    let inputDraftSaved = false;
    try { inputDraftSaved = await workspaceDraft.save({ ...workspaceContent, text: retryingExistingRequest ? workspaceContent.text : submittedText }); } catch { /* Keep the text in the composer on save failure. */ }
    if (!inputDraftSaved) {
      if (!feedbackTask) {
        workspaceDraft.markEdited();
        setDraft(textToSend.trim());
        setOptimisticTurn(null);
        setBusy(false);
        commandLock.current = false;
      }
      setError('Chưa lưu được bản nháp. Hãy thử lưu lại trước khi gửi.');
      return false;
    }

    if (feedbackTask) {
      const previous = pendingFeedback.current;
      if (previous && previous.taskId !== feedbackTask.taskId) return false;
      const command = previous ?? {
        taskId: feedbackTask.taskId,
        body: { requestId: newPersonalCommandId(), expectedTaskRevision: feedbackTask.revision, text: textToSend.trim() },
      };
      pendingFeedback.current = command;
      commandLock.current = true; setBusy(true); setError('');
      try {
        const result = await personalApi<OperatorTaskView>(
          `/api/learning-operator/tasks/${feedbackTask.taskId}/messages`,
          { method: 'POST', body: JSON.stringify(command.body) },
          actorId,
        );
        if (!alive.current) return false;
        if (result.success && result.data) {
          pendingFeedback.current = null; setHasPendingFeedback(false);
          setFeedbackTask(null); setActionRead(value => value + 1);
          setDraft((currentText) => clearSubmittedDraft(currentText, submittedText));
          await workspaceDraft.clear();
          return true;
        } else if (result.code >= 400 && result.code < 500) {
          pendingFeedback.current = null; setHasPendingFeedback(false);
          setError(result.message || 'Yêu cầu góp ý bị từ chối. Hãy kiểm tra trạng thái đề xuất.');
        } else {
          setHasPendingFeedback(true);
          setError('Chưa xác định kết quả. Gửi lại sẽ dùng cùng mã yêu cầu.');
        }
      } catch {
        setHasPendingFeedback(true);
        setError('Chưa xác định kết quả. Gửi lại sẽ dùng cùng mã yêu cầu.');
      } finally {
        try {
          const latest = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${command.taskId}`, undefined, actorId);
          if (latest.success && latest.data?.messages?.some(m => m.id === command.body.requestId)
            && pendingFeedback.current?.body.requestId === command.body.requestId) {
            pendingFeedback.current = null; setHasPendingFeedback(false); setFeedbackTask(null); setDraft(''); setError('');
            await workspaceDraft.clear();
          }
        } catch { /* Keep exact command on failure. */ }
        setActionRead(value => value + 1);
        commandLock.current = false;
        if (alive.current) setBusy(false);
      }
      return false;
    }

    if (currentConversationId.current && !conversation) {
      setError('Đang khôi phục hội thoại. Hãy tải lại trạng thái trước khi gửi.');
      setDraft(textToSend.trim());
      setOptimisticTurn(null);
      setBusy(false);
      commandLock.current = false;
      return false;
    }
    if (!consentAccepted && !accountConsentAccepted) {
      setDraft(textToSend.trim());
      setOptimisticTurn(null);
      setBusy(false);
      commandLock.current = false;
      return false;
    }

    commandLock.current = true; setBusy(true); setError('');
    if (consentAccepted || accountConsentAccepted) setConsentVersion(versions);
    let sendAccepted = false;
    try {
      let current = conversation;
      if (conversationId && hasActiveCompanionClone(cloneFlowsRef.current, cloneDecisionTurnIds(conversation)) && !isCompanionAssent(textToSend)) {
        const revoked = await revokeCompanionClones(conversationId);
        if (!revoked.ok) {
          setError('Chưa xác minh được việc hủy đề xuất cũ. Hãy thử lại trước khi gửi yêu cầu mới.');
          return false;
        }
        if (revoked.conversation) current = revoked.conversation;
      }
      if (!current) {
        creationId.current ||= newPersonalCommandId();
        const contextRefsToCreate = selectedContexts.map(item => item.ref).slice(0, 5);
        const roadmapCreateFields = newConversationEngine === 'UNIFIED_V1' && pendingRoadmapConfig
          ? {
              workflowMode: 'ROADMAP' as const,
              ...(textToSend.trim() ? { initialGoal: textToSend.trim() } : {}),
              sourcePreference: pendingRoadmapConfig.sourcePreference,
              targetDepth: pendingRoadmapConfig.targetDepth,
              ...(pendingRoadmapConfig.targetPlanId ? { targetPlanId: pendingRoadmapConfig.targetPlanId } : {}),
              ...(contextRefsToCreate.length ? { contextRefs: contextRefsToCreate } : {}),
            }
          : {};
        const created = await api<{ conversationId: string; revision: number }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({
            requestId: creationId.current,
            consent: createConversationConsent(),
            ...(newConversationEngine ? { engineVersion: newConversationEngine } : {}),
            ...roadmapCreateFields,
          }),
        });
        if (!alive.current) return false;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) {
          setError(created.message || 'Không thể mở hội thoại mới.');
          return false;
        }
        creationConsentGrant.current = null;
        chatDraftBackup.current = null;
        selectConversation(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return false;
        setPendingRoadmapConfig(null);
        void loadHistory();
      }
      if (current.status !== 'ACTIVE') return false;

      let readyAttachmentId: string | undefined;
      if (selectedImage) {
        if (!imagePolicy) { setError('Chính sách xử lý ảnh hiện không khả dụng.'); return false; }
        let attachmentId = selectedImage.attachmentId;
        if (attachmentId) {
          const curAtt = await api<unknown>(`/conversations/${current.conversationId}/attachments/${attachmentId}`);
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return false;
          const parsedStatus = companionAttachmentViewSchema.safeParse(curAtt.data);
          if (!curAtt.success || !parsedStatus.success) { setError(curAtt.message || 'Không kiểm tra được trạng thái ảnh. Bản nháp được giữ.'); return false; }
          if (parsedStatus.data.status === 'READY') readyAttachmentId = attachmentId;
          else if (parsedStatus.data.status !== 'ALLOCATED') { setError('Ảnh không còn sẵn sàng để gửi. Hãy gỡ ảnh và chọn lại.'); return false; }
        } else {
          const allocated = await api<unknown>(`/conversations/${current.conversationId}/attachments`, {
            method: 'POST',
            body: JSON.stringify({
              requestId: selectedImage.requestId,
              filename: selectedImage.filename,
              mimeType: selectedImage.mimeType,
              size: selectedImage.size,
              consent: { termsVersion: imagePolicy.termsVersion, profileVersion: imagePolicy.profileVersion, accepted: true },
            }),
          });
          const parsedAlloc = initCompanionAttachmentResponseSchema.safeParse(allocated.data);
          if (!alive.current) {
            if (parsedAlloc.success && shouldRevokeLateAllocation(alive.current, allocated.success, parsedAlloc.success)) {
              void fetch(`${companionApiBase}/conversations/${current.conversationId}/attachments/${parsedAlloc.data.attachmentId}`, {
                method: 'DELETE', headers: { 'x-expected-user-id': actorId }, credentials: 'same-origin', keepalive: true,
              }).catch(() => undefined);
            }
            return false;
          }
          if (!allocated.success || !parsedAlloc.success) { setError(allocated.message || 'Không thể chuẩn bị ảnh. Bản nháp được giữ.'); return false; }
          attachmentId = parsedAlloc.data.attachmentId;
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId)) {
            void api(`/conversations/${current.conversationId}/attachments/${attachmentId}`, { method: 'DELETE' });
            return false;
          }
          const attached = { ...selectedImage, attachmentId };
          selectedImageRef.current = attached;
          setSelectedImage(attached);
        }
        if (!readyAttachmentId) {
          const uploadController = new AbortController();
          imageUploadController.current = uploadController;
          requests.current.add(uploadController);
          try {
            const uploaded = await fetch(`${companionApiBase}/conversations/${current.conversationId}/attachments/${attachmentId}/upload`, {
              method: 'PUT',
              headers: { 'content-type': selectedImage.mimeType, 'x-expected-user-id': actorId },
              body: selectedImage.file,
              signal: uploadController.signal,
              credentials: 'same-origin',
              cache: 'no-store',
            });
            if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return false;
            if (!uploaded.ok) { if (alive.current) setError('Tải ảnh lên chưa hoàn tất. Bản nháp được giữ.'); return false; }
          } finally {
            requests.current.delete(uploadController);
            if (imageUploadController.current === uploadController) imageUploadController.current = null;
          }
          const completed = await api<unknown>(`/conversations/${current.conversationId}/attachments/${attachmentId}/complete`, {
            method: 'POST', body: JSON.stringify({ requestId: selectedImage.requestId }),
          });
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return false;
          const parsedCompletion = companionAttachmentViewSchema.safeParse(completed.data);
          if (!completed.success || !parsedCompletion.success || parsedCompletion.data.status !== 'READY') {
            setError('Ảnh chưa sẵn sàng. Bản nháp được giữ; hãy kiểm tra trạng thái rồi thử lại.');
            return false;
          }
          readyAttachmentId = attachmentId;
        }
      }

      if (selectedImage && !ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, readyAttachmentId)) return false;

      if (!pending.current) {
        const fallbackVersion = backupAccepted ? agentConsentVersion(capabilities) : backupConsentVersion;
        if (backupAccepted) setBackupConsentVersion(fallbackVersion);
        const backupConsent = !readyAttachmentId && capabilities ? agentBackupConsent(capabilities, fallbackVersion) : undefined;
        pending.current = {
          requestId: newPersonalCommandId(),
          expectedRevision: current.revision,
          text: textToSend.trim(),
          mode: 'CHAT',
          ...(backupConsent ? { backupConsent } : {}),
          ...unifiedWorkspaceFocusRequestRefs(selectedFocusSources, current.conversationId),
          ...(readyAttachmentId
            ? {
                imageRefs: [{ attachmentId: readyAttachmentId }],
                imageConsent: { termsVersion: imagePolicy!.termsVersion, profileVersion: imagePolicy!.profileVersion, accepted: true },
              }
            : selectedContexts.length
              ? {
                  contextRefs: selectedContexts.map(({ ref }) => ref),
                  contextSnapshot: selectedContexts.map(({ ref, freshness }) => ({
                    ref,
                    contentHash: freshness.contentHash,
                    ...(ref.kind === 'MY_ROADMAP' && freshness.roadmapRevision !== undefined ? { roadmapRevision: freshness.roadmapRevision } : {}),
                  })),
                }
              : {}),
        };
      }
      if (readyAttachmentId && pending.current.imageRefs?.length && pending.current.imageConsent) {
        try {
          sessionStorage.setItem(storageKey, serializeCompanionSessionHint({
            conversationId: current.conversationId,
            pendingImageTurn: pending.current as PendingImageTurn,
          }));
        } catch { /* Best effort. */ }
      }
      setImageTurnDispatching(Boolean(readyAttachmentId));
      let pendingTurnId = pending.current.requestId;
      const pendingDraftSaved = await workspaceDraft.save({
        ...workspaceContent,
        text: retryingExistingRequest ? workspaceContent.text : submittedText,
        conversationId: current.conversationId,
        pendingSubmit: { requestId: pendingTurnId },
      });
      if (!pendingDraftSaved) { setError('Chưa lưu được trạng thái khôi phục. Hãy thử lại trước khi gửi.'); return false; }

      if (retryingExistingRequest && pending.current) {
        const originalRequestId = pending.current.requestId;
        const lookup = await api<CompanionTurnAccepted>(
          `/conversations/${current.conversationId}/turns?requestId=${encodeURIComponent(originalRequestId)}`,
        );
        const found = companionTurnAcceptedSchema.safeParse(lookup.data);
        if (lookup.success && found.success && found.data.conversationId === current.conversationId) {
          sendAccepted = true;
          rememberAcceptedTurn(found.data.turnId);
          pending.current = null;
          if (startedWithoutConversation) clearBrowserCompanionDraftSnapshot(actorId, '');
          setHasPending(false);
          setDraft((currentText) => clearSubmittedDraft(currentText, submittedText));
          clearSelectedImage(false);
          await refresh(current.conversationId, true);
          setOptimisticTurn(null);
          const settledDraft = settledCompanionDraft(workspaceContent, submittedText);
          if (settledDraft) void workspaceDraft.save(settledDraft);
          else void workspaceDraft.clear(submitEditVersion, originalRequestId);
          setPollEpoch(value => value + 1);
          void loadHistory();
          return true;
        }
        if (!mayReplayPendingTurnAfterLookup(lookup)) {
          setHasPending(true);
          setOptimisticTurn((turn) => turn ? {
            ...turn,
            status: 'UNKNOWN',
            message: 'Chưa xác định được kết quả. Hãy tra lại trạng thái trước khi thử lại.',
          } : turn);
          setError('Chưa xác định được kết quả. Hãy tra lại trạng thái trước khi thử lại.');
          await refresh(current.conversationId);
          return false;
        }
      }

      let result = await api<CompanionTurnAccepted>(`/conversations/${current.conversationId}/turns`, {
        method: 'POST', body: JSON.stringify(pending.current),
      });
      if (!alive.current) return false;
      const initialReason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
      // Background research handoffs (JOIN_RESEARCH) advance conversation.revision asynchronously; resync once for fresh text turns.
      if (!result.success && result.code === 409 && initialReason === 'STALE_TASK' && !retryingExistingRequest && !readyAttachmentId && pending.current) {
        const latest = await refresh(current.conversationId);
        if (!alive.current) return false;
        if (
          latest
          && latest.conversationId === current.conversationId
          && latest.status === 'ACTIVE'
          && latest.revision > pending.current.expectedRevision
          && !latest.turns.some((turn) => pendingCompanionTurnStatus(turn.status))
        ) {
          pendingTurnId = newPersonalCommandId();
          pending.current = {
            ...pending.current,
            requestId: pendingTurnId,
            expectedRevision: latest.revision,
          };
          const syncedDraftSaved = await workspaceDraft.save({
            ...workspaceContent,
            text: submittedText,
            conversationId: latest.conversationId,
            pendingSubmit: { requestId: pendingTurnId },
          });
          if (syncedDraftSaved && alive.current) {
            result = await api<CompanionTurnAccepted>(`/conversations/${latest.conversationId}/turns`, {
              method: 'POST', body: JSON.stringify(pending.current),
            });
            if (!alive.current) return false;
          }
        }
      }
      const acceptedTurnRes = companionTurnAcceptedSchema.safeParse(result.data);
      if (result.success && acceptedTurnRes.success) {
        sendAccepted = true;
        rememberAcceptedTurn(acceptedTurnRes.data.turnId);
        pending.current = null;
        if (startedWithoutConversation) clearBrowserCompanionDraftSnapshot(actorId, '');
        setDraft(currentText => clearSubmittedDraft(currentText, submittedText));
        clearSelectedImage(false);
        await refresh(current.conversationId, true);
        setOptimisticTurn(null);
        const settledDraft = settledCompanionDraft(workspaceContent, submittedText);
        if (settledDraft) void workspaceDraft.save(settledDraft);
        else void workspaceDraft.clear(submitEditVersion, pendingTurnId);
        setPollEpoch(value => value + 1);
        void loadHistory();
        return true;
      }

      if (result.data && typeof result.data === 'object' && 'reason' in result.data && result.data.reason === 'CONSENT_STALE') {
        currentConversationId.current = ''; creationId.current = ''; pending.current = null; setAcceptedTurnId(null);
        setConversation(null); setConversationId(''); setConsentVersion(''); setSelectedFocusSources(null);
        setCapabilities(previous => previous ? {
          ...previous,
          accountConsent: { accepted: false, termsVersion: null, profileVersion: null, acceptedAt: null, revokedAt: null },
        } : previous);
        try { sessionStorage.removeItem(storageKey); } catch {}
        onSyncUrlConversation(null);
        await workspaceDraft.save({
          mode: 'COMPANION',
          text: textToSend.trim(),
          ...(workspaceContent.contextRefs ? { contextRefs: workspaceContent.contextRefs } : {}),
        });
        setError('Điều khoản đã thay đổi. Câu hỏi được giữ; hãy gửi lại và đồng ý cho hội thoại mới.');
        setOptimisticTurn(null);
        setDraft(textToSend.trim());
        return false;
      }

      const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
      const retryableImage = isRetryableImageTurnResponse(result.code, reason);
      const terminalImage = [400, 403].includes(result.code)
        || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_DISABLED', 'POLICY_NOT_APPROVED', 'STALE_TASK'].includes(reason);
      const clearPending = pending.current?.imageRefs?.length
        ? !retryableImage && terminalImage
        : [400, 403, 409, 429].includes(result.code) || ['STALE_TASK', 'BUSY', 'QUOTA_EXCEEDED'].includes(reason);
      if (clearPending) {
        if (pending.current?.imageRefs?.length) clearPendingImageHint(current.conversationId);
        pending.current = null;
        setHasPending(false);
        await workspaceDraft.save({
          mode: 'COMPANION',
          text: textToSend.trim(),
          conversationId: current.conversationId,
          ...(workspaceContent.contextRefs ? { contextRefs: workspaceContent.contextRefs } : {}),
        });
      } else if (pending.current?.imageRefs?.length) {
        setHasPending(true);
      }
      const safeError = (companionTurnReasons[reason] ?? 'Chưa thể xử lý câu hỏi này. Hãy thử lại sau hoặc mở nguồn học NexEdu.')
        + (pending.current ? ' Bản nháp được giữ; thử lại sẽ dùng cùng mã yêu cầu.' : ' Bản nháp được giữ để bạn chỉnh sửa hoặc thử lại.');
      setError(safeError);
      if (pending.current) {
        setOptimisticTurn((turn) => turn ? { ...turn, status: 'UNKNOWN', message: safeError } : turn);
        setHasPending(true);
      } else {
        setOptimisticTurn(null);
        setDraft(currentText => currentText || textToSend.trim());
      }
      await refresh(current.conversationId);
      return false;
    } catch {
      if (alive.current) {
        const safeError = 'Yêu cầu bị gián đoạn. Hãy kiểm tra trạng thái trước khi thử lại.';
        setError(safeError);
        if (pending.current) {
          setHasPending(true);
          setOptimisticTurn((turn) => turn ? { ...turn, status: 'UNKNOWN', message: safeError } : turn);
        } else {
          setOptimisticTurn(null);
          setDraft(currentText => currentText || textToSend.trim());
        }
      }
      return false;
    } finally {
      commandLock.current = false;
      if (alive.current) {
        if (!sendAccepted && !pending.current) {
          setOptimisticTurn(null);
          setDraft(currentText => currentText || textToSend.trim());
        }
        setImageTurnDispatching(false);
        setHasPending(Boolean(pending.current));
        setBusy(false);
      }
    }
  }, [
    actionPending, activeTurnPending, accountConsentAccepted, actorId, api, capabilities, clearPendingImageHint, clearSelectedImage,
    backupConsentVersion, conversation, conversationId, feedbackTask, imageConsentAccepted, imagePolicy,
    loadHistory, newConversationEnabled, newConversationEngine, onSyncUrlConversation, pendingRoadmapConfig, pendingWorkspaceSubmit, refresh, rememberAcceptedTurn,
    revokeCompanionClones, selectConversation, selectedContexts, selectedFocusSources, selectedImage, storageKey, versions, workspaceContent, workspaceDraft,
  ]);

  const prepareRoadmapInConversation = useCallback(async (opts: {
    goalText: string;
    skillRoadmapIds?: string[];
    compositionDraft?: import('@lms/types').OwnerComposedRoadmapInputV3;
    unifiedTurnId?: string;
    itemEdit?: PrepareCompanionItemEditActionRequest;
    append?: { planId: string; expectedRevision: number; skillRoadmapId: string };
    operatorConsentAccepted: boolean;
    operatorBackupAccepted?: boolean;
    companionConsentAccepted?: boolean;
    recovery?: { conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']> };
  }) => {
    const { goalText, skillRoadmapIds, unifiedTurnId, operatorConsentAccepted, operatorBackupAccepted, companionConsentAccepted, recovery } = opts;
    const binding = recovery?.recovery;
    const bindExistingTask = Boolean(binding && canRecoverRoadmapAction(binding, Boolean(operatorCapabilities?.enabled)) && !binding.operatorConsent);
    const companionConsent = capabilities?.termsVersion && capabilities.profileVersion ? createConversationConsent() : null;
    // The one-time creation grant is consumed when a conversation is opened. For an
    // existing conversation, use the server-verified shared consent (or the consent
    // just confirmed by this submit flow) instead of rebuilding a CHAT_ONLY fallback.
    const hasCurrentConversation = Boolean(conversation && conversation.conversationId === conversationId);
    if (!hasCurrentConversation && !newConversationEnabled) return false;
    const sharedConsentAvailable = companionConsent?.scope === COMPANION_SHARED_CONSENT_SCOPE
      || hasCurrentConversation && (companionConsentAccepted || roadmapConsentAcceptedForConversation);
    const operatorConsentBody = operatorCapabilities?.termsVersion && operatorCapabilities.profileVersion
      ? { termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true as const }
      : null;
    const backup = operatorBackupAccepted && operatorCapabilities
      ? agentBackupConsent(operatorCapabilities, agentConsentVersion(operatorCapabilities)) : undefined;

    if (!actorId || Boolean(unifiedTurnId && !hasCurrentConversation) || (!recovery && !pendingAction.current && !goalText.trim())
      || (!bindExistingTask && (!capabilities?.enabled || !operatorCapabilities?.enabled))
      || (!recovery && !pendingAction.current && (!operatorConsentBody || !unifiedTurnId && !sharedConsentAvailable))
      || busy || activeTurnPending || hasPending && !pendingAction.current && !recovery) return false;
    if (commandLock.current) return false;
    if (!operatorConsentAccepted && !bindExistingTask) {
      setError('Vui lòng đồng ý với điều khoản Trợ lý trước khi bắt đầu.');
      return false;
    }

    const exactReplay = Boolean(binding?.recoveryAvailable && binding.expectedRevision !== undefined && binding.operatorConsent && operatorConsentAccepted);
    const recoveredBody = bindExistingTask
      ? { recovery: true as const, requestId: binding!.requestId }
      : exactReplay
        ? { recovery: true as const, requestId: binding!.requestId, expectedRevision: binding!.expectedRevision!, operatorConsent: binding!.operatorConsent! }
        : null;
    if (recovery && (!recoveredBody || conversation?.conversationId !== recovery.conversationId)) {
      setError('Không thể khôi phục yêu cầu lộ trình này. Hãy giữ nguyên yêu cầu trước khi thử lại.');
      return false;
    }
    if (recovery && pendingAction.current && pendingAction.current.body.requestId !== recovery.recovery.requestId) {
      setError('Đang có một yêu cầu lộ trình khác cần được khôi phục trước.');
      return false;
    }

    commandLock.current = true; setBusy(true); setError(''); setRoadmapDialogOpen(false);
    if (companionConsentAccepted && versions) setConsentVersion(versions);
    try {
      let current = conversation;
      if (recovery && (!current || current.conversationId !== recovery.conversationId)) {
        setError('Đang khôi phục hội thoại. Hãy tải lại trạng thái trước khi tiếp tục.');
        return false;
      }
      if (!current) {
        creationId.current ||= newPersonalCommandId();
        const created = await api<{ conversationId: string; revision: number }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({
            requestId: creationId.current,
            consent: companionConsent!,
            ...(newConversationEngine ? { engineVersion: newConversationEngine } : {}),
          }),
        });
        if (!alive.current) return false;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) {
          setError(operatorCommandRejectionMessage(created.code, created.data) ?? 'Không thể mở hội thoại để chuẩn bị lộ trình. Hãy thử lại sau.');
          return false;
        }
        creationConsentGrant.current = null;
        selectConversation(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return false;
      }

      const actionCommand: { conversationId: string; body: Record<string, unknown> } = pendingAction.current ?? (recovery
        ? { conversationId: recovery.conversationId, body: recoveredBody! }
        : {
            conversationId: current.conversationId,
            body: opts.itemEdit ?? {
              requestId: newPersonalCommandId(),
              expectedRevision: current.revision,
              goal: goalText.trim(),
              ...(unifiedTurnId ? { unifiedTurnId } : {}),
              ...(opts.compositionDraft ? { compositionDraft: opts.compositionDraft } : {}),
              ...(opts.append ? { append: opts.append } : {}),
              operatorConsent: operatorConsentBody!,
              ...(skillRoadmapIds?.length ? { selectedSkillRoadmapIds: skillRoadmapIds } : {}),
              ...(backup ? { backupConsent: backup } : {}),
            },
          });
      pendingAction.current = actionCommand;
      setPendingActionRecovery(actionCommand.body.recovery === true);
      const pendingActionRequestId = typeof actionCommand.body.requestId === 'string'
        ? actionCommand.body.requestId
        : undefined;
      if (pendingActionRequestId) {
        const persistedCommand = companionRoadmapActionRequestSchema.safeParse(actionCommand.body);
        const pendingDraftSaved = await workspaceDraft.save({
          ...workspaceContent,
          text: goalText.trim() || workspaceContent.text,
          conversationId: actionCommand.conversationId,
          pendingSubmit: { kind: 'ROADMAP_ACTION', requestId: pendingActionRequestId,
            ...(persistedCommand.success ? { command: persistedCommand.data } : {}) },
        });
        if (!pendingDraftSaved) {
          setError('Chưa lưu được trạng thái khôi phục. Hãy thử lại trước khi gửi.');
          return false;
        }
      }
      if (!alive.current || currentConversationId.current !== actionCommand.conversationId) return false;

      const actionResult = await api<CompanionRoadmapActionAccepted>(
        `/conversations/${actionCommand.conversationId}/actions/roadmap`,
        { method: 'POST', body: JSON.stringify(actionCommand.body) },
      );
      if (!alive.current) return false;
      if (actionResult.success) {
        if (actionResult.data?.turnId) rememberAcceptedTurn(actionResult.data.turnId);
        pendingAction.current = null;
        setActionPending(false);
        setPendingActionRecovery(false);
        setRecoveryAction(null);
        setCompanionRoadmapAction(null);
        if (draftEditVersionRef.current === workspaceDraft.editVersion) {
          setDraft(currentText => currentText === workspaceContent.text ? '' : currentText);
        }
        setSelectedSkillRoadmapIds([]);
        await workspaceDraft.clear(workspaceDraft.editVersion, pendingActionRequestId);
        await refresh(current.conversationId);
        void loadHistory();
        return true;
      }

      if (actionResult.code >= 400 && actionResult.code < 500 && actionResult.code !== 404) {
        pendingAction.current = null;
        setPendingActionRecovery(false);
        await workspaceDraft.clear(workspaceDraft.editVersion, pendingActionRequestId);
      }
      setActionPending(Boolean(pendingAction.current));
      setError(operatorCommandRejectionMessage(actionResult.code, actionResult.data)
        ?? 'Chưa xác định được kết quả chuẩn bị. Hãy khôi phục cùng yêu cầu.');
      return false;
    } catch {
      setActionPending(Boolean(pendingAction.current));
      setError('Chưa xác định kết quả. Hãy khôi phục cùng yêu cầu.');
      return false;
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  }, [
    activeTurnPending, actorId, api, busy, capabilities, conversation, hasPending, loadHistory, newConversationEnabled, newConversationEngine,
    operatorCapabilities, roadmapConsentAcceptedForConversation, refresh, rememberAcceptedTurn, selectConversation,
    versions, workspaceDraft,
  ]);

  const retryPendingRoadmapAction = useCallback(async () => {
    if (!actorId || busy || commandLock.current || pendingRoadmapRecoveryLookup.current) return false;
    pendingRoadmapRecoveryLookup.current = true;
    try {
      const saved = pendingWorkspaceSubmit?.kind === 'ROADMAP_ACTION' ? pendingWorkspaceSubmit : undefined;
      const savedCommand = saved?.command;
      const parsedSavedCommand = savedCommand && companionRoadmapActionRequestSchema.safeParse(savedCommand);
      const existing = pendingAction.current ?? (parsedSavedCommand?.success && parsedSavedCommand.data.requestId === saved?.requestId
        && savedCompanionDraft?.conversationId ? { conversationId: savedCompanionDraft.conversationId, body: parsedSavedCommand.data } : null);
      const targetConversationId = existing?.conversationId ?? conversationId;
      const requestId = typeof existing?.body.requestId === 'string' ? existing.body.requestId : saved?.requestId;
      if (!requestId || !targetConversationId || targetConversationId !== conversationId
        || saved && saved.requestId !== requestId || existing && currentConversationId.current !== targetConversationId) {
        setError('Kh\u00F4ng th\u1EC3 kh\u00F4i ph\u1EE5c y\u00EAu c\u1EA7u l\u1ED9 tr\u00ECnh n\u00E0y trong h\u1ED9i tho\u1EA1i hi\u1EC7n t\u1EA1i.');
        return false;
      }
      const command = parsedSavedCommand?.success && parsedSavedCommand.data.requestId === requestId
        ? parsedSavedCommand.data
        : existing && isSafeRoadmapPrepareCommand(existing.body) ? existing.body : undefined;
      const completionEditVersion = pendingRoadmapActionEditVersion.current?.requestId === requestId
        ? pendingRoadmapActionEditVersion.current.version
        : draftEditVersionRef.current;
      const completeAcceptedAction = async (turnId: string) => {
        if (!alive.current || currentConversationId.current !== targetConversationId) return false;
        rememberAcceptedTurn(turnId);
        pendingAction.current = null;
        setActionPending(false);
        setHasPending(false);
        setPendingActionRecovery(false);
        const cleared = await clearWorkspaceDraft(completionEditVersion, requestId);
        if (!cleared && alive.current && currentConversationId.current === targetConversationId) {
          const currentContent = workspaceContentRef.current;
          if (currentContent.conversationId === targetConversationId && currentContent.pendingSubmit?.requestId === requestId) {
            await saveWorkspaceDraft({ mode: 'COMPANION', text: currentContent.text, conversationId: targetConversationId,
              ...(currentContent.contextRefs ? { contextRefs: currentContent.contextRefs } : {}) }, false, requestId);
          }
        }
        if (pendingRoadmapActionEditVersion.current?.requestId === requestId) pendingRoadmapActionEditVersion.current = null;
        await refresh(targetConversationId);
        return true;
      };

      const lookup = await inspectPendingRoadmapAction({
        conversationId: targetConversationId,
        requestId,
        lookup: () => api<CompanionTurnAccepted>(
          `/conversations/${targetConversationId}/turns?requestId=${encodeURIComponent(requestId)}`,
        ),
        readTurn: turnId => refreshActiveTurn(targetConversationId, turnId),
      });
      if (!alive.current || currentConversationId.current !== targetConversationId) return false;
      if (lookup.kind === 'ACCEPTED') return completeAcceptedAction(lookup.turn.turnId);
      if (lookup.kind === 'RECOVERABLE') {
        return prepareRoadmapInConversation({ goalText: lookup.turn.actionRecovery!.reviewedGoal,
          operatorConsentAccepted: true, recovery: { conversationId: targetConversationId, recovery: lookup.turn.actionRecovery! } });
      }
      if (lookup.kind !== 'NOT_FOUND') {
        if (lookup.kind !== 'CANCELLED') setError(lookup.kind === 'UNREFRESHABLE_ACCEPTED'
          ? 'Y\u00EAu c\u1EA7u \u0111\u00E3 ghi nh\u1EADn nh\u01B0ng tr\u1EA1ng th\u00E1i ch\u01B0a t\u1EA3i \u0111\u01B0\u1EE3c. H\u00E3y ki\u1EC3m tra l\u1EA1i sau.'
          : 'Ch\u01B0a x\u00E1c minh \u0111\u01B0\u1EE3c y\u00EAu c\u1EA7u l\u1ED9 tr\u00ECnh. B\u1EA3n nh\u00E1p \u0111\u01B0\u1EE3c gi\u1EEF \u0111\u1EC3 ki\u1EC3m tra l\u1EA1i.');
        return false;
      }
      if (command && isSafeRoadmapPrepareCommand(command)) {
        const goal = 'goal' in command ? command.goal : '';
        const skillIds = 'selectedSkillRoadmapIds' in command ? command.selectedSkillRoadmapIds : undefined;
        pendingAction.current = { conversationId: targetConversationId, body: command };
        return prepareRoadmapInConversation({ goalText: goal, skillRoadmapIds: skillIds, operatorConsentAccepted: true,
          unifiedTurnId: 'unifiedTurnId' in command ? command.unifiedTurnId : undefined });
      }

      // Legacy drafts and composed selections may continue only from an existing durable handoff.
      const recovered = await api<CompanionRoadmapActionAccepted>(`/conversations/${targetConversationId}/actions/roadmap`, {
        method: 'POST', body: JSON.stringify({ recovery: true, requestId }),
      });
      const recoveredAction = recovered.success ? companionRoadmapActionAcceptedSchema.safeParse(recovered.data) : null;
      if (!recovered.success || !recoveredAction?.success || recoveredAction.data.conversationId !== targetConversationId) {
        setError('Y\u00EAu c\u1EA7u ch\u01B0a c\u00F3 tr\u1EA1ng th\u00E1i kh\u00F4i ph\u1EE5c \u0111\u01B0\u1EE3c. B\u1EA3n nh\u00E1p \u0111\u01B0\u1EE3c gi\u1EEF \u0111\u1EC3 ki\u1EC3m tra l\u1EA1i.');
        return false;
      }
      const turn = await refreshActiveTurn(targetConversationId, recoveredAction.data.turnId);
      if (!turn || turn.turnId !== recoveredAction.data.turnId || !turn.actionRef) {
        setError('Y\u00EAu c\u1EA7u \u0111\u00E3 \u0111\u01B0\u1EE3c kh\u00F4i ph\u1EE5c nh\u01B0ng ch\u01B0a t\u1EA3i \u0111\u01B0\u1EE3c tr\u1EA1ng th\u00E1i. H\u00E3y ki\u1EC3m tra l\u1EA1i sau.');
        return false;
      }
      return completeAcceptedAction(turn.turnId);
    } finally {
      pendingRoadmapRecoveryLookup.current = false;
    }
  }, [actorId, api, busy, clearWorkspaceDraft, conversationId, pendingWorkspaceSubmit, prepareRoadmapInConversation,
    refresh, refreshActiveTurn, rememberAcceptedTurn, saveWorkspaceDraft, savedCompanionDraft, workspaceContent]);

  const stopActiveTurn = useCallback(async () => {
    if (!conversation || !activeTurn || commandLock.current) return;
    commandLock.current = true;
    try {
      const result = await api(`/conversations/${conversation.conversationId}/turns/${activeTurn.turnId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: conversation.revision }),
      });
      if (alive.current) {
        if (!result.success) setError(result.message);
        await refresh(conversation.conversationId);
      }
    } finally { commandLock.current = false; }
  }, [activeTurn, api, conversation, refresh]);

  const replyToQuestion = useCallback(async (id: string, command: CreateCompanionClarificationReplyRequest, lookupOnly: boolean) => {
    if (commandLock.current || currentConversationId.current !== id || !alive.current) return false;
    commandLock.current = true;
    setBusy(true);
    const path = '/conversations/' + id + '/turns';
    try {
      const lookup = () => api<CompanionTurnAccepted>(path + '?requestId=' + encodeURIComponent(command.requestId));
      let result = lookupOnly ? await lookup() : await api<CompanionTurnAccepted>(path, {
        method: 'POST', body: JSON.stringify(command), signal: AbortSignal.timeout(30_000),
      });
      if (!lookupOnly && !result.success && alive.current && currentConversationId.current === id) result = await lookup();
      if (!alive.current || currentConversationId.current !== id) return false;
      const accepted = companionTurnAcceptedSchema.safeParse(result.data);
      const matched = result.success && accepted.success && accepted.data.conversationId === id;
      let view = await refresh(id, true);
      if (matched) {
        // A stale conversation can still show the answered card as OPEN. Retry reads only.
        for (let attempt = 1; view && view.revision < accepted.data.revision && attempt <= 3; attempt++) {
          await new Promise<void>(resolve => setTimeout(resolve, 200 * attempt));
          if (!alive.current || currentConversationId.current !== id) return false;
          view = await refresh(id, true);
        }
        if (!alive.current || currentConversationId.current !== id) return false;
        rememberAcceptedTurn(accepted.data.turnId);
        setPollEpoch(value => value + 1);
        void loadHistory();
        return Boolean(view && view.revision >= accepted.data.revision);
      }
      return mayReplayPendingTurnAfterLookup(result) ? 'not-found' as const : false;
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  }, [api, loadHistory, refresh, rememberAcceptedTurn]);

  const handlePracticeReveal = useCallback(async (turnId: string, questionId: string, stage: string) => {
    if (commandLock.current || !conversation || !capabilities?.features.practice) return;
    commandLock.current = true; setBusy(true);
    const id = conversation.conversationId;
    try {
      const response = await api(`/conversations/${id}/practice/${turnId}/reveal`, {
        method: 'POST',
        body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: conversation.revision, questionId, stage }),
      });
      if (!alive.current || currentConversationId.current !== id) return;
      if (!response.success) setError(response.message);
      await refresh(id);
    } finally { commandLock.current = false; if (alive.current) setBusy(false); }
  }, [api, capabilities?.features.practice, conversation, refresh]);

  const handlePrepareClone = useCallback(async (targetConversationId: string, turnId: string, sourceRoadmapId: string, defaultTitle: string) => {
    if (!actorId || !targetConversationId || busy || commandLock.current) return;
    commandLock.current = true; setBusy(true); setError('');
    const pendingFlow: CompanionClonePending = {
      kind: 'PENDING', status: 'UNKNOWN', sourceTitle: defaultTitle, sourceRoadmapId, commandId: turnId, lookupOnly: true,
    };
    const lookupKey = `${targetConversationId}:${turnId}`;
    proposalChecks.current.add(lookupKey);
    clonePreviewRequestsInFlight.current.add(lookupKey);
    saveCloneFlow(targetConversationId, turnId, pendingFlow);
    let rejectedBeforeEffectCode: number | null = null;
    try {
      const res = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
        method: 'POST', body: JSON.stringify({ mode: 'CLONE', sourceRoadmapId, originatingTurnId: turnId }),
      }, actorId);
      if (!alive.current) { if (!res.success) rejectedBeforeEffectCode = res.code; return; }
      const preview = res.data;
      if (res.success && preview?.mode === 'CLONE' && preview.sourceRoadmapId === sourceRoadmapId
        && typeof preview.sourceFingerprint === 'string' && preview.sourceFingerprint && preview.proposalId) {
        saveCloneFlow(targetConversationId, turnId, {
          kind: 'PENDING', status: 'READY', sourceTitle: preview.title || defaultTitle,
          itemCount: preview.document.placements.length, groupCount: preview.document.groups.length,
          command: {
            commandId: turnId, title: preview.title || defaultTitle, mode: 'CLONE',
            sourceRoadmapId: preview.sourceRoadmapId, sourceFingerprint: preview.sourceFingerprint,
            proposalId: preview.proposalId, selectedChoices: preview.initialSelectedChoices,
          },
        });
      } else {
        if (!res.success) rejectedBeforeEffectCode = res.code;
        setError('Không thể xác minh bản xem trước lộ trình. Hãy thử tải lại rồi chuẩn bị lại.');
      }
    } catch {
      setError('Không thể tải bản xem trước lộ trình. Hãy thử lại sau.');
    } finally {
      clonePreviewRequestsInFlight.current.delete(lookupKey);
      if (rejectedBeforeEffectCode !== null) {
        let latestFlow: CompanionCloneFlow | undefined = cloneFlowsRef.current[turnId];
        if (currentConversationId.current !== targetConversationId || !alive.current) {
          try { latestFlow = readCompanionCloneFlows(sessionStorage.getItem(cloneStorageKey(targetConversationId)))[turnId]; } catch { latestFlow = undefined; }
        }
        const markerMatches = latestFlow?.kind === 'PENDING' && latestFlow.status === 'UNKNOWN'
          && latestFlow.lookupOnly === true && latestFlow.commandId === turnId
          && latestFlow.sourceRoadmapId === sourceRoadmapId && !latestFlow.command && !latestFlow.proposalId;
        if (canClearClonePreviewMarker(rejectedBeforeEffectCode, markerMatches, clonePreviewRequestsInFlight.current.has(lookupKey))) {
          if (alive.current) saveCloneFlow(targetConversationId, turnId, null);
        }
      }
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  }, [actorId, busy, cloneStorageKey, saveCloneFlow]);

  const handleConfirmClone = useCallback(async (targetConversationId: string, turnId: string, flow: Extract<CompanionCloneFlow, { kind: 'PENDING' }>) => {
    const command = flow.command;
    const proposalId = flow.proposalId ?? command?.proposalId;
    if (!actorId || flow.status !== 'READY' || !command || !proposalId || flow.lookupOnly || busy || commandLock.current || currentConversationId.current !== targetConversationId) return;
    commandLock.current = true; setBusy(true); setError('');
    const pendingFlow: CompanionClonePending = {
      ...flow, status: 'UNKNOWN', proposalId, lookupOnly: false,
      command: { ...command, proposalId, title: command.title.trim() },
    };
    saveCloneFlow(targetConversationId, turnId, pendingFlow);
    let nativeAttempted = false;
    try {
      const lookup = await lookupCloneProposal(turnId, pendingFlow);
      const status = lookup.kind === 'FOUND' ? lookup.proposal : null;
      if (!status) { setError(companionCloneCopy.proposalUnknown); return; }
      if (status.status !== 'READY' || Date.parse(status.expiresAt) <= Date.now()
        || !canRestoreCloneProposalCommand({ ...pendingFlow, lookupOnly: true }, status, turnId)) {
        await applyCloneProposalView(targetConversationId, turnId, pendingFlow, status);
        if (status.status !== 'CANCELLED' && status.status !== 'EXPIRED') setError(companionCloneCopy.proposalUnknown);
        return;
      }
      const submittedFlow: CompanionClonePending = { ...pendingFlow, lookupOnly: true };
      saveCloneFlow(targetConversationId, turnId, submittedFlow);
      nativeAttempted = true;
      const result = await personalApi<unknown>('/api/my-roadmaps', { method: 'POST', body: JSON.stringify(submittedFlow.command) }, actorId);
      if (!alive.current || currentConversationId.current !== targetConversationId) return;
      if (!result.success) {
        const failure = classifyCloneFailure(result);
        if (failure.kind === 'TITLE_CONFLICT') {
          saveCloneFlow(targetConversationId, turnId, {
            ...pendingFlow, status: 'READY', lookupOnly: false, titleConflict: true,
            command: { ...submittedFlow.command!, title: failure.suggestedTitle },
          });
          setError(companionCloneCopy.titleConflict);
          return;
        }
      }
      const afterSubmit = await lookupCloneProposal(turnId, submittedFlow);
      if (afterSubmit.kind === 'FOUND') await applyCloneProposalView(targetConversationId, turnId, submittedFlow, afterSubmit.proposal);
      if (cloneFlowsRef.current[turnId]?.kind === 'RECEIPT') setError('');
      else setError(companionCloneCopy.resultUnknown);
    } catch {
      if (nativeAttempted) saveCloneFlow(targetConversationId, turnId, { ...pendingFlow, status: 'UNKNOWN', lookupOnly: true });
      setError(companionCloneCopy.resultUnknown);
    } finally { commandLock.current = false; if (alive.current) setBusy(false); }
  }, [actorId, applyCloneProposalView, busy, lookupCloneProposal, saveCloneFlow]);

  const handleCancelClone = useCallback(async (targetConversationId: string, _turnId: string, flow: Extract<CompanionCloneFlow, { kind: 'PENDING' }>) => {
    if (flow.status !== 'READY' || !flow.command || !actorId || busy || commandLock.current) return;
    commandLock.current = true; setBusy(true); setError('');
    try {
      const cancelled = await revokeCompanionClones(targetConversationId);
      if (!cancelled.ok) setError(companionCloneCopy.cancelUnknown);
    } catch { setError(companionCloneCopy.cancelUnknown); }
    finally { commandLock.current = false; if (alive.current) setBusy(false); }
  }, [actorId, busy, revokeCompanionClones]);

  const handleCheckClone = useCallback(async (targetConversationId: string, turnId: string, flow: CompanionClonePending) => {
    if (!actorId || !targetConversationId || busy || commandLock.current || currentConversationId.current !== targetConversationId) return;
    commandLock.current = true; setBusy(true);
    try {
      const lookupOnlyFlow = markCloneLookupOnly(flow);
      saveCloneFlow(targetConversationId, turnId, lookupOnlyFlow);
      const lookup = await lookupCloneProposal(turnId, lookupOnlyFlow);
      if (!alive.current || currentConversationId.current !== targetConversationId || cloneFlowsRef.current[turnId] !== lookupOnlyFlow) return;
      if (lookup.kind === 'FOUND') await applyCloneProposalView(targetConversationId, turnId, lookupOnlyFlow, lookup.proposal);
    } catch {
      if (alive.current && currentConversationId.current === targetConversationId) saveCloneFlow(targetConversationId, turnId, markCloneLookupOnly(flow));
    } finally { commandLock.current = false; if (alive.current) setBusy(false); }
  }, [actorId, applyCloneProposalView, busy, lookupCloneProposal, saveCloneFlow]);

  const handleSelectComposedClone = useCallback(async (turn: CompanionTurnView, sourceRoadmapId: string) => {
    const targetConversation = conversation;
    const targetConversationId = targetConversation?.conversationId ?? '';
    const requestKey = `${targetConversationId}:${turn.turnId}`;
    if (!actorId || !targetConversation || !targetConversationId || currentConversationId.current !== targetConversationId
      || busy || actionPending || activeTurnPending || hasPending || commandLock.current
      || composedSelectionRequestsInFlight.current.has(requestKey)) return;
    const generation = conversationGeneration.current;
    const stillCurrent = () => alive.current && conversationGeneration.current === generation && currentConversationId.current === targetConversationId;
    const candidate = companionComposedCloneCandidates(turn, targetConversationId).find(item => item.id === sourceRoadmapId);
    if (!candidate) {
      setError('Danh sách lộ trình đã thay đổi. Đang tải lại để bạn chọn từ kết quả mới nhất.');
      void refresh(targetConversationId, true);
      return;
    }
    const storageKeyForRequest = composedSelectionStorageKey(targetConversationId, turn.turnId);
    let request = readPendingComposedSelection(storageKeyForRequest);
    if (request && (request.operation !== 'CLONE' || request.selection.originTurnId !== turn.turnId
      || request.selection.ref.kind !== 'PUBLIC_ROADMAP' || request.selection.ref.id !== sourceRoadmapId)) {
      setError('Lựa chọn trước chưa được xác minh. Hãy thử lại đúng lộ trình đã chọn trước khi chọn lộ trình khác.');
      void refresh(targetConversationId, true);
      return;
    }
    if (!request) {
      request = companionComposedActionSelectionRequest(targetConversation, turn, sourceRoadmapId, newPersonalCommandId(), 'CLONE');
      if (!request) { setError('Lựa chọn lộ trình đã cũ. Đang tải lại kết quả mới nhất.'); void refresh(targetConversationId, true); return; }
      if (!persistPendingComposedSelection(storageKeyForRequest, request)) { setError('Chưa thể giữ trạng thái lựa chọn an toàn.'); return; }
    }
    composedSelectionRequestsInFlight.current.add(requestKey);
    commandLock.current = true; setBusy(true); setError('');
    let preview: { sourceRoadmapId: string; sourceTitle: string } | null = null;
    try {
      const result = await api<unknown>(`/conversations/${targetConversationId}/actions/roadmap`, { method: 'POST', body: JSON.stringify(request) });
      if (!stillCurrent()) return;
      if (!result.success) {
        setError(Number(result.code) === 409 ? 'Danh sách lộ trình vừa thay đổi. Đang kiểm tra trạng thái.' : 'Chưa xác minh được lựa chọn.');
        void refresh(targetConversationId, true);
        return;
      }
      const parsed = selectComposedActionResultV1Schema.safeParse(result.data);
      const selected = parsed.success ? parsed.data.action : null;
      if (!parsed.success || selected?.lane !== 'NATIVE_CLONE' || selected.sourceRoadmapId !== sourceRoadmapId) {
        setError('Chưa xác minh được trạng thái lựa chọn.');
        void refresh(targetConversationId, true);
        return;
      }
      try { sessionStorage.removeItem(storageKeyForRequest); } catch {}
      preview = { sourceRoadmapId: selected.sourceRoadmapId, sourceTitle: candidate.title };
    } catch {
      if (stillCurrent()) { setError('Chưa xác minh được lựa chọn. Hệ thống giữ nguyên yêu cầu.'); void refresh(targetConversationId, true); }
    } finally {
      composedSelectionRequestsInFlight.current.delete(requestKey);
      commandLock.current = false;
      if (!preview && alive.current) setBusy(false);
    }
    if (preview && stillCurrent()) {
      await refresh(targetConversationId, true);
      if (stillCurrent()) {
        await handlePrepareClone(targetConversationId, turn.turnId, preview.sourceRoadmapId, preview.sourceTitle);
        if (stillCurrent()) await refresh(targetConversationId, true);
      } else if (alive.current) setBusy(false);
    } else if (preview && alive.current) setBusy(false);
  }, [actionPending, activeTurnPending, actorId, api, busy, composedSelectionStorageKey, conversation, handlePrepareClone, hasPending, refresh]);

  const loadComposedAppendTargets = useCallback(async (page = 1, append = false) => {
    if (!actorId || composedAppendPlansLoading || !currentConversationId.current) return;
    const actorConvId = currentConversationId.current;
    const generation = conversationGeneration.current;
    setComposedAppendPlansLoading(true); setComposedAppendPlansError('');
    try {
      const result = await api<PersonalRoadmapListResult>(`/api/my-roadmaps?status=ACTIVE&page=${page}&pageSize=50`);
      if (!alive.current || generation !== conversationGeneration.current || currentConversationId.current !== actorConvId) return;
      if (!result.success || !result.data || !Array.isArray(result.data.entries)) {
        setComposedAppendPlansError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
        return;
      }
      const activeEntries = result.data.entries.filter(entry => entry.status === 'ACTIVE');
      setComposedAppendPlans(current => ({
        ...result.data!,
        entries: append ? [...(current?.entries ?? []), ...activeEntries.filter(entry => !current?.entries.some(item => item.id === entry.id))] : activeEntries,
      }));
    } catch {
      if (alive.current && currentConversationId.current === actorConvId) setComposedAppendPlansError('Không tải được danh sách My Roadmap.');
    } finally {
      if (alive.current && currentConversationId.current === actorConvId) setComposedAppendPlansLoading(false);
    }
  }, [actorId, api, composedAppendPlansLoading]);

  const handleSelectComposedOperatorAction = useCallback(async (consentAccepted: boolean) => {
    const selection = composedOperatorSelection;
    const targetConversation = conversation;
    if (!selection || !actorId || !targetConversation || targetConversation.conversationId !== conversationId
      || currentConversationId.current !== conversationId || !operatorCapabilities?.enabled
      || !operatorCapabilities.termsVersion || !operatorCapabilities.profileVersion
      || !consentAccepted || busy || actionPending || activeTurnPending || hasPending || commandLock.current) return;
    const turn = targetConversation.turns.find(item => item.turnId === selection.turnId);
    const candidate = turn && companionComposedCloneCandidates(turn, conversationId).find(item => item.id === selection.candidateId);
    if (!turn || !candidate || selection.operation === 'APPEND' && candidate.kind !== 'SKILL_BASED') {
      setError('Danh sách lộ trình đã thay đổi. Hãy tải lại hội thoại rồi chọn lại kết quả.');
      setRoadmapDialogOpen(false);
      void refresh(conversationId, true);
      return;
    }
    const storageKeyForRequest = composedSelectionStorageKey(conversationId, selection.turnId);
    let request = readPendingComposedSelection(storageKeyForRequest);
    const opConsent = { termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true as const };
    commandLock.current = true; setBusy(true); setError('');
    try {
      if (!request) {
        let destination: SelectComposedActionV1['destination'];
        if (selection.operation === 'APPEND') {
          if (!composedAppendPlanId) { setComposedAppendPlansError('Hãy chọn My Roadmap cần cập nhật.'); return; }
          const target = await api<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(composedAppendPlanId)}`);
          if (!target.success || !target.data || target.data.id !== composedAppendPlanId || target.data.status !== 'ACTIVE') {
            setComposedAppendPlansError('My Roadmap đã thay đổi hoặc không còn khả dụng.');
            void loadComposedAppendTargets();
            return;
          }
          destination = { kind: 'APPEND', planId: target.data.id, expectedRevision: target.data.revision };
        }
        request = companionComposedActionSelectionRequest(targetConversation, turn, selection.candidateId,
          newPersonalCommandId(), selection.operation, opConsent, destination);
        if (!request || !persistPendingComposedSelection(storageKeyForRequest, request)) {
          setError('Không thể giữ trạng thái lựa chọn an toàn.');
          return;
        }
      }
      const result = await api<unknown>(`/conversations/${conversationId}/actions/roadmap`, { method: 'POST', body: JSON.stringify(request) });
      const parsed = selectComposedActionResultV1Schema.safeParse(result.data);
      const prepared = parsed.success && parsed.data.action.lane === 'OPERATOR' ? parsed.data.action.prepared : null;
      if (!result.success || !prepared || !isOperatorTaskId(prepared.taskId)) {
        setError('Chưa xác minh được đề xuất. Hãy tải lại trạng thái.');
        void refresh(conversationId, true);
        return;
      }
      try { sessionStorage.removeItem(storageKeyForRequest); } catch {}
      setRoadmapDialogOpen(false);
      setComposedOperatorSelection(null);
      onNavigateToTask(prepared.taskId);
    } finally { commandLock.current = false; if (alive.current) setBusy(false); }
  }, [
    actionPending, activeTurnPending, actorId, api, busy, composedAppendPlanId, composedOperatorSelection,
    composedSelectionStorageKey, conversation, conversationId, hasPending, loadComposedAppendTargets,
    onNavigateToTask, operatorCapabilities, refresh,
  ]);

  const handlePrepareAppend = useCallback(async (consentAccepted: boolean) => {
    const currentAction = companionRoadmapAction;
    if (!actorId || !currentAction || currentAction.decision.destination.kind !== 'APPEND'
      || !operatorCapabilities?.enabled || !operatorCapabilities.termsVersion || !operatorCapabilities.profileVersion
      || !consentAccepted || busy || activeTurnPending || hasPending || commandLock.current) return;
    const { roadmapId, skillRoadmapId } = currentAction.decision.destination;
    if (currentAction.decision.unifiedTurnId) {
      const expectedRevision = currentAction.decision.expectedRevision;
      if (!expectedRevision) { setError('Đề xuất đã thay đổi. Hãy tạo lại từ hội thoại.'); return; }
      await prepareRoadmapInConversation({ goalText: `Thêm Skill vào My Roadmap`,
        unifiedTurnId: currentAction.decision.unifiedTurnId,
        append: { planId: roadmapId, expectedRevision, skillRoadmapId }, operatorConsentAccepted: consentAccepted });
      return;
    }
    const skill = catalog?.dataset.roadmaps.find(roadmap => roadmap.id === skillRoadmapId && roadmap.kind === 'SKILL_BASED'
      && (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED'));
    if (!skill) { setError('Skill công khai không còn khả dụng.'); return; }
    if (pendingAppendTask.current && pendingAppendTask.current.turnId !== currentAction.turnId) {
      setError('Yêu cầu trước chưa được xác nhận.');
      return;
    }
    commandLock.current = true; setBusy(true); setError(''); setRoadmapDialogOpen(false); setActionPending(true);
    try {
      let pendingAppend = pendingAppendTask.current;
      if (!pendingAppend) {
        const target = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(roadmapId)}`, undefined, actorId);
        if (!alive.current) return;
        if (!target.success || !target.data || target.data.id !== roadmapId || target.data.status !== 'ACTIVE') {
          setActionPending(false); setCompanionRoadmapAction(null);
          setError('My Roadmap đã thay đổi hoặc không còn khả dụng.');
          return;
        }
        const body: StartOperatorTaskInput = {
          requestId: newPersonalCommandId(),
          kind: 'GOAL_TO_SKILLS',
          goal: `Thêm ${skill.title} vào My Roadmap`,
          consent: { accepted: true, profileVersion: operatorCapabilities.profileVersion, termsVersion: operatorCapabilities.termsVersion },
          append: { planId: target.data.id, expectedRevision: target.data.revision, skillRoadmapId },
        };
        pendingAppend = { turnId: currentAction.turnId, body };
        pendingAppendTask.current = pendingAppend;
      }
      const result = await personalApi<OperatorTaskView>('/api/learning-operator/tasks', { method: 'POST', body: JSON.stringify(pendingAppend.body) }, actorId);
      if (!alive.current) return;
      if (result.success && result.data && isOperatorTaskId(result.data.taskId)) {
        pendingAppendTask.current = null;
        setActionPending(false);
        setCompanionRoadmapAction(null);
        onNavigateToTask(result.data.taskId);
        return;
      }
      if (result.code >= 400 && result.code < 500) { pendingAppendTask.current = null; setActionPending(false); }
      setRoadmapDialogOpen(true);
      setError(operatorCommandRejectionMessage(result.code, result.data) ?? 'Chưa xác định được kết quả chuẩn bị.');
    } catch {
      setRoadmapDialogOpen(true);
      setError('Chưa xác định được kết quả chuẩn bị.');
    } finally { commandLock.current = false; if (alive.current) setBusy(false); }
  }, [activeTurnPending, actorId, busy, catalog, companionRoadmapAction, hasPending, onNavigateToTask, operatorCapabilities, prepareRoadmapInConversation]);

  // Active turn poll
  useEffect(() => {
    if (!conversationId || !actorId || !activeTurnId) return;
    let cancelled = false;
    let polling = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const schedule = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void poll(), delay);
    };
    const poll = async () => {
      if (cancelled || polling) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        schedule(3000);
        return;
      }
      polling = true;
      try {
        const turn = await refreshActiveTurn(conversationId, activeTurnId);
        if (cancelled) return;
        if (!turn || pendingCompanionTurnStatus(visibleCompanionTurnStatus(turn))) {
          attempts++;
          schedule(Math.min(1000 + attempts * 200, 3000));
        } else {
          await refresh(conversationId);
          void loadHistory();
          if (acceptedTurnId === activeTurnId) rememberAcceptedTurn(null);
        }
      } finally { polling = false; }
    };
    const resume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      clearTimeout(timer);
      void poll();
    };
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [acceptedTurnId, activeTurnId, actorId, conversationId, loadHistory, pollEpoch, refresh, refreshActiveTurn, rememberAcceptedTurn]);

  const runningAgentTurnIds = useMemo(() => {
    if (!conversation?.turns.length) return [] as string[];
    return conversation.turns
      .filter(t => t.agentActivity && (t.agentActivity.overallStatus === 'RUNNING' || t.agentActivity.overallStatus === 'HANDING_OFF'))
      .map(t => t.turnId);
  }, [conversation?.turns]);
  const runningAgentTurnKey = runningAgentTurnIds.join(',');

  // Background Multi-Agent activity poll (in-place turn updates without interrupting user chat)
  useEffect(() => {
    if (!conversationId || !actorId || !runningAgentTurnKey) return;
    const turnIds = runningAgentTurnKey.split(',').filter(Boolean);
    if (!turnIds.length) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const poll = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        timer = setTimeout(poll, 3000);
        return;
      }
      let stillRunning = false;
      for (const turnId of turnIds) {
        const updated = await refreshActiveTurn(conversationId, turnId);
        if (cancelled) return;
        const status = updated?.agentActivity?.overallStatus;
        if (status === 'RUNNING' || status === 'HANDING_OFF') {
          stillRunning = true;
        }
      }
      if (stillRunning) {
        attempts += 1;
        timer = setTimeout(poll, Math.min(2000 + attempts * 250, 5000));
      } else {
        void loadHistory();
      }
    };
    timer = setTimeout(poll, 2000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [actorId, conversationId, loadHistory, refreshActiveTurn, runningAgentTurnKey]);

  // Lost-ACK pending submit lookup
  useEffect(() => {
    if (!actorId || !conversationId || !pendingWorkspaceSubmit || busy) return;
    const controller = new AbortController();
    const editAtLookup = draftEditVersion;
    if (pendingWorkspaceSubmit.kind === 'ROADMAP_ACTION'
      && pendingRoadmapActionEditVersion.current?.requestId !== pendingWorkspaceSubmit.requestId) {
      pendingRoadmapActionEditVersion.current = { requestId: pendingWorkspaceSubmit.requestId, version: editAtLookup };
    }
    const lookup = () => api<CompanionTurnAccepted>(
      `/conversations/${conversationId}/turns?requestId=${encodeURIComponent(pendingWorkspaceSubmit.requestId)}`,
      { signal: controller.signal },
    );
    const lookupResult = pendingWorkspaceSubmit.kind === 'ROADMAP_ACTION'
      ? inspectPendingRoadmapAction({ conversationId, requestId: pendingWorkspaceSubmit.requestId, lookup,
        readTurn: turnId => refreshActiveTurn(conversationId, turnId), signal: controller.signal })
        .then(resolution => ({ kind: 'ROADMAP_ACTION' as const, resolution }))
      : boundedPendingTurnLookup(lookup, controller.signal).then(result => ({ kind: 'TURN' as const, result }));
    void lookupResult.then(async outcome => {
      if (controller.signal.aborted || !alive.current) return;
      if (outcome.kind === 'ROADMAP_ACTION') {
        if (currentConversationId.current !== conversationId) return;
        if (outcome.resolution.kind === 'ACCEPTED') {
          const turn = outcome.resolution.turn;
          rememberAcceptedTurn(turn.turnId);
          pendingAction.current = null;
          setHasPending(false);
          setActionPending(false);
          await saveWorkspaceDraft({ mode: 'COMPANION', text: workspaceContent.text, conversationId,
            ...(workspaceContent.contextRefs ? { contextRefs: workspaceContent.contextRefs } : {}) },
          false, pendingWorkspaceSubmit.requestId);
          await refresh(conversationId);
          return;
        }
        if (outcome.resolution.kind === 'RECOVERABLE') {
          setHasPending(false);
          return;
        }
        if (outcome.resolution.kind === 'CANCELLED') return;
        if (outcome.resolution.kind === 'UNREFRESHABLE_ACCEPTED') {
          setError('Y\u00EAu c\u1EA7u \u0111\u00E3 ghi nh\u1EADn nh\u01B0ng tr\u1EA1ng th\u00E1i ch\u01B0a t\u1EA3i \u0111\u01B0\u1EE3c. H\u00E3y ki\u1EC3m tra l\u1EA1i sau.');
          return;
        }
        setError('Chưa xác định được kết quả chuẩn bị lộ trình. Hãy tải lại hội thoại để kiểm tra yêu cầu đã gửi.');
        return;
      }
      if (currentConversationId.current !== conversationId) return;
      const result = outcome.result;
      const accepted = companionTurnAcceptedSchema.safeParse(result.data);
      if (result.success && accepted.success && accepted.data.conversationId === conversationId) {
        rememberAcceptedTurn(accepted.data.turnId);
        pending.current = null;
        setHasPending(false);
        const cleared = await clearWorkspaceDraft(editAtLookup, pendingWorkspaceSubmit.requestId);
        if (!cleared) {
          await saveWorkspaceDraft({
            mode: 'COMPANION',
            text: workspaceContent.text,
            ...(workspaceContent.conversationId ? { conversationId: workspaceContent.conversationId } : {}),
            ...(workspaceContent.contextRefs ? { contextRefs: workspaceContent.contextRefs } : {}),
          });
        }
        return;
      }
      if (result.code === 404) {
        pending.current = null;
        setHasPending(false);
        await saveWorkspaceDraft({
          mode: 'COMPANION',
          text: workspaceContent.text,
          ...(workspaceContent.conversationId ? { conversationId: workspaceContent.conversationId } : {}),
          ...(workspaceContent.contextRefs ? { contextRefs: workspaceContent.contextRefs } : {}),
        });
        setError('Chưa tìm thấy câu hỏi đã gửi. Bản nháp vẫn được giữ để bạn gửi lại.');
        return;
      }
      setError('Chưa kiểm tra được câu hỏi đã gửi.');
    });
    return () => controller.abort();
  }, [actorId, api, busy, clearWorkspaceDraft, conversationId, draftEditVersion, pendingWorkspaceSubmit, pollEpoch, refresh,
    refreshActiveTurn, rememberAcceptedTurn, saveWorkspaceDraft, workspaceContent]);

  // Image turn replay on reload
  useEffect(() => {
    const replayBody = pending.current;
    if (!pendingImageReplay || !conversationId || !actorId || !replayBody?.imageRefs?.length || !replayBody.imageConsent) return;
    let cancelled = false;
    commandLock.current = true; setBusy(true); setImageTurnDispatching(true);
    const replay = async () => {
      try {
        const current = await refresh(conversationId);
        if (cancelled || !alive.current) return;
        if (!current) { setHasPending(true); setError('Không khôi phục được hội thoại để xác nhận lần gửi ảnh trước.'); return; }
        if (current.status !== 'ACTIVE') {
          pending.current = null; setHasPending(false); clearPendingImageHint(conversationId);
          setError('Hội thoại không còn hoạt động.'); return;
        }
        const result = await api<CompanionTurnAccepted>(`/conversations/${conversationId}/turns`, {
          method: 'POST', body: JSON.stringify(replayBody),
        });
        if (cancelled || !alive.current) return;
        const accepted = companionTurnAcceptedSchema.safeParse(result.data);
        if (result.success && accepted.success) {
          rememberAcceptedTurn(accepted.data.turnId);
          pending.current = null; setHasPending(false); setDraft('');
          await refresh(conversationId);
          void loadHistory();
          return;
        }
        const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
        if (!isRetryableImageTurnResponse(result.code, reason) && ([400, 403].includes(result.code)
          || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_DISABLED', 'POLICY_NOT_APPROVED', 'STALE_TASK'].includes(reason))) {
          pending.current = null; setHasPending(false); clearPendingImageHint(conversationId);
        } else setHasPending(true);
        setError(result.message || 'Chưa xác định được kết quả khôi phục ảnh.');
      } catch {
        if (!cancelled && alive.current) { setHasPending(true); setError('Chưa xác nhận được kết quả lần gửi ảnh trước.'); }
      } finally {
        commandLock.current = false;
        if (!cancelled && alive.current) { setImageTurnDispatching(false); setBusy(false); setPendingImageReplay(false); }
      }
    };
    void replay();
    return () => { cancelled = true; };
  }, [actorId, api, clearPendingImageHint, conversationId, loadHistory, pendingImageReplay, refresh, rememberAcceptedTurn]);

  // Preselect context
  useEffect(() => {
    if (!actorId || !preselect) return;
    let active = true;
    contextSelectionVersion.current += 1;
    const selectionVersion = contextSelectionVersion.current;
    void api<CompanionContextResolution>('/contexts/resolve', { method: 'POST', body: JSON.stringify({ refs: [preselect] }) }).then(result => {
      if (!active || !alive.current || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (parsed?.success && contextResolutionMatchesRefs(parsed.data, [preselect])) {
        setSelectedContexts(parsed.data.contexts);
      } else setError('Ngữ cảnh từ trang trước không còn khả dụng hoặc bạn không có quyền xem.');
    }).catch(() => {
      if (active && alive.current && contextSelectionVersion.current === selectionVersion) setError('Không kiểm tra được ngữ cảnh từ trang trước.');
    });
    return () => { active = false; };
  }, [actorId, api, preselect]);

  const deleteConversation = useCallback(async (targetId: string) => {
    if (!targetId || busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) {
      throw Object.assign(new Error('Đang có yêu cầu hoặc phiên xử lý nền. Hãy chờ hoàn tất trước khi xóa hội thoại.'), { userSafe: true });
    }
    let result;
    try { result = await api(`/conversations/${targetId}`, { method: 'DELETE' }); }
    catch { throw Object.assign(new Error('Không thể kết nối máy chủ để xóa hội thoại. Vui lòng thử lại sau.'), { userSafe: true }); }
    if (!alive.current) return false;
    if (!result.success && result.code !== 404) {
      const msg = result.code === 409
        ? 'Hội thoại đang có tác vụ xử lý chưa hoàn tất. Hãy chờ giây lát hoặc hủy tác vụ rồi thử lại.'
        : result.code === 401 || result.code === 403
          ? 'Bạn không có quyền xóa hội thoại này.'
          : 'Không thể xóa hội thoại lúc này. Vui lòng thử lại sau.';
      throw Object.assign(new Error(msg), { userSafe: true });
    }
    setHistoryList(previous => previous.filter(item => item.id !== targetId));
    if (currentConversationId.current === targetId) resetConversation();
    void loadHistory();
    return true;
  }, [actionPending, activeTurnPending, api, busy, hasPending, hasPendingFeedback, loadHistory, resetConversation]);

  return {
    capabilities,
    usesUnifiedEngine: useUnifiedConsent,
    consentDisclosure: unifiedConsentProfile?.disclosure,
    consentSummary: unifiedConsentProfile?.consentSummary,
    consentDisclosureSections: unifiedConsentProfile?.disclosureSections ?? [],
    newConversationEnabled,
    conversationId,
    conversation,
    historyList,
    historyLoaded,
    historyLoading,
    historyError,
    historyCursor,
    turnCursor,
    turnsLoading,
    draft,
    optimisticTurn,
    setDraft: (value: string) => {
      if (composerDraftActor.current === actorId) composerDraftStorageReady.current = true;
      workspaceDraft.markEdited();
      setDraft(value);
    },
    selectedSkillRoadmapIds,
    setSelectedSkillRoadmapIds,
    selectedContexts,
    selectedFocusSources,
    selectFocusSource: (conversationId: string, kind: UnifiedWorkspaceFocusSourceKind, id: string, label: string) => {
      setSelectedFocusSources((current) => selectUnifiedWorkspaceFocusSource(current, { conversationId, kind, id, label }));
    },
    clearFocusSource: (kind: UnifiedWorkspaceFocusSourceKind, id: string) => {
      setSelectedFocusSources((current) => clearUnifiedWorkspaceFocusSource(current, kind, id));
    },
    setSelectedContexts: (contexts: ResolvedCompanionContext[]) => {
      contextSelectionVersion.current += 1;
      setDraftContextRefsToRestore(undefined);
      persistContextCleared(conversationId, contexts.length === 0);
      workspaceDraft.markEdited();
      setSelectedContexts(contexts);
      if (!contexts.length) setContextEpoch(v => v + 1);
    },
    selectedImage,
    setSelectedImage: (img: SelectedImageDraft | null) => {
      selectedImageRef.current = img;
      setSelectedImage(img);
      setImageConsentVersion('');
    },
    clearSelectedImage,
    imagePolicy,
    imagePolicyVersion,
    imageConsentVersion,
    setImageConsentVersion,
    imageConsentAccepted,
    unavailableImages,
    setUnavailableImages,
    consentAcceptedForConversation,
    roadmapConsentAcceptedForConversation,
    acceptConversationConsent,
    revokeAccountConsent,
    markConversationConsentAccepted: () => setConsentVersion(versions),
    cloneFlows,
    saveCloneFlow,
    busy,
    loading,
    error,
    setError,
    retryCapabilities: () => {
      setCapabilityRetry(v => v + 1);
      setPollEpoch(v => v + 1);
      if (currentConversationId.current && pendingWorkspaceSubmit?.kind !== 'ROADMAP_ACTION') {
        void refresh(currentConversationId.current, true);
      }
    },
    hasPending,
    actionPending,
    pendingActionRecovery,
    imageTurnDispatching,
    activeTurn,
    activeTurnPending,
    actionRead,
    bumpActionRead: () => setActionRead(v => v + 1),
    contextEpoch,
    workspaceDraft,
    workspaceContent,
    workspaceDraftStatus: workspaceContentChanged && workspaceDraft.status === 'saved' ? 'unsaved' as const : workspaceDraft.status,
    pendingWorkspaceSubmit,
    beforeSwitch,
    feedbackTask,
    setFeedbackTask,
    hasPendingFeedback,
    roadmapDialogOpen,
    setRoadmapDialogOpen,
    companionRoadmapAction,
    setCompanionRoadmapAction,
    recoveryAction,
    setRecoveryAction,
    composedOperatorSelection,
    setComposedOperatorSelection,
    composedAppendPlans,
    composedAppendPlanId,
    setComposedAppendPlanId,
    composedAppendPlansLoading,
    composedAppendPlansError,
    loadComposedAppendTargets,
    sendTurn,
    replyToQuestion,
    stopActiveTurn,
    prepareRoadmapInConversation,
    retryPendingRoadmapAction,
    loadHistory,
    loadOlderTurns,
    refreshConversation: (force = true) =>
      currentConversationId.current ? refresh(currentConversationId.current, force) : Promise.resolve(null),
    selectConversation,
    resumeSavedDraft: () => {
      if (!savedCompanionDraft) return;
      if (savedCompanionDraft.conversationId) selectConversation(savedCompanionDraft.conversationId);
      setDraft(savedCompanionDraft.text);
      setRestoringWorkspaceContext(Boolean(savedCompanionDraft.contextRefs?.length));
      setHasPending(Boolean(savedCompanionDraft.pendingSubmit));
    },
    pendingRoadmapConfig,
    setPendingRoadmapConfig,
    isRoadmapMode: conversation?.workflowMode === 'ROADMAP' || Boolean(pendingRoadmapConfig),
    startRoadmapWorkflow: (opts?: {
      goal?: string;
      sourcePreference?: 'SUGGESTED' | 'SELECTED';
      targetDepth?: 'SIMPLE' | 'STANDARD' | 'DETAILED';
      targetPlanId?: string;
    }) => {
      if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return;
      if (conversation?.workflowMode !== 'ROADMAP' && !pendingRoadmapConfig) {
        chatDraftBackup.current = {
          conversationId: currentConversationId.current,
          draft,
          contexts: selectedContexts,
        };
      }
      resetConversation({ syncUrl: true, clearPersistedDraft: false, pushUrl: false });
      setPendingRoadmapConfig({
        workflowMode: 'ROADMAP',
        sourcePreference: opts?.sourcePreference ?? 'SUGGESTED',
        targetDepth: opts?.targetDepth ?? 'STANDARD',
        ...(opts?.targetPlanId ? { targetPlanId: opts.targetPlanId } : {}),
      });
      if (opts?.goal?.trim()) {
        setDraft(opts.goal.trim());
      }
    },
    switchToChatMode: () => {
      if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return;
      if (pendingRoadmapConfig && !conversation) {
        const backup = chatDraftBackup.current;
        chatDraftBackup.current = null;
        setPendingRoadmapConfig(null);
        if (backup) {
          if (backup.conversationId) {
            selectConversation(backup.conversationId, true, false);
            void refresh(backup.conversationId);
          }
          setDraft(backup.draft);
          setSelectedContexts(backup.contexts);
        }
        return;
      }
      if (conversation?.workflowMode === 'ROADMAP') {
        resetConversation({ syncUrl: true, clearPersistedDraft: false, pushUrl: true });
      }
    },
    resetConversation,
    deleteConversation,
    handlePracticeReveal,
    handlePrepareClone,
    handleConfirmClone,
    handleCancelClone,
    handleCheckClone,
    handleSelectComposedClone,
    handleSelectComposedOperatorAction,
    handlePrepareAppend,
    revokeCompanionClones,
    wasTurnSubmittedInSession: (turnId: string) => sessionSubmittedTurnsRef.current.has(turnId),
    hasActiveClone: () => Boolean(conversationId && hasActiveCompanionClone(cloneFlowsRef.current, cloneDecisionTurnIds(conversation))),
  };
}
