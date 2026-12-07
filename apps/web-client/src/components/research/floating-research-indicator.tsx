'use client';

import { useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, CheckCircle2, Download, Loader2, Sparkles, X, AlertCircle } from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import { PHASE_LABELS } from '@/components/roadmap/personal/operator/research/research-labels';
import { useAiWorkspaceTheme } from './ai-workspace-theme';
import {
  dismissTerminalTask,
  isActiveResearchStatus,
  readResearchHint,
} from './research-background-bus';
import { isEligibleResearchActorRole } from './research-activity-provider';
import { useResearchActivity } from './use-research-activity';

const TERMINAL_RECENCY_MS = 6 * 60 * 60 * 1_000;

/**
 * Single visible activity surface rule (§14.4):
 * - Hidden on `/my-roadmaps/operator` (Copilot owns inline cards + top activity drawer)
 * - Hidden on `/research` (Research workspace owns selected detail + list)
 * - Hidden on auth routes (`/login`, `/register`)
 */
export function isIndicatorRouteHidden(pathname: string | null): boolean {
  if (!pathname) return true;
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/ai' ||
    pathname.startsWith('/ai/') ||
    pathname === '/research' ||
    pathname.startsWith('/research/') ||
    pathname === '/my-roadmaps/operator' ||
    pathname.startsWith('/my-roadmaps/operator/') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register')
  );
}

export function isLearnerRole(role?: string | null): boolean {
  return isEligibleResearchActorRole(role);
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
  activeCount = 1,
  downloadingPdf,
  downloadError,
  onOpenTask,
  onDownloadPdf,
  onDismiss,
}: {
  task: ResearchViewV1;
  activeCount?: number;
  downloadingPdf: boolean;
  downloadError: string | null;
  onOpenTask: (taskId: string) => void;
  onDownloadPdf: (task: ResearchViewV1) => void;
  onDismiss: (taskId: string) => void;
}) {
  const { resolvedTheme } = useAiWorkspaceTheme();
  const active = isActiveResearchStatus(task.status);
  const isWaiting = active && task.executionState === 'WAIT_CAPACITY';
  const verifiedSources = task.progress?.verifiedSources ?? task.result?.sources.length ?? 0;
  const hasPdfExport = Boolean(
    task.result
    && task.result.status !== 'INSUFFICIENT_EVIDENCE'
    && (task.status === 'COMPLETED' || task.status === 'PARTIAL'),
  );

  return (
    <div
      data-ai-workspace-theme={resolvedTheme}
      data-testid="floating-research-indicator"
      className="fixed bottom-5 right-5 left-4 z-40 sm:left-auto sm:w-80"
    >
      <div className="rounded-2xl border border-border/80 bg-card/95 p-3.5 text-foreground shadow-lg backdrop-blur-md">
        {active ? (
          <button
            type="button"
            onClick={() => onOpenTask(task.id)}
            className="group flex w-full items-start gap-3 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-info/10 ring-1 ring-info/25">
              <Agent2Avatar className="size-6" />
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 flex size-2.5"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-info opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2.5 rounded-full bg-info" />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  <Sparkles className="size-3 shrink-0 text-info" aria-hidden="true" />
                  {activeCount > 1
                    ? `Đang nghiên cứu (${activeCount})`
                    : 'Đang nghiên cứu công nghệ'}
                </span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 line-clamp-1 text-xs font-medium text-foreground">{task.goal}</p>
              <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">
                {isWaiting ? 'Đang chờ đến lượt xử lý' : PHASE_LABELS[task.phase]}
                {verifiedSources > 0 ? ` · ${verifiedSources} nguồn xác minh` : ''}
              </p>
            </div>
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/10 ring-1 ring-info/25">
                {task.status === 'COMPLETED' || task.status === 'PARTIAL' ? (
                  <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-5 text-warning" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground">
                  {task.status === 'COMPLETED'
                    ? 'Nghiên cứu công nghệ đã hoàn tất'
                    : task.status === 'PARTIAL'
                      ? 'Đã có kết quả nghiên cứu một phần'
                      : task.status === 'EXPIRED'
                        ? 'Nghiên cứu đã hết thời gian xử lý'
                        : 'Tác vụ nghiên cứu chưa thể hoàn tất'}
                </p>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{task.goal}</p>
              </div>

              <button
                type="button"
                aria-label="Đóng thông báo nghiên cứu"
                onClick={() => onDismiss(task.id)}
                className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            {downloadError && (
              <p className="rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
                {downloadError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTask(task.id)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>
                  {task.status === 'COMPLETED' || task.status === 'PARTIAL' ? 'Xem báo cáo' : 'Xem chi tiết'}
                </span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </button>

              {hasPdfExport && (
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => onDownloadPdf(task)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

/**
 * Consumes the single shared ResearchActivityProvider without spawning a second polling loop (§14.3).
 */
export function FloatingResearchIndicator() {
  const pathname = usePathname();
  const router = useRouter();
  const { actorId, tasks, activeTasks } = useResearchActivity();
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const routeHidden = isIndicatorRouteHidden(pathname);
  const enabled = Boolean(actorId && !routeHidden);

  const trackedTask = useMemo(() => {
    if (!enabled || !actorId) return null;
    const hint = readResearchHint(actorId);
    return selectFloatingResearchTask(
      tasks,
      dismissedId ?? hint?.dismissedTerminalId,
      hint?.taskId,
    );
  }, [actorId, dismissedId, enabled, tasks]);

  const handleOpenTask = useCallback(
    (taskId: string) => {
      if (actorId && trackedTask && !isActiveResearchStatus(trackedTask.status)) {
        dismissTerminalTask(actorId, taskId);
        setDismissedId(taskId);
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
      setDismissedId(taskId);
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
      activeCount={activeTasks.length}
      downloadingPdf={downloadingPdf}
      downloadError={downloadError}
      onOpenTask={handleOpenTask}
      onDownloadPdf={handleDownloadPdf}
      onDismiss={handleDismiss}
    />
  );
}
