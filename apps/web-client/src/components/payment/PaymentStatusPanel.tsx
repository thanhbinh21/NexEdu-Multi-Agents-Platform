'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock3, ExternalLink, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { getEnrollmentStatusAction } from '@/app/actions/learning';
import {
  continuePaymentAction,
  getOrderAction,
  type OrderStatus,
  type PaymentInfo,
} from '@/app/actions/payment';
import { Button } from '@/components/ui/button';
import { formatDateTimeVi, formatVnd } from '@/lib/format';

const POLL_INTERVAL_MS = 5_000;
const POLL_TIMEOUT_MS = 2 * 60_000;

type EnrollmentStatus = 'UNKNOWN' | 'NOT_ENROLLED' | 'ACTIVE' | 'REVOKED' | 'ERROR';

interface PaymentStatusPanelProps {
  orderId: string;
  courseId: string;
  courseTitle?: string;
  amount: number;
  currency: string;
  orderStatus?: OrderStatus;
  checkoutEnabled?: boolean;
  expiresAt?: string | null;
  initialPaymentInfo?: PaymentInfo | null;
  triggerLabel?: string;
  learnHref?: string;
  learnTarget?: '_blank';
}

export function PaymentStatusPanel({
  orderId: initialOrderId,
  courseId,
  courseTitle,
  amount,
  currency,
  orderStatus: initialOrderStatus = 'PENDING',
  checkoutEnabled: initialCheckoutEnabled = true,
  expiresAt: initialExpiresAt = null,
  initialPaymentInfo = null,
  triggerLabel,
  learnHref,
  learnTarget,
}: PaymentStatusPanelProps) {
  const [activeOrderId, setActiveOrderId] = useState(initialOrderId);
  const [status, setStatus] = useState<OrderStatus>(initialOrderStatus);
  const [checkoutEnabled, setCheckoutEnabled] = useState(initialCheckoutEnabled);
  const [expiresAt, setExpiresAt] = useState(initialPaymentInfo?.expiresAt ?? initialExpiresAt);
  const [paymentInfo, setPaymentInfo] = useState<PaymentInfo | null>(initialPaymentInfo);
  const [enrollment, setEnrollment] = useState<EnrollmentStatus>('UNKNOWN');
  const [isOpen, setIsOpen] = useState(Boolean(initialPaymentInfo));
  const [isStarting, setIsStarting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [checkError, setCheckError] = useState('');
  const requestInFlight = useRef(false);

  useEffect(() => {
    const updateClock = () => setNowMs(Date.now());
    const initial = window.setTimeout(updateClock, 0);
    const interval = window.setInterval(updateClock, POLL_INTERVAL_MS);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);

  const refreshStatus = useCallback(async (clearPreviousError = false) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setIsChecking(true);
    if (clearPreviousError) setCheckError('');
    try {
      const [orderResult, enrollmentResult] = await Promise.all([
        getOrderAction(activeOrderId),
        getEnrollmentStatusAction(courseId),
      ]);

      if (orderResult.success && orderResult.data) {
        setStatus(orderResult.data.status);
        setCheckoutEnabled(orderResult.data.checkoutEnabled !== false);
        if (orderResult.data.checkoutEnabled === false) setPaymentInfo(null);
        setExpiresAt(orderResult.data.expiresAt);
      } else {
        setCheckError(orderResult.message || 'Không thể kiểm tra trạng thái đơn hàng.');
      }

      if (enrollmentResult.success && enrollmentResult.data) {
        setEnrollment(enrollmentResult.data.status);
        if (enrollmentResult.data.status === 'ACTIVE' || enrollmentResult.data.status === 'REVOKED') setPaymentInfo(null);
      } else {
        setEnrollment('ERROR');
        setPaymentInfo(null);
        setCheckError((current) => current || 'Chưa xác minh được quyền học. Hãy thử kiểm tra lại.');
      }
    } catch {
      setEnrollment('ERROR');
      setPaymentInfo(null);
      setCheckError('Mất kết nối khi kiểm tra thanh toán và quyền học. Hãy thử kiểm tra lại.');
    } finally {
      requestInFlight.current = false;
      setIsChecking(false);
    }
  }, [activeOrderId, courseId]);

  useEffect(() => {
    if (!isOpen || timedOut || enrollment === 'REVOKED' || enrollment === 'ERROR') return;
    const shouldPoll = (checkoutEnabled && status === 'PENDING' && enrollment !== 'ACTIVE')
      || (status === 'COMPLETED' && enrollment !== 'ACTIVE');
    if (!shouldPoll) return;

    let active = true;
    let timer: number | null = null;
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    const poll = async () => {
      if (!active) return;
      await refreshStatus();
      if (!active) return;
      if (Date.now() >= deadline) {
        setTimedOut(true);
        return;
      }
      timer = window.setTimeout(() => void poll(), POLL_INTERVAL_MS);
    };
    void poll();

    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [checkoutEnabled, enrollment, isOpen, refreshStatus, status, timedOut]);

  const continuePayment = async () => {
    if (isStarting || !checkoutEnabled) return;
    setIsStarting(true);
    setCheckError('');
    try {
      const enrollmentResult = await getEnrollmentStatusAction(courseId);
      if (!enrollmentResult.success || !enrollmentResult.data) {
        setEnrollment('ERROR');
        setPaymentInfo(null);
        setCheckError('Chưa xác minh được quyền học. Hãy kiểm tra trạng thái trước khi tiếp tục thanh toán.');
        return;
      }
      setEnrollment(enrollmentResult.data.status);
      if (enrollmentResult.data.status === 'REVOKED') {
        setPaymentInfo(null);
        setCheckError('Quyền học đã bị thu hồi. Thanh toán không tự khôi phục quyền truy cập.');
        return;
      }
      if (enrollmentResult.data.status === 'ACTIVE') {
        setPaymentInfo(null);
        return;
      }
      if (enrollmentResult.data.status !== 'NOT_ENROLLED') {
        setEnrollment('ERROR');
        setPaymentInfo(null);
        setCheckError('Chưa xác minh được quyền học. Kiểm tra trạng thái trước khi tiếp tục thanh toán.');
        return;
      }

      const result = await continuePaymentAction(activeOrderId);
      if (!result.success || !result.data) {
        setPaymentInfo(null);
        const currentAccess = await getEnrollmentStatusAction(courseId).catch(() => null);
        const currentStatus = currentAccess?.success ? currentAccess.data?.status : undefined;
        setEnrollment(currentStatus && currentStatus !== 'NOT_ENROLLED' ? currentStatus : 'ERROR');
        setCheckError(result.message || 'Không thể tiếp tục thanh toán. Hãy kiểm tra lại đơn hàng.');
        return;
      }

      setActiveOrderId(result.data.orderId);
      setTimedOut(false);
      if (result.data.action === 'LEARN') {
        setPaymentInfo(null);
        setEnrollment('ACTIVE');
        setIsOpen(true);
        return;
      } else if (result.data.paymentInfo) {
        setStatus('PENDING');
        setPaymentInfo(result.data.paymentInfo);
        setExpiresAt(result.data.paymentInfo.expiresAt);
        setEnrollment('NOT_ENROLLED');
      } else {
        setPaymentInfo(null);
        setEnrollment('ERROR');
        setCheckError('Máy chủ chưa trả thông tin mã QR. Hãy kiểm tra lại đơn hàng.');
      }
      setIsOpen(true);
    } catch {
      setEnrollment('ERROR');
      setPaymentInfo(null);
      setCheckError('Không thể kết nối để tiếp tục thanh toán. Hãy thử lại.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleOpen = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setIsOpen(true);
    if (checkoutEnabled && (status === 'PENDING' || status === 'EXPIRED' || status === 'FAILED')) {
      void continuePayment();
    } else {
      void refreshStatus(true);
    }
  };

  const expiryTime = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  const qrExpiryUnknown = Boolean(paymentInfo && status === 'PENDING' && !Number.isFinite(expiryTime));
  const qrExpired = Boolean(paymentInfo && status === 'PENDING' && Number.isFinite(expiryTime) && nowMs > 0 && expiryTime <= nowMs);
  const canStartPayment = checkoutEnabled && (status === 'PENDING' || status === 'EXPIRED' || status === 'FAILED');
  const statusLabel: Record<OrderStatus, string> = {
    PENDING: 'Đang chờ thanh toán',
    COMPLETED: 'Đã thanh toán',
    FAILED: 'Thanh toán thất bại',
    EXPIRED: 'Đơn thanh toán đã hết hạn',
    REFUNDED: 'Đơn đã được hoàn tiền',
  };

  return (
    <div className="w-full space-y-3 text-left">
      {!initialPaymentInfo || !isOpen ? (
        <Button type="button" size="sm" variant="outline" className="gap-2 rounded-xl font-semibold" disabled={isStarting} onClick={handleOpen}>
          {isStarting ? <Loader2 className="size-4 animate-spin" /> : <ExternalLink className="size-4" />}
          {isStarting
            ? 'Đang kiểm tra đơn...'
            : !checkoutEnabled && status !== 'COMPLETED'
              ? 'Xem trạng thái đơn'
            : triggerLabel
              ? triggerLabel
            : isOpen
              ? 'Ẩn trạng thái'
              : status === 'COMPLETED'
                ? 'Kiểm tra quyền học'
                : status === 'PENDING'
                  ? 'Tiếp tục thanh toán'
                  : status === 'REFUNDED'
                    ? 'Xem trạng thái đơn'
                    : 'Thanh toán lại'}
        </Button>
      ) : null}

      {isOpen ? (
        <section className="@container/payment w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">{courseTitle || 'Trạng thái khóa học'}</p>
              <p className="mt-1 text-xs text-slate-500">Đơn hàng · {currency === 'VND' || !currency ? formatVnd(amount) : `${Number.isFinite(Number(amount)) ? Number(amount).toLocaleString('vi-VN') : '—'} ${currency}`}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {status === 'COMPLETED' ? <CheckCircle2 className="size-3.5" /> : status === 'FAILED' || status === 'EXPIRED' || status === 'REFUNDED' ? <XCircle className="size-3.5" /> : <Clock3 className="size-3.5" />}
              {!checkoutEnabled && status === 'PENDING' ? 'Đang chờ thanh toán' : statusLabel[status]}
            </span>
          </div>

          {!checkoutEnabled && <p role="status" className="mt-3 text-sm text-slate-600">Thanh toán cho đơn này hiện chưa khả dụng. Không chuyển khoản; bạn vẫn có thể xem lịch sử và quyền học.</p>}
          {checkoutEnabled && paymentInfo && status === 'PENDING' && enrollment === 'NOT_ENROLLED' ? (
            paymentInfo.environment === 'test' ? (
              <div className="mt-4 space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
                <div>
                  <p className="font-semibold text-sky-900">Thanh toán kiểm thử · Không chuyển tiền thật</p>
                  <p className="mt-1">Dùng SePay Test Mode để mô phỏng giao dịch cho đơn này.</p>
                </div>
                <dl className="grid gap-2 @sm/payment:grid-cols-[auto_1fr]">
                  <dt>Số tiền</dt>
                  <dd className="font-semibold">{formatVnd(paymentInfo.amount)}</dd>
                  <dt>Nội dung chuyển khoản</dt>
                  <dd className="break-all font-mono font-bold">{paymentInfo.paymentCode}</dd>
                </dl>
                <ol className="list-inside list-decimal space-y-1">
                  <li>Mở mục mô phỏng giao dịch trong SePay Test Mode.</li>
                  <li>Chọn tài khoản Test Mode, loại giao dịch tiền vào.</li>
                  <li>Nhập đúng số tiền và nội dung ở trên rồi gửi giao dịch thử.</li>
                </ol>
                <p className="text-xs">Sau khi SePay gửi webhook, đơn sẽ được xác nhận và quyền học cập nhật. Không quét QR hoặc chuyển khoản từ ngân hàng thật.</p>
                {expiresAt ? <p className="text-xs text-slate-500">Hạn thanh toán: {formatDateTimeVi(expiresAt)}</p> : null}
              </div>
            ) : (
              <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 @sm/payment:grid-cols-[160px_minmax(0,1fr)] @sm/payment:items-center">
                <div className="mx-auto w-full max-w-40">
                  {qrExpired || qrExpiryUnknown || !paymentInfo.qrCodeUrl ? (
                    <div className="flex aspect-square items-center justify-center rounded-xl border border-amber-200 bg-amber-50 px-4 text-center text-sm font-semibold text-amber-800">{qrExpired ? 'Mã QR đã hết hạn' : 'Chưa xác định được thông tin QR'}</div>
                  ) : (
                    // QR URL comes from payment-service and is rendered inline.
                    <img src={paymentInfo.qrCodeUrl} alt="Mã QR thanh toán SePay" className="aspect-square w-full rounded-lg border border-slate-100 object-contain" />
                  )}
                </div>
                <div className="min-w-0 space-y-1 break-words text-sm">
                  {paymentInfo.bankName && paymentInfo.accountNumber ? <p className="font-semibold">{paymentInfo.bankName} · {paymentInfo.accountNumber}</p> : null}
                  {paymentInfo.accountName ? <p>{paymentInfo.accountName}</p> : null}
                  <p>Số tiền: <strong>{formatVnd(paymentInfo.amount)}</strong></p>
                  <p>Nội dung: <span className="break-all font-mono font-bold">{paymentInfo.paymentCode}</span></p>
                  {expiresAt ? <p className="text-xs text-slate-500">Hạn thanh toán: {formatDateTimeVi(expiresAt)}</p> : null}
                  {!qrExpired && status === 'PENDING' ? <p className="text-xs text-slate-500">Trạng thái đơn và quyền học sẽ được cập nhật sau khi hệ thống xác nhận giao dịch.</p> : null}
                </div>
              </div>
            )
          ) : null}

          <div className="mt-4 rounded-xl bg-slate-50 px-3 py-3 text-sm">
            {enrollment === 'ACTIVE' ? (
              <p className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 className="size-4" />Quyền học đã hoạt động.</p>
            ) : enrollment === 'REVOKED' ? (
              <p role="status" className="font-semibold text-rose-700">Quyền học đã bị thu hồi. Thanh toán không tự khôi phục quyền truy cập.</p>
            ) : status === 'COMPLETED' ? (
              <p className="text-amber-800">Đã thanh toán; hệ thống chưa xác nhận quyền học. Đang chờ đồng bộ ghi danh.</p>
            ) : enrollment === 'ERROR' ? (
              <p className="text-amber-800">Chưa xác minh được trạng thái quyền học.</p>
            ) : (
              <p className="text-slate-600">Quyền học chưa hoạt động.</p>
            )}
          </div>

          {timedOut ? <p className="mt-3 text-sm text-amber-800">Đã dừng tự kiểm tra sau 2 phút. Nếu đã chuyển khoản, bấm kiểm tra lại để cập nhật thanh toán và quyền học.</p> : null}
          {checkError ? <p role="alert" className="mt-3 text-sm font-medium text-rose-700">{checkError}</p> : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" className="gap-2 rounded-xl" disabled={isChecking} onClick={() => { setTimedOut(false); void refreshStatus(true); }}>
              {isChecking ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Kiểm tra lại trạng thái
            </Button>
            {checkoutEnabled && enrollment === 'NOT_ENROLLED' && (qrExpired || qrExpiryUnknown || (canStartPayment && (status !== 'PENDING' || !paymentInfo))) ? (
              <Button type="button" size="sm" className="rounded-xl" disabled={isStarting} onClick={() => void continuePayment()}>
                {isStarting ? 'Đang tải thông tin...' : paymentInfo?.environment === 'test' ? 'Tải lại thông tin mô phỏng' : 'Tạo mã QR hợp lệ'}
              </Button>
            ) : null}
            {enrollment === 'ACTIVE' ? (
              <Button asChild size="sm" className="gap-2 rounded-xl">
                <Link href={learnHref || `/learn/${courseId}`} target={learnTarget} rel={learnTarget === '_blank' ? 'noreferrer' : undefined}><CheckCircle2 className="size-4" />Vào học</Link>
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
