'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, BellRing, ChevronLeft, ChevronRight, Loader2, RefreshCw, Send } from 'lucide-react';
import type { NotificationAudience, NotificationBroadcastChannel, NotificationBroadcastDto } from '@lms/types';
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

const CHANNEL_LABEL: Record<NotificationBroadcastChannel, string> = {
  IN_APP: 'Chỉ In-app',
  EMAIL: 'Chỉ Email (Dev Sink)',
  BOTH: 'Cả In-app & Email',
};

const CHANNEL_BADGE_LABEL: Record<NotificationBroadcastChannel, string> = {
  IN_APP: 'In-app',
  EMAIL: 'Email · Dev Sink',
  BOTH: 'In-app & Email',
};

const STATUS_LABEL: Record<NotificationBroadcastDto['status'], string> = {
  QUEUED: 'Đang chờ',
  PROCESSING: 'Đang xử lý',
  COMPLETED: 'Hoàn tất xử lý',
  PARTIAL_FAILURE: 'Có lượt chưa xử lý được',
};

function formatDate(value: string) {
  return new Date(value).toLocaleString('vi-VN');
}

function summarizeBroadcastProgress(item: NotificationBroadcastDto): string {
  const inFlight = item.pendingCount + item.processingCount;
  if (inFlight > 0) return `Còn ${inFlight} lượt đang xử lý`;
  if (item.failedCount > 0) return `${item.failedCount} lượt xử lý lỗi`;
  const ch = item.channel ?? 'IN_APP';
  if (ch === 'EMAIL') {
    return item.emailSentCount > 0 ? 'Đã gửi email theo cấu hình' : 'Đã chuyển qua Dev Sink (Mock)';
  }
  if (ch === 'BOTH') {
    return item.emailSentCount > 0
      ? 'Đã ghi nhận In-app & gửi Email'
      : 'Đã ghi nhận In-app & Dev Sink Email';
  }
  return 'Đã ghi nhận In-app cho nhóm nhận';
}

