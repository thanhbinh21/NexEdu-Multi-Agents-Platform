'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { MessageSquare, Trash2 } from 'lucide-react';
import {
  aiUnifiedHistoryPageV1Schema,
  aiUnifiedTaskPageV1Schema,
  type AiUnifiedHistoryRefV1,
  type CompanionConversationSummary,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { personalApi } from '../personal-client';
import { unifiedHistoryHref, unifiedTaskHref } from './agent-workspace-state';
import { unifiedTaskStatusText } from './unified-workspace-focus';

function useUnifiedProjection<T extends { kind: string; id: string }>(
  path: 'history' | 'tasks',
  actorId: string | null,
  schema: {
    safeParse: (data: unknown) => { success: false } | { success: true; data: { items: T[]; nextCursor: string | null } };
  },
  refreshKey?: string,
) {
  const read = useRef<AbortController | null>(null);
  const [state, setState] = useState({ items: [] as T[], nextCursor: null as string | null, loading: true, error: false });
  const loadPage = useCallback(async (cursor?: string) => {
    if (!actorId) return;
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setState((previous) => ({ ...previous, loading: true, error: false }));
    const query = new URLSearchParams({ limit: '25' });
    if (cursor) query.set('cursor', cursor);
    const result = await personalApi<unknown>(`/api/learning-companion/${path}?${query}`, { method: 'GET', signal: controller.signal }, actorId);
    if (controller.signal.aborted) return;
    const parsed = result.success ? schema.safeParse(result.data) : null;
    if (!parsed?.success) {
      setState({ items: [], nextCursor: null, loading: false, error: true });
      return;
    }
    setState((previous) => {
      const page = new Map((cursor ? previous.items : []).map((item) => [`${item.kind}:${item.id}`, item]));
      for (const item of parsed.data.items) page.set(`${item.kind}:${item.id}`, item);
      return {
        items: [...page.values()],
        nextCursor: parsed.data.nextCursor === cursor ? null : parsed.data.nextCursor,
        loading: false,
        error: false,
      };
    });
  }, [actorId, path, schema]);

  useEffect(() => {
    if (!actorId) return;
    const reload = () => void loadPage();
    reload();
    window.addEventListener('focus', reload);
    window.addEventListener('online', reload);
    return () => {
      read.current?.abort();
      window.removeEventListener('focus', reload);
      window.removeEventListener('online', reload);
    };
  }, [actorId, loadPage, refreshKey]);

  return { ...state, loadPage };
}

export function useUnifiedWorkspaceHistory(actorId: string | null, refreshKey: string) {
  return useUnifiedProjection('history', actorId, aiUnifiedHistoryPageV1Schema, refreshKey);
}

const historyLabels: Record<AiUnifiedHistoryRefV1['kind'], string> = {
  CONVERSATION: 'Hội thoại',
  LEGACY_OPERATOR: 'Yêu cầu lộ trình',
  LEGACY_RESEARCH: 'Nghiên cứu công nghệ',
  STUDY_SESSION: 'Phiên ôn tập',
  ARTIFACT: 'Kết quả học tập',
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
  return (
    <section aria-label="Lịch sử NexEdu AI">
      <h2 className="px-2 py-1 font-semibold text-muted-foreground">Lịch sử NexEdu AI</h2>
      {history.loading && <p role="status" className="px-2 py-1 text-muted-foreground">Đang tải lịch sử…</p>}
      {!history.loading && !history.items.length && <p className="px-2 py-1 text-muted-foreground">Chưa có hoạt động nào.</p>}
      <ul className="space-y-1">
        {history.items.map((item) => {
          const href = unifiedHistoryHref(item);
          if (!href) return null;
          const conversation = item.kind === 'CONVERSATION' ? details.get(item.id) : undefined;
          const active = item.kind === 'CONVERSATION' && item.id === currentConversationId;
          const title = conversation?.title || historyLabels[item.kind];
          return (
            <li key={`${item.kind}:${item.id}`} className={cn('flex items-center gap-1 rounded-xl px-2.5 py-1.5 hover:bg-muted/60', active && 'bg-primary/10 text-primary')}>
              <Link href={href} aria-current={active ? 'page' : undefined} className="flex min-w-0 flex-1 items-start gap-2 py-1.5"
                onClick={(event) => followLink(event, () => onOpen(item, href))}>
                <MessageSquare className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{title}</span>
                  <time dateTime={conversation?.lastActivity ?? item.createdAt} className="text-[11px] text-muted-foreground">
                    {new Date(conversation?.lastActivity ?? item.createdAt).toLocaleDateString('vi-VN')}
                  </time>
                </span>
              </Link>
              {item.kind === 'CONVERSATION' && (
                <Button type="button" size="icon-sm" variant="ghost" aria-label={`Xóa ${title}`} disabled={!canDelete} onClick={() => onDelete(item.id)}>
                  <Trash2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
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

export function UnifiedWorkspaceTaskList({ actorId, onOpen }: { actorId: string; onOpen: (href: string) => void }) {
  const tasks = useUnifiedProjection('tasks', actorId, aiUnifiedTaskPageV1Schema);
  return (
    <section aria-label="Tác vụ NexEdu AI" className="space-y-2">
      <h3 className="text-xs font-semibold text-muted-foreground">Tác vụ NexEdu AI</h3>
      {tasks.loading && <p role="status" className="text-xs text-muted-foreground">Đang tải tác vụ…</p>}
      {tasks.error && <p role="alert" className="text-xs text-destructive">Không thể tải danh sách tác vụ.</p>}
      {!tasks.loading && !tasks.error && !tasks.items.length && <p className="text-xs text-muted-foreground">Chưa có tác vụ nào.</p>}
      <ul className="space-y-2">
        {tasks.items.map((task) => {
          const href = unifiedTaskHref(task);
          return (
            <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs">
              <div>
                <p className="font-semibold">{task.kind === 'STUDY_COACH' ? 'Ôn tập' : 'Phân tích kiến thức'}</p>
                <p className="text-muted-foreground">{unifiedTaskStatusText[task.status]}</p>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={href} onClick={(event) => followLink(event, () => onOpen(href))}>
                  {task.artifactId ? 'Xem kết quả' : 'Mở tác vụ'}
                </Link>
              </Button>
            </li>
          );
        })}
      </ul>
      {tasks.nextCursor && <Button type="button" size="sm" variant="ghost" disabled={tasks.loading}
        onClick={() => void tasks.loadPage(tasks.nextCursor!)}>Xem thêm tác vụ</Button>}
      <Button type="button" size="sm" variant="ghost" disabled={tasks.loading} onClick={() => void tasks.loadPage()}>Tải lại tác vụ</Button>
    </section>
  );
}
