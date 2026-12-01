'use client';

import { useState } from 'react';
import { Loader2, RotateCcw, StopCircle } from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import { isActiveResearchStatus } from '@/components/research/research-background-bus';
import { formatTerminalReasonMessage } from './research-labels';
import { isCurrentResearchCancelTarget, type ResearchCancelTarget } from './research-cancel-target';

const ACTIVITY_LABELS: Record<ResearchViewV1['phase'], string> = {
  QUEUED: 'Đang phân tích yêu cầu...',
  PLANNING: 'Đang phân tích yêu cầu...',
  COLLECTING: 'Đang tìm kiếm tài liệu...',
  VERIFYING: 'Đang phân tích tài liệu...',
  SYNTHESIZING: 'Đang tổng hợp báo cáo...',
  TERMINAL: 'Hoàn thành',
};

export function ResearchProgress({
  task,
  isRunning: requestedRunning,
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
  const [cancelTarget, setCancelTarget] = useState<ResearchCancelTarget | null>(null);
  const [cancelTargetChanged, setCancelTargetChanged] = useState(false);
  const isRunning = requestedRunning && isActiveResearchStatus(task.status);

  const isRecovering = task.executionState === 'RECOVERING' || task.reason === 'PROVIDER_OUTCOME_UNCERTAIN';
  const isWaitingCapacity = isRunning && task.executionState === 'WAIT_CAPACITY';
  const usefulResult = Boolean(task.result && (task.status === 'COMPLETED' || task.status === 'PARTIAL'));
  const terminalBanner = !isRunning && !isRecovering && !usefulResult ? formatTerminalReasonMessage(task) : null;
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
    !isRecovering &&
    !isRunning &&
    onRetryWithConfig &&
    (task.status === 'PARTIAL' || task.status === 'FAILED' || task.status === 'EXPIRED' || task.status === 'CANCELLED') &&
    Boolean(task.inputSnapshot || task.goal);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Agent2Avatar className="size-8" />
          <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
            {isRunning && !isRecovering && <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />}
            {isRecovering ? 'Cần xác minh kết quả' : isWaitingCapacity ? 'Đang chờ để tiếp tục nghiên cứu' : isRunning ? ACTIVITY_LABELS[task.phase] : usefulResult ? 'Hoàn thành' : task.status === 'CANCELLED' ? 'Đã dừng nghiên cứu' : 'Nghiên cứu đã kết thúc'}
          </p>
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

      {isRecovering && <p role="status" className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
        Chưa xác định được kết quả lần xử lý trước. Hệ thống giữ nguyên yêu cầu để kiểm tra, không gửi lại yêu cầu hoặc tạo nghiên cứu trùng. Bạn vẫn có thể xem lịch sử.
      </p>}

      {cancelTargetChanged && <p role="alert" className="text-xs text-destructive">Tác vụ đã thay đổi. Hãy làm mới trạng thái trước khi thử lại.</p>}

      {terminalBanner && (
        <div
          role={task.status === 'FAILED' || task.status === 'EXPIRED' ? 'alert' : 'status'}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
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
