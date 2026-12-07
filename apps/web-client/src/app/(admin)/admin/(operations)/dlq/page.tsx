'use client';

import { useCallback, useEffect, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Eye,
  Play,
  RefreshCw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import {
  getAdminFailedEvent,
  getAdminFailedEventStats,
  getAdminFailedEvents,
  getAdminFailedLearningOutboxAction,
  getAdminFailedPaymentOutboxAction,
  requeueAdminLearningOutboxAction,
  requeueAdminPaymentOutboxAction,
  resolveAdminFailedEvent,
  retryAdminFailedEvent,
} from '@/app/actions/admin';
import type {
  AdminFailedEventDetailDto,
  AdminLearningOutboxDto,
  AdminPaymentOutboxDto,
} from '@/app/actions/admin/dlq';
import type { AdminFailedEventDto, AdminFailedEventStatsDto, PaginationDto } from '@/app/actions/admin/types';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import {
  AdminDataState,
  AdminDrawer,
  AdminMetricCard,
  AdminPaginationBar,
  AdminToolbar,
} from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

type DlqTab = 'events' | 'payment' | 'learning';

const SENSITIVE_KEY_RE = /(password|token|secret|authorization|cookie|bankaccount|bank_account|iban|routingnumber)/i;

function redactSensitiveJson(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSensitiveJson);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : redactSensitiveJson(v);
    }
    return out;
  }
  return value;
}

function isUnknownAmbiguous(ev: Pick<AdminFailedEventDto, 'status' | 'errorCode'>): boolean {
  return (
    ev.status === 'UNKNOWN' ||
    /UNKNOWN/i.test(ev.errorCode)
  );
}

function describeRetryability(ev: AdminFailedEventDetailDto): string {
  if (isUnknownAmbiguous(ev)) {
    return 'Chặn phát lại tự động: lỗi thuộc trạng thái bất định (UNKNOWN). Cần đối chiếu owner trước khi đánh dấu xử lý.';
  }
  if (ev.status === 'PENDING' || ev.status === 'FAILED_AGAIN') {
    return 'Đủ điều kiện thử lại qua consumer owner với xác minh hậu điều kiện.';
  }
  if (ev.status === 'CLAIMED') {
    return 'Đang được giữ bởi một lượt xử lý khác.';
  }
  return `Sự kiện ở trạng thái ${ev.status}; không cần phát lại thêm.`;
}