export function AdminNotificationBroadcastPanel({ onDelivered }: { onDelivered?: () => void } = {}) {
  const [audience, setAudience] = useState<NotificationAudience>('ALL_USERS');
  const [channel, setChannel] = useState<NotificationBroadcastChannel>('IN_APP');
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
  const [directChannel, setDirectChannel] = useState<'IN_APP' | 'EMAIL' | 'BOTH'>('IN_APP');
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
  const fingerprint = JSON.stringify([audience, channel, normalizedTitle, normalizedBody]);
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
        channel,
        title: normalizedTitle,
        body: normalizedBody,
        ...(snapshotHash ? { expectedSnapshotHash: snapshotHash } : {}),
      });
      if (result.success && result.data) {
        setMessage({
          kind: 'success',
          text: `Đã đưa đợt phát (${CHANNEL_LABEL[channel]}) cho ${result.data.recipientCount.toLocaleString('vi-VN')} tài khoản vào hàng đợi xử lý.`,
        });
        setPendingCommand(null);
        setTitle('');
        setBody('');
        setHistoryPage(1);
        setConfirmOpen(false);
        await loadHistory();
        onDelivered?.();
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
      if (result.success) {
        await loadHistory();
        onDelivered?.();
      } else {
        setHistoryError(result.message || 'Chưa thể đưa phần lỗi vào hàng đợi thử lại.');
      }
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
            <CardDescription className="mt-1 text-xs text-muted-foreground">
              Gửi thông báo In-app hoặc qua Email Development Sink (không gửi mail ra ngoài trong môi trường dev) tới nhóm tài khoản đang hoạt động.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 pt-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.8fr)]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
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
              <label className="space-y-2 text-sm font-semibold text-foreground">
                <span>Kênh phát</span>
                <SoftSelect
                  aria-label="Kênh phát"
                  value={channel}
                  onValueChange={(value) => setChannel(value as NotificationBroadcastChannel)}
                  size="sm"
                  options={Object.entries(CHANNEL_LABEL).map(([value, label]) => ({ value, label }))}
                />
              </label>
              <div className="flex min-h-10 items-end">
                <div className="w-full rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-sm">
                  {countLoading ? <span className="inline-flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Đang đếm…</span>
                    : countError ? <span role="alert" className="inline-flex items-center gap-2 text-destructive">{countError}<Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setCountRequest((value) => value + 1)}>Thử lại</Button></span>
                      : <><span className="font-bold text-foreground">{recipientCount?.toLocaleString('vi-VN') ?? 0}</span><span className="ml-1 text-muted-foreground">tài khoản</span></>}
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
                <Input value={directUserId} onChange={(e) => setDirectUserId(e.target.value)} placeholder="User ID người nhận..." aria-label="User ID người nhận" />
                <SoftSelect
                  aria-label="Kênh gửi trực tiếp"
                  size="sm"
                  value={directChannel}
                  onValueChange={(v) => setDirectChannel(v as 'IN_APP' | 'EMAIL' | 'BOTH')}
                  options={[
                    { value: 'IN_APP', label: 'Chỉ In-app' },
                    { value: 'EMAIL', label: 'Chỉ Email (Dev Sink)' },
                    { value: 'BOTH', label: 'Cả In-app & Email' },
                  ]}
                />
              </div>
              <Input value={directTitle} onChange={(e) => setDirectTitle(e.target.value)} placeholder="Tiêu đề thông báo cá nhân..." aria-label="Tiêu đề thông báo cá nhân" />
              <Textarea value={directBody} onChange={(e) => setDirectBody(e.target.value)} placeholder="Nội dung thông báo..." aria-label="Nội dung thông báo cá nhân" className="min-h-20" />
              {directMsg && <p role={directMsg.kind === 'error' ? 'alert' : 'status'} className={`text-xs font-medium ${directMsg.kind === 'error' ? 'text-destructive' : 'text-emerald-700'}`}>{directMsg.text}</p>}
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
                      setDirectMsg({
                        kind: 'error',
                        text: directChannel === 'EMAIL'
                          ? 'Gửi email thất bại; bản ghi lỗi đã được lưu để thử lại.'
                          : 'Đã ghi nhận thông báo In-app, nhưng gửi email thất bại.',
                      });
                    } else if (outcome === 'DISABLED_BY_CONFIG') {
                      setDirectMsg({
                        kind: 'error',
                        text: directChannel === 'EMAIL'
                          ? 'Gửi email đang tắt theo cấu hình hệ thống; bản ghi đã lưu trạng thái chờ/lỗi.'
                          : 'Đã ghi nhận In-app (gửi email đang tắt theo cấu hình hệ thống).',
                      });
                    } else if (outcome === 'DEV_SINK') {
                      setDirectMsg({
                        kind: 'success',
                        text: directChannel === 'EMAIL'
                          ? 'Đã ghi nhận bản ghi Email qua Dev Sink (Mock, không gửi mail thật).'
                          : 'Đã ghi nhận In-app và chuyển bản ghi Email qua Dev Sink (Mock).',
                      });
                    } else if (outcome === 'SENT') {
                      setDirectMsg({
                        kind: 'success',
                        text: directChannel === 'EMAIL'
                          ? 'Đã gửi email cho người dùng.'
                          : 'Đã gửi thành công (In-app và Email).',
                      });
                    } else {
                      setDirectMsg({ kind: 'success', text: 'Đã ghi nhận thông báo In-app thành công.' });
                    }
                    setDirectTitle('');
                    setDirectBody('');
                    onDelivered?.();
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
                    const broadcastChannel: NotificationBroadcastChannel = item.channel ?? 'IN_APP';
                    const expectedDeliveries = broadcastChannel === 'BOTH' ? item.recipientCount * 2 : item.recipientCount;
                    const progress = expectedDeliveries > 0 ? Math.min(100, Math.round((item.deliveredCount / expectedDeliveries) * 100)) : 0;
                    return (
                      <div key={item.id} className="rounded-xl border border-white bg-white/80 p-3 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-foreground">{item.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{AUDIENCE_LABEL[item.audience]} · {formatDate(item.createdAt)}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : item.status === 'PARTIAL_FAILURE' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>{STATUS_LABEL[item.status]}</span>
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {CHANNEL_BADGE_LABEL[broadcastChannel]}
                            </span>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`Tiến độ ${item.title}`} aria-valuemin={0} aria-valuemax={expectedDeliveries} aria-valuenow={item.deliveredCount}>
                            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                          </div>
                          <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-foreground">{item.deliveredCount}/{expectedDeliveries}</span>
                        </div>
                        <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                          {broadcastChannel !== 'EMAIL' && (
                            <p className="tabular-nums">
                              In-app đã ghi nhận: <strong className="text-foreground">{item.persistedCount ?? 0}/{item.recipientCount}</strong> · Đã đọc: <strong className="text-foreground">{item.readCount ?? 0}</strong>
                            </p>
                          )}
                          {broadcastChannel !== 'IN_APP' && (
                            <p className="tabular-nums">
                              {(item.emailSentCount ?? 0) > 0
                                ? <>Email đã gửi: <strong className="text-foreground">{item.emailSentCount}/{item.recipientCount}</strong></>
                                : <>Dev Sink Email (Mock): <strong className="text-foreground">{item.emailSinkCount ?? 0}/{item.recipientCount}</strong></>}
                            </p>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>Người phát: {item.createdByName || `Admin · ${item.createdBy.slice(0, 8)}`}</span>
                          <span>{summarizeBroadcastProgress(item)}</span>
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
            <DialogDescription id="broadcast-confirm-description">Kiểm tra nhóm nhận, kênh phát và nội dung trước khi ghi nhận đợt phát.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Nhóm nhận & Kênh phát</p>
              <p className="mt-1 text-base font-bold text-foreground">{AUDIENCE_LABEL[audience]} · {CHANNEL_LABEL[channel]}</p>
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
