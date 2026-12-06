'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import {
  getAdminNotificationHistoryAction,
  retryAdminNotificationAction,
  type AdminNotificationHistoryDto,
  type PaginationDto,
} from '@/app/actions/admin';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import {
  AdminDataState,
  AdminMetricCard,
  AdminPaginationBar,
  AdminToolbar,
} from '@/components/admin/admin-primitives';
import { AdminNotificationBroadcastPanel } from '@/components/admin/admin-notification-broadcast-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

const TYPE_OPTIONS = [
  { label: 'Tất cả loại', value: '' },
  { label: 'ADMIN_BROADCAST', value: 'ADMIN_BROADCAST' },
  { label: 'SYSTEM', value: 'SYSTEM' },
  { label: 'PAYMENT_SUCCESS', value: 'PAYMENT_SUCCESS' },
  { label: 'ENROLLMENT_CREATED', value: 'ENROLLMENT_CREATED' },
  { label: 'COURSE_COMPLETED', value: 'COURSE_COMPLETED' },
  { label: 'EARNING_AVAILABLE', value: 'EARNING_AVAILABLE' },
  { label: 'EARNING_HELD', value: 'EARNING_HELD' },
  { label: 'PAYOUT_UPDATED', value: 'PAYOUT_UPDATED' },
  { label: 'SUPPORT_CASE_UPDATED', value: 'SUPPORT_CASE_UPDATED' },
  { label: 'MODERATION_DECISION', value: 'MODERATION_DECISION' },
  { label: 'QA_QUESTION_CREATED', value: 'QA_QUESTION_CREATED' },
  { label: 'QA_ANSWER_CREATED', value: 'QA_ANSWER_CREATED' },
  { label: 'CREATOR_LEARNING_REMINDER', value: 'CREATOR_LEARNING_REMINDER' },
  { label: 'CREATOR_APPLICATION', value: 'CREATOR_APPLICATION' },
  { label: 'CREATOR_CREDENTIAL', value: 'CREATOR_CREDENTIAL' },
  { label: 'CREATOR_PATH_SUBMITTED', value: 'CREATOR_PATH_SUBMITTED' },
];

function notificationStatusLabel(item: AdminNotificationHistoryDto): string {
  if (item.status === 'MOCKED') return 'Dev Sink (Mock)';
  if (item.status === 'SENT') return item.channel === 'EMAIL' ? 'Đã gửi' : 'Đã ghi nhận';
  if (item.status === 'FAILED') return 'Thất bại';
  if (item.status === 'PENDING') return 'Chờ xử lý';
  return item.status;
}

function canRetryNotification(item: AdminNotificationHistoryDto): boolean {
  if (item.status !== 'FAILED' || item.channel !== 'EMAIL') return false;
  if (item.sourceService === 'auth-service' || item.metadata?.securityEventType) return false;
  if (item.lastError === 'EMAIL_DELIVERY_UNCERTAIN') return false;
  return (
    item.type === 'PAYMENT_SUCCESS'
    || item.type === 'ENROLLMENT_CREATED'
    || item.type === 'ADMIN_BROADCAST'
    || (item.type === 'SYSTEM' && (item.sourceResourceType === 'ADMIN_DIRECT' || item.metadata?.directMessage === true))
  );
}

