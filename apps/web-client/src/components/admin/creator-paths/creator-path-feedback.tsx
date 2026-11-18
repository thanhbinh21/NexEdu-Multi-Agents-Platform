'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  CreatorLearningPathAdminListItemDto,
  CreatorPathFeedbackThreadDto,
} from '@lms/types';
import {
  createAdminCreatorPathFeedbackThread,
  replyAdminCreatorPathFeedbackThread,
  resolveAdminCreatorPathFeedbackThread,
} from '@/app/actions/admin/creator-paths';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';

interface CreatorPathFeedbackProps {
  path: CreatorLearningPathAdminListItemDto & { publicSnapshot: import('@lms/types').CreatorLearningPathDocument | null };
  threads: CreatorPathFeedbackThreadDto[];
  selectedThreadId?: string | null;
  onThreadChange: (thread: CreatorPathFeedbackThreadDto) => void;
  onReload: () => void;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa ghi nhận';
  return date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short' });
}

function threadStatusLabel(status: CreatorPathFeedbackThreadDto['status']): string {
  if (status === 'WAITING_CREATOR') return 'Chờ Creator phản hồi';
  if (status === 'WAITING_ADMIN') return 'Chờ Admin xử lý';
  return 'Đã xử lý';
}

function threadStatusBadge(status: CreatorPathFeedbackThreadDto['status']): 'PENDING' | 'IN_PROGRESS' | 'RESOLVED' {
  if (status === 'WAITING_CREATOR') return 'PENDING';
  if (status === 'WAITING_ADMIN') return 'IN_PROGRESS';
  return 'RESOLVED';
}

function createCommandId(key: string, commands: Map<string, string>): string {
  const commandId = commands.get(key);
  if (commandId) return commandId;
  const next = crypto.randomUUID();
  commands.set(key, next);
  return next;
}

