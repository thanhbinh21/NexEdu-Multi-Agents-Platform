'use client';

import { useCallback, useEffect, useState } from 'react';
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
import type { AdminLearningOutboxDto, AdminPaymentOutboxDto } from '@/app/actions/admin/dlq';
import type { AdminFailedEventDto, AdminFailedEventStatsDto, PaginationDto } from '@/app/actions/admin/types';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminDrawer, AdminMetricCard, AdminPaginationBar, AdminToolbar } from '@/components/admin/admin-primitives';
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

function isUnknownAmbiguous(ev: AdminFailedEventDto): boolean {
  return ev.status === 'UNKNOWN' || /UNKNOWN/i.test(ev.errorCode);
}

export default function AdminDlqPage() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') ?? '';
  const [tab, setTab] = useState<DlqTab>('events');
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<AdminFailedEventDto[]>([]);
  const [stats, setStats] = useState<AdminFailedEventStatsDto | null>(null);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [paymentOutbox, setPaymentOutbox] = useState<AdminPaymentOutboxDto[]>([]);
  const [learningOutbox, setLearningOutbox] = useState<AdminLearningOutboxDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paymentOutboxError, setPaymentOutboxError] = useState<string | null>(null);
  const [learningOutboxError, setLearningOutboxError] = useState<string | null>(null);
  const [detailEvent, setDetailEvent] = useState<AdminFailedEventDto | null>(null);
  const [outboxReasons, setOutboxReasons] = useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = useState<{ eventId: string; status: 'RETRY' | 'RESOLVED' | 'IGNORED' } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPaymentOutboxError(null);
    setLearningOutboxError(null);
    const [evRes, stRes, payRes, learnRes] = await Promise.allSettled([
      getAdminFailedEvents({ page, limit: 20, status: statusFilter || undefined }),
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
    if (stRes.status === 'fulfilled' && stRes.value.success) setStats(stRes.value.data);
    if (payRes.status === 'fulfilled' && payRes.value.success && payRes.value.data) {
      setPaymentOutbox(payRes.value.data);
    } else {
      setPaymentOutboxError('Chưa tải được hàng đợi Payment Outbox.');
    }
    if (learnRes.status === 'fulfilled' && learnRes.value.success && learnRes.value.data) {
      setLearningOutbox(learnRes.value.data);
    } else {
      setLearningOutboxError('Chưa tải được hàng đợi Learning Outbox.');
    }

    setLoading(false);
  }, [page, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const q = search.trim().toLowerCase();
  const visibleEvents = events.filter((e) => !q || JSON.stringify(e).toLowerCase().includes(q));

  async function viewPayload(id: string) {
    const res = await getAdminFailedEvent(id);
    if (res.success && res.data) setDetailEvent(res.data);
    else toast('error', 'Không tải được payload sự kiện');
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
        <AdminMetricCard label="Kafka DLQ chờ xử lý" value={stats?.pendingCount ?? 0} icon={<AlertTriangle className="size-4" />} loading={loading} />
        <AdminMetricCard label="Payment Dead Outbox" value={paymentOutbox.length} icon={<ShieldAlert className="size-4" />} loading={loading} />
        <AdminMetricCard label="Learning Dead Outbox" value={learningOutbox.length} icon={<Terminal className="size-4" />} loading={loading} />
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/80 bg-card/85 p-1 w-fit shadow-xs">
        {(
          [
            { id: 'events', label: `Kafka DLQ (${pagination?.total ?? events.length})` },
            { id: 'payment', label: `Payment Outbox (${paymentOutbox.length})` },
            { id: 'learning', label: `Learning Outbox (${learningOutbox.length})` },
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
            searchPlaceholder="Tìm theo topic, traceId hoặc errorCode..."
            filters={
              <SoftSelect
                aria-label="Lọc trạng thái DLQ"
                size="sm"
                className="w-44"
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'Tất cả trạng thái' },
                  { value: 'PENDING', label: 'Chờ xử lý' },
                  { value: 'FAILED_AGAIN', label: 'Thử lại thất bại' },
                  { value: 'REPLAYED', label: 'Đã replay' },
                  { value: 'RESOLVED', label: 'Đã xử lý' },
                  { value: 'IGNORED', label: 'Bỏ qua' },
                ]}
              />
            }
          />

          <AdminDataState
            loading={loading}
            error={error}
            empty={visibleEvents.length === 0}
            emptyTitle="Không có sự kiện trong DLQ"
            emptyDescription="Không ghi nhận sự kiện lỗi nào phù hợp bộ lọc hiện tại."
            onRetry={() => void loadAll()}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Topic / Consumer</TableHead>
                  <TableHead>Mã lỗi & Trace</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleEvents.map((ev) => {
                  const blockedUnknown = isUnknownAmbiguous(ev);
                  return (
                    <TableRow key={ev.id}>
                      <TableCell className="text-xs">
                        <p className="font-mono font-semibold">{ev.topic}</p>
                        <p className="text-muted-foreground">{ev.consumerId}</p>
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
          <Table>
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
                      value={outboxReasons[item.id] ?? ''}
                      onChange={(e) => setOutboxReasons((p) => ({ ...p, [item.id]: e.target.value }))}
                      placeholder="Nhập lý do khôi phục..."
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      disabled={busy || (outboxReasons[item.id]?.trim().length ?? 0) < 10}
                      onClick={async () => {
                        setBusy(true);
                        const res = await requeueAdminPaymentOutboxAction(item.id, outboxReasons[item.id]!.trim());
                        setBusy(false);
                        if (!res.success) toast('error', 'Không đưa lại hàng đợi được', res.message || 'Vui lòng thử lại.');
                        else {
                          toast('success', 'Đã đưa sự kiện Payment Outbox vào hàng đợi');
                          await loadAll();
                        }
                      }}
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
          <Table>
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
                      value={outboxReasons[item.id] ?? ''}
                      onChange={(e) => setOutboxReasons((p) => ({ ...p, [item.id]: e.target.value }))}
                      placeholder="Nhập lý do khôi phục..."
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      disabled={busy || (outboxReasons[item.id]?.trim().length ?? 0) < 10}
                      onClick={async () => {
                        setBusy(true);
                        const res = await requeueAdminLearningOutboxAction(item.id, outboxReasons[item.id]!.trim());
                        setBusy(false);
                        if (!res.success) toast('error', 'Không đưa lại hàng đợi được', res.message || 'Vui lòng thử lại.');
                        else {
                          toast('success', 'Đã đưa sự kiện Learning Outbox vào hàng đợi');
                          await loadAll();
                        }
                      }}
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
            <details className="rounded-xl border border-border/70 p-3">
              <summary className="cursor-pointer font-semibold text-muted-foreground">Xem dữ liệu kỹ thuật (JSON)</summary>
              <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-5 text-slate-100">
                {JSON.stringify(detailEvent, null, 2)}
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
        message="Hệ thống sẽ thực hiện lệnh đối với sự kiện này và lưu vết kiểm toán."
        loading={busy}
      />
    </div>
  );
}
