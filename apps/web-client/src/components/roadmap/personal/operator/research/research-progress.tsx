'use client';

import { useEffect, useState } from 'react';
import { Clock, Loader2, RotateCcw, ShieldAlert, StopCircle } from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  PHASE_LABELS,
  PROGRESS_STEPS,
  RESEARCH_MODE_LABELS,
  STATUS_LABELS,
  formatTerminalReasonMessage,
} from './research-labels';
import { isCurrentResearchCancelTarget, type ResearchCancelTarget } from './research-cancel-target';

function formatElapsed(acceptedAtIso: string, nowMs: number): string {
  const startMs = Date.parse(acceptedAtIso);
  if (Number.isNaN(startMs)) return '00:00';
  const totalSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ResearchProgress({
  task,
  isRunning,
  cancelling,
  onCancel,
  onRetryWithConfig,
}: {
  task: ResearchViewV1;
  isRunning: boolean;
  cancelling: boolean;
  onCancel: (task: ResearchViewV1) => Promise<void>;
  onRetryWithConfig?: (task: ResearchViewV1) => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cancelTarget, setCancelTarget] = useState<ResearchCancelTarget | null>(null);
  const [cancelTargetChanged, setCancelTargetChanged] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(id);
  }, [isRunning, task.id]);

  const mode = task.inputSnapshot?.researchMode;
  const modeLabel = mode ? RESEARCH_MODE_LABELS[mode] : null;
  const isWaitingCapacity = isRunning && task.executionState === 'WAIT_CAPACITY';
  const nextCheckLabel =
    isWaitingCapacity && task.nextCheckAt && !Number.isNaN(Date.parse(task.nextCheckAt))
      ? new Date(task.nextCheckAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : null;
  const terminalBanner = !isRunning ? formatTerminalReasonMessage(task) : null;
  const confirmCancel = () => {
    if (!cancelTarget || !isCurrentResearchCancelTarget(cancelTarget, task)) {
      setCancelTarget(null);
      setCancelTargetChanged(true);
      return;
    }
    setCancelTarget(null);
    setCancelTargetChanged(false);
    void onCancel(task);
  };
  const showRetry =
    !isRunning &&
    onRetryWithConfig &&
    (task.status === 'PARTIAL' || task.status === 'FAILED' || task.status === 'EXPIRED' || task.status === 'CANCELLED') &&
    Boolean(task.inputSnapshot || task.goal);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {isRunning && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />}
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
              {isWaitingCapacity ? 'Đang chờ để tiếp tục nghiên cứu' : STATUS_LABELS[task.status]}
            </span>
            {modeLabel && (
              <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                {modeLabel}
              </span>
            )}
            <span className="text-xs text-muted-foreground">{PHASE_LABELS[task.phase]}</span>
            {task.progress && (
              <span className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {task.progress.completedSteps}/{task.progress.totalSteps} bước · {task.progress.verifiedSources} nguồn
              </span>
            )}
            {nextCheckLabel && (
              <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-900">
                Kiểm tra lại lúc {nextCheckLabel}
              </span>
            )}
            {isRunning && (
              <span className="inline-flex items-center gap-1 rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                <Clock className="size-3 text-muted-foreground" aria-hidden="true" />
                {formatElapsed(task.acceptedAt, nowMs)}
              </span>
            )}
            {task.handoffStatus === 'JOINED' && (
              <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                Đã lưu vào hội thoại
              </span>
            )}
          </div>
          <p className="mt-1 text-xs font-medium text-foreground">{task.goal}</p>
        </div>

        {task.canCancel && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={cancelling}
            onClick={() => { setCancelTargetChanged(false); setCancelTarget({ id: task.id, revision: task.revision }); }}
            className="h-7 gap-1 text-xs text-destructive hover:text-destructive"
          >
            <StopCircle className="size-3.5" aria-hidden="true" />
            Dừng nghiên cứu
          </Button>
        )}
      </div>

      {cancelTargetChanged && <p role="alert" className="text-xs text-destructive">Tác vụ đã thay đổi. Hãy làm mới trạng thái trước khi thử lại.</p>}

      {isRunning && (
        <ol className="grid grid-cols-5 gap-1 pt-0.5" aria-label="Tiến trình nghiên cứu">
          {PROGRESS_STEPS.map((step, index) => {
            const activeIndex =
              task.phase === 'TERMINAL' ? PROGRESS_STEPS.length : PROGRESS_STEPS.indexOf(task.phase);
            const reached = activeIndex >= index;
            return (
              <li key={step} className="space-y-1">
                <div
                  className={`h-1.5 rounded-full transition-colors ${reached ? 'bg-primary' : 'bg-muted'}`}
                />
                <span className="block truncate text-[10px] text-muted-foreground">
                  {STATUS_LABELS[step]}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {terminalBanner && (
        <div
          role={task.status === 'FAILED' || task.status === 'EXPIRED' ? 'alert' : 'status'}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{terminalBanner}</span>
          </div>
          {showRetry && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRetryWithConfig(task)}
              className="h-7 gap-1 bg-background px-2.5 text-xs"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>Thử lại với cấu hình này</span>
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        isOpen={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title="Dừng nghiên cứu này?"
        message="NexEdu sẽ gửi yêu cầu dừng cho nghiên cứu đang hiển thị. Nếu trạng thái đã đổi, yêu cầu sẽ không được gửi."
        confirmLabel="Xác nhận dừng nghiên cứu"
        onConfirm={confirmCancel}
      />
    </div>
  );
}
