'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  OperatorCapabilities,
  OperatorTaskList,
  OperatorTaskView,
  OwnerEditOperationV1,
  PersonalRoadmapListResult,
  PersonalRoadmapResolutions,
  PersonalRoadmapView,
  RoadmapDataset,
  StartOperatorTaskInput,
} from '@lms/types';
import { operatorCapabilitiesSchema, operatorTaskListSchema } from '@lms/types';
import { newPersonalCommandId, notifyPersonalRoadmapMutation, personalApi } from '../personal-client';
import {
  agentBackupConsent,
  agentConsentVersion,
  canConfirmOperatorTask,
  canEditOwnedRoadmap,
  canSendOperatorFeedback,
  canSubmitOperatorInput,
  isOperatorAuthContextChanged,
  isOperatorTaskActive,
  isOperatorTaskId,
  moveOperatorSkill,
  operatorAutoPollDelay,
  operatorCommandRejectionMessage,
  operatorOutcomeMessage,
  operatorTaskNeedsRecovery,
} from './learning-operator-state';
import { shouldPersistOperatorTaskDraft, shouldRestoreOperatorDraftTask } from './agent-workspace-state';

function parseOperatorTaskView(data: unknown): OperatorTaskView | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as Partial<OperatorTaskView>;
  return typeof candidate.taskId === 'string' && typeof candidate.status === 'string' ? (candidate as OperatorTaskView) : null;
}
import { useAgentWorkspaceDraft, isDeepLinkWorkspaceDraftDetached, type WorkspaceDraftContent } from './use-agent-workspace-draft';

type PendingOperatorCommand = {
  path: string;
  body: Record<string, unknown>;
  submittedDraft?: string;
};

