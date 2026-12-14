'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { AdminFinanceLoading, AdminFinanceMetric } from '@/components/admin/admin-finance-widgets';
import { scheduleTask } from '@/lib/schedule-task';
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

function formatMoney(value: number, currency = 'VND') {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} ${currency === 'VND' ? 'đ' : currency}`;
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

function AdminOrdersContent() {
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
  const search = searchParams.get('search')?.trim() ?? '';
  const [searchInput, setSearchInput] = useState(search);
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
          search: search || undefined,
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

    const cancel = scheduleTask(() => void loadOrders());
    return () => { active = false; cancel(); };
  }, [page, retryCount, search, statusFilter, timeRange.from, timeRange.interval, timeRange.to]);

  const updateFilter = (value: AdminTimeFilterValue) => {
    const query = serializeAdminTimeFilter(value, searchParamsValue);
    query.delete('page');
    router.replace(query.toString() ? `${pathname}?${query}` : pathname, { scroll: false });
    setPage(1);
  };

  function setSearch(value: string) {
    const query = new URLSearchParams(searchParamsValue);
    if (value) query.set('search', value);
    else query.delete('search');
    router.replace(query.size ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    setSearchInput(search);
    setStatusFilter('ALL');
    setPage(1);
  }, [search]);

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
    <div className="min-w-0 space-y-5 pb-2">
      <PageHeader
        title="Quản lý đơn thanh toán"
        description="Theo dõi đơn thanh toán theo ngày tạo và trạng thái hiện tại."
        variant="workspace"
        className="py-2 md:py-2 [&_h1]:text-2xl [&_p]:text-sm"
      />

      <AdminTimeFilter compact
        value={filter}
        onApply={updateFilter}
        onReset={() => updateFilter(getDefaultAdminTimeFilter())}
        disabled={loading}
      />

      <section aria-label="Lọc đơn hàng" className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/80 bg-card/85 p-5 shadow-sm 2xl:flex-row 2xl:items-center 2xl:justify-between">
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
        <form onSubmit={handleSearch} className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto">
          <Input
            aria-label="Tìm theo mã đơn, mã thanh toán hoặc người mua"
            placeholder="Tìm theo mã đơn, mã thanh toán, người mua..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-xl bg-muted/40 text-sm sm:w-72"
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
            <AdminFinanceMetric
              label="Tổng đơn"
              value={summary?.totalOrders}
              hint="Khớp bộ lọc hiện tại"
              icon={<ShoppingCart className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Tổng giá trị đơn"
              value={summary ? formatMoney(summary.totalAmount) : undefined}
              hint="Không đồng nghĩa doanh thu đã thu"
              icon={<CircleDollarSign className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Hoàn tất"
              value={statusCounts?.COMPLETED}
              hint="Trạng thái đơn hiện tại"
              icon={<BadgeCheck className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Chờ thanh toán"
              value={statusCounts?.PENDING}
              hint="Trạng thái đơn hiện tại"
              icon={<Clock3 className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Đã hoàn tiền"
              value={statusCounts?.REFUNDED}
              hint="Trạng thái đơn hiện tại"
              icon={<RefreshCw className="size-5" />}
              loading={loading}
            />
          </section>

          <section aria-labelledby="orders-status-heading" className="space-y-3">
            <SectionHeader
              id="orders-status-heading"
              title="Đơn được tạo theo thời gian"
              description="Theo ngày tạo và trạng thái hiện tại, cùng bộ lọc với danh sách; không phải số chuyển trạng thái trong ngày."
              className="pb-0"
            />
            {loading ? (
              <LoadingState title="Đang tổng hợp trạng thái đơn hàng..." />
            ) : (
              <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm">
              <AdminTimeSeriesChart
                title="Đơn hàng theo trạng thái"
                buckets={summary?.totalOrders ? timeRange.buckets : []}
                series={ORDER_STATUS_SERIES}
                data={chartData}
                kind="line"
                presentation="area"
                valueFormatter={(value) => value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })}
              />
              <p className="mt-2 text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p>
              </div>
            )}
          </section>

          <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
            <CardHeader className="border-b border-border/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-bold text-foreground">Danh sách đơn hàng</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">Tối đa 20 đơn mỗi trang, sắp xếp theo thời điểm tạo mới nhất.</p>
                </div>
                <Button size="sm" variant="outline" className="h-9 gap-1.5 rounded-xl" onClick={() => setRetryCount((count) => count + 1)} disabled={loading}>
                  <RotateCcw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                  Làm mới
                </Button>
              </div>
            </CardHeader>
            <CardContent className="min-w-0 p-5">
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
                <div className="min-w-0 [&>div]:rounded-xl [&>div]:border-border/70 [&>div]:bg-transparent [&>div]:shadow-none [&>div]:backdrop-blur-none">
                  <Table className="min-w-[820px]" aria-label="Đơn hàng theo bộ lọc hiện tại">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal">Mã đơn</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal">Nội dung mua</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal">Số tiền</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal">Trạng thái</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal">Ngày tạo</TableHead>
                        <TableHead className="text-right text-xs font-semibold normal-case tracking-normal">Chi tiết</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="py-3 font-mono text-xs">
                            <p className="font-semibold text-foreground">{order.id.slice(0, 8)}…</p>
                            <p className="text-xs text-muted-foreground">Mã thanh toán: {order.paymentCode}</p>
                          </TableCell>
                          <TableCell className="max-w-64 break-words py-3">
                            <p className="text-xs font-semibold text-foreground">{getOrderTitle(order)}</p>
                            <p className="break-all font-mono text-xs text-muted-foreground">Mã người mua: {order.userId.slice(0, 8)}…</p>
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-foreground">
                            <p>{formatMoney(order.amount, order.currency)}</p>
                            <p className="font-normal text-xs text-muted-foreground">{order.currency}</p>
                          </TableCell>
                          <TableCell><StatusBadge status={order.status} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" /></TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(order.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button asChild variant="outline" size="sm" className="rounded-lg text-xs"><Link href={`/admin/orders/${order.id}${searchParamsValue ? `?${searchParamsValue}` : ''}`}>Lịch sử<ChevronRight aria-hidden="true" className="ml-1 size-3.5" /></Link></Button>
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

          <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info/5 p-4 text-foreground">
            <Info className="mt-0.5 size-5 shrink-0 text-info" />
            <div className="text-xs leading-relaxed">
              <p className="text-xs font-semibold normal-case tracking-normal">Lịch sử xử lý đơn hàng</p>
              <p className="mt-1">Mở chi tiết đơn để xem các mốc tiếp nhận, xác nhận thanh toán, hoàn tất và hoàn tiền (nếu có).</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<AdminFinanceLoading label="Đang tải danh sách đơn hàng..." />}>
      <AdminOrdersContent />
    </Suspense>
  );
}
