'use client';

import { CompanionContextPicker } from './companion-context-picker';
import { CompanionMarkdown } from './companion-markdown';
import type { CompanionContextRef, ResolvedCompanionContext } from '@lms/types';
import { CompanionPracticeCard } from './companion-practice-card';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Compass,
  Loader2,
  Map,
  PanelLeft,
  Paperclip,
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
  companionAttachmentViewSchema,
  initCompanionAttachmentResponseSchema,
  companionTurnViewSchema,
  type CompanionCapabilities,
  type CompanionConversationList,
  type CompanionConversationSummary,
  type CompanionConversationView,
  type CreateCompanionTurnRequest,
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
import { isTaintedCompanionTurn } from './companion-turn-privacy';
import { isRetryableImageTurnResponse, ownsActiveImageSend, shouldRevokeLateAllocation } from './image-send-lifecycle';
import { clearPendingImageTurn, readCompanionSessionHint, serializeCompanionSessionHint, type PendingImageTurn } from './companion-session-hint';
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
  LOCAL_QUOTA_DENIED: 'Gemini đang chạm giới hạn sử dụng hoặc quota dùng chung. Hãy thử lại sau.',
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

function AnswerText({ text }: { text: string }) {
  return <CompanionMarkdown text={text} />;
}

// Detect user intent to select/create a roadmap from conversation
function detectRoadmapIntent(text: string): { isIntent: boolean; extractedGoal?: string } {
  const lower = text.toLowerCase().trim();

  // Guard against negations: e.g. "đừng tạo roadmap", "không thêm vào roadmap", "chưa muốn tạo lộ trình"
  const negationPattern = /(?:không|đừng|chưa|hủy|ngưng|thôi|chớ)\s+(?:muốn\s+)?(?:thêm|tạo|chuẩn bị|chọn|lưu|làm)/i;
  if (negationPattern.test(lower) || /^(?:không|đừng|chưa|hủy|thôi)/i.test(lower)) {
    return { isIntent: false };
  }

  const intentPatterns = [
    /(?:thêm|tạo|lưu|chọn|chuẩn bị)\s+(?:vào\s+)?(?:my\s+roadmap|lộ trình(?: của tôi)?)/i,
    /(?:thêm|tạo|chuẩn bị|chọn)\s+roadmap/i,
    /(?:tôi\s+)?chọn\s+roadmap/i,
    /(?:thêm|đưa)\s+vào\s+lộ trình/i,
    /tạo\s+(?:lộ trình|roadmap)\s+(?:cho tôi|giúp tôi)/i,
    /thêm\s+vào\s+my\s+roadmap/i,
  ];

  const hasIntent = intentPatterns.some(p => p.test(lower));
  if (!hasIntent) return { isIntent: false };

  const extractPatterns = [
    /(?:chọn|thêm|tạo|chuẩn bị)\s+roadmap\s+([^.,!?\n]+)/i,
    /(?:thêm|lưu)\s+([^.,!?\n]+?)\s+vào\s+(?:my\s+roadmap|lộ trình)/i,
    /(?:tạo|chuẩn bị)\s+lộ trình\s+([^.,!?\n]+)/i,
  ];

  for (const pattern of extractPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      let candidate = match[1]
        .replace(/^(này|đó|cho tôi|giúp tôi|của tôi)\s*/i, '')
        .replace(/\s+(?:này|đó|kia|trên|đi|nhé|nha|ạ|luôn|vào\s+my\s+roadmap|vào\s+lộ trình).*$/i, '')
        .trim();
      if (candidate.length > 1 && !/^(này|đó|nhé|nha|đi|luôn|ạ)$/i.test(candidate)) {
        return { isIntent: true, extractedGoal: candidate };
      }
    }
  }

  return { isIntent: true };
}

