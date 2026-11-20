'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Info, Receipt, RotateCcw, Search, ShoppingCart, CircleDollarSign, Clock3, BadgeCheck, RefreshCw } from 'lucide-react';
import {
  getAdminOrdersAction,
  type AdminOrderDto,
  type AdminOrderStatus,
  type AdminOrdersResultDto,
} from '@/app/actions/admin';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart, type AdminTimeSeries } from '@/components/admin/AdminTimeSeriesChart';
import { RefundOrderButton } from '@/components/admin/RefundOrderButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { MetricCard } from '@/components/ui/metric-card';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
  type AdminTimeFilterValue,
} from '@/lib/admin-time';

type OrderStatusFilter = 'ALL' | AdminOrderStatus;

const STATUS_FILTERS: { value: OrderStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ thanh toán' },
  { value: 'COMPLETED', label: 'Hoàn tất' },
  { value: 'FAILED', label: 'Thất bại' },
  { value: 'EXPIRED', label: 'Hết hạn' },
  { value: 'REFUNDED', label: 'Hoàn tiền' },
];

const ORDER_STATUS_SERIES: AdminTimeSeries[] = [
  { key: 'pending', label: 'Chờ thanh toán', colorToken: 'warning' },
  { key: 'completed', label: 'Hoàn tất', colorToken: 'success' },
  { key: 'failed', label: 'Thất bại', colorToken: 'destructive' },
  { key: 'expired', label: 'Hết hạn', colorToken: 'info' },
  { key: 'refunded', label: 'Hoàn tiền', colorToken: 'primary' },
];

