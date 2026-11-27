'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, Play, RefreshCw, RotateCcw, Terminal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { AdminDrawer } from '@/components/admin/admin-primitives';
import { toast } from '@/components/ui/toast';
import {
  getAdminFailedPaymentOutboxAction,
  getAdminFailedLearningOutboxAction,
  getAdminFailedEvent,
  getAdminFailedEvents,
  getAdminFailedEventStats,
  resolveAdminFailedEvent,
  retryAdminFailedEvent,
  requeueAdminPaymentOutboxAction,
  requeueAdminLearningOutboxAction,
} from '@/app/actions/admin';
import type { AdminFailedEventDto, AdminFailedEventStatsDto, PaginationDto } from '@/app/actions/admin/types';
import type { AdminLearningOutboxDto, AdminPaymentOutboxDto } from '@/app/actions/admin/dlq';
import { AdminPaymentReconciliationPanel } from '@/components/admin/admin-payment-reconciliation-panel';

const TOPIC_OPTIONS = [
  'payment.order.completed',
  'payment.order.completed.retry-5s',
  'payment.order.completed.retry-30s',
  'payment.order.completed.retry-30s-2',
  'payment.order.completed.retry-1m',
  'payment.creator-path.order.completed.v1',
  'payment.creator-path.order.completed.retry-30s',
  'payment.creator-path.order.completed.retry-30s-2',
  'payment.order.refunded.v1',
  'payment.creator-path.order.refunded.v1',
  'payment.earning.held.v1',
  'payment.earning.held.retry-30s',
  'payment.earning.held.retry-30s-2',
  'payment.earning.available.v1',
  'payment.earning.available.retry-30s',
  'payment.earning.available.retry-30s-2',
  'payment.payout.requested.v1',
  'payment.payout.requested.retry-30s',
  'payment.payout.requested.retry-30s-2',
  'payment.payout.status-changed.v1',
  'payment.payout.status-changed.retry-30s',
  'payment.payout.status-changed.retry-30s-2',
  'learning.enrollment.created',
  'system.dead-letter',
];

const EVENT_LABELS: Record<string, string> = {
  'payment.order.completed': 'Xác nhận thanh toán khóa học',
  'payment.creator-path.order.completed.v1': 'Xác nhận thanh toán lộ trình Creator',
  'payment.order.refunded.v1': 'Hoàn tiền đơn hàng',
  'payment.creator-path.order.refunded.v1': 'Hoàn tiền lộ trình Creator',
  'payment.earning.held.v1': 'Ghi nhận doanh thu đang giữ',
  'payment.earning.available.v1': 'Ghi nhận doanh thu khả dụng',
  'payment.payout.requested.v1': 'Yêu cầu rút tiền mới',
  'payment.payout.status-changed.v1': 'Cập nhật yêu cầu rút tiền',
  'learning.enrollment.created': 'Mở quyền học',
  'system.dead-letter': 'Sự kiện cần quản trị viên xử lý',
};

function eventLabel(topic: string) {
  const baseTopic = topic.replace(/\.retry-[^.]+(?:-\d+)?$/, '');
  return EVENT_LABELS[baseTopic] ?? EVENT_LABELS[`${baseTopic}.v1`] ?? 'Sự kiện cần xử lý';
}

function ownerLabel(consumerId: string) {
  if (consumerId === 'course-service.enrollment-count') return 'Cập nhật ghi danh';
  if (consumerId === 'payment-service.earnings-writer') return 'Ghi nhận doanh thu';
  if (consumerId === 'learning-service.enrollment-creator') return 'Mở quyền học';
  if (consumerId === 'notification-service.events.v1') return 'Gửi thông báo';
  return 'Tác vụ hệ thống';
}

const EVENT_ACTIONS = {
  RETRY: {
    title: 'Thử lại sự kiện',
    message: 'Sự kiện sẽ được xử lý lại và kết quả sẽ được kiểm tra.',
  },
  RESOLVED: {
    title: 'Đánh dấu đã xử lý',
    message: 'Chỉ xác nhận sau khi đã xử lý sự kiện thủ công.',
  },
  IGNORED: {
    title: 'Bỏ qua sự kiện lỗi',
    message: 'Chỉ xác nhận khi đã xác minh sự kiện không cần xử lý lại.',
  },
} as const;

