'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { FocusTrap } from 'focus-trap-react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquare,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { Agent1Avatar, Agent2Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import { DialogPortal } from '@/components/ui/dialog';
import { getResearchStatusLabel, PHASE_LABELS } from '@/components/roadmap/personal/operator/research/research-labels';
import { cn } from '@/lib/utils';
import { useAiWorkspaceTheme } from './ai-workspace-theme';
import { isActiveResearchStatus } from './research-background-bus';
import { useResearchActivity } from './use-research-activity';

export interface ResearchActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  currentConversationId?: string | null;
  onSelectConversation?: (conversationId: string) => void;
  onRequestCancelTask?: (task: ResearchViewV1) => void;
  unifiedTaskList?: ReactNode;
}

export function getUnifiedDrawerLegacyVisibility(
  hasUnifiedTasks: boolean,
  activeLegacyCount: number,
  loading = false,
  hasError = false,
) {
  return {
    showActiveLegacySection: !hasUnifiedTasks || activeLegacyCount > 0 || loading || hasError,
    showRecentLegacySection: !hasUnifiedTasks,
    footerArchiveLabel: hasUnifiedTasks ? 'Báo cáo cũ' : 'Lịch sử nghiên cứu',
  };
}

export function ResearchActivityDrawer({
  open,
  onClose,
  currentConversationId,
  onSelectConversation,
  onRequestCancelTask,
  unifiedTaskList,
}: ResearchActivityDrawerProps) {
  const { resolvedTheme } = useAiWorkspaceTheme();
  const { activeTasks, recentTasks, loading, error, refreshNow } = useResearchActivity();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const renderTaskRow = (task: ResearchViewV1) => {
    const active = isActiveResearchStatus(task.status);
    const waiting = active && task.executionState === 'WAIT_CAPACITY';
    const checking = task.displayState === 'CHECKING_OUTCOME';
    const hasReport = task.status === 'COMPLETED' || task.status === 'PARTIAL';
    const verifiedSources = task.progress?.verifiedSources ?? task.result?.sources.length ?? 0;

    return (
      <li
        key={task.id}
        data-testid={`research-activity-item-${task.id}`}
        className="rounded-2xl border border-border/80 bg-card p-3.5 text-card-foreground shadow-xs"
      >
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-info/15">
            {active ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-info" aria-hidden="true" />
            ) : task.status === 'COMPLETED' ? (
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
            ) : task.status === 'PARTIAL' ? (
              <Clock className="size-4 text-warning" aria-hidden="true" />
            ) : (
              <AlertCircle className="size-4 text-muted-foreground" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium',
                  active
                    ? waiting
                      ? 'bg-warning/15 text-warning'
                      : 'bg-info/15 text-info'
                    : task.status === 'COMPLETED'
                      ? 'bg-success/15 text-success'
                      : task.status === 'PARTIAL'
                        ? 'bg-warning/15 text-warning'
                        : 'bg-muted text-muted-foreground',
                )}
              >
                {waiting
                  ? 'Đang chờ đến lượt'
                  : checking
                    ? 'Đang kiểm tra trạng thái'
                    : getResearchStatusLabel(task)}
              </span>
              {verifiedSources > 0 && (
                <span className="text-[11px] text-muted-foreground">{verifiedSources} nguồn</span>
              )}
            </div>
            <p className="mt-1 text-xs font-semibold text-foreground wrap-anywhere line-clamp-2">
              {task.goal}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {waiting
                ? 'Nghiên cứu đang chờ đến lượt. Bạn có thể tiếp tục trò chuyện.'
                : active
                  ? PHASE_LABELS[task.phase]
                  : task.handoffStatus === 'JOINED'
                    ? 'Đã gửi tóm tắt vào hội thoại'
                    : hasReport
                      ? 'Báo cáo đã sẵn sàng'
                      : 'Đã kết thúc'}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {task.conversationId && onSelectConversation && task.conversationId !== currentConversationId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onSelectConversation(task.conversationId!);
                onClose();
              }}
              className="min-h-11 gap-1.5 rounded-xl px-3 text-xs"
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              Mở hội thoại
            </Button>
          )}
          {hasReport && (
            <Link
              href={`/research?task=${encodeURIComponent(task.id)}`}
              onClick={onClose}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>Mở báo cáo</span>
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
          )}
          {active && !checking && onRequestCancelTask && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRequestCancelTask(task)}
              className="min-h-11 gap-1 rounded-xl border-destructive/35 px-3 text-xs text-destructive hover:bg-destructive/10"
            >
              <Square className="size-3 fill-current" aria-hidden="true" />
              Dừng
            </Button>
          )}
        </div>
      </li>
    );
  };
  const legacyVisibility = getUnifiedDrawerLegacyVisibility(
    Boolean(unifiedTaskList), activeTasks.length, loading, Boolean(error),
  );

  return (
    <DialogPortal>
      <FocusTrap
        focusTrapOptions={{
          escapeDeactivates: false,
          returnFocusOnDeactivate: true,
          fallbackFocus: () => panelRef.current ?? document.body,
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          data-ai-workspace-theme={resolvedTheme}
          data-testid="research-activity-drawer"
          className="fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-background text-foreground shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-info/15">
                  {unifiedTaskList ? <Agent1Avatar className="size-5" /> : <Agent2Avatar className="size-5" />}
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="truncate text-sm font-bold text-foreground">
                    {unifiedTaskList ? 'Tác vụ AI' : 'Các nghiên cứu đang hỗ trợ'}
                  </h2>
                  {!unifiedTaskList && <p className="text-[11px] text-muted-foreground">
                    {activeTasks.length > 0
                      ? `${activeTasks.length} nghiên cứu đang chạy hoặc chờ lượt`
                      : 'Không có nghiên cứu đang chạy'}
                  </p>}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Làm mới trạng thái nghiên cứu"
                  disabled={loading}
                  onClick={() => void refreshNow({ scope: 'all' })}
                  className="min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-foreground"
                >
                  <RefreshCw className={cn('size-4', loading && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={unifiedTaskList ? 'Đóng bảng tác vụ' : 'Đóng bảng hoạt động nghiên cứu'}
                  onClick={onClose}
                  className="min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {unifiedTaskList}

              {legacyVisibility.showActiveLegacySection && (
                <section aria-label={unifiedTaskList ? 'Nghiên cứu cũ đang xử lý' : 'Đang thực hiện'}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {unifiedTaskList ? `Nghiên cứu cũ đang xử lý (${activeTasks.length})` : `Đang hỗ trợ (${activeTasks.length})`}
                  </h3>
                  {loading && (
                    <p role="status" className="mb-2 text-xs text-muted-foreground">
                      {activeTasks.length ? 'Đang làm mới trạng thái; dữ liệu gần nhất vẫn đang hiển thị.' : 'Đang tải trạng thái nghiên cứu cũ…'}
                    </p>
                  )}
                  {error && (
                    <div role="alert" className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
                      <span>Chưa thể làm mới trạng thái. Đang giữ dữ liệu gần nhất.</span>
                      <Button type="button" size="sm" variant="link" disabled={loading} className="h-auto px-0 text-xs" onClick={() => void refreshNow({ scope: 'all' })}>
                        Thử lại
                      </Button>
                    </div>
                  )}
                  {activeTasks.length > 0 ? (
                    <ul className="space-y-2.5">{activeTasks.map(renderTaskRow)}</ul>
                  ) : !loading && !error ? (
                    <p className="rounded-xl border border-dashed border-border/80 bg-muted/30 p-3.5 text-xs text-muted-foreground">
                      Hiện chưa có yêu cầu nghiên cứu sâu nào đang chạy nền.
                    </p>
                  ) : null}
                </section>
              )}

              {legacyVisibility.showRecentLegacySection && recentTasks.length > 0 && (
                <section aria-label="Hoàn tất gần đây">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Gần đây ({recentTasks.length})
                  </h3>
                  <ul className="space-y-2.5">{recentTasks.slice(0, 8).map(renderTaskRow)}</ul>
                </section>
              )}
            </div>

            <div className="border-t border-border p-3.5">
              <Link
                href="/research"
                onClick={onClose}
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>{legacyVisibility.footerArchiveLabel}</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </FocusTrap>
    </DialogPortal>
  );
}
