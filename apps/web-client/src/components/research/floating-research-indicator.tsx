'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, CheckCircle2, Download, Loader2, Sparkles, X, AlertCircle } from 'lucide-react';
import { researchListViewV1Schema, researchViewV1Schema, type ResearchViewV1 } from '@lms/types';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import { PHASE_LABELS } from '@/components/roadmap/personal/operator/research/research-labels';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import {
  clearDismissedIfActive,
  dismissTerminalTask,
  isActiveResearchStatus,
  readResearchHint,
  RESEARCH_TASK_UPDATED_EVENT,
  writeResearchHint,
} from './research-background-bus';

const TERMINAL_RECENCY_MS = 6 * 60 * 60 * 1_000;
const MIN_POLL_DELAY_MS = 3_000;
const MAX_POLL_DELAY_MS = 6_000;

export function isIndicatorRouteHidden(pathname: string | null): boolean {
  if (!pathname) return true;
  return (
    pathname === '/research' ||
    pathname.startsWith('/research/') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/instructor') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register')
  );
}

export function isLearnerRole(role?: string | null): boolean {
  const normalized = (role ?? '').trim().toUpperCase();
  return normalized === 'STUDENT' || normalized === 'LEARNER';
}

export function selectFloatingResearchTask(
  tasks: readonly ResearchViewV1[],
  dismissedTerminalId?: string,
  trackedTaskId?: string,
  nowMs = Date.now(),
): ResearchViewV1 | null {
  const active = tasks.find((task) => isActiveResearchStatus(task.status));
  if (active) return active;

  const latest = tasks[0];
  if (!latest) return null;
  if (latest.status === 'CANCELLED') return null;
  if (dismissedTerminalId && dismissedTerminalId === latest.id) return null;

  const updatedMs = Date.parse(latest.updatedAt);
  const isRecent = Number.isFinite(updatedMs) && nowMs - updatedMs <= TERMINAL_RECENCY_MS;
  const isSessionTracked = Boolean(trackedTaskId && trackedTaskId === latest.id);
  return isRecent || isSessionTracked ? latest : null;
}