export default function AdminSystemEventsPage() {
  const [events, setEvents] = useState<AdminFailedEventDto[]>([]);
  const [paymentOutbox, setPaymentOutbox] = useState<AdminPaymentOutboxDto[]>([]);
  const [learningOutbox, setLearningOutbox] = useState<AdminLearningOutboxDto[]>([]);
  const [outboxReasons, setOutboxReasons] = useState<Record<string, string>>({});
  const [learningOutboxReasons, setLearningOutboxReasons] = useState<Record<string, string>>({});
  const [outboxLoading, setOutboxLoading] = useState(false);
  const [outboxError, setOutboxError] = useState<string | null>(null);
  const [learningOutboxLoading, setLearningOutboxLoading] = useState(false);
  const [learningOutboxError, setLearningOutboxError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [stats, setStats] = useState<AdminFailedEventStatsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [payloadModal, setPayloadModal] = useState<{ isOpen: boolean; event: AdminFailedEventDto | null }>({ isOpen: false, event: null });
  const [payloadLoading, setPayloadLoading] = useState(false);
  const [eventAction, setEventAction] = useState<{
    eventId: string;
    status: keyof typeof EVENT_ACTIONS;
  } | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchPaymentOutbox = useCallback(async () => {
    setOutboxLoading(true);
    setOutboxError(null);
    const result = await getAdminFailedPaymentOutboxAction();
    if (result.success && result.data) setPaymentOutbox(result.data);
    else setOutboxError('Không tải được danh sách sự kiện thanh toán chờ khôi phục.');
    setOutboxLoading(false);
  }, []);

  const fetchLearningOutbox = useCallback(async () => {
    setLearningOutboxLoading(true);
    setLearningOutboxError(null);
    const result = await getAdminFailedLearningOutboxAction();
    if (result.success && result.data) setLearningOutbox(result.data);
    else setLearningOutboxError('Không tải được danh sách sự kiện học tập chờ khôi phục.');
    setLearningOutboxLoading(false);
  }, []);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    const [eventsRes, statsRes] = await Promise.all([
      getAdminFailedEvents({ page, limit: 10, status: statusFilter || undefined, topic: topicFilter || undefined }),
      getAdminFailedEventStats(),
    ]);
    if (eventsRes.success && eventsRes.data) {
      setEvents(eventsRes.data.events);
      setPagination(eventsRes.data.pagination);
    } else {
      setError('Không thể tải danh sách sự kiện lỗi. Hãy thử lại.');
    }
    if (statsRes.success) setStats(statsRes.data);
    setLoading(false);
  }, [page, statusFilter, topicFilter]);

  useEffect(() => {
    return scheduleTask(() => void fetchEvents());
  }, [fetchEvents]);

  useEffect(() => {
    return scheduleTask(() => void fetchPaymentOutbox());
  }, [fetchPaymentOutbox]);

  useEffect(() => {
    return scheduleTask(() => void fetchLearningOutbox());
  }, [fetchLearningOutbox]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [statusFilter, topicFilter]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(() => {
        void fetchEvents();
        void fetchPaymentOutbox();
        void fetchLearningOutbox();
      }, 15000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, fetchEvents, fetchLearningOutbox, fetchPaymentOutbox]);

  async function handleViewPayload(eventId: string) {
    setPayloadLoading(true);
    setPayloadModal({ isOpen: true, event: null });
    const result = await getAdminFailedEvent(eventId);
    if (result.success && result.data) setPayloadModal({ isOpen: true, event: result.data });
    setPayloadLoading(false);
  }

  async function submitEventAction() {
    if (!eventAction) return false;
    const { eventId, status } = eventAction;
    const retrying = status === 'RETRY';
    setActionLoading(true);
    try {
      const result = retrying
        ? await retryAdminFailedEvent(eventId)
        : await resolveAdminFailedEvent(eventId, status);
      if (!result.success) {
        toast('error', retrying ? 'Chưa xử lý lại được sự kiện' : 'Chưa cập nhật được sự kiện', 'Kiểm tra trạng thái sự kiện rồi thử lại.');
        return false;
      }
      if (retrying) {
        toast('success', 'Đã xử lý lại sự kiện', 'Kết quả xử lý đã được xác minh.');
      } else {
        toast('success', status === 'IGNORED' ? 'Đã bỏ qua sự kiện' : 'Đã đánh dấu xử lý');
      }
      void fetchEvents();
      return true;
    } finally {
      setActionLoading(false);
    }
  }

  async function handlePaymentOutboxRequeue(eventId: string) {
    const reason = outboxReasons[eventId]?.trim() ?? '';
    if (reason.length < 10) {
      toast('error', 'Cần bổ sung lý do', 'Nhập ít nhất 10 ký tự để lưu dấu vết khôi phục.');
      return;
    }
    setActionLoading(true);
    try {
      const result = await requeueAdminPaymentOutboxAction(eventId, reason);
      if (!result.success) {
        toast('error', 'Chưa khôi phục được sự kiện', 'Kiểm tra trạng thái sự kiện rồi thử lại.');
        return;
      }
      toast('success', 'Đã đưa sự kiện vào hàng đợi', 'Trạng thái sẽ được cập nhật sau khi xử lý.');
      setOutboxReasons((current) => ({ ...current, [eventId]: '' }));
      await fetchPaymentOutbox();
    } finally {
      setActionLoading(false);
    }
  }

  async function handleLearningOutboxRequeue(eventId: string) {
    const reason = learningOutboxReasons[eventId]?.trim() ?? '';
    if (reason.length < 10 || reason.length > 500) {
      toast('error', 'Cần bổ sung lý do', 'Nhập lý do khôi phục từ 10 đến 500 ký tự.');
      return;
    }
    setActionLoading(true);
    try {
      const result = await requeueAdminLearningOutboxAction(eventId, reason);
      if (!result.success) {
        toast('error', 'Chưa khôi phục được sự kiện', 'Kiểm tra trạng thái sự kiện rồi thử lại.');
        return;
      }
      toast('success', 'Đã đưa sự kiện vào hàng đợi', 'Trạng thái sẽ được cập nhật sau khi xử lý.');
      setLearningOutboxReasons((current) => ({ ...current, [eventId]: '' }));
      await fetchLearningOutbox();
    } finally {
      setActionLoading(false);
    }
  }

  const pendingCount = stats?.pendingCount ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hệ thống"
        title="Sự kiện lỗi hệ thống"
        description="Theo dõi các giao dịch cần xử lý lại và khôi phục chúng sau khi đã xác minh nguyên nhân."
        variant="workspace"
      />

      <AdminPaymentReconciliationPanel />

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="flex flex-row items-center justify-between border-b border-white/50 pb-4">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Sự kiện thanh toán chưa gửi được</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">Sau ba lần gửi tự động không thành công, sự kiện được giữ lại. Nhập lý do để đưa sự kiện về hàng đợi.</p>
          </div>
          <Button variant="outline" size="sm" disabled={outboxLoading} onClick={() => void fetchPaymentOutbox()}>
            <RefreshCw className="mr-1 size-3.5" /> Làm mới
          </Button>
        </CardHeader>
        <CardContent className="pt-5">
          {outboxLoading ? <LoadingState title="Đang tải sự kiện thanh toán..." /> : outboxError ? (
            <ErrorState title="Chưa tải được hàng đợi thanh toán" description={outboxError} onRetry={() => void fetchPaymentOutbox()} />
          ) : paymentOutbox.length === 0 ? (
            <EmptyState icon={Terminal} compact title="Không có sự kiện thanh toán cần khôi phục" description="Chưa có sự kiện nào hết số lần gửi tự động." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader><TableRow><TableHead>Sự kiện</TableHead><TableHead>Loại sự kiện</TableHead><TableHead>Mã lỗi</TableHead><TableHead>Lần thử</TableHead><TableHead className="min-w-72">Lý do khôi phục</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader>
                <TableBody>
                  {paymentOutbox.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">
                        <p>{item.id.slice(0, 12)}</p>
                        <p className="mt-1 max-w-36 truncate text-[10px] text-muted-foreground" title={item.traceId ?? ''}>{item.traceId ?? '—'}</p>
                      </TableCell>
                      <TableCell className="text-xs">{eventLabel(item.topic)}</TableCell>
                      <TableCell><StatusBadge status={item.errorCode} size="sm" /></TableCell>
                      <TableCell>{item.attemptCount}</TableCell>
                      <TableCell>
                        <Input
                          aria-label={`Lý do khôi phục ${item.id}`}
                          value={outboxReasons[item.id] ?? ''}
                          onChange={(event) => setOutboxReasons((current) => ({ ...current, [item.id]: event.target.value }))}
                          placeholder="Tối thiểu 10 ký tự"
                        />
                      </TableCell>
                      <TableCell>
                        <Button size="sm" disabled={actionLoading || (outboxReasons[item.id]?.trim().length ?? 0) < 10} onClick={() => void handlePaymentOutboxRequeue(item.id)}>
                          Thử lại
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="flex flex-row items-center justify-between border-b border-white/50 pb-4">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Sự kiện học tập chưa gửi được</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">Sau ba lần gửi tự động không thành công, quản trị viên có thể ghi lý do để gửi lại sự kiện.</p>
          </div>
          <Button variant="outline" size="sm" disabled={learningOutboxLoading} onClick={() => void fetchLearningOutbox()}>
            <RefreshCw className="mr-1 size-3.5" /> Làm mới
          </Button>
        </CardHeader>
        <CardContent className="pt-5">
          {learningOutboxLoading ? <LoadingState title="Đang tải sự kiện học tập..." /> : learningOutboxError ? (
            <ErrorState title="Chưa tải được hàng đợi học tập" description={learningOutboxError} onRetry={() => void fetchLearningOutbox()} />
          ) : learningOutbox.length === 0 ? (
            <EmptyState icon={Terminal} compact title="Không có sự kiện học tập cần khôi phục" description="Chưa có sự kiện nào hết số lần gửi tự động." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader><TableRow><TableHead>Sự kiện</TableHead><TableHead>Loại sự kiện</TableHead><TableHead>Mã lỗi</TableHead><TableHead>Lần thử</TableHead><TableHead>Trace ID</TableHead><TableHead className="min-w-72">Lý do khôi phục</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader>
                <TableBody>
                  {learningOutbox.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">
                        <p>{item.id.slice(0, 12)}</p>
                        <p className="mt-1 max-w-36 truncate text-[10px] text-muted-foreground" title={item.traceId ?? ''}>{item.traceId ?? '—'}</p>
                      </TableCell>
                      <TableCell className="text-xs">{eventLabel(item.topic)}</TableCell>
                      <TableCell><StatusBadge status={item.errorCode} size="sm" /></TableCell>
                      <TableCell>{item.attemptCount}</TableCell>
                      <TableCell className="max-w-36 truncate font-mono text-xs" title={item.traceId ?? ''}>{item.traceId ?? '—'}</TableCell>
                      <TableCell>
                        <Input
                          aria-label={`Lý do khôi phục Learning ${item.id}`}
                          value={learningOutboxReasons[item.id] ?? ''}
                          onChange={(event) => setLearningOutboxReasons((current) => ({ ...current, [item.id]: event.target.value }))}
                          placeholder="Tối thiểu 10 ký tự"
                        />
                      </TableCell>
                      <TableCell>
                        <Button size="sm" disabled={actionLoading || (learningOutboxReasons[item.id]?.trim().length ?? 0) < 10} onClick={() => void handleLearningOutboxRequeue(item.id)}>
                          Thử lại
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {pendingCount > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-4 shadow-xs">
          <AlertTriangle className="size-5 text-amber-600 shrink-0" />
          <p className="text-sm font-semibold text-amber-900">
            Có <strong>{pendingCount}</strong> sự kiện đang chờ xử lý.
          </p>
        </div>
      )}

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base font-bold text-foreground">Sự kiện thất bại</CardTitle>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={autoRefresh} onChange={(event) => setAutoRefresh(event.target.checked)} className="rounded border-zinc-300" />
                Tự động làm mới (15s)
              </label>
              <Button variant="outline" size="sm" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs" onClick={fetchEvents}>
                <RefreshCw className="size-3.5 mr-1" /> Làm mới
              </Button>
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:max-w-2xl lg:grid-cols-2">
            <div className="min-w-0">
              <Select
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { label: 'Tất cả trạng thái', value: '' },
                  { label: 'Chờ xử lý', value: 'PENDING' },
                  { label: 'Thử lại thất bại', value: 'FAILED_AGAIN' },
                  { label: 'Đã xử lý lại', value: 'REPLAYED' },
                  { label: 'Đã thử lại', value: 'RETRIED' },
                  { label: 'Đã xử lý', value: 'RESOLVED' },
                  { label: 'Bỏ qua', value: 'IGNORED' },
                ]}
              />
            </div>
            <div className="min-w-0">
              <Select
                aria-label="Lọc theo loại sự kiện"
                value={topicFilter}
                onChange={(event) => setTopicFilter(event.target.value)}
                options={[
                  { label: 'Tất cả loại sự kiện', value: '' },
                  ...TOPIC_OPTIONS.map((topic) => ({ label: eventLabel(topic), value: topic })),
                ]}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải sự kiện lỗi..." />
          ) : events.length === 0 ? (
            <EmptyState
              icon={Terminal}
              title="Chưa ghi nhận sự kiện lỗi trong truy vấn này"
              description="Kiểm tra thêm hàng đợi Dead-Letter chuyên biệt và trạng thái đối soát bên trên trước khi kết luận sức khỏe hệ thống."
            />
          ) : (
            <Table role="table" aria-label="Sự kiện thất bại" className="block lg:table lg:table-fixed">
              <TableHeader className="hidden lg:table-header-group">
                <TableRow>
                  <TableHead scope="col" className="w-[48%]">Sự kiện</TableHead>
                  <TableHead scope="col" className="w-[22%]">Trạng thái</TableHead>
                  <TableHead scope="col">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody role="rowgroup" className="block lg:table-row-group">
                {events.map((event) => (
                  <TableRow key={event.id} role="row" className="grid min-w-0 grid-cols-1 lg:table-row">
                    <TableCell role="cell" className="min-w-0 pb-2 align-top lg:pb-4">
                      <p className="font-semibold">{eventLabel(event.topic)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{ownerLabel(event.consumerId)}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Trace ID <code className="break-all">{event.traceId ?? '—'}</code>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">Mã lỗi <code className="break-all">{event.errorCode}</code></p>
                    </TableCell>
                    <TableCell role="cell" className="min-w-0 py-2 align-top lg:py-4">
                      <StatusBadge status={event.status} size="sm" />
                      <p className="mt-1 text-xs text-muted-foreground">{event.retryCount ?? 0} lần thử lại</p>
                      <p className="mt-1 text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleDateString('vi-VN')}</p>
                    </TableCell>
                    <TableCell role="cell" className="min-w-0 pt-2 align-top lg:pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => void handleViewPayload(event.id)}>
                          <Eye className="size-3" /> Xem
                        </Button>
                        {['PENDING', 'FAILED_AGAIN'].includes(event.status) && (
                          <>
                            {event.status === 'UNKNOWN' || /UNKNOWN/i.test(event.errorCode) ? (
                              <Badge variant="danger">Chặn thử lại (Bất định)</Badge>
                            ) : (
                              <Button size="sm" disabled={actionLoading} onClick={() => setEventAction({ eventId: event.id, status: 'RETRY' })}>
                                <Play className="size-3" /> Thử lại
                              </Button>
                            )}
                            <div className="w-36 max-w-full">
                              <Select
                                aria-label="Thao tác xử lý"
                                disabled={actionLoading}
                                className="h-8 py-1 text-xs"
                                value=""
                                onChange={(selectEvent) => {
                                  const status = selectEvent.target.value;
                                  if (status === 'RESOLVED' || status === 'IGNORED') {
                                    setEventAction({ eventId: event.id, status });
                                  }
                                }}
                                options={[
                                  { label: 'Xử lý khác', value: '' },
                                  { label: 'Đã xử lý', value: 'RESOLVED' },
                                  { label: 'Bỏ qua', value: 'IGNORED' },
                                ]}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-white/50 pt-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Trang {pagination.page} / {pagination.totalPages} ({pagination.total} kết quả)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page <= 1} onClick={() => setPage((prev) => prev - 1)}>
                  <ChevronLeft className="size-4 mr-1" /> Trước
                </Button>
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page >= pagination.totalPages} onClick={() => setPage((prev) => prev + 1)}>
                  Sau <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AdminDrawer
        open={payloadModal.isOpen}
        onOpenChange={(open) => {
          if (!open) setPayloadModal({ isOpen: false, event: null });
        }}
        title="Chi tiết sự kiện"
        subtitle={payloadModal.event ? eventLabel(payloadModal.event.topic) : undefined}
        entityId={payloadModal.event?.eventId}
      >
        {payloadLoading ? (
          <div className="flex items-center justify-center py-12">
            <RotateCcw className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : payloadModal.event ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Loại sự kiện</p>
                <p className="text-sm">{eventLabel(payloadModal.event.topic)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Trạng thái</p>
                <StatusBadge status={payloadModal.event.status} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Bộ phận xử lý</p>
                <p>{ownerLabel(payloadModal.event.consumerId)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Mã sự kiện</p>
                <code className="break-all text-xs">{payloadModal.event.eventId}</code>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Trace ID</p>
                <code className="break-all text-xs">{payloadModal.event.traceId ?? '—'}</code>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Lần thử</p>
                <p>{payloadModal.event.retryCount ?? 0}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Ngày tạo</p>
                <p>{new Date(payloadModal.event.createdAt).toLocaleString('vi-VN')}</p>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Mã lỗi</p>
              <StatusBadge status={payloadModal.event.errorCode} />
              <p className="mt-2 text-xs text-muted-foreground">Payload được giữ trong service sở hữu và không hiển thị trên giao diện Admin.</p>
            </div>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">Không tải được dữ liệu.</p>
        )}
      </AdminDrawer>

      {eventAction && (
        <ConfirmDialog
          isOpen
          onClose={() => setEventAction(null)}
          onConfirm={submitEventAction}
          title={EVENT_ACTIONS[eventAction.status].title}
          message={EVENT_ACTIONS[eventAction.status].message}
          variant={eventAction.status === 'IGNORED' ? 'danger' : 'default'}
          loading={actionLoading}
        />
      )}
    </div>
  );
}