function formatVnd(value: number) {
  return `${value.toLocaleString('vi-VN')} đ`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function getOrderTitle(order: AdminOrderDto) {
  const title = order.productTitle?.trim() || order.courseTitle?.trim();
  if (title) return title;
  if (order.productType === 'CREATOR_PATH') return 'Lộ trình Creator';
  return order.courseId ? `${order.courseId.slice(0, 12)}…` : 'Khóa học';
}

function statusDescription(status: OrderStatusFilter): string {
  if (status === 'ALL') return 'Không có đơn hàng nào khớp với khoảng thời gian và bộ lọc hiện tại.';
  const label = STATUS_FILTERS.find((item) => item.value === status)?.label.toLowerCase();
  return `Không tìm thấy đơn hàng ${label ?? 'phù hợp'} trong khoảng thời gian đã chọn.`;
}

export default function AdminOrdersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsValue = searchParams.toString();
  const filter = useMemo(
    () => parseAdminTimeFilter(new URLSearchParams(searchParamsValue)),
    [searchParamsValue],
  );
  const timeRange = useMemo(() => resolveAdminTimeRange(filter), [filter]);

  const [orders, setOrders] = useState<AdminOrderDto[]>([]);
  const [summary, setSummary] = useState<AdminOrdersResultDto['summary'] | null>(null);
  const [statusTimeline, setStatusTimeline] = useState<AdminOrdersResultDto['statusTimeline']>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      setLoading(true);
      setHasError(false);
      setOrders([]);
      setSummary(null);
      setStatusTimeline([]);

      try {
        const result = await getAdminOrdersAction({
          page,
          limit: 20,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          userId: search || undefined,
          from: timeRange.from,
          to: timeRange.to,
          toExclusive: true,
          interval: timeRange.interval,
        });
        if (!active) return;
        if (result.success && result.data) {
          setOrders(result.data.orders);
          setSummary(result.data.summary);
          setStatusTimeline(result.data.statusTimeline);
          setPagination(result.data.pagination);
        } else {
          setHasError(true);
        }
      } catch {
        if (active) setHasError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOrders();
    return () => { active = false; };
  }, [page, retryCount, search, statusFilter, timeRange.from, timeRange.interval, timeRange.to]);

  const updateFilter = (value: AdminTimeFilterValue) => {
    const query = serializeAdminTimeFilter(value, searchParamsValue);
    query.delete('page');
    router.replace(query.toString() ? `${pathname}?${query}` : pathname, { scroll: false });
    setPage(1);
  };

  function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  const statusCounts = summary?.byStatus;
  const timelineByBucket = new Map(statusTimeline.map((item) => [item.bucketKey, item]));
  const chartData = timeRange.buckets.map((bucket) => {
    const item = timelineByBucket.get(bucket.key);
    return {
      bucketKey: bucket.key,
      values: {
        pending: item?.pending ?? 0,
        completed: item?.completed ?? 0,
        failed: item?.failed ?? 0,
        expired: item?.expired ?? 0,
        refunded: item?.refunded ?? 0,
      },
    };
  });
  const totalPages = Math.max(1, pagination.totalPages);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tài chính"
        title="Quản lý đơn thanh toán"
        description="Theo dõi đơn thanh toán theo ngày tạo và trạng thái hiện tại."
        variant="workspace"
        className="py-2 md:py-3"
      />

      <AdminTimeFilter
        value={filter}
        onApply={updateFilter}
        onReset={() => updateFilter(getDefaultAdminTimeFilter())}
        disabled={loading}
      />

      <section aria-label="Lọc đơn hàng" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={statusFilter === item.value}
              onClick={() => { setStatusFilter(item.value); setPage(1); }}
              className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${statusFilter === item.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleSearch} className="flex w-full gap-2 sm:w-auto">
          <Input
            aria-label="Tìm theo mã người mua"
            placeholder="Tìm theo mã người mua..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="h-10 min-w-0 rounded-xl text-sm sm:w-56"
          />
          <Button type="submit" size="sm" variant="outline" className="h-10 gap-1.5 rounded-xl" disabled={loading}>
            <Search className="size-4" />
            Tìm
          </Button>
          {search && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-10 rounded-xl"
              onClick={() => { setSearch(''); setSearchInput(''); setPage(1); }}
              disabled={loading}
            >
              Xóa lọc
            </Button>
          )}
        </form>
      </section>

      {hasError ? (
        <ErrorState
          title="Chưa thể tải danh sách đơn hàng"
          description="Hãy thử tải lại. Nếu tình trạng tiếp diễn, vui lòng quay lại sau."
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      ) : (
        <>
          <section aria-label="Tóm tắt đơn hàng" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label="Tổng đơn"
              value={(summary?.totalOrders ?? 0).toLocaleString('vi-VN')}
              hint="Khớp bộ lọc hiện tại"
              icon={<ShoppingCart className="size-5" />}
              tone="default"
              loading={loading}
            />
            <MetricCard
              label="Tổng giá trị đơn"
              value={formatVnd(summary?.totalAmount ?? 0)}
              hint="Không đồng nghĩa doanh thu đã thu"
              icon={<CircleDollarSign className="size-5" />}
              tone="primary"
              loading={loading}
            />
            <MetricCard
              label="Hoàn tất"
              value={(statusCounts?.COMPLETED ?? 0).toLocaleString('vi-VN')}
              hint="Trạng thái đơn hiện tại"
              icon={<BadgeCheck className="size-5" />}
              tone="success"
              loading={loading}
            />
            <MetricCard
              label="Chờ thanh toán"
              value={(statusCounts?.PENDING ?? 0).toLocaleString('vi-VN')}
              hint="Trạng thái đơn hiện tại"
              icon={<Clock3 className="size-5" />}
              tone="warning"
              loading={loading}
            />
            <MetricCard
              label="Đã hoàn tiền"
              value={(statusCounts?.REFUNDED ?? 0).toLocaleString('vi-VN')}
              hint="Trạng thái đơn hiện tại"
              icon={<RefreshCw className="size-5" />}
              tone="info"
              loading={loading}
            />
          </section>

          <section aria-labelledby="orders-status-heading" className="space-y-3">
            <SectionHeader
              id="orders-status-heading"
              title="Diễn biến trạng thái đơn"
              description="Số đơn theo ngày tạo, áp dụng cùng bộ lọc thời gian, trạng thái và mã người mua."
              className="pb-0"
            />
            {loading ? (
              <LoadingState title="Đang tổng hợp trạng thái đơn hàng..." />
            ) : (
              <AdminTimeSeriesChart
                title="Đơn hàng theo trạng thái"
                buckets={summary?.totalOrders ? timeRange.buckets : []}
                series={ORDER_STATUS_SERIES}
                data={chartData}
                kind="stacked-bar"
                valueFormatter={(value) => Math.round(value).toLocaleString('vi-VN')}
              />
            )}
          </section>

          <Card>
            <CardHeader className="border-b border-border pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-semibold text-foreground">Danh sách đơn hàng</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">Tối đa 20 đơn mỗi trang, sắp xếp theo thời điểm tạo mới nhất.</p>
                </div>
                <Button size="sm" variant="outline" className="h-9 gap-1.5 rounded-xl" onClick={() => setRetryCount((count) => count + 1)} disabled={loading}>
                  <RotateCcw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                  Làm mới
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              {loading ? (
                <LoadingState title="Đang tải danh sách đơn hàng..." />
              ) : orders.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="Không có đơn hàng nào"
                  description={statusDescription(statusFilter)}
                  compact
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="font-semibold">Mã đơn</TableHead>
                        <TableHead className="font-semibold">Nội dung mua</TableHead>
                        <TableHead className="font-semibold">Số tiền</TableHead>
                        <TableHead className="font-semibold">Trạng thái</TableHead>
                        <TableHead className="font-semibold">Ngày tạo</TableHead>
                        <TableHead className="text-right font-semibold">Chi tiết</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="font-mono text-xs">
                            <p className="font-semibold text-foreground">{order.id.slice(0, 8)}…</p>
                            <p className="text-[11px] text-muted-foreground">Mã thanh toán: {order.paymentCode}</p>
                          </TableCell>
                          <TableCell className="max-w-64 truncate">
                            <p className="text-xs font-semibold text-foreground">{getOrderTitle(order)}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">Mã người mua: {order.userId.slice(0, 8)}…</p>
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-foreground">
                            <p>{formatVnd(order.amount)}</p>
                            <p className="font-normal text-[11px] text-muted-foreground">{order.currency}</p>
                          </TableCell>
                          <TableCell><StatusBadge status={order.status} size="sm" /></TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(order.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Link href={`/admin/orders/${order.id}`}>
                                <Button variant="outline" size="sm" className="rounded-lg text-xs">
                                  Lịch sử
                                  <ChevronRight className="ml-1 size-3.5" />
                                </Button>
                              </Link>
                              {order.status === 'COMPLETED' && <RefundOrderButton orderId={order.id} onDone={() => setRetryCount((count) => count + 1)} />}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {!loading && pagination.total > 0 && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <p className="text-sm text-muted-foreground">
                    Tổng {pagination.total.toLocaleString('vi-VN')} đơn · Trang {page}/{totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((current) => current - 1)}
                    >
                      <ChevronLeft className="mr-1 size-4" /> Trước
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page >= totalPages}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      Tiếp <ChevronRight className="ml-1 size-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info/5 p-4 text-info-foreground">
            <Info className="mt-0.5 size-5 shrink-0 text-info" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold">Lịch sử xử lý đơn hàng</p>
              <p className="mt-1">Mở chi tiết đơn để xem các mốc tiếp nhận, xác nhận thanh toán, hoàn tất và hoàn tiền (nếu có).</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
