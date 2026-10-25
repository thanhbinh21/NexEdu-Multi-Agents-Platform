'use client';

import { CompanionContextPicker } from './companion-context-picker';
import type { CompanionContextRef, ResolvedCompanionContext } from '@lms/types';
import { CompanionPracticeCard } from './companion-practice-card';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  History,
  Loader2,
  Map,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  companionCapabilitiesSchema,
  companionConversationViewSchema,
  companionTurnAcceptedSchema,
  type CompanionCapabilities,
  type CompanionConversationList,
  type CompanionConversationSummary,
  type CompanionConversationView,
  type CompanionRoadmapActionAccepted,
  type CompanionTurnAccepted,
  type OperatorTaskView,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { PublicPageShell } from '@/components/shared/public-page';
import { cn } from '@/lib/utils';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { newPersonalCommandId, notifyPersonalRoadmapMutation, personalApi } from '../personal-client';
import { operatorConfirmationBody, canConfirmOperatorTask, isOperatorTaskActive, operatorAutoPollDelay, type OperatorCapabilities, isOperatorTaskId, isOperatorAuthContextChanged } from './learning-operator-state';

const base = '/api/learning-companion';
const pendingStatus = (status: string) => status === 'QUEUED' || status === 'RUNNING';
const turnReasons: Record<string, string> = {
  UNKNOWN_OUTCOME: 'Chưa xác định được kết quả từ AI. Hệ thống không tự gửi lại lượt này.',
  QUOTA_EXCEEDED: 'Đã chạm giới hạn sử dụng. Bạn vẫn có thể học qua các nguồn NexEdu.',
  PROVIDER_TIMEOUT: 'AI chưa trả lời trong thời gian cho phép. Hãy kiểm tra trạng thái trước khi gửi câu hỏi mới.',
  PROVIDER_TIMEOUT_UNKNOWN: 'Gemini đã quá thời gian trả lời sau khi nhận yêu cầu. Chưa xác định được kết quả; hệ thống không tự gửi lại lượt này.',
  PROVIDER_QUOTA_EXCEEDED: 'Gemini đã từ chối yêu cầu vì hết quota của project/model hiện tại. Hãy thử lại sau; hệ thống không tự chuyển API key.',
  BUSY: 'Hệ thống đang xử lý một yêu cầu khác. Hãy chờ lượt hiện tại hoàn tất rồi gửi lại.',
  UNAVAILABLE: 'AI tạm thời không khả dụng. Bạn có thể thử lại sau hoặc mở nguồn học NexEdu.',
  PROVIDER_RESPONSE_INVALID: 'Gemini trả về nội dung không hợp lệ. Hệ thống không tự tạo câu trả lời thay thế.',
  CONSENT_STALE: 'Điều khoản đã thay đổi. Hãy đồng ý lại trước khi tiếp tục.',
  SOURCE_UNAVAILABLE: 'Nguồn NexEdu đang tạm thời không khả dụng.',
  LOCAL_QUOTA_DENIED: 'Gemini đang chạm giới hạn Free Tier hoặc quota dùng chung. Hãy thử lại sau.',
  INPUT_TOO_LARGE: 'Câu hỏi và ngữ cảnh vượt giới hạn xử lý. Hãy rút gọn hoặc bắt đầu hội thoại mới.',
  PROVIDER_DISABLED: 'Gemini hiện đang tắt. Bạn vẫn có thể mở nguồn học NexEdu.',
};

const operatorStatusLabels: Record<string, string> = {
  QUEUED: 'Đang xếp hàng',
  RUNNING: 'Đang chuẩn bị đề xuất',
  WAITING_INPUT: 'Cần bổ sung thông tin',
  WAITING_CONFIRMATION: 'Chờ bạn xác nhận',
  APPLY_QUEUED: 'Đã nhận xác nhận',
  VERIFYING: 'Đang kiểm tra kết quả',
  COMPLETED: 'Đã hoàn tất',
  PARTIAL: 'Cần kiểm tra kết quả',
  FAILED: 'Không thể hoàn tất',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Đã hết hạn',
};

