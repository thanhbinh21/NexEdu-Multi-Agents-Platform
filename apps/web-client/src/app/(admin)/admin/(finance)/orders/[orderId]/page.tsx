'use client';

import { Suspense, use, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';
import { scheduleTask } from '@/lib/schedule-task';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Receipt,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Wifi,
  ShieldCheck,
  Link2,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { AdminFinanceLoading } from '@/components/admin/admin-finance-widgets';
import { RefundOrderButton } from '@/components/admin/RefundOrderButton';
import {
  confirmAdminRefundAction,
  failAdminRefundAction,
  getAdminOrderEventHistoryAction,
  getAdminOrderRefundsAction,
  type AdminOrderEventHistoryDetailDto,
  type AdminOrderRefundDto,
} from '@/app/actions/admin/orders';
import type { OrderEventItemDto } from '@/app/actions/admin';

const EVENT_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string; bgColor: string; borderColor: string }> = {
  ORDER_CREATED: {
    label: 'Đơn hàng được tạo',
    icon: Receipt,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    borderColor: 'border-blue-300',
  },
  PAYMENT_INSTRUCTIONS_GENERATED: {
    label: 'Thông tin thanh toán SePay đã tạo',
    icon: Link2,
    color: 'text-indigo-600',
    bgColor: 'bg-indigo-100',
    borderColor: 'border-indigo-300',
  },
  PAYMENT_CALLBACK_RECEIVED: {
    label: 'Nhận callback từ SePay',
    icon: Wifi,
    color: 'text-amber-600',
    bgColor: 'bg-amber-100',
    borderColor: 'border-amber-300',
  },
  PAYMENT_VERIFIED: {
    label: 'Xác minh thanh toán thành công',
    icon: ShieldCheck,
    color: 'text-teal-600',
    bgColor: 'bg-teal-100',
    borderColor: 'border-teal-300',
  },
  ORDER_COMPLETED: {
    label: 'Đơn hàng hoàn tất',
    icon: CheckCircle2,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-100',
    borderColor: 'border-emerald-300',
  },
  ORDER_FAILED: {
    label: 'Thanh toán thất bại',
    icon: XCircle,
    color: 'text-red-600',
    bgColor: 'bg-red-100',
    borderColor: 'border-red-300',
  },
  ORDER_EXPIRED: {
    label: 'Đơn hàng hết hạn',
    icon: AlertTriangle,
    color: 'text-orange-600',
    bgColor: 'bg-orange-100',
    borderColor: 'border-orange-300',
  },
  ORDER_REFUNDED: {
    label: 'Đã hoàn tiền',
    icon: RefreshCw,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    borderColor: 'border-purple-300',
  },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: DEFAULT_ADMIN_TIME_ZONE,
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function formatMoney(value: number, currency = 'VND') {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} ${currency === 'VND' ? 'đ' : currency}`;
}

function sanitizeOrderMetaValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeOrderMetaValue);
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/(token|secret|signature|apiKey|password|authorization|rawHeaders|webhookBody|cookie)/i.test(k)) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = sanitizeOrderMetaValue(v);
      }
    }
    return clean;
  }
  return value;
}

function JsonBlock({ data }: { data: unknown }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const safe = sanitizeOrderMetaValue(data);
  const json = JSON.stringify(safe, null, 2);
  const entries = safe && typeof safe === 'object' && !Array.isArray(safe)
    ? Object.entries(safe as Record<string, unknown>)
    : null;
  return (
    <div className="mt-2 space-y-2">
      {entries && entries.length > 0 && (
        <dl className="grid gap-1.5 text-[11px] sm:grid-cols-2">
          {entries.slice(0, 6).map(([key, val]) => (
            <div key={key} className="truncate">
              <dt className="inline font-semibold text-muted-foreground">{key}: </dt>
              <dd className="inline font-mono text-foreground">
                {typeof val === 'object' ? JSON.stringify(val) : String(val ?? '—')}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
      >
        {open ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
        {open ? 'Ẩn' : 'Xem'} dữ liệu JSON đã lọc
      </button>
      {open && (
        <pre id={contentId} className="mt-1.5 max-w-full overflow-x-auto rounded-xl border border-white/70 bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100 shadow-xs">
          {json}
        </pre>
      )}
    </div>
  );
}

function EventCard({ event, isLast }: { event: OrderEventItemDto; isLast: boolean }) {
  const cfg = EVENT_CONFIG[event.type] ?? {
    label: event.type,
    icon: Clock,
    color: 'text-muted-foreground',
    bgColor: 'bg-muted',
    borderColor: 'border-border',
  };
  const Icon = cfg.icon;

  return (
    <div className="relative flex gap-4">
      {!isLast && (
        <div className="absolute left-5 top-10 bottom-0 w-0.5 bg-border/60" />
      )}

      <div className={`relative z-10 mt-1 flex size-10 shrink-0 items-center justify-center rounded-full border-2 ${cfg.bgColor} ${cfg.borderColor} shadow-xs`}>
        <Icon className={`size-5 ${cfg.color}`} />
      </div>

      <div className="min-w-0 flex-1 pb-8">
        <div className="flex flex-wrap items-start gap-2">
          <div>
            <p className="text-sm font-bold text-foreground">{cfg.label}</p>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{event.type}</p>
          </div>
          <div className="ml-auto shrink-0 text-right">
            <span className="rounded-full bg-white/80 border border-white/80 px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground shadow-xs">
              v{event.version}
            </span>
          </div>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{formatDate(event.occurredAt)}</p>
        <div className="mt-2.5 min-w-0 rounded-xl border border-border/60 bg-muted/30 p-3">
          <JsonBlock data={event.payload} />
          {event.metadata != null && (
            <div className="mt-1">
              <JsonBlock data={event.metadata} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CurrentStateCard({ state, totalEvents }: { state: AdminOrderEventHistoryDetailDto['currentState']; totalEvents: number }) {
  const isCreatorPath = state.productType === 'CREATOR_PATH' || Boolean(state.creatorPathId);
  return (
    <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
      <CardContent className="p-6">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Trạng thái hiện tại</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <StatusBadge status={state.status} />
              <span className="text-base font-bold text-foreground">{formatMoney(state.amount, state.currency)}</span>
              <span className="text-xs font-semibold text-muted-foreground">{state.currency}</span>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs font-semibold text-muted-foreground">Phiên bản</p>
            <p className="text-xl font-black text-foreground">v{state.version}</p>
            <p className="text-xs text-muted-foreground">{totalEvents} sự kiện</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/50 pt-4 text-xs sm:grid-cols-3">
          <div>
            <p className="font-semibold text-muted-foreground">User ID</p>
            <p className="mt-0.5 truncate font-mono font-semibold text-foreground">{state.userId}</p>
          </div>
          {isCreatorPath ? (
            <>
              <div>
                <p className="font-semibold text-muted-foreground">Creator Path</p>
                <p className="mt-0.5 truncate font-semibold text-foreground">
                  {state.creatorPathTitle || 'Lộ trình Creator'}
                </p>
              </div>
              <div>
                <p className="font-semibold text-muted-foreground">Creator Path ID</p>
                <p className="mt-0.5 truncate font-mono font-semibold text-foreground">{state.creatorPathId || '—'}</p>
              </div>
            </>
          ) : (
            <div>
              <p className="font-semibold text-muted-foreground">Course ID</p>
              <p className="mt-0.5 truncate font-mono font-semibold text-foreground">
                {state.courseId || '—'}
              </p>
              {state.courseTitle && (
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{state.courseTitle}</p>
              )}
            </div>
          )}
          <div>
            <p className="font-semibold text-muted-foreground">Payment code</p>
            <p className="mt-0.5 truncate font-mono font-semibold text-foreground">{state.paymentCode}</p>
          </div>
          {state.providerTransactionId && (
            <div>
              <p className="font-semibold text-muted-foreground">Provider transaction</p>
              <p className="mt-0.5 truncate font-mono font-semibold text-foreground">{state.providerTransactionId}</p>
            </div>
          )}
          {state.providerResponseCode && (
            <div>
              <p className="font-semibold text-muted-foreground">Response Code</p>
              <p className="mt-0.5 font-mono font-semibold text-foreground">{state.providerResponseCode}</p>
            </div>
          )}
          {state.paidAt && (
            <div>
              <p className="font-semibold text-muted-foreground">Thanh toán lúc</p>
              <p className="mt-0.5 font-semibold text-foreground">{formatDate(state.paidAt)}</p>
            </div>
          )}
          {state.expiresAt && (
            <div>
              <p className="font-semibold text-muted-foreground">Hết hạn lúc</p>
              <p className="mt-0.5 font-semibold text-foreground">{formatDate(state.expiresAt)}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

interface PageProps {
  params: Promise<{ orderId: string }>;
}

function AdminOrderEventContent({ orderId }: { orderId: string }) {
  const searchParams = useSearchParams();
  const backQuery = searchParams.toString();
  const [retryCount, setRetryCount] = useState(0);
  const [data, setData] = useState<AdminOrderEventHistoryDetailDto | null>(null);
  const [refunds, setRefunds] = useState<AdminOrderRefundDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<AdminOrderRefundDto | null>(null);
  const [settlementReference, setSettlementReference] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const [failTarget, setFailTarget] = useState<AdminOrderRefundDto | null>(null);
  const [failReason, setFailReason] = useState('');
  const [failError, setFailError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      setLoading(true);
      setError('');
      setData(null);
      try {
        const [historyRes, refundsRes] = await Promise.all([
          getAdminOrderEventHistoryAction(orderId),
          getAdminOrderRefundsAction(orderId).catch(() => null),
        ]);
        if (!active) return;
        if (historyRes.success && historyRes.data) {
          setData(historyRes.data);
          if (refundsRes?.success && refundsRes.data) {
            setRefunds(refundsRes.data.refunds);
          } else {
            setRefunds(historyRes.data.refunds ?? []);
          }
        } else {
          setError(historyRes.message || 'Chưa thể tải lịch sử đơn hàng. Hãy thử tải lại.');
        }
      } catch {
        if (active) setError('Chưa thể tải lịch sử đơn hàng. Hãy thử tải lại.');
      } finally {
        if (active) setLoading(false);
      }
    }
    const cancel = scheduleTask(() => void loadHistory());
    return () => { active = false; cancel(); };
  }, [orderId, retryCount]);

  const hasActiveRefund = refunds.some((r) => ['REQUESTED', 'EXECUTION_PENDING', 'CONFIRMED'].includes(r.status));

  return (
    <div className="min-w-0 space-y-5 pb-2 pt-12 md:pt-0">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5 rounded-xl text-xs font-semibold"><Link href={`/admin/orders${backQuery ? `?${backQuery}` : ''}`}><ArrowLeft aria-hidden="true" className="size-4" />Quay lại danh sách đơn hàng</Link></Button>
      </div>

      <PageHeader
        title="Lịch sử sự kiện đơn hàng"
        description={`Mã đơn: ${orderId}`}
        variant="workspace"
        className="py-2 md:py-2 [&_h1]:text-2xl [&_p]:break-all [&_p]:text-sm"
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: 'Lịch sử đơn hàng',
            desc: 'Các mốc tạo đơn, xác nhận thanh toán và hoàn tiền.',
            active: true,
          },
          {
            title: 'Sổ phát sinh',
            desc: 'Đối chiếu giao dịch tiền vào & nghĩa vụ Creator.',
            active: false,
            href: `/admin/transactions?search=${encodeURIComponent(orderId)}`,
          },
          {
            title: 'Lịch sử quản trị',
            desc: 'Theo dõi người thực hiện và các thay đổi đã ghi nhận.',
            active: false,
            href: '/admin/audit-log',
          },
          {
            title: 'Sự kiện lỗi (DLQ)',
            desc: 'Tra cứu sự kiện hỏng liên quan và xử lý replay.',
            active: false,
            href: '/admin/dlq',
          },
        ].map((item) => (
          <div
            key={item.title}
            className={`rounded-2xl border p-4 text-xs shadow-xs ${
              item.active
                ? 'border-primary/40 bg-primary/10 text-primary font-semibold'
                : 'border-white/80 bg-card/85 text-muted-foreground'
            }`}
          >
            <p className="font-bold">{item.title}</p>
            <p className="mt-1 leading-relaxed">{item.desc}</p>
            {item.href && (
              <Link href={item.href} className="mt-2 inline-block font-semibold text-primary underline hover:text-foreground">
                Xem ngay →
              </Link>
            )}
          </div>
        ))}
      </div>

      {loading && (
        <LoadingState title="Đang tải lịch sử sự kiện..." />
      )}

      {error && !loading && (
        <Card className="rounded-2xl border-white/80 bg-card/85 shadow-sm"><ErrorState title="Chưa tải được lịch sử đơn hàng" description={error} onRetry={() => setRetryCount((count) => count + 1)} /></Card>
      )}

      {data && !loading && !error && (
        <div className="space-y-6">
          <CurrentStateCard state={data.currentState} totalEvents={data.totalEvents} />

          <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
            <CardContent className="space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Hoàn tiền đơn hàng</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Theo dõi trạng thái hoàn tiền (EXECUTION_PENDING / CONFIRMED / FAILED) và xác nhận kết quả thực hiện từ nhà cung cấp.
                  </p>
                </div>
                {data.currentState.status === 'COMPLETED' && !hasActiveRefund && (
                  <RefundOrderButton
                    orderId={orderId}
                    onDone={() => setRetryCount((count) => count + 1)}
                  />
                )}
              </div>

              {refunds.length === 0 ? (
                <p className="text-xs text-muted-foreground">Chưa có yêu cầu hoàn tiền nào cho đơn hàng này.</p>
              ) : (
                <div className="space-y-3">
                  {refunds.map((refund) => (
                    <div key={refund.id} className="rounded-xl border border-border/70 bg-muted/20 p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={refund.status} size="sm" />
                            <span className="font-bold text-foreground">{formatMoney(refund.amount, refund.currency)}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">ID: {refund.id}</span>
                          </div>
                          <p className="text-muted-foreground">Lý do: <span className="text-foreground">{refund.reason}</span></p>
                          {refund.providerReference && (
                            <p className="font-mono text-muted-foreground">
                              Mã tham chiếu hoàn tiền: <span className="text-foreground">{refund.providerReference}</span>
                            </p>
                          )}
                          {refund.failureReason && (
                            <p className="text-destructive">Lý do thất bại: {refund.failureReason}</p>
                          )}
                          <p className="text-[11px] text-muted-foreground">
                            Yêu cầu lúc {formatDate(refund.requestedAt)}
                            {refund.confirmedAt ? ` · Xác nhận lúc ${formatDate(refund.confirmedAt)}` : ''}
                            {refund.failedAt ? ` · Thất bại lúc ${formatDate(refund.failedAt)}` : ''}
                          </p>
                        </div>

                        {refund.status === 'EXECUTION_PENDING' && (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setConfirmTarget(refund);
                                setSettlementReference(refund.providerReference ?? '');
                                setConfirmError(null);
                              }}
                            >
                              Xác nhận đã hoàn tiền
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setFailTarget(refund);
                                setFailReason('');
                                setFailError(null);
                              }}
                            >
                              Đánh dấu thất bại
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border/60" />
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Lịch sử · {data.totalEvents} sự kiện
            </span>
            <div className="h-px flex-1 bg-border/60" />
          </div>

          <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
            <CardContent className="p-6">
              {data.events.map((event, idx) => (
                <EventCard
                  key={event.id}
                  event={event}
                  isLast={idx === data.events.length - 1}
                />
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        onClose={() => {
          setConfirmTarget(null);
          setSettlementReference('');
          setConfirmError(null);
        }}
        title="Xác nhận đã hoàn tiền"
        message="Nhập mã tham chiếu hoàn tiền từ cổng thanh toán hoặc ngân hàng để hoàn tất chuyển trạng thái đơn sang REFUNDED."
        confirmLabel="Xác nhận hoàn tiền"
        confirmDisabled={settlementReference.trim().length === 0}
        onConfirm={async () => {
          if (!confirmTarget || !settlementReference.trim()) return false;
          setConfirmError(null);
          const res = await confirmAdminRefundAction(confirmTarget.id, {
            settlementReference: settlementReference.trim(),
          });
          if (!res.success) {
            setConfirmError(res.message || 'Chưa thể xác nhận hoàn tiền.');
            return false;
          }
          toast('success', 'Đã ghi nhận xác nhận hoàn tiền cho đơn hàng.');
          setRetryCount((count) => count + 1);
          return true;
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="refund-settlement-ref" className="text-xs font-semibold">
            Mã tham chiếu hoàn tiền (settlementReference)
          </Label>
          <Input
            id="refund-settlement-ref"
            value={settlementReference}
            onChange={(e) => setSettlementReference(e.target.value)}
            placeholder="Ví dụ: SEPAY-REFUND-123456"
          />
          {confirmError && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {confirmError}
            </p>
          )}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={Boolean(failTarget)}
        onClose={() => {
          setFailTarget(null);
          setFailReason('');
          setFailError(null);
        }}
        variant="danger"
        title="Đánh dấu hoàn tiền thất bại"
        message="Yêu cầu hoàn tiền sẽ chuyển sang FAILED để có thể kiểm tra và thực hiện lại."
        confirmLabel="Xác nhận thất bại"
        confirmationReason={{
          value: failReason,
          onChange: setFailReason,
          label: 'Lý do thất bại (tối thiểu 5 ký tự)',
          minLength: 5,
        }}
        onConfirm={async () => {
          if (!failTarget || failReason.trim().length < 5) return false;
          setFailError(null);
          const res = await failAdminRefundAction(failTarget.id, { reason: failReason.trim() });
          if (!res.success) {
            setFailError(res.message || 'Chưa thể cập nhật trạng thái hoàn tiền thất bại.');
            return false;
          }
          toast('success', 'Đã ghi nhận hoàn tiền thất bại.');
          setRetryCount((count) => count + 1);
          return true;
        }}
      >
        {failError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {failError}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

export default function AdminOrderEventPage({ params }: PageProps) {
  const { orderId } = use(params);
  return (
    <Suspense fallback={<AdminFinanceLoading label="Đang tải chi tiết đơn hàng..." />}>
      <AdminOrderEventContent orderId={orderId} />
    </Suspense>
  );
}
