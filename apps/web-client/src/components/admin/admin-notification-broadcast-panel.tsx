'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, BellRing, ChevronLeft, ChevronRight, Loader2, RefreshCw, Send } from 'lucide-react';
import type { NotificationAudience, NotificationBroadcastDto } from '@lms/types';
import {
  createNotificationBroadcastAction,
  getAdminNotificationAudienceCountAction,
  getNotificationBroadcastsAction,
  retryNotificationBroadcastAction,
  sendDirectAdminNotificationAction,
} from '@/app/actions/admin';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';

const AUDIENCE_LABEL: Record<NotificationAudience, string> = {
  ALL_USERS: 'Toàn bộ người dùng',
  LEARNERS: 'Learner',
  CREATORS: 'Creator',
};

const STATUS_LABEL: Record<NotificationBroadcastDto['status'], string> = {
  QUEUED: 'Đang chờ',
  PROCESSING: 'Đang phát',
  COMPLETED: 'Hoàn tất',
  PARTIAL_FAILURE: 'Có người nhận chưa gửi được',
};

function formatDate(value: string) {
  return new Date(value).toLocaleString('vi-VN');
}

export function AdminNotificationBroadcastPanel() {
  const [audience, setAudience] = useState<NotificationAudience>('ALL_USERS');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [snapshotHash, setSnapshotHash] = useState<string>('');
  const [driftNotice, setDriftNotice] = useState<string | null>(null);
  const [countLoading, setCountLoading] = useState(true);
  const [countError, setCountError] = useState('');
  const [countRequest, setCountRequest] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [directUserId, setDirectUserId] = useState('');
  const [directChannel, setDirectChannel] = useState<'IN_APP' | 'EMAIL' | 'BOTH'>('BOTH');
  const [directTitle, setDirectTitle] = useState('');
  const [directBody, setDirectBody] = useState('');
  const [directSending, setDirectSending] = useState(false);
  const [directMsg, setDirectMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [pendingCommand, setPendingCommand] = useState<{ fingerprint: string; commandId: string } | null>(null);
  const sendingRef = useRef(false);
  const [history, setHistory] = useState<NotificationBroadcastDto[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setRecipientCount(null);
    setCountLoading(true);
    setCountError('');
    void getAdminNotificationAudienceCountAction(audience).then((result) => {
      if (!current) return;
      if (result.success && result.data) {
        setRecipientCount(result.data.recipientCount);
        setSnapshotHash(result.data.snapshotHash || '');
      } else {
        setCountError(result.message || 'Chưa thể xác định số người nhận. Hãy thử tải lại.');
      }
    }).catch(() => {
      if (current) setCountError('Chưa thể xác định số người nhận. Hãy thử tải lại.');
    }).finally(() => {
      if (current) setCountLoading(false);
    });
    return () => { current = false; };
  }, [audience, countRequest]);

  const loadHistory = useCallback(async (showLoading = false) => {
    if (showLoading) setHistoryLoading(true);
    try {
      const result = await getNotificationBroadcastsAction({ page: historyPage, limit: 10 });
      if (result.success && result.data) {
        setHistory(result.data.items);
        setHistoryTotalPages(result.data.pagination.totalPages);
        setHistoryError('');
      } else {
        setHistoryError(result.message || 'Chưa thể tải lịch sử phát. Hãy thử lại.');
      }
    } catch {
      setHistoryError('Chưa thể tải lịch sử phát. Hãy thử lại.');
    } finally {
      if (showLoading) setHistoryLoading(false);
    }
  }, [historyPage]);

  useEffect(() => {
    void loadHistory(true);
    const timer = setInterval(() => void loadHistory(), 8_000);
    return () => clearInterval(timer);
  }, [loadHistory]);

  const normalizedTitle = title.trim();
  const normalizedBody = body.trim();
  const fingerprint = JSON.stringify([audience, normalizedTitle, normalizedBody]);
  const canOpenConfirmation = Boolean(recipientCount && recipientCount > 0 && normalizedTitle && normalizedBody
    && normalizedTitle.length <= 120 && normalizedBody.length <= 5000 && !countLoading && !countError && !sending);

  async function sendBroadcast() {
    if (!canOpenConfirmation || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setMessage(null);
    const commandId = pendingCommand?.fingerprint === fingerprint
      ? pendingCommand.commandId
      : globalThis.crypto.randomUUID();
    setPendingCommand({ fingerprint, commandId });
    setDriftNotice(null);
    try {
      const result = await createNotificationBroadcastAction({
        commandId,
        audience,
        title: normalizedTitle,
        body: normalizedBody,
        ...(snapshotHash ? { expectedSnapshotHash: snapshotHash } : {}),
      });
      if (result.success && result.data) {
        setMessage({ kind: 'success', text: `Đợt phát đã được ghi nhận cho ${result.data.recipientCount.toLocaleString('vi-VN')} người dùng.` });
        setPendingCommand(null);
        setTitle('');
        setBody('');
        setHistoryPage(1);
        setConfirmOpen(false);
        await loadHistory();
      } else if (result.code === 409) {
        setConfirmOpen(false);
        setPendingCommand(null);
        setCountRequest((v) => v + 1);
        setDriftNotice('Danh sách người nhận vừa thay đổi so với snapshot ban đầu (409 AUDIENCE_DRIFT). Số lượng mới đã được cập nhật lại để bạn xác nhận trước khi phát.');
        setMessage({ kind: 'error', text: result.message || 'Số người nhận vừa thay đổi, vui lòng xem lại rồi xác nhận gửi lại.' });
      } else {
        setMessage({ kind: 'error', text: result.message || 'Chưa thể phát thông báo. Nội dung vẫn được giữ lại.' });
        if (result.code < 500 && result.code !== 409) setPendingCommand(null);
      }
    } catch {
      setMessage({ kind: 'error', text: 'Chưa xác minh được kết quả. Nội dung vẫn được giữ; hãy tải lịch sử trước khi thử lại.' });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function retryBroadcast(id: string) {
    if (retryingId) return;
    setRetryingId(id);
    setHistoryError('');
    try {
      const result = await retryNotificationBroadcastAction(id);
      if (result.success) await loadHistory();
      else setHistoryError(result.message || 'Chưa thể đưa phần lỗi vào hàng đợi thử lại.');
    } catch {
      setHistoryError('Chưa xác minh được kết quả thử lại. Hãy tải lại lịch sử trước khi tiếp tục.');
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="border-b border-white/50 pb-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><BellRing className="size-5" /></span>
          <div>
            <CardTitle className="text-base font-bold text-foreground">Phát thông báo</CardTitle>
            <CardDescription className="mt-1 text-xs text-muted-foreground">Gửi thông báo trong ứng dụng tới nhóm tài khoản đang hoạt động.</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 pt-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(220px,0.7fr)_1fr]">
              <label className="space-y-2 text-sm font-semibold text-foreground">
                <span>Nhóm người nhận</span>
                <SoftSelect
                  aria-label="Nhóm người nhận"
                  value={audience}
                  onValueChange={(value) => setAudience(value as NotificationAudience)}
                  size="sm"
                  options={Object.entries(AUDIENCE_LABEL).map(([value, label]) => ({ value, label }))}
                />
              </label>
              <div className="flex min-h-10 items-end">
                <div className="w-full rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-sm">
                  {countLoading ? <span className="inline-flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Đang xác định số người nhận…</span>
                    : countError ? <span role="alert" className="inline-flex items-center gap-2 text-destructive">{countError}<Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setCountRequest((value) => value + 1)}>Thử lại</Button></span>
                      : <><span className="font-bold text-foreground">{recipientCount?.toLocaleString('vi-VN') ?? 0}</span><span className="ml-1 text-muted-foreground">tài khoản phù hợp</span></>}
                </div>
              </div>
            </div>
            <label className="block space-y-2 text-sm font-semibold text-foreground">
              <span>Tiêu đề</span>
              <Input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Cập nhật lịch học cuối tuần" />
              <span className="block text-right text-xs font-normal text-muted-foreground">{title.length}/120</span>
            </label>
            <label className="block space-y-2 text-sm font-semibold text-foreground">
              <span>Nội dung</span>
              <Textarea value={body} maxLength={5000} onChange={(event) => setBody(event.target.value)} className="min-h-32 resize-y" placeholder="Nhập thông tin cần gửi đến người dùng…" />
              <span className="block text-right text-xs font-normal text-muted-foreground">{body.length}/5000</span>
            </label>
            {driftNotice && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">{driftNotice}</p>}
            {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-3 py-2 text-sm ${message.kind === 'error' ? 'border-destructive/30 bg-destructive/5 text-destructive' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{message.text}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => setConfirmOpen(true)} disabled={!canOpenConfirmation} className="gap-2 rounded-xl font-bold">
                <Send className="size-4" /> Xem trước và xác nhận
              </Button>
              {snapshotHash && <span className="font-mono text-[11px] text-muted-foreground">Snapshot: {snapshotHash.slice(0, 12)}…</span>}
            </div>

            <div className="mt-6 space-y-3 rounded-2xl border border-border/70 bg-background/60 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Gửi thông báo trực tiếp tới 1 tài khoản</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input value={directUserId} onChange={(e) => setDirectUserId(e.target.value)} placeholder="User ID người nhận..." />
                <SoftSelect
                  aria-label="Kênh gửi trực tiếp"
                  size="sm"
                  value={directChannel}
                  onValueChange={(v) => setDirectChannel(v as 'IN_APP' | 'EMAIL' | 'BOTH')}
                  options={[
                    { value: 'BOTH', label: 'In-App & Email' },
                    { value: 'EMAIL', label: 'Chỉ Email' },
                    { value: 'IN_APP', label: 'Chỉ In-App' },
                  ]}
                />
              </div>
              <Input value={directTitle} onChange={(e) => setDirectTitle(e.target.value)} placeholder="Tiêu đề thông báo cá nhân..." />
              <Textarea value={directBody} onChange={(e) => setDirectBody(e.target.value)} placeholder="Nội dung thông báo..." className="min-h-20" />
              {directMsg && <p className={`text-xs font-medium ${directMsg.kind === 'error' ? 'text-destructive' : 'text-emerald-700'}`}>{directMsg.text}</p>}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={directSending || !directUserId.trim() || !directTitle.trim() || !directBody.trim()}
                onClick={async () => {
                  setDirectSending(true);
                  setDirectMsg(null);
                  const res = await sendDirectAdminNotificationAction({
                    recipientUserId: directUserId.trim(),
                    title: directTitle.trim(),
                    body: directBody.trim(),
                    channel: directChannel,
                  });
                  setDirectSending(false);
                  if (!res.success) {
                    setDirectMsg({ kind: 'error', text: res.message || 'Không gửi được thông báo trực tiếp.' });
                  } else {
                    const outcome = res.data?.emailOutcome;
                    if (outcome === 'DELIVERY_FAILED') {
                      setDirectMsg({ kind: 'error', text: 'Đã lưu thông báo trong ứng dụng, nhưng gửi email thất bại.' });
                    } else if (outcome === 'DISABLED_BY_CONFIG') {
                      setDirectMsg({ kind: 'success', text: 'Đã gửi trong ứng dụng (gửi email đang tắt theo cấu hình hệ thống).' });
                    } else if (outcome === 'SENT') {
                      setDirectMsg({ kind: 'success', text: 'Đã gửi thành công (trong ứng dụng và email).' });
                    } else {
                      setDirectMsg({ kind: 'success', text: 'Đã gửi thông báo trong ứng dụng thành công.' });
                    }
                    setDirectTitle('');
                    setDirectBody('');
                  }
                }}
              >
                {directSending ? 'Đang gửi...' : 'Gửi cá nhân'}
              </Button>
            </div>
          </div>

          <aside className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/90 to-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Lịch sử phát gần đây</p>
            {historyError && <p role="alert" className="mt-3 rounded-lg bg-destructive/5 p-3 text-sm text-destructive">{historyError}</p>}
            {historyLoading ? <p className="mt-4 text-sm text-muted-foreground">Đang tải lịch sử…</p>
              : history.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Chưa có đợt phát nào.</p>
                : <div className="mt-4 space-y-3">
                  {history.map((item) => {
                    const progress = item.recipientCount > 0 ? Math.round((item.deliveredCount / item.recipientCount) * 100) : 0;
                    return (
                      <div key={item.id} className="rounded-xl border border-white bg-white/80 p-3 shadow-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-foreground">{item.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{AUDIENCE_LABEL[item.audience]} · {formatDate(item.createdAt)}</p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${item.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : item.status === 'PARTIAL_FAILURE' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>{STATUS_LABEL[item.status]}</span>
                        </div>
                        <div className="mt-3 flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`Tiến độ ${item.title}`} aria-valuemin={0} aria-valuemax={item.recipientCount} aria-valuenow={item.deliveredCount}>
                            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                          </div>
                          <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-foreground">{item.deliveredCount}/{item.recipientCount}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>Người phát: {item.createdByName || `Admin · ${item.createdBy.slice(0, 8)}`}</span>
                          <span>{item.pendingCount + item.processingCount > 0 ? `Còn ${item.pendingCount + item.processingCount} đang xử lý` : item.failedCount > 0 ? `${item.failedCount} chưa gửi được` : 'Đã gửi tới toàn bộ nhóm'}</span>
                        </div>
                        {item.failedCount > 0 && (
                          <Button variant="outline" size="sm" disabled={retryingId === item.id} onClick={() => void retryBroadcast(item.id)} className="mt-3 h-8 gap-1.5 rounded-lg text-xs">
                            <RefreshCw className={`size-3.5 ${retryingId === item.id ? 'animate-spin' : ''}`} />
                            {retryingId === item.id ? 'Đang thử lại…' : 'Thử lại phần lỗi'}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>}
            {!historyLoading && historyTotalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-sky-100 pt-3">
                <span className="text-xs text-muted-foreground">Trang {historyPage}/{historyTotalPages}</span>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" aria-label="Trang trước" disabled={historyPage <= 1} onClick={() => setHistoryPage((page) => Math.max(1, page - 1))} className="size-9"><ChevronLeft className="size-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label="Trang sau" disabled={historyPage >= historyTotalPages} onClick={() => setHistoryPage((page) => Math.min(historyTotalPages, page + 1))} className="size-9"><ChevronRight className="size-4" /></Button>
                </div>
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground"><AlertCircle className="mt-0.5 size-3.5 shrink-0" />Danh sách người nhận được chốt khi đợt phát được ghi nhận. Tài khoản tạo sau đó không nhận thông báo này.</p>
          </aside>
        </div>
      </CardContent>

      <Dialog open={confirmOpen} onOpenChange={(open) => !sending && setConfirmOpen(open)} aria-labelledby="broadcast-confirm-title" aria-describedby="broadcast-confirm-description">
        <DialogContent onClose={!sending ? () => setConfirmOpen(false) : undefined} className="max-w-xl">
          <DialogHeader>
            <DialogTitle id="broadcast-confirm-title">Xác nhận phát thông báo</DialogTitle>
            <DialogDescription id="broadcast-confirm-description">Kiểm tra nhóm nhận và nội dung trước khi ghi nhận đợt phát.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Nhóm nhận</p>
              <p className="mt-1 text-base font-bold text-foreground">{AUDIENCE_LABEL[audience]}</p>
              <p className="mt-1 text-sm text-muted-foreground">{recipientCount?.toLocaleString('vi-VN')} tài khoản đang hoạt động · không bao gồm Admin</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Tiêu đề</p>
              <p className="mt-1 font-semibold text-foreground">{normalizedTitle}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Nội dung đầy đủ</p>
              <p className="mt-1 max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-white/70 p-3 text-sm leading-relaxed text-foreground">{normalizedBody}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={sending} onClick={() => setConfirmOpen(false)}>Quay lại chỉnh sửa</Button>
            <Button disabled={sending || !canOpenConfirmation} onClick={() => void sendBroadcast()} className="gap-2">
              {sending && <Loader2 className="size-4 animate-spin" />}
              {sending ? 'Đang ghi nhận…' : `Phát tới ${recipientCount?.toLocaleString('vi-VN')} người`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