// Model text is always escaped by React; only server-projected source cards become links.
function AnswerText({ text }: { text: string }) {
  const normalized = text.replace(/\\n/g, '\n');
  return normalized.split(/(```[\s\S]*?```)/g).map((part, index) => part.startsWith('```')
    ? <pre key={index} className="my-3 max-w-full overflow-x-auto rounded-xl bg-secondary p-4 text-xs font-mono"><code>{part.slice(3, -3).replace(/^[\w+#.-]*\n/, '')}</code></pre>
    : <span key={index} className="whitespace-pre-wrap break-words">{part}</span>);
}

function RoadmapActionCard({
  taskId,
  actorId,
  allowApply,
  onFeedback,
}: {
  taskId: string;
  actorId: string | null;
  allowApply: boolean;
  onFeedback?: (task: OperatorTaskView) => void;
}) {
  const [task, setTask] = useState<OperatorTaskView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [readRevision, setReadRevision] = useState(0);
  const [recovering, setRecovering] = useState(false);
  const [pollExhausted, setPollExhausted] = useState(false);
  const pendingCommand = useRef<{ action: 'cancel' | 'confirm'; body: Record<string, unknown>; expectedRevision: number } | null>(null);

  useEffect(() => {
    if (!actorId || !taskId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;

    const fetchTask = async () => {
      try {
        const res = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${taskId}`, undefined, actorId);
        if (!active) return;
        if (res.success && res.data) {
          setPollExhausted(false);
          setTask(res.data);
          const changedDuringCommand = Boolean(pendingCommand.current && res.data.revision > pendingCommand.current.expectedRevision);
          if (pendingCommand.current && res.data.revision > pendingCommand.current.expectedRevision) {
            pendingCommand.current = null;
            setRecovering(false);
            setError('Trạng thái đã thay đổi. Hãy kiểm tra đề xuất mới trước khi tiếp tục.');
          }
          if (!pendingCommand.current && !changedDuringCommand) setError('');
          const delay = operatorAutoPollDelay(res.data, attempts);
          if (delay !== null && attempts++ < 20) timer = setTimeout(fetchTask, delay);
          else if (delay !== null) setPollExhausted(true);
        } else {
          setError(res.message || 'Không thể tải trạng thái lộ trình.');
          setPollExhausted(true);
        }
      } catch {
        if (active) { setError('Lỗi kết nối khi tải trạng thái lộ trình.'); setPollExhausted(true); }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchTask();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [actorId, taskId, readRevision]);

  const runAction = async (action: 'cancel' | 'confirm') => {
    if (!actorId || actionBusy || !task) return;
    let command = pendingCommand.current;
    if (command && command.action !== action) return;
    if (!command) {
      const requestId = newPersonalCommandId();
      command = { action, expectedRevision: task.revision, body: action === 'cancel'
        ? { requestId, expectedTaskRevision: task.revision }
        : operatorConfirmationBody(task, requestId) };
      pendingCommand.current = command;
    }
    setActionBusy(true);
    setError('');
    try {
      const result = await personalApi(`/api/learning-operator/tasks/${taskId}/${action}`, {
        method: 'POST', body: JSON.stringify(command.body),
      }, actorId);
      if (result.success) {
        pendingCommand.current = null;
        setRecovering(false);
      } else if (result.code >= 400 && result.code < 500) {
        pendingCommand.current = null;
        setRecovering(false);
        setError(result.message || 'Yêu cầu bị từ chối. Trạng thái mới đang được tải.');
      } else {
        setRecovering(true);
        setError('Chưa xác định kết quả. Thử lại sẽ dùng cùng mã yêu cầu.');
      }

      const updated = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${taskId}`, undefined, actorId);
      if (updated.success && updated.data) {
        setTask(updated.data);
        if (pendingCommand.current && updated.data.revision > pendingCommand.current.expectedRevision) {
          pendingCommand.current = null;
          setRecovering(false);
          setError('Trạng thái đã thay đổi. Hãy kiểm tra đề xuất mới trước khi tiếp tục.');
        } else if (!pendingCommand.current && result.success) setError('');
        const planId = (updated.data.outcome as { planId?: string } | undefined)?.planId;
        if (action === 'confirm' && planId) notifyPersonalRoadmapMutation(actorId, { kind: 'lifecycle', planId });
      }
    } catch {
      setRecovering(Boolean(pendingCommand.current));
      setError(pendingCommand.current
        ? 'Chưa xác định kết quả. Thử lại sẽ dùng cùng mã yêu cầu.'
        : 'Thao tác đã gửi; không tải được trạng thái mới. Hãy kiểm tra lại trạng thái.');
    } finally {
      setActionBusy(false);
      setReadRevision(value => value + 1);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        Đang khởi tạo đề xuất lộ trình...
      </div>
    );
  }

  if (error && !task) {
    return (
      <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
        {error}
      </div>
    );
  }

  if (!task) return null;

  const isWaitingConfirm = task.status === 'WAITING_CONFIRMATION';
  const isExecuting = ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status);
  const isCompleted = task.status === 'COMPLETED';
  const planId = (task.outcome as { planId?: string } | undefined)?.planId;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card/90 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">
            {task.proposal?.title || 'Đề xuất My Roadmap'}
          </span>
        </div>
        <span className={cn(
          'rounded-full px-2.5 py-0.5 text-xs font-medium',
          isWaitingConfirm && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
          isExecuting && 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
          isCompleted && 'bg-green-500/10 text-green-600 dark:text-green-400',
          ['FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status) && 'bg-muted text-muted-foreground'
        )}>
          {operatorStatusLabels[task.status] ?? task.status}
        </span>
      </div>

      {task.reviewedGoal && (
        <p className="text-xs text-muted-foreground">
          Mục tiêu: <span className="font-medium text-foreground">{task.reviewedGoal}</span>
        </p>
      )}

      {task.proposal?.skillRoadmapIds && task.proposal.skillRoadmapIds.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Kỹ năng đề xuất từ catalog NexEdu:</span>
          <div className="flex flex-wrap gap-1.5">
            {task.proposal.skillRoadmapIds.map((skillId) => (
              <span key={skillId} className="rounded-md bg-secondary px-2 py-0.5 text-xs font-mono text-secondary-foreground">
                {skillId}
              </span>
            ))}
          </div>
        </div>
      )}

      {isExecuting && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          {task.status === 'APPLY_QUEUED' || task.status === 'VERIFYING'
            ? 'Đang tạo My Roadmap và kiểm tra kết quả...'
            : 'AI đang phân tích catalog và chuẩn bị lộ trình...'}
        </p>
      )}

      {task.status === 'PARTIAL' && <p role="status" className="text-sm text-muted-foreground">
        Kết quả chưa được xác minh. Hệ thống không tự gửi lại yêu cầu hoặc tạo lộ trình thay thế. Hãy kiểm tra chi tiết tác vụ.
      </p>}
      {!isCompleted && <div className="flex flex-wrap items-center gap-2">
        <Link href={`/my-roadmaps/operator?task=${taskId}`} className="text-sm text-primary underline">Mở chi tiết yêu cầu</Link>
        {task.status === 'PARTIAL' && <Button type="button" size="sm" variant="outline" disabled={actionBusy}
          onClick={() => setReadRevision(value => value + 1)}>Kiểm tra trạng thái</Button>}
        {!isWaitingConfirm && isOperatorTaskActive(task) && <Button type="button" size="sm" variant="outline"
          disabled={actionBusy || recovering} onClick={() => void runAction('cancel')}>Dừng yêu cầu</Button>}
      </div>}

      {isCompleted && planId && (
        <div className="flex items-center justify-between rounded-xl bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>Lộ trình của bạn đã được tạo thành công!</span>
          </div>
          <Link
            href={`/my-roadmaps/${planId}`}
            className="inline-flex items-center gap-1 font-medium underline hover:text-green-800 focus-visible:outline-2 focus-visible:outline-ring"
          >
            Xem My Roadmap <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      {(recovering || pollExhausted) && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {recovering && (
            <Button type="button" variant="outline" size="sm" disabled={actionBusy}
              onClick={() => void runAction(pendingCommand.current!.action)}>
              Thử lại cùng yêu cầu
            </Button>
          )}
          {pollExhausted && (
            <Button type="button" variant="link" size="sm" disabled={actionBusy}
              onClick={() => setReadRevision(value => value + 1)}>Kiểm tra trạng thái</Button>
          )}
        </div>
      )}

      {isWaitingConfirm && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/50">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={actionBusy || recovering}
            onClick={() => void runAction('cancel')}
          >
            Hủy đề xuất
          </Button>

          {onFeedback && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionBusy || recovering}
              onClick={() => onFeedback(task)}
            >
              Chỉnh sửa đề xuất
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={actionBusy || recovering || !canConfirmOperatorTask(task, allowApply)}
            onClick={() => void runAction('confirm')}
          >
            <CheckCircle2 className="size-4" /> Xác nhận tạo My Roadmap
          </Button>
        </div>
      )}
    </div>
  );
}

export function LearningCompanionPanel({ initialConversationId, preselect, returnTo }: { initialConversationId?: string; preselect?: CompanionContextRef; returnTo?: string }) {
  const actorId = usePersonalActorId();
  return <CompanionForActor key={actorId ?? 'guest'} actorId={actorId} initialConversationId={initialConversationId} preselect={preselect} returnTo={returnTo} />;
}

function CompanionForActor({ actorId, initialConversationId, preselect, returnTo }: { actorId: string | null; initialConversationId?: string; preselect?: CompanionContextRef; returnTo?: string }) {
  const router = useRouter();
  const [capabilities, setCapabilities] = useState<CompanionCapabilities | null>(null);
  const [conversation, setConversation] = useState<CompanionConversationView | null>(null);
  const [conversationId, setConversationId] = useState(initialConversationId ?? '');
  const [draft, setDraft] = useState('');
  const [selectedContexts, setSelectedContexts] = useState<ResolvedCompanionContext[]>([]);
  const [contextEpoch, setContextEpoch] = useState(0);
  const [mode, setMode] = useState<'CHAT' | 'PRACTICE'>('CHAT');
  const [practiceCount, setPracticeCount] = useState(3);
  const [practiceFormat, setPracticeFormat] = useState<'MCQ' | 'SHORT_ANSWER'>('MCQ');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!actorId);
  const [hasPending, setHasPending] = useState(false);
  const [error, setError] = useState('');
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentVersion, setConsentVersion] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  // Conversation History state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<CompanionConversationSummary[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Proposal feedback mode
  const [feedbackTask, setFeedbackTask] = useState<OperatorTaskView | null>(null);

  // Roadmap goal preparation dialog
  const [roadmapDialogOpen, setRoadmapDialogOpen] = useState(false);
  const [roadmapGoal, setRoadmapGoal] = useState('');
  const [operatorCapabilities, setOperatorCapabilities] = useState<OperatorCapabilities | null>(null);
  const [operatorConsent, setOperatorConsent] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [actionRead, setActionRead] = useState(0);
  const [hasPendingFeedback, setHasPendingFeedback] = useState(false);
  const pendingAction = useRef<{conversationId: string; body: {requestId: string; expectedRevision: number; goal: string; operatorConsent: {termsVersion: string; profileVersion: string; accepted: true}}} | null>(null);
  const pendingFeedback = useRef<{taskId: string; body: {requestId: string; expectedTaskRevision: number; text: string}} | null>(null);

  const alive = useRef(true);
  const requests = useRef(new Set<AbortController>());
  const commandLock = useRef(false);
  const creationId = useRef('');
  const currentConversationId = useRef(initialConversationId ?? '');
  const pending = useRef<{ requestId: string; expectedRevision: number; text: string; mode?: 'PRACTICE'; practice?: {count: number; format: 'MCQ' | 'SHORT_ANSWER'} } | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const storageKey = `nexedu-companion:${actorId}`;
  const versions = capabilities ? `${capabilities.termsVersion}:${capabilities.profileVersion}` : '';
  const activeTurn = conversation?.turns.find(turn => pendingStatus(turn.status));

  useEffect(() => {
    if (conversation?.turns.length || activeTurn) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [conversation?.turns.length, activeTurn]);

  const api = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const controller = new AbortController();
    requests.current.add(controller);
    try {
      const result = await personalApi<T>(base + path, { ...init, signal: controller.signal }, actorId);
      if (alive.current && isOperatorAuthContextChanged(result)) {
        alive.current = false;
        for (const request of requests.current) request.abort();
        pending.current = null; creationId.current = '';
        setConversation(null); setConversationId(''); setDraft(''); setCapabilities(null); setConsentOpen(false);
        setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
      }
      return result;
    } finally { requests.current.delete(controller); }
  }, [actorId]);

  useEffect(() => {
    alive.current = true;
    const controllers = requests.current;
    return () => { alive.current = false; controllers.forEach(request => request.abort()); pending.current = null; };
  }, []);

  useEffect(() => {
    if (!actorId) return;
    let current = true;
    void personalApi<OperatorCapabilities>('/api/learning-operator/capabilities', undefined, actorId).then(result => {
      if (current && alive.current && result.success && result.data) setOperatorCapabilities(result.data);
    });
    void api<unknown>('/capabilities').then(result => {
      if (!current || !alive.current) return;
      const parsed = companionCapabilitiesSchema.safeParse(result.data);
      if (result.success && parsed.success) { setCapabilities(parsed.data); setError(''); }
      else setError('Không tải được trạng thái AI. Bạn có thể thử lại hoặc mở nguồn học NexEdu.');
      try {
        const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
        if (!initialConversationId && !currentConversationId.current && stored && typeof stored === 'object' && 'conversationId' in stored && isOperatorTaskId(stored.conversationId)) {
          currentConversationId.current = stored.conversationId;
          setConversationId(stored.conversationId);
        }
      } catch { /* URL recovery remains available. */ }
      setLoading(false);
    });
    return () => { current = false; };
  }, [actorId, api, initialConversationId, storageKey, retry]);

  const loadHistory = useCallback(async (cursor?: string) => {
    if (!actorId) return;
    setHistoryLoading(true);
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}&limit=20` : '?limit=20';
      const res = await api<CompanionConversationList>(`/conversations${query}`);
      if (!alive.current) return;
      const data = res.data;
      if (res.success && data) {
        if (cursor) {
          setHistoryList(prev => [...prev, ...data.items]);
        } else {
          setHistoryList(data.items);
        }
        setHistoryCursor(data.nextCursor);
      }
    } finally {
      if (alive.current) setHistoryLoading(false);
    }
  }, [actorId, api]);

  const refresh = useCallback(async (id: string) => {
    let result = await api<unknown>(`/conversations/${id}?limit=50`);
    if (!alive.current || currentConversationId.current !== id) return null;
    const parsed = companionConversationViewSchema.safeParse(result.data);
    if (result.success && parsed.success) {
      const view = parsed.data;
      for (let page = 1; view.nextCursor && page < 4; page++) {
        result = await api<unknown>(`/conversations/${id}?limit=50&cursor=${encodeURIComponent(view.nextCursor)}`);
        if (!alive.current || currentConversationId.current !== id) return null;
        const next = companionConversationViewSchema.safeParse(result.data);
        if (!result.success || !next.success) { setError('Không tải đủ hội thoại. Hãy tải lại trạng thái.'); return null; }
        view.turns.push(...next.data.turns); view.nextCursor = next.data.nextCursor; view.revision = next.data.revision;
      }
      if (view.nextCursor) { setError('Hội thoại quá dài để tải đầy đủ. Hãy mở cuộc trò chuyện mới.'); return null; }
      setConversation(view);
      if (parsed.data.status !== 'ACTIVE') setError('Hội thoại đã xóa hoặc hết hạn. Hãy bắt đầu cuộc trò chuyện mới.');
      return view;
    }
    setError('Không đọc được hội thoại. Hãy tải lại trạng thái trước khi tiếp tục.');
    return null;
  }, [api]);

  useEffect(() => {
    if (!conversationId || !actorId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const poll = async () => {
      const view = await refresh(conversationId);
      if (cancelled) return;
      if (view?.turns.some(turn => pendingStatus(turn.status)) && attempts++ < 20) timer = setTimeout(poll, Math.min(1000 + attempts * 200, 3000));
    };
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [actorId, conversationId, refresh, retry]);

  const remember = (id: string, resetTarget = true) => {
    if (resetTarget && currentConversationId.current !== id) {
      setFeedbackTask(null); setDraft(''); setMode('CHAT'); setSelectedContexts([]); setContextEpoch(value => value + 1); setConversation(null);
    }
    currentConversationId.current = id;
    setConversationId(id);
    router.replace(`/my-roadmaps/operator?conversation=${id}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`, { scroll: false });
    try { sessionStorage.setItem(storageKey, JSON.stringify({ conversationId: id })); } catch { /* URL remains the recovery path. */ }
  };

  const handlePrepareRoadmap = async (goalText: string) => {
    if (!actorId || !goalText.trim() || !capabilities?.enabled || !operatorCapabilities?.enabled || !operatorCapabilities.termsVersion || !operatorConsent || consentVersion !== versions || busy || activeTurn || hasPending) return;
    if (commandLock.current) return;
    commandLock.current = true; setBusy(true); setError(''); setRoadmapDialogOpen(false);
    try {
      let current = conversation;
      if (!current) {
        creationId.current ||= newPersonalCommandId();
        const created = await api<{ conversationId: string; revision: number }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({
            requestId: creationId.current,
            consent: {
              termsVersion: capabilities.termsVersion,
              profileVersion: capabilities.profileVersion,
              accepted: true,
            },
          }),
        });
        if (!alive.current) return;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) {
          setError(created.message);
          return;
        }
        remember(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return;
      }
      pendingAction.current ??= {conversationId: current.conversationId, body: {
        requestId: newPersonalCommandId(), expectedRevision: current.revision, goal: goalText.trim(),
        operatorConsent: {termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true},
      }};
      const actionResult = await api<CompanionRoadmapActionAccepted>(
        `/conversations/${pendingAction.current.conversationId}/actions/roadmap`,
        {method: 'POST', body: JSON.stringify(pendingAction.current.body)});
      if (!alive.current) return;
      if (actionResult.success) {
        pendingAction.current = null; setActionPending(false);
        setDraft('');
        setRoadmapGoal('');
        await refresh(current.conversationId);
      } else {
        if (actionResult.code >= 400 && actionResult.code < 500) pendingAction.current = null;
        setActionPending(!!pendingAction.current);
        setError(actionResult.message || 'Không thể khởi tạo đề xuất lộ trình.');
      }
    } catch {
      setActionPending(!!pendingAction.current); setError('Chưa xác định kết quả. Hãy khôi phục cùng yêu cầu.');
    } finally {
      commandLock.current = false; if (alive.current) setBusy(false);
    }
  };

  const send = async (accepted = false) => {
    if (actionPending || selectedContexts.length) return;
    if (!actorId || !draft.trim() || !capabilities?.enabled || commandLock.current || activeTurn) return;

    // Feedback routing to operator task
    if (feedbackTask) {
      const previous = pendingFeedback.current;
      if (previous && previous.taskId !== feedbackTask.taskId) return;
      const command = previous ?? { taskId: feedbackTask.taskId, body: {
        requestId: newPersonalCommandId(), expectedTaskRevision: feedbackTask.revision, text: draft.trim(),
      } };
      pendingFeedback.current = command;
      commandLock.current = true; setBusy(true); setError('');
      try {
        const result = await personalApi<OperatorTaskView>(
          `/api/learning-operator/tasks/${feedbackTask.taskId}/messages`,
          { method: 'POST', body: JSON.stringify(command.body) },
          actorId
        );
        if (!alive.current) return;
        if (result.success && result.data) {
          pendingFeedback.current = null; setHasPendingFeedback(false);
          setFeedbackTask(null); setActionRead(value => value + 1);
          setDraft('');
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
          if (latest.success && latest.data?.messages?.some(message => message.id === command.body.requestId)
            && pendingFeedback.current?.body.requestId === command.body.requestId) {
            pendingFeedback.current = null; setHasPendingFeedback(false); setFeedbackTask(null); setDraft(''); setError('');
          }
        } catch { /* Keep the exact command available for an explicit retry. */ }
        setActionRead(value => value + 1);
        commandLock.current = false;
        if (alive.current) { setBusy(false); composer.current?.focus(); }
      }
      return;
    }

    if (currentConversationId.current && !conversation) { setError('Đang khôi phục hội thoại. Hãy tải lại trạng thái trước khi gửi.'); return; }
    if (!accepted && consentVersion !== versions) { setConsentOpen(true); return; }
    commandLock.current = true; setBusy(true); setError(''); setConsentOpen(false);
    if (accepted) setConsentVersion(versions);
    try {
      let current = conversation;
      if (!current) {
        creationId.current ||= newPersonalCommandId();
        const created = await api<{ conversationId: string; revision: number }>('/conversations', { method: 'POST', body: JSON.stringify({ requestId: creationId.current, consent: { termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion, accepted: true } }) });
        if (!alive.current) return;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) { setError(created.message); return; }
        remember(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return;
      }
      if (current.status !== 'ACTIVE') return;
      if (!pending.current) pending.current = { requestId: newPersonalCommandId(), expectedRevision: current.revision, text: draft.trim(),
        ...(mode === 'PRACTICE' ? {mode, practice: {count: practiceCount, format: practiceFormat}} : {}) };
      const result = await api<CompanionTurnAccepted>(`/conversations/${current.conversationId}/turns`, { method: 'POST', body: JSON.stringify(pending.current) });
      if (!alive.current) return;
      if (result.success && companionTurnAcceptedSchema.safeParse(result.data).success) {
        pending.current = null; setDraft('');
        await refresh(current.conversationId); setRetry(value => value + 1);
      } else {
        if (result.data && typeof result.data === 'object' && 'reason' in result.data && result.data.reason === 'CONSENT_STALE') {
          currentConversationId.current = ''; creationId.current = ''; pending.current = null;
          setConversation(null); setConversationId(''); setConsentVersion('');
          try { sessionStorage.removeItem(storageKey); } catch {}
          router.replace('/my-roadmaps/operator', { scroll: false });
          setError('Điều khoản đã thay đổi. Câu hỏi được giữ; hãy gửi lại và đồng ý cho hội thoại mới.');
          return;
        }
        if ([400, 403, 429].includes(result.code) || result.data && typeof result.data === 'object' && 'reason' in result.data && ['STALE_TASK', 'BUSY', 'QUOTA_EXCEEDED'].includes(String(result.data.reason))) pending.current = null;
        const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
        setError((turnReasons[reason] ?? result.message) + (pending.current ? ' Bản nháp được giữ; thử lại sẽ dùng cùng mã yêu cầu.' : ' Bản nháp được giữ để bạn chỉnh sửa hoặc thử lại.'));
        await refresh(current.conversationId);
      }
    } finally { commandLock.current = false; if (alive.current) { setHasPending(Boolean(pending.current)); setBusy(false); composer.current?.focus(); } }
  };

  const newChat = () => {
    if (busy || activeTurn || hasPending || actionPending || hasPendingFeedback) return;
    setConversation(null); setConversationId(''); setConsentVersion(''); setError(''); setDraft(''); setHasPending(false);
    setFeedbackTask(null); setMode('CHAT'); setSelectedContexts([]); setContextEpoch(value => value + 1);
    creationId.current = ''; pending.current = null;
    currentConversationId.current = '';
    try { sessionStorage.removeItem(storageKey); } catch { /* Best effort hint cleanup. */ }
    router.replace('/my-roadmaps/operator', { scroll: false }); composer.current?.focus();
  };

  return <PublicPageShell withFooter={false} mainClassName="max-w-3xl flex flex-col min-h-[calc(100vh-4rem)]">
    {/* Chat-First Top Bar */}
    {conversation?.turns.length ? (
      <header className="sticky top-16 z-10 -mx-4 -mt-4 mb-4 flex items-center justify-between border-b border-border/60 bg-background/95 px-4 py-2.5 backdrop-blur-md sm:mx-0 sm:mt-0 sm:rounded-xl sm:border shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </div>
          <div className="flex flex-col min-w-0">
            <h1 className="text-sm font-semibold truncate text-foreground">NexEdu AI Assistant</h1>
            <span className="text-xs text-muted-foreground truncate">
              {conversation.turns.length} lượt hỏi đáp · Đối chiếu catalog NexEdu
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {returnTo && (
            <Link href={returnTo} className="hidden sm:inline-flex text-xs text-primary underline mr-2">
              Quay lại bài học
            </Link>
          )}
          {capabilities?.features.history && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => { setHistoryOpen(true); void loadHistory(); }}
              disabled={busy}
            >
              <History className="size-3.5" /> <span className="hidden sm:inline">Lịch sử</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs font-medium"
            onClick={newChat}
            disabled={busy || !!activeTurn || hasPending || actionPending || hasPendingFeedback}
          >
            <Plus className="size-3.5" /> <span className="hidden sm:inline">Trò chuyện mới</span>
          </Button>
          {conversationId && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Xóa hội thoại hiện tại"
              className="size-8 text-muted-foreground hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
              disabled={busy || actionPending || hasPendingFeedback}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </header>
    ) : (
      <header className="flex items-center justify-between pb-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-3.5" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">NexEdu AI Assistant</span>
        </div>
        <div className="flex items-center gap-2">
          {returnTo && <Link href={returnTo} className="text-xs text-primary underline mr-1">Quay lại bài học</Link>}
          {capabilities?.features.history && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              onClick={() => { setHistoryOpen(true); void loadHistory(); }}
              disabled={busy}
            >
              <History className="size-3.5" /> Lịch sử
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={newChat}
            disabled={busy || !!activeTurn || hasPending || actionPending || hasPendingFeedback}
          >
            <Plus className="size-3.5" /> Trò chuyện mới
          </Button>
        </div>
      </header>
    )}

    {!actorId && <Alert className="mb-3"><AlertDescription><Link href="/login" className="underline">Đăng nhập bằng tài khoản học viên</Link> để trò chuyện.</AlertDescription></Alert>}
    {loading && <p role="status" className="flex items-center gap-2 text-muted-foreground py-2"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> Đang kiểm tra trạng thái…</p>}
    {!loading && capabilities && !capabilities.enabled && <Alert className="mb-3"><AlertDescription>AI hiện chưa được mở cho tài khoản này. Bạn vẫn có thể khám phá nguồn học NexEdu bên dưới.</AlertDescription></Alert>}
    {capabilities?.developmentPreview && <Alert className="mb-3"><AlertDescription>Bản minh họa development: câu trả lời được soạn sẵn, không gọi Gemini. Link học thêm được lấy từ NexEdu hiện tại.</AlertDescription></Alert>}
    {error && <Alert variant="destructive" className="mb-3"><AlertDescription>{error} <Button variant="link" size="sm" onClick={() => setRetry(value => value + 1)}>Tải lại trạng thái</Button></AlertDescription></Alert>}

    {/* Central Conversation Stage */}
    <section aria-label="Hội thoại với NexEdu" role="log" className="flex flex-1 flex-col gap-6 py-4">
      {!conversation?.turns.length && (
        <div className="my-auto flex flex-col items-center justify-center text-center py-10 sm:py-16 max-w-xl mx-auto px-4">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 text-primary shadow-xs">
            <Sparkles className="size-7" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Bạn muốn tìm hiểu điều gì hôm nay?
          </h1>
          <p className="mt-2 text-sm text-muted-foreground max-w-md">
            Hỏi đáp khái niệm công nghệ, luyện tập trắc nghiệm hoặc chuẩn bị lộ trình My Roadmap từ catalog NexEdu.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-lg">
            {['Java là gì?', 'Java khác JavaScript thế nào?', 'Giải thích JOIN trong SQL'].map(text => (
              <button
                key={text}
                type="button"
                className="inline-flex items-center rounded-full border border-border/80 bg-card/60 px-3.5 py-1.5 text-xs text-foreground/80 hover:bg-secondary hover:text-foreground hover:border-primary/40 transition-all shadow-2xs"
                onClick={() => { setDraft(text); composer.current?.focus(); }}
              >
                <span>{text}</span>
              </button>
            ))}
            {capabilities?.features.actions && (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/15 hover:border-primary/50 transition-all shadow-2xs"
                onClick={() => {
                  setRoadmapGoal('Lộ trình học Backend Developer');
                  setRoadmapDialogOpen(true);
                }}
              >
                <Sparkles className="size-3" />
                <span>Chuẩn bị My Roadmap...</span>
              </button>
            )}
          </div>
        </div>
      )}

      {conversation?.turns.map(turn => (
        <article key={turn.turnId} className="flex min-w-0 flex-col gap-4">
          {turn.inputText && (
            <div className="ml-auto max-w-[85%] sm:max-w-[75%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-xs bg-primary text-primary-foreground px-4 py-2.5 text-sm shadow-xs font-normal">
              {turn.inputText}
            </div>
          )}

          {turn.actionRef && turn.actionRef.kind === 'ROADMAP' && (
            <RoadmapActionCard
              key={`${turn.actionRef.taskId}:${actionRead}`}
              taskId={turn.actionRef.taskId}
              actorId={actorId}
              allowApply={operatorCapabilities?.allowApply === true}
              onFeedback={!feedbackTask && !hasPendingFeedback ? (task) => {
                setSelectedContexts([]); setContextEpoch(value => value + 1); setDraft('');
                setFeedbackTask(task);
                composer.current?.focus();
              } : undefined}
            />
          )}

          {turn.practice && <CompanionPracticeCard practice={turn.practice} busy={busy} onReveal={async (questionId, stage) => {
            if (commandLock.current || !conversation) return;
            commandLock.current = true; setBusy(true);
            const id = conversation.conversationId;
            try {
              const response = await api(`/conversations/${id}/practice/${turn.turnId}/reveal`, {method: 'POST',
                body: JSON.stringify({requestId: newPersonalCommandId(), expectedRevision: conversation.revision, questionId, stage})});
              if (!alive.current || currentConversationId.current !== id) return;
              if (!response.success) setError(response.message);
              await refresh(id);
            } finally {commandLock.current = false; if (alive.current) setBusy(false);}
          }} />}

          {turn.result && (
            <div className="mr-auto w-full max-w-full rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5 shadow-xs transition-colors">
              <div className="mb-3 flex items-center justify-between border-b border-border/40 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Sparkles className="size-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-foreground">
                    {turn.answerOrigin === 'GEMINI' ? 'NexEdu AI · Gemini' : turn.answerOrigin === 'SCRIPTED' ? 'NexEdu · Minh họa soạn sẵn' : 'NexEdu · Lịch sử'}
                  </span>
                </div>
                {capabilities?.features.actions && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs text-muted-foreground hover:text-primary gap-1 px-2"
                    onClick={() => {
                      setRoadmapGoal(turn.inputText ?? '');
                      setRoadmapDialogOpen(true);
                    }}
                  >
                    <Map className="size-3 text-primary" />
                    <span className="hidden sm:inline">Chuẩn bị lộ trình từ chủ đề này</span>
                  </Button>
                )}
              </div>

              {turn.truncated && <p className="mb-3 text-xs text-muted-foreground italic">Một phần hội thoại cũ đã được lược bớt để giữ giới hạn ngữ cảnh.</p>}
              <div className="flex flex-col gap-3 text-sm leading-relaxed text-foreground/90">
                {turn.result.blocks.map((block, index) => (
                  <div key={index}>
                    <AnswerText text={block.text} />
                    {block.citationRefs.map(ref => {
                      const sourceIndex = turn.result!.supportingSources.findIndex(source => source.citationRefs.includes(ref));
                      return sourceIndex >= 0 ? <a key={ref} href={`#source-${turn.turnId}-${sourceIndex}`} className="ml-1 text-xs text-primary underline" aria-label={`Nguồn hỗ trợ ${sourceIndex + 1}`}>[{sourceIndex + 1}]</a> : null;
                    })}
                  </div>
                ))}
              </div>

              {turn.result.supportingSources.length > 0 && (
                <div className="mt-4 pt-3 border-t border-border/40 flex flex-col gap-2">
                  <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Nguồn hỗ trợ câu trả lời</h2>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {turn.result.supportingSources.map((source, index) => (
                      <Link id={`source-${turn.turnId}-${index}`} key={source.itemId} href={source.href} className="rounded-xl border border-border/60 bg-background/50 p-2.5 text-xs hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring transition-colors truncate">
                        <span className="font-medium text-primary">[{index + 1}]</span> {source.title}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {turn.result.relatedResources.length > 0 && (
                <div className="mt-4 pt-3 border-t border-border/40 flex flex-col gap-2">
                  <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Học thêm trên NexEdu</h2>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {turn.result.relatedResources.map(resource => (
                      <Link key={resource.resourceId} href={resource.href} className="flex flex-col gap-0.5 rounded-xl border border-border/60 bg-background/50 p-2.5 text-xs hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring transition-colors">
                        <span className="font-semibold truncate text-foreground">{resource.title}</span>
                        <span className="text-muted-foreground line-clamp-1">{resource.reason}</span>
                        <span className="text-[11px] text-muted-foreground/80 mt-0.5">{[resource.language, resource.level, resource.access].filter(Boolean).join(' · ')}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {turn.result.groundingStatus !== 'GROUNDED' && (
                <p className="mt-3 text-[11px] text-muted-foreground/80">
                  {turn.answerOrigin === 'SCRIPTED' ? 'Nội dung minh họa được soạn sẵn; tài nguyên học thêm không phải citation.' : turn.answerOrigin !== 'GEMINI' ? 'Chưa xác minh nguồn tạo của nội dung lịch sử này.' : turn.result.groundingStatus === 'GENERAL' ? 'Giải thích từ kiến thức chung của AI; chưa có nguồn NexEdu hỗ trợ trực tiếp.' : 'Chưa đủ nguồn NexEdu để xác minh nội dung này.'}
                </p>
              )}
            </div>
          )}

          {pendingStatus(turn.status) && (
            <div role="status" className="mr-auto flex items-center gap-2.5 rounded-2xl border border-border/60 bg-card/50 px-4 py-3 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" />
              <span>{turn.status === 'QUEUED' ? 'Đang tìm nguồn học trên NexEdu…' : 'AI đang suy nghĩ và soạn câu trả lời…'}</span>
            </div>
          )}

          {['FAILED', 'UNKNOWN', 'CANCELLED'].includes(turn.status) && (
            <div role="status" className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-xs text-destructive">
              {turn.status === 'CANCELLED' ? 'Đã dừng lượt trả lời.' : turnReasons[turn.reason ?? ''] ?? 'Lượt trả lời chưa hoàn tất. Hãy kiểm tra trạng thái trước khi tiếp tục.'}
            </div>
          )}
        </article>
      ))}
      <div ref={messagesEndRef} />
    </section>

    {/* Anchored Bottom Composer Bar */}
    <div className="sticky bottom-0 z-20 w-full pt-3 pb-4 bg-gradient-to-t from-background via-background/95 to-transparent">
      {actorId && !feedbackTask && (
        <div className="mb-2">
          <CompanionContextPicker
            key={contextEpoch}
            actorId={actorId}
            preselect={preselect}
            disabled={busy || !!activeTurn || hasPending || actionPending}
            onChange={contexts => { setSelectedContexts(contexts); setDraft(''); }}
          />
        </div>
      )}
      {selectedContexts.length > 0 && (
        <Alert className="mb-2 py-2">
          <AlertDescription className="text-xs">
            Ngữ cảnh chỉ dùng trong NexEdu, chưa gửi tới AI. Hãy gỡ ngữ cảnh và tự nhập lại chủ đề công khai để trò chuyện hoặc luyện tập.
          </AlertDescription>
        </Alert>
      )}
      {actionPending && (
        <Button variant="outline" size="sm" className="mb-2 w-full text-xs" disabled={busy} onClick={() => void handlePrepareRoadmap(pendingAction.current?.body.goal ?? '')}>
          Khôi phục cùng yêu cầu lộ trình
        </Button>
      )}
      {feedbackTask && (
        <div className="mb-2 flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          <span className="truncate">
            Đang góp ý điều chỉnh đề xuất: <strong>{feedbackTask.proposal?.title || 'Đề xuất lộ trình'}</strong>
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Hủy góp ý"
            className="size-5"
            disabled={hasPendingFeedback}
            onClick={() => {
              setFeedbackTask(null);
              setDraft('');
            }}
          >
            <X className="size-3" />
          </Button>
        </div>
      )}

      <form
        onSubmit={event => { event.preventDefault(); void send(); }}
        className="rounded-2xl border border-border/80 bg-card/95 p-3 shadow-md backdrop-blur-md transition-all focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10"
      >
        <label htmlFor="companion-question" className="sr-only">Câu hỏi về công nghệ</label>
        <Textarea
          ref={composer}
          id="companion-question"
          placeholder={feedbackTask ? 'Nhập yêu cầu điều chỉnh lộ trình (ví dụ: bổ sung Docker, tập trung vào REST API)...' : 'Hỏi NexEdu một câu về công nghệ hoặc yêu cầu luyện tập…'}
          value={draft}
          maxLength={4000}
          disabled={busy || hasPending || hasPendingFeedback || !actorId}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault();
              void send();
            }
          }}
          className="min-h-[44px] max-h-36 resize-none border-0 bg-transparent px-1 py-1 text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/60"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2.5">
          <div className="flex items-center gap-1.5">
            {!feedbackTask && (
              <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-background/50 p-0.5 text-xs">
                <button
                  type="button"
                  className={cn(
                    'rounded-md px-2 py-1 font-medium transition-colors',
                    mode === 'CHAT' ? 'bg-primary text-primary-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                  )}
                  disabled={busy || !!activeTurn || hasPending}
                  onClick={() => { setMode('CHAT'); setDraft(''); }}
                >
                  Hỏi đáp
                </button>
                <button
                  type="button"
                  className={cn(
                    'rounded-md px-2 py-1 font-medium transition-colors',
                    mode === 'PRACTICE' ? 'bg-primary text-primary-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground',
                    !capabilities?.features.practice && 'opacity-50 cursor-not-allowed'
                  )}
                  disabled={busy || !!activeTurn || hasPending || !capabilities?.features.practice}
                  onClick={() => { setMode('PRACTICE'); setDraft(''); }}
                >
                  Luyện tập
                </button>
              </div>
            )}

            {mode === 'PRACTICE' && (
              <div className="flex items-center gap-1 text-xs">
                <select
                  aria-label="Số câu"
                  value={practiceCount}
                  disabled={busy || hasPending}
                  onChange={event => setPracticeCount(Number(event.target.value))}
                  className="rounded-md border border-input bg-background px-1.5 py-1 text-xs"
                >
                  {[1, 2, 3, 5].map(count => <option key={count} value={count}>{count} câu</option>)}
                </select>
                <select
                  aria-label="Dạng câu"
                  value={practiceFormat}
                  disabled={busy || hasPending}
                  onChange={event => setPracticeFormat(event.target.value as 'MCQ' | 'SHORT_ANSWER')}
                  className="rounded-md border border-input bg-background px-1.5 py-1 text-xs"
                >
                  <option value="MCQ">Trắc nghiệm</option>
                  <option value="SHORT_ANSWER">Tự luận ngắn</option>
                </select>
              </div>
            )}

            {capabilities?.features.actions && !feedbackTask && !activeTurn && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
                disabled={busy || hasPending}
                onClick={() => {
                  setRoadmapGoal(draft.trim() || 'Lộ trình phát triển phần mềm');
                  setRoadmapDialogOpen(true);
                }}
              >
                <Sparkles className="size-3 text-primary" />
                <span className="hidden sm:inline">Chuẩn bị Roadmap</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              {draft.length}/4.000
            </span>

            {activeTurn ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs font-medium"
                onClick={async () => {
                  if (!conversation || commandLock.current) return;
                  commandLock.current = true;
                  try {
                    const result = await api(`/conversations/${conversationId}/turns/${activeTurn.turnId}/cancel`, {
                      method: 'POST',
                      body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: conversation.revision }),
                    });
                    if (alive.current) {
                      if (!result.success) setError(result.message);
                      await refresh(conversationId);
                    }
                  } finally {
                    commandLock.current = false;
                  }
                }}
              >
                <Square className="size-3.5 fill-current" /> Dừng
              </Button>
            ) : (
              <Button
                type="submit"
                size="sm"
                className="h-8 rounded-lg gap-1.5 px-3 text-xs font-medium"
                disabled={selectedContexts.length > 0 || actionPending || !capabilities?.enabled || !draft.trim() || busy || (!!conversationId && !conversation)}
                loading={busy}
              >
                <ArrowUp className="size-3.5" />
                {hasPendingFeedback || hasPending ? 'Thử lại' : feedbackTask ? 'Góp ý' : 'Gửi'}
              </Button>
            )}
          </div>
        </div>
      </form>
      <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-muted-foreground/80">
        <span>AI có thể mắc lỗi. Không chia sẻ mật khẩu hay thông tin riêng tư.</span>
        {conversation && (
          <button
            type="button"
            className="hover:underline hover:text-destructive transition-colors"
            disabled={busy || actionPending || hasPendingFeedback}
            onClick={() => setDeleteOpen(true)}
          >
            Xóa hội thoại này
          </button>
        )}
      </div>
    </div>

    <nav aria-label="Tiếp tục học" className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 border-t border-border/40 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">Liên kết nhanh:</span>
      <Link href="/my-roadmaps/operator?view=tasks" className="hover:text-primary transition-colors underline">Trợ lý tạo lộ trình</Link>
      <Link href="/roadmaps" className="hover:text-primary transition-colors">Khám phá Roadmap</Link>
      <Link href="/my-roadmaps/new" className="hover:text-primary transition-colors">Tự tạo lộ trình</Link>
      <Link href="/my-roadmaps" className="hover:text-primary transition-colors">Lộ trình của tôi</Link>
      {conversation && <Button variant="link" size="sm" className="h-auto p-0 text-xs text-muted-foreground hover:text-destructive" disabled={busy || actionPending || hasPendingFeedback} onClick={() => setDeleteOpen(true)}>Rút đồng ý và xóa hội thoại</Button>}
    </nav>

    {/* Conversation History Dialog */}
    <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
      <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
        <DialogTitle>Lịch sử hội thoại</DialogTitle>
        <DialogDescription>
          Các cuộc trò chuyện trước đây của bạn với trợ lý AI.
        </DialogDescription>
        <div className="flex-1 overflow-y-auto divide-y divide-border py-2 min-h-36">
          {historyLoading && !historyList.length ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground gap-2">
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> Đang tải lịch sử...
            </div>
          ) : !historyList.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Chưa có cuộc trò chuyện nào được lưu.</p>
          ) : (
            historyList.map(item => (
              <div key={item.id} className="flex items-center justify-between py-3 gap-3">
                <button
                  type="button"
                  className="flex flex-col text-left flex-1 min-w-0 hover:opacity-80 transition-opacity"
                  onClick={() => {
                    if (busy || activeTurn || hasPending || actionPending || hasPendingFeedback) { setError('Hãy khôi phục yêu cầu đang chờ trước khi đổi hội thoại.'); return; }
                    remember(item.id);
                    setHistoryOpen(false);
                  }}
                >
                  <span className="text-sm font-medium truncate">{item.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(item.lastActivity).toLocaleDateString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })} · {item.turnCount} lượt hỏi
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Xóa hội thoại ${item.title}`}
                  disabled={busy || !!activeTurn || hasPending || actionPending || hasPendingFeedback}
                  onClick={async (e) => {
                    e.stopPropagation();
                    try {
                      const result = await api(`/conversations/${item.id}`, { method: 'DELETE' });
                      if (!alive.current) return;
                      if (!result.success) { setError(result.message); return; }
                      setHistoryList(prev => prev.filter(c => c.id !== item.id));
                      if (currentConversationId.current === item.id) newChat();
                    } catch {
                      if (alive.current) setError('Chưa xác nhận được việc xóa hội thoại. Hãy tải lại lịch sử trước khi thử lại.');
                    }
                  }}
                >
                  <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                </Button>
              </div>
            ))
          )}
          {historyCursor && (
            <div className="pt-3 text-center">
              <Button variant="outline" size="sm" onClick={() => void loadHistory(historyCursor)} disabled={historyLoading}>
                {historyLoading ? <Loader2 className="size-3 animate-spin mr-1" /> : null} Tải thêm
              </Button>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setHistoryOpen(false)}>Đóng</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Prepare Roadmap Dialog */}
    <Dialog open={roadmapDialogOpen} onOpenChange={setRoadmapDialogOpen}>
      <DialogContent>
        <DialogTitle>Chuẩn bị My Roadmap</DialogTitle>
        <DialogDescription className="my-2 leading-6">
          AI sẽ phân tích mục tiêu của bạn và đối chiếu các Skill công khai trong catalog NexEdu để đề xuất lộ trình. Bạn sẽ được xem trước các kỹ năng và toàn quyền chỉnh sửa hoặc xác nhận trước khi lưu thành My Roadmap.
        </DialogDescription>
        <div className="flex flex-col gap-2 my-3">
          <label htmlFor="roadmap-goal-input" className="text-xs font-medium text-foreground">
            Mục tiêu học tập của bạn:
          </label>
          <Textarea
            id="roadmap-goal-input"
            value={roadmapGoal}
            onChange={(e) => setRoadmapGoal(e.target.value)}
            placeholder="Ví dụ: Tôi muốn học lập trình Java Backend từ cơ bản đến nâng cao..."
            maxLength={4000}
            className="min-h-20"
          />
        </div>
        <p className="text-sm text-muted-foreground">{operatorCapabilities?.disclosure ?? 'Trợ lý tạo lộ trình hiện chưa khả dụng.'}</p>
        <label className="my-3 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={operatorConsent} onChange={event => setOperatorConsent(event.target.checked)} />
          <span>Tôi đồng ý gửi mục tiêu và các góp ý tiếp theo cho Trợ lý để chuẩn bị đề xuất. Tôi sẽ xác nhận riêng trước khi tạo My Roadmap.</span>
        </label>
        <label className="my-3 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={consentVersion === versions} onChange={event => setConsentVersion(event.target.checked ? versions : '')} />
          <span>Tôi đồng ý mở hội thoại NexEdu theo điều khoản {capabilities?.termsVersion}. Hội thoại được giữ tối đa 7 ngày; tôi có thể xóa sớm. Không gửi thông tin cá nhân, nội dung riêng tư hoặc mật khẩu.</span>
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={() => setRoadmapDialogOpen(false)}>Hủy</Button>
          <Button
            disabled={!roadmapGoal.trim() || busy || !operatorConsent || !operatorCapabilities?.enabled || consentVersion !== versions}
            loading={busy}
            onClick={() => void handlePrepareRoadmap(roadmapGoal)}
          >
            <Sparkles className="size-4" /> Bắt đầu chuẩn bị
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={consentOpen} onOpenChange={setConsentOpen} aria-labelledby="companion-consent-title" aria-describedby="companion-consent-description">
      <DialogContent>
        <DialogTitle id="companion-consent-title">Trước khi trò chuyện với AI</DialogTitle>
        <DialogDescription id="companion-consent-description" className="my-4 leading-6">
          {capabilities?.developmentPreview ? 'Đây là bản kiểm tra development với câu trả lời soạn sẵn. Không gửi dữ liệu đến Gemini. Chỉ dùng câu hỏi mẫu công khai để kiểm tra giao diện và link học tiếp.' : 'Câu hỏi và phần hội thoại cần thiết sẽ được gửi đến Gemini để giải thích kiến thức chung. Nội dung nguồn học NexEdu không được gửi đến Gemini; NexEdu thêm các link học tiếp đã quản lý sau khi AI trả lời. Với Gemini miễn phí, Google có thể sử dụng nội dung để cải thiện sản phẩm và người đánh giá có thể đọc dữ liệu. Không gửi dữ liệu nhạy cảm, thông tin cá nhân hoặc nội dung riêng tư.'} Nội dung hội thoại được giữ tối đa 7 ngày; metadata thông thường tối đa 30 ngày. Dấu vết kế toán của lượt chưa xác định kết quả được giữ đến khi xử lý an toàn. Bạn có thể xóa hội thoại sớm. AI có thể trả lời sai; hãy đối chiếu nguồn học.
        </DialogDescription>
        <p className="mb-4 text-xs text-muted-foreground">Điều khoản {capabilities?.termsVersion} · Hồ sơ {capabilities?.profileVersion}</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => setConsentOpen(false)}>Để sau</Button>
          <Button onClick={() => void send(true)} disabled={!capabilities?.enabled}>Đồng ý và tiếp tục</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <ConfirmDialog
      isOpen={deleteOpen}
      onClose={() => setDeleteOpen(false)}
      title="Xóa hội thoại này?"
      message="Câu hỏi và câu trả lời sẽ bị xóa, hội thoại này không thể nhận lượt mới. Yêu cầu Agent đã nhận có trạng thái và đồng ý riêng, có thể tiếp tục xử lý. Trước khi xóa, hãy mở và lưu URL Mở chi tiết yêu cầu để kiểm tra hoặc dừng riêng tác vụ. Lộ trình và tiến độ học được giữ nguyên."
      variant="danger"
      confirmLabel="Xóa hội thoại"
      onConfirm={async () => {
        const result = await api(`/conversations/${conversationId}`, { method: 'DELETE' });
        if (!alive.current) return false;
        if (!result.success) { setError(result.message); return false; }
        currentConversationId.current = '';
        setConversation(null);
        setConversationId('');
        setDraft('');
        setConsentVersion('');
        setHasPending(false); setActionPending(false); setHasPendingFeedback(false);
        setFeedbackTask(null); setSelectedContexts([]); setContextEpoch(value => value + 1); setMode('CHAT');
        pendingAction.current = null; pendingFeedback.current = null;
        pending.current = null;
        creationId.current = '';
        try { sessionStorage.removeItem(storageKey); } catch {}
        router.replace('/my-roadmaps/operator', { scroll: false });
      }}
    />
  </PublicPageShell>;
}
