'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Eye,
  Play,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { scheduleTask } from '@/lib/schedule-task';
import {
  approveManualAdminPayoutAction,
  getAdminPayoutsAction,
  getAdminPayoutTransferDetailsAction,
  markAdminPayoutUncertainAction,
  reconcileAdminPayoutNotSentAction,
  revealAdminPayoutBankAction,
  startAdminPayoutTransferAction,
  updateAdminPayoutAction,
  type AdminPayoutAnalyticsDto,
  type AdminPayoutDto,
  type AdminPayoutStatus,
  type AdminPayoutTransferDetailsDto,
} from '@/app/actions/admin';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart, type AdminTimeSeries } from '@/components/admin/AdminTimeSeriesChart';
import { AdminDataState, AdminDrawer } from '@/components/admin/admin-primitives';
import { AdminReauthDialog } from '@/components/admin/AdminReauthDialog';
import { AdminFinanceMetric } from '@/components/admin/admin-finance-widgets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  const initialPayoutId = searchParams.get('payoutId') || '';

  const timeFilter = useMemo(() => parseAdminTimeFilter(new URLSearchParams(searchParamsValue)), [searchParamsValue]);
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
  const [actionLoading, setActionLoading] = useState(false);

  // Drawer state
  const [selectedPayout, setSelectedPayout] = useState<AdminPayoutDto | null>(null);
  const [drawerDetails, setDrawerDetails] = useState<AdminPayoutTransferDetailsDto | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [revealedAccount, setRevealedAccount] = useState<string | null>(null);
  const [bankReference, setBankReference] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [reconcileNote, setReconcileNote] = useState('');

  // Reauth dialogs
  const [revealReauthOpen, setRevealReauthOpen] = useState(false);
  const [settleReauthOpen, setSettleReauthOpen] = useState(false);

  const loadVersion = useRef(0);

  const updateTimeFilter = useCallback(
    (value: AdminTimeFilterValue) => {
      const query = serializeAdminTimeFilter(value, searchParamsValue).toString();
      setPage(1);
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParamsValue],
  );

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

  const openPayoutDrawer = useCallback(async (payout: AdminPayoutDto) => {
    setSelectedPayout(payout);
    setDrawerDetails(null);
    setRevealedAccount(null);
    setRejectNote('');
    setReconcileNote('');
    setBankReference('');
    setDrawerLoading(true);
    const res = await getAdminPayoutTransferDetailsAction(payout.id).catch(() => null);
    setDrawerLoading(false);
    if (res?.success && res.data) {
      setDrawerDetails(res.data);
    } else if (res && !res.success) {
      toast('error', 'Không tải được chi tiết yêu cầu', res.message);
    }
  }, []);

  useEffect(() => {
    if (!initialPayoutId || loading) return;
    const match = items.find((i) => i.id === initialPayoutId);
    if (match) {
      void openPayoutDrawer(match);
      return;
    }
    let active = true;
    void getAdminPayoutTransferDetailsAction(initialPayoutId).then((res) => {
      if (!active || !res.success || !res.data) return;
      const d = res.data;
      setSelectedPayout({
        id: d.payoutId,
        instructorId: '',
        instructorName: d.accountHolder || null,
        amount: d.amount,
        bankAccountMasked: d.bankAccountMasked,
        status: d.status as AdminPayoutStatus,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setDrawerDetails(d);
    });
    return () => {
      active = false;
    };
  }, [initialPayoutId, items, loading, openPayoutDrawer]);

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
      values: Object.fromEntries(
        PAYOUT_STATUS_SERIES.map((series) => [series.key, valuesByBucket.get(bucket.key)?.get(series.status) ?? 0]),
      ),
    }));
  }, [analytics?.series, chartMeasure, timeRange.buckets]);

  async function refreshActiveDrawer(payoutId: string) {
    await fetchPayouts();
    const res = await getAdminPayoutTransferDetailsAction(payoutId).catch(() => null);
    if (res?.success && res.data) setDrawerDetails(res.data);
  }

  async function handleApprove() {
    if (!selectedPayout) return;
    setActionLoading(true);
    const res = await updateAdminPayoutAction(selectedPayout.id, 'APPROVED', 'Đã duyệt kiểm tra điều kiện chi trả');
    setActionLoading(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể duyệt yêu cầu', res.message);
      return;
    }
    setSelectedPayout(res.data);
    toast('success', 'Đã duyệt yêu cầu rút tiền', 'Admin khác cần thực hiện bước chuyển khoản và xác nhận tất toán.');
    await refreshActiveDrawer(selectedPayout.id);
  }

  async function handleReject() {
    if (!selectedPayout) return;
    if (rejectNote.trim().length < 10) {
      toast('error', 'Thiếu lý do từ chối', 'Nhập lý do tối thiểu 10 ký tự.');
      return;
    }
    setActionLoading(true);
    const res = await updateAdminPayoutAction(selectedPayout.id, 'REJECTED', rejectNote.trim());
    setActionLoading(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể từ chối', res.message);
      return;
    }
    setSelectedPayout(res.data);
    toast('success', 'Đã từ chối yêu cầu rút tiền');
    await refreshActiveDrawer(selectedPayout.id);
  }

  const attempts = drawerDetails?.attempts ?? [];
  const unknownAttempt = attempts.find((a) => a.status === 'UNKNOWN');
  const inProgressAttempt = attempts.find((a) => a.status === 'IN_PROGRESS');
  const hasUnknownAttempt = Boolean(unknownAttempt);
  const hasInProgressAttempt = Boolean(inProgressAttempt);

  async function handleStartTransfer() {
    if (!selectedPayout) return;
    setActionLoading(true);
    const res = await startAdminPayoutTransferAction(selectedPayout.id);
    setActionLoading(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể bắt đầu chuyển khoản', res.message);
      return;
    }
    toast('success', 'Đã khởi tạo lần chuyển khoản (IN_PROGRESS)');
    await refreshActiveDrawer(selectedPayout.id);
  }

  async function handleMarkUncertain() {
    if (!selectedPayout || !inProgressAttempt) return;
    setActionLoading(true);
    const res = await markAdminPayoutUncertainAction(
      selectedPayout.id,
      inProgressAttempt.id,
      'Cần đối soát ngân hàng trước khi xác nhận',
    );
    setActionLoading(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể đánh dấu UNKNOWN', res.message);
      return;
    }
    toast('success', 'Đã đánh dấu lần chuyển khoản cần đối soát (UNKNOWN)');
    await refreshActiveDrawer(selectedPayout.id);
  }

  async function handleReconcileNotSent() {
    if (!selectedPayout || !unknownAttempt) return;
    if (reconcileNote.trim().length < 6) {
      toast('error', 'Thiếu ghi chú đối soát', 'Nhập ghi chú xác minh tối thiểu 6 ký tự.');
      return;
    }
    setActionLoading(true);
    const res = await reconcileAdminPayoutNotSentAction(
      selectedPayout.id,
      unknownAttempt.id,
      reconcileNote.trim(),
    );
    setActionLoading(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể đối soát NOT_SENT', res.message);
      return;
    }
    setReconcileNote('');
    toast('success', 'Đã xác nhận chưa chuyển tiền (NOT_SENT). Có thể khởi tạo lại lượt mới.');
    await refreshActiveDrawer(selectedPayout.id);
  }

  return (
    <div className="min-w-0 space-y-5 pb-2">
      <PageHeader
        title="Quản lý rút tiền"
        description="Quy trình duyệt, khởi tạo chuyển khoản, soi chứng từ ngân hàng (reauth) và tất toán tách người duyệt/chi."
        variant="workspace"
        className="py-1 md:py-2 [&_h1]:text-2xl [&_p]:text-sm"
      />

      <AdminTimeFilter
        compact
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
            <AdminFinanceMetric label="Yêu cầu trong kỳ" value={analytics?.totalRequests} hint="Theo ngày tạo" icon={<Wallet className="size-5" />} loading={loading} />
            <AdminFinanceMetric label="Creator có yêu cầu" value={analytics?.uniqueCreators} hint="Theo bộ lọc" icon={<Users className="size-5" />} loading={loading} />
            <AdminFinanceMetric label="Giá trị yêu cầu" value={analytics ? formatMoney(analytics.totalAmount) : undefined} hint="Tổng giá trị tạo trong kỳ" icon={<DollarSign className="size-5" />} loading={loading} />
            <AdminFinanceMetric label="Chờ duyệt" value={analyticsStatusTotals?.PENDING.count} hint={analyticsStatusTotals ? formatMoney(analyticsStatusTotals.PENDING.amount) : '—'} icon={<Clock className="size-5" />} loading={loading} />
            <AdminFinanceMetric label="Đã duyệt, chờ chi" value={analyticsStatusTotals?.APPROVED.count} hint={analyticsStatusTotals ? formatMoney(analyticsStatusTotals.APPROVED.amount) : '—'} icon={<CheckCircle2 className="size-5" />} loading={loading} />
          </section>

          <section aria-labelledby="payout-chart-heading" className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader id="payout-chart-heading" title="Diễn biến yêu cầu" description="Theo ngày tạo và trạng thái hiện tại." className="pb-0" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant={chartMeasure === 'count' ? 'default' : 'outline'} onClick={() => setChartMeasure('count')}>
                  Số yêu cầu
                </Button>
                <Button type="button" size="sm" variant={chartMeasure === 'amount' ? 'default' : 'outline'} onClick={() => setChartMeasure('amount')}>
                  Giá trị yêu cầu
                </Button>
              </div>
            </div>

            {loading ? (
              <LoadingState compact title="Đang tải biểu đồ yêu cầu rút tiền..." />
            ) : (
              <AdminTimeSeriesChart
                title={chartMeasure === 'count' ? 'Yêu cầu theo trạng thái' : 'Giá trị yêu cầu theo trạng thái'}
                buckets={analytics?.totalRequests ? timeRange.buckets : []}
                series={PAYOUT_STATUS_SERIES}
                data={chartData}
                kind="line"
                presentation="area"
                valueFormatter={chartMeasure === 'amount' ? formatMoney : (value) => value.toLocaleString('vi-VN')}
                axisValueFormatter={(value) => formatChartValue(value, chartMeasure)}
              />
            )}
          </section>

          <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
            <CardHeader className="border-b border-border/60 p-5">
              <div className="space-y-4">
                <div>
                  <CardTitle className="text-sm font-bold">Danh sách yêu cầu rút tiền</CardTitle>
                  <CardDescription className="text-xs">Nhấn Xem & xử lý để mở ngăn chi tiết và thực hiện quy trình chi trả an toàn.</CardDescription>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="relative">
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Lọc theo mã Creator"
                      placeholder="Lọc theo mã Creator..."
                      className="h-10 rounded-xl bg-muted/40 pl-9"
                      value={instructorFilter}
                      onChange={(e) => {
                        setPage(1);
                        setInstructorFilter(e.target.value);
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
                      { label: 'Chờ xử lý (PENDING)', value: 'PENDING' },
                      { label: 'Đã duyệt (APPROVED)', value: 'APPROVED' },
                      { label: 'Từ chối (REJECTED)', value: 'REJECTED' },
                      { label: 'Đã chi trả (PAID)', value: 'PAID' },
                    ]}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <LoadingState title="Đang tải yêu cầu rút tiền..." />
              ) : items.length === 0 ? (
                <EmptyState icon={Wallet} title="Không có yêu cầu rút tiền" description="Không tìm thấy yêu cầu phù hợp." />
              ) : (
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Creator</TableHead>
                      <TableHead className="text-xs">Số tiền</TableHead>
                      <TableHead className="text-xs">Tài khoản (Che giấu)</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-xs">Ngày tạo</TableHead>
                      <TableHead className="text-right text-xs">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((payout) => (
                      <TableRow key={payout.id}>
                        <TableCell>
                          <p className="text-xs font-semibold">{payout.instructorName || payout.instructorId}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">{payout.id.slice(0, 10)}…</p>
                        </TableCell>
                        <TableCell className="text-xs font-bold tabular-nums">{formatMoney(payout.amount)}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{payout.bankAccountMasked}</TableCell>
                        <TableCell>
                          <StatusBadge status={payout.status} size="sm" />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{formatCreatedAt(payout.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => void openPayoutDrawer(payout)}>
                            Xem & xử lý
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {!loading && pagination && pagination.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Trang {pagination.page} / {pagination.totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((c) => c - 1)}>
                      <ChevronLeft className="mr-1 size-4" /> Trước
                    </Button>
                    <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((c) => c + 1)}>
                      Sau <ChevronRight className="ml-1 size-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Payout Detail & Strict Lifecycle Drawer */}
      <AdminDrawer
        open={Boolean(selectedPayout)}
        onOpenChange={(open) => {
          if (!open) setSelectedPayout(null);
        }}
        title={selectedPayout ? `Rút tiền · ${formatMoney(selectedPayout.amount)}` : 'Chi tiết rút tiền'}
        subtitle={selectedPayout?.instructorName || selectedPayout?.instructorId}
        entityId={selectedPayout?.id}
      >
        <AdminDataState loading={drawerLoading}>
          {selectedPayout && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selectedPayout.status} size="sm" />
                {drawerDetails?.approvedBy && (
                  <Badge variant="outline">Đã duyệt: {drawerDetails.approvedBy === 'SYSTEM_AUTO_APPROVE' ? 'Tự động' : 'Admin duyệt'}</Badge>
                )}
                {drawerDetails?.processedBy && (
                  <Badge variant="outline">Đã chi: Admin tất toán</Badge>
                )}
              </div>

              {/* Masked / Gated Bank Info */}
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                    Thông tin tài khoản nhận (che mặc định)
                  </p>
                  {!revealedAccount && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setRevealReauthOpen(true)}>
                      <Eye className="mr-1 size-3.5" aria-hidden="true" />
                      Hiện STK đầy đủ (Re-auth)
                    </Button>
                  )}
                </div>
                <p>Ngân hàng: <strong>{drawerDetails?.bankName || '—'}</strong></p>
                <p>Chủ tài khoản: <strong>{drawerDetails?.accountHolder || '—'}</strong></p>
                <p>
                  Số tài khoản:{' '}
                  <strong className="font-mono">{revealedAccount ?? drawerDetails?.bankAccountMasked ?? selectedPayout.bankAccountMasked}</strong>
                </p>
              </div>

              {/* Attempts History */}
              <div className="space-y-2">
                <p className="font-semibold">Lịch sử lượt chuyển khoản ({attempts.length})</p>
                {attempts.length === 0 ? (
                  <p className="text-muted-foreground">Chưa có lượt khởi tạo chuyển khoản nào.</p>
                ) : (
                  attempts.map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-2.5">
                      <div>
                        <p className="font-semibold">Lượt #{a.attemptNumber} · {a.status}</p>
                        <p className="font-mono text-muted-foreground">{a.providerReference || 'Chưa có mã UNC'}</p>
                      </div>
                      <Badge variant={a.status === 'UNKNOWN' ? 'danger' : a.status === 'SETTLED' ? 'success' : 'outline'}>
                        {a.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>

              {/* Lifecycle Controls */}
              {selectedPayout.status === 'PENDING' && (
                <div className="space-y-3 rounded-xl border border-border/70 p-3.5">
                  <p className="font-semibold">Bước 1: Duyệt hoặc Từ chối yêu cầu</p>
                  <Button type="button" size="sm" disabled={actionLoading} onClick={() => void handleApprove()}>
                    <CheckCircle2 className="mr-1.5 size-3.5" aria-hidden="true" />
                    Duyệt yêu cầu (APPROVED)
                  </Button>
                  <div className="space-y-2 border-t border-border/60 pt-2.5">
                    <Label htmlFor="drawer-payout-reject">Lý do từ chối (tối thiểu 10 ký tự)</Label>
                    <Input
                      id="drawer-payout-reject"
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Nhập lý do từ chối cụ thể..."
                    />
                    <Button type="button" size="sm" variant="destructive" disabled={actionLoading} onClick={() => void handleReject()}>
                      <XCircle className="mr-1.5 size-3.5" aria-hidden="true" />
                      Từ chối yêu cầu
                    </Button>
                  </div>
                </div>
              )}

              {selectedPayout.status === 'APPROVED' && (
                <div className="space-y-3 rounded-xl border border-border/70 p-3.5">
                  <p className="font-semibold">Bước 2 & 3: Chuyển khoản & Tất toán (tách người duyệt)</p>

                  {hasUnknownAttempt ? (
                    <div className="space-y-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                      <p className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                        Đang có lượt chuyển trạng thái UNKNOWN — bị chặn tất toán mù.
                      </p>
                      <Input
                        value={reconcileNote}
                        onChange={(e) => setReconcileNote(e.target.value)}
                        placeholder="Ghi chú xác minh từ ngân hàng (chưa chuyển tiền)..."
                        className="bg-white text-foreground"
                      />
                      <Button type="button" size="sm" variant="outline" disabled={actionLoading} onClick={() => void handleReconcileNotSent()}>
                        Đối soát: Chưa chuyển tiền (NOT_SENT)
                      </Button>
                    </div>
                  ) : !hasInProgressAttempt ? (
                    <div className="space-y-2">
                      <p className="text-muted-foreground">Khởi tạo lượt chuyển khoản trước khi nhập mã UNC và xác nhận tất toán.</p>
                      <Button type="button" size="sm" disabled={actionLoading} onClick={() => void handleStartTransfer()}>
                        <Play className="mr-1.5 size-3.5" aria-hidden="true" />
                        Bắt đầu chuyển khoản
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <Input
                        value={bankReference}
                        onChange={(e) => setBankReference(e.target.value)}
                        placeholder="Mã tham chiếu ngân hàng / số UNC..."
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={actionLoading} onClick={() => setSettleReauthOpen(true)}>
                          <CheckCircle2 className="mr-1.5 size-3.5" aria-hidden="true" />
                          Xác nhận đã chi trả (Re-auth)
                        </Button>
                        <Button type="button" size="sm" variant="outline" disabled={actionLoading} onClick={() => void handleMarkUncertain()}>
                          Đánh dấu chưa rõ (UNKNOWN)
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </AdminDataState>
      </AdminDrawer>

      <AdminReauthDialog
        open={revealReauthOpen}
        onOpenChange={setRevealReauthOpen}
        actionTitle="Xác thực xem số tài khoản ngân hàng"
        operation="PAYOUT_REVEAL_BANK"
        targetId={selectedPayout?.id ?? ''}
        getPayload={({ reason }) => ({ payoutId: selectedPayout?.id ?? '', reason })}
        requireReason
        confirmLabel="Hiện số tài khoản"
        onVerified={async ({ reauthToken, reason }) => {
          if (!selectedPayout) return false;
          const res = await revealAdminPayoutBankAction(selectedPayout.id, { reauthToken, reason });
          if (!res.success || !res.data) {
            toast('error', 'Không thể mở thông tin ngân hàng', res.message);
            return false;
          }
          setRevealedAccount(res.data.bankAccount);
          toast('success', 'Đã ghi nhận tra cứu STK vào nhật ký kiểm toán');
          return true;
        }}
      />

      <AdminReauthDialog
        open={settleReauthOpen}
        onOpenChange={setSettleReauthOpen}
        actionTitle="Xác nhận tất toán chi trả Creator"
        operation="PAYOUT_SETTLE"
        targetId={selectedPayout?.id ?? ''}
        getPayload={() => ({ payoutId: selectedPayout?.id ?? '', settlementReference: bankReference.trim() || 'manual' })}
        requireReason
        confirmLabel="Hoàn tất chi trả (PAID)"
        onVerified={async ({ reauthToken, reason }) => {
          if (!selectedPayout) return false;
          const res = await approveManualAdminPayoutAction(selectedPayout.id, {
            reauthToken,
            bankReference: bankReference.trim() || undefined,
            note: reason,
          });
          if (!res.success || !res.data) {
            toast('error', 'Không thể hoàn tất chi trả', res.message);
            return false;
          }
          setSelectedPayout(res.data);
          toast('success', 'Đã xác nhận tất toán chi trả (PAID)');
          await refreshActiveDrawer(selectedPayout.id);
          return true;
        }}
      />
    </div>
  );
}
