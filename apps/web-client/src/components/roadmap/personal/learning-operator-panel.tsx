'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import type { ApiResponse, OperatorTaskView, PersonalRoadmapResolutions, RoadmapDataset, StartOperatorTaskInput } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { usePersonalActorId } from './personal-draft-provider';
import { PersonalRoadmapGraph } from './personal-roadmap-graph';
import { newPersonalCommandId, notifyPersonalRoadmapMutation, personalApi } from './personal-client';
import { canConfirmOperatorTask, canSendOperatorFeedback, isOperatorAuthContextChanged, isOperatorTaskActive, operatorAutoPollDelay, operatorCommandHasTask, operatorCommandRejectionMessage, operatorStorageKey, operatorTaskNeedsRecovery, operatorTraceSummary, readOperatorRecovery, type OperatorCapabilities, type OperatorPendingCommand } from './learning-operator-state';
import { searchCareerCatalog } from './personal-career-catalog-search';

const statusLabels: Record<OperatorTaskView['status'], string> = {
  QUEUED: 'Đang xếp hàng', RUNNING: 'Đang xử lý', WAITING_INPUT: 'Cần bạn bổ sung thông tin',
  WAITING_CONFIRMATION: 'Chờ bạn xác nhận', APPLY_QUEUED: 'Đã nhận xác nhận', VERIFYING: 'Đang kiểm tra kết quả',
  COMPLETED: 'Đã hoàn tất', PARTIAL: 'Cần kiểm tra kết quả', FAILED: 'Không thể hoàn tất', CANCELLED: 'Đã dừng', EXPIRED: 'Yêu cầu đã hết hạn',
};
const outcomeMessages: Record<string, string> = {
  OUTSIDE_SCOPE: 'Mục tiêu này nằm ngoài phạm vi hiện hỗ trợ. Không có lộ trình nào được lưu.',
  TIMEOUT: 'Yêu cầu hết thời gian xử lý. Chưa có lộ trình nào được xác minh là đã lưu.',
  BUDGET_EXHAUSTED: 'Yêu cầu chạm giới hạn xử lý. Không có lộ trình nào được lưu.',
  INVALID_INPUT: 'Yêu cầu không hợp lệ. Hãy chỉnh mục tiêu rồi thử lại.',
  BUSY: 'Hệ thống đang bận. Bạn có thể gửi yêu cầu mới sau.',
  UNAVAILABLE: 'Dữ liệu cần thiết hiện không khả dụng. Bạn có thể thử yêu cầu mới sau.',
  QUOTA_EXCEEDED: 'Yêu cầu đã chạm giới hạn xử lý. Hãy kiểm tra trạng thái trước khi tiếp tục.',
  PROVIDER_RATE_LIMITED: 'Nhà cung cấp đang giới hạn yêu cầu. Hãy kiểm tra trạng thái trước khi tiếp tục.',
  PROVIDER_TIMEOUT: 'Nhà cung cấp xử lý đã hết thời gian chờ. Hãy kiểm tra trạng thái; chưa thể xác minh kết quả đã lưu.',
  PROVIDER_NETWORK_ERROR: 'Không kết nối được với nhà cung cấp xử lý. Hãy kiểm tra trạng thái trước khi tiếp tục.',
  STALE_TASK: 'Yêu cầu đã thay đổi. Hãy tải trạng thái mới trước khi tiếp tục.',
  STALE_PROPOSAL: 'Đề xuất đã thay đổi. Hãy kiểm tra bản xem trước mới trước khi xác nhận.',
  UNKNOWN_OUTCOME: 'Chưa xác định được kết quả thao tác. Hãy kiểm tra trạng thái trước khi thử lại.',
  INTEGRITY_FAILURE: 'Không thể xác minh tính toàn vẹn của kết quả. Hãy kiểm tra trạng thái trước khi tiếp tục.',
};

