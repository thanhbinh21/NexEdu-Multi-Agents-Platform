'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import type { ResearchDelegationViewV1, ResearchViewV1 } from '@lms/types';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PHASE_LABELS, STATUS_LABELS } from '@/components/roadmap/personal/operator/research/research-labels';
import { isActiveResearchStatus } from './research-background-bus';
import { useResearchActivity } from './use-research-activity';

export interface ResearchDelegationCardProps {
  conversationId: string;
  delegation: ResearchDelegationViewV1 | null;
  /** Delegation ID from turn.researchDelegationRef while delegation payload is hydrating. */
  delegationId?: string | null;
  /** Optional explicit hydration/error overrides (defaults to ResearchActivityProvider state). */
  loading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  /** Optional clock override for deterministic tests; defaults to live client clock. */
  nowMs?: number;
  /** Optional fallback task if already bound in shared cache. */
  task?: ResearchViewV1 | null;
  onOpenActivity?: () => void;
  onRequestCancelTask?: (task: ResearchViewV1) => void;
  onDelegationSettled?: () => void;
}

export function isDelegationProposalExpired(
  delegation: Pick<ResearchDelegationViewV1, 'state' | 'payloadExpired' | 'expiresAt'>,
  nowMs: number | null,
): boolean {
  if (delegation.state === 'EXPIRED' || delegation.payloadExpired) return true;
  if (delegation.state !== 'PROPOSED' || nowMs === null) return false;
  const expiresAtMs = Date.parse(delegation.expiresAt);
  return Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs;
}

function generateStableRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

function describeActiveTaskState(task: ResearchViewV1): string {
  if (task.executionState === 'WAIT_CAPACITY' || task.displayState === 'WAIT_CAPACITY') {
    return 'Nghiên cứu đang chờ đến lượt. Bạn có thể tiếp tục trò chuyện.';
  }
  if (task.displayState === 'CHECKING_OUTCOME') {
    return 'Đang kiểm tra trạng thái nghiên cứu. Bạn có thể tiếp tục trò chuyện.';
  }
  if (task.status === 'QUEUED') {
    return 'Đã tiếp nhận nghiên cứu';
  }
  if (task.phase === 'PLANNING') return 'Đang lập kế hoạch';
  if (task.phase === 'COLLECTING' || task.phase === 'VERIFYING') return 'Đang tìm và đối chiếu tài liệu';
  if (task.phase === 'SYNTHESIZING') return 'Đang tổng hợp báo cáo';
  return PHASE_LABELS[task.phase] ?? STATUS_LABELS[task.status] ?? 'Đang xử lý nghiên cứu';
}