export default function AdminNotificationsPage() {
  const [items, setItems] = useState<AdminNotificationHistoryDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadHistory = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getAdminNotificationHistoryAction({
        page,
        limit: 20,
        channel: channelFilter || undefined,
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        search: search.trim() || undefined,
        includeBroadcasts: true,
      });
      if (seq !== requestSeqRef.current) return;
      if (result.success && result.data) {
        setItems(result.data.items);
        setPagination(result.data.pagination);
      } else {
        setError(result.message || 'Không tải được lịch sử thông báo.');
      }
    } catch {
      if (seq === requestSeqRef.current) {
        setError('Không tải được lịch sử thông báo.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, channelFilter, statusFilter, typeFilter, search]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function handleRetry(id: string) {
    if (retryingId) return;
    setRetryingId(id);
    try {
      const res = await retryAdminNotificationAction(id);
      if (res.success && res.data) {
        toast('success',
          res.data.status === 'MOCKED'
            ? 'Đã chuyển lại email qua Dev Sink (Mock).'
            : 'Đã thử gửi lại thông báo thành công.',
        );
        await loadHistory();
      } else {
        toast('error', res.message || 'Chưa thể thử gửi lại thông báo.');
      }
    } catch {
      toast('error', 'Chưa thể thử gửi lại thông báo. Vui lòng thử lại.');
    } finally {
      setRetryingId(null);
    }
  }

  const summary = useMemo(() => {
    const recorded = items.filter((item) => item.status === 'SENT' || item.status === 'MOCKED').length;
    const failed = items.filter((item) => item.status === 'FAILED').length;
    const email = items.filter((item) => item.channel === 'EMAIL').length;
    return { recorded, failed, email };
  }, [items]);

  const isFiltered = Boolean(search.trim() || channelFilter || statusFilter || typeFilter);

  return (
    <div className="space-y-6 pb-4">
      <AdminPageHeader
        eyebrow="Vận hành · Thông báo"
        title="Phát thông báo & Lịch sử"
        description="Phát thông báo In-app / Email (Dev Sink trong môi trường phát triển), gửi trực tiếp và theo dõi toàn bộ lịch sử gửi."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminMetricCard
          label="Tổng bản ghi (theo bộ lọc)"
          value={pagination?.total ?? items.length}
          loading={loading && items.length === 0}
          icon={<Bell className="size-4" />}
        />
        <AdminMetricCard
          label="Đã ghi nhận / Dev Sink (trang này)"
          value={summary.recorded}
          loading={loading && items.length === 0}
          icon={<CheckCircle2 className="size-4" />}
        />
        <AdminMetricCard
          label="Lỗi gửi (trang này)"
          value={summary.failed}
          loading={loading && items.length === 0}
          icon={<AlertTriangle className="size-4" />}
        />
        <AdminMetricCard
          label="Kênh Email (trang này)"
          value={summary.email}
          loading={loading && items.length === 0}
          icon={<Mail className="size-4" />}
        />
      </div>

      <AdminNotificationBroadcastPanel onDelivered={() => void loadHistory()} />

      <AdminToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo tiêu đề, User ID hoặc mã thông báo..."
        filters={
          <>
            <SoftSelect
              aria-label="Lọc kênh thông báo"
              size="sm"
              value={channelFilter}
              onValueChange={(val) => {
                setChannelFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả kênh', value: '' },
                { label: 'In-app', value: 'IN_APP' },
                { label: 'Email', value: 'EMAIL' },
              ]}
            />
            <SoftSelect
              aria-label="Lọc trạng thái thông báo"
              size="sm"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                { label: 'Đã ghi nhận / Đã gửi (SENT)', value: 'SENT' },
                { label: 'Dev Sink (MOCKED)', value: 'MOCKED' },
                { label: 'Chờ xử lý (PENDING)', value: 'PENDING' },
                { label: 'Thất bại (FAILED)', value: 'FAILED' },
              ]}
            />
            <SoftSelect
              aria-label="Lọc loại thông báo"
              size="sm"
              value={typeFilter}
              onValueChange={(val) => {
                setTypeFilter(val);
                setPage(1);
              }}
              options={TYPE_OPTIONS}
            />
          </>
        }
        activeChips={[
          ...(search.trim()
            ? [{ key: 'search', label: `Từ khóa: ${search.trim()}`, onRemove: () => { setSearch(''); setPage(1); } }]
            : []),
          ...(channelFilter
            ? [{ key: 'channel', label: `Kênh: ${channelFilter}`, onRemove: () => { setChannelFilter(''); setPage(1); } }]
            : []),
          ...(statusFilter
            ? [{ key: 'status', label: `Trạng thái: ${statusFilter}`, onRemove: () => { setStatusFilter(''); setPage(1); } }]
            : []),
          ...(typeFilter
            ? [{ key: 'type', label: `Loại: ${typeFilter}`, onRemove: () => { setTypeFilter(''); setPage(1); } }]
            : []),
        ]}
        onReset={() => {
          setSearch('');
          setChannelFilter('');
          setStatusFilter('');
          setTypeFilter('');
          setPage(1);
        }}
      />

      <AdminDataState
        loading={loading}
        error={error}
        onRetry={() => void loadHistory()}
        empty={!loading && !error && items.length === 0}
        isFiltered={isFiltered}
        onClearFilters={() => {
          setSearch('');
          setChannelFilter('');
          setStatusFilter('');
          setTypeFilter('');
          setPage(1);
        }}
      >
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Danh sách thông báo</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Mã tham chiếu và trạng thái chi tiết từng kênh gửi (bao gồm Broadcast, Direct và thông báo sự kiện).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table className="min-w-[920px]" aria-label="Danh sách lịch sử thông báo">
              <TableHeader>
                <TableRow className="border-b border-white/50 hover:bg-transparent">
                  <TableHead className="text-xs">Thông báo</TableHead>
                  <TableHead className="text-xs">Người nhận</TableHead>
                  <TableHead className="text-xs">Loại</TableHead>
                  <TableHead className="text-xs">Kênh</TableHead>
                  <TableHead className="text-xs">Trạng thái</TableHead>
                  <TableHead className="text-xs">Trace / Event ID</TableHead>
                  <TableHead className="text-xs">Thời gian</TableHead>
                  <TableHead className="text-right text-xs">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id} className="border-b border-white/40 align-top hover:bg-white/50">
                    <TableCell className="max-w-[300px]">
                      <p className="font-semibold text-foreground">{item.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.userId.slice(0, 12)}…
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-foreground">{item.type}</TableCell>
                    <TableCell className="text-xs font-semibold text-muted-foreground">
                      <span>{item.channel}</span>
                      {item.channel === 'IN_APP' && (
                        <span className="mt-0.5 block text-[11px] font-normal">
                          {item.readAt ? 'Đã đọc' : 'Chưa đọc'}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={item.status === 'MOCKED' ? 'IN_PROGRESS' : item.status === 'SENT' ? 'ACTIVE' : item.status}
                        customLabel={notificationStatusLabel(item)}
                        size="sm"
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.traceId || item.eventId || '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {ICT_DATE_TIME.format(new Date(item.createdAt))}
                    </TableCell>
                    <TableCell className="text-right">
                      {canRetryNotification(item) ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={retryingId === item.id}
                          onClick={() => void handleRetry(item.id)}
                          className="h-8 gap-1.5 text-xs"
                        >
                          <RefreshCw className={`size-3.5 ${retryingId === item.id ? 'animate-spin' : ''}`} />
                          {retryingId === item.id ? 'Đang thử…' : 'Thử lại'}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </AdminDataState>

      {pagination && (
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          itemLabel="thông báo"
          loading={loading}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
