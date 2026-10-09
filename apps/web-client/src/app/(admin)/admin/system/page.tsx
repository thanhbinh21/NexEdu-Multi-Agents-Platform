'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, Play, RefreshCw, RotateCcw, Terminal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { toast } from '@/components/ui/toast';
import {
  getAdminFailedEvent,
  getAdminFailedEvents,
  getAdminFailedEventStats,
  resolveAdminFailedEvent,
  retryAdminFailedEvent,
} from '@/app/actions/admin';
import type { AdminFailedEventDto, AdminFailedEventStatsDto, PaginationDto } from '@/app/actions/admin/types';

const TOPIC_OPTIONS = [
  'payment.order.completed',
  'payment.order.completed.retry-5s',
  'payment.order.completed.retry-30s',
  'payment.order.completed.retry-1m',
  'learning.enrollment.created',
  'system.dead-letter',
];

export default function AdminSystemEventsPage() {
  const [events, setEvents] = useState<AdminFailedEventDto[]>([]);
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
      setError(eventsRes.message || 'Không thể tải danh sách sự kiện lỗi.');
    }
    if (statsRes.success) setStats(statsRes.data);
    setLoading(false);
  }, [page, statusFilter, topicFilter]);

  useEffect(() => {
    return scheduleTask(() => void fetchEvents());
  }, [fetchEvents]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [statusFilter, topicFilter]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(fetchEvents, 15000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, fetchEvents]);

  async function handleViewPayload(eventId: string) {
    setPayloadLoading(true);
    setPayloadModal({ isOpen: true, event: null });
    const result = await getAdminFailedEvent(eventId);
    if (result.success && result.data) setPayloadModal({ isOpen: true, event: result.data });
    setPayloadLoading(false);
  }

  function handleRetry(eventId: string) {
    setConfirmDialog({
      isOpen: true,
      title: 'Thử lại sự kiện',
      message: 'Bạn có chắc muốn đưa sự kiện này vào luồng xử lý lại?',
      variant: 'default',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const result = await retryAdminFailedEvent(eventId);
          if (result.success) {
            const retryResult = result.data?.result === 'ENROLLMENT_CREATED'
              ? 'Enrollment created'
              : 'Enrollment already exists';
            toast('success', `Retry thành công: ${retryResult}`);
            void fetchEvents();
            return true;
          }
          toast('error', 'Retry thất bại', result.message || 'Vui lòng thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
  }

  function handleResolve(eventId: string, status: string) {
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
          const result = await resolveAdminFailedEvent(eventId, status);
          if (result.success) {
            toast('success', status === 'IGNORED' ? 'Đã bỏ qua sự kiện' : 'Đã đánh dấu xử lý');
            void fetchEvents();
            return true;
          }
          toast('error', 'Cập nhật sự kiện thất bại', result.message || 'Vui lòng thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
  }

  const pendingCount = stats?.pendingCount ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hệ thống"
        title="Sự kiện lỗi hệ thống"
        description="Theo dõi và xử lý các sự kiện thất bại từ learning-service và Kafka DLQ."
        variant="workspace"
      />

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
                aria-label="Lọc theo topic"
                value={topicFilter}
                onChange={(event) => setTopicFilter(event.target.value)}
                options={[
                  { label: 'Tất cả topic', value: '' },
                  ...TOPIC_OPTIONS.map((t) => ({ label: t, value: t })),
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
                    <TableHead className="font-bold text-muted-foreground">Topic</TableHead>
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
                      <TableCell className="align-top font-mono text-xs">
                        <span className="rounded-md border border-white/70 bg-white/80 px-2 py-0.5 text-foreground font-semibold">
                          {event.topic}
                        </span>
                      </TableCell>
                      <TableCell className="align-top max-w-64 truncate text-xs text-muted-foreground">
                        {event.errorMessage || event.error || '-'}
                      </TableCell>
                      <TableCell className="align-top"><StatusBadge status={event.status} size="sm" /></TableCell>
                      <TableCell className="align-top text-center text-xs font-bold text-foreground">{event.retryCount ?? 0}</TableCell>
                      <TableCell className="align-top text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleDateString('vi-VN')}</TableCell>
                      <TableCell className="align-top text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="ghost" size="sm" className="rounded-xl text-xs font-semibold" onClick={() => handleViewPayload(event.id)}>
                            <Eye className="size-3 mr-1" /> Xem
                          </Button>
                          {event.status === 'PENDING' && (
                            <>
                              <Button variant="outline" size="sm" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs" onClick={() => handleRetry(event.id)}>
                                <Play className="size-3 mr-1" /> Thử lại
                              </Button>
                              <div className="w-24 text-left">
                                <Select
                                  aria-label="Thao tác xử lý"
                                  className="h-8 text-xs rounded-xl"
                                  value=""
                                  onChange={(selectEvent) => {
                                    if (selectEvent.target.value) handleResolve(event.id, selectEvent.target.value);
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
                      <p className="text-xs font-semibold uppercase text-muted-foreground">Topic</p>
                      <code className="text-sm">{payloadModal.event.topic}</code>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase text-muted-foreground">Trạng thái</p>
                      <StatusBadge status={payloadModal.event.status} />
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
                  {payloadModal.event.errorMessage && (
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Lỗi</p>
                      <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{payloadModal.event.errorMessage}</p>
                    </div>
                  )}
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Payload</p>
                    <pre className="max-h-72 overflow-auto rounded-lg bg-zinc-900 p-4 text-xs text-zinc-100">
                      {JSON.stringify(payloadModal.event.payload ?? payloadModal.event, null, 2)}
                    </pre>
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