export function useOperatorWorkflow(params: {
  actorId: string | null;
  initialTaskId?: string;
  suppressDraftTaskRestore?: boolean;
  requestRecoveryId?: string;
  editModeRequested?: boolean;
  editOperationParam?: string | null;
  assistedEditRequested?: boolean;
  dataset: RoadmapDataset | null;
  onSyncUrlTask: (taskId: string | null) => void;
}) {
  const {
    actorId,
    initialTaskId,
    suppressDraftTaskRestore = false,
    requestRecoveryId,
    editModeRequested = false,
    editOperationParam = null,
    assistedEditRequested = false,
    dataset,
    onSyncUrlTask,
  } = params;

  const [capabilities, setCapabilities] = useState<OperatorCapabilities | null>(null);
  const [taskId, setTaskId] = useState(initialTaskId ?? '');
  const [task, setTask] = useState<OperatorTaskView | null>(null);
  const [activeTasks, setActiveTasks] = useState<OperatorTaskList['items']>([]);
  const [activeTasksLoading, setActiveTasksLoading] = useState(false);
  const [activeTasksNextCursor, setActiveTasksNextCursor] = useState<string | null>(null);

  const [composer, setComposer] = useState('');
  const [title, setTitle] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [acceptedConsentVersion, setAcceptedConsentVersion] = useState('');

  const [loading, setLoading] = useState(Boolean(actorId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [commandError, setCommandError] = useState('');
  const [pending, setPending] = useState<PendingOperatorCommand | null>(null);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [recoveryNotFound, setRecoveryNotFound] = useState(false);
  const [recoveryRetry, setRecoveryRetry] = useState(0);
  const [taskLookupTerminal, setTaskLookupTerminal] = useState(false);
  const [recoveryExhausted, setRecoveryExhausted] = useState(false);
  const [sessionChanged, setSessionChanged] = useState(false);

  // Owned roadmap edit flow
  const [editFormManualOpen, setEditFormOpen] = useState<boolean | null>(null);
  const [ownedEditPlans, setOwnedEditPlans] = useState<PersonalRoadmapListResult['entries']>([]);
  const [ownedEditPlansTotal, setOwnedEditPlansTotal] = useState(0);
  const [ownedEditPlanPage, setOwnedEditPlanPage] = useState(1);
  const [ownedEditPlansLoaded, setOwnedEditPlansLoaded] = useState(false);
  const [ownedEditLoading, setOwnedEditLoading] = useState(false);
  const [ownedEditPlanLoading, setOwnedEditPlanLoading] = useState(false);
  const [ownedEditError, setOwnedEditError] = useState('');
  const [ownedEditPlanId, setOwnedEditPlanId] = useState('');
  const [ownedEditPlan, setOwnedEditPlan] = useState<PersonalRoadmapView | null>(null);
  const [ownedEditModeManual, setOwnedEditMode] = useState<OwnerEditOperationV1 | null | undefined>(undefined);
  const [ownedEditAssistedManual, setOwnedEditAssisted] = useState<boolean | undefined>(undefined);
  const [ownedEditGoal, setOwnedEditGoal] = useState('');
  const [ownedEditPlacementIds, setOwnedEditPlacementIds] = useState<string[]>([]);
  const [ownedEditTitle, setOwnedEditTitle] = useState('');
  const [ownedEditGroupId, setOwnedEditGroupId] = useState('');
  const [ownedEditOrder, setOwnedEditOrder] = useState<string[]>([]);
  const [ownedEditConsent, setOwnedEditConsent] = useState(false);

  const actorRef = useRef(actorId);
  actorRef.current = actorId;
  const generation = useRef(0);
  const taskSelectionGeneration = useRef(0);
  const sessionInvalidated = useRef(false);
  const requests = useRef(new Set<AbortController>());
  const pendingCommandRef = useRef<PendingOperatorCommand | null>(null);
  const recoveryPollRef = useRef<{ taskId: string; attempts: number }>({ taskId: '', attempts: 0 });
  const notifiedReceipts = useRef(new Set<string>());
  const editHandoffReadStarted = useRef(false);

  const storageKey = actorId ? `nexedu.operator.recovery:${actorId}` : 'nexedu.operator.recovery';

  const invalidateSession = useCallback(() => {
    sessionInvalidated.current = true;
    generation.current += 1;
    for (const req of requests.current) req.abort();
    requests.current.clear();
    pendingCommandRef.current = null;
    setPending(null);
    setTask(null);
    setCapabilities(null);
    setBusy(false);
    setLoading(false);
    setSessionChanged(true);
  }, []);

  const syncTask = useCallback((next: OperatorTaskView) => {
    setTask(next);
    setTitle(next.proposal?.title ?? '');
    setSelectedSkills(next.proposal?.skillRoadmapIds ?? []);
    if (['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(next.status) && !operatorTaskNeedsRecovery(next)) {
      pendingCommandRef.current = null;
      setPending(null);
      setCommandError('');
      setError('');
    }
  }, []);

  const taskIdRef = useRef(taskId);
  taskIdRef.current = taskId;
  const suppressDraftTaskRestoreRef = useRef(suppressDraftTaskRestore);
  suppressDraftTaskRestoreRef.current = suppressDraftTaskRestore;

  const restoreDraft = useCallback((content: Extract<WorkspaceDraftContent, { mode: 'OPERATOR' }> | null) => {
    const activeTargetId = taskIdRef.current || initialTaskId;
    if (activeTargetId && content && content.taskId !== activeTargetId) return;
    if (suppressDraftTaskRestoreRef.current && !activeTargetId) {
      setComposer('');
      setRestoredFromDraft(false);
      return;
    }
    setComposer(content?.text ?? '');
    if (content?.selectedSkillRoadmapIds?.length) setSelectedSkills(content.selectedSkillRoadmapIds);
    if (content?.proposalEdit) {
      setTitle(content.proposalEdit.title ?? '');
      if (content.proposalEdit.skillRoadmapIds) setSelectedSkills(content.proposalEdit.skillRoadmapIds);
    }
    if (shouldRestoreOperatorDraftTask({
      requestedTaskId: initialTaskId,
      requestedConversationId: suppressDraftTaskRestoreRef.current ? 'active' : undefined,
      activeConversationId: undefined,
      draftTaskId: content?.taskId,
      currentTaskId: taskIdRef.current,
    })) {
      setRestoredFromDraft(true);
      setTaskId(content!.taskId!);
    }
  }, [initialTaskId]);

  const workspaceDraft = useAgentWorkspaceDraft('OPERATOR', actorId, restoreDraft);
  const { save: saveWorkspaceDraft, editVersion: draftEditVersion, status: workspaceDraftStatus } = workspaceDraft;
  const [editBaseline, setEditBaseline] = useState(0);
  const proposalEdited = Boolean(task?.proposal && (
    title.trim() !== (task.proposal.title ?? '')
    || selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|')
  ));
  const pendingSubmit = workspaceDraft.view?.content?.mode === 'OPERATOR' ? workspaceDraft.view.content.pendingSubmit : undefined;
  const persistTaskIdInDraft = shouldPersistOperatorTaskDraft(taskId, task, Boolean(task && operatorTaskNeedsRecovery(task)));
  const workspaceContent = useMemo<Extract<WorkspaceDraftContent, { mode: 'OPERATOR' }>>(() => ({
    mode: 'OPERATOR',
    text: composer,
    ...(persistTaskIdInDraft ? { taskId } : {}),
    ...(selectedSkills.length && !task ? { selectedSkillRoadmapIds: selectedSkills } : {}),
    ...(proposalEdited && task?.proposal ? {
      proposalEdit: {
        taskId: task.taskId,
        taskRevision: task.revision,
        operationId: task.proposal.operationId,
        proposalRevision: task.proposal.revision,
        title,
        skillRoadmapIds: selectedSkills,
      },
    } : {}),
    ...(pendingSubmit ? { pendingSubmit } : {}),
  }), [composer, pendingSubmit, persistTaskIdInDraft, proposalEdited, selectedSkills, task, taskId, title]);
  const savedOperatorDraft = workspaceDraft.view?.content?.mode === 'OPERATOR' ? workspaceDraft.view.content : undefined;
  const deepLinkDetached = isDeepLinkWorkspaceDraftDetached({
    loaded: workspaceDraft.loaded,
    targetId: taskId || initialTaskId || '',
    draftTargetId: savedOperatorDraft?.taskId,
    hasSavedDraft: Boolean(savedOperatorDraft),
    hasLocalEdit: draftEditVersion > editBaseline,
  });
  const workspaceContentChanged = !deepLinkDetached && Boolean(workspaceDraft.loaded)
    && JSON.stringify(workspaceContent) !== JSON.stringify(workspaceDraft.view?.content ?? null)
    && (Boolean(workspaceContent.text) || Boolean(workspaceContent.taskId) || Boolean(workspaceContent.selectedSkillRoadmapIds?.length) || Boolean(workspaceContent.proposalEdit));

  const beforeSwitch = useCallback(async () => {
    if (!workspaceContentChanged) return true;
    const saved = await saveWorkspaceDraft(workspaceContent);
    if (!saved) setError('Chưa lưu được bản nháp. Hãy giải quyết trạng thái lưu trước khi chuyển.');
    return saved;
  }, [saveWorkspaceDraft, workspaceContent, workspaceContentChanged]);

  useEffect(() => {
    if (!workspaceContentChanged || ['conflict', 'saving', 'error'].includes(workspaceDraftStatus)) return;
    const timer = setTimeout(() => { void saveWorkspaceDraft(workspaceContent); }, 500);
    return () => clearTimeout(timer);
  }, [saveWorkspaceDraft, workspaceContent, workspaceContentChanged, workspaceDraftStatus]);

  useEffect(() => {
    if (sessionInvalidated.current) return;
    const controllers = requests.current;
    return () => {
      controllers.forEach(req => req.abort());
    };
  }, []);

  const loadActiveTasks = useCallback(async (cursor?: string) => {
    if (!actorId || sessionInvalidated.current) return;
    setActiveTasksLoading(true);
    const req = new AbortController();
    requests.current.add(req);
    try {
      const result = await personalApi<unknown>(
        `/api/learning-operator/tasks?active=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
        { signal: req.signal },
        actorId,
      );
      if (req.signal.aborted || sessionInvalidated.current) return;
      const parsed = result.success ? operatorTaskListSchema.safeParse(result.data) : null;
      if (parsed?.success) {
        setActiveTasks(prev => cursor
          ? [...prev, ...parsed.data.items.filter(item => !prev.some(row => row.taskId === item.taskId))]
          : parsed.data.items);
        setActiveTasksNextCursor(parsed.data.nextCursor ?? null);
      }
    } finally {
      requests.current.delete(req);
      setActiveTasksLoading(false);
    }
  }, [actorId]);

  const loadCapabilities = useCallback(async () => {
    if (!actorId || sessionInvalidated.current) { setLoading(false); return; }
    setLoading(true);
    const req = new AbortController();
    requests.current.add(req);
    try {
      const res = await personalApi<unknown>('/api/learning-operator/capabilities', { signal: req.signal }, actorId);
      if (req.signal.aborted || sessionInvalidated.current) return;
      if (isOperatorAuthContextChanged(res)) { invalidateSession(); return; }
      const parsed = operatorCapabilitiesSchema.safeParse(res.data);
      if (res.success && parsed.success) {
        setCapabilities(parsed.data);
        setError('');
      } else {
        setError('Chưa kiểm tra được trạng thái tính năng lập lộ trình.');
      }
    } catch {
      if (!req.signal.aborted && !sessionInvalidated.current) setError('Chưa kiểm tra được trạng thái tính năng lập lộ trình.');
    } finally {
      requests.current.delete(req);
      if (!sessionInvalidated.current) setLoading(false);
    }
  }, [actorId, invalidateSession]);

  useEffect(() => {
    if (!actorId) { setCapabilities(null); setLoading(false); return; }
    void loadCapabilities();
    void loadActiveTasks();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadCapabilities();
    };
    const onFocus = () => { void loadCapabilities(); };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [actorId, loadActiveTasks, loadCapabilities]);

  const loadTask = useCallback(async (id: string, targetActor = actorId, runGen = generation.current, selectionGen = taskSelectionGeneration.current) => {
    if (!targetActor || !isOperatorTaskId(id) || sessionInvalidated.current) return null;
    const req = new AbortController();
    requests.current.add(req);
    try {
      const res = await personalApi<unknown>(`/api/learning-operator/tasks/${encodeURIComponent(id)}`, { signal: req.signal }, targetActor);
      if (req.signal.aborted || actorRef.current !== targetActor || generation.current !== runGen
        || taskSelectionGeneration.current !== selectionGen || taskIdRef.current !== id || sessionInvalidated.current) return null;
      if (isOperatorAuthContextChanged(res)) { invalidateSession(); return null; }
      const parsed = res.success ? parseOperatorTaskView(res.data) : null;
      if (parsed) {
        syncTask(parsed);
        setTaskLookupTerminal(false);
        setError('');
        return parsed;
      }
      if (res.code === 404 || res.code === 403 || res.code === 400) setTaskLookupTerminal(true);
      setError(operatorCommandRejectionMessage(res.code, res.data) ?? 'Không tìm thấy yêu cầu lộ trình.');
      return null;
    } catch {
      if (!req.signal.aborted && actorRef.current === targetActor && generation.current === runGen
        && taskSelectionGeneration.current === selectionGen && taskIdRef.current === id) {
        setError('Không thể tải trạng thái yêu cầu.');
      }
      return null;
    } finally { requests.current.delete(req); }
  }, [actorId, invalidateSession, syncTask]);

  // Recover from requestId (?requestId=... or sessionStorage)
  useEffect(() => {
    const reqId = requestRecoveryId;
    if (!actorId || !reqId || taskId) return;
    const req = new AbortController();
    requests.current.add(req);
    setLoading(true);
    void personalApi<unknown>(`/api/learning-operator/tasks?requestId=${encodeURIComponent(reqId)}`, { signal: req.signal }, actorId)
      .then(res => {
        if (req.signal.aborted || sessionInvalidated.current) return;
        const parsed = res.success ? parseOperatorTaskView(res.data) : null;
        if (parsed && isOperatorTaskId(parsed.taskId)) {
          setTaskId(parsed.taskId);
          syncTask(parsed);
          setRecoveryNotFound(false);
          onSyncUrlTask(parsed.taskId);
        } else if (res.code === 404) {
          setRecoveryNotFound(true);
        } else {
          setError(operatorCommandRejectionMessage(res.code, res.data) ?? 'Chưa kiểm tra được trạng thái yêu cầu.');
        }
      })
      .finally(() => {
        requests.current.delete(req);
        if (!sessionInvalidated.current) setLoading(false);
      });
    return () => req.abort();
  }, [actorId, onSyncUrlTask, recoveryRetry, requestRecoveryId, syncTask, taskId]);

  useEffect(() => {
    if (!actorId || !taskId || !isOperatorTaskId(taskId)) return;
    void loadTask(taskId, actorId, generation.current);
  }, [actorId, loadTask, taskId]);

  // Auto-poll active/recovery Operator task
  useEffect(() => {
    if (!actorId || !task || sessionInvalidated.current) return;
    const needsRecoveryPoll = operatorTaskNeedsRecovery(task);
    const delay = isOperatorTaskActive(task) || needsRecoveryPoll
      ? operatorAutoPollDelay(task, recoveryPollRef.current.taskId === task.taskId ? recoveryPollRef.current.attempts : 0)
      : null;
    if (delay === null) return;
    const timer = setTimeout(() => {
      if (recoveryPollRef.current.taskId !== task.taskId) recoveryPollRef.current = { taskId: task.taskId, attempts: 0 };
      recoveryPollRef.current.attempts += 1;
      if (recoveryPollRef.current.attempts >= 20 && needsRecoveryPoll) {
        setRecoveryExhausted(true);
        return;
      }
      void loadTask(task.taskId, actorId, generation.current);
    }, delay);
    return () => clearTimeout(timer);
  }, [actorId, loadTask, task]);

  // Notify PersonalRoadmap pages on completed apply
  useEffect(() => {
    if (!actorId || !task?.proposal) return;
    const outcome = task.outcome;
    const verifiedApplied = outcome && 'kind' in outcome && typeof outcome.kind === 'string'
      && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(outcome.kind);
    if (!verifiedApplied) return;
    const verifiedPlanId = ('planId' in outcome && typeof outcome.planId === 'string' ? outcome.planId : undefined)
      ?? task.proposal.archive?.planId;
    if (!verifiedPlanId) return;
    const key = `${actorId}:${task.proposal.operationId}:${task.proposal.revision}`;
    if (notifiedReceipts.current.has(key)) return;
    notifiedReceipts.current.add(key);
    notifyPersonalRoadmapMutation(actorId, { kind: 'lifecycle', planId: verifiedPlanId });
  }, [actorId, task]);

  const sendCommand = useCallback(async (cmd: PendingOperatorCommand, targetActor = actorId, runGen = generation.current) => {
    if (!targetActor || sessionInvalidated.current || busy) return null;
    pendingCommandRef.current = cmd;
    setPending(cmd);
    setBusy(true);
    setCommandError('');
    try {
      const res = await personalApi<unknown>(cmd.path, { method: 'POST', body: JSON.stringify(cmd.body) }, targetActor);
      if (actorRef.current !== targetActor || generation.current !== runGen || sessionInvalidated.current) return null;
      if (isOperatorAuthContextChanged(res)) { invalidateSession(); return null; }
      const parsed = res.success ? parseOperatorTaskView(res.data) : null;
      if (res.success && parsed) {
        pendingCommandRef.current = null;
        setPending(null);
        setTaskId(parsed.taskId);
        syncTask(parsed);
        if (cmd.submittedDraft !== undefined) {
          setComposer(current => current === cmd.submittedDraft ? '' : current);
          const view = workspaceDraft.view;
          const draft = view?.content;
          if (view && draft?.mode === 'OPERATOR' && draft.taskId === parsed.taskId && draft.text === cmd.submittedDraft) {
            await workspaceDraft.clear(workspaceDraft.editVersion, undefined, view);
          }
        }
        void loadActiveTasks();
        onSyncUrlTask(parsed.taskId);
        return parsed;
      }
      if (res.code >= 400 && res.code < 500) {
        pendingCommandRef.current = null;
        setPending(null);
      }
      setCommandError(operatorCommandRejectionMessage(res.code, res.data) ?? 'Thao tác chưa hoàn tất. Hãy kiểm tra trạng thái.');
      if (taskId) void loadTask(taskId, targetActor, runGen);
      return null;
    } catch {
      if (actorRef.current === targetActor && generation.current === runGen) {
        setCommandError('Mất kết nối trong lúc gửi thao tác. Nhấn thử lại để dùng cùng mã yêu cầu.');
      }
      return null;
    } finally {
      if (actorRef.current === targetActor && generation.current === runGen && !sessionInvalidated.current) setBusy(false);
    }
  }, [actorId, busy, invalidateSession, loadActiveTasks, loadTask, onSyncUrlTask, syncTask, taskId, workspaceDraft]);

  const selectTask = useCallback((nextTaskId: string) => {
    taskSelectionGeneration.current += 1;
    setRestoredFromDraft(false);
    setEditBaseline(draftEditVersion);
    setTask(null);
    setTaskId(nextTaskId);
    setTaskLookupTerminal(false);
    setError('');
    setCommandError('');
    onSyncUrlTask(nextTaskId);
  }, [draftEditVersion, onSyncUrlTask]);

  const startAnotherTask = useCallback((options?: { syncUrl?: boolean; clearPersistedDraft?: boolean }) => {
    taskSelectionGeneration.current += 1;
    setRestoredFromDraft(false);
    setEditBaseline(draftEditVersion);
    setTaskId('');
    setTask(null);
    setTitle('');
    setSelectedSkills([]);
    setCommandError('');
    setError('');
    setTaskLookupTerminal(false);
    setRecoveryExhausted(false);
    pendingCommandRef.current = null;
    setPending(null);
    try { window.sessionStorage.removeItem(storageKey); } catch {}
    if (options?.clearPersistedDraft) {
      void workspaceDraft.clear(null);
    }
    if (options?.syncUrl !== false) {
      onSyncUrlTask(null);
    }
  }, [draftEditVersion, onSyncUrlTask, storageKey, workspaceDraft]);

  const editProposal = useCallback((nextTitle: string, nextSkills: string[]) => {
    if (!actorId || !task?.proposal || actorRef.current !== actorId || sessionInvalidated.current) return;
    setTitle(nextTitle);
    setSelectedSkills(nextSkills);
    workspaceDraft.markEdited();
  }, [actorId, task, workspaceDraft]);

  const reviseProposal = useCallback(() => {
    if (!actorId || !task?.proposal) return;
    const body = {
      requestId: newPersonalCommandId(),
      expectedTaskRevision: task.revision,
      ...(title.trim() !== (task.proposal.title ?? '') ? { title: title.trim() } : {}),
      ...(selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|') ? { skillRoadmapIds: selectedSkills } : {}),
    };
    if (Object.keys(body).length <= 2) return;
    void sendCommand({ path: `/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/proposal`, body });
  }, [actorId, selectedSkills, sendCommand, task, title]);

  const sendMessage = useCallback((text: string) => {
    if (!actorId || !task || !text.trim() || !canSendOperatorFeedback(task) || proposalEdited) return false;
    void sendCommand({
      path: `/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/messages`,
      body: { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision, text: text.trim() },
      submittedDraft: text,
    });
    return true;
  }, [actorId, proposalEdited, sendCommand, task]);

  const sendInput = useCallback((answer: string) => {
    if (!actorId || !task || !answer.trim() || !canSubmitOperatorInput(task) || proposalEdited) return false;
    void sendCommand({
      path: `/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/input`,
      body: { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision, answer: answer.trim() },
      submittedDraft: answer,
    });
    return true;
  }, [actorId, proposalEdited, sendCommand, task]);

  const confirmProposal = useCallback(() => {
    if (!task?.proposal || !canConfirmOperatorTask(task, capabilities?.allowApply === true) || proposalEdited) return;
    void sendCommand({
      path: `/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/confirm`,
      body: {
        requestId: newPersonalCommandId(),
        expectedTaskRevision: task.revision,
        operationId: task.proposal.operationId,
        proposalRevision: task.proposal.revision,
        recipeHash: task.proposal.recipeHash,
        effectiveHash: task.proposal.effectiveHash,
      },
    });
  }, [capabilities?.allowApply, proposalEdited, sendCommand, task]);

  const cancelTask = useCallback(() => {
    if (!task || !isOperatorTaskActive(task)) return;
    void sendCommand({
      path: `/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/cancel`,
      body: { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision },
    });
  }, [sendCommand, task]);

  const recoverTask = useCallback(() => {
    if (!task) return;
    void sendCommand({
      path: `/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/recover`,
      body: { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision },
    });
  }, [sendCommand, task]);

  const archiveCreatedPlan = useCallback((sourceTaskId: string) => {
    void sendCommand({
      path: '/api/learning-operator/tasks',
      body: { requestId: newPersonalCommandId(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId },
    });
  }, [sendCommand]);

  // Standalone Owned Edit helpers (preserved 100%)
  const loadOwnedEditPlans = useCallback(async (page = 1, append = false) => {
    if (!actorId || ownedEditLoading || sessionInvalidated.current) return;
    const actor = actorId;
    const run = generation.current;
    const req = new AbortController();
    requests.current.add(req);
    editHandoffReadStarted.current = true;
    setOwnedEditLoading(true);
    setOwnedEditError('');
    try {
      const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?status=ACTIVE&page=${page}&pageSize=50`, { signal: req.signal }, actor);
      if (actorRef.current !== actor || generation.current !== run || sessionInvalidated.current) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (!result.success || !result.data || !Array.isArray(result.data.entries)) {
        setOwnedEditPlansLoaded(false);
        setOwnedEditError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
        return;
      }
      const entries = result.data.entries.filter(entry => entry.status === 'ACTIVE');
      setOwnedEditPlans(current => append ? [...current, ...entries.filter(entry => !current.some(row => row.id === entry.id))] : entries);
      setOwnedEditPlansLoaded(true);
      setOwnedEditPlanPage(result.data.page);
      setOwnedEditPlansTotal(result.data.total);
    } catch {
      if (actorRef.current === actor && generation.current === run && !sessionInvalidated.current) {
        setOwnedEditPlansLoaded(false);
        setOwnedEditError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
      }
    } finally {
      requests.current.delete(req);
      if (generation.current === run && !sessionInvalidated.current) setOwnedEditLoading(false);
    }
  }, [actorId, invalidateSession, ownedEditLoading]);

  const editRequested = editModeRequested && canEditOwnedRoadmap(capabilities);
  const requestedValidEditMode: OwnerEditOperationV1 | null = editRequested && !initialTaskId
    && (editOperationParam === 'REMOVE_PLACEMENTS' || editOperationParam === 'RENAME_TITLE' || editOperationParam === 'REORDER_PLACEMENTS')
    ? editOperationParam : null;
  const editFormOpen = editFormManualOpen ?? (editRequested && !initialTaskId);
  const ownedEditMode = ownedEditModeManual !== undefined ? ownedEditModeManual : requestedValidEditMode;
  const ownedEditAssisted = ownedEditAssistedManual ?? (editRequested && !initialTaskId && assistedEditRequested);

  useEffect(() => {
    if (!editRequested || initialTaskId) return;
    if (actorId && !editHandoffReadStarted.current) void loadOwnedEditPlans();
  }, [actorId, editRequested, initialTaskId, loadOwnedEditPlans]);

  const loadOwnedEditPlan = useCallback(async (planId: string) => {
    if (!actorId || !planId || sessionInvalidated.current) { setOwnedEditPlan(null); return; }
    const actor = actorId;
    const run = generation.current;
    const req = new AbortController();
    requests.current.add(req);
    setOwnedEditPlanId(planId); setOwnedEditPlan(null); setOwnedEditPlacementIds([]);
    setOwnedEditLoading(true); setOwnedEditPlanLoading(true); setOwnedEditError('');
    try {
      const result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, { signal: req.signal }, actor);
      if (actorRef.current !== actor || generation.current !== run || sessionInvalidated.current) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (!result.success || !result.data || result.data.id !== planId || result.data.status !== 'ACTIVE') {
        setOwnedEditPlansLoaded(false);
        setOwnedEditError('My Roadmap đã thay đổi hoặc không còn khả dụng.');
        return;
      }
      const data = result.data;
      setOwnedEditPlan(data);
      setOwnedEditTitle(data.title);
      const group = data.document.groups.find(row => data.document.placements.some(p => p.groupId === row.id));
      setOwnedEditGroupId(group?.id ?? '');
      setOwnedEditOrder(group ? data.document.placements.filter(p => p.groupId === group.id).sort((a, b) => a.order - b.order).map(p => p.id) : []);
    } catch {
      if (actorRef.current === actor && generation.current === run) setOwnedEditError('Không tải được My Roadmap đã chọn.');
    } finally {
      requests.current.delete(req);
      if (generation.current === run && !sessionInvalidated.current) { setOwnedEditPlanLoading(false); setOwnedEditLoading(false); }
    }
  }, [actorId, invalidateSession]);

  const startOwnedRoadmapEdit = useCallback(async () => {
    if (sessionInvalidated.current || !actorId || !capabilities?.enabled || !capabilities.termsVersion || !capabilities.profileVersion
      || !ownedEditMode || !ownedEditPlan || ownedEditPlan.id !== ownedEditPlanId || !ownedEditConsent || busy || pending) return false;
    const consent = { accepted: true as const, profileVersion: capabilities.profileVersion, termsVersion: capabilities.termsVersion };
    const common = { requestId: newPersonalCommandId(), kind: 'EDIT_OWNED_ROADMAP' as const, operations: [ownedEditMode], consent };
    let body: StartOperatorTaskInput;
    if (ownedEditAssisted) {
      if (ownedEditGoal.trim().length < 2) return false;
      body = { ...common, goal: ownedEditGoal.trim(), target: { planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision } };
    } else if (ownedEditMode === 'REMOVE_PLACEMENTS') {
      if (!ownedEditPlacementIds.length) return false;
      body = { ...common, recipe: { mode: ownedEditMode, planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision, placementIds: ownedEditPlacementIds } };
    } else if (ownedEditMode === 'RENAME_TITLE') {
      if (!ownedEditTitle.trim()) return false;
      body = { ...common, recipe: { mode: ownedEditMode, planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision, title: ownedEditTitle.trim() } };
    } else {
      if (!ownedEditOrder.length) return false;
      body = { ...common, recipe: { mode: ownedEditMode, planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision, groupId: ownedEditGroupId, placementIdsInOrder: ownedEditOrder } };
    }
    const created = await sendCommand({ path: '/api/learning-operator/tasks', body: body as unknown as Record<string, unknown> });
    if (created) {
      setEditFormOpen(false);
      return true;
    }
    return false;
  }, [
    actorId, busy, capabilities, ownedEditAssisted, ownedEditConsent, ownedEditGoal, ownedEditGroupId,
    ownedEditMode, ownedEditOrder, ownedEditPlacementIds, ownedEditPlan, ownedEditPlanId, ownedEditTitle, pending, sendCommand,
  ]);

  const ownedEditPlacementLabel = useCallback((placementId: string, index?: number) => {
    const placement = ownedEditPlan?.document.placements.find(row => row.id === placementId);
    if (!placement || !ownedEditPlan) return 'Mục học đã chọn';
    const groupTitle = ownedEditPlan.document.groups.find(g => g.id === placement.groupId)?.title ?? 'Nhóm đã chọn';
    const ref = placement.ref;
    const itemTitle = ref.kind === 'CANONICAL'
      ? dataset?.items.find(item => item.id === ref.itemId)?.title ?? (placement.context || 'Mục kiến thức')
      : ownedEditPlan.document.privateItems.find(item => item.id === ref.privateItemId)?.title ?? (placement.context || 'Mục cá nhân');
    return `${itemTitle} · ${groupTitle} · vị trí ${(index ?? placement.order) + 1}`;
  }, [dataset, ownedEditPlan]);

  // Derived proposal preview metadata
  const documentData = task?.proposal?.document;
  const previewLabels = useMemo(() => Object.fromEntries((documentData?.placements ?? []).map((placement) => {
    const ref = placement.ref;
    return [placement.id, ref.kind === 'CANONICAL'
      ? dataset?.items.find((item) => item.id === ref.itemId)?.title ?? placement.context
      : documentData?.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? placement.context];
  })), [dataset, documentData]);

  const previewResolutions: PersonalRoadmapResolutions[] = useMemo(
    () => [...new Set((documentData?.placements ?? []).flatMap((p) => p.ref.kind === 'CANONICAL' ? [p.ref.itemId] : []))]
      .map((itemId) => {
        const item = dataset?.items.find((candidate) => candidate.id === itemId);
        return item ? { itemId, state: 'AVAILABLE', title: item.title } : { itemId, state: 'UNAVAILABLE' };
      }),
    [dataset, documentData],
  );

  const previewCatalogComplete = Boolean(
    dataset && task?.proposal
    && [...task.proposal.skillRoadmapIds, ...selectedSkills].every((id) =>
      dataset.roadmaps.some((roadmap) => roadmap.id === id && (roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW')))
    && previewResolutions.every((resolution) => resolution.state === 'AVAILABLE'),
  );

  const outcomeMessage = operatorOutcomeMessage(task);

  return {
    capabilities,
    taskId,
    task,
    restoredFromDraft,
    activeTasks,
    activeTasksLoading,
    activeTasksNextCursor,
    loadActiveTasks,
    selectTask,
    startAnotherTask,
    refreshTask: () => { if (taskId) return loadTask(taskId, actorId, generation.current); return Promise.resolve(null); },
    title,
    selectedSkills,
    proposalEdited,
    editProposal,
    reviseProposal,
    composer,
    setComposer: (value: string) => { workspaceDraft.markEdited(); setComposer(value); },
    sendMessage,
    sendInput,
    confirmProposal,
    cancelTask,
    recoverTask,
    archiveCreatedPlan,
    retryPendingCommand: () => { if (pending) void sendCommand(pending); },
    acceptedConsentVersion,
    setAcceptedConsentVersion,
    consentAccepted: Boolean(capabilities && acceptedConsentVersion && acceptedConsentVersion === agentConsentVersion(capabilities)),
    loading,
    busy,
    error,
    commandError,
    pending,
    recoveryNotFound,
    retryRecoveryLookup: () => { setError(''); setLoading(true); setRecoveryNotFound(false); setRecoveryRetry(c => c + 1); },
    taskLookupTerminal,
    recoveryExhausted,
    resetRecoveryPoll: () => {
      if (task) recoveryPollRef.current = { taskId: task.taskId, attempts: 0 };
      setRecoveryExhausted(false);
      if (taskId) void loadTask(taskId, actorId, generation.current);
    },
    sessionChanged,
    previewLabels,
    previewResolutions,
    previewCatalogComplete,
    outcomeMessage,
    workspaceDraft,
    workspaceContent,
    workspaceDraftStatus: workspaceContentChanged && workspaceDraft.status === 'saved' ? 'unsaved' as const : workspaceDraft.status,
    beforeSwitch,
    retryCapabilities: loadCapabilities,
    // Owned edit state
    editFormOpen,
    setEditFormOpen,
    ownedEditPlans,
    ownedEditPlansTotal,
    ownedEditPlanPage,
    ownedEditPlansLoaded,
    ownedEditLoading,
    ownedEditPlanLoading,
    ownedEditError,
    ownedEditPlanId,
    ownedEditPlan,
    ownedEditMode,
    setOwnedEditMode,
    ownedEditAssisted,
    setOwnedEditAssisted,
    ownedEditGoal,
    setOwnedEditGoal,
    ownedEditPlacementIds,
    setOwnedEditPlacementIds,
    ownedEditTitle,
    setOwnedEditTitle,
    ownedEditGroupId,
    setOwnedEditGroupId,
    ownedEditOrder,
    setOwnedEditOrder,
    ownedEditConsent,
    setOwnedEditConsent,
    loadOwnedEditPlans,
    loadOwnedEditPlan,
    startOwnedRoadmapEdit,
    ownedEditPlacementLabel,
    moveOwnedEditPlacement: (index: number, dir: -1 | 1) => setOwnedEditOrder(cur => moveOperatorSkill(cur, index, dir)),
    backupConsentHelper: () => capabilities ? agentBackupConsent(capabilities, acceptedConsentVersion) : undefined,
  };
}