export function LearningOperatorPanel({ initialTaskId, dataset }: { initialTaskId?: string; dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  return <LearningOperatorPanelForActor key={actorId ?? 'guest'} actorId={actorId} initialTaskId={initialTaskId} dataset={dataset} />;
}

function LearningOperatorPanelForActor({ actorId, initialTaskId, dataset }: { actorId: string | null; initialTaskId?: string; dataset: RoadmapDataset | null }) {
  const router = useRouter();
  const [capabilities, setCapabilities] = useState<OperatorCapabilities | null>(null);
  const [taskId, setTaskId] = useState(initialTaskId ?? '');
  const [task, setTask] = useState<OperatorTaskView | null>(null);
  const [goal, setGoal] = useState('');
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [skillQuery, setSkillQuery] = useState('');
  const [title, setTitle] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(!!actorId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [commandError, setCommandError] = useState('');
  const [pending, setPending] = useState<OperatorPendingCommand | null>(null);
  const [capabilityRetry, setCapabilityRetry] = useState(0);
  const [requestRecoveryId, setRequestRecoveryId] = useState('');
  const [recoveryRetry, setRecoveryRetry] = useState(0);
  const [recoveryNotFound, setRecoveryNotFound] = useState(false);
  const [taskLookupTerminal, setTaskLookupTerminal] = useState(false);
  const [recoveryExhausted, setRecoveryExhausted] = useState(false);
  const [sessionChanged, setSessionChanged] = useState(false);
  const generation = useRef(0);
  const actorRef = useRef(actorId);
  const sessionInvalidated = useRef(false);
  const notifiedReceipts = useRef(new Set<string>());
  const requests = useRef(new Set<AbortController>());
  const taskRef = useRef<OperatorTaskView | null>(null);
  const taskIdRef = useRef(initialTaskId ?? '');
  const initialTaskIdRef = useRef(initialTaskId);
  const proposalRevisionRef = useRef('');
  const commandInFlight = useRef<string | null>(null);
  const pendingCommandRef = useRef<OperatorPendingCommand | null>(null);
  const recoveryPollRef = useRef({ taskId: '', attempts: 0 });
  const refreshInFlight = useRef(false);

  const rememberTask = useCallback((id: string) => {
    setRequestRecoveryId(''); setRecoveryNotFound(false); setTaskLookupTerminal(false);
    taskIdRef.current = id;
    setTaskId(id);
    router.replace(`/my-roadmaps/operator?task=${encodeURIComponent(id)}`);
    if (!actorId) return;
    try { window.sessionStorage.setItem(operatorStorageKey(actorId), JSON.stringify({ taskId: id })); } catch { /* Task URL remains the durable recovery path. */ }
  }, [actorId, router]);

  const invalidateSession = useCallback(() => {
    if (sessionInvalidated.current) return;
    sessionInvalidated.current = true;
    generation.current += 1;
    for (const request of requests.current) request.abort();
    requests.current.clear();
    taskRef.current = null; taskIdRef.current = ''; pendingCommandRef.current = null;
    commandInFlight.current = null; proposalRevisionRef.current = '';
    setCapabilities(null); setTask(null); setTaskId(''); setGoal(''); setAnswer(''); setFeedback(''); setSkillQuery('');
    setTitle(''); setSelectedSkills([]); setPending(null); setConsent(false); setBusy(false);
    setError(''); setCommandError(''); setRequestRecoveryId(''); setRecoveryNotFound(false);
    setTaskLookupTerminal(false); setRecoveryExhausted(false); setLoading(false); setSessionChanged(true);
    router.replace('/my-roadmaps/operator');
  }, [router]);

  useEffect(() => {
    const actorRequests = requests.current;
    return () => {
      generation.current += 1;
      for (const request of actorRequests) request.abort();
      actorRequests.clear();
    };
  }, []);

  useEffect(() => {
    initialTaskIdRef.current = initialTaskId;
    const nextTaskId = initialTaskId ?? '';
    if (nextTaskId !== taskIdRef.current) {
      taskIdRef.current = nextTaskId;
      taskRef.current = null;
      proposalRevisionRef.current = '';
      pendingCommandRef.current = null;
      commandInFlight.current = null;
      setTask(null); setPending(null); setCommandError(''); setError(''); setAnswer(''); setFeedback(''); setTitle(''); setSelectedSkills([]); setSkillQuery(''); setTaskLookupTerminal(false); setRequestRecoveryId(''); setRecoveryNotFound(false);
      setRecoveryExhausted(false); recoveryPollRef.current = { taskId: nextTaskId, attempts: 0 };
      setTaskId(nextTaskId); setLoading(!!nextTaskId);
    }
  }, [initialTaskId]);

  useEffect(() => {
    if (!actorId) return;
    const actor = actorId;
    const run = generation.current;
    const request = new AbortController();
    const capabilityRequests = requests.current;
    capabilityRequests.add(request);
    let active = true;
    void personalApi<OperatorCapabilities>('/api/learning-operator/capabilities', { signal: request.signal }, actor).then((result) => {
      if (!active || actorRef.current !== actor || generation.current !== run) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (result.success && result.data) {
        setCapabilities(result.data);
        if (!initialTaskIdRef.current && !taskIdRef.current) {
          try {
            const key = operatorStorageKey(actor);
            const raw = window.sessionStorage.getItem(key);
            const recovered = readOperatorRecovery(raw);
            if (raw && !recovered) window.sessionStorage.removeItem(key);
            if (recovered?.taskId) { taskIdRef.current = recovered.taskId; setTaskId(recovered.taskId); router.replace(`/my-roadmaps/operator?task=${encodeURIComponent(recovered.taskId)}`); }
            else if (recovered?.requestId) { setRequestRecoveryId(recovered.requestId); setRecoveryNotFound(false); }
          } catch { /* URL recovery remains available when session storage is blocked. */ }
        }
        setError('');
      } else { setCapabilities(null); setError(result.message); }
      setLoading(false);
    }).catch(() => { if (active && actorRef.current === actor && generation.current === run) { setError('Không tải được trạng thái trợ lý.'); setLoading(false); } }).finally(() => capabilityRequests.delete(request));
    return () => { active = false; request.abort(); capabilityRequests.delete(request); };
  }, [actorId, capabilityRetry, router, invalidateSession]);

  function retryCapabilities() {
    setLoading(true);
    setCapabilityRetry((count) => count + 1);
  }

  const applyTaskView = useCallback((view: OperatorTaskView) => {
    if (view.taskId !== taskIdRef.current) return;
    const current = taskRef.current;
    if (current?.taskId === view.taskId && view.revision < current.revision) return;
    taskRef.current = view;
    setTask(view);
    const proposalKey = view.proposal ? `${view.proposal.operationId}:${view.proposal.revision}` : '';
    if (proposalKey !== proposalRevisionRef.current) {
      proposalRevisionRef.current = proposalKey;
      setTitle(view.proposal?.title ?? '');
      setSelectedSkills(view.proposal?.skillRoadmapIds ?? []);
    }
    const expectedRevision = pendingCommandRef.current?.body.expectedTaskRevision;
    if (typeof expectedRevision === 'number' && view.revision > expectedRevision) {
      pendingCommandRef.current = null;
      setPending(null);
      setCommandError('');
    }
    if (!isOperatorTaskActive(view) && !operatorTaskNeedsRecovery(view)) {
      pendingCommandRef.current = null;
      setPending(null);
    }
  }, []);

  const loadTask = useCallback(async (actor: string, id: string, run: number, signal?: AbortSignal): Promise<boolean> => {
    const request = new AbortController();
    const abort = () => request.abort();
    signal?.addEventListener('abort', abort, { once: true });
    requests.current.add(request);
    let result: ApiResponse<OperatorTaskView>;
    try {
      result = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${encodeURIComponent(id)}`, { signal: request.signal }, actor);
    } finally {
      signal?.removeEventListener('abort', abort);
      requests.current.delete(request);
    }
    if (signal?.aborted) return false;
    if (actorRef.current !== actor || generation.current !== run) return false;
    if (id !== taskIdRef.current) return false;
    if (isOperatorAuthContextChanged(result)) { invalidateSession(); return false; }
    if (!result.success || !result.data) {
      setError(result.message); setLoading(false);
      setTaskLookupTerminal(result.code === 403 || result.code === 404);
      return false;
    }
    setTaskLookupTerminal(false);
    applyTaskView(result.data); setError(''); setLoading(false);
    return true;
  }, [applyTaskView, invalidateSession]);

  const refreshTask = useCallback(async () => {
    if (!actorId || !taskId || refreshInFlight.current || commandInFlight.current || sessionInvalidated.current) return;
    const actor = actorId;
    const id = taskId;
    const run = generation.current;
    refreshInFlight.current = true;
    setLoading(true);
    try { await loadTask(actor, id, run); }
    finally { refreshInFlight.current = false; setLoading(false); }
  }, [actorId, taskId, loadTask]);

  useEffect(() => {
    if (!actorId || !taskId || taskLookupTerminal || recoveryExhausted) return;
    const actor = actorId;
    const run = generation.current;
    let timer: ReturnType<typeof setTimeout>;
    let currentRequest: AbortController | null = null;
    let attempt = 0;
    let failedReads = 0;
    let active = true;
    if (recoveryPollRef.current.taskId !== taskId) recoveryPollRef.current = { taskId, attempts: 0 };
    const loadedTask = taskRef.current;
    const waitingForInput = !!loadedTask && !operatorTaskNeedsRecovery(loadedTask)
      && (loadedTask.status === 'WAITING_INPUT' || loadedTask.status === 'WAITING_CONFIRMATION');
    if (waitingForInput) {
      const onWake = () => { if (document.visibilityState === 'visible') void refreshTask(); };
      window.addEventListener('focus', onWake);
      document.addEventListener('visibilitychange', onWake);
      return () => { active = false; window.removeEventListener('focus', onWake); document.removeEventListener('visibilitychange', onWake); };
    }
    const poll = async () => {
      if (!active || document.visibilityState !== 'visible') { timer = setTimeout(poll, 1000); return; }
      currentRequest = new AbortController();
      const readSucceeded = await loadTask(actor, taskId, run, currentRequest.signal);
      currentRequest = null;
      if (!active || actorRef.current !== actor || generation.current !== run) return;
      failedReads = readSucceeded ? 0 : failedReads + 1;
      const current = taskRef.current;
      const readbackUnresolved = current ? operatorTaskNeedsRecovery(current) : false;
      if (current && !isOperatorTaskActive(current) && !readbackUnresolved) return;
      if (readbackUnresolved) {
        recoveryPollRef.current.attempts += 1;
        if (recoveryPollRef.current.attempts >= 10) { setRecoveryExhausted(true); return; }
      } else if (current) {
        recoveryPollRef.current.attempts = 0;
        setRecoveryExhausted(false);
      }
      const delay = readbackUnresolved ? 15_000 : operatorAutoPollDelay(current, attempt++, failedReads);
      if (delay !== null) timer = setTimeout(poll, delay);
    };
    if (!loadedTask) void poll();
    else {
      const delay = operatorAutoPollDelay(loadedTask, 0);
      if (delay !== null) timer = setTimeout(poll, delay);
    }
    return () => { active = false; clearTimeout(timer); currentRequest?.abort(); };
  }, [actorId, taskId, loadTask, refreshTask, task?.status, taskLookupTerminal, recoveryExhausted]);

  useEffect(() => {
    if (!actorId || !requestRecoveryId || taskId || recoveryNotFound) return;
    const actor = actorId;
    const run = generation.current;
    const request = new AbortController();
    const recoveryRequests = requests.current;
    recoveryRequests.add(request);
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lookup = async (attempt: number) => {
      if (!active) return;
      if (attempt > 0) await new Promise<void>((resolve) => { timer = setTimeout(resolve, Math.min(4000, 1000 * 2 ** (attempt - 1))); });
      if (!active) return;
      const result = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks?requestId=${encodeURIComponent(requestRecoveryId)}`, { signal: request.signal }, actor);
      if (!active || actorRef.current !== actor || generation.current !== run) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (result.success && result.data) {
        setRequestRecoveryId(''); setRecoveryNotFound(false);
        rememberTask(result.data.taskId);
        applyTaskView(result.data);
        setError(''); setLoading(false);
        return;
      }
      if (result.code === 404) {
        setRecoveryNotFound(true); setLoading(false);
        return;
      }
      if (result.code === 403 || attempt >= 3) {
        setError(result.code === 403 ? 'Không thể khôi phục yêu cầu với tài khoản hiện tại.' : 'Chưa thể kiểm tra yêu cầu đã gửi. Hãy thử lại hoặc tạo yêu cầu mới.');
        setLoading(false);
        return;
      }
      return lookup(attempt + 1);
    };
    void lookup(0).catch(() => {
      if (active && actorRef.current === actor && generation.current === run) { setError('Chưa thể kiểm tra yêu cầu đã gửi. Hãy thử lại hoặc tạo yêu cầu mới.'); setLoading(false); }
    }).finally(() => recoveryRequests.delete(request));
    return () => { active = false; if (timer) clearTimeout(timer); request.abort(); recoveryRequests.delete(request); };
  }, [actorId, requestRecoveryId, recoveryRetry, taskId, recoveryNotFound, applyTaskView, rememberTask, invalidateSession]);

  function startAnotherTask() {
    if (actorId) {
      try { window.sessionStorage.removeItem(operatorStorageKey(actorId)); } catch { /* URL is still cleared below. */ }
    }
    taskIdRef.current = '';
    taskRef.current = null;
    pendingCommandRef.current = null;
    proposalRevisionRef.current = '';
    setTaskId(''); setTask(null); setPending(null); setError(''); setCommandError(''); setRequestRecoveryId(''); setRecoveryNotFound(false); setTaskLookupTerminal(false); setRecoveryExhausted(false);
    setGoal(''); setAnswer(''); setFeedback(''); setTitle(''); setSelectedSkills([]); setSkillQuery(''); setConsent(false);
    router.replace('/my-roadmaps/operator');
  }

  async function send(command: OperatorPendingCommand, actor: string, run: number) {
    if (sessionInvalidated.current) return;
    if (commandInFlight.current) return;
    if (pendingCommandRef.current && pendingCommandRef.current !== command && !command.path.endsWith('/cancel')) return;
    const requestId = typeof command.body.requestId === 'string' ? command.body.requestId : '';
    commandInFlight.current = requestId || 'command';
    pendingCommandRef.current = command;
    setBusy(true); setError(''); setCommandError(''); setPending(command);
    const request = new AbortController();
    requests.current.add(request);
    const result = await personalApi<OperatorTaskView | { taskId: string; revision: number; status: string }>(command.path, { method: 'POST', body: JSON.stringify(command.body), signal: request.signal }, actor);
    requests.current.delete(request);
    if (commandInFlight.current === (requestId || 'command')) commandInFlight.current = null;
    if (actorRef.current !== actor || generation.current !== run) return;
    if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
    setBusy(false);
    if (!result.success || !result.data) {
      const rejection = operatorCommandRejectionMessage(result.code, result.data);
      if (!rejection) { setCommandError(result.message); return; }
      pendingCommandRef.current = null; setPending(null); setCommandError(rejection);
      if (command.path === '/api/learning-operator/tasks' && requestId) {
        try {
          const key = operatorStorageKey(actor);
          if (readOperatorRecovery(window.sessionStorage.getItem(key))?.requestId === requestId) window.sessionStorage.removeItem(key);
        } catch { /* A definitive rejection does not need request-id recovery. */ }
      }
      if (taskIdRef.current) void loadTask(actor, taskIdRef.current, run);
      return;
    }
    pendingCommandRef.current = null; setPending(null);
    const data = result.data;
    if (!operatorCommandHasTask(data)) {
      if (command.path.endsWith('/input')) { setAnswer(''); setFeedback(''); }
      rememberTask(data.taskId);
      taskRef.current = null; setTask(null);
      void loadTask(actor, data.taskId, run);
      return;
    }
    applyTaskView(data);
    void loadTask(actor, data.taskId, run);
  }

  function command(path: string, body: Record<string, unknown>) {
    if (!actorId) return;
    void send({ path, body }, actorId, generation.current);
  }

  async function startGoal() {
    if (sessionInvalidated.current || !actorId || !capabilities || !goal.trim()) return;
    if (!capabilities.termsVersion) { setCommandError('Chưa có phiên bản đồng ý hợp lệ cho cấu hình hiện tại.'); return; }
    const body: StartOperatorTaskInput = {
      requestId: newPersonalCommandId(), kind: 'GOAL_TO_SKILLS', goal: goal.trim(),
      consent: { accepted: true, profileVersion: capabilities.profileVersion, termsVersion: capabilities.termsVersion },
    };
    try { window.sessionStorage.setItem(operatorStorageKey(actorId), JSON.stringify({ requestId: body.requestId })); } catch { /* The requestId remains in memory and can be retried while this tab stays open. */ }
    await send({ path: '/api/learning-operator/tasks', body: body as unknown as Record<string, unknown> }, actorId, generation.current);
  }

  function reviseProposal() {
    if (!actorId || !task || !task.proposal) return;
    const body = { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision,
      ...(title.trim() !== task.proposal.title ? { title: title.trim() } : {}),
      ...(selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|') ? { skillRoadmapIds: selectedSkills } : {}) };
    if (Object.keys(body).length <= 2) return;
    command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/proposal`, body);
  }

  const retry = () => { if (actorId && pendingCommandRef.current) void send(pendingCommandRef.current, actorId, generation.current); };
  const outcome = task?.outcome;
  const completeReadback = outcome && 'kind' in outcome && typeof outcome.kind === 'string' && outcome.kind === 'COMPLETE';
  const verifiedApplied = outcome && 'kind' in outcome && typeof outcome.kind === 'string'
    && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(outcome.kind);
  const planId = outcome && 'planId' in outcome && typeof outcome.planId === 'string' ? outcome.planId : undefined;
  const outcomeLabel = outcome && 'kind' in outcome && typeof outcome.kind === 'string'
    ? outcome.kind : outcome && 'reason' in outcome && typeof outcome.reason === 'string' ? outcome.reason : '';
  const outcomeMessage = outcomeMessages[outcomeLabel.toUpperCase()] ?? (outcomeLabel ? 'Yêu cầu đã kết thúc mà chưa có lộ trình nào được xác minh là đã lưu.' : 'Kiểm tra trạng thái trước khi tiếp tục.');
  const documentData = task?.proposal?.document;
  const proposalEdited = !!task?.proposal && (title.trim() !== task.proposal.title
    || selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|'));
  const skillResults = useMemo(() => dataset && capabilities
    ? searchCareerCatalog(dataset, skillQuery, 8, { roadmapIds: capabilities.manifestIds, includeItems: false }) : [],
  [dataset, capabilities, skillQuery]);
  const selectedSkillLabels = new Map((dataset?.roadmaps ?? []).map((roadmap) => [roadmap.id, roadmap.title]));
  const previewLabels = Object.fromEntries((documentData?.placements ?? []).map((placement) => {
    const ref = placement.ref;
    return [placement.id, ref.kind === 'CANONICAL'
      ? dataset?.items.find((item) => item.id === ref.itemId)?.title ?? placement.context
      : documentData?.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? placement.context];
  }));
  const previewResolutions: PersonalRoadmapResolutions[] = [...new Set((documentData?.placements ?? []).flatMap((placement) => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []))]
    .map((itemId) => { const item = dataset?.items.find((candidate) => candidate.id === itemId); return item ? { itemId, state: 'AVAILABLE', title: item.title } : { itemId, state: 'UNAVAILABLE' }; });
  const previewCatalogComplete = !!dataset
    && !!task?.proposal
    && [...task.proposal.skillRoadmapIds, ...selectedSkills].every((id) => dataset.roadmaps.some((roadmap) => roadmap.id === id && (roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW')))
    && previewResolutions.every((resolution) => resolution.state === 'AVAILABLE');

  function openPreviewItem(placementId: string) {
    const placement = documentData?.placements.find((item) => item.id === placementId);
    const ref = placement?.ref;
    if (!placement || !ref || ref.kind !== 'CANONICAL') return;
    const roadmap = (dataset?.roadmaps ?? []).find((candidate) => task?.proposal?.skillRoadmapIds.includes(candidate.id)
      && candidate.placements.some((item) => item.itemId === ref.itemId))
      ?? (dataset?.roadmaps ?? []).find((candidate) => candidate.placements.some((item) => item.itemId === ref.itemId));
    router.push(roadmap
      ? `/roadmaps/${encodeURIComponent(roadmap.slug)}/items/${encodeURIComponent(ref.itemId)}`
      : '/roadmaps');
  }

  useEffect(() => {
    if (!actorId || !task?.proposal || !verifiedApplied) return;
    const verifiedPlanId = planId ?? task.proposal.archive?.planId;
    const kind = 'lifecycle';
    if (!verifiedPlanId) return;
    const key = `${actorId}:${task.proposal.operationId}:${task.proposal.revision}`;
    if (notifiedReceipts.current.has(key)) return;
    notifiedReceipts.current.add(key);
    notifyPersonalRoadmapMutation(actorId, { kind, planId: verifiedPlanId });
  }, [actorId, task, verifiedApplied, planId]);

  if (sessionChanged) return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8"><PublicState variant="error" title="Phiên đăng nhập đã thay đổi" description="Đã ẩn dữ liệu của phiên cũ và dừng gửi thao tác từ trang này. Yêu cầu đã gửi có thể vẫn đang được máy chủ xử lý; tải lại trang để tiếp tục với tài khoản hiện tại." action={<Button onClick={() => window.location.reload()}>Tải lại trang</Button>} /></PublicPageShell>;

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title="Tạo lộ trình theo mục tiêu" description="Chọn Skill công khai từ catalog, xem trước nội dung và xác nhận trước khi lưu vào lộ trình cá nhân." />
    {loading && !capabilities && !taskId && !requestRecoveryId ? <PublicState variant="loading" title="Đang kiểm tra quyền sử dụng" /> : !actorId ? <PublicState variant="error" title="Cần đăng nhập" description="Đăng nhập để tạo và lưu lộ trình cá nhân." action={<Button asChild><Link href={`/login?returnTo=${encodeURIComponent(taskId ? `/my-roadmaps/operator?task=${taskId}` : '/my-roadmaps/operator')}`}>Đăng nhập</Link></Button>} /> : error && !capabilities && !taskId && !requestRecoveryId ? <PublicState variant="error" title="Chưa tải được trạng thái" description={error} action={<Button variant="outline" onClick={retryCapabilities}>Tải lại</Button>} /> : !capabilities?.enabled && !taskId && !requestRecoveryId ? <PublicState title="Tính năng hiện chưa khả dụng" description="Bạn vẫn có thể tạo lộ trình theo cách thủ công." action={<Button asChild variant="outline"><Link href="/my-roadmaps/new">Tạo lộ trình thủ công</Link></Button>} /> : <>
      {requestRecoveryId && <Alert variant="warning"><AlertTitle>{recoveryNotFound ? 'Chưa tìm thấy yêu cầu đã gửi' : 'Đang khôi phục yêu cầu đã gửi'}</AlertTitle><AlertDescription>{recoveryNotFound ? 'Máy chủ chưa thấy tác vụ cho mã này. Yêu cầu gửi trước đó có thể vẫn đang được tiếp nhận; tra lại trước khi quyết định tạo yêu cầu khác.' : 'Chỉ dùng mã yêu cầu để kiểm tra xem máy chủ đã nhận tác vụ chưa. Nếu kiểm tra tạm thời thất bại, có thể thử lại; trang chưa gửi yêu cầu mới.'}</AlertDescription><div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setError(''); setLoading(true); setRecoveryNotFound(false); setRecoveryRetry((count) => count + 1); }}>Tra lại yêu cầu</Button>{recoveryNotFound && capabilities?.enabled && <Button variant="outline" onClick={startAnotherTask}>Tạo yêu cầu mới dù trạng thái cũ chưa rõ</Button>}</div></Alert>}
      {!taskId && !requestRecoveryId && capabilities?.enabled && <Card className="glass-panel"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Sparkles aria-hidden="true" />Mục tiêu học tập</CardTitle></CardHeader><CardContent className="grid gap-4">
        <label htmlFor="operator-goal" className="grid gap-2 text-sm font-medium">Bạn muốn học hoặc đạt được điều gì?<Textarea id="operator-goal" maxLength={4000} rows={5} value={goal} onChange={(event) => setGoal(event.target.value)} disabled={busy || !!pending} placeholder="Ví dụ: Tôi muốn xây dựng nền tảng để ứng tuyển vị trí frontend developer." /></label>
        <details className="rounded-xl border border-border p-4 text-sm"><summary className="cursor-pointer font-medium">Cách xử lý thông tin và giới hạn</summary><div className="mt-3 grid gap-2 text-muted-foreground"><p>{capabilities.disclosure ?? 'Mục tiêu được dùng trong phiên này để chọn Skill phù hợp. Không lưu nội dung mục tiêu vào trình duyệt sau khi đóng trang.'}</p><p>Đề xuất tối đa {capabilities.bounds.skills} Skill; bạn xem lại nội dung và xác nhận trước khi lưu. Có thể dừng yêu cầu đang chạy.</p><p>Chế độ hiện tại: {capabilities.providerEnabled ? `${capabilities.provider} · ${capabilities.model ?? 'mô hình đã cấu hình'}` : 'xử lý kỹ thuật theo cấu hình hiện tại'}.</p></div></details>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 accent-primary" checked={consent} disabled={busy || !!pending} onChange={(event) => setConsent(event.target.checked)} /><span>Tôi đồng ý dùng mục tiêu trên cho yêu cầu này và sẽ xem lại đề xuất trước khi lưu.</span></label>
        {(commandError || error) && <p role="alert" className="text-sm text-destructive">{commandError || error}{pending && <> <Button variant="link" onClick={retry}>Thử lại cùng yêu cầu</Button></>}</p>}
        <Button disabled={busy || !!pending || !goal.trim() || !consent || !capabilities.termsVersion} onClick={() => void startGoal()} loading={busy}>{busy ? 'Đang gửi yêu cầu…' : 'Tìm Skill phù hợp'}</Button>
      </CardContent></Card>}
      {taskId && capabilities && !capabilities.enabled && <Alert variant="warning"><AlertTitle>Operator hiện đã tắt</AlertTitle><AlertDescription>Trang vẫn đọc trạng thái và cho phép dừng hoặc khôi phục yêu cầu hiện có. Có thể dùng lộ trình thủ công trong thời gian này.</AlertDescription></Alert>}
      {taskId && error && !capabilities && <Alert variant="warning"><AlertTitle>Chưa tải được quyền và cấu hình</AlertTitle><AlertDescription>{error} <Button variant="link" onClick={retryCapabilities}>Thử tải lại</Button></AlertDescription></Alert>}
      {taskId && <Card className="glass-panel"><CardHeader><CardTitle>Yêu cầu học tập</CardTitle></CardHeader><CardContent className="grid gap-4">
        {task ? <><p role="status" className="flex items-center gap-2 text-sm"><span className="size-2 rounded-full bg-primary" aria-hidden="true" />{statusLabels[task.status]}</p>{(task.status === 'WAITING_INPUT' || task.status === 'WAITING_CONFIRMATION') && <Button className="w-fit" variant="outline" disabled={loading || busy} loading={loading} onClick={() => void refreshTask()}>Kiểm tra trạng thái</Button>}
          {task.reviewedGoal && <section className="grid gap-1 rounded-lg border border-border bg-muted/30 p-3"><h2 className="text-sm font-medium">Mục tiêu đã gửi</h2><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{task.reviewedGoal}</p></section>}
          {task.executionMode === 'OPERATOR' && task.conversation?.length ? <section className="grid gap-3 rounded-lg border border-border bg-muted/20 p-4" aria-label="Trao đổi trước đây"><h2 className="text-sm font-semibold">Trao đổi trước đây</h2><ol className="grid gap-3">{task.conversation.map((turn, index) => <li key={`${index}-${turn.question}`} className="grid gap-2 text-sm"><div><h3 className="font-medium">Câu hỏi</h3><p className="whitespace-pre-wrap break-words text-muted-foreground">{turn.question}</p></div><div><h3 className="font-medium">Phản hồi của bạn</h3><p className="whitespace-pre-wrap break-words text-muted-foreground">{turn.answer}</p></div></li>)}</ol></section> : null}
          {task.question && !(task.executionMode === 'OPERATOR' && task.status === 'WAITING_CONFIRMATION') && <><label htmlFor="operator-answer" className="grid gap-2 text-sm font-medium">{task.question}<Textarea id="operator-answer" maxLength={4000} rows={3} value={answer} onChange={(event) => setAnswer(event.target.value)} disabled={!capabilities?.enabled || !!pending || taskLookupTerminal} /></label><Button disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal || !answer.trim()} loading={busy} onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/input`, { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision, answer: answer.trim() })}>Gửi thông tin</Button></>}
          {canSendOperatorFeedback(task) && <section className="grid gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4" aria-labelledby="operator-feedback-heading"><div><h2 id="operator-feedback-heading" className="font-medium">Điều chỉnh đề xuất</h2><p id="operator-feedback-prompt" className="mt-1 text-sm text-muted-foreground">{task.question}</p></div><label htmlFor="operator-feedback" className="grid gap-2 text-sm font-medium">Phản hồi bằng ngôn ngữ tự nhiên<Textarea id="operator-feedback" aria-describedby="operator-feedback-prompt" maxLength={4000} rows={3} value={feedback} onChange={(event) => setFeedback(event.target.value)} disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal} placeholder="Mô tả điều bạn muốn thay đổi…" /></label><Button className="w-fit" disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal || !feedback.trim()} loading={busy} onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/input`, { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision, answer: feedback.trim() })}>Gửi phản hồi</Button></section>}
          {task.executionMode === 'OPERATOR' && task.toolTrace.length > 0 && <details className="rounded-lg border border-border p-4 text-sm"><summary className="cursor-pointer font-medium">Các bước đã thực hiện ({task.toolTrace.length})</summary><ol className="mt-3 grid gap-2">{task.toolTrace.map((trace, index) => <li key={`${index}-${trace.name}`}>{operatorTraceSummary(trace)}</li>)}</ol></details>}
          {task.proposal && <section className="grid gap-4" aria-labelledby="operator-preview-heading"><div><h2 id="operator-preview-heading" className="font-semibold">{task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Kiểm tra yêu cầu lưu trữ' : 'Xem trước đề xuất'}</h2><p className="mt-1 text-sm text-muted-foreground">{task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Yêu cầu chỉ áp dụng cho lộ trình do yêu cầu này tạo ra.' : 'Đề xuất chỉ đọc cho đến khi bạn xác nhận. Mọi chỉnh sửa sẽ được máy chủ xem trước lại.'}</p></div>
            {task.kind === 'GOAL_TO_SKILLS' && <>
              <label htmlFor="operator-title" className="grid gap-2 text-sm font-medium">Tên lộ trình<Input id="operator-title" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} disabled={task.status !== 'WAITING_CONFIRMATION' || !capabilities?.enabled || !!pending || taskLookupTerminal} /></label>
              <fieldset disabled={taskLookupTerminal} className="grid gap-3 disabled:opacity-70" aria-labelledby="operator-skills-heading"><legend id="operator-skills-heading" className="text-sm font-medium">Skill được chọn (tối đa {capabilities?.bounds.skills ?? 3})</legend><ul className="grid gap-2">{selectedSkills.map((id) => <li key={id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"><span className="min-w-0"><span className="block break-words text-sm font-medium">{selectedSkillLabels.get(id) ?? id}</span><span className="block break-all text-xs text-muted-foreground">{id}</span></span><Button type="button" size="sm" variant="outline" disabled={task.status !== 'WAITING_CONFIRMATION' || !capabilities?.enabled || !!pending} onClick={() => setSelectedSkills((current) => current.filter((item) => item !== id))}>Bỏ chọn<span className="sr-only"> {selectedSkillLabels.get(id) ?? id}</span></Button></li>)}</ul>{!dataset && <p role="alert" className="text-sm text-destructive">Chưa tải được catalog công khai; không thể thêm hoặc thay thế Skill.</p>}<label htmlFor="operator-skill-search" className="grid gap-2 text-sm font-medium">Tìm Skill để bổ sung hoặc thay thế<Input id="operator-skill-search" value={skillQuery} onChange={(event) => setSkillQuery(event.target.value)} autoComplete="off" maxLength={100} disabled={task.status !== 'WAITING_CONFIRMATION' || !capabilities?.enabled || !!pending || !dataset} placeholder="Ví dụ: SQL, Docker" /></label>{skillQuery.trim().length >= 2 && <ul aria-label="Kết quả Skill công khai" className="grid gap-2">{skillResults.map((result) => { const selected = selectedSkills.includes(result.id); const unavailableAtLimit = !selected && selectedSkills.length >= (capabilities?.bounds.skills ?? 3); return <li key={result.id}><label className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 text-left text-sm hover:border-primary/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"><span className="flex min-w-0 items-start gap-3"><input type="checkbox" aria-label={result.label} checked={selected} disabled={task.status !== 'WAITING_CONFIRMATION' || !capabilities?.enabled || !!pending || unavailableAtLimit} onChange={() => setSelectedSkills((current) => selected ? current.filter((id) => id !== result.id) : [...current, result.id])} className="mt-1 size-4 shrink-0 accent-primary" /><span className="min-w-0"><span className="block font-medium">{result.label}</span><span className="block text-xs text-muted-foreground">{result.detail}</span></span></span><span aria-hidden="true">{selected ? 'Đã chọn' : 'Chọn'}</span></label></li>; })}{!skillResults.length && <li className="text-sm text-muted-foreground">Không tìm thấy Skill công khai trong phạm vi hiện tại.</li>}</ul>}<p className="text-xs text-muted-foreground">Chỉ các roadmap kỹ năng công khai trong manifest hiện tại mới xuất hiện. Mọi thay đổi cần được máy chủ xem trước lại.</p></fieldset>
              {!previewCatalogComplete && <Alert variant="warning"><AlertTitle>Chưa thể kiểm tra đầy đủ catalog công khai</AlertTitle><AlertDescription>Thiếu catalog hoặc một số Skill/nội dung không còn được phân giải. Hãy thử tải lại sau khi catalog khả dụng; không thể xác nhận khi tên và phạm vi của bản xem trước chưa được kiểm tra đầy đủ.</AlertDescription></Alert>}
              {dataset && <section aria-label="Phạm vi Skill từ catalog công khai" className="grid gap-3 rounded-xl border border-border p-4"><h3 className="font-medium">Phạm vi Skill và nội dung cần lưu ý</h3>{selectedSkills.map((id) => { const roadmap = dataset.roadmaps.find((item) => item.id === id); if (!roadmap) return <p key={id} className="text-sm text-destructive">Không tìm thấy Skill {id} trong catalog công khai.</p>; const gaps = roadmap.coverageManifest.requirements.filter((requirement) => requirement.status === 'MISSING' || requirement.status === 'PARTIAL'); return <article key={id} className="grid gap-2 border-t border-border pt-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium">{roadmap.title}</h4><span className="rounded-full bg-muted px-2 py-1 text-xs">Trạng thái catalog: {roadmap.status}</span></div><p><strong>Đối tượng:</strong> {roadmap.scope.audience}</p><p><strong>Trong phạm vi:</strong> {roadmap.scope.inScope.join(' · ') || 'Chưa mô tả'}</p><p><strong>Ngoài phạm vi:</strong> {roadmap.scope.outOfScope.join(' · ') || 'Chưa nêu'}</p>{roadmap.scope.entryAssumptions.length > 0 && <p><strong>Giả định đầu vào:</strong> {roadmap.scope.entryAssumptions.join(' · ')}</p>}<div><strong>Khoảng trống công khai:</strong> {gaps.length ? gaps.map((gap) => `${gap.topic} (${gap.status})`).join(' · ') : 'Catalog không đánh dấu chủ đề MISSING/PARTIAL.'}</div></article>; })}<p className="text-xs text-muted-foreground">Đây là phạm vi và mức bao phủ do catalog công khai công bố, không phải tiến độ học cá nhân.</p></section>}
              {documentData && <PersonalRoadmapGraph document={documentData} labels={previewLabels} savedPlacementIds={new Set(documentData.placements.map((placement) => placement.id))} resolutions={previewResolutions} onOpen={openPreviewItem} layout="sections" />}
            </>}
            {task.proposal.reasonClaims?.length ? <details className="rounded-xl border border-border p-4 text-sm"><summary className="cursor-pointer font-medium">Căn cứ lựa chọn</summary><ul className="mt-3 grid gap-2">{task.proposal.reasonClaims.map((claim, index) => <li key={`${claim.text}-${index}`}><p>{claim.text}</p><p className="text-xs text-muted-foreground">Nguồn: {claim.sourceRefs.join(', ')}</p></li>)}</ul></details> : null}
            {task.proposal.archive && <Alert variant="warning"><AlertTitle>Xác nhận lưu trữ lộ trình đã tạo</AlertTitle><AlertDescription><p>{task.proposal.archive.title} · phiên bản {task.proposal.archive.revision}</p><p className="mt-1">Lộ trình được lưu trữ qua thao tác của chủ sở hữu và có thể khôi phục từ danh sách đã lưu trữ.</p><ul className="mt-3 grid gap-1">{([
              ['documentChanged', 'Nội dung lộ trình đã được chỉnh sửa'], ['localStateChanged', 'Ghi chú hoặc trạng thái cá nhân đã thay đổi'],
              ['learningProgressChanged', 'Tiến độ học đã thay đổi'], ['titleChanged', 'Tên lộ trình đã thay đổi'],
            ] as const).map(([key, label]) => <li key={key}>{label}: <strong>{task.proposal!.archive!.changesSinceCreate[key] ? 'Có' : 'Không'}</strong></li>)}</ul></AlertDescription></Alert>}
            {task.status === 'WAITING_CONFIRMATION' && <div className="flex flex-wrap gap-2">{capabilities && !capabilities.allowApply && <p role="status" className="w-full text-sm text-muted-foreground">{task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Chính sách hiện tại chưa cho phép lưu trữ lộ trình này.' : 'Chính sách hiện tại chưa cho phép lưu lộ trình từ đề xuất này.'}</p>}{task.kind === 'GOAL_TO_SKILLS' && <Button variant="outline" disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal || !title.trim() || selectedSkills.length === 0 || !proposalEdited} loading={busy} onClick={reviseProposal}>Cập nhật bản xem trước</Button>}<Button disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal || !canConfirmOperatorTask(task, capabilities?.allowApply === true) || task.kind === 'GOAL_TO_SKILLS' && (!previewCatalogComplete || proposalEdited)} loading={busy} onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/confirm`, { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision, operationId: task.proposal!.operationId, proposalRevision: task.proposal!.revision, recipeHash: task.proposal!.recipeHash, effectiveHash: task.proposal!.effectiveHash })}>{task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Xác nhận lưu trữ' : 'Xác nhận và lưu lộ trình'}</Button></div>}
          </section>}
          {task.kind === 'GOAL_TO_SKILLS' && completeReadback && planId && <div role="status" className="grid gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4"><p className="flex items-center gap-2 font-medium"><CheckCircle2 aria-hidden="true" />Đã lưu và kiểm tra lộ trình cá nhân.</p><Button asChild><Link href={`/my-roadmaps/${encodeURIComponent(planId)}`}>Mở lộ trình</Link></Button><Button variant="outline" disabled={busy || !capabilities?.enabled || taskLookupTerminal} onClick={() => command('/api/learning-operator/tasks', { requestId: newPersonalCommandId(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: task.taskId })}>Lưu trữ lộ trình đã tạo</Button></div>}
          {task.kind === 'ARCHIVE_CREATED_PLAN' && completeReadback && <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm"><p className="font-medium">Đã lưu trữ lộ trình này. Bạn có thể khôi phục từ danh sách lộ trình đã lưu trữ.</p><div className="mt-3 flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/my-roadmaps?status=ARCHIVED">Mở danh sách đã lưu trữ</Link></Button><Button variant="outline" onClick={startAnotherTask}>Tạo yêu cầu mới</Button></div></div>}
          {task.kind === 'GOAL_TO_SKILLS' && completeReadback && <Button className="w-fit" variant="outline" onClick={startAnotherTask}>Tạo yêu cầu mới</Button>}
          {(outcome && !completeReadback || operatorTaskNeedsRecovery(task)) && <Alert variant="warning"><AlertTitle>{verifiedApplied ? 'Đã áp dụng nhưng dữ liệu đã thay đổi sau đó' : operatorTaskNeedsRecovery(task) ? 'Chưa xác minh đầy đủ kết quả' : 'Yêu cầu chưa lưu lộ trình'}</AlertTitle><AlertDescription><p>{verifiedApplied ? 'Lộ trình đã được áp dụng nhưng dữ liệu thay đổi sau đó; hãy kiểm tra bản hiện tại.' : outcomeMessage}</p>{verifiedApplied && planId && <Button asChild variant="outline" className="mt-2"><Link href={`/my-roadmaps/${encodeURIComponent(planId)}`}>Mở lộ trình đã lưu</Link></Button>}</AlertDescription></Alert>}
          {operatorTaskNeedsRecovery(task) && <><p role="status" className="text-sm text-muted-foreground">{recoveryExhausted ? 'Đã dừng việc tự động kiểm tra sau nhiều lần. Có thể kiểm tra lại thủ công khi cần.' : 'Đang kiểm tra kết quả để xác minh trạng thái cuối.'}</p><Button variant="outline" disabled={loading || busy} loading={loading} onClick={() => { recoveryPollRef.current = { taskId: task.taskId, attempts: 0 }; setRecoveryExhausted(false); void refreshTask(); }}>Kiểm tra trạng thái lại</Button></>}
          {isOperatorTaskActive(task) && <Button variant="outline" disabled={busy || taskLookupTerminal} onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/cancel`, { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision })}>Dừng yêu cầu</Button>}
          {!isOperatorTaskActive(task) && !operatorTaskNeedsRecovery(task) && ['PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status) && <Button variant="outline" disabled={!capabilities?.enabled} onClick={startAnotherTask}>Bắt đầu yêu cầu mới</Button>}
          {(commandError || error) && <p role="alert" className="text-sm text-destructive">{commandError || error} {pending && <Button variant="link" onClick={retry}>Thử lại cùng yêu cầu</Button>} {taskLookupTerminal && <><Button variant="link" onClick={() => { setError(''); if (actorId) void loadTask(actorId, task.taskId, generation.current); }}>Thử đọc lại</Button><Button variant="link" onClick={startAnotherTask}>Tạo yêu cầu mới</Button></>}</p>}
        </> : loading ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Đang khôi phục tiến trình…</p> : <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><AlertCircle aria-hidden="true" />{error || 'Không tìm thấy yêu cầu.'}{taskLookupTerminal && actorId && <Button variant="link" onClick={() => { setError(''); void loadTask(actorId, taskId, generation.current); }}>Thử đọc lại</Button>}<Button variant="link" onClick={startAnotherTask}>Tạo yêu cầu mới</Button></div>}
      </CardContent></Card>}
    </>}
    <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/my-roadmaps/new">Tạo lộ trình thủ công</Link></Button><Button asChild variant="ghost"><Link href="/my-roadmaps">Danh sách lộ trình</Link></Button></div>
  </PublicPageShell>;
}