export default function AdminDlqPage() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') ?? '';
  const [tab, setTab] = useState<DlqTab>('events');
  const [search, setSearch] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<AdminFailedEventDto[]>([]);
  const [stats, setStats] = useState<AdminFailedEventStatsDto | null>(null);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [paymentOutbox, setPaymentOutbox] = useState<AdminPaymentOutboxDto[]>([]);
  const [learningOutbox, setLearningOutbox] = useState<AdminLearningOutboxDto[]>([]);
  const [paymentOutboxLoaded, setPaymentOutboxLoaded] = useState(false);
  const [learningOutboxLoaded, setLearningOutboxLoaded] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [paymentOutboxError, setPaymentOutboxError] = useState<string | null>(null);
  const [learningOutboxError, setLearningOutboxError] = useState<string | null>(null);
  const [detailEvent, setDetailEvent] = useState<AdminFailedEventDetailDto | null>(null);

  const [paymentOutboxReasons, setPaymentOutboxReasons] = useState<Record<string, string>>({});
  const [learningOutboxReasons, setLearningOutboxReasons] = useState<Record<string, string>>({});

  const [pendingAction, setPendingAction] = useState<{ eventId: string; status: 'RETRY' | 'RESOLVED' | 'IGNORED' } | null>(null);
  const [pendingOutboxAction, setPendingOutboxAction] = useState<{
    queue: 'payment-outbox' | 'learning-outbox';
    id: string;
    topic: string;
    reason: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === appliedSearch) return;
    const timer = setTimeout(() => {
      setAppliedSearch(trimmed);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, appliedSearch]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setStats(null);
    setStatsError(null);
    setPaymentOutbox([]);
    setLearningOutbox([]);
    setPaymentOutboxLoaded(false);
    setLearningOutboxLoaded(false);
    setPaymentOutboxError(null);
    setLearningOutboxError(null);
    const [evRes, stRes, payRes, learnRes] = await Promise.allSettled([
      getAdminFailedEvents({
        page,
        limit: 20,
        status: statusFilter || undefined,
        search: appliedSearch || undefined,
      }),
      getAdminFailedEventStats(),
      getAdminFailedPaymentOutboxAction(),
      getAdminFailedLearningOutboxAction(),
    ]);

    if (evRes.status === 'fulfilled' && evRes.value.success && evRes.value.data) {
      setEvents(evRes.value.data.events);
      setPagination(evRes.value.data.pagination);
    } else {
      setError('Không thể đọc danh sách sự kiện lỗi từ Kafka DLQ.');
    }
    if (stRes.status === 'fulfilled' && stRes.value.success && stRes.value.data) setStats(stRes.value.data);
    else setStatsError('Chưa tải được thống kê Kafka DLQ.');
    if (payRes.status === 'fulfilled' && payRes.value.success && payRes.value.data) {
      setPaymentOutbox(payRes.value.data);
      setPaymentOutboxLoaded(true);
    } else {
      setPaymentOutboxError('Chưa tải được hàng đợi Payment Outbox.');
    }
    if (learnRes.status === 'fulfilled' && learnRes.value.success && learnRes.value.data) {
      setLearningOutbox(learnRes.value.data);
      setLearningOutboxLoaded(true);
    } else {
      setLearningOutboxError('Chưa tải được hàng đợi Learning Outbox.');
    }

    setLoading(false);
  }, [page, statusFilter, appliedSearch]);

  useEffect(() => {
    return scheduleTask(() => void loadAll());
  }, [loadAll]);

  async function viewPayload(id: string) {
    const res = await getAdminFailedEvent(id);
    if (res.success && res.data) {
      setDetailEvent(redactSensitiveJson(res.data) as AdminFailedEventDetailDto);
    } else {
      toast('error', 'Không tải được chi tiết sự kiện');
    }
  }

  async function confirmEventAction() {
    if (!pendingAction) return false;
    setBusy(true);
    const res =
      pendingAction.status === 'RETRY'
        ? await retryAdminFailedEvent(pendingAction.eventId)
        : await resolveAdminFailedEvent(pendingAction.eventId, pendingAction.status);
    setBusy(false);
    if (!res.success) {
      toast('error', 'Không thể thực hiện thao tác DLQ', res.message);
      return false;
    }
    toast('success', 'Đã cập nhật trạng thái sự kiện DLQ');
    await loadAll();
    return true;
  }

  async function confirmOutboxRequeue() {
    if (!pendingOutboxAction) return false;
    setBusy(true);
    try {
      if (pendingOutboxAction.queue === 'payment-outbox') {
        const res = await requeueAdminPaymentOutboxAction(pendingOutboxAction.id, pendingOutboxAction.reason);
        if (!res.success) {
          toast('error', 'Không đưa lại hàng đợi payment-outbox được', res.message || 'Vui lòng thử lại.');
          return false;
        }
        toast('success', 'Đã đưa sự kiện payment-outbox vào hàng đợi');
        setPaymentOutboxReasons((prev) => ({ ...prev, [pendingOutboxAction.id]: '' }));
      } else {
        const res = await requeueAdminLearningOutboxAction(pendingOutboxAction.id, pendingOutboxAction.reason);
        if (!res.success) {
          toast('error', 'Không đưa lại hàng đợi learning-outbox được', res.message || 'Vui lòng thử lại.');
          return false;
        }
        toast('success', 'Đã đưa sự kiện learning-outbox vào hàng đợi');
        setLearningOutboxReasons((prev) => ({ ...prev, [pendingOutboxAction.id]: '' }));
      }
      await loadAll();
      return true;
    } finally {
      setBusy(false);
    }
  }

  const redactedDetailEvent = detailEvent ? redactSensitiveJson(detailEvent) : null;

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Vận hành · Dead-Letter & Outbox"
        title="Sự kiện lỗi (DLQ)"
        description="Khôi phục an toàn Kafka DLQ, Payment Outbox và Learning Outbox. Chặn replay mù đối với các sự kiện lỗi trạng thái UNKNOWN."
        actions={
          <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => void loadAll()}>
            <RefreshCw className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Tải lại DLQ
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <AdminMetricCard label="Kafka DLQ chờ xử lý" value={stats ? stats.pendingCount : '—'} hint={statsError || 'Thống kê từ Learning owner'} icon={<AlertTriangle className="size-4" />} loading={loading} />
        <AdminMetricCard label="Payment Dead Outbox" value={paymentOutboxLoaded ? paymentOutbox.length >= 100 ? '≥100' : paymentOutbox.length : '—'} hint={paymentOutboxError || (paymentOutbox.length >= 100 ? 'Ít nhất 100; danh sách từ Payment owner bị giới hạn' : 'Danh sách từ Payment owner')} icon={<ShieldAlert className="size-4" />} loading={loading} />
        <AdminMetricCard label="Learning Dead Outbox" value={learningOutboxLoaded ? learningOutbox.length >= 100 ? '≥100' : learningOutbox.length : '—'} hint={learningOutboxError || (learningOutbox.length >= 100 ? 'Ít nhất 100; danh sách từ Learning owner bị giới hạn' : 'Danh sách từ Learning owner')} icon={<Terminal className="size-4" />} loading={loading} />
      </div>

      <div className="flex w-fit flex-wrap gap-1.5 rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs">
        {(
          [
            { id: 'events', label: `Kafka DLQ (${pagination ? pagination.total : '—'})` },
            { id: 'payment', label: `Payment Outbox (${paymentOutboxLoaded ? paymentOutbox.length >= 100 ? '≥100' : paymentOutbox.length : '—'})` },
            { id: 'learning', label: `Learning Outbox (${learningOutboxLoaded ? learningOutbox.length >= 100 ? '≥100' : learningOutbox.length : '—'})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              tab === item.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'events' && (
        <>
          <AdminToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Tìm theo topic, mã DLQ, traceId hoặc errorCode..."
            filters={
              <SoftSelect
                aria-label="Lọc trạng thái DLQ"
                size="sm"
                className="w-48"
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'Tất cả trạng thái' },
                  { value: 'PENDING', label: 'Chờ xử lý (PENDING)' },
                  { value: 'FAILED_AGAIN', label: 'Thử lại thất bại' },
                  { value: 'UNKNOWN', label: 'Bất định (UNKNOWN)' },
                  { value: 'REPLAYED', label: 'Đã replay' },
                  { value: 'RETRIED', label: 'Đã thử lại (RETRIED)' },
                  { value: 'RESOLVED', label: 'Đã xử lý' },
                  { value: 'IGNORED', label: 'Bỏ qua' },
                ]}
              />
            }
            activeChips={[
              ...(appliedSearch
                ? [{ key: 'search', label: `Từ khóa: ${appliedSearch}`, onRemove: () => { setSearch(''); setAppliedSearch(''); setPage(1); } }]
                : []),
              ...(statusFilter
                ? [{ key: 'status', label: `Trạng thái: ${statusFilter}`, onRemove: () => { setStatusFilter(''); setPage(1); } }]
                : []),
            ]}
            onReset={() => {
              setSearch('');
              setAppliedSearch('');
              setStatusFilter('');
              setPage(1);
            }}
          />

          <AdminDataState
            loading={loading}
            error={error}
            empty={events.length === 0}
            isFiltered={Boolean(appliedSearch || statusFilter)}
            onClearFilters={() => {
              setSearch('');
              setAppliedSearch('');
              setStatusFilter('');
              setPage(1);
            }}
            emptyTitle="Không có sự kiện trong DLQ"
            emptyDescription="Không ghi nhận sự kiện lỗi nào phù hợp bộ lọc hiện tại."
            onRetry={() => void loadAll()}
          >
            <Table aria-label="Danh sách sự kiện Kafka DLQ">
              <TableHeader>
                <TableRow>
                  <TableHead>Topic / Consumer</TableHead>
                  <TableHead>Mã lỗi &amp; Trace</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((ev) => {
                  const blockedUnknown = isUnknownAmbiguous(ev);
                  return (
                    <TableRow key={ev.id}>
                      <TableCell className="text-xs">
                        <p className="font-mono font-semibold">{ev.topic}</p>
                        <p className="text-muted-foreground">{ev.consumerId}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{ev.id}</p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-mono text-destructive">{ev.errorCode}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{ev.traceId || '—'}</p>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={ev.status} size="sm" />
                        {blockedUnknown && (
                          <Badge variant="danger" className="ml-1.5">UNKNOWN (Chặn replay)</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button type="button" size="sm" variant="ghost" onClick={() => void viewPayload(ev.id)}>
                            <Eye className="mr-1 size-3.5" aria-hidden="true" />
                            Xem
                          </Button>
                          {['PENDING', 'FAILED_AGAIN'].includes(ev.status) && !blockedUnknown && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => setPendingAction({ eventId: ev.id, status: 'RETRY' })}
                            >
                              <Play className="mr-1 size-3" aria-hidden="true" />
                              Thử lại
                            </Button>
                          )}
                          {['PENDING', 'FAILED_AGAIN'].includes(ev.status) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setPendingAction({ eventId: ev.id, status: 'RESOLVED' })}
                            >
                              Đánh dấu xử lý
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {pagination && (
              <div className="pt-3">
                <AdminPaginationBar
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  total={pagination.total}
                  itemLabel="sự kiện"
                  onPageChange={setPage}
                />
              </div>
            )}
          </AdminDataState>
        </>
      )}

      {tab === 'payment' && (
        <AdminDataState loading={loading} error={paymentOutboxError} onRetry={() => void loadAll()} empty={paymentOutbox.length === 0} emptyTitle="Payment Dead Outbox trống">
          <Table aria-label="Danh sách Payment Outbox lỗi">
            <TableHeader>
              <TableRow>
                <TableHead>Topic / ID</TableHead>
                <TableHead>Lỗi</TableHead>
                <TableHead>Lý do khôi phục (&gt;= 10 ký tự)</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paymentOutbox.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">{item.topic} · {item.id.slice(0, 8)}</TableCell>
                  <TableCell><StatusBadge status={item.errorCode} size="sm" /></TableCell>
                  <TableCell>
                    <Input
                      aria-label={`Lý do khôi phục payment-outbox ${item.id}`}
                      value={paymentOutboxReasons[item.id] ?? ''}
                      onChange={(e) => setPaymentOutboxReasons((p) => ({ ...p, [item.id]: e.target.value }))}
                      placeholder="Nhập lý do khôi phục..."
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      disabled={busy || (paymentOutboxReasons[item.id]?.trim().length ?? 0) < 10}
                      onClick={() =>
                        setPendingOutboxAction({
                          queue: 'payment-outbox',
                          id: item.id,
                          topic: item.topic,
                          reason: paymentOutboxReasons[item.id]!.trim(),
                        })
                      }
                    >
                      Đưa lại hàng đợi
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AdminDataState>
      )}

      {tab === 'learning' && (
        <AdminDataState loading={loading} error={learningOutboxError} onRetry={() => void loadAll()} empty={learningOutbox.length === 0} emptyTitle="Learning Dead Outbox trống">
          <Table aria-label="Danh sách Learning Outbox lỗi">
            <TableHeader>
              <TableRow>
                <TableHead>Topic / ID</TableHead>
                <TableHead>Lỗi</TableHead>
                <TableHead>Lý do khôi phục (&gt;= 10 ký tự)</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {learningOutbox.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">{item.topic} · {item.id.slice(0, 8)}</TableCell>
                  <TableCell><StatusBadge status={item.errorCode} size="sm" /></TableCell>
                  <TableCell>
                    <Input
                      aria-label={`Lý do khôi phục learning-outbox ${item.id}`}
                      value={learningOutboxReasons[item.id] ?? ''}
                      onChange={(e) => setLearningOutboxReasons((p) => ({ ...p, [item.id]: e.target.value }))}
                      placeholder="Nhập lý do khôi phục..."
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      disabled={busy || (learningOutboxReasons[item.id]?.trim().length ?? 0) < 10}
                      onClick={() =>
                        setPendingOutboxAction({
                          queue: 'learning-outbox',
                          id: item.id,
                          topic: item.topic,
                          reason: learningOutboxReasons[item.id]!.trim(),
                        })
                      }
                    >
                      Đưa lại hàng đợi
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AdminDataState>
      )}

      <AdminDrawer
        open={Boolean(detailEvent)}
        onOpenChange={(open) => {
          if (!open) setDetailEvent(null);
        }}
        title="Chi tiết sự kiện lỗi"
        entityId={detailEvent?.id}
      >
        {detailEvent && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-2.5 rounded-xl border border-border/70 bg-muted/25 p-3 sm:grid-cols-2">
              <div><p className="text-muted-foreground">Chủ đề (Topic)</p><p className="font-mono font-semibold">{detailEvent.topic}</p></div>
              <div><p className="text-muted-foreground">Consumer</p><p className="font-mono font-semibold">{detailEvent.consumerId}</p></div>
              <div><p className="text-muted-foreground">Mã lỗi</p><p className="font-mono text-destructive">{detailEvent.errorCode}</p></div>
              <div><p className="text-muted-foreground">Trạng thái</p><div className="mt-1"><StatusBadge status={detailEvent.status} size="sm" /></div></div>
              <div><p className="text-muted-foreground">Trace ID</p><p className="break-all font-mono">{detailEvent.traceId || '—'}</p></div>
              <div><p className="text-muted-foreground">Số lần thử lại</p><p className="font-semibold">{detailEvent.retryCount ?? 0}</p></div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-3 space-y-1">
              <p className="font-semibold text-foreground">Khả năng phát lại (Retryability)</p>
              <p className="text-muted-foreground">{describeRetryability(detailEvent)}</p>
              {detailEvent.resolutionReason && (
                <p className="text-muted-foreground">Ghi chú xử lý: {detailEvent.resolutionReason}</p>
              )}
            </div>

            {(detailEvent.supportActionAudit ?? []).length > 0 && (
              <div className="rounded-xl border border-border/70 p-3 space-y-2">
                <p className="font-semibold text-foreground">Lịch sử thao tác &amp; thử lại ({detailEvent.supportActionAudit!.length})</p>
                <div className="space-y-2">
                  {detailEvent.supportActionAudit!.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-border/60 bg-muted/20 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold">{entry.action}</span>
                        <span className="text-[11px] text-muted-foreground">{new Date(entry.createdAt).toLocaleString('vi-VN')}</span>
                      </div>
                      <p className="mt-1 text-muted-foreground">{entry.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <details className="rounded-xl border border-border/70 p-3">
              <summary className="cursor-pointer font-semibold text-muted-foreground">
                Xem dữ liệu kỹ thuật (đã ẩn trường nhạy cảm)
              </summary>
              <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-5 text-slate-100">
                {JSON.stringify(redactedDetailEvent, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </AdminDrawer>

      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={confirmEventAction}
        title={pendingAction?.status === 'RETRY' ? 'Xác nhận thử lại sự kiện DLQ' : 'Đánh dấu sự kiện đã xử lý'}
        message="Hệ thống sẽ thực hiện lệnh đối với sự kiện thuộc learning-service DLQ và lưu vết kiểm toán."
        loading={busy}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingOutboxAction)}
        onClose={() => {
          if (!busy) setPendingOutboxAction(null);
        }}
        onConfirm={confirmOutboxRequeue}
        title={
          pendingOutboxAction
            ? `Xác nhận đưa lại hàng đợi [${pendingOutboxAction.queue}]`
            : 'Xác nhận đưa lại hàng đợi'
        }
        message={
          pendingOutboxAction
            ? `Hàng đợi sở hữu: ${pendingOutboxAction.queue} (${pendingOutboxAction.queue === 'payment-outbox' ? 'payment-service' : 'learning-service'}) · Topic: ${pendingOutboxAction.topic} · Lý do: "${pendingOutboxAction.reason}"`
            : ''
        }
        loading={busy}
      />
    </div>
  );
}
