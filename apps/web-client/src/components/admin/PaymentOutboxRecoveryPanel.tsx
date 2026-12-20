'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  getAdminPaymentOutboxCaseAction,
  getAdminPaymentOutboxCommandAction,
  lookupAdminPaymentOutboxByFinanceRefAction,
  requeueAdminPaymentOutboxV2Action,
  searchAdminPaymentOutboxAction,
  type AdminPaymentOutboxCaseDto,
  type AdminPaymentOutboxDto,
  type AdminPaymentOutboxLookupMatchDto,
  type PaymentOutboxReasonCode,
} from '@/app/actions/admin/dlq';
import { AdminDataState, AdminToolbar } from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { useAppSelector } from '@/lib/redux/hooks';
import {
  clearPendingCommand,
  describeExpectedConsumer,
  describeIneligibleReason,
  describeOutboxTopic,
  describeRequeueDialogTitle,
  fingerprintPendingPaymentOutboxCommand,
  formatNextAttempt,
  formatOutboxAge,
  hasInconsistentPaymentEntitlementReadback,
  paymentEntitlementOutcome,
  isOrderEntitlementTopic,
  REASON_CODE_LABELS,
  readStoredPendingCommand,
  storePendingCommand,
} from '@/lib/admin/payment-outbox-recovery';
import { cn } from '@/lib/utils';

type StatusFilter = 'FAILED' | 'PENDING' | 'PROCESSING' | 'PUBLISHED' | 'ALL';

const MAX_POLL_ATTEMPTS = 6;
const POLL_INTERVAL_MS = 3_000;

interface PaymentOutboxRecoveryPanelProps {
  initialOutboxId?: string;
  initialOrderId?: string;
  initialTraceId?: string;
  onRecovered?: () => void;
}

export function PaymentOutboxRecoveryPanel({
  ...props
}: PaymentOutboxRecoveryPanelProps) {
  const actorId = useAppSelector((state) => state.auth.user?.id);
  return <PaymentOutboxRecoveryPanelForActor key={actorId || 'unresolved'} actorId={actorId} {...props} />;
}

