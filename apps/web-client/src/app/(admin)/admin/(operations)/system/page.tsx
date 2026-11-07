'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, Play, RefreshCw, RotateCcw, Terminal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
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

export default function AdminSystemEventsPage() {
  const [events, setEvents] = useState<AdminFailedEventDto[]>([]);
  const [paymentOutbox, setPaymentOutbox] = useState<AdminPaymentOutboxDto[]>([]);
  const [learningOutbox, setLearningOutbox] = useState<AdminLearningOutboxDto[]>([]);
  const [outboxReasons, setOutboxReasons] = useState<Record<string, string>>({});
  const [learningOutboxReasons, setLearningOutboxReasons] = useState<Record<string, string>>({});
  const [outboxLoading, setOutboxLoading] = useState(false);
  const [learningOutboxLoading, setLearningOutboxLoading] = useState(false);
  const [eventReasons, setEventReasons] = useState<Record<string, string>>({});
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
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | boolean | Promise<void | boolean>;
    variant: 'danger' | 'default';
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchPaymentOutbox = useCallback(async () => {
    setOutboxLoading(true);
    const result = await getAdminFailedPaymentOutboxAction();
    if (result.success && result.data) setPaymentOutbox(result.data);
    setOutboxLoading(false);
  }, []);

  const fetchLearningOutbox = useCallback(async () => {
    setLearningOutboxLoading(true);
    const result = await getAdminFailedLearningOutboxAction();
    if (result.success && result.data) setLearningOutbox(result.data);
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

  function handleRetry(eventId: string, reason: string) {
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      toast('error', 'Cần bổ sung lý do', 'Nhập lý do xử lý từ 10 đến 500 ký tự.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Thử lại sự kiện',
      message: 'Bạn có chắc muốn đưa sự kiện này vào luồng xử lý lại?',
      variant: 'default',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const result = await retryAdminFailedEvent(eventId, reason.trim());
          if (result.success) {
      toast('success', 'Đã xử lý lại sự kiện', 'Kết quả xử lý đã được xác minh.');
            void fetchEvents();
            return true;
          }
          toast('error', 'Chưa phát lại được sự kiện', 'Kiểm tra trạng thái sự kiện rồi thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
  }

  function handleResolve(eventId: string, status: string, reason: string) {
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      toast('error', 'Cần bổ sung lý do', 'Nhập lý do xử lý từ 10 đến 500 ký tự.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: status === 'IGNORED' ? 'Bỏ qua sự kiện lỗi' : 'Đánh dấu đã xử lý',
      message: status === 'IGNORED'
        ? 'Bạn có chắc muốn bỏ qua sự kiện này? Chỉ dùng khi đã xác nhận sự kiện không cần xử lý lại.'
        : 'Bạn có chắc sự kiện này đã được xử lý thủ công?',
      variant: status === 'IGNORED' ? 'danger' : 'default',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const result = await resolveAdminFailedEvent(eventId, status, reason.trim());
          if (result.success) {
            toast('success', status === 'IGNORED' ? 'Đã bỏ qua sự kiện' : 'Đã đánh dấu xử lý');
            void fetchEvents();
            return true;
          }
          toast('error', 'Chưa cập nhật được sự kiện', 'Tải lại danh sách rồi thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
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
          {outboxLoading ? <LoadingState title="Đang tải sự kiện thanh toán..." /> : paymentOutbox.length === 0 ? (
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
          {learningOutboxLoading ? <LoadingState title="Đang tải sự kiện học tập..." /> : learningOutbox.length === 0 ? (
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
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={autoRefresh} onChange={(event) => setAutoRefresh(event.target.checked)} className="rounded border-zinc-300" />
                Tự động làm mới (15s)
              </label>
              <Button variant="outline" size="sm" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs" onClick={fetchEvents}>
                <RefreshCw className="size-3.5 mr-1" /> Làm mới
              </Button>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <div className="w-full sm:w-56">
              <Select
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { label: 'Tất cả trạng thái', value: '' },
                  { label: 'Chờ xử lý', value: 'PENDING' },
                  { label: 'Đã thử lại', value: 'RETRIED' },
                  { label: 'Đã xử lý', value: 'RESOLVED' },
                  { label: 'Bỏ qua', value: 'IGNORED' },
                ]}
              />
            </div>
            <div className="w-full sm:w-64">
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
              title="Không có sự kiện lỗi nào"
              description="Hệ thống vận hành bình thường, không có lỗi cần xử lý."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Lý do</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Loại sự kiện</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Bộ phận xử lý</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trace ID</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Lỗi</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground text-center">Thử lại</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Ngày tạo</TableHead>
                    <TableHead className="font-bold text-muted-foreground text-right">Hành động</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => (
                    <TableRow key={event.id} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell className="min-w-64">
                        <Input
                          aria-label={`Lý do xử lý ${event.id}`}
                          value={eventReasons[event.id] ?? ''}
                          onChange={(inputEvent) => setEventReasons((current) => ({ ...current, [event.id]: inputEvent.target.value }))}
                          placeholder="Tối thiểu 10 ký tự"
                          maxLength={500}
                        />
                      </TableCell>
                      <TableCell className="align-top font-mono text-xs">
                        <span className="rounded-md border border-white/70 bg-white/80 px-2 py-0.5 text-foreground font-semibold">
                          {eventLabel(event.topic)}
                        </span>
                      </TableCell>
                      <TableCell className="align-top text-xs">{ownerLabel(event.consumerId)}</TableCell>
                      <TableCell className="align-top max-w-36 truncate font-mono text-xs" title={event.traceId ?? ''}>{event.traceId ?? '—'}</TableCell>
                      <TableCell className="align-top max-w-64 truncate text-xs text-muted-foreground">
                        {event.errorCode}
                      </TableCell>
                      <TableCell className="align-top"><StatusBadge status={event.status} size="sm" /></TableCell>
                      <TableCell className="align-top text-center text-xs font-bold text-foreground">{event.retryCount ?? 0}</TableCell>
                      <TableCell className="align-top text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleDateString('vi-VN')}</TableCell>
                      <TableCell className="align-top text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="ghost" size="sm" className="rounded-xl text-xs font-semibold" onClick={() => handleViewPayload(event.id)}>
                            <Eye className="size-3 mr-1" /> Xem
                          </Button>
                          {['PENDING', 'FAILED_AGAIN'].includes(event.status) && (
                            <>
                              <Button variant="outline" size="sm" disabled={actionLoading || (eventReasons[event.id]?.trim().length ?? 0) < 10} className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs" onClick={() => handleRetry(event.id, eventReasons[event.id] ?? '')}>
                                <Play className="size-3 mr-1" /> Thử lại
                              </Button>
                              <div className="w-24 text-left">
                                <Select
                                  aria-label="Thao tác xử lý"
                                  disabled={actionLoading || (eventReasons[event.id]?.trim().length ?? 0) < 10}
                                  className="h-8 text-xs rounded-xl"
                                  value=""
                                  onChange={(selectEvent) => {
                                    if (selectEvent.target.value) handleResolve(event.id, selectEvent.target.value, eventReasons[event.id] ?? '');
                                  }}
                                  options={[
                                    { label: 'Xử lý...', value: '' },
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
            </div>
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

      {payloadModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setPayloadModal({ isOpen: false, event: null })}>
          <div className="mx-4 max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-white/60 bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h3 className="text-lg font-bold">Chi tiết sự kiện</h3>
              <button onClick={() => setPayloadModal({ isOpen: false, event: null })} className="rounded-lg p-1 hover:bg-zinc-100" aria-label="Đóng">
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-6">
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
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        loading={actionLoading}
      />
    </div>
  );
}
