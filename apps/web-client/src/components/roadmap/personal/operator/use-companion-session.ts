'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompanionActionDecision,
  CompanionCapabilities,
  CompanionContextRef,
  CompanionContextResolution,
  CompanionConversationList,
  CompanionConversationSummary,
  CompanionConversationView,
  CompanionRoadmapActionAccepted,
  CompanionTurnAccepted,
  CompanionTurnView,
  CreateCompanionTurnRequest,
  OperatorCapabilities,
  OperatorTaskView,
  PersonalRoadmapListResult,
  PersonalRoadmapPreview,
  PersonalRoadmapView,
  ResolvedCompanionContext,
  RoadmapCatalogSnapshot,
  SelectComposedActionV1,
  StartOperatorTaskInput,
} from '@lms/types';
import {
  companionAttachmentViewSchema,
  companionCapabilitiesSchema,
  companionContextResolutionSchema,
  companionConversationViewSchema,
  companionTurnAcceptedSchema,
  companionTurnViewSchema,
  initCompanionAttachmentResponseSchema,
  selectComposedActionResultV1Schema,
} from '@lms/types';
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
import { clearPendingImageTurn, readCompanionSessionHint, serializeCompanionSessionHint, type PendingImageTurn } from './companion-session-hint';
import {
  agentBackupConsent,
  agentConsentVersion,
  isOperatorAuthContextChanged,
  isOperatorTaskId,
  operatorCommandRejectionMessage,
} from './learning-operator-state';
import { isRetryableImageTurnResponse, ownsActiveImageSend, shouldRevokeLateAllocation } from './image-send-lifecycle';
import { canRecoverRoadmapAction } from './agent-workspace-state';
import { useAgentWorkspaceDraft, isDeepLinkWorkspaceDraftDetached, type WorkspaceDraftContent } from './use-agent-workspace-draft';
import {
  cloneDecisionTurnIds,
  companionApiBase,
  companionCloneCopy,
  companionComposedActionSelectionRequest,
  companionComposedCloneCandidates,
  companionRoadmapDecisionForTurn,
  companionTurnReasons,
  latestAcceptedContextRefForRestore,
  parseCompanionClonePreview,
  pendingCompanionTurnStatus,
  persistPendingComposedSelection,
  readPendingComposedSelection,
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

export type ComposedOperatorSelection = {
  turnId: string;
  candidateId: string;
  sourceTitle: string;
  operation: 'CREATE' | 'APPEND';
};

export function useCompanionSession(params: {
  actorId: string | null;
  initialConversationId?: string;
  suppressDraftConversationRestore?: boolean;
  preselect?: CompanionContextRef;
  returnTo?: string;
  catalog?: RoadmapCatalogSnapshot | null;
  operatorCapabilities: OperatorCapabilities | null;
  onSyncUrlConversation: (conversationId: string | null) => void;
  onNavigateToTask: (taskId: string) => void;
}) {
  const {
    actorId,
    initialConversationId,
    suppressDraftConversationRestore = false,
    preselect,
    catalog,
    operatorCapabilities,
    onSyncUrlConversation,
    onNavigateToTask,
  } = params;

  const storageKey = actorId ? `nexedu.companion.conversation:${actorId}` : 'nexedu.companion.conversation';
  const [capabilities, setCapabilities] = useState<CompanionCapabilities | null>(null);
  const [conversationId, setConversationId] = useState(initialConversationId ?? '');
  const [conversation, setConversation] = useState<CompanionConversationView | null>(null);
  const [historyList, setHistoryList] = useState<CompanionConversationSummary[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [historyCursor, setHistoryCursor] = useState<string | undefined>(undefined);
  const [turnCursor, setTurnCursor] = useState<string | undefined>(undefined);
  const [turnsLoading, setTurnsLoading] = useState(false);

  const [draft, setDraft] = useState('');
  const [selectedSkillRoadmapIds, setSelectedSkillRoadmapIds] = useState<string[]>([]);
  const [selectedContext, setSelectedContext] = useState<ResolvedCompanionContext | null>(null);
  const [restoringWorkspaceContext, setRestoringWorkspaceContext] = useState(false);
  const [selectedImage, setSelectedImage] = useState<SelectedImageDraft | null>(null);
  const [unavailableImages, setUnavailableImages] = useState<Set<string>>(() => new Set());
  const [consentVersion, setConsentVersion] = useState('');
  const [imageConsentVersion, setImageConsentVersion] = useState('');

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(actorId));
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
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
    decision: Extract<CompanionActionDecision, { kind: 'PREPARE_ROADMAP' }>;
  } | null>(null);
  const [recoveryAction, setRecoveryAction] = useState<{
    conversationId: string;
    recovery: NonNullable<CompanionTurnView['actionRecovery']>;
  } | null>(null);
  const [feedbackTask, setFeedbackTask] = useState<OperatorTaskView | null>(null);
  const [hasPendingFeedback, setHasPendingFeedback] = useState(false);

  const alive = useRef(true);
  const requests = useRef(new Set<AbortController>());
  const imageUploadController = useRef<AbortController | null>(null);
  const conversationRefreshes = useRef(new Map<string, Promise<CompanionConversationView | null>>());
  const currentConversationId = useRef(initialConversationId ?? '');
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
  const pending = useRef<CreateCompanionTurnRequest | null>(null);
  const pendingAction = useRef<{ conversationId: string; body: Record<string, unknown> } | null>(null);
  const pendingAppendTask = useRef<{ turnId: string; body: StartOperatorTaskInput } | null>(null);
  const pendingFeedback = useRef<{ taskId: string; body: { requestId: string; expectedTaskRevision: number; text: string } } | null>(null);
  const selectedImageRef = useRef<SelectedImageDraft | null>(null);

  const versions = capabilities ? agentConsentVersion(capabilities) : '';
  const imagePolicy = capabilities?.imagePolicy;
  const imagePolicyVersion = imagePolicy ? `${imagePolicy.termsVersion}:${imagePolicy.profileVersion}` : '';
  const imageConsentAccepted = Boolean(imagePolicyVersion && imageConsentVersion === imagePolicyVersion);
  const consentAcceptedForConversation = Boolean(versions && consentVersion === versions);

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
        setSelectedContext(null); setFeedbackTask(null);
        setConversation(null); setConversationId(''); setDraft(''); setCapabilities(null);
        setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
      }
      return result;
    } finally { requests.current.delete(controller); }
  }, [actorId, replaceCloneFlows, storageKey]);

  const suppressDraftRestoreRef = useRef(suppressDraftConversationRestore);
  suppressDraftRestoreRef.current = suppressDraftConversationRestore;

  const restoreWorkspaceDraft = useCallback((content: Extract<WorkspaceDraftContent, { mode: 'COMPANION' }> | null) => {
    const activeTargetId = currentConversationId.current || initialConversationId;
    if (draftEditVersionRef.current > 0) return;
    if (suppressDraftRestoreRef.current && !activeTargetId) {
      setRestoringWorkspaceContext(false);
      return;
    }
    if (activeTargetId && content && content.conversationId !== activeTargetId) {
      setRestoringWorkspaceContext(false);
      return;
    }
    setDraft(content?.text ?? '');
    setRestoringWorkspaceContext(Boolean(content?.contextRefs?.length));
    if (content?.conversationId && !initialConversationId && !currentConversationId.current && !suppressDraftRestoreRef.current) {
      currentConversationId.current = content.conversationId;
      setConversationId(content.conversationId);
    }
    setHasPending(Boolean(content?.pendingSubmit?.requestId));
  }, [initialConversationId]);

  const workspaceDraft = useAgentWorkspaceDraft('COMPANION', actorId, restoreWorkspaceDraft);
  const { save: saveWorkspaceDraft, clear: clearWorkspaceDraft, editVersion: draftEditVersion, status: workspaceDraftStatus } = workspaceDraft;
  const [editBaseline, setEditBaseline] = useState(0);
  const draftEditVersionRef = useRef(0);
  draftEditVersionRef.current = draftEditVersion;

  const workspaceContextRef = selectedContext && ['PUBLIC_ROADMAP', 'SKILL_ROADMAP'].includes(selectedContext.ref.kind)
    ? selectedContext.ref : restoringWorkspaceContext && workspaceDraft.view?.content?.mode === 'COMPANION'
      ? workspaceDraft.view.content.contextRefs?.[0] : undefined;
  const pendingWorkspaceSubmit = workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content.pendingSubmit : undefined;
  const workspaceContent = useMemo<Extract<WorkspaceDraftContent, { mode: 'COMPANION' }>>(() => ({
    mode: 'COMPANION',
    text: draft,
    ...(conversationId ? { conversationId } : {}),
    ...(workspaceContextRef ? { contextRefs: [workspaceContextRef] } : {}),
    ...(pendingWorkspaceSubmit ? { pendingSubmit: pendingWorkspaceSubmit } : {}),
  }), [draft, conversationId, workspaceContextRef, pendingWorkspaceSubmit]);
  const savedCompanionDraft = workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content : undefined;
  const deepLinkDraftDetached = isDeepLinkWorkspaceDraftDetached({
    loaded: workspaceDraft.loaded,
    targetId: conversationId || initialConversationId || '',
    draftTargetId: savedCompanionDraft?.conversationId,
    hasSavedDraft: Boolean(savedCompanionDraft),
    hasLocalEdit: draftEditVersion > editBaseline,
  });
  const workspaceContentChanged = !deepLinkDraftDetached && Boolean(workspaceDraft.loaded)
    && JSON.stringify(workspaceContent) !== JSON.stringify(workspaceDraft.view?.content ?? null)
    && (Boolean(workspaceContent.text) || Boolean(workspaceContent.conversationId) || Boolean(workspaceContent.contextRefs?.length));

  const beforeSwitch = useCallback(async () => {
    if (!workspaceContentChanged) return true;
    const saved = await saveWorkspaceDraft(workspaceContent);
    if (!saved) setError('Chưa lưu được bản nháp. Hãy giải quyết trạng thái lưu trước khi chuyển.');
    return saved;
  }, [workspaceContentChanged, workspaceContent, saveWorkspaceDraft]);

  useEffect(() => {
    if (!workspaceContentChanged || ['conflict', 'saving', 'error'].includes(workspaceDraftStatus)) return;
    const timer = setTimeout(() => { void saveWorkspaceDraft(workspaceContent); }, 500);
    return () => clearTimeout(timer);
  }, [workspaceContentChanged, workspaceContent, workspaceDraftStatus, saveWorkspaceDraft]);

  useEffect(() => {
    const refs = workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content.contextRefs : undefined;
    if (!restoringWorkspaceContext || !refs?.length || selectedContext) return;
    const selectionVersion = contextSelectionVersion.current;
    void api<CompanionContextResolution>('/contexts/resolve', { method: 'POST', body: JSON.stringify({ refs }) }).then(result => {
      if (!alive.current || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (parsed?.success && parsed.data.contexts.length === refs.length && !parsed.data.rejected.length) {
        setSelectedContext(parsed.data.contexts[0]!);
      } else {
        setError('Ngữ cảnh đã lưu không còn khả dụng. Hãy chọn lại nguồn công khai nếu cần.');
        void saveWorkspaceDraft({
          mode: 'COMPANION',
          text: workspaceContent.text,
          ...(workspaceContent.conversationId ? { conversationId: workspaceContent.conversationId } : {}),
        });
      }
      setRestoringWorkspaceContext(false);
    }).catch(() => {
      if (alive.current && contextSelectionVersion.current === selectionVersion) {
        setRestoringWorkspaceContext(false);
        setError('Chưa xác minh được ngữ cảnh đã lưu. Hãy chọn lại nguồn công khai trước khi gửi.');
      }
    });
  }, [api, restoringWorkspaceContext, selectedContext, workspaceDraft.view, saveWorkspaceDraft, workspaceContent]);

  const restoreContextFromConversation = useCallback(async (view: CompanionConversationView) => {
    if (!actorId || preselect) return;
    const latest = view.turns[view.turns.length - 1];
    const ref = latestAcceptedContextRefForRestore(view.turns);
    if (!latest || !ref) return;
    try {
      if (sessionStorage.getItem(`${storageKey}:context-cleared:${view.conversationId}`) === '1') return;
    } catch { /* Non-fatal storage check. */ }
    const key = `${view.conversationId}:${latest.turnId}`;
    if (contextRestoreAttempts.current.has(key)) return;
    contextRestoreAttempts.current.add(key);
    const selectionVersion = contextSelectionVersion.current;
    try {
      const result = await api<CompanionContextResolution>('/contexts/resolve', { method: 'POST', body: JSON.stringify({ refs: [ref] }) });
      if (!alive.current || currentConversationId.current !== view.conversationId || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (!parsed?.success || parsed.data.contexts.length !== 1 || parsed.data.rejected.length) {
        setError('Ngữ cảnh trước chưa được xác minh. Hãy chọn lại nguồn nếu muốn tiếp tục.');
        return;
      }
      setSelectedContext(parsed.data.contexts[0]!);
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
    if (!cursor) setHistoryLoaded(false);
    setHistoryLoading(true);
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}&limit=20` : '?limit=20';
      const res = await api<CompanionConversationList>(`/conversations${query}`);
      if (!alive.current) return;
      const data = res.data;
      if (res.success && data) {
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
      return;
    }
    let current = true;
    let loadingCapabilities = false;
    const capabilityError = 'Không tải được trạng thái trợ lý. Vui lòng thử lại.';
    const fetchCaps = async () => {
      if (loadingCapabilities) return;
      loadingCapabilities = true;
      try {
        const result = await api<unknown>('/capabilities', { signal: AbortSignal.timeout(15_000) });
        if (!current || !alive.current) return;
        const parsed = companionCapabilitiesSchema.safeParse(result.data);
        if (result.success && parsed.success) {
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
    setLoading(true);
    void fetchCaps();
    void loadHistory();
    if (alive.current) {
      let stored: ReturnType<typeof readCompanionSessionHint> = null;
      try { stored = readCompanionSessionHint(sessionStorage.getItem(storageKey)); } catch { /* Optional hint. */ }
      if (suppressDraftRestoreRef.current && !initialConversationId) {
        try { sessionStorage.removeItem(storageKey); } catch { /* Optional hint. */ }
      } else if (stored && !initialConversationId && !currentConversationId.current) {
        currentConversationId.current = stored.conversationId;
        setConversationId(stored.conversationId);
      } else if (initialConversationId && stored && stored.conversationId !== initialConversationId) {
        try {
          sessionStorage.setItem(storageKey, serializeCompanionSessionHint({ conversationId: initialConversationId }));
        } catch { /* Optional hint. */ }
      }
      const targetConversationId = initialConversationId ?? currentConversationId.current;
      if (targetConversationId) loadCloneFlows(targetConversationId);
      if (stored?.conversationId === targetConversationId && stored.acceptedTurnId) setAcceptedTurnId(stored.acceptedTurnId);
      if (stored?.conversationId === targetConversationId && stored.pendingImageTurn) {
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
  }, [actorId, api, initialConversationId, storageKey, retry, loadHistory, loadCloneFlows]);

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

  const selectConversation = useCallback((id: string, resetTarget = true) => {
    const turnId = currentConversationId.current === id ? acceptedTurnId : null;
    if (resetTarget && currentConversationId.current !== id) {
      conversationGeneration.current += 1;
      clearSelectedImage();
      contextSelectionVersion.current += 1;
      setEditBaseline(draftEditVersionRef.current);
      setFeedbackTask(null);
      setError('');
      setDraft('');
      setSelectedContext(null);
      setRestoringWorkspaceContext(false);
      setContextEpoch(value => value + 1);
      setConversation(null);
      setTurnCursor(undefined);
      setTurnsLoading(false);
      turnPaginationConversation.current = id;
      pending.current = null;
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
    }
    if (currentConversationId.current !== id) loadCloneFlows(id);
    currentConversationId.current = id;
    setConversationId(id);
    onSyncUrlConversation(id);
    try {
      const existingHint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      const pendingImg = existingHint?.conversationId === id ? existingHint.pendingImageTurn : undefined;
      sessionStorage.setItem(storageKey, serializeCompanionSessionHint({
        conversationId: id,
        ...(turnId ? { acceptedTurnId: turnId } : {}),
        ...(pendingImg ? { pendingImageTurn: pendingImg } : {}),
      }));
    } catch { /* Best-effort session hint. */ }
  }, [acceptedTurnId, clearSelectedImage, loadCloneFlows, onSyncUrlConversation, storageKey]);

  const resetConversation = useCallback((options?: { syncUrl?: boolean; clearPersistedDraft?: boolean }) => {
    if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return;
    conversationGeneration.current += 1;
    clearSelectedImage();
    setConversation(null);
    setConversationId('');
    setConsentVersion('');
    setError('');
    setDraft('');
    setHasPending(false);
    setTurnsLoading(false);
    setTurnCursor(undefined);
    setRestoringWorkspaceContext(false);
    setEditBaseline(draftEditVersionRef.current);
    setComposedOperatorSelection(null);
    setComposedAppendPlans(null);
    setComposedAppendPlanId('');
    setComposedAppendPlansLoading(false);
    setComposedAppendPlansError('');
    contextSelectionVersion.current += 1;
    setFeedbackTask(null);
    setSelectedContext(null);
    setContextEpoch(value => value + 1);
    creationId.current = '';
    pending.current = null;
    setPendingImageReplay(false);
    setAcceptedTurnId(null);
    currentConversationId.current = '';
    replaceCloneFlows({});
    turnPaginationConversation.current = '';
    try { sessionStorage.removeItem(storageKey); } catch { /* Best effort. */ }
    if (options?.clearPersistedDraft !== false) {
      void clearWorkspaceDraft(null);
    }
    if (options?.syncUrl !== false) {
      onSyncUrlConversation(null);
    }
  }, [actionPending, activeTurnPending, busy, clearSelectedImage, clearWorkspaceDraft, hasPending, hasPendingFeedback, onSyncUrlConversation, replaceCloneFlows, storageKey]);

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

  const sendTurn = useCallback(async (textToSend: string, consentAccepted: boolean) => {
    if (actionPending) return false;
    if (!actorId || !textToSend.trim() || !capabilities?.enabled || commandLock.current || activeTurnPending) return false;
    if (pendingWorkspaceSubmit && !pending.current) { setRetry(value => value + 1); return false; }
    if (selectedImage && (!imagePolicy || !capabilities.features.images || !imageConsentAccepted || feedbackTask)) {
      setError(feedbackTask ? 'Góp ý lộ trình không hỗ trợ gửi ảnh.' : 'Vui lòng đọc và đồng ý riêng với thông tin xử lý ảnh trước khi gửi.');
      return false;
    }
    const inputDraftSaved = await workspaceDraft.save({ ...workspaceContent, text: textToSend.trim() });
    if (!inputDraftSaved) { setError('Chưa lưu được bản nháp. Hãy thử lưu lại trước khi gửi.'); return false; }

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
          setDraft('');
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
      return false;
    }
    if (!consentAccepted && consentVersion !== versions) return false;

    commandLock.current = true; setBusy(true); setError('');
    if (consentAccepted) setConsentVersion(versions);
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
        const created = await api<{ conversationId: string; revision: number }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({
            requestId: creationId.current,
            consent: { termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion, accepted: true },
          }),
        });
        if (!alive.current) return false;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) {
          setError(created.message || 'Không thể mở hội thoại mới.');
          return false;
        }
        selectConversation(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return false;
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
        const appliedConsentVer = consentAccepted ? versions : consentVersion;
        pending.current = {
          requestId: newPersonalCommandId(),
          expectedRevision: current.revision,
          text: textToSend.trim(),
          mode: 'CHAT',
          ...(!readyAttachmentId && capabilities && agentBackupConsent(capabilities, appliedConsentVer)
            ? { backupConsent: agentBackupConsent(capabilities, appliedConsentVer) } : {}),
          ...(readyAttachmentId
            ? {
                imageRefs: [{ attachmentId: readyAttachmentId }],
                imageConsent: { termsVersion: imagePolicy!.termsVersion, profileVersion: imagePolicy!.profileVersion, accepted: true },
              }
            : selectedContext
              ? {
                  contextRefs: [selectedContext.ref],
                  contextSnapshot: [{
                    ref: selectedContext.ref,
                    contentHash: selectedContext.freshness.contentHash,
                    ...(selectedContext.freshness.roadmapRevision !== undefined ? { roadmapRevision: selectedContext.freshness.roadmapRevision } : {}),
                  }],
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
      const pendingTurnId = pending.current.requestId;
      const pendingDraftSaved = await workspaceDraft.save({
        ...workspaceContent,
        text: textToSend.trim(),
        conversationId: current.conversationId,
        pendingSubmit: { requestId: pendingTurnId },
      });
      if (!pendingDraftSaved) { setError('Chưa lưu được trạng thái khôi phục. Hãy thử lại trước khi gửi.'); return false; }

      const result = await api<CompanionTurnAccepted>(`/conversations/${current.conversationId}/turns`, {
        method: 'POST', body: JSON.stringify(pending.current),
      });
      if (!alive.current) return false;
      const acceptedTurnRes = companionTurnAcceptedSchema.safeParse(result.data);
      if (result.success && acceptedTurnRes.success) {
        rememberAcceptedTurn(acceptedTurnRes.data.turnId);
        const submittedText = workspaceContent.text;
        pending.current = null;
        setDraft(currentText => currentText === submittedText ? '' : currentText);
        clearSelectedImage(false);
        await workspaceDraft.clear(workspaceDraft.editVersion, pendingTurnId);
        await refresh(current.conversationId);
        setRetry(value => value + 1);
        void loadHistory();
        return true;
      }

      if (result.data && typeof result.data === 'object' && 'reason' in result.data && result.data.reason === 'CONSENT_STALE') {
        currentConversationId.current = ''; creationId.current = ''; pending.current = null; setAcceptedTurnId(null);
        setConversation(null); setConversationId(''); setConsentVersion('');
        try { sessionStorage.removeItem(storageKey); } catch {}
        onSyncUrlConversation(null);
        await workspaceDraft.save({
          mode: 'COMPANION',
          text: textToSend.trim(),
          ...(workspaceContent.contextRefs ? { contextRefs: workspaceContent.contextRefs } : {}),
        });
        setError('Điều khoản đã thay đổi. Câu hỏi được giữ; hãy gửi lại và đồng ý cho hội thoại mới.');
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
      setError((companionTurnReasons[reason] ?? 'Chưa thể xử lý câu hỏi này. Hãy thử lại sau hoặc mở nguồn học NexEdu.')
        + (pending.current ? ' Bản nháp được giữ; thử lại sẽ dùng cùng mã yêu cầu.' : ' Bản nháp được giữ để bạn chỉnh sửa hoặc thử lại.'));
      await refresh(current.conversationId);
      return false;
    } catch {
      if (alive.current) setError('Tải ảnh hoặc gửi yêu cầu bị gián đoạn. Bản nháp được giữ; hãy kiểm tra trạng thái trước khi thử lại.');
      return false;
    } finally {
      commandLock.current = false;
      if (alive.current) {
        setImageTurnDispatching(false);
        setHasPending(Boolean(pending.current));
        setBusy(false);
      }
    }
  }, [
    actionPending, activeTurnPending, actorId, api, capabilities, clearPendingImageHint, clearSelectedImage,
    consentVersion, conversation, conversationId, feedbackTask, imageConsentAccepted, imagePolicy,
    loadHistory, onSyncUrlConversation, pendingWorkspaceSubmit, refresh, rememberAcceptedTurn,
    revokeCompanionClones, selectConversation, selectedContext, selectedImage, storageKey, versions, workspaceContent, workspaceDraft,
  ]);

  const prepareRoadmapInConversation = useCallback(async (opts: {
    goalText: string;
    skillRoadmapIds?: string[];
    operatorConsentAccepted: boolean;
    companionConsentAccepted?: boolean;
    recovery?: { conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']> };
  }) => {
    const { goalText, skillRoadmapIds, operatorConsentAccepted, companionConsentAccepted, recovery } = opts;
    const binding = recovery?.recovery;
    const bindExistingTask = Boolean(binding && canRecoverRoadmapAction(binding, Boolean(operatorCapabilities?.enabled)) && !binding.operatorConsent);
    const companionConsent = capabilities?.termsVersion && capabilities.profileVersion
      ? { termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion, accepted: true as const }
      : null;
    const operatorConsentBody = operatorCapabilities?.termsVersion && operatorCapabilities.profileVersion
      ? { termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true as const }
      : null;
    const operatorConsentVersionString = operatorCapabilities?.termsVersion && operatorCapabilities.profileVersion
      ? `${operatorCapabilities.termsVersion}:${operatorCapabilities.profileVersion}` : '';
    const consentSource = capabilities ?? operatorCapabilities;
    const backup = consentSource ? agentBackupConsent(consentSource, agentConsentVersion(consentSource)) : undefined;

    if (!actorId || (!recovery && !pendingAction.current && !goalText.trim()) || (!bindExistingTask && (!capabilities?.enabled || !operatorCapabilities?.enabled))
      || (!recovery && !pendingAction.current && (!companionConsent || !operatorConsentBody)) || busy || activeTurnPending || hasPending) return false;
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
          body: JSON.stringify({ requestId: creationId.current, consent: companionConsent! }),
        });
        if (!alive.current) return false;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) {
          setError(operatorCommandRejectionMessage(created.code, created.data) ?? 'Không thể mở hội thoại để chuẩn bị lộ trình. Hãy thử lại sau.');
          return false;
        }
        selectConversation(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return false;
      }

      const actionCommand = pendingAction.current ?? (recovery
        ? { conversationId: recovery.conversationId, body: recoveredBody! }
        : {
            conversationId: current.conversationId,
            body: {
              requestId: newPersonalCommandId(),
              expectedRevision: current.revision,
              goal: goalText.trim(),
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
        const pendingDraftSaved = await workspaceDraft.save({
          ...workspaceContent,
          text: goalText.trim() || workspaceContent.text,
          conversationId: actionCommand.conversationId,
          pendingSubmit: { requestId: pendingActionRequestId },
        });
        if (!pendingDraftSaved) {
          setError('Chưa lưu được trạng thái khôi phục. Hãy thử lại trước khi gửi.');
          return false;
        }
      }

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
        setDraft('');
        setSelectedSkillRoadmapIds([]);
        await workspaceDraft.clear(workspaceDraft.editVersion, pendingActionRequestId);
        await refresh(current.conversationId);
        void loadHistory();
        return true;
      }

      if (actionResult.code >= 400 && actionResult.code < 500) {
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
    activeTurnPending, actorId, api, busy, capabilities, conversation, hasPending, loadHistory,
    operatorCapabilities, refresh, rememberAcceptedTurn, selectConversation, versions, workspaceDraft,
  ]);

  const retryPendingRoadmapAction = useCallback(async () => {
    const existing = pendingAction.current;
    if (!existing) return false;
    const goal = typeof existing.body.goal === 'string' ? existing.body.goal : '';
    const skillIds = Array.isArray(existing.body.selectedSkillRoadmapIds)
      ? existing.body.selectedSkillRoadmapIds.filter((v): v is string => typeof v === 'string')
      : undefined;
    const isRecovery = existing.body.recovery === true && typeof existing.body.requestId === 'string';
    return prepareRoadmapInConversation({
      goalText: goal,
      skillRoadmapIds: skillIds,
      operatorConsentAccepted: true,
      ...(isRecovery ? {
        recovery: {
          conversationId: existing.conversationId,
          recovery: {
            requestId: String(existing.body.requestId),
            turnId: String(existing.body.requestId),
            phase: 'PREPARED',
            reviewedGoal: goal,
            recoveryAvailable: true,
            ...(typeof existing.body.expectedRevision === 'number' ? { expectedRevision: existing.body.expectedRevision } : {}),
            ...(existing.body.operatorConsent && typeof existing.body.operatorConsent === 'object'
              ? { operatorConsent: existing.body.operatorConsent as NonNullable<CompanionTurnView['actionRecovery']>['operatorConsent'] }
              : {}),
          },
        },
      } : {}),
    });
  }, [prepareRoadmapInConversation]);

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
  }, [activeTurnPending, actorId, busy, catalog, companionRoadmapAction, hasPending, onNavigateToTask, operatorCapabilities]);

  // Active turn poll
  useEffect(() => {
    if (!conversationId || !actorId || !activeTurnId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const poll = async () => {
      const turn = await refreshActiveTurn(conversationId, activeTurnId);
      if (cancelled) return;
      if (!turn || pendingCompanionTurnStatus(visibleCompanionTurnStatus(turn))) {
        attempts++;
        timer = setTimeout(poll, Math.min(1000 + attempts * 200, 3000));
      } else {
        await refresh(conversationId);
        void loadHistory();
        if (acceptedTurnId === activeTurnId) rememberAcceptedTurn(null);
      }
    };
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [acceptedTurnId, activeTurnId, actorId, conversationId, loadHistory, refresh, refreshActiveTurn, rememberAcceptedTurn, retry]);

  // Lost-ACK pending submit lookup
  useEffect(() => {
    if (!actorId || !conversationId || !pendingWorkspaceSubmit || busy) return;
    const controller = new AbortController();
    const editAtLookup = draftEditVersion;
    void api<CompanionTurnAccepted>(
      `/conversations/${conversationId}/turns?requestId=${encodeURIComponent(pendingWorkspaceSubmit.requestId)}`,
      { signal: controller.signal },
    ).then(async result => {
      if (controller.signal.aborted || !alive.current) return;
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
  }, [actorId, api, busy, clearWorkspaceDraft, conversationId, draftEditVersion, pendingWorkspaceSubmit, rememberAcceptedTurn, retry]);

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
      if (parsed?.success && parsed.data.contexts.length === 1 && !parsed.data.rejected.length) {
        setSelectedContext(parsed.data.contexts[0]!);
      } else setError('Ngữ cảnh từ trang trước không còn khả dụng hoặc bạn không có quyền xem.');
    }).catch(() => {
      if (active && alive.current && contextSelectionVersion.current === selectionVersion) setError('Không kiểm tra được ngữ cảnh từ trang trước.');
    });
    return () => { active = false; };
  }, [actorId, api, preselect]);

  const deleteConversation = useCallback(async (targetId: string) => {
    if (!targetId || busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return false;
    let result;
    try { result = await api(`/conversations/${targetId}`, { method: 'DELETE' }); }
    catch { throw new Error('Conversation deletion was not confirmed.'); }
    if (!alive.current) return false;
    if (!result.success) throw new Error('Conversation deletion was not confirmed.');
    setHistoryList(previous => previous.filter(item => item.id !== targetId));
    if (currentConversationId.current === targetId) resetConversation();
    void loadHistory();
    return true;
  }, [actionPending, activeTurnPending, api, busy, hasPending, hasPendingFeedback, loadHistory, resetConversation]);

  return {
    capabilities,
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
    setDraft: (value: string) => { workspaceDraft.markEdited(); setDraft(value); },
    selectedSkillRoadmapIds,
    setSelectedSkillRoadmapIds,
    selectedContext,
    setSelectedContext: (ctx: ResolvedCompanionContext | null) => {
      contextSelectionVersion.current += 1;
      persistContextCleared(conversationId, !ctx);
      workspaceDraft.markEdited();
      setSelectedContext(ctx);
      if (!ctx) setContextEpoch(v => v + 1);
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
    markConversationConsentAccepted: () => setConsentVersion(versions),
    cloneFlows,
    saveCloneFlow,
    busy,
    loading,
    error,
    setError,
    retryCapabilities: () => setRetry(v => v + 1),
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
    stopActiveTurn,
    prepareRoadmapInConversation,
    retryPendingRoadmapAction,
    loadHistory,
    loadOlderTurns,
    refreshConversation: (force = true) =>
      currentConversationId.current ? refresh(currentConversationId.current, force) : Promise.resolve(null),
    selectConversation,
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
    hasActiveClone: () => Boolean(conversationId && hasActiveCompanionClone(cloneFlowsRef.current, cloneDecisionTurnIds(conversation))),
  };
}
