'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, CircleCheck, Clock3, Download, Eye, RefreshCw, Route, Search, ShoppingBag, WalletCards, X } from 'lucide-react';
import { getCreatorSalesAction, type CreatorSaleDto, type CreatorSalesPageDto } from '@/app/actions/instructor';
import { Badge } from '@/components/ui/badge';
import { Button, IconButton } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTimeVi, formatDateVi, formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAppSelector } from '@/lib/redux/hooks';

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
type ProductTypeFilter = CreatorSaleDto['productType'] | '';

const STATUS_PRESENTATION: Record<CreatorSaleDto['status'], { label: string; variant: 'success' | 'warning' | 'destructive' | 'outline' }> = {
  PENDING: { label: 'Chờ thanh toán', variant: 'warning' },
  COMPLETED: { label: 'Đã thanh toán', variant: 'success' },
  FAILED: { label: 'Thanh toán thất bại', variant: 'destructive' },
  EXPIRED: { label: 'Thất bại (hết hạn)', variant: 'destructive' },
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'outline' },
};

function getProductTypeLabel(productType: CreatorSaleDto['productType']) {
  return productType === 'COURSE' ? 'Khóa học' : 'Lộ trình Creator';
}

function getOrderCode(id: string) {
  return id.slice(0, 8).toUpperCase();
}

function StatusBadge({ status }: { status: CreatorSaleDto['status'] }) {
  const presentation = STATUS_PRESENTATION[status];
  return (
    <Badge variant={presentation.variant} className="gap-1.5 whitespace-nowrap px-2 py-1 text-[10px]">
      <span aria-hidden="true" className={cn(
        'size-1.5 rounded-full',
        status === 'COMPLETED' && 'bg-emerald-600',
        status === 'PENDING' && 'bg-amber-500',
        (status === 'FAILED' || status === 'EXPIRED') && 'bg-destructive',
        status === 'REFUNDED' && 'bg-muted-foreground',
      )} />
      {presentation.label}
    </Badge>
  );
}

