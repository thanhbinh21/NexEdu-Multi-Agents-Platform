'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  FileText,
  Info,
  Loader2,
  Map,
  MessageSquare,
  PanelLeft,
  Plus,
  Route,
  Trash2,
} from 'lucide-react';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import { AiWorkspaceCrossLinks } from '@/components/ai/ai-workspace-shell';
import type { CompanionConversationSummary, OperatorTaskList } from '@lms/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { WorkspaceDraftContent } from './use-agent-workspace-draft';
import { operatorWorkflowStatusLabels } from './companion-workspace-helpers';

export interface AgentWorkspaceSidebarProps {
  open: boolean;
  embedded?: boolean;
  workspaceTitle?: string;
  historyContent?: ReactNode;
  historyNotice?: ReactNode;
  onClose: () => void;
  onNewChat: () => void;
  onStartCreateRoadmap: () => void;
  newChatDisabled: boolean;
  conversations: CompanionConversationSummary[];
  activeConversationId: string;
  historyLoaded: boolean;
  historyLoading: boolean;
  historyError: boolean;
  historyCursor?: string;
  onReloadHistory: () => void;
  onSelectConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  activeTasks: OperatorTaskList['items'];
  activeTasksLoading: boolean;
  activeTasksCursor: string | null;
  activeTaskId: string;
  onSelectTask: (taskId: string) => void;
  onLoadMoreTasks: () => void;
  companionDraftContent: WorkspaceDraftContent | null;
  operatorDraftContent: WorkspaceDraftContent | null;
  onResumeDraftSlot: (slot: 'COMPANION' | 'OPERATOR') => void;
  onClearDraftSlot: (slot: 'COMPANION' | 'OPERATOR') => void;
  onOpenPrivacy: () => void;
  researchCountByConversation?: (conversationId: string) => number;
}