export function CreatorPathFeedback({ path, threads, selectedThreadId, onThreadChange, onReload }: CreatorPathFeedbackProps) {
  const [subject, setSubject] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const commands = useRef(new Map<string, string>());
  const threadRefs = useRef(new Map<string, HTMLElement>());

  async function createThread(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextSubject = subject.trim();
    const nextMessage = initialMessage.trim();
    if (nextSubject.length < 3 || nextSubject.length > 120) {
      setError('Tiêu đề góp ý cần có từ 3 đến 120 ký tự.');
      return;
    }
    if (nextMessage.length < 1 || nextMessage.length > 4000) {
      setError('Nội dung góp ý cần có từ 1 đến 4.000 ký tự.');
      return;
    }
    if (path.publicRevision === null) {
      setError('Lộ trình chưa có bản xuất bản để gắn góp ý. Hãy tải lại trang.');
      return;
    }

    const key = `create:${path.id}:${path.publicRevision}:${nextSubject}:${nextMessage}`;
    setPending('create');
    setError(null);
    try {
      const result = await createAdminCreatorPathFeedbackThread(path.id, {
        commandId: createCommandId(key, commands.current),
        expectedPublicRevision: path.publicRevision,
        subject: nextSubject,
        message: nextMessage,
      });
      if (!result.success || !result.data) {
        setError(result.code === 409
          ? 'Bản xuất bản vừa thay đổi. Tải lại lộ trình rồi gửi góp ý trên phiên bản hiện hành.'
          : result.message || 'Chưa gửi được góp ý. Nội dung vẫn được giữ để bạn thử lại.');
        return;
      }
      commands.current.delete(key);
      setSubject('');
      setInitialMessage('');
      onThreadChange(result.data);
      toast('success', 'Đã gửi góp ý riêng', 'Creator sẽ thấy góp ý trong không gian làm việc của họ.');
    } catch {
      setError('Chưa gửi được góp ý. Nội dung vẫn được giữ để bạn thử lại.');
    } finally {
      setPending(null);
    }
  }

  async function replyToThread(thread: CreatorPathFeedbackThreadDto) {
    const message = (replies[thread.id] ?? '').trim();
    if (!message || message.length > 4000) {
      setError('Nội dung phản hồi cần có từ 1 đến 4.000 ký tự.');
      return;
    }
    const key = `reply:${thread.id}:${message}`;
    setPending(thread.id);
    setError(null);
    try {
      const result = await replyAdminCreatorPathFeedbackThread(thread.id, {
        commandId: createCommandId(key, commands.current),
        message,
      });
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa gửi được phản hồi. Nội dung vẫn được giữ để bạn thử lại.');
        return;
      }
      commands.current.delete(key);
      setReplies((current) => ({ ...current, [thread.id]: '' }));
      onThreadChange(result.data);
      toast('success', 'Đã gửi phản hồi riêng');
    } catch {
      setError('Chưa gửi được phản hồi. Nội dung vẫn được giữ để bạn thử lại.');
    } finally {
      setPending(null);
    }
  }

  async function resolveThread(thread: CreatorPathFeedbackThreadDto) {
    const key = `resolve:${thread.id}`;
    setPending(thread.id);
    setError(null);
    try {
      const result = await resolveAdminCreatorPathFeedbackThread(thread.id, {
        commandId: createCommandId(key, commands.current),
      });
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa đánh dấu được trao đổi đã xử lý. Hãy tải lại rồi thử tiếp.');
        return;
      }
      commands.current.delete(key);
      onThreadChange(result.data);
      toast('success', 'Đã đánh dấu trao đổi là đã xử lý');
    } catch {
      setError('Chưa đánh dấu được trao đổi đã xử lý. Hãy tải lại rồi thử tiếp.');
    } finally {
      setPending(null);
    }
  }

  const orderedThreads = [...threads].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const selectedThread = threads.find((thread) => thread.id === selectedThreadId);

  useEffect(() => {
    if (!selectedThreadId) return;
    threadRefs.current.get(selectedThreadId)?.scrollIntoView({ block: 'center' });
  }, [selectedThread, selectedThreadId]);

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-2xl border-border/70 bg-card/80">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold">Góp ý riêng với Creator</CardTitle>
          <p className="text-sm leading-6 text-muted-foreground">Trao đổi chỉ hiển thị với Admin và Creator sở hữu lộ trình. Góp ý mới được ghim vào bản xuất bản hiện tại.</p>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <StatusMessage type="error" message={error} />
              <Button type="button" variant="outline" size="sm" onClick={onReload}>Tải lại lộ trình</Button>
            </div>
          )}
          {path.publicRevision === null ? (
            <p className="rounded-xl border border-border/70 bg-muted/30 p-3 text-sm text-muted-foreground">Chưa có bản xuất bản để tạo góp ý mới. Các trao đổi trước đây vẫn được giữ bên dưới.</p>
          ) : (
            <form onSubmit={(event) => void createThread(event)} className="grid gap-3">
              <div className="grid gap-1.5">
                <label htmlFor="creator-path-feedback-subject" className="text-sm font-semibold text-foreground">Tiêu đề góp ý</label>
                <Input
                  id="creator-path-feedback-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={120}
                  minLength={3}
                  required
                  disabled={pending !== null}
                  placeholder="Ví dụ: Cập nhật thứ tự nội dung"
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="creator-path-feedback-message" className="text-sm font-semibold text-foreground">Nội dung góp ý</label>
                <Textarea
                  id="creator-path-feedback-message"
                  value={initialMessage}
                  onChange={(event) => setInitialMessage(event.target.value)}
                  maxLength={4000}
                  required
                  disabled={pending !== null}
                  rows={4}
                  placeholder="Mô tả điểm cần rà soát và gợi ý bước tiếp theo."
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">Gắn với bản xuất bản v{path.publicRevision}.</p>
                <Button type="submit" loading={pending === 'create'} disabled={pending !== null}>
                  Gửi góp ý
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="creator-path-feedback-list-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="creator-path-feedback-list-heading" className="text-base font-bold text-foreground">Trao đổi trước đây</h3>
          <span className="text-sm text-muted-foreground">{threads.length} trao đổi</span>
        </div>
        {selectedThreadId && !selectedThread && (
          <p role="status" className="rounded-xl border border-info/20 bg-info/10 p-3 text-sm text-info">
            Không tìm thấy trao đổi được yêu cầu; đang hiển thị tất cả trao đổi của lộ trình.
          </p>
        )}
        {orderedThreads.length === 0 ? (
          <EmptyState title="Chưa có trao đổi riêng" description="Tạo góp ý mới để trao đổi với Creator về bản xuất bản của lộ trình." compact />
        ) : (
          <div className="flex flex-col gap-3">
            {orderedThreads.map((thread) => (
              <Card
                key={thread.id}
                id={`creator-path-thread-${thread.id}`}
                ref={(element) => {
                  if (element) threadRefs.current.set(thread.id, element);
                  else threadRefs.current.delete(thread.id);
                }}
                className={`scroll-mt-6 rounded-2xl border-border/70 bg-card/80 ${selectedThread?.id === thread.id ? 'ring-2 ring-primary/30' : ''}`}
              >
                <CardHeader className="gap-2 border-b border-border/60 pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="break-words text-base font-bold">{thread.subject}</CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">Bản xuất bản v{thread.publicRevision} · Tạo {formatDate(thread.createdAt)}</p>
                    </div>
                    <StatusBadge status={threadStatusBadge(thread.status)} customLabel={threadStatusLabel(thread.status)} size="sm" />
                  </div>
                  {thread.reportState === 'UPDATED' && <p className="text-xs font-medium text-primary">Creator đã báo cập nhật bản xuất bản.</p>}
                </CardHeader>
                <CardContent className="flex flex-col gap-3 pt-4">
                  {thread.messages.map((message) => (
                    <article key={message.id} className="rounded-xl border border-border/60 bg-background/70 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground">{message.authorRole === 'ADMIN' ? 'Admin' : 'Creator'}</p>
                        <time className="text-xs text-muted-foreground" dateTime={message.createdAt}>{formatDate(message.createdAt)}</time>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{message.message}</p>
                      {message.reportUpdated && (
                        <p className="mt-2 text-xs font-medium text-primary">
                          Creator báo đã cập nhật{message.updatedPublicRevision ? ` ở bản v${message.updatedPublicRevision}` : ''}.
                        </p>
                      )}
                    </article>
                  ))}

                  {thread.status !== 'RESOLVED' && (
                    <div className="grid gap-2 border-t border-border/60 pt-3">
                      <label htmlFor={`creator-path-feedback-reply-${thread.id}`} className="text-sm font-semibold text-foreground">Phản hồi</label>
                      <Textarea
                        id={`creator-path-feedback-reply-${thread.id}`}
                        value={replies[thread.id] ?? ''}
                        onChange={(event) => setReplies((current) => ({ ...current, [thread.id]: event.target.value }))}
                        maxLength={4000}
                        rows={3}
                        disabled={pending !== null}
                        placeholder="Viết phản hồi riêng cho Creator."
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="outline" disabled={pending !== null} onClick={() => void resolveThread(thread)}>
                          Đánh dấu đã xử lý
                        </Button>
                        <Button type="button" loading={pending === thread.id} disabled={pending !== null} onClick={() => void replyToThread(thread)}>
                          Phản hồi
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
