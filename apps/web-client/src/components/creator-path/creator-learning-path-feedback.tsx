'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquareText, RefreshCw, Send } from 'lucide-react';
import type { CreatorPathFeedbackReplyInput, CreatorPathFeedbackThreadDto } from '@lms/types';
import {
  listCreatorLearningPathFeedbackThreadsAction,
  replyCreatorLearningPathFeedbackThreadAction,
} from '@/app/actions/creator-learning-path';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { Textarea } from '@/components/ui/textarea';

const FEEDBACK_STATUS: Record<CreatorPathFeedbackThreadDto['status'], { badge: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED'; label: string }> = {
  WAITING_CREATOR: { badge: 'PENDING', label: 'Cần phản hồi' },
  WAITING_ADMIN: { badge: 'IN_PROGRESS', label: 'Chờ Admin xem lại' },
  RESOLVED: { badge: 'RESOLVED', label: 'Đã kết thúc' },
};

type PendingReply = Pick<CreatorPathFeedbackReplyInput, 'commandId' | 'message' | 'reportUpdated' | 'updatedPublicRevision'>;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Chưa có thời gian' : date.toLocaleString('vi-VN');
}

export function CreatorLearningPathFeedback({
  pathId,
  publicRevision,
}: {
  pathId: string;
  publicRevision: number;
}) {
  const [threads, setThreads] = useState<CreatorPathFeedbackThreadDto[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [reportedUpdates, setReportedUpdates] = useState<Record<string, boolean>>({});
  const [pendingReplies, setPendingReplies] = useState<Record<string, PendingReply>>({});
  const [loading, setLoading] = useState(true);
  const [sendingThreadId, setSendingThreadId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const applyThreadResult = useCallback((result: Awaited<ReturnType<typeof listCreatorLearningPathFeedbackThreadsAction>>) => {
    if (!result.success || !result.data) {
      setError(safeCreatorActionError(result.code, 'Không tải được phản hồi riêng.'));
      return false;
    }
    const nextThreads = result.data;
    setError(null);
    setThreads(nextThreads);
    setSelectedThreadId((current) => current && nextThreads.some((thread) => thread.id === current) ? current : null);
    return true;
  }, []);

  const loadThreads = useCallback(async (showLoading = false) => {
    const version = ++requestVersion.current;
    if (showLoading) setLoading(true);
    try {
      const result = await listCreatorLearningPathFeedbackThreadsAction(pathId);
      if (version !== requestVersion.current) return false;
      return applyThreadResult(result);
    } catch {
      if (version === requestVersion.current) setError('Không thể kết nối để tải phản hồi riêng.');
      return false;
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [applyThreadResult, pathId]);

  useEffect(() => {
    let active = true;
    const version = ++requestVersion.current;
    void listCreatorLearningPathFeedbackThreadsAction(pathId)
      .then((result) => {
        if (active && version === requestVersion.current) applyThreadResult(result);
      })
      .catch(() => {
        if (active && version === requestVersion.current) setError('Không thể kết nối để tải phản hồi riêng.');
      })
      .finally(() => {
        if (active && version === requestVersion.current) setLoading(false);
      });
    return () => {
      active = false;
      if (version === requestVersion.current) requestVersion.current += 1;
    };
  }, [applyThreadResult, pathId]);

  const selectedThread = threads.find((thread) => thread.id === selectedThreadId) ?? threads[0] ?? null;
  const pendingReply = selectedThread ? pendingReplies[selectedThread.id] : undefined;
  const canReply = selectedThread !== null && selectedThread.status !== 'RESOLVED';
  const replyMessage = selectedThread ? drafts[selectedThread.id] ?? '' : '';
  const reportUpdated = selectedThread ? reportedUpdates[selectedThread.id] ?? false : false;

  async function sendReply() {
    if (!selectedThread || !canReply || sendingThreadId) return;
    const pending = pendingReplies[selectedThread.id] ?? {
      commandId: crypto.randomUUID(),
      message: replyMessage.trim(),
      ...(reportUpdated ? { reportUpdated: true, updatedPublicRevision: publicRevision } : {}),
    };
    if (pending.message.length < 1) {
      setError('Nhập nội dung phản hồi trước khi gửi.');
      return;
    }

    setPendingReplies((current) => ({ ...current, [selectedThread.id]: pending }));
    setSendingThreadId(selectedThread.id);
    setError(null);
    setNotice(null);
    try {
      const result = await replyCreatorLearningPathFeedbackThreadAction(pathId, selectedThread.id, {
        commandId: pending.commandId,
        message: pending.message,
        ...(pending.reportUpdated ? { reportUpdated: true } : {}),
        ...(pending.updatedPublicRevision !== undefined ? { updatedPublicRevision: pending.updatedPublicRevision } : {}),
      });
      if (!result.success || !result.data) {
        if (result.code >= 400 && result.code < 500 && result.code !== 429) {
          setPendingReplies((current) => {
            const next = { ...current };
            delete next[selectedThread.id];
            return next;
          });
        }
        setError(safeCreatorActionError(result.code, 'Chưa gửi được phản hồi. Nội dung đang nhập vẫn được giữ lại.'));
        if (result.code === 404 || result.code === 409) void loadThreads(true);
        return;
      }

      setThreads((current) => current.map((thread) => thread.id === result.data!.id ? result.data! : thread));
      setPendingReplies((current) => {
        const next = { ...current };
        delete next[selectedThread.id];
        return next;
      });
      setDrafts((current) => ({ ...current, [selectedThread.id]: '' }));
      setReportedUpdates((current) => ({ ...current, [selectedThread.id]: false }));
      window.dispatchEvent(new Event('creator:work-updated'));
      setNotice('Đã gửi phản hồi. Admin sẽ xem lại tại đây.');
      await loadThreads(false);
    } catch {
      setError('Không thể kết nối để gửi phản hồi. Nội dung đang nhập vẫn được giữ lại; hãy thử gửi lại.');
    } finally {
      setSendingThreadId(null);
    }
  }

  return (
    <Card className="border-white/70 bg-white/65 shadow-sm">
      <CardHeader className="gap-2">
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageSquareText className="size-5 text-primary" aria-hidden="true" />
          Phản hồi riêng với Admin
        </CardTitle>
        <p className="text-sm text-muted-foreground">Trao đổi này chỉ Creator của lộ trình và Admin có thể xem.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
        {notice && <p role="status" aria-live="polite" className="rounded-lg border border-emerald-700/20 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}

        {loading ? (
          <LoadingState compact title="Đang tải phản hồi riêng…" />
        ) : threads.length === 0 ? (
          <EmptyState compact icon={MessageSquareText} title="Chưa có phản hồi riêng" description="Phản hồi từ Admin sẽ xuất hiện tại đây." />
        ) : (
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(13rem,0.75fr)_minmax(0,1.5fr)]">
            <div role="group" aria-label="Các trao đổi riêng" className="min-w-0 divide-y rounded-xl border border-border/70 bg-white/55">
              {threads.map((thread) => {
                const status = FEEDBACK_STATUS[thread.status];
                const isSelected = selectedThread?.id === thread.id;
                return (
                  <Button
                    key={thread.id}
                    type="button"
                    variant="ghost"
                    aria-pressed={isSelected}
                    aria-label={`Mở phản hồi: ${thread.subject}`}
                    disabled={sendingThreadId !== null}
                    onClick={() => { setSelectedThreadId(thread.id); setError(null); setNotice(null); }}
                    className={`h-auto w-full min-w-0 flex-col items-start justify-start rounded-none px-3 py-3 text-left whitespace-normal text-foreground hover:text-foreground ${isSelected ? 'bg-primary/10' : 'hover:bg-muted/60'}`}
                  >
                    <span className="block break-words text-sm font-semibold text-foreground">{thread.subject}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge size="sm" status={status.badge} customLabel={status.label} />
                      <span className="text-xs text-muted-foreground">Bản công khai v{thread.publicRevision}</span>
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">{thread.reportState === 'UPDATED' ? 'Đã báo cập nhật' : 'Chưa báo cập nhật'}</span>
                  </Button>
                );
              })}
            </div>

            {selectedThread && (
              <section aria-labelledby="creator-path-feedback-thread-title" className="min-w-0 space-y-4">
                <header className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
                  <div className="min-w-0">
                    <h3 id="creator-path-feedback-thread-title" className="break-words text-base font-semibold">{selectedThread.subject}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Bản công khai v{selectedThread.publicRevision} · {formatDate(selectedThread.createdAt)}</p>
                  </div>
                  <StatusBadge size="sm" status={FEEDBACK_STATUS[selectedThread.status].badge} customLabel={FEEDBACK_STATUS[selectedThread.status].label} />
                </header>

                <ol aria-label="Lịch sử trao đổi" className="space-y-3">
                  {selectedThread.messages.map((message) => (
                    <li key={message.id} className={`min-w-0 rounded-xl border p-3.5 ${message.authorRole === 'CREATOR' ? 'border-primary/20 bg-primary/5' : 'border-white/70 bg-white/80'}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                        <span>{message.authorRole === 'ADMIN' ? 'Admin' : 'Bạn'}</span>
                        <time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{message.message}</p>
                      {message.reportUpdated && <p className="mt-2 text-xs font-medium text-emerald-800">Creator đã báo nội dung được cập nhật{message.updatedPublicRevision !== null ? ` · bản công khai v${message.updatedPublicRevision}` : ''}</p>}
                    </li>
                  ))}
                </ol>

                {selectedThread.messages.length === 0 && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Admin chưa gửi nội dung trao đổi.</p>}

                {selectedThread.status === 'WAITING_ADMIN' && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">Đã gửi phản hồi. Chờ Admin xem lại; bạn vẫn có thể bổ sung thông tin.</p>}
                {selectedThread.status === 'RESOLVED' && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Admin đã kết thúc trao đổi này. Lịch sử vẫn được giữ để bạn xem lại.</p>}

                {canReply && (
                  <form className="space-y-3 border-t border-border/70 pt-4" onSubmit={(event) => { event.preventDefault(); void sendReply(); }}>
                    {pendingReply && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Chưa xác nhận kết quả gửi. Thử lại cùng nội dung để tránh phản hồi trùng.</p>}
                    <label htmlFor="creator-path-feedback-reply" className="text-sm font-medium">Nội dung phản hồi</label>
                    <Textarea
                      id="creator-path-feedback-reply"
                      className="min-h-24"
                      maxLength={4000}
                      value={replyMessage}
                      disabled={Boolean(pendingReply) || sendingThreadId !== null}
                      onChange={(event) => setDrafts((current) => ({ ...current, [selectedThread.id]: event.target.value }))}
                      placeholder="Nhập nội dung phản hồi cho Admin"
                    />
                    <Checkbox
                      label="Đã cập nhật, chờ kiểm tra"
                      description="Chọn khi bạn đã xử lý nội dung được Admin nêu."
                      checked={reportUpdated}
                      disabled={Boolean(pendingReply) || sendingThreadId !== null}
                      onChange={(event) => setReportedUpdates((current) => ({ ...current, [selectedThread.id]: event.target.checked }))}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <Button type="submit" disabled={sendingThreadId !== null || (!pendingReply && replyMessage.trim().length < 2)}>
                        <Send className="mr-2 size-4" aria-hidden="true" />
                        {sendingThreadId === selectedThread.id ? 'Đang gửi…' : pendingReply ? 'Thử gửi lại' : 'Gửi phản hồi'}
                      </Button>
                      <span className="text-xs text-muted-foreground">Bạn có thể tiếp tục trao đổi cho tới khi Admin kết thúc.</span>
                    </div>
                  </form>
                )}
              </section>
            )}
          </div>
        )}

        {!loading && error && (
          <Button type="button" variant="outline" onClick={() => { setError(null); void loadThreads(true); }}>
            <RefreshCw className="mr-2 size-4" aria-hidden="true" />Tải lại phản hồi
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
