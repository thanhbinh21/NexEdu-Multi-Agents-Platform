'use client';

import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';
import { scheduleTask } from '@/lib/schedule-task';
import Link from 'next/link';
import { use } from 'react';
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
import { getAdminOrderEventHistoryAction, type OrderEventItemDto, type OrderEventHistoryDto } from '@/app/actions/admin';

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

function CurrentStateCard({ state, totalEvents }: { state: OrderEventHistoryDto['currentState']; totalEvents: number }) {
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
          <div>
            <p className="font-semibold text-muted-foreground">Course ID</p>
            <p className="mt-0.5 truncate font-mono font-semibold text-foreground">{state.courseId}</p>
          </div>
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

export default function AdminOrderEventPage({ params }: PageProps) {
  const { orderId } = use(params);
  const searchParams = useSearchParams();
  const backQuery = searchParams.toString();
  const [retryCount, setRetryCount] = useState(0);
  const [data, setData] = useState<OrderEventHistoryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      setLoading(true);
      setError('');
      setData(null);
      try {
        const result = await getAdminOrderEventHistoryAction(orderId);
        if (!active) return;
        if (result.success && result.data) setData(result.data);
        else setError(result.message || 'Chưa thể tải lịch sử đơn hàng. Hãy thử tải lại.');
      } catch {
        if (active) setError('Chưa thể tải lịch sử đơn hàng. Hãy thử tải lại.');
      } finally {
        if (active) setLoading(false);
      }
    }
    const cancel = scheduleTask(() => void loadHistory());
    return () => { active = false; cancel(); };
  }, [orderId, retryCount]);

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
    </div>
  );
}
