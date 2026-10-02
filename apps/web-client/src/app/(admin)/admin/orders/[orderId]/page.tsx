'use client';

import { useEffect, useState } from 'react';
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
import { LoadingState } from '@/components/ui/empty-state';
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
    label: 'Đơn hoàn tất — học viên được enroll',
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
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function formatVnd(v: number) {
  return `${v.toLocaleString('vi-VN')} đ`;
}

function JsonBlock({ data }: { data: unknown }) {
  const [open, setOpen] = useState(false);
  const json = JSON.stringify(data, null, 2);
  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
      >
        {open ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
        {open ? 'Ẩn' : 'Xem'} payload
      </button>
      {open && (
        <pre className="mt-1.5 overflow-x-auto rounded-xl border border-white/70 bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100 shadow-xs">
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

      <div className="flex-1 pb-8">
        <div className="flex flex-wrap items-start gap-2">
          <div>
            <p className={`text-sm font-bold ${cfg.color}`}>{cfg.label}</p>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{event.type}</p>
          </div>
          <div className="ml-auto shrink-0 text-right">
            <span className="rounded-full bg-white/80 border border-white/80 px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground shadow-xs">
              v{event.version}
            </span>
          </div>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{formatDate(event.occurredAt)}</p>
        <div className="mt-2.5 rounded-xl border border-white/70 bg-white/50 p-3 shadow-xs">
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
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardContent className="p-6">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Trạng thái hiện tại</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <StatusBadge status={state.status} />
              <span className="text-base font-bold text-foreground">{formatVnd(state.amount)}</span>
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
  const [data, setData] = useState<OrderEventHistoryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    return scheduleTask(() => {
      setLoading(true);
      getAdminOrderEventHistoryAction(orderId).then((result) => {
        if (result.success && result.data) {
          setData(result.data);
          setError('');
        } else {
          setError(result.message || 'Không thể tải event history.');
        }
        setLoading(false);
      });
    });
  }, [orderId]);

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <Link href="/admin/orders">
          <Button variant="ghost" size="sm" className="rounded-xl gap-1.5 text-xs font-semibold">
            <ArrowLeft className="size-4" />
            Quay lại danh sách đơn hàng
          </Button>
        </Link>
      </div>

      <PageHeader
        eyebrow="Tài chính · Order operations"
        title="Lịch sử sự kiện đơn hàng"
        description={`Mã đơn: ${orderId}`}
        variant="workspace"
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            title: '📋 Lịch sử lifecycle bất biến',
            desc: 'Lifecycle trạng thái của từng payment order: ORDER_CREATED → COMPLETED/FAILED/EXPIRED',
            active: true,
          },
          {
            title: '🔍 Audit Log',
            desc: 'Ghi nhận hành động của admin/service (ai làm gì với resource nào)',
            active: false,
            href: '/admin/audit-log',
          },
          {
            title: '⚡ Sự kiện lỗi hệ thống',
            desc: 'Kafka event xử lý lỗi — retry hoặc resolve failed event',
            active: false,
            href: '/admin/system',
          },
        ].map((item) => (
          <div
            key={item.title}
            className={`rounded-2xl border p-4 text-xs shadow-xs ${
              item.active
                ? 'border-primary/40 bg-primary/10 text-primary font-semibold'
                : 'glass-panel border-white/70 text-muted-foreground'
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
        <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">
          {error}
        </div>
      )}

      {data && !loading && (
        <div className="space-y-6">
          <CurrentStateCard state={data.currentState} totalEvents={data.totalEvents} />

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border/60" />
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Event Stream · {data.totalEvents} sự kiện
            </span>
            <div className="h-px flex-1 bg-border/60" />
          </div>

          <Card className="glass-panel rounded-2xl border-white/70">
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