function MetricCard({ label, value, icon, tone }: { label: string; value: string; icon: ReactNode; tone: string }) {
  return (
    <Card className="glass-panel rounded-2xl border-white/70 shadow-glass">
      <CardContent className="flex items-center gap-3 p-3.5">
        <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)} aria-hidden="true">
          {icon}
        </div>
        <div className="min-w-0">
          <CardTitle className="text-[11px] font-semibold text-muted-foreground">{label}</CardTitle>
          <p className="mt-1 break-words text-base font-extrabold tracking-tight text-foreground tabular-nums">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function DetailRow({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-3 py-2.5 text-xs">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('min-w-0 break-words text-right font-semibold text-foreground', mono && 'font-mono text-[10px]')}>
        {value}
      </dd>
    </div>
  );
}

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCurrentPageCsv(orders: CreatorSaleDto[], page: number) {
  const rows = [
    ['Mã đơn hàng', 'Sản phẩm', 'Loại sản phẩm', 'Số tiền', 'Trạng thái', 'Ngày tạo', 'Ngày thanh toán'],
    ...orders.map((order) => [
      order.id,
      order.productTitle,
      getProductTypeLabel(order.productType),
      formatVnd(order.amount),
      STATUS_PRESENTATION[order.status]?.label ?? 'Đang xử lý',
      formatDateTimeVi(order.createdAt),
      order.paidAt ? formatDateTimeVi(order.paidAt) : '—',
    ]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `don-hang-creator-trang-${page}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CreatorOrdersPage() {
  const accountId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(10);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CreatorSaleDto['status'] | ''>('');
  const [productType, setProductType] = useState<ProductTypeFilter>('');
  const [days, setDays] = useState<7 | 30 | 90 | ''>('');
  const [data, setData] = useState<CreatorSalesPageDto | null>(null);
  const [loadedScope, setLoadedScope] = useState('');
  const [error, setError] = useState(false);
  const [errorScope, setErrorScope] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState<{ orderId: string; scope: string } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const generation = useRef(0);
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);
  const ordersHeadingRef = useRef<HTMLDivElement>(null);
  const normalizedSearchDraft = searchDraft.trim().slice(0, 120);
  const searchIsReady = normalizedSearchDraft === search;
  const scope = JSON.stringify([accountId, page, pageSize, search, status, productType, days]);

  useEffect(() => {
    if (normalizedSearchDraft === search) return;
    const timer = window.setTimeout(() => setSearch(normalizedSearchDraft), 250);
    return () => window.clearTimeout(timer);
  }, [normalizedSearchDraft, search]);

  const load = useCallback(async () => {
    const requestId = ++generation.current;
    const requestScope = JSON.stringify([accountId, page, pageSize, search, status, productType, days]);
    setLoading(true);
    setData(null);
    setLoadedScope('');
    setError(false);
    setErrorScope('');
    try {
      const result = await getCreatorSalesAction({
        page,
        limit: pageSize,
        status: status || undefined,
        q: search || undefined,
        productType: productType || undefined,
        days: days || undefined,
      });
      if (requestId !== generation.current) return;
      if (!result.success || !result.data) {
        setError(true);
        setErrorScope(requestScope);
        return;
      }
      setData(result.data);
      setLoadedScope(requestScope);
    } catch {
      if (requestId === generation.current) {
        setError(true);
        setErrorScope(requestScope);
      }
    } finally {
      if (requestId === generation.current) setLoading(false);
    }
  }, [accountId, days, page, pageSize, productType, search, status]);

  useEffect(() => {
    if (!searchIsReady) return;
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => {
      window.clearTimeout(timer);
      generation.current += 1;
    };
  }, [load, retry, searchIsReady]);

  const visibleData = loadedScope === scope && searchIsReady ? data : null;
  const currentError = errorScope === scope && searchIsReady && error;
  const orders = visibleData?.items ?? [];
  const selectedOrder = orders.find((order) => selection?.scope === scope && order.id === selection.orderId) ?? null;
  const totalPages = visibleData ? Math.ceil(visibleData.total / visibleData.limit) : 0;
  const firstOrderNumber = visibleData?.total ? (visibleData.page - 1) * visibleData.limit + 1 : 0;
  const lastOrderNumber = visibleData ? Math.min(visibleData.page * visibleData.limit, visibleData.total) : 0;

  const openDetails = (orderId: string) => {
    setSelection({ orderId, scope });
    setDetailsOpen(true);
    window.requestAnimationFrame(() => detailHeadingRef.current?.focus());
  };

  const closeDetails = () => {
    setDetailsOpen(false);
    window.requestAnimationFrame(() => ordersHeadingRef.current?.focus());
  };

  const resetSelection = () => setSelection(null);

  return (
    <div className={cn('grid items-start gap-5', detailsOpen && selectedOrder && 'xl:grid-cols-[minmax(0,1fr)_18rem]')}>
      <section className="flex min-w-0 flex-col gap-5">
        <PageHeader
          className="py-0 md:py-0"
          eyebrow="Creator Studio"
          title="Đơn hàng"
          description="Theo dõi giao dịch và quản lý đơn hàng của bạn."
          variant="workspace"
          actions={(
            <Button
              type="button"
              variant="default"
              disabled={loading || orders.length === 0}
              onClick={() => downloadCurrentPageCsv(orders, visibleData?.page ?? page)}
              title="Xuất dữ liệu của trang hiện tại"
            >
              <Download data-icon="inline-start" />
              Xuất trang hiện tại
            </Button>
          )}
        />

        <section aria-labelledby="orders-overview-title" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="orders-overview-title" className="text-xs font-bold text-muted-foreground">Tổng quan</h2>
            <p className="text-[11px] font-medium text-muted-foreground">Theo bộ lọc hiện tại</p>
          </div>
          <div className={cn(
            'grid gap-3 sm:grid-cols-2',
            detailsOpen && selectedOrder ? '2xl:grid-cols-4' : 'xl:grid-cols-4',
          )}>
            <MetricCard
              label="Tổng đơn hàng"
              value={loading ? '…' : visibleData ? visibleData.summary.totalOrders.toLocaleString('vi-VN') : '—'}
              icon={<ShoppingBag className="size-5 text-primary" />}
              tone="bg-primary/10"
            />
            <MetricCard
              label="Đã thanh toán"
              value={loading ? '…' : visibleData ? visibleData.summary.completedOrders.toLocaleString('vi-VN') : '—'}
              icon={<CircleCheck className="size-5 text-emerald-700" />}
              tone="bg-emerald-100/80"
            />
            <MetricCard
              label="Chờ thanh toán"
              value={loading ? '…' : visibleData ? visibleData.summary.pendingOrders.toLocaleString('vi-VN') : '—'}
              icon={<Clock3 className="size-5 text-amber-700" />}
              tone="bg-amber-100/80"
            />
            <MetricCard
              label="Tổng giá trị đã thanh toán"
              value={loading ? '…' : visibleData ? formatVnd(visibleData.summary.completedAmount) : '—'}
              icon={<WalletCards className="size-5 text-primary" />}
              tone="bg-primary/10"
            />
          </div>
        </section>

        <Card className="glass-panel min-w-0 rounded-2xl border-white/70 shadow-glass">
          <CardHeader className="gap-4 space-y-0 border-b border-white/60 px-4 py-4 md:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle role="heading" aria-level={2} ref={ordersHeadingRef} tabIndex={-1} className="text-base font-bold text-foreground">Lịch sử đơn hàng</CardTitle>
                <CardDescription className="mt-1 text-xs">Đơn hàng và trạng thái thanh toán được ghi nhận từ giao dịch thực tế.</CardDescription>
              </div>
              <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => setRetry((value) => value + 1)}>
                <RefreshCw data-icon="inline-start" className={loading ? 'animate-spin' : undefined} />
                Làm mới
              </Button>
            </div>
            <div className="grid w-full gap-2.5 sm:grid-cols-2 2xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
              <div className="relative min-w-0">
                <label className="sr-only" htmlFor="creator-sales-search">Tìm theo tên sản phẩm</label>
                <Input
                  id="creator-sales-search"
                  value={searchDraft}
                  onChange={(event) => { setSearchDraft(event.target.value); setPage(1); resetSelection(); }}
                  maxLength={120}
                  placeholder="Tìm tên sản phẩm..."
                  className="h-10 bg-white/70 pl-9"
                />
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              </div>
              <Select
                aria-label="Lọc trạng thái đơn hàng"
                value={status}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === '' || Object.hasOwn(STATUS_PRESENTATION, value)) setStatus(value as CreatorSaleDto['status'] | '');
                  setPage(1);
                  resetSelection();
                }}
                options={[
                  { value: '', label: 'Mọi trạng thái' },
                  { value: 'PENDING', label: 'Chờ thanh toán' },
                  { value: 'COMPLETED', label: 'Đã thanh toán' },
                  { value: 'FAILED', label: 'Thất bại' },
                  { value: 'EXPIRED', label: 'Thất bại (hết hạn)' },
                  { value: 'REFUNDED', label: 'Đã hoàn tiền' },
                ]}
              />
              <Select
                aria-label="Lọc loại sản phẩm"
                value={productType}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === '' || value === 'COURSE' || value === 'CREATOR_PATH') setProductType(value as ProductTypeFilter);
                  setPage(1);
                  resetSelection();
                }}
                options={[
                  { value: '', label: 'Mọi loại sản phẩm' },
                  { value: 'COURSE', label: 'Khóa học' },
                  { value: 'CREATOR_PATH', label: 'Lộ trình Creator' },
                ]}
              />
              <Select
                aria-label="Lọc theo ngày tạo đơn hàng"
                value={String(days)}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === '' || value === '7' || value === '30' || value === '90') {
                    setDays(value === '' ? '' : Number(value) as 7 | 30 | 90);
                    setPage(1);
                    resetSelection();
                  }
                }}
                options={[
                  { value: '', label: 'Tất cả thời gian' },
                  { value: '7', label: '7 ngày gần nhất' },
                  { value: '30', label: '30 ngày gần nhất' },
                  { value: '90', label: '90 ngày gần nhất' },
                ]}
              />
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 p-4 md:p-5">
            {loading || (!visibleData && !currentError) ? (
              <LoadingState title="Đang tải đơn hàng..." />
            ) : currentError ? (
              <ErrorState
                title="Chưa tải được đơn hàng"
                description="Hãy kiểm tra kết nối rồi thử tải lại."
                action={<Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>Thử tải lại</Button>}
              />
            ) : !visibleData || orders.length === 0 ? (
              <EmptyState
                title="Chưa có đơn hàng phù hợp"
                description="Các giao dịch của sản phẩm Creator sẽ xuất hiện tại đây."
              />
            ) : (
              <>
                <div role="region" aria-label="Danh sách đơn hàng" tabIndex={0} className="min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Table className="min-w-[760px] [&_th]:px-2.5 [&_td]:px-2.5 [&_td]:py-3 [&_td]:text-xs">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sản phẩm / Mã đơn</TableHead>
                        <TableHead>Loại</TableHead>
                        <TableHead>Số tiền</TableHead>
                        <TableHead>Trạng thái</TableHead>
                        <TableHead>Ngày tạo</TableHead>
                        <TableHead>Thanh toán</TableHead>
                        <TableHead className="text-right">Hành động</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((order) => {
                        const ProductIcon = order.productType === 'COURSE' ? BookOpen : Route;
                        return (
                          <TableRow key={order.id} className={selectedOrder?.id === order.id ? 'bg-primary/5' : undefined}>
                            <TableCell className="max-w-60">
                              <div className="flex min-w-0 items-start gap-2.5">
                                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
                                  <ProductIcon className="size-4" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate font-semibold">{order.productTitle}</span>
                                  <span className="mt-1 block font-mono text-[10px] text-muted-foreground">#{getOrderCode(order.id)}</span>
                                </span>
                              </div>
                            </TableCell>
                            <TableCell><Badge variant="secondary" className="whitespace-nowrap text-[10px]">{getProductTypeLabel(order.productType)}</Badge></TableCell>
                            <TableCell className="whitespace-nowrap font-bold tabular-nums">{formatVnd(order.amount)}</TableCell>
                            <TableCell><StatusBadge status={order.status} /></TableCell>
                            <TableCell className="whitespace-nowrap text-xs">{formatDateVi(order.createdAt)}</TableCell>
                            <TableCell className="whitespace-nowrap text-xs">{order.paidAt ? formatDateVi(order.paidAt) : '—'}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => openDetails(order.id)}
                                aria-label={`Xem chi tiết đơn hàng ${getOrderCode(order.id)}`}
                                aria-pressed={detailsOpen && selectedOrder?.id === order.id}
                              >
                                <Eye data-icon="inline-start" />
                                Chi tiết
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex flex-col gap-3 border-t border-white/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">
                    Hiển thị {firstOrderNumber}–{lastOrderNumber} trên {visibleData.total.toLocaleString('vi-VN')} đơn hàng
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="flex items-center gap-2">
                      <label htmlFor="creator-sales-page-size" className="whitespace-nowrap text-xs text-muted-foreground">Số dòng/trang</label>
                      <Select
                        id="creator-sales-page-size"
                        aria-label="Số dòng mỗi trang"
                        value={String(pageSize)}
                        onChange={(event) => {
                          const nextSize = Number(event.target.value);
                          if (PAGE_SIZE_OPTIONS.includes(nextSize as PageSize)) setPageSize(nextSize as PageSize);
                          setPage(1);
                          resetSelection();
                        }}
                        options={PAGE_SIZE_OPTIONS.map((size) => ({ value: String(size), label: String(size) }))}
                        className="w-20"
                      />
                    </div>
                    <Pagination
                      className="pt-0"
                      page={page}
                      totalPages={totalPages}
                      onPageChange={(nextPage) => { setPage(nextPage); resetSelection(); }}
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </section>

        {detailsOpen && selectedOrder && (
          <aside aria-labelledby="creator-order-detail-title" className="min-w-0 xl:sticky xl:top-4 xl:self-start">
            <Card className="glass-panel rounded-2xl border-white/70 shadow-glass">
              <CardHeader className="gap-3 space-y-0 border-b border-white/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-overline text-primary">Giao dịch</p>
                    <h2 id="creator-order-detail-title" ref={detailHeadingRef} tabIndex={-1} className="mt-1 text-base font-bold text-foreground focus-visible:outline-none">Chi tiết đơn hàng</h2>
                    <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">Mã #{getOrderCode(selectedOrder.id)}</p>
                  </div>
                  <IconButton type="button" variant="ghost" size="icon-sm" aria-label="Đóng chi tiết đơn hàng" onClick={closeDetails}>
                    <X />
                  </IconButton>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xl font-extrabold tabular-nums text-foreground">{formatVnd(selectedOrder.amount)}</p>
                  <StatusBadge status={selectedOrder.status} />
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 p-4">
                <section aria-labelledby="creator-order-product-title" className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
                    {selectedOrder.productType === 'COURSE' ? <BookOpen className="size-5" /> : <Route className="size-5" />}
                  </span>
                  <div className="min-w-0">
                    <h3 id="creator-order-product-title" className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Thông tin sản phẩm</h3>
                    <p className="mt-1 break-words text-sm font-bold text-foreground">{selectedOrder.productTitle}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{getProductTypeLabel(selectedOrder.productType)}</p>
                  </div>
                </section>

                <section aria-labelledby="creator-order-transaction-title" className="border-t border-border/70 pt-4">
                  <h3 id="creator-order-transaction-title" className="mb-1 text-xs font-bold text-foreground">Thông tin giao dịch</h3>
                  <dl className="divide-y divide-border/70">
                    <DetailRow label="Mã đơn hàng" value={selectedOrder.id} mono />
                    <DetailRow label="Loại sản phẩm" value={getProductTypeLabel(selectedOrder.productType)} />
                    <DetailRow label="Ngày tạo" value={formatDateTimeVi(selectedOrder.createdAt)} />
                    <DetailRow label="Ngày thanh toán" value={selectedOrder.paidAt ? formatDateTimeVi(selectedOrder.paidAt) : '—'} />
                    <DetailRow label="Tổng giá trị" value={formatVnd(selectedOrder.amount)} />
                  </dl>
                </section>

                <section aria-labelledby="creator-order-timeline-title" className="border-t border-border/70 pt-4">
                  <h3 id="creator-order-timeline-title" className="mb-3 text-xs font-bold text-foreground">Lịch sử giao dịch</h3>
                  <ol className="flex flex-col gap-3">
                    <li className="flex items-start gap-2.5">
                      <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-semibold text-foreground">Đơn hàng được tạo</p>
                        <time dateTime={selectedOrder.createdAt} className="mt-0.5 block text-[10px] text-muted-foreground">{formatDateTimeVi(selectedOrder.createdAt)}</time>
                      </div>
                    </li>
                    {selectedOrder.paidAt && (
                      <li className="flex items-start gap-2.5">
                        <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        <div>
                          <p className="text-xs font-semibold text-foreground">Thanh toán được ghi nhận</p>
                          <time dateTime={selectedOrder.paidAt} className="mt-0.5 block text-[10px] text-muted-foreground">{formatDateTimeVi(selectedOrder.paidAt)}</time>
                        </div>
                      </li>
                    )}
                  </ol>
                </section>
              </CardContent>
            </Card>
          </aside>
        )}
    </div>
  );
}
