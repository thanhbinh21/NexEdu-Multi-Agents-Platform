'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, Clock3, Copy, Loader2, QrCode, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { toast } from '@/components/ui/toast';
import { getEnrollmentStatusAction } from '@/app/actions/learning';
import {
  continuePaymentAction,
  createOrderAction,
  getOrderAction,
  type OrderStatus,
  type PaymentInfo,
} from '@/app/actions/payment';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { formatVnd } from '@/lib/format';
import { withReturnIntent } from '@/lib/return-intent';
import { PaymentQr } from './PaymentQr';

const POLL_INTERVAL_MS = 5_000;

type EnrollmentState = 'UNKNOWN' | 'NOT_ENROLLED' | 'ACTIVE' | 'REVOKED' | 'ERROR';

export function resolveCourseCheckoutOutcome(orderStatus: OrderStatus | null, enrollmentStatus: EnrollmentState) {
  if (enrollmentStatus === 'ACTIVE') {
    return orderStatus === 'COMPLETED' ? 'PAYMENT_AND_ACCESS_ACTIVE' : 'ACCESS_ACTIVE';
  }
  if (enrollmentStatus === 'REVOKED') {
    return orderStatus === 'COMPLETED' ? 'PAYMENT_ACCESS_REVOKED' : 'ACCESS_REVOKED';
  }
  return orderStatus === 'COMPLETED' ? 'PAYMENT_PENDING_ACCESS' : 'WAITING';
}

export interface ActiveCourseOrder {
  orderId: string;
  status: OrderStatus;
  amount: number;
  currency: string;
  expiresAt: string | null;
  checkoutEnabled?: boolean;
  paymentInfo: PaymentInfo | null;
}

