'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, DollarSign, Search, Users, Wallet, XCircle } from 'lucide-react';
import { scheduleTask } from '@/lib/schedule-task';
import {
  approveManualAdminPayoutAction,
  getAdminPayoutsAction,
  getAdminPayoutTransferDetailsAction,
  updateAdminPayoutAction,
  type AdminPayoutAnalyticsDto,
  type AdminPayoutDto,
  type AdminPayoutStatus,
  type AdminPayoutTransferDetailsDto,
} from '@/app/actions/admin';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart, type AdminTimeSeries } from '@/components/admin/AdminTimeSeriesChart';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { MetricCard } from '@/components/ui/metric-card';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import {
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
  type AdminTimeFilterValue,
} from '@/lib/admin-time';
import type { PaginationDto } from '@/app/actions/admin/types';

type PayoutAction = 'PAID' | 'REJECTED';
type PayoutMeasure = 'count' | 'amount';

const PAYOUT_STATUS_SERIES: Array<AdminTimeSeries & { status: AdminPayoutStatus }> = [
  { key: 'PENDING', status: 'PENDING', label: 'Chờ duyệt', colorToken: 'warning' },
  { key: 'APPROVED', status: 'APPROVED', label: 'Đã duyệt, chờ hoàn tất', colorToken: 'info' },
  { key: 'REJECTED', status: 'REJECTED', label: 'Từ chối', colorToken: 'destructive' },
  { key: 'PAID', status: 'PAID', label: 'Đã chi trả', colorToken: 'success' },
];

function formatMoney(value: number): string {
  return `${value.toLocaleString('vi-VN')} đ`;
}

function formatChartValue(value: number, measure: PayoutMeasure): string {
  if (measure === 'count') return value.toLocaleString('vi-VN');
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (value >= 1_000) return `${(value / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} nghìn`;
  return `${value.toLocaleString('vi-VN')} đ`;
}

function formatCreatedAt(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}