function resolveGoalFromConversation(
  conv: CompanionConversationView | null,
  _contexts: ResolvedCompanionContext[]
): string | null {
  // R02: Never export or derive roadmap goal from LOCAL_ONLY / private context titles
  if (!conv || !conv.turns.length) return null;

  for (let i = conv.turns.length - 1; i >= 0; i--) {
    const turn = conv.turns[i];
    if (!turn || isTaintedCompanionTurn(turn)) continue;

    // Prioritize technology keyword extracted from the user's inquiry
    if (turn.inputText) {
      const techMatch = turn.inputText.match(/(?:học|lộ trình|trở thành|làm|về|nghiên cứu|chọn)\s+([A-Za-z0-9+#.\s]+?)(?:\s+(?:cơ bản|nâng cao|này|đó|như thế nào|là gì|không|\?|$))/i);
      if (techMatch && techMatch[1] && techMatch[1].trim().length > 1) {
        const candidate = techMatch[1].trim();
        if (!/^(gì|sao|thế nào|được|chưa)$/i.test(candidate)) {
          return candidate;
        }
      }
      const match = turn.inputText.match(/(?:lộ trình|học|roadmap)\s+([^.,?!]+)/i);
      if (match && match[1]) {
        const candidate = match[1].replace(/(?:này|đó|không|nhỉ|ạ)\??$/i, '').trim();
        if (candidate.length > 2) return candidate;
      }
    }

    if (turn.result?.relatedResources?.length) {
      const roadmapResource = turn.result.relatedResources.find(r => (r.kind as string) === 'ROADMAP' || (r.kind as string) === 'SKILL');
      if (roadmapResource?.title) return roadmapResource.title;
    }

    if (turn.inputText) {
      const cleaned = turn.inputText.replace(/là gì\??|như thế nào\??|sao\??/gi, '').trim();
      if (cleaned.length > 2 && cleaned.length < 50) return cleaned;
    }
  }
  return null;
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
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 text-sm text-muted-foreground shadow-xs">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" />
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
    <div className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-card/90 p-5 shadow-sm backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </div>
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
              <span key={skillId} className="rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-mono text-secondary-foreground border border-border/40">
                {skillId}
              </span>
            ))}
          </div>
        </div>
      )}

      {isExecuting && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" />
          {task.status === 'APPLY_QUEUED' || task.status === 'VERIFYING'
            ? 'Đang tạo My Roadmap và kiểm tra kết quả...'
            : 'AI đang phân tích catalog và chuẩn bị lộ trình...'}
        </p>
      )}

      {task.status === 'PARTIAL' && (
        <p role="status" className="text-sm text-muted-foreground">
          Kết quả chưa được xác minh. Hệ thống không tự gửi lại yêu cầu hoặc tạo lộ trình thay thế. Hãy kiểm tra chi tiết tác vụ.
        </p>
      )}

      {!isCompleted && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link href={`/my-roadmaps/operator?task=${taskId}`} className="text-xs text-primary underline font-medium">
            Mở chi tiết yêu cầu
          </Link>
          {task.status === 'PARTIAL' && (
            <Button type="button" size="sm" variant="outline" disabled={actionBusy} onClick={() => setReadRevision(value => value + 1)}>
              Kiểm tra trạng thái
            </Button>
          )}
          {!isWaitingConfirm && isOperatorTaskActive(task) && (
            <Button type="button" size="sm" variant="outline" disabled={actionBusy || recovering} onClick={() => void runAction('cancel')}>
              Dừng yêu cầu
            </Button>
          )}
        </div>
      )}

      {isCompleted && planId && (
        <div className="flex items-center justify-between rounded-xl bg-green-500/10 border border-green-500/20 p-3.5 text-sm text-green-700 dark:text-green-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span className="font-medium">Lộ trình của bạn đã được tạo thành công!</span>
          </div>
          <Link
            href={`/my-roadmaps/${planId}`}
            className="inline-flex items-center gap-1 font-semibold underline hover:text-green-800 focus-visible:outline-2 focus-visible:outline-ring"
          >
            Xem My Roadmap <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      {(recovering || pollExhausted) && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {recovering && (
            <Button type="button" variant="outline" size="sm" disabled={actionBusy} onClick={() => void runAction(pendingCommand.current!.action)}>
              Thử lại cùng yêu cầu
            </Button>
          )}
          {pollExhausted && (
            <Button type="button" variant="link" size="sm" disabled={actionBusy} onClick={() => setReadRevision(value => value + 1)}>
              Kiểm tra trạng thái
            </Button>
          )}
        </div>
      )}

      {isWaitingConfirm && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border/50">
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
  const [privacyExpanded, setPrivacyExpanded] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  // Layout states: Left Sidebar and Right Context Panel
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [contextPanelOpen, setContextPanelOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSidebarOpen(true);
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contextPanelOpen) setContextPanelOpen(false);
        else if (sidebarOpen && typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [contextPanelOpen, sidebarOpen]);

  // Conversation History state
  const [historyList, setHistoryList] = useState<CompanionConversationSummary[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [turnCursor, setTurnCursor] = useState<string | null>(null);
  const [turnsLoading, setTurnsLoading] = useState(false);
  const turnPaginationConversation = useRef('');

  // Proposal feedback mode
  const [feedbackTask, setFeedbackTask] = useState<OperatorTaskView | null>(null);

  // Roadmap goal preparation dialog & pending action for consent
  const [roadmapDialogOpen, setRoadmapDialogOpen] = useState(false);
  const [roadmapGoal, setRoadmapGoal] = useState('');
  const [pendingGoalForConsent, setPendingGoalForConsent] = useState<string | null>(null);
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
  const conversationRefreshes = useRef(new globalThis.Map<string, Promise<CompanionConversationView | null>>());
  const pending = useRef<CreateCompanionTurnRequest | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<{
    file: File;
    previewUrl: string;
    filename: string;
    size: number;
    mimeType: string;
    requestId: string;
    attachmentId?: string;
  } | null>(null);
  const [imageConsentVersion, setImageConsentVersion] = useState('');
  const [imageTurnDispatching, setImageTurnDispatching] = useState(false);
  const [acceptedTurnId, setAcceptedTurnId] = useState<string | null>(null);
  const [pendingImageReplay, setPendingImageReplay] = useState(false);
  const [requiresFreshPublicGoal, setRequiresFreshPublicGoal] = useState(false);
  const selectedImageRef = useRef<typeof selectedImage>(null);
  const imageUploadController = useRef<AbortController | null>(null);
  const [unavailableImages, setUnavailableImages] = useState<Set<string>>(() => new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const storageKey = `nexedu-companion:${actorId}`;
  const versions = capabilities ? `${capabilities.termsVersion}:${capabilities.profileVersion}` : '';
  const imagePolicy = capabilities?.imagePolicy?.enabled ? capabilities.imagePolicy : null;
  const imagePolicyVersion = imagePolicy ? `${imagePolicy.termsVersion}:${imagePolicy.profileVersion}` : '';
  const imageConsentAccepted = !!imagePolicyVersion && imageConsentVersion === imagePolicyVersion;
  const activeTurn = conversation?.turns.find(turn => pendingStatus(turn.status));
  const activeTurnId = acceptedTurnId ?? activeTurn?.turnId ?? null;
  const activeTurnPending = !!activeTurnId;
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isAtBottomRef = useRef(true);

  const handleScroll = useCallback(() => {
    const el = transcriptContainerRef.current;
    if (!el) return;
    const threshold = 120;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
    setIsAtBottom(atBottom);
    isAtBottomRef.current = atBottom;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = transcriptContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
      setIsAtBottom(true);
      isAtBottomRef.current = true;
    }
  }, []);

  // Auto-scroll only when learner is at the bottom
  useEffect(() => {
    if (isAtBottomRef.current && (conversation?.turns.length || activeTurnPending)) {
      scrollToBottom('smooth');
    }
  }, [conversation?.turns.length, activeTurnPending, scrollToBottom]);

  // Scroll to bottom immediately when switching conversation
  useEffect(() => {
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    const timer = setTimeout(() => {
      scrollToBottom('auto');
    }, 50);
    return () => clearTimeout(timer);
  }, [conversationId, scrollToBottom]);

  const api = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const controller = new AbortController();
    requests.current.add(controller);
    try {
      const result = await personalApi<T>(base + path, { ...init, signal: controller.signal }, actorId);
      if (alive.current && isOperatorAuthContextChanged(result)) {
        alive.current = false;
        for (const request of requests.current) request.abort();
        const image = selectedImageRef.current;
        if (image) {
          URL.revokeObjectURL(image.previewUrl);
          const pendingImageId = pending.current?.imageRefs?.[0]?.attachmentId;
          if (image.attachmentId && image.attachmentId !== pendingImageId && currentConversationId.current) {
            void fetch(`${base}/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, {
              method: 'DELETE', headers: { 'x-expected-user-id': actorId ?? '' }, credentials: 'same-origin', keepalive: true,
            }).catch(() => undefined);
          }
        }
        selectedImageRef.current = null;
        setSelectedImage(null);
        setImageConsentVersion('');
        setAcceptedTurnId(null);
        try { sessionStorage.removeItem(storageKey); } catch {}
        pending.current = null; creationId.current = '';
        setConversation(null); setConversationId(''); setDraft(''); setCapabilities(null); setConsentOpen(false);
        setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
      }
      return result;
    } finally { requests.current.delete(controller); }
  }, [actorId, storageKey]);

  const clearSelectedImage = (revoke = true) => {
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
  };

  const openRoadmapDialog = (goal: string) => {
    const freshPublicGoalRequired = !!conversation?.turns.some(isTaintedCompanionTurn);
    setRequiresFreshPublicGoal(freshPublicGoalRequired);
    setRoadmapGoal(freshPublicGoalRequired ? '' : goal);
    setRoadmapDialogOpen(true);
  };

  const rememberAcceptedTurn = useCallback((turnId: string | null) => {
    setAcceptedTurnId(turnId);
    const id = currentConversationId.current;
    if (!id) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ conversationId: id, ...(turnId ? { acceptedTurnId: turnId } : {}) }));
    } catch { /* Owner API remains the source of truth. */ }
  }, [storageKey, setAcceptedTurnId]);

  const clearPendingImageHint = useCallback((id: string) => {
    try {
      const hint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      if (hint?.conversationId === id) sessionStorage.setItem(storageKey, serializeCompanionSessionHint(clearPendingImageTurn(hint)));
    } catch { /* Best effort recovery hint cleanup. */ }
  }, [storageKey]);

  useEffect(() => {
    alive.current = true;
    const controllers = requests.current;
    return () => {
      alive.current = false;
      controllers.forEach(request => request.abort());
      conversationRefreshes.current.clear();
      const pendingImageId = pending.current?.imageRefs?.[0]?.attachmentId;
      pending.current = null;
      const image = selectedImageRef.current;
      if (image) {
        URL.revokeObjectURL(image.previewUrl);
        if (image.attachmentId && image.attachmentId !== pendingImageId && currentConversationId.current) {
          void fetch(`${base}/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, {
            method: 'DELETE', headers: { 'x-expected-user-id': actorId ?? '' }, credentials: 'same-origin', keepalive: true,
          }).catch(() => undefined);
        }
      }
      selectedImageRef.current = null;
    };
  }, [actorId]);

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

  useEffect(() => {
    if (!actorId) return;
    let current = true;
    void personalApi<OperatorCapabilities>('/api/learning-operator/capabilities', undefined, actorId).then(result => {
      if (current && alive.current && result.success && result.data) setOperatorCapabilities(result.data);
    });
    void api<unknown>('/capabilities').then(result => {
      if (!current || !alive.current) return;
      const parsed = companionCapabilitiesSchema.safeParse(result.data);
      if (result.success && parsed.success) {
        setCapabilities(parsed.data);
        setError('');
        if (parsed.data.features.history) void loadHistory();
      }
      else setError('Không tải được trạng thái AI. Bạn có thể thử lại hoặc mở nguồn học NexEdu.');
      try {
        const stored = readCompanionSessionHint(sessionStorage.getItem(storageKey));
        if (stored) {
          const storedConversationId = stored.conversationId;
          if (!initialConversationId && !currentConversationId.current) {
            currentConversationId.current = storedConversationId;
            setConversationId(storedConversationId);
          }
          const targetConversationId = initialConversationId ?? currentConversationId.current;
          if (storedConversationId === targetConversationId && stored.acceptedTurnId) {
            setAcceptedTurnId(stored.acceptedTurnId);
          }
          if (storedConversationId === targetConversationId && stored.pendingImageTurn) {
            pending.current = stored.pendingImageTurn;
            setHasPending(true);
            setDraft(stored.pendingImageTurn.text);
            setPendingImageReplay(true);
          }
        }
      } catch { /* URL recovery remains available. */ }
      setLoading(false);
    });
    return () => { current = false; };
  }, [actorId, api, initialConversationId, storageKey, retry, loadHistory]);

  const refresh = useCallback(async (id: string) => {
    const existing = conversationRefreshes.current.get(id);
    if (existing) return existing;
    const operation: Promise<CompanionConversationView | null> = api<unknown>(`/conversations/${id}?limit=50`).then(result => {
      if (!alive.current || currentConversationId.current !== id || conversationRefreshes.current.get(id) !== operation) return null;
      const parsed = companionConversationViewSchema.safeParse(result.data);
      if (result.success && parsed.success) {
        const view = parsed.data;
        if (turnPaginationConversation.current !== id) {
          turnPaginationConversation.current = id;
          setTurnCursor(view.nextCursor);
        }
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
  }, [api]);

  useEffect(() => {
    if (!actorId || !conversationId || conversation?.conversationId === conversationId) return;
    void refresh(conversationId);
  }, [actorId, conversationId, conversation?.conversationId, refresh]);

  const loadOlderTurns = async () => {
    if (!turnCursor || !conversation || turnsLoading) return;
    setTurnsLoading(true);
    try {
      const result = await api<unknown>(`/conversations/${conversation.conversationId}?limit=50&cursor=${encodeURIComponent(turnCursor)}`);
      const parsed = companionConversationViewSchema.safeParse(result.data);
      if (!result.success || !parsed.success || parsed.data.conversationId !== currentConversationId.current) {
        setError(result.message || 'Không tải được các tin nhắn cũ hơn.');
        return;
      }
      setConversation(previous => {
        if (!previous || previous.conversationId !== parsed.data.conversationId) return previous;
        const turns = new globalThis.Map([...previous.turns, ...parsed.data.turns].map(turn => [turn.turnId, turn]));
        return { ...previous, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
      });
      setTurnCursor(parsed.data.nextCursor);
    } finally { setTurnsLoading(false); }
  };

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

  useEffect(() => {
    const replayBody = pending.current;
    if (!pendingImageReplay || !conversationId || !actorId || !replayBody?.imageRefs?.length || !replayBody.imageConsent) return;
    let cancelled = false;
    commandLock.current = true;
    setBusy(true);
    setImageTurnDispatching(true);

    const replay = async () => {
      try {
        const current = await refresh(conversationId);
        if (cancelled || !alive.current) return;
        if (!current) {
          setHasPending(true);
          setError('Không khôi phục được hội thoại để xác nhận lần gửi ảnh trước. Bản yêu cầu đã được giữ lại.');
          return;
        }
        if (current.status !== 'ACTIVE') {
          pending.current = null;
          setHasPending(false);
          clearPendingImageHint(conversationId);
          setError('Hội thoại không còn hoạt động; yêu cầu ảnh chưa gửi được.');
          return;
        }

        const result = await api<CompanionTurnAccepted>(`/conversations/${conversationId}/turns`, {
          method: 'POST', body: JSON.stringify(replayBody),
        });
        if (cancelled || !alive.current) return;
        const accepted = companionTurnAcceptedSchema.safeParse(result.data);
        if (result.success && accepted.success) {
          rememberAcceptedTurn(accepted.data.turnId);
          pending.current = null;
          setHasPending(false);
          setDraft('');
          await refresh(conversationId);
          void loadHistory();
          return;
        }

        const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
        if (isRetryableImageTurnResponse(result.code, reason)) {
          setHasPending(true);
        } else if ([400, 403].includes(result.code)
          || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_DISABLED', 'POLICY_NOT_APPROVED', 'STALE_TASK'].includes(reason)) {
          pending.current = null;
          setHasPending(false);
          clearPendingImageHint(conversationId);
        } else {
          setHasPending(true);
        }
        setError(result.message || 'Chưa xác định được kết quả khôi phục. Bản yêu cầu ảnh được giữ lại để thử lại sau.');
      } catch {
        if (!cancelled && alive.current) {
          setHasPending(true);
          setError('Chưa xác nhận được kết quả lần gửi ảnh trước. Bản yêu cầu được giữ lại để thử lại sau.');
        }
      } finally {
        commandLock.current = false;
        if (!cancelled && alive.current) { setImageTurnDispatching(false); setBusy(false); setPendingImageReplay(false); }
      }
    };

    void replay();
    return () => { cancelled = true; };
  }, [pendingImageReplay, conversationId, actorId, api, refresh, rememberAcceptedTurn, loadHistory, clearPendingImageHint]);

  useEffect(() => {
    if (!conversationId || !actorId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    if (!activeTurnId) return;
    const poll = async () => {
      const turn = await refreshActiveTurn(conversationId, activeTurnId);
      if (cancelled) return;
      if (!turn || pendingStatus(turn.status)) {
        attempts++;
        timer = setTimeout(poll, Math.min(1000 + attempts * 200, 3000));
      } else {
        await refresh(conversationId);
        if (acceptedTurnId === activeTurnId) rememberAcceptedTurn(null);
      }
    };
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [actorId, activeTurnId, acceptedTurnId, conversationId, refresh, refreshActiveTurn, rememberAcceptedTurn, retry]);

  const remember = (id: string, resetTarget = true) => {
    const turnId = currentConversationId.current === id ? acceptedTurnId : null;
    if (resetTarget && currentConversationId.current !== id) {
      clearSelectedImage();
      setFeedbackTask(null); setDraft(''); setMode('CHAT'); setSelectedContexts([]); setContextEpoch(value => value + 1); setConversation(null);
      setAcceptedTurnId(null);
    }
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    currentConversationId.current = id;
    setConversationId(id);
    router.replace(`/my-roadmaps/operator?conversation=${id}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`, { scroll: false });
    try {
      const existingHint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      const pendingImageTurn = existingHint?.conversationId === id ? existingHint.pendingImageTurn : undefined;
      sessionStorage.setItem(storageKey, serializeCompanionSessionHint({ conversationId: id, ...(turnId ? { acceptedTurnId: turnId } : {}), ...(pendingImageTurn ? { pendingImageTurn } : {}) }));
    } catch { /* URL recovery remains the path. */ }
  };
  const handlePrepareRoadmap = async (goalText: string, explicitRequestId?: string) => {
    if (!actorId || !goalText.trim() || !capabilities?.enabled || !operatorCapabilities?.enabled || !operatorCapabilities.termsVersion || busy || activeTurnPending || hasPending) return;
    if (commandLock.current) return;
    if (!operatorConsent) {
      setError('Vui lòng đồng ý với điều khoản Trợ lý trước khi bắt đầu.');
      return;
    }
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
        requestId: explicitRequestId ?? newPersonalCommandId(), expectedRevision: current.revision, goal: goalText.trim(),
        operatorConsent: {termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true},
      }};
      const actionResult = await api<CompanionRoadmapActionAccepted>(
        `/conversations/${pendingAction.current.conversationId}/actions/roadmap`,
        {method: 'POST', body: JSON.stringify(pendingAction.current.body)});
      if (!alive.current) return;
      if (actionResult.success) {
        if (actionResult.data?.turnId) rememberAcceptedTurn(actionResult.data.turnId);
        pendingAction.current = null; setActionPending(false);
        setDraft('');
        setRoadmapGoal('');
        await refresh(current.conversationId);
        void loadHistory();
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
    if (actionPending) return;
    if (!actorId || !draft.trim() || !capabilities?.enabled || commandLock.current || activeTurnPending) return;

    if (selectedImage && (!imagePolicy || !capabilities.features.images || !imageConsentAccepted || feedbackTask || mode !== 'CHAT')) {
      setError(feedbackTask ? 'Góp ý lộ trình không hỗ trợ gửi ảnh.' : 'Vui lòng đọc và đồng ý riêng với thông tin xử lý ảnh trước khi gửi.');
      return;
    }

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

    // Check if user is expressing intent to create/select a roadmap
    const roadmapIntent = selectedImage || pending.current?.imageRefs?.length
      ? { isIntent: false, extractedGoal: '' }
      : detectRoadmapIntent(draft.trim());
    if (roadmapIntent.isIntent) {
      const taintedConversation = !!conversation?.turns.some(isTaintedCompanionTurn);
      let goal = taintedConversation ? undefined : roadmapIntent.extractedGoal;
      if (!goal && !taintedConversation) {
        goal = resolveGoalFromConversation(conversation, selectedContexts) ?? undefined;
      }

      if (!goal && !taintedConversation) {
        setError('Vui lòng cho biết bạn muốn chuẩn bị My Roadmap cho công nghệ hoặc kỹ năng nào (ví dụ: Frontend, Backend, Java)?');
        return;
      }

      if (taintedConversation && !goal) {
        setError('Vui lòng nhập một mục tiêu công khai mới để chuẩn bị My Roadmap.');
        openRoadmapDialog('');
        return;
      }

      setDraft('');
      setOperatorConsent(false);
      openRoadmapDialog(goal ? (goal.toLowerCase().startsWith('lộ trình') ? goal : `Lộ trình ${goal}`) : '');
      return;
    }

    if (accepted && pendingGoalForConsent) {
      const goalToRun = pendingGoalForConsent;
      setPendingGoalForConsent(null);
      setConsentVersion(versions);
      setDraft('');
      setRoadmapGoal(goalToRun);
      setOperatorConsent(false);
      setRoadmapDialogOpen(true);
      return;
    }

    if (currentConversationId.current && !conversation) { setError('Đang khôi phục hội thoại. Hãy tải lại trạng thái trước khi gửi.'); return; }
    if (!accepted && consentVersion !== versions) { setConsentOpen(true); return; }
    commandLock.current = true; setBusy(true); setError(''); setConsentOpen(false);
    if (accepted) setConsentVersion(versions);
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    scrollToBottom('smooth');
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
        void loadHistory();
      }
      if (current.status !== 'ACTIVE') return;
      let readyAttachmentId: string | undefined;
      if (selectedImage) {
        if (!imagePolicy) { setError('Chính sách xử lý ảnh hiện không khả dụng. Hãy gỡ ảnh hoặc gửi câu hỏi dạng chữ.'); return; }
        let attachmentId = selectedImage.attachmentId;
        let status: string | undefined;
        if (attachmentId) {
          const currentAttachment = await api<unknown>(`/conversations/${current.conversationId}/attachments/${attachmentId}`);
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          const parsedStatus = companionAttachmentViewSchema.safeParse(currentAttachment.data);
          if (!currentAttachment.success || !parsedStatus.success) { setError(currentAttachment.message || 'Không kiểm tra được trạng thái ảnh. Bản nháp được giữ.'); return; }
          status = parsedStatus.data.status;
          if (status === 'READY') readyAttachmentId = attachmentId;
          else if (status !== 'ALLOCATED') { setError('Ảnh không còn sẵn sàng để gửi. Hãy gỡ ảnh và chọn lại.'); return; }
        } else {
          const allocated = await api<unknown>(`/conversations/${current.conversationId}/attachments`, {
            method: 'POST', body: JSON.stringify({
              requestId: selectedImage.requestId,
              filename: selectedImage.filename,
              mimeType: selectedImage.mimeType,
              size: selectedImage.size,
              consent: { termsVersion: imagePolicy.termsVersion, profileVersion: imagePolicy.profileVersion, accepted: true },
            }),
          });
          const parsedAllocation = initCompanionAttachmentResponseSchema.safeParse(allocated.data);
          if (!alive.current) {
            if (parsedAllocation.success && shouldRevokeLateAllocation(alive.current, allocated.success, parsedAllocation.success)) {
              void fetch(`${base}/conversations/${current.conversationId}/attachments/${parsedAllocation.data.attachmentId}`, {
                method: 'DELETE', headers: { 'x-expected-user-id': actorId }, credentials: 'same-origin', keepalive: true,
              }).catch(() => undefined);
            }
            return;
          }
          if (!allocated.success || !parsedAllocation.success) { setError(allocated.message || 'Không thể chuẩn bị ảnh. Bản nháp được giữ.'); return; }
          attachmentId = parsedAllocation.data.attachmentId;
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId)) {
            void api(`/conversations/${current.conversationId}/attachments/${attachmentId}`, { method: 'DELETE' });
            return;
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
            const uploaded = await fetch(`${base}/conversations/${current.conversationId}/attachments/${attachmentId}/upload`, {
              method: 'PUT', headers: { 'content-type': selectedImage.mimeType, 'x-expected-user-id': actorId },
              body: selectedImage.file, signal: uploadController.signal, credentials: 'same-origin', cache: 'no-store',
            });
            if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
            if (!uploaded.ok) {
              let message = 'Tải ảnh lên chưa hoàn tất. Hãy thử lại cùng ảnh hoặc gỡ ảnh để gửi dạng chữ.';
              try { const payload = await uploaded.json(); if (typeof payload?.message === 'string') message = payload.message; } catch {}
              if (!alive.current) return;
              setError(message); return;
            }
          } finally {
            requests.current.delete(uploadController);
            if (imageUploadController.current === uploadController) imageUploadController.current = null;
          }
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          const completed = await api<unknown>(`/conversations/${current.conversationId}/attachments/${attachmentId}/complete`, {
            method: 'POST', body: JSON.stringify({ requestId: selectedImage.requestId }),
          });
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          const parsedCompletion = companionAttachmentViewSchema.safeParse(completed.data);
          if (!completed.success || !parsedCompletion.success || parsedCompletion.data.status !== 'READY') {
            setError(completed.message || 'Ảnh chưa sẵn sàng. Bản nháp được giữ; hãy kiểm tra trạng thái rồi thử lại.'); return;
          }
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          readyAttachmentId = attachmentId;
        }
      }
      if (selectedImage && !ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, readyAttachmentId)) return;
      if (!pending.current) {
        pending.current = {
          requestId: newPersonalCommandId(),
          expectedRevision: current.revision,
          text: draft.trim(),
          ...(mode === 'PRACTICE'
            ? { mode, practice: { count: practiceCount, format: practiceFormat } }
            : readyAttachmentId
              ? {
                  imageRefs: [{ attachmentId: readyAttachmentId }],
                  imageConsent: {
                    termsVersion: imagePolicy!.termsVersion,
                    profileVersion: imagePolicy!.profileVersion,
                    accepted: true,
                  },
                }
              : selectedContexts.length > 0
                ? {
                    contextRefs: selectedContexts.map((c) => c.ref),
                    contextSnapshot: selectedContexts.map((c) => ({
                      ref: c.ref,
                      contentHash: c.freshness.contentHash,
                      ...(c.freshness.roadmapRevision !== undefined
                        ? { roadmapRevision: c.freshness.roadmapRevision }
                        : {}),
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
        } catch { /* Keep the in-memory idempotency key; the API remains authoritative. */ }
      }
      setImageTurnDispatching(Boolean(readyAttachmentId));
      const result = await api<CompanionTurnAccepted>(`/conversations/${current.conversationId}/turns`, { method: 'POST', body: JSON.stringify(pending.current) });
      if (!alive.current) return;
      const acceptedTurn = companionTurnAcceptedSchema.safeParse(result.data);
      if (result.success && acceptedTurn.success) {
        rememberAcceptedTurn(acceptedTurn.data.turnId);
        pending.current = null; setDraft(''); clearSelectedImage(false);
        await refresh(current.conversationId); setRetry(value => value + 1);
        void loadHistory();
      } else {
        if (result.data && typeof result.data === 'object' && 'reason' in result.data && result.data.reason === 'CONSENT_STALE') {
          currentConversationId.current = ''; creationId.current = ''; pending.current = null; setAcceptedTurnId(null);
          setConversation(null); setConversationId(''); setConsentVersion('');
          try { sessionStorage.removeItem(storageKey); } catch {}
          router.replace('/my-roadmaps/operator', { scroll: false });
          setError('Điều khoản đã thay đổi. Câu hỏi được giữ; hãy gửi lại và đồng ý cho hội thoại mới.');
          return;
        }
        const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
        const retryableImage = isRetryableImageTurnResponse(result.code, reason);
        const terminalImage = [400, 403].includes(result.code)
          || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_DISABLED', 'POLICY_NOT_APPROVED', 'STALE_TASK'].includes(reason);
        const clearPending = pending.current?.imageRefs?.length
          ? !retryableImage && terminalImage
          : [400, 403, 429].includes(result.code) || ['STALE_TASK', 'BUSY', 'QUOTA_EXCEEDED'].includes(reason);
        if (clearPending) {
          if (pending.current?.imageRefs?.length) clearPendingImageHint(current.conversationId);
          pending.current = null;
          setHasPending(false);
        } else if (pending.current?.imageRefs?.length) {
          setHasPending(true);
        }
        setError((turnReasons[reason] ?? result.message) + (pending.current ? ' Bản nháp được giữ; thử lại sẽ dùng cùng mã yêu cầu.' : ' Bản nháp được giữ để bạn chỉnh sửa hoặc thử lại.'));
        await refresh(current.conversationId);
      }
    } catch {
      if (alive.current) setError('Tải ảnh hoặc gửi yêu cầu bị gián đoạn. Bản nháp được giữ; hãy kiểm tra trạng thái trước khi thử lại.');
    } finally { commandLock.current = false; if (alive.current) { setImageTurnDispatching(false); setHasPending(Boolean(pending.current)); setBusy(false); composer.current?.focus(); } }
  };

  const newChat = () => {
    if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return;
    clearSelectedImage();
    setConversation(null); setConversationId(''); setConsentVersion(''); setError(''); setDraft(''); setHasPending(false);
    setFeedbackTask(null); setMode('CHAT'); setSelectedContexts([]); setContextEpoch(value => value + 1);
    creationId.current = ''; pending.current = null;
    setPendingImageReplay(false);
    setAcceptedTurnId(null);
    currentConversationId.current = '';
    turnPaginationConversation.current = '';
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    try { sessionStorage.removeItem(storageKey); } catch { /* Best effort hint cleanup. */ }
    router.replace('/my-roadmaps/operator', { scroll: false }); composer.current?.focus();
  };

  return (
    <PublicPageShell
      withFooter={false}
      className="h-dvh max-h-dvh overflow-hidden flex flex-col"
      mainClassName="w-full max-w-full px-2 py-2 sm:px-3 sm:py-3 flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <div className="relative flex flex-1 w-full rounded-2xl border border-border/60 bg-card/60 backdrop-blur-xl shadow-lg overflow-hidden h-full min-h-0">
        {/* Mobile Backdrop for Left Sidebar */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Left Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-72 bg-card border-r border-border p-4 shadow-xl flex flex-col md:relative md:inset-auto md:z-auto md:shadow-none md:bg-card/40 md:backdrop-blur-md transition-all duration-200 shrink-0 h-full min-h-0',
            sidebarOpen ? 'translate-x-0 md:w-64 lg:w-72' : '-translate-x-full md:hidden'
          )}
        >
          {/* Logo & Header */}
          <div className="flex items-center justify-between pb-3 border-b border-border/40">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-sm">
                <Sparkles className="size-4" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-foreground">NexEdu AI</div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Trợ lý học tập</div>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7 text-muted-foreground hover:text-foreground md:flex"
              onClick={() => setSidebarOpen(false)}
              title="Thu gọn thanh bên"
            >
              <PanelLeft className="size-4" />
            </Button>
          </div>

          {/* New Chat Button */}
          <div className="pt-3 pb-2">
            <Button
              variant="outline"
              className="w-full justify-start gap-2 h-9 text-xs font-semibold bg-background/60 hover:bg-secondary border-border/80 shadow-2xs text-foreground"
              onClick={() => {
                newChat();
                if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
              }}
              disabled={busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback}
            >
              <Plus className="size-4 text-primary" />
              <span>Trò chuyện mới</span>
            </Button>
          </div>

          {/* Conversation History */}
          <div className="flex-1 flex flex-col min-h-0 pt-2">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Lịch sử trò chuyện
              </span>
              {historyLoading && <Loader2 className="size-3 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 py-1 pr-1 text-xs">
              {!historyList.length && !historyLoading ? (
                <p className="px-2 py-4 text-xs text-muted-foreground text-center">
                  Chưa có hội thoại nào được lưu.
                </p>
              ) : (
                historyList.map(item => {
                  const isActive = conversationId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'group flex items-center justify-between rounded-xl px-2.5 py-2 text-left transition-all',
                        isActive
                          ? 'bg-primary/10 text-primary font-medium border border-primary/20 shadow-2xs'
                          : 'text-foreground/80 hover:bg-muted/50 hover:text-foreground'
                      )}
                    >
                      <button
                        type="button"
                        className="flex-1 min-w-0 text-left"
                        onClick={() => {
                          if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) {
                            setError('Hãy khôi phục yêu cầu đang chờ trước khi đổi hội thoại.');
                            return;
                          }
                          remember(item.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
                        }}
                      >
                        <p className="truncate text-xs font-medium">{item.title}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {item.turnCount} lượt · {new Date(item.lastActivity).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hội thoại ${item.title}`}
                        disabled={busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback}
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            const result = await api(`/conversations/${item.id}`, { method: 'DELETE' });
                            if (!alive.current) return;
                            if (!result.success) { setError(result.message); return; }
                            setHistoryList(prev => prev.filter(c => c.id !== item.id));
                            if (currentConversationId.current === item.id) newChat();
                          } catch {
                            if (alive.current) setError('Chưa xác nhận được việc xóa hội thoại.');
                          }
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive rounded transition-opacity"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
              {historyCursor && (
                <div className="pt-2 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs w-full text-muted-foreground"
                    onClick={() => void loadHistory(historyCursor)}
                    disabled={historyLoading}
                  >
                    {historyLoading ? <Loader2 className="size-3 animate-spin mr-1" /> : null} Xem thêm
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* My Roadmaps Quick Links */}
          <div className="pt-3 border-t border-border/40 space-y-1">
            <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Lộ trình học tập
            </div>
            <Link
              href="/my-roadmaps"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Compass className="size-3.5 text-primary" />
              <span>Lộ trình của tôi</span>
            </Link>
            <Link
              href="/my-roadmaps/operator?view=tasks"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Sparkles className="size-3.5 text-primary" />
              <span>Trợ lý tạo lộ trình</span>
            </Link>
          </div>

          {/* Quick Links */}
          <div className="pt-2 pb-1 border-t border-border/40 space-y-1">
            <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Liên kết nhanh
            </div>
            <Link
              href="/roadmaps"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Map className="size-3.5 text-primary" />
              <span>Khám phá Roadmap</span>
            </Link>
            <Link
              href="/my-roadmaps/new"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Plus className="size-3.5 text-primary" />
              <span>Tự tạo lộ trình</span>
            </Link>
          </div>
        </aside>

        {/* Central Chat Workspace */}
        <section className="flex-1 flex flex-col min-w-0 bg-background/50 relative h-full min-h-0 overflow-hidden">
          {/* Workspace Top Bar */}
          <header className="shrink-0 z-10 flex items-center justify-between border-b border-border/60 bg-card/80 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              {!sidebarOpen && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={() => setSidebarOpen(true)}
                  title="Mở thanh bên"
                >
                  <PanelLeft className="size-4" />
                </Button>
              )}
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Sparkles className="size-3.5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <h1 className="text-sm font-semibold truncate text-foreground">
                    {conversation?.turns.length ? 'NexEdu AI Assistant' : 'Hỏi đáp & Chuẩn bị lộ trình'}
                  </h1>
                  <span className="text-[11px] text-muted-foreground truncate">
                    {conversation?.turns.length
                      ? `${conversation.turns.length} lượt hỏi đáp · Đối chiếu catalog NexEdu`
                      : 'Hỗ trợ giải đáp kiến thức và chuẩn bị My Roadmap'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {returnTo && (
                <Link href={returnTo} className="hidden sm:inline-flex text-xs text-primary underline mr-2">
                  Quay lại bài học
                </Link>
              )}
              <Button
                variant={contextPanelOpen ? 'secondary' : 'outline'}
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => setContextPanelOpen(prev => !prev)}
                title="Bật/tắt bảng ngữ cảnh"
              >
                <BookOpen className="size-3.5 text-primary" />
                <span className="hidden sm:inline">Ngữ cảnh</span>
                {selectedContexts.length > 0 && (
                  <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground font-bold">
                    {selectedContexts.length}
                  </span>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs font-medium"
                onClick={newChat}
                disabled={busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback}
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

          {/* Central Scrollable Area with smart auto-scroll & floating button */}
          <div className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={transcriptContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-6 scroll-smooth"
            >
              <div className="mx-auto max-w-4xl w-full flex flex-col gap-6 min-h-full">
              {!actorId && (
                <Alert className="mb-2">
                  <AlertDescription>
                    <Link href="/login" className="underline font-medium">Đăng nhập bằng tài khoản học viên</Link> để trò chuyện cùng NexEdu AI.
                  </AlertDescription>
                </Alert>
              )}
              {loading && (
                <p role="status" className="flex items-center gap-2 text-muted-foreground py-2 text-sm">
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" /> Đang kiểm tra trạng thái…
                </p>
              )}
              {!loading && capabilities && !capabilities.enabled && (
                <Alert className="mb-2">
                  <AlertDescription>AI hiện chưa được mở cho tài khoản này. Bạn vẫn có thể khám phá nguồn học NexEdu bên dưới.</AlertDescription>
                </Alert>
              )}
              {capabilities?.developmentPreview && (
                <Alert className="mb-2">
                  <AlertDescription>Bản minh họa development: câu trả lời được soạn sẵn, không gọi Gemini. Link học thêm được lấy từ NexEdu hiện tại.</AlertDescription>
                </Alert>
              )}
              {error && (
                <Alert variant="destructive" className="mb-2">
                  <AlertDescription>
                    {error} <Button variant="link" size="sm" onClick={() => setRetry(value => value + 1)}>Tải lại trạng thái</Button>
                  </AlertDescription>
                </Alert>
              )}

              {/* Empty state greeting */}
              {!conversation?.turns.length && (
                <div className="my-auto flex flex-col items-center justify-center text-center py-12 sm:py-20 px-4">
                  <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/25 to-primary/5 border border-primary/25 text-primary shadow-sm">
                    <Sparkles className="size-8" />
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    Bạn muốn tìm hiểu điều gì hôm nay?
                  </h2>
                  <p className="mt-2.5 text-sm text-muted-foreground max-w-lg leading-relaxed">
                    Hỏi đáp khái niệm công nghệ, luyện tập trắc nghiệm hoặc chuẩn bị lộ trình My Roadmap từ catalog NexEdu.
                  </p>
                  <div className="mt-8 flex flex-wrap justify-center gap-2 max-w-xl">
                    {['Java là gì?', 'Java khác JavaScript thế nào?', 'Giải thích JOIN trong SQL'].map(text => (
                      <button
                        key={text}
                        type="button"
                        className="inline-flex items-center rounded-full border border-border/80 bg-card/70 px-4 py-2 text-xs text-foreground/80 hover:bg-secondary hover:text-foreground hover:border-primary/40 transition-all shadow-2xs backdrop-blur-sm"
                        onClick={() => { setDraft(text); composer.current?.focus(); }}
                      >
                        <span>{text}</span>
                      </button>
                    ))}
                    {capabilities?.features.actions && (
                      <button
                        type="button"
                        disabled={!!selectedImage}
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-4 py-2 text-xs font-medium text-primary hover:bg-primary/15 hover:border-primary/50 transition-all shadow-2xs"
                        onClick={() => {
          openRoadmapDialog('Lộ trình học Backend Developer');
                        }}
                      >
                        <Sparkles className="size-3.5" />
                        <span>Chuẩn bị My Roadmap...</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Conversation Turns */}
              {turnCursor && (
                <div className="flex justify-center">
                  <Button type="button" variant="outline" size="sm" disabled={turnsLoading} loading={turnsLoading} onClick={() => void loadOlderTurns()}>
                    {turnsLoading ? 'Đang tải tin nhắn…' : 'Tải thêm tin nhắn'}
                  </Button>
                </div>
              )}
              {conversation?.turns.map(turn => (
                <article key={turn.turnId} className="flex min-w-0 flex-col gap-4">
                  {turn.reason === 'ATTACHMENT_UNAVAILABLE' && (
                    <p role="status" className="rounded-xl border border-border/60 bg-card/60 px-4 py-3 text-xs text-muted-foreground">
                      Ảnh đã hết hạn hoặc bị thu hồi. Câu hỏi và câu trả lời liên quan không còn khả dụng; hãy chọn ảnh và gửi một câu hỏi mới.
                    </p>
                  )}
              {(turn.inputText || turn.imageRefs?.length) && (
                    <div className="ml-auto max-w-[85%] sm:max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-xs bg-primary text-primary-foreground px-4 py-3 text-sm shadow-xs font-normal leading-relaxed">
                      {turn.imageRefs && turn.imageRefs.length > 0 && (
                    <div className="mb-2 flex flex-col gap-1.5">
                      {!unavailableImages.has(turn.imageRefs[0]!.attachmentId) ? (
                        <Image
                          src={`${base}/conversations/${conversationId}/attachments/${turn.imageRefs[0]!.attachmentId}/content`}
                          alt={turn.imageRefs[0]?.filename || 'Ảnh đính kèm'}
                          width={512}
                          height={384}
                          unoptimized
                          className="max-h-48 max-w-full rounded-lg object-contain"
                          onError={() => setUnavailableImages(previous => new Set(previous).add(turn.imageRefs![0]!.attachmentId))}
                        />
                      ) : (
                        <div className="flex items-center gap-2 text-xs">
                          <span>Ảnh không tải được hoặc đã hết hạn.</span>
                          <button
                            type="button"
                            className="underline underline-offset-2"
                            onClick={() => setUnavailableImages(previous => {
                              const next = new Set(previous);
                              next.delete(turn.imageRefs![0]!.attachmentId);
                              return next;
                            })}
                          >Thử lại</button>
                        </div>
                      )}
                      <span className="flex items-center gap-1.5 rounded-lg bg-primary-foreground/15 px-2.5 py-1 text-xs font-medium">
                        <Paperclip className="size-3.5 shrink-0" />
                        <span className="truncate">{turn.imageRefs[0]?.filename || 'Hình ảnh đính kèm'} · lưu tối đa 24 giờ</span>
                      </span>
                    </div>
                      )}
                  {turn.inputText || (!turn.imageRefs?.length ? '' : 'Nội dung câu hỏi không còn khả dụng.')}
                    </div>
                  )}

                  {turn.actionRef && turn.actionRef.kind === 'ROADMAP' && !isTaintedCompanionTurn(turn) && (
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

                  {turn.actionRecovery && turn.actionRecovery.phase === 'PREPARED' && !isTaintedCompanionTurn(turn) && (
                    <div className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4 text-xs shadow-2xs backdrop-blur-md">
                      <div className="flex items-center gap-2 font-semibold text-primary">
                        <Sparkles className="size-4 shrink-0" />
                        <span>Đang chờ hoàn tất chuẩn bị lộ trình</span>
                      </div>
                      <p className="mt-1.5 text-muted-foreground leading-relaxed">
                        Mục tiêu: <span className="font-medium text-foreground">{turn.actionRecovery.reviewedGoal}</span>. Bạn có thể tiếp tục với cùng mã yêu cầu để kết nối lộ trình.
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={busy}
                          loading={busy}
                          onClick={() => {
                            setOperatorConsent(true);
                            void handlePrepareRoadmap(turn.actionRecovery!.reviewedGoal, turn.actionRecovery!.requestId);
                          }}
                        >
                          Tiếp tục chuẩn bị
                        </Button>
                      </div>
                    </div>
                  )}
                  {isTaintedCompanionTurn(turn) && (turn.actionRef || turn.actionRecovery) && (
                    <p className="mr-auto text-xs text-muted-foreground">Ảnh không thể khởi tạo hoặc khôi phục hành động My Roadmap. Hãy nhập một mục tiêu công khai mới trong hộp thoại chuẩn bị.</p>
                  )}

                  {turn.practice && (
                    <CompanionPracticeCard
                      practice={turn.practice}
                      busy={busy}
                      onReveal={async (questionId, stage) => {
                        if (commandLock.current || !conversation) return;
                        commandLock.current = true; setBusy(true);
                        const id = conversation.conversationId;
                        try {
                          const response = await api(`/conversations/${id}/practice/${turn.turnId}/reveal`, {
                            method: 'POST',
                            body: JSON.stringify({requestId: newPersonalCommandId(), expectedRevision: conversation.revision, questionId, stage}),
                          });
                          if (!alive.current || currentConversationId.current !== id) return;
                          if (!response.success) setError(response.message);
                          await refresh(id);
                        } finally { commandLock.current = false; if (alive.current) setBusy(false); }
                      }}
                    />
                  )}

                  {turn.result && (
                    <div className="mr-auto w-full max-w-full rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6 shadow-xs backdrop-blur-md transition-colors">
                      <div className="mb-4 flex items-center justify-between border-b border-border/40 pb-3">
                        <div className="flex items-center gap-2">
                          <div className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                            <Sparkles className="size-3.5" />
                          </div>
                          <span className="text-xs font-semibold text-foreground">
                            {turn.answerOrigin === 'GEMINI' ? 'NexEdu AI · Gemini' : turn.answerOrigin === 'SCRIPTED' ? 'NexEdu · Minh họa soạn sẵn' : 'NexEdu · Lịch sử'}
                          </span>
                        </div>
                        {capabilities?.features.actions && !isTaintedCompanionTurn(turn) ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs text-muted-foreground hover:text-primary gap-1 px-2"
                            onClick={() => {
                              openRoadmapDialog(turn.inputText ?? '');
                            }}
                          >
                            <Map className="size-3 text-primary" />
                            <span className="hidden sm:inline">Chuẩn bị lộ trình từ chủ đề này</span>
                          </Button>
                        ) : isTaintedCompanionTurn(turn) ? (
                          <span className="text-[11px] text-muted-foreground">Để chuẩn bị lộ trình, hãy nhập một mục tiêu công khai mới; ảnh và câu trả lời về ảnh không được dùng để điền mục tiêu.</span>
                        ) : null}
                      </div>

                      {turn.truncated && (
                        <p className="mb-3 text-xs text-muted-foreground italic">
                          Một phần hội thoại cũ đã được lược bớt để giữ giới hạn ngữ cảnh.
                        </p>
                      )}

                      <div className="flex flex-col gap-3">
                        {turn.result.blocks.map((block, index) => (
                          <div key={index}>
                            <AnswerText text={block.text} />
                            {block.citationRefs.map(ref => {
                              const sourceIndex = turn.result!.supportingSources.findIndex(source => source.citationRefs.includes(ref));
                              return sourceIndex >= 0 ? (
                                <a key={ref} href={`#source-${turn.turnId}-${sourceIndex}`} className="ml-1 text-xs text-primary underline" aria-label={`Nguồn hỗ trợ ${sourceIndex + 1}`}>
                                  [{sourceIndex + 1}]
                                </a>
                              ) : null;
                            })}
                          </div>
                        ))}
                      </div>

                      {turn.result.supportingSources.length > 0 && (
                        <div className="mt-5 pt-3.5 border-t border-border/40 flex flex-col gap-2">
                          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Nguồn hỗ trợ câu trả lời
                          </h2>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {turn.result.supportingSources.map((source, index) => (
                              <Link
                                id={`source-${turn.turnId}-${index}`}
                                key={source.itemId}
                                href={source.href}
                                className="rounded-xl border border-border/60 bg-background/50 p-2.5 text-xs hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring transition-colors truncate"
                              >
                                <span className="font-semibold text-primary">[{index + 1}]</span> {source.title}
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      {turn.result.relatedResources.length > 0 && (
                        <div className="mt-4 pt-3.5 border-t border-border/40 flex flex-col gap-2">
                          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Học thêm trên NexEdu
                          </h2>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {turn.result.relatedResources.map(resource => (
                              <Link
                                key={resource.resourceId}
                                href={resource.href}
                                className="flex flex-col gap-0.5 rounded-xl border border-border/60 bg-background/50 p-2.5 text-xs hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring transition-colors"
                              >
                                <span className="font-semibold truncate text-foreground">{resource.title}</span>
                                <span className="text-muted-foreground line-clamp-1">{resource.reason}</span>
                                <span className="text-[11px] text-muted-foreground/80 mt-0.5">
                                  {[resource.language, resource.level, resource.access].filter(Boolean).join(' · ')}
                                </span>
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
                    <div role="status" className="mr-auto flex items-center gap-2.5 rounded-2xl border border-border/60 bg-card/60 px-4 py-3 text-xs text-muted-foreground shadow-2xs backdrop-blur-md">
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
            </div>
          </div>

          {/* Floating 'Xuống tin nhắn mới nhất' button */}
          {!isAtBottom && (conversation?.turns.length || activeTurnPending) && (
            <div className="absolute bottom-4 right-6 z-20 pointer-events-none">
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-semibold shadow-md hover:bg-primary/90 transition-all duration-150 animate-in fade-in slide-in-from-bottom-2 focus-visible:outline-2 focus-visible:outline-ring"
                aria-label="Cuộn xuống tin nhắn mới nhất"
              >
                <ArrowDown className="size-3.5" />
                <span>Xuống tin nhắn mới nhất</span>
              </button>
            </div>
          )}
        </div>

        {/* Anchored Bottom Composer Bar */}
        <div className="shrink-0 z-20 w-full border-t border-border/60 bg-card/90 backdrop-blur-md p-3 sm:p-4">
            <div className="mx-auto max-w-4xl w-full space-y-2">
              {/* Selected Image Chip above composer */}
              {selectedImage && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-secondary/80 px-3 py-2 text-xs shadow-2xs">
                  <Image src={selectedImage.previewUrl} alt="Xem trước ảnh đã chọn" width={48} height={48} unoptimized className="size-12 rounded-md object-cover" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-medium text-foreground">{selectedImage.filename}</span>
                    <span className="text-[11px] text-muted-foreground">{(selectedImage.size / 1024).toFixed(1)} KB · Ảnh riêng tư, chỉ gửi sau khi bạn xác nhận.</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Gỡ ảnh đính kèm"
                    className="ml-auto rounded-full p-1 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
                    disabled={imageTurnDispatching}
                    onClick={() => clearSelectedImage()}
                  >
                    <X className="size-3" />
                  </button>
                  <label className="flex w-full items-start gap-2 border-t border-border/40 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                    <input type="checkbox" checked={imageConsentAccepted} onChange={event => setImageConsentVersion(event.target.checked ? imagePolicyVersion : '')} className="mt-0.5 rounded border-border" />
                    <span>Tôi đồng ý gửi ảnh này và câu hỏi cho nhà cung cấp AI để phân tích mã nguồn, lỗi hoặc sơ đồ. Ảnh và nội dung suy ra được lưu tối đa 24 giờ; đồng ý này riêng với đồng ý trò chuyện.</span>
                  </label>
                </div>
              )}

              {/* Context Chips above composer */}
              {selectedContexts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  {selectedContexts.map((context) => (
                    <div
                      key={JSON.stringify(context.ref)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary shadow-2xs backdrop-blur-sm"
                    >
                      <BookOpen className="size-3 shrink-0" />
                      <span className="truncate max-w-[200px] sm:max-w-[280px]">{context.title}</span>
                      <button
                        type="button"
                        aria-label={`Bỏ ngữ cảnh ${context.title}`}
                        onClick={() => {
                          const next = selectedContexts.filter(c => JSON.stringify(c.ref) !== JSON.stringify(context.ref));
                          setSelectedContexts(next);
                          setContextEpoch(v => v + 1);
                        }}
                        className="rounded-full p-0.5 hover:bg-primary/20 text-primary transition-colors"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setContextPanelOpen(true)}
                    className="text-xs text-muted-foreground hover:text-foreground underline ml-1"
                  >
                    Quản lý ngữ cảnh
                  </button>
                </div>
              )}

              {selectedContexts.length === 0 && actorId && !feedbackTask && (
                <div className="flex items-center gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => setContextPanelOpen(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-border/80 bg-background/50 px-2.5 py-0.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors shadow-2xs"
                  >
                    <Plus className="size-3" />
                    <span>Gắn ngữ cảnh NexEdu (tùy chọn)</span>
                  </button>
                </div>
              )}

              {actionPending && (
                <Button variant="outline" size="sm" className="mb-2 w-full text-xs" disabled={busy} onClick={() => void handlePrepareRoadmap(pendingAction.current?.body.goal ?? '')}>
                  Khôi phục cùng yêu cầu lộ trình
                </Button>
              )}

              {feedbackTask && (
                <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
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
                className="rounded-2xl border border-border/80 bg-background/70 p-3 shadow-sm backdrop-blur-md transition-all focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10"
              >
                <label htmlFor="companion-question" className="sr-only">Câu hỏi về công nghệ</label>
                <Textarea
                  ref={composer}
                  id="companion-question"
                  placeholder={feedbackTask ? 'Nhập yêu cầu điều chỉnh lộ trình (ví dụ: bổ sung Docker, tập trung vào REST API)...' : 'Hỏi NexEdu một câu về công nghệ hoặc yêu cầu tạo lộ trình…'}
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
                  className="min-h-[48px] max-h-36 resize-none border-0 bg-transparent px-1 py-1 text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/60"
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
                          disabled={busy || activeTurnPending || hasPending}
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
                          disabled={busy || activeTurnPending || hasPending || !capabilities?.features.practice}
                          onClick={() => { clearSelectedImage(); setMode('PRACTICE'); setDraft(''); }}
                        >
                          Luyện tập
                        </button>
                      </div>
                    )}

                    {imagePolicy && capabilities?.features.images && mode === 'CHAT' && !feedbackTask && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const allowed = ['image/jpeg', 'image/png', 'image/webp'];
                            if (!allowed.includes(file.type)) {
                              setError('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.');
                              return;
                            }
                            if (file.size < 1 || file.size > imagePolicy.maxBytes) {
                              setError('Ảnh phải lớn hơn 0 byte và không vượt quá 5MB.');
                              return;
                            }
                            setError('');
                            clearSelectedImage();
                            setSelectedContexts([]);
                            setContextEpoch(v => v + 1);
                            setDraft('');
                            setError('Đã xóa câu hỏi và ngữ cảnh trước đó. Hãy nhập một câu hỏi công khai mới cho ảnh này.');
                            const image = {
                              file,
                              previewUrl: URL.createObjectURL(file),
                              filename: file.name,
                              size: file.size,
                              mimeType: file.type,
                              requestId: newPersonalCommandId(),
                            };
                            selectedImageRef.current = image;
                            setSelectedImage(image);
                            setImageConsentVersion('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          title="Đính kèm ảnh (mã nguồn, lỗi, sơ đồ)"
                          aria-label="Đính kèm ảnh"
                          disabled={busy || activeTurnPending || hasPending}
                          onClick={() => fileInputRef.current?.click()}
                          className="size-8 text-muted-foreground hover:text-foreground"
                        >
                          <Paperclip className="size-4" />
                        </Button>
                      </>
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

                    {capabilities?.features.actions && !feedbackTask && !activeTurnPending && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
                        onClick={() => {
                          openRoadmapDialog(draft.trim() || 'Lộ trình phát triển phần mềm');
                        }}
                        disabled={busy || hasPending || !!selectedImage}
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
                    ) : activeTurnPending ? (
                      <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                        <span>Đang khôi phục trạng thái lượt trả lời…</span>
                      </div>
                    ) : (
                      <Button
                        type="submit"
                        size="sm"
                        className="h-8 rounded-lg gap-1.5 px-3 text-xs font-medium"
                        disabled={actionPending || !capabilities?.enabled || !draft.trim() || busy || activeTurnPending || (!!conversationId && !conversation)}
                        loading={busy}
                      >
                        <ArrowUp className="size-3.5" />
                        {hasPendingFeedback || hasPending ? 'Thử lại' : feedbackTask ? 'Góp ý' : 'Gửi'}
                      </Button>
                    )}
                  </div>
                </div>
              </form>
              <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground/80">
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
          </div>
        </section>

        {/* Optional Right Panel (Context / Action Details) */}
        {contextPanelOpen && (
          <>
            {/* Mobile Backdrop */}
            <div
              className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden"
              onClick={() => setContextPanelOpen(false)}
            />
            <aside className="fixed inset-y-0 right-0 z-50 w-80 sm:w-96 bg-card border-l border-border p-4 shadow-xl flex flex-col lg:relative lg:inset-auto lg:z-auto lg:shadow-none lg:bg-card/40 lg:backdrop-blur-md transition-all duration-200 shrink-0 h-full min-h-0">
              <div className="flex items-center justify-between pb-3 border-b border-border/40 shrink-0">
                <div className="flex items-center gap-2">
                  <BookOpen className="size-4 text-primary" />
                  <h2 className="text-sm font-semibold text-foreground">Ngữ cảnh & Chi tiết</h2>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Đóng bảng ngữ cảnh"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={() => setContextPanelOpen(false)}
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="flex-1 overflow-y-auto min-h-0 py-3 space-y-4">
                {actorId && (
                  <CompanionContextPicker
                    key={contextEpoch}
                    actorId={actorId}
                    preselect={selectedImage ? undefined : preselect}
                    defaultOpen={true}
                    disabled={busy || activeTurnPending || hasPending || actionPending || !!selectedImage}
                    onChange={contexts => { if (!selectedImage) setSelectedContexts(contexts); }}
                  />
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Prepare Roadmap Dialog */}
      <Dialog open={roadmapDialogOpen} onOpenChange={setRoadmapDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>Chuẩn bị My Roadmap</DialogTitle>
          <DialogDescription className="my-2 leading-6 text-sm text-muted-foreground">
            AI sẽ phân tích mục tiêu của bạn và đối chiếu các Skill công khai trong catalog NexEdu để đề xuất lộ trình. Bạn sẽ được xem trước các kỹ năng và toàn quyền chỉnh sửa hoặc xác nhận trước khi lưu thành My Roadmap.
          </DialogDescription>
          {requiresFreshPublicGoal && (
            <Alert>
              <AlertDescription>Ảnh và câu trả lời về ảnh không được dùng để điền mục tiêu. Hãy nhập một mục tiêu nghề nghiệp hoặc kỹ năng công khai mới để xem xét trước khi tiếp tục.</AlertDescription>
            </Alert>
          )}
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
          <div className="space-y-2 text-xs text-muted-foreground my-2">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={operatorConsent}
                onChange={event => setOperatorConsent(event.target.checked)}
                className="mt-0.5 rounded border-border"
              />
              <span>Tôi đồng ý gửi mục tiêu để Trợ lý chuẩn bị đề xuất lộ trình. Tôi sẽ xác nhận trước khi tạo My Roadmap.</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={consentVersion === versions}
                onChange={event => setConsentVersion(event.target.checked ? versions : '')}
                className="mt-0.5 rounded border-border"
              />
              <span>Tôi đồng ý với chính sách sử dụng dữ liệu của NexEdu AI. Không gửi mật khẩu hoặc thông tin riêng tư.</span>
            </label>
          </div>
          <DialogFooter className="mt-3">
            <Button variant="outline" size="sm" onClick={() => setRoadmapDialogOpen(false)}>Hủy</Button>
            <Button
              size="sm"
              disabled={!roadmapGoal.trim() || busy || !operatorConsent || !operatorCapabilities?.enabled || consentVersion !== versions}
              loading={busy}
              onClick={() => void handlePrepareRoadmap(roadmapGoal)}
            >
              <Sparkles className="size-4" /> Bắt đầu chuẩn bị
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Simplified Consent Dialog */}
      <Dialog open={consentOpen} onOpenChange={setConsentOpen} aria-labelledby="companion-consent-title" aria-describedby="companion-consent-description">
        <DialogContent className="max-w-md">
          <DialogTitle id="companion-consent-title" className="text-base font-semibold">
            Bắt đầu trò chuyện với NexEdu AI
          </DialogTitle>
          <div id="companion-consent-description" className="my-3 space-y-2.5 text-sm leading-relaxed text-foreground/90">
            <p>
              NexEdu AI giúp bạn giải đáp kiến thức, khám phá tài nguyên học tập và chuẩn bị lộ trình phù hợp.
            </p>
            <p>
              Câu hỏi bạn gửi sẽ được xử lý bằng Google Gemini. AI có thể đưa ra thông tin chưa chính xác nên bạn cần kiểm tra những nội dung quan trọng.
            </p>
            <p>
              Thông tin học tập riêng tư không được tự động gửi tới AI.
            </p>
          </div>

          {/* Expandable Privacy Section */}
          <div className="my-2 border-t border-border/40 pt-2">
            <button
              type="button"
              onClick={() => setPrivacyExpanded(prev => !prev)}
              className="flex items-center justify-between w-full py-1 text-xs font-medium text-primary hover:underline"
            >
              <span>Quyền riêng tư và cách sử dụng dữ liệu</span>
              <ChevronDown className={cn("size-3.5 transition-transform", privacyExpanded && "rotate-180")} />
            </button>

            {privacyExpanded && (
              <div className="mt-2 space-y-2 rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                <p>
                  • <strong>Dữ liệu và đánh giá:</strong> Câu hỏi gửi đến AI được xử lý qua Google Gemini. Với các mô hình cơ bản của nhà cung cấp, Google có thể sử dụng dữ liệu để cải thiện sản phẩm và chuyên viên đánh giá có thể xem xét nội dung.
                </p>
                <p>
                  • <strong>Lưu trữ hội thoại:</strong> Nội dung cuộc trò chuyện được lưu trữ tạm thời tối đa 7 ngày để hỗ trợ quá trình học tập; metadata lưu tối đa 30 ngày.
                </p>
                <p>
                  • <strong>Quyền của bạn:</strong> Bạn có toàn quyền xóa lịch sử cuộc trò chuyện bất kỳ lúc nào qua nút &quot;Xóa hội thoại&quot;.
                </p>
                <p>
                  • <strong>Giới hạn an toàn:</strong> Không gửi mật khẩu, thông tin cá nhân định danh hoặc dữ liệu nhạy cảm.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="mt-4 gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setConsentOpen(false)}>
              Để sau
            </Button>
            <Button size="sm" onClick={() => void send(true)} disabled={!capabilities?.enabled}>
              Đồng ý và tiếp tục
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Xóa hội thoại này?"
        message="Câu hỏi và câu trả lời sẽ bị xóa, hội thoại này không thể nhận lượt mới. Các đề xuất My Roadmap đã xác nhận trước đó vẫn được lưu an toàn trong Lộ trình của tôi."
        variant="danger"
        confirmLabel="Xóa hội thoại"
        onConfirm={async () => {
          const result = await api(`/conversations/${conversationId}`, { method: 'DELETE' });
          if (!alive.current) return false;
          if (!result.success) { setError(result.message); return false; }
          currentConversationId.current = '';
          turnPaginationConversation.current = '';
          setAcceptedTurnId(null);
          clearSelectedImage();
          setConversation(null);
          setConversationId('');
          setDraft('');
          setConsentVersion('');
          setHasPending(false); setActionPending(false); setHasPendingFeedback(false);
          setFeedbackTask(null); setSelectedContexts([]); setContextEpoch(value => value + 1); setMode('CHAT');
          pendingAction.current = null; pendingFeedback.current = null;
          pending.current = null;
          setPendingImageReplay(false);
          creationId.current = '';
          try { sessionStorage.removeItem(storageKey); } catch {}
          router.replace('/my-roadmaps/operator', { scroll: false });
          void loadHistory();
        }}
      />
    </PublicPageShell>
  );
}