interface CourseCheckoutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  courseTitle: string;
  creatorName?: string;
  price: number;
  learnHref: string;
  loginReturnTo: string;
  activeOrder: ActiveCourseOrder | null;
  onOrderUpdated: (order: ActiveCourseOrder) => void;
}

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return '00:00';
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function CourseCheckoutModal({
  open,
  onOpenChange,
  courseId,
  courseTitle,
  creatorName,
  price,
  learnHref,
  loginReturnTo,
  activeOrder,
  onOrderUpdated,
}: CourseCheckoutModalProps) {
  const router = useRouter();
  const titleId = useId();
  const descId = useId();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [enrollment, setEnrollment] = useState<EnrollmentState>('UNKNOWN');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pollInFlight = useRef(false);
  const redirectTriggered = useRef(false);
  const resumedOrderIdRef = useRef<string | null>(null);
  const activeOrderIdRef = useRef(activeOrder?.orderId ?? null);

  useEffect(() => {
    activeOrderIdRef.current = activeOrder?.orderId ?? null;
  }, [activeOrder?.orderId]);

  const status: OrderStatus = activeOrder?.status ?? 'PENDING';
  const paymentInfo = activeOrder?.paymentInfo ?? null;
  const expiresAt = paymentInfo?.expiresAt ?? activeOrder?.expiresAt ?? null;
  const checkoutEnabled = activeOrder?.checkoutEnabled !== false;

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [open]);

  const handleEnrollmentActivated = useCallback((paymentConfirmed: boolean) => {
    if (redirectTriggered.current) return;
    redirectTriggered.current = true;
    setErrorMsg('');
    toast(
      'success',
      paymentConfirmed ? 'Thanh toán thành công' : 'Quyền học đã được kích hoạt',
      paymentConfirmed
        ? 'Đơn hàng đã hoàn tất và quyền học đã sẵn sàng. Đang chuyển vào khóa học…'
        : 'Bạn có quyền học khóa này. Đang chuyển vào khóa học…',
    );
    onOpenChange(false);
    router.push(learnHref);
  }, [learnHref, onOpenChange, router]);

  const refreshStatus = useCallback(async (clearError = false) => {
    if (!activeOrder?.orderId || pollInFlight.current) return;
    pollInFlight.current = true;
    if (clearError) setErrorMsg('');
    try {
      const accessRequest = getEnrollmentStatusAction(courseId).catch(() => null);
      const requestedOrderId = activeOrder.orderId;
      const orderRes = await getOrderAction(requestedOrderId);
      if (activeOrderIdRef.current !== requestedOrderId) return;
      const orderMatchesRequest = orderRes.success
        && orderRes.data?.id === requestedOrderId
        && (!orderRes.data.courseId || orderRes.data.courseId === courseId);
      const verifiedOrderStatus = orderMatchesRequest ? orderRes.data?.status ?? null : null;

      let nextStatus = activeOrder.status;
      let nextExpiresAt = activeOrder.expiresAt;
      let nextCheckoutEnabled = activeOrder.checkoutEnabled;

      if (orderMatchesRequest && orderRes.data) {
        nextStatus = orderRes.data.status;
        if (nextStatus === 'COMPLETED') onOpenChange(false);
        nextExpiresAt = orderRes.data.expiresAt;
        nextCheckoutEnabled = orderRes.data.checkoutEnabled !== false;
        onOrderUpdated({
          ...activeOrder,
          status: nextStatus,
          expiresAt: nextExpiresAt,
          checkoutEnabled: nextCheckoutEnabled,
          paymentInfo: nextCheckoutEnabled === false ? null : activeOrder.paymentInfo,
        });
      } else {
        setErrorMsg(orderRes.success
          ? 'Chưa xác minh được đơn hàng này. Hãy thử kiểm tra lại.'
          : safeCreatorActionError(orderRes.code, 'Chưa kiểm tra được trạng thái đơn hàng.'));
      }

      const accessRes = await accessRequest;
      if (activeOrderIdRef.current !== requestedOrderId) return;
      if (accessRes?.success && accessRes.data) {
        setEnrollment(accessRes.data.status);
        const outcome = resolveCourseCheckoutOutcome(verifiedOrderStatus, accessRes.data.status);
        if (outcome === 'PAYMENT_AND_ACCESS_ACTIVE') {
          handleEnrollmentActivated(true);
        } else if (outcome === 'ACCESS_ACTIVE') {
          handleEnrollmentActivated(false);
        } else if (outcome === 'PAYMENT_ACCESS_REVOKED' || outcome === 'ACCESS_REVOKED') {
          setErrorMsg('Quyền học đã bị thu hồi. Thanh toán không tự khôi phục quyền truy cập; vui lòng liên hệ hỗ trợ, không mua lại.');
        } else if (outcome === 'PAYMENT_PENDING_ACCESS') {
          setErrorMsg('Thanh toán đã được xác nhận. Đang chờ quyền học, bạn không cần mua lại.');
        }
      } else {
        setEnrollment('ERROR');
        setErrorMsg((prev) => prev || 'Chưa xác minh được quyền học. Hãy thử kiểm tra lại.');
      }
    } catch {
      setErrorMsg('Mất kết nối khi kiểm tra thanh toán. Hãy thử lại.');
    } finally {
      pollInFlight.current = false;
    }
  }, [activeOrder, courseId, handleEnrollmentActivated, onOpenChange, onOrderUpdated]);

  const resumeOrderPayment = useCallback(async (orderId: string) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const res = await continuePaymentAction(orderId);
      if (!res.success || !res.data) {
        setErrorMsg(res.message || 'Không thể tải thông tin thanh toán. Hãy thử lại.');
        return;
      }
      if (res.data.action === 'LEARN') {
        handleEnrollmentActivated(false);
        return;
      }
      setEnrollment('NOT_ENROLLED');
      onOrderUpdated({
        orderId: res.data.orderId,
        status: 'PENDING',
        amount: res.data.amount,
        currency: res.data.currency,
        expiresAt: res.data.paymentInfo?.expiresAt ?? null,
        checkoutEnabled: true,
        paymentInfo: res.data.paymentInfo,
      });
    } catch {
      setErrorMsg('Không thể kết nối máy chủ thanh toán. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  }, [handleEnrollmentActivated, isSubmitting, onOrderUpdated]);

  // Resume existing pending order automatically when modal opens without paymentInfo yet
  useEffect(() => {
    if (!open || !activeOrder) return;
    if (activeOrder.checkoutEnabled === false) return;
    if (!activeOrder.paymentInfo && resumedOrderIdRef.current !== activeOrder.orderId) {
      resumedOrderIdRef.current = activeOrder.orderId;
      if (activeOrder.status === 'COMPLETED') {
        void refreshStatus(true);
      } else {
        void resumeOrderPayment(activeOrder.orderId);
      }
    }
  }, [activeOrder, open, refreshStatus, resumeOrderPayment]);

  // Continue checking access after confirmed payment closes the dialog.
  useEffect(() => {
    if ((!open && status !== 'COMPLETED') || !activeOrder?.orderId) return;
    if (enrollment === 'ACTIVE' || enrollment === 'REVOKED' || (enrollment === 'ERROR' && status !== 'COMPLETED')) return;
    const shouldPoll =
      (checkoutEnabled && status === 'PENDING') ||
      status === 'COMPLETED';
    if (!shouldPoll) return;

    let active = true;
    let timer: number | null = null;

    const tick = async () => {
      if (!active) return;
      await refreshStatus();
      if (!active) return;
      timer = window.setTimeout(() => void tick(), POLL_INTERVAL_MS);
    };

    timer = window.setTimeout(() => void tick(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [activeOrder?.orderId, checkoutEnabled, enrollment, open, refreshStatus, status]);

  const handleConfirmOrder = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const orderRes = await createOrderAction(courseId);
      if (!orderRes.success || !orderRes.data?.paymentInfo) {
        if (orderRes.code === 401) {
          onOpenChange(false);
          router.push(withReturnIntent('/login', loginReturnTo));
          return;
        }
        if (orderRes.code === 409) {
          const accessRes = await getEnrollmentStatusAction(courseId).catch(() => null);
          if (accessRes?.success && accessRes.data?.status === 'ACTIVE') {
            handleEnrollmentActivated(false);
            return;
          }
          if (accessRes?.success && accessRes.data?.status === 'REVOKED') {
            setErrorMsg('Quyền học đã bị thu hồi. Thanh toán không tự khôi phục quyền truy cập.');
            return;
          }
        }
        setErrorMsg(safeCreatorActionError(orderRes.code, 'Không thể khởi tạo thanh toán. Vui lòng thử lại sau.'));
        return;
      }

      setEnrollment('NOT_ENROLLED');
      onOrderUpdated({
        orderId: orderRes.data.orderId,
        status: 'PENDING',
        amount: orderRes.data.amount,
        currency: orderRes.data.currency,
        expiresAt: orderRes.data.paymentInfo.expiresAt,
        checkoutEnabled: true,
        paymentInfo: orderRes.data.paymentInfo,
      });
    } catch {
      setErrorMsg('Không thể kết nối máy chủ thanh toán. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      toast('error', 'Không sao chép được', 'Trình duyệt chặn thao tác sao chép tự động.');
    }
  };

  const expiryMs = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  const remainingMs = Number.isFinite(expiryMs) ? Math.max(0, expiryMs - nowMs) : 0;
  const isExpired = status === 'EXPIRED' || (status === 'PENDING' && Number.isFinite(expiryMs) && remainingMs <= 0);
  const isPaidPendingAccess = status === 'COMPLETED' && enrollment !== 'ACTIVE' && enrollment !== 'REVOKED';
  const isFailed = status === 'FAILED';

  const statusBadgeProps: { status: OrderStatus; label: string } = isExpired && status === 'PENDING'
    ? { status: 'EXPIRED', label: 'Hết hạn thanh toán' }
    : status === 'COMPLETED'
      ? { status: 'COMPLETED', label: 'Đã thanh toán' }
      : status === 'FAILED'
        ? { status: 'FAILED', label: 'Thanh toán thất bại' }
        : status === 'EXPIRED'
          ? { status: 'EXPIRED', label: 'Hết hạn thanh toán' }
          : status === 'REFUNDED'
            ? { status: 'REFUNDED', label: 'Đã hoàn tiền' }
            : { status: 'PENDING', label: 'Chờ thanh toán' };

  return (
    <>
    {!open && status === 'COMPLETED' && enrollment !== 'ACTIVE' && (
      enrollment === 'REVOKED' ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <Clock3 className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Quyền học đã bị thu hồi</p>
            <p className="mt-0.5 text-xs">
              Thanh toán đã được xác nhận, nhưng quyền truy cập khóa học đang ở trạng thái thu hồi. Bạn không cần mua lại; vui lòng liên hệ hỗ trợ để được kiểm tra.
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void refreshStatus(true)}>
              Kiểm tra lại quyền học
            </Button>
          </div>
        </div>
      ) : enrollment === 'ERROR' ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <Clock3 className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Chưa xác minh được quyền học</p>
            <p className="mt-0.5 text-xs">Thanh toán đã được xác nhận nhưng chưa đọc được trạng thái quyền học. Bạn không cần mua lại.</p>
            {errorMsg ? <p className="mt-1 text-xs">{errorMsg}</p> : null}
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void refreshStatus(true)}>
              Kiểm tra lại quyền học
            </Button>
          </div>
        </div>
      ) : (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-emerald-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Đã xác nhận thanh toán</p>
            <p className="mt-0.5 text-xs">Thanh toán đã được xác nhận. Đang chờ quyền học, bạn không cần mua lại.</p>
            {errorMsg ? <p className="mt-1 text-xs">{errorMsg}</p> : null}
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void refreshStatus(true)}>
              Kiểm tra lại quyền học
            </Button>
          </div>
        </div>
      )
    )}
    <Dialog open={open && status !== 'COMPLETED'} onOpenChange={onOpenChange} aria-labelledby={titleId} aria-describedby={descId}>
      <DialogContent onClose={() => onOpenChange(false)} className="max-w-lg max-h-[95dvh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <DialogHeader>
          <DialogTitle id={titleId}>
            {!activeOrder ? 'Xác nhận thông tin đơn hàng' : 'Thanh toán khóa học'}
          </DialogTitle>
          <DialogDescription id={descId}>
            {!activeOrder
              ? 'Kiểm tra thông tin khóa học trước khi tạo mã thanh toán.'
              : 'Chuyển khoản đúng thông tin bên dưới để kích hoạt quyền học tự động.'}
          </DialogDescription>
        </DialogHeader>

        {!activeOrder ? (
          <div className="space-y-4 py-4">
            <div className="rounded-2xl border border-border/70 bg-slate-50/80 p-4 space-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Khóa học</p>
                <p className="mt-1 text-base font-bold text-foreground">{courseTitle}</p>
              </div>
              {creatorName ? (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Tác giả</span>
                  <span className="font-semibold text-foreground">{creatorName}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-border/60 pt-3">
                <span className="text-sm font-medium text-muted-foreground">Số tiền thanh toán</span>
                <span className="text-xl font-extrabold text-primary tabular-nums">{formatVnd(price)}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs text-slate-700">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>Quyền truy cập toàn bộ bài học sẽ được mở ngay sau khi giao dịch được xác nhận.</span>
            </div>

            {errorMsg ? (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive">
                {errorMsg}
              </p>
            ) : null}

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                Hủy
              </Button>
              <Button type="button" onClick={() => void handleConfirmOrder()} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
                Xác nhận thanh toán
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-slate-50/80 px-3.5 py-2">
              <div className="min-w-0">
                <p className="line-clamp-1 text-sm font-bold text-foreground">{courseTitle}</p>
                {status === 'PENDING' && !isExpired && Number.isFinite(expiryMs) ? (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Clock3 className="size-3.5 text-primary" aria-hidden="true" />
                    Thời gian còn lại: <strong className="tabular-nums text-foreground">{formatCountdown(remainingMs)}</strong>
                  </p>
                ) : null}
              </div>
              <StatusBadge status={statusBadgeProps.status} customLabel={statusBadgeProps.label} size="sm" />
            </div>

            {!checkoutEnabled ? (
              <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Thanh toán cho đơn hàng này hiện tạm thời không khả dụng. Vui lòng thử lại sau.
              </div>
            ) : isPaidPendingAccess ? (
              <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-emerald-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Đã xác nhận thanh toán</p>
                  <p className="mt-0.5 text-xs">Đang chờ quyền học, bạn không cần mua lại.</p>
                </div>
              </div>
            ) : isExpired || isFailed ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950">
                <p className="font-semibold">
                  {isFailed ? 'Giao dịch thanh toán chưa thành công.' : 'Mã thanh toán đã hết thời gian hiệu lực.'}
                </p>
                <p className="text-xs text-amber-800">
                  Vui lòng tạo lại mã thanh toán mới để tiếp tục hoàn tất đơn hàng.
                </p>
                <Button type="button" size="sm" onClick={() => void resumeOrderPayment(activeOrder.orderId)} disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
                  Tạo lại mã thanh toán
                </Button>
              </div>
            ) : isSubmitting && !paymentInfo ? (
              <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-border/70 bg-slate-50/60 p-6 text-sm text-muted-foreground">
                <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
                <span>Đang tải thông tin thanh toán...</span>
              </div>
            ) : paymentInfo ? (
              <div className="space-y-3">
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-border/70 bg-white p-3.5 sm:p-4">
                  <div className="flex size-48 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 sm:size-52">
                    {paymentInfo.qrCodeUrl ? (
                      <PaymentQr
                        info={paymentInfo}
                        label="Mã QR thanh toán chuyển khoản"
                        className="size-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 px-3 text-center text-xs text-muted-foreground">
                        <QrCode className="size-10 text-primary/50" aria-hidden="true" />
                        <span>Chuyển khoản theo thông tin bên dưới</span>
                      </div>
                    )}
                  </div>

                  <dl className="w-full divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-slate-50/50 text-sm">
                    {paymentInfo.bankName ? (
                      <div className="flex items-center justify-between gap-3 px-3 py-2">
                        <dt className="text-xs font-medium text-muted-foreground">Ngân hàng</dt>
                        <dd className="text-right font-semibold text-foreground">{paymentInfo.bankName}</dd>
                      </div>
                    ) : null}
                    {paymentInfo.accountName ? (
                      <div className="flex items-center justify-between gap-3 px-3 py-2">
                        <dt className="text-xs font-medium text-muted-foreground">Tên người nhận</dt>
                        <dd className="text-right font-semibold text-foreground">{paymentInfo.accountName}</dd>
                      </div>
                    ) : null}
                    {paymentInfo.accountNumber ? (
                      <div className="flex items-center justify-between gap-3 px-3 py-2">
                        <dt className="text-xs font-medium text-muted-foreground">Số tài khoản</dt>
                        <dd className="flex items-center gap-2">
                          <span className="font-mono font-bold text-foreground">{paymentInfo.accountNumber}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 shrink-0 gap-1 px-2 text-xs"
                            onClick={() => void handleCopy('account', paymentInfo.accountNumber!)}
                          >
                            {copiedKey === 'account' ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                            {copiedKey === 'account' ? 'Đã chép' : 'Sao chép'}
                          </Button>
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-3 px-3 py-2">
                      <dt className="text-xs font-medium text-muted-foreground">Số tiền cần thanh toán</dt>
                      <dd className="flex items-center gap-2">
                        <span className="text-base font-extrabold text-primary tabular-nums">{formatVnd(paymentInfo.amount)}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 shrink-0 gap-1 px-2 text-xs"
                          onClick={() => void handleCopy('amount', String(paymentInfo.amount))}
                        >
                          {copiedKey === 'amount' ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                          {copiedKey === 'amount' ? 'Đã chép' : 'Sao chép'}
                        </Button>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 bg-primary/5 px-3 py-2">
                      <div className="min-w-0">
                        <dt className="text-xs font-medium text-muted-foreground">Nội dung chuyển khoản</dt>
                        <dd className="mt-0.5 break-all font-mono text-xs font-bold text-foreground sm:text-sm">{paymentInfo.paymentCode}</dd>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 shrink-0 gap-1 px-2 text-xs"
                        onClick={() => void handleCopy('code', paymentInfo.paymentCode)}
                      >
                        {copiedKey === 'code' ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                        {copiedKey === 'code' ? 'Đã chép' : 'Sao chép'}
                      </Button>
                    </div>
                  </dl>
                </div>

                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CheckCircle2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  Trạng thái thanh toán được tự động kiểm tra và chuyển vào khóa học ngay khi hoàn tất.
                </p>
              </div>
            ) : null}

            {errorMsg ? (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive">
                {errorMsg}
              </p>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
    </>
  );
}