export function ResearchDelegationCard({
  conversationId,
  delegation,
  delegationId,
  loading: propLoading,
  loadError: propLoadError,
  onRetryLoad,
  nowMs: propNowMs,
  task: propTask,
  onOpenActivity,
  onRequestCancelTask,
  onDelegationSettled,
}: ResearchDelegationCardProps) {
  const activity = useResearchActivity();
  const checkboxId = useId();
  const [expanded, setExpanded] = useState(false);
  // Explicit unselected consent state — never prechecked from localStorage (§14.2)
  const [consentChecked, setConsentChecked] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<'accept' | 'decline' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [liveNowMs, setLiveNowMs] = useState<number | null>(null);

  // Reuse same idempotency key per (delegationId, revision, packetHash) across transport retries
  const acceptKeyRef = useRef<{ key: string; requestId: string } | null>(null);
  const declineKeyRef = useRef<{ key: string; requestId: string } | null>(null);

  const effectiveNowMs = propNowMs ?? liveNowMs;
  const delegationKey = delegation?.id ?? null;
  const delegationState = delegation?.state ?? null;
  const delegationExpiresAt = delegation?.expiresAt ?? null;

  useEffect(() => {
    if (propNowMs !== undefined) return;
    if (!delegationKey || delegationState !== 'PROPOSED' || !delegationExpiresAt) return;
    const now = Date.now();
    const initialTimer = setTimeout(() => setLiveNowMs(Date.now()), 0);
    const expiresAtMs = Date.parse(delegationExpiresAt);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) return () => clearTimeout(initialTimer);
    const remaining = Math.min(expiresAtMs - now + 50, 2_147_483_647);
    const timer = setTimeout(() => {
      setLiveNowMs(Date.now());
    }, remaining);
    return () => {
      clearTimeout(initialTimer);
      clearTimeout(timer);
    };
  }, [propNowMs, delegationKey, delegationState, delegationExpiresAt]);

  const liveTask = (() => {
    if (delegation?.payloadExpired) return null;
    if (propTask) {
      const fromCache = activity.getTask(propTask.id);
      return fromCache ?? propTask;
    }
    if (delegation?.researchTaskId) {
      return activity.getTask(delegation.researchTaskId) ?? null;
    }
    return null;
  })();

  const providerLoadState = activity.getDelegationLoadState(conversationId);
  const effectiveLoading = propLoading ?? providerLoadState.loading;
  const effectiveLoadError = propLoadError !== undefined ? propLoadError : providerLoadState.error;

  if (!delegation && !liveTask) {
    if (!delegationId && !effectiveLoading && !effectiveLoadError) return null;
    const handleRetry = () => {
      if (onRetryLoad) {
        onRetryLoad();
      } else {
        void activity.loadConversationDelegations(conversationId);
      }
    };

    if (effectiveLoadError && !effectiveLoading) {
      return (
        <div
          role="alert"
          data-testid="research-delegation-error"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3.5 text-xs text-destructive"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span className="wrap-anywhere">Không thể tải thông tin đề xuất nghiên cứu. Vui lòng thử lại.</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetry}
            className="min-h-11 shrink-0 gap-1.5 rounded-xl px-3 text-xs"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      );
    }

    if (effectiveLoading || !providerLoadState.loaded) {
      return (
        <div
          role="status"
          aria-live="polite"
          data-testid="research-delegation-loading"
          className="mt-2.5 rounded-2xl border border-border/70 bg-card/80 p-3.5 text-xs text-muted-foreground"
        >
          <div className="flex items-center gap-2.5">
            <Loader2
              className="size-4 shrink-0 animate-spin motion-reduce:animate-none text-primary"
              aria-hidden="true"
            />
            <span className="font-medium text-foreground">Đang tải đề xuất nghiên cứu sâu...</span>
          </div>
          <div className="mt-2.5 space-y-1.5" aria-hidden="true">
            <div className="h-3 w-3/4 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </div>
        </div>
      );
    }

    return (
      <div
        role="alert"
        data-testid="research-delegation-error"
        className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-muted/40 p-3.5 text-xs text-muted-foreground"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span className="wrap-anywhere">Không tìm thấy chi tiết đề xuất nghiên cứu. Bạn có thể tải lại để kiểm tra.</span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRetry}
          className="min-h-11 shrink-0 gap-1.5 rounded-xl px-3 text-xs"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  }

  const isLiveExpired =
    delegation != null && isDelegationProposalExpired(delegation, effectiveNowMs);
  const isProposed = delegation?.state === 'PROPOSED' && !liveTask && !isLiveExpired;
  const isDeclinedOrExpired =
    !liveTask &&
    delegation != null &&
    (delegation.state === 'DECLINED' ||
      delegation.state === 'EXPIRED' ||
      delegation.state === 'REVOKED' ||
      delegation.payloadExpired ||
      isLiveExpired);

  const handleAccept = async () => {
    if (!delegation || !consentChecked || submittingAction) return;
    if (isDelegationProposalExpired(delegation, propNowMs ?? Date.now())) {
      setLiveNowMs(Date.now());
      setActionError('Đề xuất nghiên cứu đã hết hiệu lực. Bạn có thể gửi yêu cầu mới nếu cần.');
      return;
    }
    if (!delegation.brief || !delegation.consentPreview) {
      setActionError('Nội dung xem trước chưa sẵn sàng. Vui lòng tải lại hội thoại.');
      return;
    }
    const sig = `${delegation.id}:${delegation.revision}:${delegation.packetHash}`;
    if (acceptKeyRef.current?.key !== sig) {
      acceptKeyRef.current = { key: sig, requestId: generateStableRequestId() };
    }
    setSubmittingAction('accept');
    setActionError(null);
    const res = await activity.acceptDelegation(
      conversationId,
      delegation,
      acceptKeyRef.current.requestId,
    );
    setSubmittingAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Không thể bắt đầu nghiên cứu lúc này. Vui lòng thử lại.');
      // Refresh status before retrying same key (§14.2)
      void activity.loadConversationDelegations(conversationId);
      return;
    }
    onDelegationSettled?.();
  };

  const handleDecline = async () => {
    if (!delegation || submittingAction) return;
    const sig = `${delegation.id}:${delegation.revision}:${delegation.proposalHash}`;
    if (declineKeyRef.current?.key !== sig) {
      declineKeyRef.current = { key: sig, requestId: generateStableRequestId() };
    }
    setSubmittingAction('decline');
    setActionError(null);
    const res = await activity.declineDelegation(
      conversationId,
      delegation,
      declineKeyRef.current.requestId,
    );
    setSubmittingAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Không thể bỏ qua đề xuất lúc này.');
      void activity.loadConversationDelegations(conversationId);
      return;
    }
    onDelegationSettled?.();
  };

  // 1. Declined / Expired / Revoked proposal state (collapsed, safe copy)
  if (isDeclinedOrExpired && delegation) {
    const effectiveState = isLiveExpired && delegation.state === 'PROPOSED' ? 'EXPIRED' : delegation.state;
    return (
      <div
        data-testid={`research-delegation-card-${delegation.id}`}
        data-state={effectiveState}
        className="mt-2.5 rounded-2xl border border-border/70 bg-muted/40 p-3.5 text-sm text-foreground"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <XCircle className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">
              {delegation.payloadExpired ? 'Kết quả nghiên cứu đã hết thời gian lưu trữ' : 'Chưa bắt đầu nghiên cứu'}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {delegation.payloadExpired
                ? 'Bạn có thể gửi yêu cầu nghiên cứu mới nếu cần.'
                : delegation.state === 'DECLINED'
                ? 'Bạn đã bỏ qua đề xuất nghiên cứu sâu này. Bạn có thể yêu cầu lại bất cứ lúc nào.'
                : 'Đề xuất nghiên cứu đã hết hiệu lực. Bạn có thể gửi yêu cầu mới nếu cần.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 2. Proposed state — informed consent preview bound to immutable packetHash (§14.4)
  if (isProposed && delegation) {
    const brief = delegation.brief;
    const preview = delegation.consentPreview;
    const previewReady = Boolean(brief && preview && delegation.packetHash);

    return (
      <section
        aria-label="Đề xuất nghiên cứu"
        data-testid={`research-delegation-card-${delegation.id}`}
        data-state="PROPOSED"
        className="mt-3 rounded-2xl border border-primary/25 bg-card/95 p-4 text-card-foreground shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 ring-1 ring-info/30">
              <Agent2Avatar className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                Research Advisor · Đề xuất nghiên cứu
              </p>
              <h4 className="mt-0.5 text-sm font-semibold text-foreground wrap-anywhere">
                {brief?.goal ?? 'Nghiên cứu công nghệ có đối chiếu tài liệu chính thức'}
              </h4>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="min-h-11 shrink-0 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <span>{expanded ? 'Thu gọn' : 'Xem chi tiết'}</span>
            {expanded ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
          </Button>
        </div>

        {/* Summary of scoped brief & data to be shared */}
        {brief && (
          <div className="mt-3 space-y-2 rounded-xl border border-border/70 bg-muted/40 p-3 text-xs">
            {brief.focusQuestions.length > 0 && (
              <div>
                <p className="font-semibold text-foreground">Câu hỏi trọng tâm:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                  {brief.focusQuestions.slice(0, expanded ? brief.focusQuestions.length : 3).map((q, idx) => (
                    <li key={idx} className="wrap-anywhere">{q}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
              <span>
                Ngữ cảnh gửi kèm: <strong className="text-foreground">{brief.selectedContext.length} mục</strong>
              </span>
              {brief.constraints.length > 0 && (
                <span>
                  Ràng buộc: <strong className="text-foreground">{brief.constraints.length} mục</strong>
                </span>
              )}
              {brief.omissions.length > 0 && (
                <span>
                  Đã loại trừ: <strong className="text-foreground">{brief.omissions.length} mục</strong>
                </span>
              )}
            </div>

            {expanded && (
              <div className="space-y-2.5 border-t border-border/60 pt-2.5">
                {brief.constraints.length > 0 && (
                  <div>
                    <p className="font-semibold text-foreground">Ràng buộc dự án</p>
                    <ul className="mt-1 space-y-1">
                      {brief.constraints.map((c, idx) => (
                        <li key={idx} className="rounded-lg bg-background/70 px-2.5 py-1.5 text-xs text-foreground wrap-anywhere">
                          {c.text}
                          <span className="ml-1.5 text-[10px] text-muted-foreground">
                            ({c.basis === 'USER_PROVIDED' ? 'Bạn cung cấp' : 'Đề xuất phạm vi'})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {brief.selectedContext.length > 0 && (
                  <div>
                    <p className="font-semibold text-foreground">Dữ liệu ngữ cảnh sẽ gửi (bất biến theo gói đã khóa)</p>
                    <ul className="mt-1 space-y-1.5">
                      {brief.selectedContext.map((ref) => (
                        <li key={ref.id} className="rounded-lg border border-border/60 bg-background/70 p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground wrap-anywhere">{ref.title}</span>
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {ref.exportClass === 'PUBLIC_CATALOG'
                                ? 'Catalog công khai'
                                : ref.exportClass === 'OWNER_SCOPED_EXPORTABLE'
                                  ? 'Lộ trình của bạn'
                                  : 'Thông tin bạn nêu'}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground wrap-anywhere">{ref.excerpt}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {brief.omissions.length > 0 && (
                  <div>
                    <p className="font-semibold text-foreground">Phần không gửi sang nghiên cứu</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                      {brief.omissions.map((o, idx) => (
                        <li key={idx} className="wrap-anywhere">{o.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Informed consent disclosure & explicit checkbox */}
        {preview && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-border/70 bg-background/70 p-3 text-xs">
            <div className="flex items-start gap-2 text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <p className="text-foreground wrap-anywhere">{preview.disclosure}</p>
                <p className="text-[11px] text-muted-foreground">
                  Lưu nội dung báo cáo {preview.payloadRetentionDays} ngày · Lưu lịch sử siêu dữ liệu {preview.metadataRetentionDays} ngày
                </p>
              </div>
            </div>

            <label
              htmlFor={checkboxId}
              className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-muted/50"
            >
              <input
                id={checkboxId}
                type="checkbox"
                checked={consentChecked}
                disabled={Boolean(submittingAction) || !previewReady}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-xs font-medium text-foreground">
                Tôi đã xem phạm vi dữ liệu và đồng ý cho Research Advisor chạy nghiên cứu nền độc lập này.
              </span>
            </label>
          </div>
        )}

        {actionError && (
          <p
            role="alert"
            className="mt-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {actionError}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={Boolean(submittingAction)}
            onClick={handleDecline}
            className="min-h-11 rounded-xl px-3.5 text-xs"
          >
            {submittingAction === 'decline' ? 'Đang cập nhật…' : 'Bỏ qua'}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!consentChecked || !previewReady || Boolean(submittingAction)}
            onClick={handleAccept}
            className="min-h-11 rounded-xl px-4 text-xs font-semibold"
          >
            {submittingAction === 'accept' ? (
              <>
                <Loader2 className="mr-1.5 size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Đang tiếp nhận yêu cầu…
              </>
            ) : (
              'Đồng ý nghiên cứu'
            )}
          </Button>
        </div>
      </section>
    );
  }

  // 3. Accepted / Active / Terminal task status card (origin-bound)
  const taskStatus = liveTask?.status ?? delegation?.taskSummary?.status ?? 'QUEUED';
  const active = isActiveResearchStatus(taskStatus);
  const isPartial = taskStatus === 'PARTIAL';
  const isCompleted = taskStatus === 'COMPLETED';
  const isJoined = liveTask?.handoffStatus === 'JOINED' || delegation?.taskSummary?.deliveryState === 'JOINED';
  const isChecking =
    liveTask?.displayState === 'CHECKING_OUTCOME' ||
    delegation?.taskSummary?.displayState === 'CHECKING_OUTCOME';
  const taskId = liveTask?.id ?? delegation?.researchTaskId ?? null;
  const title = liveTask?.goal ?? delegation?.taskSummary?.displayTitle ?? delegation?.brief?.goal ?? 'Nghiên cứu công nghệ';
  const verifiedSources = liveTask?.progress?.verifiedSources ?? liveTask?.result?.sources.length ?? 0;

  const statusHeadline = active
    ? liveTask
      ? describeActiveTaskState(liveTask)
      : 'Đã tiếp nhận nghiên cứu'
    : isCompleted
      ? isJoined
        ? 'Đã hoàn tất và gửi kết quả vào hội thoại'
        : 'Báo cáo đã sẵn sàng'
      : isPartial
        ? 'Đã có kết quả một phần'
        : taskStatus === 'CANCELLED'
          ? 'Đã dừng nghiên cứu'
          : taskStatus === 'EXPIRED'
            ? 'Nghiên cứu đã hết thời gian thực hiện.'
            : 'Chưa hoàn tất nghiên cứu. Bạn có thể xem trạng thái hoặc bắt đầu yêu cầu mới.';

  return (
    <section
      aria-label="Trạng thái nghiên cứu nền"
      data-testid={taskId ? `research-task-card-${taskId}` : `research-delegation-card-${delegation?.id ?? 'unknown'}`}
      data-state={taskStatus}
      className={cn(
        'relative mt-3 rounded-2xl border bg-card/95 p-3.5 text-card-foreground shadow-xs',
        active
          ? 'border-info/40 research-session-running'
          : isCompleted
            ? 'border-success/40'
            : isPartial
              ? 'border-warning/45'
              : 'border-border/80',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 ring-1 ring-info/25">
            {active ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-info" aria-hidden="true" />
            ) : isCompleted ? (
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
            ) : isPartial || isChecking ? (
              <Clock className="size-4 text-warning" aria-hidden="true" />
            ) : (
              <AlertCircle className="size-4 text-muted-foreground" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">Research Advisor</span>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium',
                  active
                    ? 'bg-info/15 text-info'
                    : isCompleted
                      ? 'bg-success/15 text-success'
                      : isPartial
                        ? 'bg-warning/15 text-warning'
                        : 'bg-muted text-muted-foreground',
                )}
              >
                {STATUS_LABELS[taskStatus as ResearchViewV1['status']] ?? taskStatus}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-foreground wrap-anywhere">{title}</p>
            <p className="mt-1 text-xs text-muted-foreground wrap-anywhere">
              {statusHeadline}
              {verifiedSources > 0 ? ` · ${verifiedSources} nguồn đã kiểm tra` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {delegation?.brief && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
              className="min-h-11 rounded-xl px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {expanded ? 'Ẩn phạm vi' : 'Phạm vi'}
            </Button>
          )}
          {onOpenActivity && active && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenActivity}
              className="min-h-11 rounded-xl px-3 text-xs"
            >
              Xem hoạt động
            </Button>
          )}
          {(isCompleted || isPartial) && taskId && (
            <Link
              href={`/research?task=${encodeURIComponent(taskId)}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>Mở báo cáo</span>
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
          )}
          {active && !isChecking && liveTask && onRequestCancelTask && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRequestCancelTask(liveTask)}
              className="min-h-11 gap-1 rounded-xl border-destructive/35 px-3 text-xs text-destructive hover:bg-destructive/10"
            >
              <Square className="size-3 fill-current" aria-hidden="true" />
              Dừng
            </Button>
          )}
        </div>
      </div>

      {expanded && delegation?.brief && (
        <div className="mt-2.5 rounded-xl border border-border/60 bg-muted/40 p-2.5 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">Phạm vi đã đồng ý:</p>
          <p className="mt-0.5 wrap-anywhere">{delegation.brief.goal}</p>
          {delegation.brief.focusQuestions.length > 0 && (
            <ul className="mt-1 list-disc pl-4">
              {delegation.brief.focusQuestions.map((q, idx) => (
                <li key={idx} className="wrap-anywhere">{q}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