function PaymentOutboxRecoveryPanelForActor({
  actorId,
  initialOutboxId = '',
  initialOrderId = '',
  initialTraceId = '',
  onRecovered,
}: PaymentOutboxRecoveryPanelProps & { actorId?: string }) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialOutboxId || initialOrderId || initialTraceId ? 'ALL' : 'FAILED');
  const [topicFilter, setTopicFilter] = useState('');
  const [searchInput, setSearchInput] = useState(initialOutboxId || initialOrderId || initialTraceId);
  const [searchKind, setSearchKind] = useState<'outboxId' | 'orderId' | 'traceId'>(
    initialOutboxId ? 'outboxId' : initialTraceId ? 'traceId' : 'orderId',
  );
  const [asOf, setAsOf] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<Array<string | undefined>>([undefined]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [items, setItems] = useState<AdminPaymentOutboxDto[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Finance lookup (requires finance.reconcile, sent via POST body)
  const [financeOpen, setFinanceOpen] = useState(false);
  const [financePaymentCode, setFinancePaymentCode] = useState('');
  const [financeProviderTxId, setFinanceProviderTxId] = useState('');
  const [financeBusy, setFinanceBusy] = useState(false);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [financeMatches, setFinanceMatches] = useState<AdminPaymentOutboxLookupMatchDto[] | null>(null);

  // Selected case detail
  const [selectedId, setSelectedId] = useState<string | null>(initialOutboxId || null);
  const selectedRef = useRef(selectedId);
  const [caseData, setCaseData] = useState<AdminPaymentOutboxCaseDto | null>(null);
  const [loadingCase, setLoadingCase] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  // R3 Recovery dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<PaymentOutboxReasonCode>('BROKER_RECOVERED');
  const [reason, setReason] = useState('');
  const [busyRequeue, setBusyRequeue] = useState(false);
  const [pendingCmdId, setPendingCmdId] = useState<string | null>(null);
  const [pendingCmdFingerprint, setPendingCmdFingerprint] = useState<string | null>(null);
  const [httpUncertain, setHttpUncertain] = useState(false);
  const [polling, setPolling] = useState(false);
  const pollTimerRef = useRef<number | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  const loadList = useCallback(async (opts?: { cursor?: string; lockAsOf?: string; resetWindow?: boolean }) => {
    setLoadingList(true);
    setListError(null);
    if (!actorId) {
      setLoadingList(false);
      setListError('Phiên đăng nhập chưa sẵn sàng. Hãy tải lại trang.');
      return;
    }
    const trimmed = searchInput.trim();
    const res = await searchAdminPaymentOutboxAction({
      status: statusFilter,
      topic: topicFilter || undefined,
      ...(trimmed ? { [searchKind]: trimmed } : {}),
      limit: 25,
      cursor: opts?.cursor,
      asOf: opts?.resetWindow ? undefined : opts?.lockAsOf,
    }, actorId);
    if (res.success && res.data) {
      setItems(res.data.items);
      setTotal(res.data.total);
      setNextCursor(res.data.nextCursor);
      setAsOf(res.data.asOf);
      if (opts?.resetWindow) setCursorHistory([undefined]);
    } else {
      setItems([]);
      setTotal(null);
      setNextCursor(null);
      setListError(res.code === 403
        ? 'Bạn không có quyền xem Payment Outbox (cần quyền ops.recovery).'
        : res.code === 409
          ? 'Phiên đăng nhập đã thay đổi. Hãy tải lại trang trước khi tiếp tục.'
          : 'Chưa tải được danh sách Payment Outbox.');
    }
    setLoadingList(false);
  }, [actorId, searchInput, searchKind, statusFilter, topicFilter]);

  useEffect(() => {
    void loadList({ resetWindow: true });
  }, [loadList]);

  const loadCase = useCallback(async (outboxId: string, silent = false) => {
    if (!actorId) return {
      detail: null,
      detailError: 'Phiên đăng nhập chưa sẵn sàng. Hãy tải lại trang.',
      dlqEvents: [],
      dlqError: 'Chưa xác định được trạng thái DLQ từ Learning.',
      entitlement: null,
      entitlementError: null,
    } satisfies AdminPaymentOutboxCaseDto;
    if (!silent) setLoadingCase(true);
    const result = await getAdminPaymentOutboxCaseAction(outboxId, actorId);
    if (selectedRef.current !== outboxId) return result;
    setCaseData(result);
    if (!silent) setLoadingCase(false);
    if (result.detail) {
      const stored = readStoredPendingCommand(actorId, outboxId, result.detail.outbox.failureVersion ?? 0);
      setPendingCmdId(stored?.commandId ?? null);
      setPendingCmdFingerprint(stored?.intentFingerprint ?? null);
      if (stored) setReasonCode(stored.reasonCode);
      else setHttpUncertain(false);
    }
    return result;
  }, [actorId]);

  useEffect(() => {
    if (selectedId) {
      void loadCase(selectedId);
    } else {
      setCaseData(null);
    }
  }, [selectedId, loadCase]);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) window.clearTimeout(pollTimerRef.current);
    };
  }, []);

  async function handleCopy(id: string) {
    if (!id || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      toast('error', 'Không sao chép được mã', 'Trình duyệt chặn thao tác sao chép.');
    }
  }

  async function handleFinanceLookup() {
    if (!actorId) return;
    setFinanceBusy(true);
    setFinanceError(null);
    setFinanceMatches(null);
    const res = await lookupAdminPaymentOutboxByFinanceRefAction({
      paymentCode: financePaymentCode || undefined,
      providerTransactionId: financeProviderTxId || undefined,
    }, actorId);
    setFinanceBusy(false);
    if (!res.success || !res.data) {
      setFinanceError(res.code === 403
        ? 'Tài khoản không có quyền tra cứu mã tài chính (cần finance.reconcile).'
        : res.code === 409
          ? 'Phiên đăng nhập đã thay đổi. Hãy tải lại trang trước khi tiếp tục.'
          : 'Chưa tra cứu được mã tham chiếu. Kiểm tra thông tin rồi thử lại.');
      return;
    }
    setFinanceMatches(res.data.matches);
  }

  function stopPolling() {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setPolling(false);
  }

  function selectOutbox(id: string) {
    if (busyRequeue || selectedRef.current === id) return;
    selectedRef.current = id;
    stopPolling();
    setReason('');
    setDialogOpen(false);
    setCaseData(null);
    setStatusMessage('');
    setSelectedId(id);
  }

  function startPostRecoveryPolling(outboxId: string, isOrderTopic: boolean) {
    stopPolling();
    setPolling(true);
    let attempts = 0;

    const tick = async () => {
      attempts += 1;
      const snapshot = await loadCase(outboxId, true);
      if (selectedRef.current !== outboxId) return;
      const outboxStatus = snapshot.detail?.outbox.status;
      const order = snapshot.detail?.order;
      const entStatus = order && paymentEntitlementOutcome(order.productType, order.id, snapshot.entitlement);
      const done = (outboxStatus === 'PUBLISHED' && (!isOrderTopic || entStatus === 'ACTIVE' || entStatus === 'REVOKED'))
        || outboxStatus === 'FAILED';
      if (done) {
        stopPolling();
        if (outboxStatus === 'PUBLISHED' && (!isOrderTopic || entStatus === 'ACTIVE')) {
          setStatusMessage(isOrderTopic
            ? 'Đã phát sự kiện. Hệ thống ghi danh đã ghi nhận quyền học đang hoạt động.'
            : 'Đã phát sự kiện. Chưa xác nhận người dùng đã nhận thông báo.');
        } else if (outboxStatus === 'FAILED') {
          setStatusMessage('Sự kiện quay lại trạng thái FAILED. Hãy kiểm tra lỗi mới nhất.');
        } else if (outboxStatus === 'PUBLISHED' && entStatus === 'REVOKED') {
          setStatusMessage('Sự kiện đã phát, nhưng quyền học đang bị thu hồi. Không phát lại sự kiện; chuyển sang kiểm tra quyền tại Learning.');
        }
        return;
      }
      if (attempts >= MAX_POLL_ATTEMPTS) {
        stopPolling();
        setStatusMessage('Đã dừng tự động kiểm tra. Hãy bấm Kiểm tra lại để đọc trạng thái mới nhất.');
        return;
      }
      pollTimerRef.current = window.setTimeout(() => void tick(), POLL_INTERVAL_MS);
    };

    pollTimerRef.current = window.setTimeout(() => void tick(), POLL_INTERVAL_MS);
  }

  async function handleCheckPendingCommand() {
    if (!actorId || !pendingCmdId || !selectedId || !caseData?.detail) return;
    setBusyRequeue(true);
    const res = await getAdminPaymentOutboxCommandAction(pendingCmdId, actorId);
    setBusyRequeue(false);
    if (res.success && res.data && res.data.commandId === pendingCmdId && res.data.outboxId === selectedId
      && res.data.expectedFailureVersion === caseData.detail.outbox.failureVersion) {
      clearPendingCommand(actorId, selectedId, caseData.detail.outbox.failureVersion ?? 0);
      setPendingCmdId(null);
      setPendingCmdFingerprint(null);
      setHttpUncertain(false);
      setStatusMessage(`Biên nhận lệnh gốc đã được ghi nhận (${res.data.resultingStatus}). Đang đọc lại trạng thái các chặng.`);
      toast('success', 'Đã tìm thấy biên nhận lệnh gốc');
      await loadCase(selectedId);
      await loadList({ resetWindow: true });
      startPostRecoveryPolling(selectedId, isOrderEntitlementTopic(caseData.detail.outbox.topic));
      return;
    }
    if (res.code === 404) {
      setStatusMessage('Chưa ghi nhận biên nhận lệnh gốc. Bạn có thể gửi lại với cùng mã lệnh để bảo đảm không lặp.');
      toast('info', 'Chưa tìm thấy biên nhận lệnh gốc', 'Có thể thử gửi lại với đúng cùng mã lệnh.');
    } else {
      toast('error', 'Chưa kiểm tra được biên nhận lệnh', res.code === 403
        ? 'Bạn không có quyền xem biên nhận lệnh gốc.'
        : res.code === 409
          ? 'Phiên đăng nhập đã thay đổi. Hãy tải lại trang trước khi tiếp tục.'
          : 'Hãy thử đọc lại trạng thái sau.');
    }
  }

  async function handleConfirmRequeue() {
    const detail = caseData?.detail;
    if (!detail || !actorId || !canRequeue || detail.outbox.id !== selectedRef.current) return false;
    const outboxId = detail.outbox.id;
    const failureVersion = detail.outbox.failureVersion ?? 0;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10) return false;

    const commandId = pendingCmdId ?? crypto.randomUUID();
    let intentFingerprint: string;
    try {
      intentFingerprint = await fingerprintPendingPaymentOutboxCommand({
        actorId,
        outboxId,
        failureVersion,
        reasonCode,
        reason: trimmedReason,
      });
    } catch {
      setStatusMessage('Không thể lưu dấu đối chiếu lệnh trong phiên này. Thao tác chưa được gửi; hãy thử lại khi kết nối bảo mật đã sẵn sàng.');
      return false;
    }

    if (pendingCmdId) {
      if (!pendingCmdFingerprint || pendingCmdFingerprint !== intentFingerprint) {
        setStatusMessage('Lệnh đang chờ chỉ có thể gửi lại với đúng nhóm nguyên nhân và lý do ban đầu. Hãy tra biên nhận lệnh gốc trước.');
        return false;
      }
    } else {
      const stored = storePendingCommand(actorId, outboxId, failureVersion, {
        commandId,
        reasonCode,
        intentFingerprint,
      });
      if (!stored) {
        setStatusMessage('Trình duyệt không lưu được mã đối chiếu lệnh. Thao tác chưa được gửi; hãy bật lưu trữ phiên cho trang này rồi thử lại.');
        return false;
      }
      setPendingCmdFingerprint(intentFingerprint);
    }
    setPendingCmdId(commandId);
    setBusyRequeue(true);

    try {
      const res = await requeueAdminPaymentOutboxV2Action({
        id: outboxId,
        commandId,
        expectedFailureVersion: failureVersion,
        reasonCode,
        reason: trimmedReason,
      }, actorId);
      if (!res.success || !res.data) {
        if (res.code >= 500 || res.code === 0 || (pendingCmdId && res.code === 409)) {
          setHttpUncertain(true);
          setStatusMessage('Mất xác nhận HTTP khi gửi lệnh. Không tạo lệnh mới — hãy bấm Tra biên nhận lệnh gốc.');
          toast('error', 'Chưa xác nhận được phản hồi', 'Hãy tra cứu biên nhận lệnh gốc trước khi gửi lại.');
          return false;
        }
        clearPendingCommand(actorId, outboxId, failureVersion);
        setPendingCmdId(null);
        setPendingCmdFingerprint(null);
        setHttpUncertain(false);
        setStatusMessage(res.code === 409
          ? 'Trạng thái hoặc điều kiện khôi phục đã thay đổi. Hãy kiểm tra lại đơn và quyền học.'
          : 'Lệnh khôi phục bị từ chối. Hãy tải lại trạng thái và kiểm tra điều kiện trước khi thử lại.');
        toast('error', 'Không đưa lại hàng đợi được', res.code === 409
          ? 'Hãy kiểm tra trạng thái mới nhất trước khi thao tác.'
          : 'Hãy kiểm tra điều kiện khôi phục và tải lại trạng thái trước khi thử lại.');
        await loadCase(outboxId);
        return false;
      }

      clearPendingCommand(actorId, outboxId, failureVersion);
      setPendingCmdId(null);
      setPendingCmdFingerprint(null);
      setHttpUncertain(false);
      setReason('');
      const auditNote = res.data.receipt.auditDelivered === false
        ? ' Đã lưu biên nhận. Cần đối chiếu bản sao nhật ký quản trị.'
        : '';
      setStatusMessage(
        `${res.data.duplicate ? 'Trả lại biên nhận gốc: lệnh đã được chấp nhận trước đó.' : 'Đã nhận lệnh đưa sự kiện trở lại hàng đợi.'}${auditNote}`,
      );
      toast('success', res.data.duplicate ? 'Đã đối chiếu biên nhận gốc' : 'Đã nhận lệnh khôi phục');
      onRecovered?.();
      await loadList({ resetWindow: true });
      await loadCase(outboxId);
      startPostRecoveryPolling(outboxId, isOrderEntitlementTopic(detail.outbox.topic));
      return true;
    } catch {
      setHttpUncertain(true);
      setStatusMessage('Mất kết nối khi gửi lệnh. Hãy tra cứu biên nhận lệnh gốc, không tạo ý định mù.');
      toast('error', 'Mất kết nối', 'Hãy bấm Tra biên nhận lệnh gốc trước khi thử lại.');
      return false;
    } finally {
      setBusyRequeue(false);
    }
  }

  const outboxInList = selectedId ? items.some((row) => row.id === selectedId) : true;
  const detail = caseData?.detail ?? null;
  const learningBlocked = Boolean(caseData?.entitlementError);
  const orderReadback = caseData?.entitlement;
  const inconsistentEntitlement = Boolean(detail?.order && orderReadback
    && hasInconsistentPaymentEntitlementReadback(detail.order.productType, detail.order.id, orderReadback));
  const hasExistingEntitlementSource = Boolean(orderReadback?.entitlementSources.length);
  const activeEntitlement = caseData?.entitlement?.courseEntitlement?.status === 'ACTIVE'
    || Boolean(caseData?.entitlement?.creatorPathManifest);
  const revokedEntitlement = detail?.order && paymentEntitlementOutcome(detail.order.productType, detail.order.id, orderReadback) === 'REVOKED';
  const requeueBlockMessage = learningBlocked
      ? 'Chưa xác minh được quyền học tại Learning. Tạm khóa phát lại để tránh trùng hiệu ứng.'
      : inconsistentEntitlement
        ? 'Bằng chứng quyền học không khớp giữa đơn và nguồn ghi danh. Tạm khóa phát lại để kiểm tra.'
        : revokedEntitlement
          ? 'Quyền học đang bị thu hồi. Chuyển sang kiểm tra quyền, không phát lại sự kiện.'
          : hasExistingEntitlementSource || activeEntitlement
            ? 'Đã có nguồn quyền học hoặc hậu điều kiện. Không phát lại sự kiện này.'
            : detail?.outbox.status !== 'FAILED'
              ? 'Chỉ bản ghi FAILED đủ điều kiện mới có thể được đưa lại hàng đợi.'
              : null;
  const canRequeue = Boolean(
    actorId
    && detail
    && detail.outbox.id === selectedId
    && detail.outbox.status === 'FAILED'
    && detail.outbox.eligibleForRequeue
    && (!isOrderEntitlementTopic(detail.outbox.topic) || (!learningBlocked && !inconsistentEntitlement && !hasExistingEntitlementSource && !activeEntitlement && !revokedEntitlement))
  );

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="sr-only">{statusMessage}</div>

      <AdminToolbar
        searchValue={searchInput}
        onSearchChange={(val) => setSearchInput(val)}
        searchPlaceholder={
          searchKind === 'outboxId'
            ? 'Nhập chính xác outboxId...'
            : searchKind === 'traceId'
              ? 'Nhập chính xác traceId...'
              : 'Nhập chính xác orderId / eventKey...'
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <SoftSelect
              aria-label="Loại mã tìm kiếm"
              size="sm"
              className="w-36"
              value={searchKind}
              onValueChange={(v) => setSearchKind(v as 'outboxId' | 'orderId' | 'traceId')}
              options={[
                { value: 'orderId', label: 'Theo Order ID' },
                { value: 'outboxId', label: 'Theo Outbox ID' },
                { value: 'traceId', label: 'Theo Trace ID' },
              ]}
            />
            <SoftSelect
              aria-label="Lọc trạng thái Payment Outbox"
              size="sm"
              className="w-40"
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as StatusFilter)}
              options={[
                { value: 'FAILED', label: 'FAILED (terminal)' },
                { value: 'PENDING', label: 'PENDING' },
                { value: 'PROCESSING', label: 'PROCESSING' },
                { value: 'PUBLISHED', label: 'PUBLISHED' },
                { value: 'ALL', label: 'Tất cả trạng thái' },
              ]}
            />
            <SoftSelect
              aria-label="Lọc topic Payment Outbox"
              size="sm"
              className="w-56"
              value={topicFilter}
              onValueChange={setTopicFilter}
              options={[
                { value: '', label: 'Tất cả topic' },
                { value: 'payment.order.completed', label: 'payment.order.completed' },
                { value: 'payment.creator-path.order.completed.v1', label: 'creator-path.order.completed' },
                { value: 'payment.earning.available.v1', label: 'earning.available' },
                { value: 'payment.payout.requested.v1', label: 'payout.requested' },
                { value: 'payment.payout.status-changed.v1', label: 'payout.status-changed' },
              ]}
            />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setFinanceOpen((prev) => !prev)}>
              <Search className="mr-1.5 size-3.5" aria-hidden="true" />
              Tra cứu tài chính
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={loadingList} onClick={() => void loadList({ resetWindow: true })}>
              <RefreshCw className={`mr-1.5 size-3.5 ${loadingList ? 'animate-spin' : ''}`} aria-hidden="true" />
              Làm mới
            </Button>
          </div>
        }
        onReset={() => {
          setSearchInput('');
          setTopicFilter('');
          setStatusFilter('FAILED');
        }}
      />

      {financeOpen && (
        <div className="space-y-3 rounded-2xl border border-border/80 bg-card/90 p-4 shadow-xs">
          <div>
            <p className="text-sm font-semibold text-foreground">Tra cứu theo mã đơn / giao dịch (cần quyền finance.reconcile)</p>
            <p className="text-xs text-muted-foreground">
              Mã nhạy cảm được gửi qua POST body, không gắn lên URL. Kết quả chỉ trả về ID nội bộ để tiếp tục kiểm tra từng chặng.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Input
              aria-label="Mã đơn thanh toán (paymentCode)"
              placeholder="Mã NEX..."
              value={financePaymentCode}
              onChange={(e) => setFinancePaymentCode(e.target.value)}
            />
            <Input
              aria-label="Mã giao dịch nhà cung cấp"
              placeholder="Mã giao dịch SePay..."
              value={financeProviderTxId}
              onChange={(e) => setFinanceProviderTxId(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              loading={financeBusy}
              disabled={!financePaymentCode.trim() && !financeProviderTxId.trim()}
              onClick={() => void handleFinanceLookup()}
            >
              Tìm liên kết nội bộ
            </Button>
          </div>
          {financeError && <p className="text-xs text-destructive">{financeError}</p>}
          {financeMatches && (
            financeMatches.length === 0 ? (
              <p className="text-xs text-muted-foreground">Không tìm thấy đơn hàng khớp mã đã nhập.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {financeMatches.map((match) => (
                  <div key={match.orderId} className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <p className="font-mono font-semibold">Order: {match.orderId} · {match.productType} · {match.orderStatus}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {match.outboxEvents.length === 0 ? (
                        <span className="text-muted-foreground">Chưa có bản ghi Outbox.</span>
                      ) : match.outboxEvents.map((ev) => (
                        <Button
                          key={ev.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => selectOutbox(ev.id)}
                        >
                          {describeOutboxTopic(ev.topic)} ({ev.status}) · {ev.id.slice(0, 8)}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {selectedId && !loadingList && !outboxInList && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          Bản ghi <span className="font-mono font-semibold">{selectedId.slice(0, 8)}</span> chưa nằm trong tập danh sách đã tải hiện tại. Không coi việc vắng mặt là đã phát thành công — chi tiết đang được tải trực tiếp từ owner.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Tổng số khớp bộ lọc: <strong className="text-foreground">{total ?? '—'}</strong>
              {asOf ? ` · Mốc đọc: ${new Date(asOf).toLocaleString('vi-VN')}` : ''}
            </span>
            <span>Mỗi trang tối đa 25 bản ghi</span>
          </div>

          <AdminDataState
            loading={loadingList}
            error={listError}
            empty={items.length === 0}
            emptyTitle="Không có bản ghi Payment Outbox phù hợp"
            emptyDescription="Thử đổi bộ lọc trạng thái hoặc tra cứu chính xác theo Order ID / Outbox ID."
            onRetry={() => void loadList({ resetWindow: true })}
          >
            <Table aria-label="Danh sách Payment Outbox">
              <TableHeader>
                <TableRow>
                  <TableHead>Sự kiện / Topic</TableHead>
                  <TableHead>Trạng thái &amp; Tuổi</TableHead>
                  <TableHead>Lần thử / Lịch</TableHead>
                  <TableHead className="text-right">Chi tiết</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const selected = selectedId === item.id;
                  return (
                    <TableRow key={item.id} className={cn(selected && 'bg-primary/5')}>
                      <TableCell className="text-xs">
                        <p className="font-semibold">{describeOutboxTopic(item.topic)}</p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span className="font-mono">{item.id.slice(0, 8)}</span>
                          <button
                            type="button"
                            aria-label={`Sao chép mã outbox ${item.id}`}
                            onClick={() => void handleCopy(item.id)}
                            className="rounded p-0.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
                          >
                            {copiedId === item.id ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                          </button>
                          <span>v{item.failureVersion ?? 0}</span>
                        </div>
                        {item.traceId && <p className="font-mono text-[10px] text-muted-foreground">trace: {item.traceId.slice(0, 12)}</p>}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={item.status} size="sm" />
                          {item.errorCode !== 'NONE' && <StatusBadge status={item.errorCode} size="sm" />}
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">Tuổi: {formatOutboxAge(item.ageSeconds)}</p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p>Bộ đếm lỗi: <strong>{item.attemptCount}</strong></p>
                        <p className="text-[11px] text-muted-foreground">{formatNextAttempt(item.nextAttemptAt, item.isTerminal, item.status)}</p>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={selected ? 'default' : 'outline'}
                          onClick={() => selectOutbox(item.id)}
                        >
                          {selected ? 'Đang xem' : 'Kiểm tra'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between pt-2 text-xs">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={cursorHistory.length <= 1 || loadingList}
                onClick={() => {
                  const nextHist = cursorHistory.slice(0, -1);
                  setCursorHistory(nextHist);
                  void loadList({ cursor: nextHist[nextHist.length - 1], lockAsOf: asOf });
                }}
              >
                Trang trước
              </Button>
              <span className="text-muted-foreground">Trang {cursorHistory.length}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!nextCursor || loadingList}
                onClick={() => {
                  if (!nextCursor) return;
                  setCursorHistory((prev) => [...prev, nextCursor]);
                  void loadList({ cursor: nextCursor, lockAsOf: asOf });
                }}
              >
                Trang sau
              </Button>
            </div>
          </AdminDataState>
        </div>

        <aside className="rounded-2xl border border-white/80 bg-card/90 p-4 shadow-xs space-y-4 min-w-0" aria-label="Chi tiết ca Payment Outbox">
          {!selectedId ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Chọn một bản ghi bên trái để lần theo đủ 5 chặng: Đơn hàng → Phát sự kiện → Consumer/DLQ → Quyền học thực tế → Lịch sử lệnh.
            </div>
          ) : loadingCase ? (
            <div className="py-10 text-center text-xs text-muted-foreground">Đang đọc trạng thái từ Payment và Learning...</div>
          ) : !detail ? (
            <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs">
              <p className="font-semibold text-destructive">Không tải được chi tiết Payment Outbox</p>
              <p className="text-muted-foreground">{caseData?.detailError || 'Vui lòng thử tải lại.'}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void loadCase(selectedId)}>
                Thử lại
              </Button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3">
                <div className="min-w-0">
                  <p className="font-semibold">{describeOutboxTopic(detail.outbox.topic)}</p>
                  <p className="font-mono text-[11px] text-muted-foreground break-all">{detail.outbox.id}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Phiên bản lỗi: <strong>v{detail.outbox.failureVersion ?? 0}</strong> · Quan sát lúc {new Date(detail.observedAt).toLocaleTimeString('vi-VN')}
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => void loadCase(detail.outbox.id)}>
                  <RefreshCw className={`mr-1 size-3 ${polling ? 'animate-spin' : ''}`} aria-hidden="true" />
                  {polling ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
                </Button>
              </div>

              {statusMessage && (
                <div className="rounded-lg border border-primary/25 bg-primary/5 p-2.5 text-foreground">
                  {statusMessage}
                </div>
              )}

              {/* Stage 1: Order & Payment Evidence */}
              <section className="rounded-xl border border-border/70 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">1. Đơn hàng &amp; bằng chứng tiền</h3>
                  <Badge variant="outline">Payment</Badge>
                </div>
                {detail.order ? (
                  <>
                    <p>Trạng thái đơn: <StatusBadge status={detail.order.status} size="sm" /> · {detail.order.productType}</p>
                    <p className="text-muted-foreground">
                      Biên nhận thanh toán: <strong>{detail.order.hasProviderReceipt ? `Có (${detail.order.receiptCount})` : 'Chưa có'}</strong>
                      {' · '}Ngoại lệ chờ đối soát: <strong>{detail.order.pendingReconciliationCount}</strong>
                    </p>
                  </>
                ) : detail.payout ? (
                  <p className="text-muted-foreground">
                    Hồ sơ rút tiền: <StatusBadge status={detail.payout.status} size="sm" /> · Lượt UNKNOWN: <strong>{detail.payout.unknownAttemptCount}</strong>
                  </p>
                ) : detail.earning ? (
                  <p className="text-muted-foreground">Thu nhập: <StatusBadge status={detail.earning.status} size="sm" /></p>
                ) : (
                  <p className="text-muted-foreground">Chưa xác định đối tượng nghiệp vụ gốc.</p>
                )}
              </section>

              {/* Stage 2: Outbox Publish State */}
              <section className="rounded-xl border border-border/70 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">2. Phát sự kiện (Outbox)</h3>
                  <Badge variant="outline">Payment</Badge>
                </div>
                <p>
                  <StatusBadge status={detail.outbox.status} size="sm" /> · Bộ đếm lỗi: <strong>{detail.outbox.attemptCount}</strong>
                </p>
                <p className="text-muted-foreground">
                  Lịch tiếp theo: {formatNextAttempt(detail.outbox.nextAttemptAt, detail.outbox.isTerminal, detail.outbox.status)}
                </p>
                <p className="text-muted-foreground">
                  Payload hợp lệ: <strong>{detail.outbox.payloadValid ? 'Có' : 'Không'}</strong> · Khóa khớp: <strong>{detail.outbox.identityValid ? 'Có' : 'Không'}</strong>
                </p>
                <p className="text-[11px] text-amber-800">Lưu ý: Trạng thái PUBLISHED chỉ chứng minh đã gửi tới broker, chưa chứng minh học viên đã có quyền.</p>
              </section>

              {/* Stage 3: Consumer & Kafka DLQ */}
              <section className="rounded-xl border border-border/70 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">3. Consumer &amp; Kafka DLQ</h3>
                  <Badge variant="outline">Learning</Badge>
                </div>
                {detail.outbox.expectedConsumers.length > 0 && (
                  <p className="text-muted-foreground">
                    Consumer dự kiến: {detail.outbox.expectedConsumers.map(describeExpectedConsumer).join(', ')}
                  </p>
                )}
                {caseData?.dlqError ? (
                  <p className="text-amber-800">Chưa xác định ({caseData.dlqError})</p>
                ) : caseData && caseData.dlqEvents.length > 0 ? (
                  <div className="space-y-1">
                    {caseData.dlqEvents.map((ev) => (
                      <div key={ev.id} className="rounded bg-muted/40 px-2 py-1">
                        <span className="font-mono">{ev.consumerId}</span> · <StatusBadge status={ev.status} size="sm" /> · {ev.errorCode}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">Không ghi nhận FailedEvent khớp eventId này (chưa đủ để kết luận đang retry hay đã thành công).</p>
                )}
              </section>

              {/* Stage 4: Actual Entitlement */}
              <section className="rounded-xl border border-border/70 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">4. Quyền học thực tế</h3>
                  <Badge variant="outline">Learning</Badge>
                </div>
                {!isOrderEntitlementTopic(detail.outbox.topic) ? (
                  <p className="text-muted-foreground">Sự kiện thông báo tài chính — không trực tiếp cấp quyền học.</p>
                ) : caseData?.entitlementError ? (
                  <p className="text-amber-800">Chưa xác định ({caseData.entitlementError})</p>
                ) : caseData?.entitlement?.courseEntitlement ? (
                  <p>
                    Khóa học: <StatusBadge status={caseData.entitlement.courseEntitlement.status} size="sm" />
                    {' '}· Phiên bản: <span className="font-mono">{caseData.entitlement.courseEntitlement.courseVersionId?.slice(0, 8) || '—'}</span>
                    {caseData.entitlement.courseEntitlement.status === 'REVOKED' && <span className="block text-amber-800">Quyền học bị thu hồi; phát lại sự kiện đã gửi không khôi phục quyền.</span>}
                  </p>
                ) : caseData?.entitlement?.creatorPathManifest ? (
                  <p>
                    Lộ trình phiên bản {caseData.entitlement.creatorPathManifest.pathRevision} có {caseData.entitlement.creatorPathManifest.entryCount} mục.
                    {revokedEntitlement ? ' Có nguồn quyền bị thu hồi.' : detail.order && paymentEntitlementOutcome(detail.order.productType, detail.order.id, orderReadback) === 'ACTIVE'
                      ? ' Đã ghi nhận các nguồn quyền đang hoạt động.' : ' Chưa xác minh đủ quyền cho từng mục.'}
                  </p>
                ) : (
                  <p className="text-muted-foreground">Chưa ghi nhận quyền học cho đơn hàng này.</p>
                )}
              </section>

              {/* Action Controls */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-2">
                {detail.outbox.ineligibleReasonCode && (
                  <p className="flex items-start gap-1.5 text-amber-900">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>{describeIneligibleReason(detail.outbox.ineligibleReasonCode)}</span>
                  </p>
                )}
                {requeueBlockMessage && !detail.outbox.ineligibleReasonCode && (
                  <p className="flex items-start gap-1.5 text-amber-900">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>{requeueBlockMessage}</span>
                  </p>
                )}
                {pendingCmdId && (
                  <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5">
                    <p className="text-amber-950">
                      <ShieldAlert className="mr-1 inline size-3.5" aria-hidden="true" />
                      {httpUncertain
                        ? 'Phản hồi lệnh trước chưa xác định. Hãy tra biên nhận lệnh gốc trước khi thao tác lại.'
                        : 'Đang có mã lệnh chưa hoàn tất cho phiên bản lỗi này.'}
                    </p>
                    <Button type="button" size="sm" variant="outline" disabled={busyRequeue} onClick={() => void handleCheckPendingCommand()}>
                      Tra biên nhận lệnh gốc ({pendingCmdId.slice(0, 8)})
                    </Button>
                  </div>
                )}
                <Button
                  ref={triggerBtnRef}
                  type="button"
                  size="sm"
                  disabled={!canRequeue || busyRequeue}
                  onClick={() => setDialogOpen(true)}
                >
                  {describeRequeueDialogTitle(detail.outbox.topic)}
                </Button>
                <p className="text-[11px] text-muted-foreground">
                  Phát lại sự kiện không phải là chuyển tiền lại. Không có nút Retry tài chính tại màn hình này.
                </p>
              </div>

              {/* Stage 5: Recovery Command History */}
              <section className="rounded-xl border border-border/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">5. Lịch sử lệnh khôi phục ({detail.recoveryCommands.length})</h3>
                  <Badge variant="outline">Payment</Badge>
                </div>
                {detail.recoveryCommands.length === 0 ? (
                  <p className="text-muted-foreground">Chưa có lệnh khôi phục thủ công nào.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.recoveryCommands.map((cmd) => (
                      <div key={cmd.commandId} className="rounded-lg border border-border/60 bg-muted/20 p-2">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-mono font-semibold">{cmd.reasonCode} · v{cmd.expectedFailureVersion}</span>
                          <span className="text-[10px] text-muted-foreground">{new Date(cmd.createdAt).toLocaleString('vi-VN')}</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          {cmd.previousStatus} → {cmd.resultingStatus}
                          {cmd.auditDelivered === false ? ' · Chờ đồng bộ bản sao audit Auth' : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </aside>
      </div>

      <ConfirmDialog
        isOpen={dialogOpen}
        onClose={() => {
          if (!busyRequeue) {
            setDialogOpen(false);
            window.setTimeout(() => triggerBtnRef.current?.focus(), 0);
          }
        }}
        onConfirm={handleConfirmRequeue}
        title={detail ? describeRequeueDialogTitle(detail.outbox.topic) : 'Xác nhận đưa lại sự kiện'}
        message={
          detail
            ? `Phụ trách: Payment · Sự kiện: ${describeOutboxTopic(detail.outbox.topic)} · Phiên bản lỗi: v${detail.outbox.failureVersion ?? 0}. Thao tác này chỉ đưa sự kiện trở lại hàng đợi phát, không chuyển tiền lại.`
            : ''
        }
        confirmLabel="Xác nhận đưa lại hàng đợi"
        confirmDisabled={!detail || reason.trim().length < 10}
        confirmationReason={{
          value: reason,
          onChange: setReason,
          label: 'Lý do khôi phục (10–500 ký tự)',
          minLength: 10,
          maxLength: 500,
        }}
        loading={busyRequeue}
      >
        {detail && (
          <div className="space-y-1.5 text-xs">
            <label className="font-medium text-foreground" htmlFor="requeue-reason-code">Nhóm nguyên nhân</label>
            <SoftSelect
              id="requeue-reason-code"
              size="sm"
              value={reasonCode}
              onValueChange={(v) => setReasonCode(v as PaymentOutboxReasonCode)}
              options={(Object.keys(REASON_CODE_LABELS) as PaymentOutboxReasonCode[]).map((key) => ({
                value: key,
                label: REASON_CODE_LABELS[key],
              }))}
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
