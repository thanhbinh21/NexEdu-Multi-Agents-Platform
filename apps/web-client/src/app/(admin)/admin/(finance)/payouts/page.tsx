'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
import { QRCodeSVG } from 'qrcode.react';
import { buildPayoutVietQrPayload } from '@/lib/vietqr';
import { getPayoutTransferMode } from '@/lib/creator/payout-transfer-mode';
import { getPayoutSimulationPresentation } from '@/lib/creator/creator-earnings';
import { scheduleTask } from '@/lib/schedule-task';
import {
  approveManualAdminPayoutAction,
  getAdminPayoutsAction,
  getAdminPayoutTransferDetailsAction,
  markAdminPayoutUncertainAction,
  reconcileAdminPayoutTransferAction,
  type PayoutReconciliationCommand,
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
import { AdminFinanceLoading, AdminFinanceMetric } from '@/components/admin/admin-finance-widgets';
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
  { key: 'PAID', status: 'PAID', label: 'Đã hoàn tất', colorToken: 'success' },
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

function payoutFromTransferDetails(details: AdminPayoutTransferDetailsDto): AdminPayoutDto {
  const latestAttempt = details.attempts?.[0];
  return {
    id: details.payoutId,
    instructorId: details.instructorId,
    instructorName: details.accountHolder || null,
    amount: details.amount,
    bankAccountMasked: details.bankAccountMasked,
    status: details.status as AdminPayoutStatus,
    adminNote: details.adminNote ?? null,
    processedAt: details.processedAt ?? null,
    settledAt: details.settledAt ?? null,
    transferStartedAt: details.transferStartedAt ?? null,
    attemptCount: details.attempts?.length ?? 0,
    lastAttemptId: latestAttempt?.id ?? null,
    lastAttemptNumber: latestAttempt?.attemptNumber ?? null,
    lastAttemptStatus: latestAttempt?.status ?? null,
    createdAt: details.createdAt,
    updatedAt: details.settledAt ?? details.processedAt ?? details.transferStartedAt ?? details.createdAt,
  };
}

function AdminPayoutsContent() {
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerDetails, setDrawerDetails] = useState<AdminPayoutTransferDetailsDto | null>(null);
  const drawerDetailsRef = useRef<AdminPayoutTransferDetailsDto | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerSyncing, setDrawerSyncing] = useState(false);
  const [drawerDetailsError, setDrawerDetailsError] = useState(false);
  const [revealedAccount, setRevealedAccount] = useState<{ payoutId: string; value: string; qrAttemptId: string | null } | null>(null);
  useEffect(() => {
    if (!revealedAccount) return;
    const timer = window.setTimeout(() => setRevealedAccount(null), 60_000);
    return () => window.clearTimeout(timer);
  }, [revealedAccount]);
  const [bankReference, setBankReference] = useState('');
  const [debitConfirmed, setDebitConfirmed] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [outcome, setOutcome] = useState<'' | 'SENT' | 'NOT_SENT'>('');
  const [reconciliation, setReconciliation] = useState<PayoutReconciliationCommand | null>(null);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const activePayoutId = useRef<string | null>(null);
  const detailLoadVersion = useRef(0);
  const handledDeepLink = useRef<string | null>(null);
  useEffect(() => () => { activePayoutId.current = null; detailLoadVersion.current += 1; }, []);

  const [revealing, setRevealing] = useState(false);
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

  const resetPayoutDrawer = useCallback((id: string | null, payout: AdminPayoutDto | null) => {
    detailLoadVersion.current += 1;
    activePayoutId.current = id;
    setDrawerOpen(Boolean(id));
    setSelectedPayout(payout);
    drawerDetailsRef.current = null;
    setDrawerDetails(null);
    setDrawerLoading(false);
    setDrawerSyncing(false);
    setDrawerDetailsError(false);
    setRevealedAccount(null);
    setRejectNote('');
    setOutcome('');
    setReconciliation(null);
    setReconcileOpen(false);
    setSettleReauthOpen(false);
    setBankReference('');
    setDebitConfirmed(false);
  }, []);

  const loadDrawerDetails = useCallback(async (payoutId: string, foreground = true): Promise<AdminPayoutTransferDetailsDto | null> => {
    const version = ++detailLoadVersion.current;
    if (foreground) {
      setDrawerLoading(true);
      setDrawerDetails(null);
    } else {
      setDrawerSyncing(true);
    }
    setDrawerDetailsError(false);
    const res = await getAdminPayoutTransferDetailsAction(payoutId).catch(() => null);
    if (activePayoutId.current !== payoutId || version !== detailLoadVersion.current) return null;
    setDrawerLoading(false);
    setDrawerSyncing(false);
    if (!res?.success || !res.data || res.data.payoutId !== payoutId) {
      drawerDetailsRef.current = null;
      setDrawerDetails(null);
      setDrawerDetailsError(true);
      setRevealedAccount(null);
      setBankReference('');
      setDebitConfirmed(false);
      setReconcileOpen(false);
      setReconciliation(null);
      setOutcome('');
      setRejectNote('');
      setSettleReauthOpen(false);
      return null;
    }
    const details = res.data;
    const previous = drawerDetailsRef.current;
    const previousAttempt = previous?.attempts?.[0];
    const latestAttempt = details.attempts?.[0];
    const decisionChanged = previous?.status !== details.status || previous?.approvedBy !== details.approvedBy
      || previous?.bankName !== details.bankName || previous?.accountHolder !== details.accountHolder
      || previous?.settlementMode !== details.settlementMode
      || previous?.amount !== details.amount || previous?.bankAccountMasked !== details.bankAccountMasked;
    const attemptChanged = previousAttempt?.id !== latestAttempt?.id || previousAttempt?.status !== latestAttempt?.status
      || previousAttempt?.amountVnd !== latestAttempt?.amountVnd
      || previousAttempt?.destinationFingerprint !== latestAttempt?.destinationFingerprint
      || previousAttempt?.providerReference !== latestAttempt?.providerReference
      || previous?.simulationContent !== details.simulationContent;
    drawerDetailsRef.current = details;
    if (decisionChanged || attemptChanged) {
      setRevealedAccount(null);
      setBankReference('');
      setDebitConfirmed(false);
      setReconcileOpen(false);
      setReconciliation(null);
      setOutcome('');
      setRejectNote('');
      setSettleReauthOpen(false);
    }
    setDrawerDetails(details);
    setDrawerOpen(true);
    setSelectedPayout(current => current?.id === payoutId ? { ...current, ...payoutFromTransferDetails(details) } : current ?? payoutFromTransferDetails(details));
    setItems(current => current.map(item => item.id === payoutId ? { ...item, ...payoutFromTransferDetails(details) } : item));
    return details;
  }, []);

  const openPayoutDrawer = useCallback(async (payout: AdminPayoutDto) => {
    resetPayoutDrawer(payout.id, payout);
    await loadDrawerDetails(payout.id);
  }, [loadDrawerDetails, resetPayoutDrawer]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchPayouts();
      const payoutId = activePayoutId.current;
      if (payoutId && !drawerDetailsError) void loadDrawerDetails(payoutId, false);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [drawerDetailsError, fetchPayouts, loadDrawerDetails]);

  useEffect(() => {
    if (!initialPayoutId) { handledDeepLink.current = null; return; }
    if (loading || handledDeepLink.current === initialPayoutId) return;
    handledDeepLink.current = initialPayoutId;
    const match = items.find((i) => i.id === initialPayoutId);
    return scheduleTask(() => {
      if (match) {
        void openPayoutDrawer(match);
        return;
      }
      resetPayoutDrawer(initialPayoutId, null);
      void loadDrawerDetails(initialPayoutId);
    });
  }, [initialPayoutId, items, loading, loadDrawerDetails, openPayoutDrawer, resetPayoutDrawer]);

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

  async function refreshActiveDrawer(payoutId: string): Promise<AdminPayoutTransferDetailsDto | null> {
    await fetchPayouts();
    return loadDrawerDetails(payoutId);
  }

  async function verifyPayoutMutation(
    payoutId: string,
    successTitle: string,
    isApplied: (details: AdminPayoutTransferDetailsDto) => boolean,
  ) {
    const details = await refreshActiveDrawer(payoutId);
    if (details && isApplied(details)) {
      toast('success', successTitle);
      return details;
    }
    toast(
      'error',
      'Chưa thể xác minh trạng thái yêu cầu',
      details
        ? 'Chi tiết mới nhất đã được tải. Kiểm tra trạng thái hiện tại trước khi tiếp tục.'
        : 'Không tải được chi tiết mới nhất. Các thao tác chuyển tiếp sẽ bị khóa cho đến khi tải lại thành công.',
    );
    return details;
  }

  const drawerDetailsCurrent = Boolean(selectedPayout && drawerDetails?.payoutId === selectedPayout.id);
  const displayedStatus = drawerDetailsCurrent ? drawerDetails?.status as AdminPayoutStatus : selectedPayout?.status;
  const isSimulatedPayout = selectedPayout?.simulation === true || (drawerDetailsCurrent && drawerDetails?.simulation === true);
  const payoutSimulationPresentation = getPayoutSimulationPresentation(displayedStatus ?? '', isSimulatedPayout);
  const attempts = drawerDetailsCurrent ? drawerDetails?.attempts ?? [] : [];
  const transferMode = getPayoutTransferMode(drawerDetailsCurrent ? drawerDetails?.settlementMode ?? null : null);
  const unknownAttempt = attempts.find((a) => a.status === 'UNKNOWN');
  const inProgressAttempt = attempts.find((a) => a.status === 'IN_PROGRESS');
  const verifiedAttempt = attempts.find((a) => a.status === 'VERIFIED_SENT');
  const settlementAttempt = verifiedAttempt ?? inProgressAttempt;
  const settlementReference = (verifiedAttempt?.providerReference ?? bankReference).trim();
  const drawerReady = drawerDetailsCurrent && !drawerLoading && !drawerDetailsError;
  const hasBlockingAttempt = Boolean(unknownAttempt || inProgressAttempt || verifiedAttempt || attempts.some(attempt => attempt.status === 'SETTLED'));
  const canReviewPayout = Boolean(drawerReady && !drawerSyncing && !actionLoading && !hasBlockingAttempt
    && (displayedStatus === 'PENDING' || displayedStatus === 'APPROVED'));
  const canApprovePayout = canReviewPayout && displayedStatus === 'PENDING';
  const canRejectPayout = canReviewPayout;
  const canStartTransfer = Boolean(drawerReady && !drawerSyncing && !actionLoading && displayedStatus === 'APPROVED' && !hasBlockingAttempt
    && transferMode.actionsEnabled && drawerDetails?.hasBankSnapshot === true && Boolean(drawerDetails.approvedBy?.trim()));
  const settlementPayload = selectedPayout && settlementAttempt?.destinationFingerprint
    && settlementReference.length >= 3 && settlementReference.length <= 200
    ? {
      payoutId: selectedPayout.id,
      attemptId: settlementAttempt.id,
      settlementReference,
      amountVnd: settlementAttempt.amountVnd,
      destinationFingerprint: settlementAttempt.destinationFingerprint,
      debitConfirmed: true as const,
      ...transferMode.payload,
    }
    : null;
  const canSettlePayout = Boolean(drawerReady && !drawerSyncing && displayedStatus === 'APPROVED' && !actionLoading
    && transferMode.actionsEnabled && (!transferMode.isSimulation || Boolean(drawerDetails?.simulationContent?.trim()))
    && drawerDetails?.hasBankSnapshot === true && Boolean(drawerDetails.approvedBy?.trim())
    && settlementPayload && debitConfirmed);

  useEffect(() => {
    setBankReference('');
    setDebitConfirmed(false);
  }, [selectedPayout?.id, settlementAttempt?.id, settlementAttempt?.status]);

  async function handleApprove() {
    if (!selectedPayout || !canApprovePayout || actionLoading) return;
    const id = selectedPayout.id;
    setActionLoading(true);
    await updateAdminPayoutAction(id, 'APPROVED', 'Đã duyệt kiểm tra điều kiện chi trả').catch(() => null);
    try {
      await verifyPayoutMutation(id, 'Yêu cầu đã được duyệt', details => details.status === 'APPROVED');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReject() {
    if (!selectedPayout || !canRejectPayout || actionLoading) return;
    if (rejectNote.trim().length < 10) {
      toast('error', 'Thiếu lý do từ chối', 'Nhập lý do tối thiểu 10 ký tự.');
      return;
    }
    const id = selectedPayout.id;
    setActionLoading(true);
    await updateAdminPayoutAction(id, 'REJECTED', rejectNote.trim()).catch(() => null);
    try {
      await verifyPayoutMutation(id, 'Yêu cầu đã được từ chối', details => details.status === 'REJECTED');
    } finally {
      setActionLoading(false);
    }
  }

  const revealedBankAccount = revealedAccount?.payoutId === selectedPayout?.id ? revealedAccount?.value : null;

  const qr = revealedBankAccount && drawerDetails && drawerReady && displayedStatus === 'APPROVED'
    && transferMode.canShowQr
    && inProgressAttempt?.startedByMe && inProgressAttempt.id === revealedAccount?.qrAttemptId
    && inProgressAttempt.amountVnd === drawerDetails.amount && !unknownAttempt && !verifiedAttempt
    && !attempts.some(attempt => attempt.status === 'SETTLED')
    && !debitConfirmed && !bankReference.trim() && !actionLoading && !drawerSyncing
    ? buildPayoutVietQrPayload({
      payoutId: drawerDetails.payoutId, bankName: drawerDetails.bankName,
      accountNumber: revealedBankAccount, amountVnd: inProgressAttempt.amountVnd,
    }) : null;

  async function revealBank(details: AdminPayoutTransferDetailsDto) {
    const version = detailLoadVersion.current;
    setRevealing(true);
    const res = await revealAdminPayoutBankAction(details.payoutId).catch(() => null);
    setRevealing(false);
    if (version !== detailLoadVersion.current || activePayoutId.current !== details.payoutId) return;
    const bank = res?.data;
    if (!res?.success || !bank?.bankAccount || bank.payoutId !== details.payoutId
      || bank.bankName !== details.bankName || bank.bankAccountMasked !== details.bankAccountMasked) {
      toast('error', 'Không thể xem tài khoản nhận tiền', 'Hãy tải lại chi tiết yêu cầu hoặc kiểm tra quyền truy cập.');
      return;
    }
    setRevealedAccount({ payoutId: bank.payoutId, value: bank.bankAccount, qrAttemptId: bank.qrAttemptId });
  }

  async function handleStartTransfer() {
    if (!selectedPayout || !canStartTransfer || actionLoading) return;
    const id = selectedPayout.id;
    const nextAttemptNumber = attempts.length + 1;
    setActionLoading(true);
    await startAdminPayoutTransferAction(id, nextAttemptNumber).catch(() => null);
    try {
      const details = await refreshActiveDrawer(id);
      const attempt = details?.attempts?.find(candidate => candidate.attemptNumber === nextAttemptNumber);
      if (details?.status === 'APPROVED' && attempt?.status === 'IN_PROGRESS') {
        if (transferMode.canShowQr && attempt.startedByMe && drawerDetailsRef.current === details && activePayoutId.current === id) await revealBank(details);
        toast(attempt.startedByMe ? 'success' : 'info', attempt.startedByMe
          ? transferMode.isSimulation ? 'Lượt mô phỏng đang được xử lý.' : 'Lượt chuyển khoản đang được xử lý.'
          : 'Admin khác đang xử lý. Không chuyển khoản lại.');
      } else {
        toast('error', 'Chưa thể xác minh trạng thái yêu cầu', details
          ? 'Chi tiết mới nhất đã được tải. Kiểm tra trạng thái hiện tại trước khi tiếp tục.'
          : 'Không tải được chi tiết mới nhất. Các thao tác chuyển tiếp sẽ bị khóa cho đến khi tải lại thành công.');
      }
    } finally {
      setActionLoading(false);
    }
  }

  async function handleMarkUncertain() {
    if (!selectedPayout || !inProgressAttempt || !drawerReady || drawerSyncing || actionLoading) return;
    const id = selectedPayout.id;
    const attemptId = inProgressAttempt.id;
    setActionLoading(true);
    await markAdminPayoutUncertainAction(id, attemptId, 'Cần đối soát ngân hàng trước khi xác nhận').catch(() => null);
    try {
      await verifyPayoutMutation(id, 'Lượt chuyển khoản đã được đánh dấu cần đối soát', details => details.attempts?.some(attempt => attempt.id === attemptId && attempt.status === 'UNKNOWN') === true);
    } finally {
      setActionLoading(false);
    }
  }

  function prepareReconciliation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPayout || !drawerReady || drawerSyncing || !unknownAttempt?.destinationFingerprint || !outcome) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const amountVnd = Number(field('amountVnd'));
    const observed = new Date(field('observedAt'));
    if (amountVnd !== unknownAttempt.amountVnd || !Number.isFinite(observed.getTime())) {
      toast('error', 'Kiểm tra lại số tiền và thời điểm đối chiếu với chứng từ.');
      return;
    }
    setReconciliation({
      commandId: reconciliation?.commandId ?? crypto.randomUUID(),
      attemptId: unknownAttempt.id, outcome, reason: field('reason'),
      evidence: {
        reference: field('reference'), instructionReference: field('instructionReference'),
        documentSha256: field('documentSha256').toLowerCase(), observedAt: observed.toISOString(),
        amountVnd, destinationFingerprint: unknownAttempt.destinationFingerprint, reviewedBankEvidence: true,
        finalResult: outcome === 'SENT' ? 'DEBIT_CONFIRMED' : 'NOT_EXECUTED_NO_PENDING',
      },
      ...(outcome === 'SENT' ? { bankTransferReference: field('bankTransferReference') } : {}),
    });
    setReconcileOpen(true);
  }

  return (
    <div className="min-w-0 space-y-5 pb-2">
      <PageHeader
        title="Quản lý rút tiền"
        description="Duyệt yêu cầu, đối chiếu chứng từ và xác nhận chi trả. Người duyệt và người xác nhận chi trả phải khác nhau."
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
                      { label: 'Đã hoàn tất (PAID)', value: 'PAID' },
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
                    {items.map((payout) => {
                      const simulationPresentation = getPayoutSimulationPresentation(payout.status, payout.simulation);
                      return (
                        <TableRow key={payout.id}>
                          <TableCell>
                            <p className="text-xs font-semibold">{payout.instructorName || payout.instructorId}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">{payout.id.slice(0, 10)}…</p>
                          </TableCell>
                          <TableCell className="text-xs font-bold tabular-nums">{formatMoney(payout.amount)}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{payout.bankAccountMasked}</TableCell>
                          <TableCell>
                            <StatusBadge
                              status={payout.status}
                              customLabel={simulationPresentation?.statusLabel}
                              size="sm"
                            />
                            {simulationPresentation?.noTransferMessage && (
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {simulationPresentation.noTransferMessage}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{formatCreatedAt(payout.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <Button type="button" size="sm" variant="outline" onClick={() => void openPayoutDrawer(payout)}>
                              Xem & xử lý
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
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
        open={drawerOpen}
        onOpenChange={(open) => {
          if (!open) resetPayoutDrawer(null, null);
        }}
        title={selectedPayout ? `Rút tiền · ${formatMoney(selectedPayout.amount)}` : 'Chi tiết rút tiền'}
        subtitle={selectedPayout?.instructorName || selectedPayout?.instructorId}
        entityId={selectedPayout?.id ?? activePayoutId.current ?? undefined}
      >
        <AdminDataState
          loading={drawerLoading}
          error={drawerDetailsError ? 'Chưa thể xác minh trạng thái mới nhất. Tải lại chi tiết trước khi tiếp tục.' : null}
          onRetry={() => {
            const id = activePayoutId.current;
            if (id) void refreshActiveDrawer(id);
          }}
        >
          {selectedPayout && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  status={displayedStatus ?? selectedPayout.status}
                  customLabel={payoutSimulationPresentation?.statusLabel}
                  size="sm"
                />
                {drawerDetails?.approvedBy && (
                  <Badge variant="outline">Đã duyệt: {drawerDetails.approvedBy === 'SYSTEM_AUTO_APPROVE' ? 'Tự động' : 'Admin duyệt'}</Badge>
                )}
                {displayedStatus === 'PAID' && drawerDetails?.processedBy && (
                  <Badge variant="outline">{payoutSimulationPresentation ? 'Đã ghi nhận mô phỏng' : 'Đã chi: Admin tất toán'}</Badge>
                )}
              </div>

              {payoutSimulationPresentation && (
                <p role="status" className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
                  {payoutSimulationPresentation.noTransferMessage}
                </p>
              )}

              {/* Masked / Gated Bank Info */}
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                    Tài khoản nhận tiền
                  </p>
                  {drawerDetails?.hasBankSnapshot && transferMode.canShowQr && (
                    <Button type="button" size="sm" variant="outline" loading={revealing}
                      disabled={!drawerReady || drawerSyncing || actionLoading || revealing}
                      onClick={() => revealedBankAccount ? setRevealedAccount(null) : void revealBank(drawerDetails)}>
                      <Eye className="mr-1 size-3.5" aria-hidden="true" />
                      {revealedBankAccount ? 'Ẩn số tài khoản' : 'Hiện số tài khoản'}
                    </Button>
                  )}
                </div>
                <p>Ngân hàng: <strong>{drawerDetails?.bankName || '—'}</strong></p>
                <p>Chủ tài khoản: <strong>{drawerDetails?.accountHolder || '—'}</strong></p>
                <p>
                  Số tài khoản:{' '}
                  <strong className="font-mono">{revealedBankAccount ?? drawerDetails?.bankAccountMasked ?? selectedPayout.bankAccountMasked}</strong>
                </p>
              </div>

              {transferMode.isSimulation && !payoutSimulationPresentation && (
                <div role="status" aria-label="Thông tin mô phỏng SePay" className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs">
                  <p className="font-semibold">Mô phỏng trên SePay · Không chuyển tiền thật</p>
                  {inProgressAttempt && (
                    <>
                      <p>Số tiền mô phỏng: <strong className="tabular-nums">{formatMoney(inProgressAttempt.amountVnd)}</strong></p>
                      {drawerDetails?.simulationContent?.trim() ? (
                        <p>Nội dung chuyển khoản chính xác:
                          <code className="mt-1 block break-all whitespace-pre-wrap rounded-lg bg-background/70 px-2 py-1 font-mono">
                            {drawerDetails.simulationContent}
                          </code>
                        </p>
                      ) : (
                        <p role="alert" className="font-medium">Chưa có nội dung mô phỏng chính xác. Tải lại chi tiết trước khi xác nhận.</p>
                      )}
                    </>
                  )}
                </div>
              )}

              {qr && drawerDetails && (qr.ok ? (
                <div className="space-y-2 rounded-xl border border-border p-4 text-center">
                  <p className="font-semibold">VietQR · {formatMoney(drawerDetails.amount)}</p>
                  <QRCodeSVG value={qr.payload} level="M" marginSize={4} size={224} role="img"
                    aria-label="VietQR chuyển khoản cho yêu cầu này" className="mx-auto h-auto max-w-full" />
                  <p>Nội dung chuyển khoản <strong className="break-all font-mono">{qr.reference}</strong></p>
                  <p className="text-xs text-amber-800">QR này dùng để chuyển tiền thật. Kiểm tra người nhận và lịch sử giao dịch để tránh chuyển trùng. Chỉ xác nhận đã chi khi ngân hàng ghi nợ.</p>
                </div>
              ) : (
                <p role="status" className="text-sm text-amber-800">Chưa tạo được VietQR. Hãy kiểm tra lại ngân hàng và tài khoản nhận tiền.</p>
              ))}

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
                        {a.reconciliationOutcome && <p className="text-muted-foreground">
                          {a.reconciliationOutcome === 'VERIFIED_SENT'
                            ? 'Quản trị viên đã đối chiếu chứng từ ghi nợ.'
                            : 'Quản trị viên đã đối chiếu chứng từ xác nhận lệnh không thực hiện và không còn chờ.'}
                        </p>}
                      </div>
                      <Badge variant={a.status === 'UNKNOWN' ? 'danger' : a.status === 'SETTLED' ? 'success' : 'outline'}>
                        {a.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>

              {/* Lifecycle Controls */}
              {canReviewPayout && (
                <div className="space-y-3 rounded-xl border border-border/70 p-3.5">
                  <p className="font-semibold">{canApprovePayout ? 'Bước 1: Duyệt hoặc từ chối yêu cầu' : 'Yêu cầu đã duyệt, chưa có lượt chuyển đang xử lý'}</p>
                  {canApprovePayout && <Button type="button" size="sm" disabled={actionLoading} onClick={() => void handleApprove()}>
                    <CheckCircle2 className="mr-1.5 size-3.5" aria-hidden="true" />
                    Duyệt yêu cầu (APPROVED)
                  </Button>}
                  <div className="space-y-2 border-t border-border/60 pt-2.5">
                    <Label htmlFor="drawer-payout-reject">Lý do từ chối (tối thiểu 10 ký tự)</Label>
                    <Input
                      id="drawer-payout-reject"
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Nhập lý do từ chối cụ thể..."
                      maxLength={1000}
                    />
                    <Button type="button" size="sm" variant="destructive" disabled={actionLoading} onClick={() => void handleReject()}>
                      <XCircle className="mr-1.5 size-3.5" aria-hidden="true" />
                      Từ chối yêu cầu
                    </Button>
                  </div>
                </div>
              )}

              {displayedStatus === 'APPROVED' && drawerReady && (
                <div className="space-y-3 rounded-xl border border-border/70 p-3.5">
                  <p className="font-semibold">{!transferMode.actionsEnabled
                    ? 'Chưa thể tiếp tục chi trả'
                    : transferMode.isSimulation
                      ? 'Bước 2 & 3: Mô phỏng & Ghi nhận (tách người duyệt)'
                      : 'Bước 2 & 3: Chuyển khoản & Tất toán (tách người duyệt)'}</p>

                  {!transferMode.actionsEnabled ? (
                    <p role="alert" className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs">
                      Chưa xác định được chế độ chi trả. Cần đối soát trạng thái trước khi tiếp tục; các thao tác ngân hàng đang khóa.
                    </p>
                  ) : transferMode.isSimulation && unknownAttempt ? (
                    <p role="status" className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs">
                      Lượt mô phỏng cần được đọc lại trạng thái chính xác. Không đối soát chứng từ ngân hàng hoặc khởi tạo lượt khác.
                    </p>
                  ) : unknownAttempt ? (
                    <form key={unknownAttempt.id} className="space-y-3 rounded-xl border border-border p-3" onSubmit={prepareReconciliation} onChange={() => setReconciliation(null)}>
                      <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" aria-hidden="true" />Lượt #{unknownAttempt.attemptNumber} đang chờ đối soát</p>
                      <p className="text-muted-foreground">Quản trị viên khác người khởi tạo cần kiểm tra chứng từ ngân hàng của đúng lệnh, số tiền và tài khoản nhận. Nếu lệnh còn chờ hoặc chưa thấy giao dịch, hãy giữ nguyên trạng thái.</p>
                      <Label htmlFor="payout-outcome">Kết luận trên chứng từ</Label>
                      <select id="payout-outcome" className="w-full rounded-md border bg-background p-2" required value={outcome}
                        onChange={e => setOutcome(e.target.value as typeof outcome)}>
                        <option value="">Chọn kết luận cuối cùng</option>
                        <option value="SENT">Ngân hàng xác nhận đã ghi nợ</option>
                        <option value="NOT_SENT">Ngân hàng xác nhận không thực hiện và không còn lệnh chờ</option>
                      </select>
                      <Label htmlFor="payout-proof-locator">Mã hồ sơ lưu chứng từ</Label>
                      <Input id="payout-proof-locator" name="reference" minLength={3} maxLength={160} required />
                      <Label htmlFor="payout-instruction">Mã ngân hàng và mã lệnh gốc (ví dụ BANK:ABC123)</Label>
                      <Input id="payout-instruction" name="instructionReference" pattern="[A-Z0-9][A-Z0-9._:\-]{2,159}" maxLength={160} required />
                      <Label htmlFor="payout-sha">Mã SHA-256 của tệp chứng từ</Label>
                      <Input id="payout-sha" name="documentSha256" pattern="[a-fA-F0-9]{64}" minLength={64} maxLength={64} required />
                      <Label htmlFor="payout-proof-amount">Số tiền ghi trên chứng từ (VNĐ)</Label>
                      <Input id="payout-proof-amount" name="amountVnd" type="number" min={1} step={1} required />
                      <Label htmlFor="payout-proof-time">Thời điểm vừa kiểm tra chứng từ (giờ địa phương)</Label>
                      <Input id="payout-proof-time" name="observedAt" type="datetime-local" step={1} required />
                      {outcome === 'SENT' && (<>
                        <Label htmlFor="payout-transfer-ref">Mã giao dịch đã ghi nợ</Label>
                        <Input id="payout-transfer-ref" name="bankTransferReference" minLength={3} maxLength={200} required />
                      </>)}
                      <Label htmlFor="payout-proof-reason">Căn cứ kết luận</Label>
                      <Input id="payout-proof-reason" name="reason" minLength={6} maxLength={500} required />
                      <label className="flex items-start gap-2"><input key={outcome} type="checkbox" required className="mt-1" />
                        Tôi đã đối chiếu đúng lệnh gốc, người nhận, số tiền và kết quả cuối cùng trên chứng từ ngân hàng.
                      </label>
                      <Button type="submit" size="sm" disabled={!unknownAttempt.destinationFingerprint || !outcome || actionLoading || drawerSyncing}>Xác thực và ghi nhận đối soát</Button>
                    </form>
                  ) : !inProgressAttempt && !verifiedAttempt ? (
                    <div className="space-y-2">
                      <p className="text-muted-foreground">{transferMode.isSimulation
                        ? 'Khởi tạo lượt mô phỏng trước khi nhập mã tham chiếu trên SePay.'
                        : 'Khởi tạo lượt chuyển khoản trước khi nhập mã UNC và xác nhận tất toán.'}</p>
                      <Button type="button" size="sm" disabled={!canStartTransfer} onClick={() => void handleStartTransfer()}>
                        <Play className="mr-1.5 size-3.5" aria-hidden="true" />
                        {transferMode.isSimulation ? 'Bắt đầu mô phỏng' : 'Bắt đầu chuyển khoản'}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-muted-foreground">
                        {transferMode.isSimulation
                          ? `Xác nhận giao dịch mô phỏng ${formatMoney(settlementAttempt?.amountVnd ?? selectedPayout.amount)} trên SePay. Không chuyển tiền thật.`
                          : `Xác nhận ghi nợ ${formatMoney(settlementAttempt?.amountVnd ?? selectedPayout.amount)} tới tài khoản ${drawerDetails?.bankAccountMasked || selectedPayout.bankAccountMasked}.`}
                      </p>
                      {transferMode.isSimulation && <Label htmlFor="payout-bank-reference">Mã tham chiếu trên SePay</Label>}
                      <Input
                        id="payout-bank-reference"
                        aria-label={transferMode.isSimulation ? 'Mã tham chiếu trên SePay' : 'Mã tham chiếu ngân hàng'}
                        value={verifiedAttempt ? settlementReference : bankReference}
                        readOnly={Boolean(verifiedAttempt)}
                        required
                        minLength={3}
                        maxLength={200}
                        autoComplete="off"
                        disabled={actionLoading || drawerSyncing || settleReauthOpen}
                        onChange={(e) => setBankReference(e.target.value)}
                        placeholder={transferMode.isSimulation ? 'Nhập mã tham chiếu trên SePay…' : 'Mã tham chiếu ngân hàng / số UNC...'}
                      />
                      <label htmlFor="payout-debit-confirmed" className="flex items-start gap-2 leading-relaxed">
                        <input
                          id="payout-debit-confirmed"
                          type="checkbox"
                          required
                          className="mt-0.5"
                          checked={debitConfirmed}
                          disabled={actionLoading || drawerSyncing || settleReauthOpen}
                          onChange={(event) => setDebitConfirmed(event.target.checked)}
                        />
                        {transferMode.isSimulation
                          ? 'Tôi đã kiểm tra đúng số tiền và nội dung mô phỏng trên SePay. Không có lệnh chuyển tiền thật hoặc lệnh đang chờ.'
                          : 'Tôi đã kiểm tra sao kê và xác nhận đã ghi nợ đúng số tiền tới tài khoản nhận được che ở trên.'}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={!canSettlePayout} onClick={() => setSettleReauthOpen(true)}>
                          <CheckCircle2 className="mr-1.5 size-3.5" aria-hidden="true" />
                          {transferMode.isSimulation ? 'Xác nhận mô phỏng' : 'Xác nhận đã chi trả (Re-auth)'}
                        </Button>
                        {inProgressAttempt && !transferMode.isSimulation && <Button type="button" size="sm" variant="outline" disabled={actionLoading || drawerSyncing} onClick={() => void handleMarkUncertain()}>
                          Đánh dấu chưa rõ (UNKNOWN)
                        </Button>}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </AdminDataState>
      </AdminDrawer>

      {selectedPayout && reconciliation && <AdminReauthDialog
        open={reconcileOpen} onOpenChange={setReconcileOpen}
        actionTitle="Ghi nhận đối soát chứng từ ngân hàng"
        actionDescription={reconciliation.outcome === 'SENT'
          ? 'Xác nhận đã ghi nợ. Lượt chuyển gốc sẽ chờ tất toán theo đúng mã giao dịch.'
          : 'Xác nhận lệnh gốc không thực hiện và không còn chờ. Sau khi ghi nhận mới có thể bắt đầu lượt khác.'}
        operation="PAYOUT_SETTLE" targetId={selectedPayout.id}
        payload={{ purpose: 'PAYOUT_TRANSFER_RECONCILIATION', payoutId: selectedPayout.id, ...reconciliation }}
        onVerified={async ({ reauthToken }) => {
          const id = selectedPayout.id;
          const attemptId = reconciliation.attemptId;
          const expectedStatus = reconciliation.outcome === 'SENT' ? 'VERIFIED_SENT' : 'FAILED';
          setActionLoading(true);
          await reconcileAdminPayoutTransferAction(id, reconciliation, reauthToken).catch(() => null);
          try {
            const details = await refreshActiveDrawer(id);
            if (details?.attempts?.some(attempt => attempt.id === attemptId && attempt.status === expectedStatus)) {
              toast('success', 'Đã ghi nhận kết quả đối soát chứng từ');
            } else {
              toast('error', 'Chưa thể xác minh kết quả đối soát', details
                ? 'Chi tiết mới nhất đã được tải. Kiểm tra trạng thái lượt trước khi tiếp tục.'
                : 'Không tải được chi tiết mới nhất. Hãy tải lại trước khi thao tác tiếp.');
            }
          } finally {
            setActionLoading(false);
            setReconcileOpen(false);
            setReconciliation(null);
          }
          return true;
        }}
      />}

      <AdminReauthDialog
        key={`settle:${selectedPayout?.id ?? ''}:${settlementAttempt?.id ?? ''}:${settlementAttempt?.status ?? ''}:${drawerDetails?.settlementMode ?? 'unknown'}:${settlementReference}`}
        open={settleReauthOpen}
        onOpenChange={setSettleReauthOpen}
        actionTitle={transferMode.isSimulation ? 'Xác nhận mô phỏng chi trả Creator' : 'Xác nhận tất toán chi trả Creator'}
        actionDescription={transferMode.isSimulation
          ? 'Mô phỏng trên SePay · Không chuyển tiền thật. Xác nhận đúng mã tham chiếu, số tiền và nội dung của lượt này.'
          : undefined}
        operation="PAYOUT_SETTLE"
        targetId={selectedPayout?.id ?? ''}
        getPayload={() => settlementPayload ?? {}}
        requireReason
        confirmLabel={transferMode.isSimulation ? 'Ghi nhận mô phỏng' : 'Hoàn tất chi trả (PAID)'}
        onVerified={async ({ reauthToken, reason }) => {
          if (!selectedPayout || !settlementAttempt || !settlementPayload || !debitConfirmed) return true;
          const note = reason.trim();
          if (note.length > 500) {
            toast('error', 'Lý do quá dài', 'Nhập lý do không quá 500 ký tự rồi thử lại.');
            return false;
          }
          const id = selectedPayout.id;
          const attemptId = settlementAttempt.id;
          const reference = settlementPayload.settlementReference;
          setActionLoading(true);
          await approveManualAdminPayoutAction(id, {
            attemptId,
            debitConfirmed: true,
            reauthToken,
            bankReference: reference,
            note,
            ...transferMode.payload,
          }).catch(() => null);
          try {
            const details = await refreshActiveDrawer(id);
            const settledAttempt = details?.attempts?.find(attempt => attempt.id === attemptId);
            if (details?.status === 'PAID' && details.settlementReference === reference && settledAttempt?.status === 'SETTLED') {
              toast('success', transferMode.isSimulation ? 'Giao dịch mô phỏng đã được ghi nhận' : 'Chi trả đã được xác nhận hoàn tất');
            } else {
              toast('error', 'Chưa thể xác minh kết quả chi trả', details
                ? 'Chi tiết mới nhất đã được tải. Kiểm tra trạng thái hiện tại trước khi tiếp tục.'
                : 'Không tải được chi tiết mới nhất. Các thao tác chuyển tiếp sẽ bị khóa cho đến khi tải lại thành công.');
            }
          } finally {
            setActionLoading(false);
          }
          return true;
        }}
      />
    </div>
  );
}

export default function AdminPayoutsPage() {
  return (
    <Suspense fallback={<AdminFinanceLoading label="Đang tải quản lý rút tiền..." />}>
      <AdminPayoutsContent />
    </Suspense>
  );
}
