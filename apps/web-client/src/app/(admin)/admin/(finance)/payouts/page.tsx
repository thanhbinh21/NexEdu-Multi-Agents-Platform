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
import { AdminFinanceMetric } from '@/components/admin/admin-finance-widgets';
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
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} đ`;
}

function formatChartValue(value: number, measure: PayoutMeasure): string {
  if (measure === 'count') return value.toLocaleString('vi-VN');
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ đ`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr đ`;
  if (value >= 1_000) return `${(value / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} nghìn đ`;
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} đ`;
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
    <div className="min-w-0 space-y-5 pb-2 pt-12 md:pt-0">
      <PageHeader
        title="Quản lý rút tiền"
        description="Theo dõi yêu cầu theo ngày tạo và trạng thái hiện tại; thông tin ngân hàng chỉ hiển thị khi cần xử lý."
        variant="workspace"
        className="py-2 md:py-2 [&_h1]:text-2xl [&_p]:text-sm"
      />

      <AdminTimeFilter compact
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
            <AdminFinanceMetric
              label="Yêu cầu trong kỳ"
              value={analytics?.totalRequests}
              hint="Theo ngày tạo và bộ lọc trạng thái hiện tại"
              icon={<Wallet className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Creator có yêu cầu"
              value={analytics?.uniqueCreators}
              hint="Sau khi áp dụng bộ lọc hiện tại"
              icon={<Users className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Giá trị yêu cầu"
              value={analytics ? formatMoney(analytics.totalAmount) : undefined}
              hint="Số tiền yêu cầu tạo trong kỳ; không phải tiền đã chi trong kỳ"
              icon={<DollarSign className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Chờ duyệt"
              value={analyticsStatusTotals?.PENDING.count}
              hint={analyticsStatusTotals ? formatMoney(analyticsStatusTotals.PENDING.amount) : 'Chưa có dữ liệu'}
              icon={<Clock className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Đã duyệt, chờ hoàn tất"
              value={analyticsStatusTotals?.APPROVED.count}
              hint={analyticsStatusTotals ? formatMoney(analyticsStatusTotals.APPROVED.amount) : 'Chưa có dữ liệu'}
              icon={<CheckCircle2 className="size-5" />}
              loading={loading}
            />
          </section>

          <section aria-labelledby="payout-chart-heading" className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader
                id="payout-chart-heading"
                title="Diễn biến yêu cầu"
                description="Theo ngày tạo và trạng thái hiện tại. Trạng thái đã chi trả không khẳng định tiền được chuyển trong khoảng này."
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
              <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm">
              <AdminTimeSeriesChart
                title={chartTitle}
                buckets={analytics?.totalRequests ? timeRange.buckets : []}
                series={PAYOUT_STATUS_SERIES}
                data={chartData}
                kind="line"
                presentation="area"
                valueFormatter={chartMeasure === 'amount' ? formatMoney : (value) => value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })}
                axisValueFormatter={(value) => formatChartValue(value, chartMeasure)}
              />
              <p className="mt-2 text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p>
              </div>
            )}
          </section>

          <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
            <CardHeader className="border-b border-border/60 p-5">
              <div className="min-w-0 space-y-4">
                <div>
                  <CardTitle className="text-sm font-bold text-foreground">Danh sách yêu cầu rút tiền</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">Danh sách và tổng hợp cùng bộ lọc ngày tạo, trạng thái và Creator.</CardDescription>
                </div>
                <div className="grid min-w-0 gap-3 lg:grid-cols-3">
                  <div className="relative">
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Lọc theo mã Creator"
                      placeholder="Lọc theo mã Creator"
                      className="h-10 min-w-0 rounded-xl bg-muted/40 pl-9"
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
                    disabled={actionLoading}
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="min-w-0 p-5">
              {loading ? (
                <LoadingState title="Đang tải yêu cầu rút tiền..." />
              ) : items.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title="Không có yêu cầu rút tiền"
                  description="Không tìm thấy yêu cầu rút tiền phù hợp với bộ lọc hiện tại."
                />
              ) : (
                <div className="min-w-0 [&>div]:rounded-xl [&>div]:border-border/70 [&>div]:bg-transparent [&>div]:shadow-none [&>div]:backdrop-blur-none">
                  <Table tabIndex={0} className="min-w-[900px] focus-visible:outline-2 focus-visible:outline-primary" aria-label="Danh sách yêu cầu rút tiền theo bộ lọc hiện tại">
                    <TableHeader>
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-xs font-semibold normal-case tracking-normal text-muted-foreground">Creator</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal text-muted-foreground">Số tiền</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal text-muted-foreground">Tài khoản</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal text-muted-foreground">Trạng thái</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal text-muted-foreground">Xử lý</TableHead>
                        <TableHead className="text-xs font-semibold normal-case tracking-normal text-muted-foreground">Ngày tạo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((payout) => (
                        <TableRow key={payout.id} className="border-b border-border hover:bg-muted/30">
                          <TableCell className="py-3 align-top">
                            <div className="min-w-0 space-y-0.5">
                              <p className="max-w-52 break-words text-xs font-semibold text-foreground">{payout.instructorName || payout.instructorId}</p>
                              <p className="max-w-60 break-all text-xs text-muted-foreground">{payout.instructorEmail || payout.instructorId}</p>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap py-3 align-top text-xs font-semibold tabular-nums text-foreground">{formatMoney(payout.amount)}</TableCell>
                          <TableCell className="align-top font-mono text-xs text-muted-foreground">{payout.bankAccountMasked}</TableCell>
                          <TableCell className="py-3 align-top"><StatusBadge status={payout.status} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" /></TableCell>
                          <TableCell className="py-3 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              {['PENDING', 'APPROVED'].includes(payout.status) && (
                                <>
                                  <Button size="sm" variant="outline" className="rounded-xl text-xs font-semibold" disabled={actionLoading} onClick={() => void openBankDetails(payout)}>
                                    Xem thông tin ngân hàng
                                  </Button>
                                  <Button size="sm" className="gap-1 rounded-xl text-xs font-bold" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'PAID')}>
                                    <CheckCircle2 className="size-3.5" />
                                    Xác nhận chi trả
                                  </Button>
                                </>
                              )}
                              {payout.status === 'PENDING' && (
                                <Button size="sm" variant="destructive" className="gap-1 rounded-xl text-xs font-bold bg-[color-mix(in_srgb,hsl(var(--destructive))_85%,black)] hover:bg-[color-mix(in_srgb,hsl(var(--destructive))_75%,black)]" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'REJECTED')}>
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

              {!loading && pagination && pagination.totalPages > 1 && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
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
        message={confirmDialog.payout ? `Creator: ${confirmDialog.payout.instructorName || confirmDialog.payout.instructorId} (${confirmDialog.payout.instructorId}). Yêu cầu: ${confirmDialog.payout.id}. Số tiền: ${formatMoney(confirmDialog.payout.amount)}. Tài khoản: ${confirmDialog.payout.bankAccountMasked}. ${confirmDialog.nextStatus === 'REJECTED'
          ? `Lý do: ${rejectReason.trim()}. Creator sẽ nhận được lý do từ chối và số tiền giữ cho yêu cầu này được hoàn lại vào số dư.`
          : `Chỉ duyệt nếu bạn đã chuyển đúng ${formatMoney(confirmDialog.payout.amount)} đến tài khoản đã lưu. Thao tác này xác nhận hoàn tất; Creator sẽ được thông báo.`}` : ''}
        variant={confirmDialog.nextStatus === 'REJECTED' ? 'danger' : 'default'}
        confirmButtonClassName={confirmDialog.nextStatus === 'REJECTED' ? 'bg-[color-mix(in_srgb,hsl(var(--destructive))_85%,black)] hover:bg-[color-mix(in_srgb,hsl(var(--destructive))_75%,black)]' : undefined}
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
              <p><span className="text-muted-foreground">Ngân hàng:</span> <strong className="break-words">{bankDetails.bankName}</strong></p>
              <p><span className="text-muted-foreground">Số tài khoản:</span> <strong className="break-all font-mono">{bankDetails.bankAccount}</strong></p>
              <p><span className="text-muted-foreground">Chủ tài khoản:</span> <strong className="break-words">{bankDetails.accountHolder}</strong></p>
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