export function FloatingResearchIndicatorCard({
  task,
  downloadingPdf,
  downloadError,
  onOpenTask,
  onDownloadPdf,
  onDismiss,
}: {
  task: ResearchViewV1;
  downloadingPdf: boolean;
  downloadError: string | null;
  onOpenTask: (taskId: string) => void;
  onDownloadPdf: (task: ResearchViewV1) => void;
  onDismiss: (taskId: string) => void;
}) {
  const active = isActiveResearchStatus(task.status);
  const isWaiting = active && task.executionState === 'WAIT_CAPACITY';
  const verifiedSources = task.progress?.verifiedSources ?? task.result?.sources.length ?? 0;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="floating-research-indicator"
      className="fixed bottom-5 right-5 left-4 z-40 sm:left-auto sm:w-80"
    >
      <div className="rounded-2xl border border-sky-200/80 bg-white/90 p-3.5 text-slate-900 shadow-lg shadow-sky-900/10 backdrop-blur-md">
        {active ? (
          <button
            type="button"
            onClick={() => onOpenTask(task.id)}
            className="group flex w-full items-start gap-3 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 ring-1 ring-sky-200/80">
              <Agent2Avatar className="size-6" />
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 flex size-2.5"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2.5 rounded-full bg-sky-500" />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
                  <Sparkles className="size-3 shrink-0 text-sky-600" aria-hidden="true" />
                  Đang nghiên cứu công nghệ
                </span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-700"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 line-clamp-1 text-xs font-medium text-slate-700">{task.goal}</p>
              <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">
                {isWaiting ? 'Đang chờ tiếp tục tổng hợp' : PHASE_LABELS[task.phase]}
                {verifiedSources > 0 ? ` · ${verifiedSources} nguồn xác minh` : ''}
              </p>
            </div>
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 ring-1 ring-sky-200/80">
                {task.status === 'COMPLETED' || task.status === 'PARTIAL' ? (
                  <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-5 text-amber-600" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900">
                  {task.status === 'COMPLETED'
                    ? 'Nghiên cứu công nghệ đã hoàn tất'
                    : task.status === 'PARTIAL'
                      ? 'Đã có kết quả nghiên cứu một phần'
                      : task.status === 'EXPIRED'
                        ? 'Nghiên cứu đã hết thời gian xử lý'
                        : 'Tác vụ nghiên cứu chưa thể hoàn tất'}
                </p>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-600">{task.goal}</p>
              </div>

              <button
                type="button"
                aria-label="Đóng thông báo nghiên cứu"
                onClick={() => onDismiss(task.id)}
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            {downloadError && (
              <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                {downloadError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTask(task.id)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <span>
                  {task.status === 'COMPLETED' || task.status === 'PARTIAL' ? 'Xem báo cáo' : 'Xem chi tiết'}
                </span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </button>

              {task.result && (
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => onDownloadPdf(task)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {downloadingPdf ? (
                    <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Download className="size-3.5" aria-hidden="true" />
                  )}
                  <span>Tải PDF</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function FloatingResearchIndicator() {
  const pathname = usePathname();
  const router = useRouter();
  const hydrated = useHydrated();
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);

  const actorId = hydrated && !isLoading && isAuthenticated && isLearnerRole(user?.role) ? (user?.id ?? null) : null;
  const routeHidden = isIndicatorRouteHidden(pathname);
  const enabled = Boolean(actorId && !routeHidden);

  const [trackedTask, setTrackedTask] = useState<ResearchViewV1 | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const pollDelayRef = useRef(MIN_POLL_DELAY_MS);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const hydrateLatestTask = useCallback(
    async (signal?: AbortSignal) => {
      if (!enabled || !actorId) {
        setTrackedTask(null);
        return;
      }
      try {
        const res = await fetch('/api/learning-research/tasks', { cache: 'no-store', signal });
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        const parsed = json?.success ? researchListViewV1Schema.safeParse(json.data) : null;
        if (!parsed?.success || signal?.aborted) return;

        const hint = readResearchHint(actorId);
        const chosen = selectFloatingResearchTask(
          parsed.data.items,
          hint?.dismissedTerminalId,
          hint?.taskId,
        );
        if (chosen && isActiveResearchStatus(chosen.status)) {
          clearDismissedIfActive(actorId, chosen.id);
          writeResearchHint({
            actorId,
            taskId: chosen.id,
            status: chosen.status,
            updatedAt: Date.now(),
          });
        }
        setTrackedTask(chosen);
        setDownloadError(null);
      } catch {
        // Ignore abort / transient fetch errors when navigating across routes.
      }
    },
    [actorId, enabled],
  );

  useEffect(() => {
    if (!enabled || !actorId) {
      clearPoll();
      setTrackedTask(null);
      return;
    }
    const controller = new AbortController();
    const hint = readResearchHint(actorId);
    const hasRelevantHint = Boolean(
      hint &&
      (isActiveResearchStatus(hint.status) ||
        (hint.dismissedTerminalId !== hint.taskId && Date.now() - hint.updatedAt <= TERMINAL_RECENCY_MS)),
    );
    if (hasRelevantHint) {
      void hydrateLatestTask(controller.signal);
    }

    const onUpdated = () => {
      void hydrateLatestTask(controller.signal);
    };
    window.addEventListener(RESEARCH_TASK_UPDATED_EVENT, onUpdated);
    return () => {
      controller.abort();
      clearPoll();
      window.removeEventListener(RESEARCH_TASK_UPDATED_EVENT, onUpdated);
    };
  }, [actorId, clearPoll, enabled, hydrateLatestTask]);

  const activeTaskId = enabled && trackedTask && isActiveResearchStatus(trackedTask.status) ? trackedTask.id : null;

  useEffect(() => {
    clearPoll();
    if (!enabled || !actorId || !activeTaskId) {
      pollDelayRef.current = MIN_POLL_DELAY_MS;
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const scheduleNext = () => {
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          scheduleNext();
          return;
        }
        try {
          const res = await fetch(`/api/learning-research/tasks/${encodeURIComponent(activeTaskId)}`, {
            cache: 'no-store',
            signal: controller.signal,
          });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const parsed = json?.success ? researchViewV1Schema.safeParse(json.data) : null;
            if (parsed?.success && !cancelled) {
              const updated = parsed.data;
              if (updated.status === 'CANCELLED') {
                dismissTerminalTask(actorId, updated.id);
                setTrackedTask(null);
                return;
              }
              writeResearchHint({
                actorId,
                taskId: updated.id,
                status: updated.status,
                updatedAt: Date.now(),
              });
              setTrackedTask(updated);
              if (!isActiveResearchStatus(updated.status)) {
                pollDelayRef.current = MIN_POLL_DELAY_MS;
                return;
              }
            }
          }
        } catch {
          // Transient poll failure uses bounded backoff.
        }
        if (!cancelled) {
          pollDelayRef.current = Math.min(MAX_POLL_DELAY_MS, pollDelayRef.current + 1_500);
          scheduleNext();
        }
      }, pollDelayRef.current);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      controller.abort();
      clearPoll();
    };
  }, [activeTaskId, actorId, clearPoll, enabled]);

  const handleOpenTask = useCallback(
    (taskId: string) => {
      if (actorId && trackedTask && !isActiveResearchStatus(trackedTask.status)) {
        dismissTerminalTask(actorId, taskId);
        setTrackedTask(null);
      }
      router.push(`/research?task=${encodeURIComponent(taskId)}`);
    },
    [actorId, router, trackedTask],
  );

  const handleDismiss = useCallback(
    (taskId: string) => {
      if (actorId) {
        dismissTerminalTask(actorId, taskId);
      }
      setTrackedTask(null);
      setDownloadError(null);
    },
    [actorId],
  );

  const handleDownloadPdf = useCallback(async (task: ResearchViewV1) => {
    setDownloadingPdf(true);
    setDownloadError(null);
    try {
      const res = await fetch(`/api/learning-research/tasks/${encodeURIComponent(task.id)}/report.pdf`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        setDownloadError('Không thể tải báo cáo PDF lúc này. Vui lòng thử lại.');
        return;
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('application/pdf')) {
        setDownloadError('Báo cáo PDF tạm thời không khả dụng. Vui lòng thử lại.');
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = `nexedu-research-${task.id.slice(0, 8)}.pdf`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      setDownloadError('Không thể kết nối để tải báo cáo PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  }, []);

  if (!enabled || !trackedTask) {
    return null;
  }

  return (
    <FloatingResearchIndicatorCard
      task={trackedTask}
      downloadingPdf={downloadingPdf}
      downloadError={downloadError}
      onOpenTask={handleOpenTask}
      onDownloadPdf={handleDownloadPdf}
      onDismiss={handleDismiss}
    />
  );
}