export default function AdminPayoutsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsValue = searchParams.toString();
  const timeFilter = useMemo(
    () => parseAdminTimeFilter(new URLSearchParams(searchParamsValue)),
    [searchParamsValue],
  );
  const timeRange = useMemo(() => resolveAdminTimeRange(timeFilter), [timeFilter]);

  const [items, setItems] = useState<AdminPayoutDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [analytics, setAnalytics] = useState<AdminPayoutAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [instructorFilter, setInstructorFilter] = useState('');
  const [chartMeasure, setChartMeasure] = useState<PayoutMeasure>('count');
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    payout: AdminPayoutDto | null;
    nextStatus: PayoutAction | null;
  }>({ isOpen: false, payout: null, nextStatus: null });
  const [bankDetails, setBankDetails] = useState<AdminPayoutTransferDetailsDto | null>(null);
  const loadVersion = useRef(0);

  const updateTimeFilter = useCallback((value: AdminTimeFilterValue) => {
    const query = serializeAdminTimeFilter(value, searchParamsValue).toString();
    setPage(1);
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParamsValue]);

  const fetchPayouts = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setHasError(false);
    try {
      const result = await getAdminPayoutsAction({
        page,
        limit: 10,
        status: statusFilter || undefined,
        instructorId: instructorFilter.trim() || undefined,
        from: timeRange.from,
        to: timeRange.to,
        interval: timeRange.interval,
      });
      if (version !== loadVersion.current) return;
      if (result.success && result.data?.analytics) {
        setItems(result.data.items);
        setPagination(result.data.pagination);
        setAnalytics(result.data.analytics);
      } else {
        setHasError(true);
      }
    } catch {
      if (version === loadVersion.current) setHasError(true);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [page, statusFilter, instructorFilter, timeRange.from, timeRange.interval, timeRange.to]);

  useEffect(() => {
    const cancel = scheduleTask(() => void fetchPayouts());
    return () => {
      cancel();
      loadVersion.current += 1;
    };
  }, [fetchPayouts, retryCount]);

  useEffect(() => {
    const timer = window.setInterval(() => void fetchPayouts(), 30_000);
    return () => window.clearInterval(timer);
  }, [fetchPayouts]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [timeRange.from, timeRange.to]);

  const analyticsStatusTotals = analytics?.statusTotals;
  const chartData = useMemo(() => {
    const valuesByBucket = new Map<string, Map<AdminPayoutStatus, number>>();
    for (const row of analytics?.series ?? []) {
      const values = valuesByBucket.get(row.bucketKey) ?? new Map<AdminPayoutStatus, number>();
      values.set(row.status, chartMeasure === 'count' ? row.count : row.amount);
      valuesByBucket.set(row.bucketKey, values);
    }

    return timeRange.buckets.map((bucket) => ({
      bucketKey: bucket.key,
      values: Object.fromEntries(PAYOUT_STATUS_SERIES.map((series) => [
        series.key,
        valuesByBucket.get(bucket.key)?.get(series.status) ?? 0,
      ])),
    }));
  }, [analytics?.series, chartMeasure, timeRange.buckets]);

  function openUpdateConfirm(payout: AdminPayoutDto, nextStatus: PayoutAction) {
    if (nextStatus === 'REJECTED' && rejectReason.trim().length < 10) {
      toast('error', 'Thiếu lý do từ chối', 'Lý do từ chối cần ít nhất 10 ký tự để Creator hiểu cách xử lý tiếp.');
      return;
    }
    setConfirmDialog({ isOpen: true, payout, nextStatus });
  }

  async function openBankDetails(payout: AdminPayoutDto) {
    setActionLoading(true);
    const result = await getAdminPayoutTransferDetailsAction(payout.id).catch(() => null);
    setActionLoading(false);
    if (!result?.success || !result.data) {
      toast('error', 'Chưa tải được thông tin nhận tiền', result?.code === 409
        ? 'Yêu cầu Creator xác nhận lại thông tin ngân hàng.'
        : 'Hãy thử mở lại thông tin ngân hàng.');
      return;
    }
    setBankDetails(result.data);
  }

  async function submitUpdate() {
    if (!confirmDialog.payout || !confirmDialog.nextStatus) return false;
    setActionLoading(true);
    try {
      const result = confirmDialog.nextStatus === 'PAID'
        ? await approveManualAdminPayoutAction(confirmDialog.payout.id)
        : await updateAdminPayoutAction(confirmDialog.payout.id, 'REJECTED', rejectReason.trim());

      if (!result.success) {
        toast('error', 'Chưa cập nhật được yêu cầu', result.code === 503
          ? 'Hiện chưa thể hoàn tất yêu cầu. Hãy thử lại sau.'
          : 'Hãy kiểm tra trạng thái yêu cầu rồi thử lại.');
        return false;
      }

      toast(
        'success',
        confirmDialog.nextStatus === 'REJECTED' ? 'Đã từ chối yêu cầu rút tiền' : 'Đã hoàn tất chi trả',
        'Creator sẽ nhận được thông báo.',
      );
      setRejectReason('');
      await fetchPayouts();
      return true;
    } catch {
      toast('error', 'Chưa xác nhận được kết quả', 'Hãy tải lại danh sách để kiểm tra trước khi thử lại.');
      return false;
    } finally {
      setActionLoading(false);
    }
  }

  const dialogTitle = confirmDialog.nextStatus === 'REJECTED'
    ? 'Từ chối yêu cầu rút tiền'
    : 'Duyệt và hoàn tất chi trả';
  const chartTitle = chartMeasure === 'count' ? 'Yêu cầu theo trạng thái' : 'Giá trị yêu cầu theo trạng thái';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tài chính"
        title="Quản lý rút tiền"
        description="Theo dõi yêu cầu theo ngày tạo và trạng thái hiện tại; thông tin ngân hàng chỉ hiển thị khi cần xử lý."
        variant="workspace"
        className="py-2 md:py-3"
      />

      <AdminTimeFilter
        value={timeFilter}
        onApply={updateTimeFilter}
        onReset={() => updateTimeFilter(getDefaultAdminTimeFilter())}
        disabled={loading}
      />

      {hasError ? (
        <ErrorState
          title="Chưa thể tải yêu cầu rút tiền"
          description="Hãy thử tải lại. Nếu tình trạng tiếp diễn, vui lòng quay lại sau."
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      ) : (
        <>
          <section aria-label="Tóm tắt yêu cầu rút tiền" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label="Yêu cầu trong kỳ"
              value={(analytics?.totalRequests ?? 0).toLocaleString('vi-VN')}
              hint="Theo ngày tạo, gồm mọi trạng thái hiện tại"
              icon={<Wallet className="size-5" />}
              tone="default"
              loading={loading}
            />
            <MetricCard
              label="Creator có yêu cầu"
              value={(analytics?.uniqueCreators ?? 0).toLocaleString('vi-VN')}
              hint="Sau khi áp dụng bộ lọc hiện tại"
              icon={<Users className="size-5" />}
              tone="info"
              loading={loading}
            />
            <MetricCard
              label="Giá trị yêu cầu"
              value={formatMoney(analytics?.totalAmount ?? 0)}
              hint="Số tiền yêu cầu tạo trong kỳ; không phải tiền đã chi trong kỳ"
              icon={<DollarSign className="size-5" />}
              tone="default"
              loading={loading}
            />
            <MetricCard
              label="Chờ duyệt"
              value={(analyticsStatusTotals?.PENDING.count ?? 0).toLocaleString('vi-VN')}
              hint={formatMoney(analyticsStatusTotals?.PENDING.amount ?? 0)}
              icon={<Clock className="size-5" />}
              tone={(analyticsStatusTotals?.PENDING.count ?? 0) > 0 ? 'warning' : 'default'}
              loading={loading}
            />
            <MetricCard
              label="Đã duyệt, chờ hoàn tất"
              value={(analyticsStatusTotals?.APPROVED.count ?? 0).toLocaleString('vi-VN')}
              hint={formatMoney(analyticsStatusTotals?.APPROVED.amount ?? 0)}
              icon={<CheckCircle2 className="size-5" />}
              tone="primary"
              loading={loading}
            />
          </section>

          <section aria-labelledby="payout-chart-heading" className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader
                id="payout-chart-heading"
                title="Diễn biến yêu cầu"
                description="Mỗi cột xếp theo trạng thái hiện tại của yêu cầu được tạo trong khoảng đã chọn. Trạng thái đã chi trả không khẳng định tiền được chuyển trong khoảng này."
                className="pb-0"
              />
              <div className="flex flex-wrap gap-2" role="group" aria-label="Đơn vị biểu đồ yêu cầu rút tiền">
                <Button
                  type="button"
                  size="sm"
                  variant={chartMeasure === 'count' ? 'default' : 'outline'}
                  aria-pressed={chartMeasure === 'count'}
                  onClick={() => setChartMeasure('count')}
                >
                  Số yêu cầu
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={chartMeasure === 'amount' ? 'default' : 'outline'}
                  aria-pressed={chartMeasure === 'amount'}
                  onClick={() => setChartMeasure('amount')}
                >
                  Giá trị yêu cầu
                </Button>
              </div>
            </div>

            {loading ? (
              <LoadingState compact title="Đang tải biểu đồ yêu cầu rút tiền..." />
            ) : (
              <AdminTimeSeriesChart
                title={chartTitle}
                buckets={analytics?.totalRequests ? timeRange.buckets : []}
                series={PAYOUT_STATUS_SERIES}
                data={chartData}
                kind="stacked-bar"
                valueFormatter={(value) => formatChartValue(value, chartMeasure)}
              />
            )}
          </section>

          <Card>
            <CardHeader className="border-b border-border px-5 py-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle className="text-base font-semibold text-foreground">Danh sách yêu cầu rút tiền</CardTitle>
                  <CardDescription>Danh sách và tổng hợp cùng bộ lọc ngày tạo, trạng thái và Creator.</CardDescription>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="relative">
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Lọc theo mã Creator"
                      placeholder="Lọc theo mã Creator"
                      className="h-10 rounded-xl pl-9"
                      value={instructorFilter}
                      onChange={(event) => {
                        setPage(1);
                        setInstructorFilter(event.target.value);
                      }}
                    />
                  </div>
                  <SoftSelect
                    aria-label="Lọc theo trạng thái"
                    size="sm"
                    value={statusFilter}
                    onValueChange={(value) => {
                      setPage(1);
                      setStatusFilter(value);
                    }}
                    options={[
                      { label: 'Tất cả trạng thái', value: '' },
                      { label: 'Chờ xử lý', value: 'PENDING' },
                      { label: 'Đã duyệt', value: 'APPROVED' },
                      { label: 'Từ chối', value: 'REJECTED' },
                      { label: 'Đã chi trả', value: 'PAID' },
                    ]}
                  />
                  <Input
                    aria-label="Lý do từ chối yêu cầu"
                    placeholder="Lý do từ chối yêu cầu"
                    className="h-10 rounded-xl"
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              {loading ? (
                <LoadingState title="Đang tải yêu cầu rút tiền..." />
              ) : items.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title="Không có yêu cầu rút tiền"
                  description="Không tìm thấy yêu cầu rút tiền phù hợp với bộ lọc hiện tại."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="font-semibold text-muted-foreground">Creator</TableHead>
                        <TableHead className="font-semibold text-muted-foreground">Số tiền</TableHead>
                        <TableHead className="font-semibold text-muted-foreground">Tài khoản</TableHead>
                        <TableHead className="font-semibold text-muted-foreground">Trạng thái</TableHead>
                        <TableHead className="font-semibold text-muted-foreground">Xử lý</TableHead>
                        <TableHead className="font-semibold text-muted-foreground">Ngày tạo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((payout) => (
                        <TableRow key={payout.id} className="border-b border-border hover:bg-muted/30">
                          <TableCell className="align-top">
                            <div className="space-y-0.5">
                              <p className="font-semibold text-foreground">{payout.instructorName || payout.instructorId}</p>
                              <p className="text-xs text-muted-foreground">{payout.instructorEmail || payout.instructorId}</p>
                            </div>
                          </TableCell>
                          <TableCell className="align-top font-semibold tabular-nums text-foreground">{formatMoney(payout.amount)}</TableCell>
                          <TableCell className="align-top font-mono text-xs text-muted-foreground">{payout.bankAccountMasked}</TableCell>
                          <TableCell className="align-top"><StatusBadge status={payout.status} size="sm" /></TableCell>
                          <TableCell className="align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              {['PENDING', 'APPROVED'].includes(payout.status) && (
                                <>
                                  <Button size="sm" variant="outline" className="rounded-xl text-xs font-semibold" disabled={actionLoading} onClick={() => void openBankDetails(payout)}>
                                    Xem thông tin ngân hàng
                                  </Button>
                                  <Button size="sm" className="gap-1 rounded-xl text-xs font-bold" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'PAID')}>
                                    <CheckCircle2 className="size-3.5" />
                                    {payout.status === 'APPROVED' ? 'Duyệt hoàn tất' : 'Duyệt'}
                                  </Button>
                                </>
                              )}
                              {payout.status === 'PENDING' && (
                                <Button size="sm" variant="destructive" className="gap-1 rounded-xl text-xs font-bold" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'REJECTED')}>
                                  <XCircle className="size-3.5" />
                                  Từ chối
                                </Button>
                              )}
                              {!['PENDING', 'APPROVED'].includes(payout.status) && (
                                <span className="text-xs text-muted-foreground">Không còn thao tác</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="align-top whitespace-nowrap text-xs text-muted-foreground">{formatCreatedAt(payout.createdAt)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {pagination && pagination.totalPages > 1 && (
                <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Trang {pagination.page} / {pagination.totalPages} ({pagination.total.toLocaleString('vi-VN')} kết quả)
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="rounded-xl text-xs" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                      <ChevronLeft className="mr-1 size-4" /> Trước
                    </Button>
                    <Button variant="outline" size="sm" className="rounded-xl text-xs" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
                      Sau <ChevronRight className="ml-1 size-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((previous) => ({ ...previous, isOpen: false }))}
        onConfirm={submitUpdate}
        title={dialogTitle}
        message={confirmDialog.nextStatus === 'REJECTED'
          ? 'Creator sẽ nhận được lý do từ chối và số tiền giữ cho yêu cầu này sẽ được hoàn lại vào số dư.'
          : `Chỉ duyệt nếu bạn đã chuyển đúng ${formatMoney(confirmDialog.payout?.amount ?? 0)} đến tài khoản đã lưu. Creator sẽ được thông báo khi yêu cầu hoàn tất.`}
        variant={confirmDialog.nextStatus === 'REJECTED' ? 'danger' : 'default'}
        confirmLabel={confirmDialog.nextStatus === 'REJECTED' ? 'Từ chối' : 'Duyệt và hoàn tất'}
        loading={actionLoading}
      />

      <Dialog open={Boolean(bankDetails)} onOpenChange={(open) => { if (!open) setBankDetails(null); }} aria-labelledby="payout-bank-title" aria-describedby="payout-bank-description">
        {bankDetails && (
          <DialogContent className="max-w-xl" onClose={() => setBankDetails(null)}>
            <DialogHeader>
              <DialogTitle id="payout-bank-title">Thông tin ngân hàng</DialogTitle>
              <DialogDescription id="payout-bank-description">
                Thông tin người nhận được lưu tại thời điểm Creator gửi yêu cầu rút tiền.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <p><span className="text-muted-foreground">Số tiền:</span> <strong>{formatMoney(bankDetails.amount)}</strong></p>
              <p><span className="text-muted-foreground">Ngân hàng:</span> <strong>{bankDetails.bankName}</strong></p>
              <p><span className="text-muted-foreground">Số tài khoản:</span> <strong className="font-mono">{bankDetails.bankAccount}</strong></p>
              <p><span className="text-muted-foreground">Chủ tài khoản:</span> <strong>{bankDetails.accountHolder}</strong></p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBankDetails(null)}>Đóng</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
