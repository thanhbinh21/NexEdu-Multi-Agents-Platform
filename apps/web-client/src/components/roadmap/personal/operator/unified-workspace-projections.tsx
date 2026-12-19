'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { Loader2, Trash2 } from 'lucide-react';
import {
  aiUnifiedHistoryPageV1Schema,
  aiUnifiedTaskPageV1Schema,
  type AiUnifiedHistoryRefV1,
  type CompanionConversationSummary,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { personalApi } from '../personal-client';
import {
  commitWorkspaceProjectionState,
  isWorkspaceProjectionOwnerCurrent,
  mergeWorkspaceProjectionItems,
  projectWorkspaceProjectionState,
  selectUnifiedWorkspaceArchiveItems,
  unifiedHistoryHref,
  unifiedTaskHref,
  workspaceProjectionRefreshInterval,
  workspaceProjectionRetryDelay,
  formatWorkspaceHistoryTimestamp,
  selectActiveStudySessions,
  selectWorkspaceTaskItems,
  type WorkspaceProjectionOwner,
  type WorkspaceProjectionState,
} from './agent-workspace-state';
import { unifiedTaskStatusText } from './unified-workspace-focus';
import { unifiedWorkspaceActionForTask, unifiedWorkspaceActions } from './unified-workspace-actions';

function useUnifiedProjection<T extends { kind: string; id: string }>(
  path: 'history' | 'tasks',
  actorId: string | null,
  schema: {
    safeParse: (data: unknown) => { success: false } | { success: true; data: { items: T[]; nextCursor: string | null } };
  },
  refreshKey?: string,
  historyKind?: AiUnifiedHistoryRefV1['kind'],
) {
  const read = useRef<AbortController | null>(null);
  const projectionOwner = useRef<WorkspaceProjectionOwner>({ actorId, generation: 0 });
  const loadedPageCount = useRef(1);
  const failedReads = useRef(0);
  const authorizationBlocked = useRef(false);
  const trackedConversationItems = useRef(new Map<string, T>());
  if (projectionOwner.current.actorId !== actorId) {
    projectionOwner.current = { actorId, generation: projectionOwner.current.generation + 1 };
    loadedPageCount.current = 1;
    failedReads.current = 0;
    authorizationBlocked.current = false;
    trackedConversationItems.current.clear();
  }
  const [pollCycle, setPollCycle] = useState(0);
  const [storedState, setStoredState] = useState<WorkspaceProjectionState<T>>({
    owner: projectionOwner.current, items: [], nextCursor: null, loading: true, error: false,
  });
  const state = projectWorkspaceProjectionState(storedState, projectionOwner.current);
  const commitState = useCallback((owner: WorkspaceProjectionOwner,
    update: (current: WorkspaceProjectionState<T>) => Pick<WorkspaceProjectionState<T>, 'items' | 'nextCursor' | 'loading' | 'error'>) => {
    setStoredState(previous => commitWorkspaceProjectionState(previous, owner, projectionOwner.current, update));
  }, []);
  const trackConversations = useCallback((items: readonly T[]) => {
    if (path !== 'history' || historyKind !== 'CONVERSATION') return;
    for (const item of items) {
      if (item.kind !== 'CONVERSATION') continue;
      const state = (item as { activity?: { state?: string } }).activity?.state;
      if (state === 'IDLE') trackedConversationItems.current.delete(item.id);
      else trackedConversationItems.current.set(item.id, item);
    }
  }, [historyKind, path]);
  const fetchPage = useCallback(async (owner: WorkspaceProjectionOwner, cursor: string | undefined, signal: AbortSignal,
    conversationId?: string) => {
    if (!owner.actorId || !isWorkspaceProjectionOwnerCurrent(owner, projectionOwner.current)) return { page: null, code: 0 };
    const query = new URLSearchParams({ limit: '25' });
    if (path === 'history') {
      if (historyKind) query.set('kind', historyKind);
      if (historyKind === 'CONVERSATION') query.set('includeActivity', 'true');
      if (conversationId) query.set('conversationId', conversationId);
    }
    if (cursor) query.set('cursor', cursor);
    const result = await personalApi<unknown>(`/api/learning-companion/${path}?${query}`, { method: 'GET', signal }, owner.actorId);
    if (signal.aborted || !isWorkspaceProjectionOwnerCurrent(owner, projectionOwner.current)) return { page: null, code: 0 };
    const parsed = result.success ? schema.safeParse(result.data) : null;
    return { page: parsed?.success ? parsed.data : null, code: result.code || 502 };
  }, [historyKind, path, schema]);

  const loadPage = useCallback(async (cursor?: string) => {
    const owner = projectionOwner.current;
    if (!owner.actorId) return;
    failedReads.current = 0;
    authorizationBlocked.current = false;
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    commitState(owner, previous => ({ ...previous, loading: previous.items.length === 0 || Boolean(cursor), error: false }));
    const response = await fetchPage(owner, cursor, controller.signal);
    if (controller.signal.aborted || !isWorkspaceProjectionOwnerCurrent(owner, projectionOwner.current)) return;
    if (read.current === controller) read.current = null;
    if (!response.page) {
      authorizationBlocked.current = [401, 403].includes(response.code);
      failedReads.current = authorizationBlocked.current ? 6 : failedReads.current + 1;
      commitState(owner, previous => ({ ...previous,
        ...(authorizationBlocked.current ? { items: [], nextCursor: null } : {}), loading: false, error: true,
      }));
      setPollCycle((cycle) => cycle + 1);
      return;
    }
    failedReads.current = 0;
    authorizationBlocked.current = false;
    const page = response.page;
    trackConversations(page.items);
    loadedPageCount.current = cursor ? loadedPageCount.current + 1 : 1;
    commitState(owner, previous => {
      const items = new Map((cursor ? previous.items : []).map((item) => [`${item.kind}:${item.id}`, item]));
      for (const item of page.items) items.set(`${item.kind}:${item.id}`, item);
      return {
        items: [...items.values()],
        nextCursor: page.nextCursor === cursor ? null : page.nextCursor,
        loading: false,
        error: false,
      };
    });
    setPollCycle((cycle) => cycle + 1);
  }, [commitState, fetchPage, trackConversations]);

  const refreshLoadedPages = useCallback(async () => {
    const owner = projectionOwner.current;
    if (!owner.actorId) return;
    if (read.current && !read.current.signal.aborted) return;
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    const pageItems: T[] = [];
    let cursor: string | undefined;
    let nextCursor: string | null = null;
    for (let pageIndex = 0; pageIndex < loadedPageCount.current; pageIndex += 1) {
      const response = await fetchPage(owner, cursor, controller.signal);
      if (controller.signal.aborted || !isWorkspaceProjectionOwnerCurrent(owner, projectionOwner.current)) return;
      if (!response.page) {
        if (read.current === controller) read.current = null;
        authorizationBlocked.current = [401, 403].includes(response.code);
        failedReads.current = authorizationBlocked.current ? 6 : failedReads.current + 1;
        commitState(owner, previous => ({ ...previous,
          ...(authorizationBlocked.current ? { items: [], nextCursor: null } : {}), loading: false, error: true,
        }));
        setPollCycle((cycle) => cycle + 1);
        return;
      }
      const page = response.page;
      pageItems.push(...page.items);
      nextCursor = page.nextCursor;
      if (!nextCursor) break;
      cursor = nextCursor;
    }
    if (controller.signal.aborted || !isWorkspaceProjectionOwnerCurrent(owner, projectionOwner.current)) return;
    trackConversations(pageItems);
    const pageIds = new Set(pageItems.filter((item) => item.kind === 'CONVERSATION').map((item) => item.id));
    const missingTracked = [...trackedConversationItems.current].filter(([id]) => !pageIds.has(id));
    const scopedItems: T[] = [];
    const resolvedIds = new Set<string>();
    const failedIds = new Set<string>();
    for (const [id] of missingTracked) {
      const response = await fetchPage(owner, undefined, controller.signal, id);
      if (controller.signal.aborted || !isWorkspaceProjectionOwnerCurrent(owner, projectionOwner.current)) return;
      if (!response.page) {
        if ([401, 403].includes(response.code)) {
          authorizationBlocked.current = true;
          failedReads.current = 6;
          if (read.current === controller) read.current = null;
          commitState(owner, () => ({ items: [], nextCursor: null, loading: false, error: true }));
          setPollCycle((cycle) => cycle + 1);
          return;
        }
        failedIds.add(id);
        continue;
      }
      const page = response.page;
      resolvedIds.add(id);
      const item = page.items.find((candidate) => candidate.kind === 'CONVERSATION' && candidate.id === id);
      if (item) scopedItems.push(item);
    }
    for (const id of resolvedIds) trackedConversationItems.current.delete(id);
    trackConversations(scopedItems);
    const trackedItems = [...trackedConversationItems.current.values()];
    const items = mergeWorkspaceProjectionItems(pageItems, trackedItems, scopedItems, failedIds);
    if (read.current === controller) read.current = null;
    if (failedIds.size) failedReads.current += 1;
    else failedReads.current = 0;
    authorizationBlocked.current = false;
    commitState(owner, () => ({ items, nextCursor, loading: false, error: failedIds.size > 0 }));
    setPollCycle((cycle) => cycle + 1);
  }, [commitState, fetchPage, trackConversations]);

  useEffect(() => {
    read.current?.abort();
    if (!actorId) return;
    void refreshLoadedPages();
    const reload = () => {
      failedReads.current = 0;
      authorizationBlocked.current = false;
      void refreshLoadedPages();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') reload();
    };
    window.addEventListener('focus', reload);
    window.addEventListener('online', reload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      read.current?.abort();
      window.removeEventListener('focus', reload);
      window.removeEventListener('online', reload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [actorId, refreshKey, refreshLoadedPages]);

  const hasActiveWork = path === 'tasks'
    ? state.items.some((item) => ['QUEUED', 'RUNNING'].includes((item as { status?: string }).status ?? ''))
    : state.items.some((item) => {
        const status = (item as { status?: string }).status;
        const activityState = (item as { activity?: { state?: string } }).activity?.state;
        return ['QUEUED', 'RUNNING'].includes(activityState ?? '')
          || (historyKind !== 'CONVERSATION' && ['ACTIVE', 'QUEUED', 'RUNNING'].includes(status ?? ''));
      });

  useEffect(() => {
    if (!actorId || state.loading || authorizationBlocked.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const delay = state.error
      ? workspaceProjectionRetryDelay(failedReads.current)
      : workspaceProjectionRefreshInterval({ active: hasActiveWork, error: false });
    if (delay === null) return;
    const timer = setTimeout(() => void refreshLoadedPages(), delay);
    return () => clearTimeout(timer);
  }, [actorId, hasActiveWork, pollCycle, refreshLoadedPages, state.error, state.loading]);

  const removeByConversation = useCallback((conversationId: string) => {
    const owner = projectionOwner.current;
    trackedConversationItems.current.delete(conversationId);
    commitState(owner, previous => ({
      items: previous.items.filter((item) => item.id !== conversationId && (item as { conversationId?: string }).conversationId !== conversationId),
      nextCursor: previous.nextCursor,
      loading: previous.loading,
      error: previous.error,
    }));
  }, [commitState]);

  return { ...state, loadPage, refreshLoadedPages, removeByConversation };
}

export function useUnifiedWorkspaceHistory(actorId: string | null, refreshKey: string) {
  return useUnifiedProjection('history', actorId, aiUnifiedHistoryPageV1Schema, refreshKey, 'CONVERSATION');
}

const historyLabels: Record<AiUnifiedHistoryRefV1['kind'], string> = {
  CONVERSATION: 'Hội thoại',
  LEGACY_OPERATOR: 'Yêu cầu lộ trình',
  LEGACY_RESEARCH: 'Nghiên cứu công nghệ',
  STUDY_SESSION: 'Phiên ôn tập',
  ARTIFACT: 'Kết quả phân tích',
  CHILD_TASK: 'Tác vụ',
};

function followLink(event: MouseEvent<HTMLAnchorElement>, onOpen: () => void) {
  if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  onOpen();
}

export function UnifiedWorkspaceHistory({ history, conversations, currentConversationId, canDelete, onOpen, onDelete }: {
  history: ReturnType<typeof useUnifiedWorkspaceHistory>;
  conversations: CompanionConversationSummary[];
  currentConversationId: string;
  canDelete: boolean;
  onOpen: (item: AiUnifiedHistoryRefV1, href: string) => void;
  onDelete: (conversationId: string) => void;
}) {
  const details = new Map(conversations.map((conversation) => [conversation.id, conversation]));
  const items = history.items.filter((item) => item.kind === 'CONVERSATION');
  const ChatIcon = unifiedWorkspaceActions.chat.Icon;
  return (
    <section aria-label="Lịch sử NexEdu AI" className="min-w-0">
      <h2 className="px-2 py-1 font-semibold text-muted-foreground">Lịch sử NexEdu AI</h2>
      {history.error && (
        <div role="alert" className="mx-2 mb-1 flex items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px] text-foreground">
          <span>Chưa thể làm mới danh sách. Đang hiển thị dữ liệu gần nhất.</span>
          <Button type="button" size="sm" variant="link" className="h-auto px-0 text-[11px]" onClick={() => void history.refreshLoadedPages()}>
            Thử lại
          </Button>
        </div>
      )}
      {history.loading && <p role="status" className="px-2 py-1 text-muted-foreground">Đang tải lịch sử…</p>}
      {!history.loading && !items.length && <p className="px-2 py-1 text-muted-foreground">Chưa có hội thoại nào.</p>}
      <ul className="min-w-0 space-y-1">
        {items.map((item) => {
          const href = unifiedHistoryHref(item);
          if (!href) return null;
          const conversation = details.get(item.id);
          const active = item.id === currentConversationId;
          const title = conversation?.title || item.title || historyLabels[item.kind];
          const timestamp = conversation?.lastActivity ?? item.activityAt ?? item.createdAt;
          const activity = item.activity;
          const activityState = activity?.state ?? 'UNKNOWN';
          const processing = activityState === 'QUEUED' || activityState === 'RUNNING';
          const activityLabel = activityState === 'RUNNING' ? 'Đang xử lý'
            : activityState === 'QUEUED' ? 'Đang chờ xử lý'
              : activityState === 'UNKNOWN' ? 'Chưa rõ trạng thái xử lý' : '';
          return (
            <li key={item.id} data-activity-state={activityState} className={cn('relative flex w-full min-w-0 items-center gap-1 rounded-xl border border-transparent px-2.5 py-1.5 hover:bg-muted/60', active && 'border-primary/20 bg-primary/10 text-primary', processing && 'research-session-running')}>
              <Link href={href} title={title} aria-current={active ? 'page' : undefined} aria-label={`${title}${activityLabel ? `. ${history.error ? 'Trạng thái lần cuối: ' : ''}${activityLabel}` : ''}`} className="flex min-w-0 flex-1 items-start gap-2 py-1.5"
                aria-description={history.error && activityState === 'IDLE'
                  ? 'Tr\u1ea1ng th\u00e1i l\u1ea7n cu\u1ed1i: Kh\u00f4ng c\u00f3 t\u00e1c v\u1ee5 \u0111ang x\u1eed l\u00fd'
                  : undefined}
                onClick={(event) => followLink(event, () => onOpen(item, href))}>
                <ChatIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block line-clamp-2 break-words font-medium">{title}</span>
                  <time dateTime={timestamp} className="text-[11px] text-muted-foreground">
                    {formatWorkspaceHistoryTimestamp(timestamp)}
                  </time>
                  {history.error && activityState === 'IDLE' && (
                    <span className="block text-[10px] text-muted-foreground">Trạng thái lần cuối: Không có tác vụ đang xử lý</span>
                  )}
                  {activityLabel && <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    {processing && <Loader2 className="size-3 motion-safe:animate-spin" aria-hidden="true" />}
                    {history.error ? 'Trạng thái lần cuối: ' : ''}{activityLabel}
                  </span>}
                </span>
              </Link>
              {item.kind === 'CONVERSATION' && (
                <Button type="button" size="icon-sm" variant="ghost" className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Xóa ${title}`} disabled={!canDelete} onClick={() => onDelete(item.id)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {history.nextCursor && <Button type="button" size="sm" variant="ghost" className="w-full" disabled={history.loading}
        onClick={() => void history.loadPage(history.nextCursor!)}>Xem thêm lịch sử</Button>}
    </section>
  );
}

const archiveStatusLabels: Record<AiUnifiedHistoryRefV1['status'], string> = {
  ACTIVE: 'Đang hoạt động',
  QUEUED: 'Đang chờ xử lý',
  RUNNING: 'Đang xử lý',
  COMPLETED: 'Đã hoàn tất',
  FAILED: 'Không thể xử lý',
  CANCELLED: 'Đã dừng',
  UNKNOWN: 'Chưa xác định',
  STALE: 'Cần kiểm tra lại',
  EXPIRED: 'Đã hết hạn',
  AVAILABLE: 'Sẵn sàng',
  REVOKED: 'Đã thu hồi',
  DELETED: 'Đã xóa',
};

type HistoryProjection = ReturnType<typeof useUnifiedWorkspaceHistory>;

function UnifiedWorkspaceArchiveSection({ title, emptyText, history, onOpen, includeItem }: {
  title: string;
  emptyText: string;
  history: HistoryProjection;
  onOpen: (href: string) => void;
  includeItem?: (item: AiUnifiedHistoryRefV1) => boolean;
}) {
  const items = selectUnifiedWorkspaceArchiveItems(history.items).filter((item) => includeItem?.(item) ?? true);
  return (
    <section aria-label={title} className="space-y-2 border-t border-border/50 pt-3">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      {history.error && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-xs">
          <span>Chưa thể làm mới danh sách; đang giữ dữ liệu gần nhất.</span>
          <Button type="button" size="sm" variant="link" className="h-auto px-0 text-xs" onClick={() => void history.refreshLoadedPages()}>
            Thử lại
          </Button>
        </div>
      )}
      {history.loading && <p role="status" className="text-xs text-muted-foreground">Đang tải…</p>}
      {!history.loading && !history.error && !items.length && <p className="text-xs text-muted-foreground">{emptyText}</p>}
      <ul className="space-y-1.5">
        {items.map((item) => {
          const href = unifiedHistoryHref(item);
          if (!href) return null;
          const titleText = item.title || historyLabels[item.kind];
          const Icon = unifiedWorkspaceActions[unifiedWorkspaceActionForTask(item.kind)].Icon;
          return (
            <li key={`${item.kind}:${item.id}`} className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 px-2.5 py-2">
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <Link href={href} className="min-w-0 flex-1" onClick={(event) => followLink(event, () => onOpen(href))}>
                <span className="block truncate font-medium">{titleText}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {historyLabels[item.kind]} · {archiveStatusLabels[item.status]} · {new Date(item.activityAt ?? item.createdAt).toLocaleDateString('vi-VN')}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {history.nextCursor && (
        <Button type="button" size="sm" variant="ghost" className="w-full" disabled={history.loading}
          onClick={() => void history.loadPage(history.nextCursor!)}>
          Xem thêm
        </Button>
      )}
    </section>
  );
}

export function UnifiedWorkspaceTaskList({ actorId, onOpen }: { actorId: string; onOpen: (href: string) => void }) {
  const tasks = useUnifiedProjection('tasks', actorId, aiUnifiedTaskPageV1Schema);
  const sessions = useUnifiedProjection('history', actorId, aiUnifiedHistoryPageV1Schema, undefined, 'STUDY_SESSION');
  const activeSessions = selectActiveStudySessions(sessions.items);
  const activeSessionIds = new Set(activeSessions.map((session) => session.id));
  const visibleTasks = selectWorkspaceTaskItems(tasks.items, activeSessionIds);
  const artifacts = useUnifiedProjection('history', actorId, aiUnifiedHistoryPageV1Schema, undefined, 'ARTIFACT');
  const legacyOperatorArchives = useUnifiedProjection('history', actorId, aiUnifiedHistoryPageV1Schema, undefined, 'LEGACY_OPERATOR');
  return (
    <section aria-label="Tác vụ NexEdu AI" className="space-y-2">
      <h3 className="text-xs font-semibold text-muted-foreground">Tác vụ NexEdu AI</h3>
      {tasks.loading && <p role="status" className="text-xs text-muted-foreground">Đang tải tác vụ…</p>}
      {tasks.error && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
          <span>Không thể làm mới danh sách tác vụ.</span>
          <Button type="button" size="sm" variant="link" className="h-auto px-0 text-xs text-destructive" onClick={() => void tasks.loadPage()}>
            Thử lại
          </Button>
        </div>
      )}
      {!tasks.loading && !tasks.error && !sessions.loading && !visibleTasks.length && !activeSessions.length && <p className="text-xs text-muted-foreground">Chưa có tác vụ nào.</p>}
      {!!activeSessions.length && (
        <section aria-label="Đang ôn tập" className="space-y-2 border-t border-border/50 pt-3">
          <h3 className="text-xs font-semibold text-muted-foreground">Đang ôn</h3>
          <ul className="space-y-1.5">
            {activeSessions.map((session) => {
              const href = unifiedHistoryHref(session);
              if (!href) return null;
              const title = session.title || 'Phiên ôn tập';
              const Icon = unifiedWorkspaceActions.study.Icon;
              return (
                <li key={session.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 break-words font-medium" title={title}>{title}</p>
                      <p className="text-xs text-muted-foreground">Đang ôn tập</p>
                    </div>
                  </div>
                  <Button asChild size="sm" variant="outline" className="h-9 text-xs">
                    <Link href={href} onClick={(event) => followLink(event, () => onOpen(href))}>Tiếp tục ôn tập</Link>
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <ul className="space-y-2">
        {visibleTasks.map((task) => {
          const href = unifiedTaskHref(task);
          const action = unifiedWorkspaceActions[unifiedWorkspaceActionForTask(task.kind)];
          const Icon = action.Icon;
          const taskTitle = task.title || action.label;
          const actionLabel = task.artifactId
            ? 'Xem kết quả'
            : task.kind === 'STUDY_SESSION'
              ? 'Mở phiên ôn'
              : task.kind === 'ROADMAP_WORKFLOW'
                ? 'Mở yêu cầu'
                : 'Mở tác vụ';
          return (
            <li key={`${task.kind}:${task.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-muted-foreground">{action.label}</p>
                  <p className="truncate font-medium">{taskTitle}</p>
                {task.goalSummary && <p className="truncate text-[11px] text-muted-foreground">{task.goalSummary}</p>}
                  <p className="text-xs text-muted-foreground">{unifiedTaskStatusText[task.status]}</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={href} onClick={(event) => followLink(event, () => onOpen(href))}>
                  {actionLabel}
                </Link>
              </Button>
            </li>
          );
        })}
      </ul>
      {tasks.nextCursor && <Button type="button" size="sm" variant="ghost" disabled={tasks.loading}
        onClick={() => void tasks.loadPage(tasks.nextCursor!)}>Xem thêm tác vụ</Button>}
      <Button type="button" size="sm" variant="ghost" disabled={tasks.loading} onClick={() => void tasks.loadPage()}>Tải lại tác vụ</Button>
      <UnifiedWorkspaceArchiveSection
        title="Lịch sử phiên ôn tập"
        emptyText="Chưa có phiên ôn tập nào."
        history={sessions}
        onOpen={onOpen}
        includeItem={(item) => item.kind === 'STUDY_SESSION' && item.status !== 'ACTIVE'}
      />
      <UnifiedWorkspaceArchiveSection
        title="Kết quả phân tích trước đây"
        emptyText="Chưa có kết quả phân tích nào."
        history={artifacts}
        onOpen={onOpen}
      />
      <UnifiedWorkspaceArchiveSection
        title="Yêu cầu lộ trình cũ không gắn với hội thoại"
        emptyText="Chưa có yêu cầu lộ trình độc lập nào."
        history={legacyOperatorArchives}
        onOpen={onOpen}
        includeItem={(item) => item.kind === 'LEGACY_OPERATOR' && item.openTarget?.kind === 'LEGACY_OPERATOR_ARCHIVE'}
      />
    </section>
  );
}