export function AgentWorkspaceSidebar({
  open,
  embedded = false,
  workspaceTitle,
  historyContent,
  historyNotice,
  onClose,
  onNewChat,
  onStartCreateRoadmap,
  newChatDisabled,
  conversations,
  activeConversationId,
  historyLoaded,
  historyLoading,
  historyError,
  historyCursor,
  onReloadHistory,
  onSelectConversation,
  onDeleteConversation,
  activeTasks,
  activeTasksLoading,
  activeTasksCursor,
  activeTaskId,
  onSelectTask,
  onLoadMoreTasks,
  companionDraftContent,
  operatorDraftContent,
  onResumeDraftSlot,
  onClearDraftSlot,
  onOpenPrivacy,
  researchCountByConversation,
}: AgentWorkspaceSidebarProps) {
  const hasCompanionDraft = Boolean(companionDraftContent?.text.trim() || companionDraftContent?.pendingSubmit);
  const hasOperatorDraft = Boolean(
    operatorDraftContent?.mode === 'OPERATOR'
    && (operatorDraftContent.text.trim() || operatorDraftContent.selectedSkillRoadmapIds?.length || operatorDraftContent.proposalEdit || operatorDraftContent.pendingSubmit),
  );

  const body = (
    <>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Agent1Avatar className="size-8 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-foreground">{workspaceTitle ?? 'Trợ lý học tập'}</p>
            <p className="text-[11px] font-medium text-muted-foreground">
              {workspaceTitle === 'NexEdu AI' ? 'Hỏi đáp, ôn tập & lộ trình' : 'Hỏi đáp & Lập lộ trình'}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-9 text-muted-foreground hover:text-foreground"
          aria-label="Đóng thanh bên"
          aria-expanded={open}
          aria-controls="agent-workspace-sidebar"
          onClick={onClose}
        >
          <PanelLeft className="size-4" />
        </Button>
      </div>

      {/* Primary actions */}
      <div className="grid grid-cols-2 gap-1.5 pt-3 pb-2">
        <Button
          type="button"
          variant="outline"
          className="h-9 justify-start gap-1.5 bg-background/70 px-2.5 text-xs font-semibold text-foreground"
          disabled={newChatDisabled}
          onClick={() => {
            onNewChat();
            if (typeof window !== 'undefined' && window.innerWidth < 768) onClose();
          }}
        >
          <Plus className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">Hội thoại mới</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-9 justify-start gap-1.5 px-2.5 text-xs font-semibold"
          disabled={newChatDisabled}
          onClick={() => {
            onStartCreateRoadmap();
            if (typeof window !== 'undefined' && window.innerWidth < 768) onClose();
          }}
        >
          <Route className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">Tạo lộ trình</span>
        </Button>
      </div>

        {/* Scrollable 3-group body */}
        <div className="min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto py-1 pr-0.5 text-xs">
          {/* Group 1: Conversations */}
          {historyNotice}
          {historyContent ?? <section aria-label="Hội thoại">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Hội thoại
              </span>
              {historyLoading && <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden="true" />}
            </div>
            {historyError && (
              <div role="alert" className="px-2 py-2 text-muted-foreground">
                <p>Không tải được lịch sử hội thoại.</p>
                <Button type="button" variant="link" size="sm" className="h-auto px-0 text-xs" onClick={onReloadHistory}>
                  Tải lại lịch sử
                </Button>
              </div>
            )}
            {!conversations.length && historyLoaded && !historyLoading && !historyError ? (
              <p className="px-2 py-2 text-muted-foreground">Chưa có hội thoại nào.</p>
            ) : (
              <div className="space-y-1">
                {conversations.map((item) => {
                  const isActive = activeConversationId === item.id;
                  const activeResearchCount = researchCountByConversation?.(item.id) ?? 0;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'group flex items-center justify-between rounded-xl px-2.5 py-2 transition-colors',
                        isActive
                          ? 'border border-primary/20 bg-primary/10 font-medium text-primary'
                          : 'text-foreground/85 hover:bg-muted/60 hover:text-foreground',
                      )}
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        onClick={() => {
                          onSelectConversation(item.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 768) onClose();
                        }}
                      >
                        <MessageSquare className="mt-0.5 size-3.5 shrink-0 opacity-75" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="block min-w-0 flex-1 truncate font-medium">{item.title}</span>
                            {activeResearchCount > 0 && (
                              <span
                                data-testid={`conversation-research-badge-${item.id}`}
                                className="inline-flex shrink-0 items-center rounded-full bg-info/15 px-1.5 py-0.5 text-[10px] font-semibold text-info"
                                title={`${activeResearchCount} nghiên cứu đang chạy`}
                              >
                                {activeResearchCount}
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {item.turnCount} lượt · {new Date(item.lastActivity).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hội thoại ${item.title}`}
                        disabled={newChatDisabled}
                        onClick={() => onDeleteConversation(item.id)}
                        className="ml-1 shrink-0 rounded-md p-1.5 text-muted-foreground opacity-75 transition-opacity hover:bg-destructive/10 hover:text-destructive hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
                {historyCursor && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-full text-xs text-muted-foreground"
                    onClick={onReloadHistory}
                    disabled={historyLoading}
                  >
                    Xem thêm hội thoại
                  </Button>
                )}
              </div>
            )}
          </section>}

          {/* Group 2: Active / Recovery Operator Tasks */}
          <section aria-label="Lộ trình đang làm" className="border-t border-border/40 pt-3">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Lộ trình đang làm
              </span>
              {activeTasksLoading && <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden="true" />}
            </div>
            {!activeTasks.length && !activeTasksLoading ? (
              <p className="px-2 py-1.5 text-muted-foreground">Chưa có lộ trình đang xử lý.</p>
            ) : (
              <div className="space-y-1">
                {activeTasks.map((item) => {
                  const isActive = activeTaskId === item.taskId;
                  const isRunning = ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(item.status);
                  return (
                    <button
                      key={item.taskId}
                      type="button"
                      onClick={() => {
                        onSelectTask(item.taskId);
                        if (typeof window !== 'undefined' && window.innerWidth < 768) onClose();
                      }}
                      className={cn(
                        'flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors',
                        isActive
                          ? 'border border-primary/20 bg-primary/10 text-primary'
                          : 'text-foreground/85 hover:bg-muted/60 hover:text-foreground',
                      )}
                    >
                      <Route className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="block min-w-0 flex-1 truncate font-medium">
                            {item.kind === 'GOAL_TO_SKILLS' ? 'Lập lộ trình học' : item.kind === 'EDIT_OWNED_ROADMAP' ? 'Chỉnh sửa My Roadmap' : 'Lưu trữ lộ trình'}
                          </span>
                          {isRunning && (
                            <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {operatorWorkflowStatusLabels[item.status] ?? 'Đang xử lý'}
                        </span>
                      </span>
                    </button>
                  );
                })}
                {activeTasksCursor && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-full text-xs text-muted-foreground"
                    onClick={onLoadMoreTasks}
                    disabled={activeTasksLoading}
                  >
                    Tải thêm yêu cầu
                  </Button>
                )}
              </div>
            )}
          </section>

          {/* Group 3: Held Drafts */}
          {(hasCompanionDraft || hasOperatorDraft) && (
            <section aria-label="Bản nháp đang giữ" className="border-t border-border/40 pt-3">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Bản nháp đang giữ
              </div>
              <div className="space-y-1.5">
                {hasCompanionDraft && companionDraftContent && (
                  <div className="flex items-start justify-between gap-2 rounded-xl border border-border/60 bg-background/60 px-2.5 py-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <FileText className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <button type="button" className="text-left font-medium text-foreground hover:underline"
                          onClick={() => onResumeDraftSlot('COMPANION')}>Mở bản nháp hỏi đáp</button>
                        <p className="truncate text-[11px] text-muted-foreground">{companionDraftContent.text || 'Yêu cầu đang chờ kiểm tra'}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Xóa bản nháp hỏi đáp"
                      className="shrink-0 rounded p-1 text-muted-foreground hover:text-destructive"
                      onClick={() => onClearDraftSlot('COMPANION')}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                )}
                {hasOperatorDraft && operatorDraftContent && (
                  <div className="flex items-start justify-between gap-2 rounded-xl border border-border/60 bg-background/60 px-2.5 py-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <FileText className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <button type="button" className="text-left font-medium text-foreground hover:underline"
                          onClick={() => onResumeDraftSlot('OPERATOR')}>Mở bản nháp lập lộ trình</button>
                        <p className="truncate text-[11px] text-muted-foreground">{operatorDraftContent.text || 'Chỉnh sửa đề xuất đang giữ'}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Xóa bản nháp lập lộ trình"
                      className="shrink-0 rounded p-1 text-muted-foreground hover:text-destructive"
                      onClick={() => onClearDraftSlot('OPERATOR')}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Footer links & privacy trigger */}
        <AiWorkspaceCrossLinks
          current="agent1"
          extra={
            <>
              <Link
                href="/roadmaps"
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Map className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">Khám phá catalog Skill</span>
              </Link>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">Quyền riêng tư &amp; dữ liệu</span>
              </button>
            </>
          }
        />
      </>
    );

  if (embedded) {
    return body;
  }

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        id="agent-workspace-sidebar"
        aria-label="Thanh điều hướng trợ lý học tập"
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-full min-h-0 w-72 max-w-[85vw] shrink-0 flex-col border-r border-border bg-card p-3.5 shadow-xl transition-all duration-200 md:relative md:inset-auto md:z-auto md:max-w-none md:bg-card/50 md:shadow-none md:backdrop-blur-md',
          open ? 'translate-x-0 md:w-72' : '-translate-x-full md:hidden',
        )}
      >
        {body}
      </aside>
    </>
  );
}
