'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coins,
  Download,
  Layers,
  LockKeyhole,
  Pencil,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SoftSelect } from '@/components/ui/soft-select';
import { PageHeader } from '@/components/ui/page-header';
import { LoadingState, EmptyState } from '@/components/ui/empty-state';
import {
  getInstructorCoursesAction,
  getInstructorEarningsAction,
  getInstructorEarningsSummaryAction,
  getInstructorPayoutCapabilityAction,
  type CourseDto,
  type InstructorEarningDto,
  type InstructorEarningsSummary,
} from '@/app/actions/instructor';
import {
  getPayoutAvailabilityHint,
  isIncludedInNetEarnings,
  type PayoutCapabilityState,
} from '@/lib/creator/creator-earnings';
import { formatDateVi, formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';

interface ChartBar {
  label: string;
  value: number;
}

function formatVND(value: number) {
  return formatVnd(value);
}

function formatCompactVND(value: number) {
  return (
    new Intl.NumberFormat('vi-VN', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value) + ' đ'
  );
}

function formatFeeRate(value: number) {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value * 100)}%`;
}

function earningStatusLabel(earning: InstructorEarningDto): string {
  if (earning.orderStatus === 'REFUNDED' || earning.status === 'REFUNDED') {
    return earning.status === 'WITHDRAWN' ? 'Đơn đã hoàn sau khoản rút' : 'Đơn đã hoàn';
  }
  if (earning.payoutStatus === 'PAID' || earning.status === 'WITHDRAWN') return 'Đã chuyển tiền';
  if (earning.payoutStatus === 'APPROVED') return 'Đã duyệt rút tiền';
  if (earning.payoutStatus === 'PENDING') return 'Đang xử lý yêu cầu rút';
  if (earning.status === 'AVAILABLE') return 'Thu nhập khả dụng';
  if (earning.status === 'PENDING') return 'Đang chờ ghi nhận';
  return 'Đang cập nhật';
}

function payoutAllocationLabel(earning: InstructorEarningDto): string {
  const allocations = [];
  if (earning.reservedAmount > 0) allocations.push(`Đang giữ ${formatVND(earning.reservedAmount)}`);
  if (earning.withdrawnAmount > 0) allocations.push(`Đã chi ${formatVND(earning.withdrawnAmount)}`);
  if (allocations.length > 0) return allocations.join(' · ');
  if (earning.payoutStatus === 'PENDING' || earning.payoutStatus === 'APPROVED') {
    return `${earning.payoutStatus === 'PENDING' ? 'Đang giữ' : 'Đã duyệt'} ${formatVND(earning.payoutAllocationAmount ?? earning.netAmount)}`;
  }
  if (earning.payoutStatus === 'PAID' || earning.status === 'WITHDRAWN') return 'Đã chi';
  if (earning.payoutStatus === 'REJECTED') return 'Đã trả về số dư';
  return 'Chưa phân bổ';
}

const panelClass = 'glass-panel min-w-0 rounded-2xl border-white/80 bg-white/65 shadow-sm';

function AnalyticsPanel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn(panelClass, className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 px-4 pb-2 pt-3.5">
        <div className="min-w-0">
          <CardTitle role="heading" aria-level={2} className="text-sm font-bold leading-snug">
            {title}
          </CardTitle>
          <CardDescription className="mt-0.5 text-xs leading-relaxed">{description}</CardDescription>
        </div>
        {actions}
      </CardHeader>
      <CardContent className="px-4 pb-3.5 pt-1">{children}</CardContent>
    </Card>
  );
}

function SimpleBarChart({ data, maxValue }: { data: ChartBar[]; maxValue: number }) {
  const ceiling = maxValue > 0 ? Math.ceil((maxValue * 1.2) / 4000) * 4000 : 4000;
  return (
    <div
      role="img"
      aria-label={data.map((bar) => `${bar.label}: ${formatVND(bar.value)}`).join('; ')}
      className="relative mt-2 overflow-x-auto"
      tabIndex={0}
    >
      <div className={cn('flex gap-2', data.length > 6 ? 'min-w-160' : 'min-w-80')}>
        <div
          aria-hidden="true"
          className="flex h-40 w-16 shrink-0 flex-col justify-between text-right text-[10px] tabular-nums text-muted-foreground"
        >
          {[4, 3, 2, 1, 0].map((step) => (
            <span key={step}>{formatCompactVND((ceiling * step) / 4)}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 flex h-40 flex-col justify-between">
            {[0, 1, 2, 3, 4].map((line) => (
              <div
                key={line}
                className="border-t border-dashed border-primary/15 last:border-solid last:border-primary/25"
              />
            ))}
          </div>
          <div className="relative flex gap-2 px-1">
            {data.map((bar) => (
              <div key={bar.label} className="flex min-w-0 flex-1 flex-col items-center">
                <div className="flex h-40 w-full items-end">
                  <div
                    className="relative mx-auto w-full max-w-20 rounded-t-sm bg-gradient-to-t from-primary to-info"
                    style={{
                      height: `${(bar.value / ceiling) * 100}%`,
                      minHeight: bar.value > 0 ? 2 : 0,
                    }}
                  >
                    <span className="absolute inset-x-0 bottom-full mb-1 truncate text-center text-[10px] font-semibold tabular-nums">
                      {formatCompactVND(bar.value)}
                    </span>
                  </div>
                </div>
                <span className="mt-2 text-center text-[10px] text-muted-foreground">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {maxValue === 0 && (
        <p className="mt-2 text-center text-xs text-muted-foreground">Chưa có doanh thu trong khoảng thời gian này.</p>
      )}
    </div>
  );
}

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function InstructorAnalyticsPage() {
  const [summary, setSummary] = useState<InstructorEarningsSummary | null>(null);
  const [earnings, setEarnings] = useState<InstructorEarningDto[] | null>(null);
  const [courses, setCourses] = useState<CourseDto[] | null>(null);
  const [payoutCapability, setPayoutCapability] = useState<PayoutCapabilityState>('CHECKING');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const [monthCount, setMonthCount] = useState(6);
  const [chartMetric, setChartMetric] = useState<'net' | 'gross'>('net');

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setSummary(null);
      setEarnings(null);
      setCourses(null);
      setPayoutCapability('CHECKING');
      setErrorMessage('');
      try {
        const [summaryRes, earningsRes, coursesRes, payoutCapabilityRes] = await Promise.all([
          getInstructorEarningsSummaryAction(),
          getInstructorEarningsAction(),
          getInstructorCoursesAction(),
          getInstructorPayoutCapabilityAction(),
        ]);
        const failures: string[] = [];
        if (summaryRes.success && summaryRes.data) setSummary(summaryRes.data);
        else failures.push('Không thể tải tổng quan thu nhập.');
        if (earningsRes.success && earningsRes.data) setEarnings(earningsRes.data);
        else failures.push('Không thể tải danh sách khoản thu.');
        if (coursesRes.success && coursesRes.data) setCourses(coursesRes.data);
        else failures.push('Không thể tải danh sách khóa học.');
        if (payoutCapabilityRes.success && payoutCapabilityRes.data) {
          setPayoutCapability(payoutCapabilityRes.data.enabled ? 'ENABLED' : 'DISABLED');
        } else {
          setPayoutCapability('UNAVAILABLE');
          failures.push('Không thể kiểm tra trạng thái rút tiền.');
        }
        setErrorMessage(failures.join(' '));
      } catch {
        setSummary(null);
        setEarnings(null);
        setCourses(null);
        setPayoutCapability('UNAVAILABLE');
        setErrorMessage('Không tải được dữ liệu doanh thu. Hãy tải lại trang để thử lại.');
      } finally {
        setLoading(false);
      }
    }
    void loadData();
  }, [reloadVersion]);

  const netEarnings = useMemo(() => (earnings ?? []).filter(isIncludedInNetEarnings), [earnings]);
  const chartData = useMemo(() => {
    const now = new Date();
    const months: ChartBar[] = [];

    for (let i = monthCount - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        label: date.toLocaleDateString('vi-VN', {
          month: 'short',
          year: '2-digit',
        }),
        value: 0,
      });
    }

    for (const earning of netEarnings) {
      const date = new Date(earning.createdAt);
      const monthDiff = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
      if (monthDiff >= 0 && monthDiff < monthCount) {
        months[monthCount - 1 - monthDiff].value += chartMetric === 'net' ? earning.netAmount : earning.grossAmount;
      }
    }

    return months;
  }, [netEarnings, monthCount, chartMetric]);

  const maxValue = useMemo(() => Math.max(...chartData.map((bar) => bar.value), 0), [chartData]);
  const courseNameById = useMemo(() => {
    const names = new Map((courses ?? []).map((course) => [course.id, course.title]));
    for (const earning of earnings ?? []) {
      if (earning.courseId && !names.has(earning.courseId) && earning.courseTitle)
        names.set(earning.courseId, earning.courseTitle);
    }
    return names;
  }, [courses, earnings]);
  const totalStudents = useMemo(
    () => (courses ?? []).reduce((sum, course) => sum + (course.enrollmentCount ?? 0), 0),
    [courses],
  );
  const productTitle = (earning: InstructorEarningDto) =>
    earning.courseTitle ||
    (earning.courseId
      ? courseNameById.get(earning.courseId) || `Khóa học #${earning.courseId.slice(0, 8).toUpperCase()}`
      : earning.creatorPathId
        ? `Lộ trình #${earning.creatorPathId.slice(0, 8).toUpperCase()}`
        : 'Nội dung Creator');
  const topProducts = useMemo(() => {
    const products = new Map<string, { id: string; title: string; revenue: number; isPath: boolean }>();
    for (const earning of netEarnings) {
      const id = earning.creatorPathId
        ? `path:${earning.creatorPathId}`
        : earning.courseId
          ? `course:${earning.courseId}`
          : null;
      if (!id) continue;
      const current = products.get(id) ?? {
        id,
        title:
          earning.courseTitle ||
          (earning.courseId ? courseNameById.get(earning.courseId) : null) ||
          (earning.creatorPathId ? 'Lộ trình Creator' : 'Khóa học'),
        revenue: 0,
        isPath: !!earning.creatorPathId,
      };
      current.revenue += earning.netAmount;
      products.set(id, current);
    }
    return [...products.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [netEarnings, courseNameById]);
  const sortedEarnings = useMemo(
    () => [...(earnings ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [earnings],
  );
  const availableBalance = summary?.availableBalance ?? null;
  const netShare =
    summary && summary.grossSales > 0
      ? Math.min(100, Math.max(0, (summary.totalEarned / summary.grossSales) * 100))
      : 0;
  const statusRows = summary
    ? [
        {
          label: 'Khả dụng',
          value: summary.availableBalance,
          icon: Wallet,
          color: 'bg-primary',
          text: 'text-primary',
        },
        {
          label: 'Lịch sử đã chi',
          value: summary.withdrawnBalance,
          icon: CheckCircle2,
          color: 'bg-success',
          text: 'text-success',
        },
        {
          label: 'Chờ ghi nhận',
          value: summary.pendingBalance,
          icon: Clock3,
          color: 'bg-warning',
          text: 'text-amber-700',
        },
        {
          label: 'Đang giữ',
          value: summary.heldBalance + summary.allocatedBalance,
          icon: LockKeyhole,
          color: 'bg-muted-foreground',
          text: 'text-muted-foreground',
        },
      ]
    : [];
  const statusTotal = statusRows.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  const metricValue = (value: number | undefined, money = true) =>
    loading ? '…' : value === undefined ? '—' : money ? formatVND(value) : value.toLocaleString('vi-VN');

  function exportReport() {
    if (!earnings) return;
    const rows: Array<Array<string | number>> = [
      [
        'Sản phẩm',
        'Mã đơn hàng',
        'Ngày ghi nhận',
        'Doanh số (VND)',
        'Phí nền tảng (VND)',
        'Tỷ lệ phí',
        'Thu nhập ròng (VND)',
        'Trạng thái',
        'Chi trả',
      ],
      ...sortedEarnings.map((earning) => [
        productTitle(earning),
        earning.orderId,
        formatDateVi(earning.createdAt),
        earning.grossAmount,
        earning.platformFee,
        formatFeeRate(earning.platformFeePct),
        earning.netAmount,
        earningStatusLabel(earning),
        payoutAllocationLabel(earning),
      ]),
    ];
    const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nexedu-thu-nhap-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Creator Studio / Analytics"
        title="Tổng quan thu nhập"
        description="Theo dõi doanh thu, thu nhập và hiệu suất kinh doanh của bạn."
        variant="workspace"
        className="py-0 md:py-0"
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Làm mới số liệu"
              title="Làm mới số liệu"
              disabled={loading}
              onClick={() => setReloadVersion((version) => version + 1)}
            >
              <RefreshCw className={cn('size-4', loading && 'animate-spin motion-reduce:animate-none')} />
            </Button>
            <Button type="button" size="sm" disabled={loading || !earnings?.length} onClick={exportReport}>
              <Download className="size-4" />
              Xuất báo cáo
            </Button>
          </>
        }
      />

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-amber-900"
        >
          <p>{errorMessage}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => setReloadVersion((version) => version + 1)}
          >
            Tải lại dữ liệu
          </Button>
        </div>
      )}
      {summary && summary.refundOrderCount > 0 && (
        <div
          role="status"
          className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-amber-900"
        >
          <p className="font-bold">Có {summary.refundOrderCount} đơn hàng đã hoàn tiền</p>
          <p>
            Doanh số đã hoàn: {formatVND(summary.refundGrossAmount)} · Thu nhập ròng đã giảm:{' '}
            {formatVND(summary.refundNetAmount)}. Hoàn sau khi đã chi: {summary.refundedAfterPayoutCount} đơn, doanh số{' '}
            {formatVND(summary.refundedAfterPayoutGrossAmount)}, thu nhập ròng{' '}
            {formatVND(summary.refundedAfterPayoutNetAmount)}. Tiền đã chi giữ trong lịch sử và cần đối soát riêng.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          {
            label: 'Tổng doanh số',
            value: metricValue(summary?.grossSales),
            hint: summary ? `Từ ${summary.totalOrders} đơn chưa hoàn` : 'Tổng doanh số đã ghi nhận',
            icon: BarChart3,
            tint: 'bg-primary/10 text-primary',
            valueClass: '',
          },
          {
            label: 'Phí nền tảng',
            value: metricValue(summary?.platformFees),
            hint: summary?.grossSales
              ? `${formatFeeRate(summary.platformFees / summary.grossSales)} doanh số`
              : 'Theo mức phí của từng đơn',
            icon: Coins,
            tint: 'bg-warning/15 text-amber-700',
            valueClass: '',
          },
          {
            label: 'Thu nhập ròng',
            value: metricValue(summary?.totalEarned),
            hint: 'Sau phí, đã loại đơn hoàn tiền',
            icon: TrendingUp,
            tint: 'bg-success/10 text-success',
            valueClass: 'text-success',
          },
          {
            label: 'Số dư khả dụng',
            value: metricValue(summary?.availableBalance),
            hint: payoutCapability === 'ENABLED' ? 'Xem điều kiện rút tiền bên dưới' : 'Thu nhập được ghi nhận',
            icon: Wallet,
            tint: 'bg-primary/10 text-primary',
            valueClass: 'text-primary',
          },
          {
            label: 'Lượt ghi danh',
            value: metricValue(courses ? totalStudents : undefined, false),
            hint: 'Tổng lượt ghi danh khóa học',
            icon: Users,
            tint: 'bg-info/10 text-info',
            valueClass: '',
          },
        ].map((item) => (
          <Card key={item.label} className={cn(panelClass, 'flex items-start gap-3 p-3.5')}>
            <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', item.tint)}>
              <item.icon className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
              <p className={cn('mt-1 break-words text-lg font-extrabold leading-tight tabular-nums', item.valueClass)}>
                {item.value}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{item.hint}</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <AnalyticsPanel
          title="Xu hướng thu nhập"
          description="Thống kê theo tháng; đã loại các đơn hoàn tiền."
          actions={
            <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
              <div className="relative w-44">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-primary" aria-hidden="true" />
                <SoftSelect
                  aria-label="Khoảng thời gian của biểu đồ"
                  value={String(monthCount)}
                  onValueChange={(value) => setMonthCount(Number(value))}
                  size="sm"
                  className="pl-8"
                  options={[
                    { value: '3', label: '3 tháng gần nhất' },
                    { value: '6', label: '6 tháng gần nhất' },
                    { value: '12', label: '12 tháng gần nhất' },
                  ]}
                />
              </div>
            </div>
          }
        >
          <div className="mb-2 flex justify-end gap-1" role="group" aria-label="Số liệu biểu đồ">
            {(
              [
                { id: 'gross', label: 'Doanh số' },
                { id: 'net', label: 'Thu nhập ròng' },
              ] as const
            ).map((metric) => (
              <Button
                key={metric.id}
                type="button"
                size="sm"
                variant={chartMetric === metric.id ? 'default' : 'outline'}
                aria-pressed={chartMetric === metric.id}
                className="h-7 rounded-full px-3 text-xs"
                onClick={() => setChartMetric(metric.id)}
              >
                {metric.label}
              </Button>
            ))}
          </div>
          {loading ? (
            <LoadingState title="Đang tải biểu đồ..." />
          ) : earnings === null ? (
            <p role="status" className="py-16 text-center text-sm text-muted-foreground">
              Không tải được biểu đồ. Hãy tải lại dữ liệu.
            </p>
          ) : (
            <SimpleBarChart data={chartData} maxValue={maxValue} />
          )}
        </AnalyticsPanel>
        <AnalyticsPanel title="Cơ cấu doanh số" description="Tỷ lệ phân bổ trên tổng doanh số đã ghi nhận.">
          {loading ? (
            <LoadingState title="Đang tải cơ cấu doanh số..." />
          ) : !summary ? (
            <p role="status" className="py-16 text-center text-sm text-muted-foreground">
              Chưa tải được dữ liệu doanh số.
            </p>
          ) : (
            <div className="flex min-h-52 flex-wrap items-center justify-center gap-5 py-2">
              <div
                className="relative size-40 shrink-0"
                role="img"
                aria-label={`Thu nhập ròng ${formatFeeRate(netShare / 100)}, phí nền tảng ${formatVND(summary.platformFees)}`}
              >
                <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
                  <circle cx="60" cy="60" r="46" fill="none" stroke="hsl(var(--primary) / 0.1)" strokeWidth="15" />
                  {summary.grossSales > 0 && (
                    <>
                      <circle cx="60" cy="60" r="46" fill="none" stroke="hsl(var(--warning))" strokeWidth="15" />
                      <circle
                        cx="60"
                        cy="60"
                        r="46"
                        fill="none"
                        stroke="hsl(var(--primary))"
                        strokeWidth="15"
                        pathLength="100"
                        strokeDasharray={`${netShare} ${100 - netShare}`}
                      />
                    </>
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold tabular-nums">
                    {summary.grossSales > 0 ? formatFeeRate(netShare / 100) : '—'}
                  </span>
                  <span className="mt-1 text-xs text-muted-foreground">Thu nhập ròng</span>
                </div>
              </div>
              <div className="flex flex-col gap-5 text-xs">
                {[
                  {
                    label: 'Thu nhập ròng',
                    value: summary.totalEarned,
                    color: 'bg-primary',
                  },
                  {
                    label: 'Phí nền tảng',
                    value: summary.platformFees,
                    color: 'bg-warning',
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-start gap-2">
                    <span className={cn('mt-1 size-2 shrink-0 rounded-full', item.color)} />
                    <div>
                      <p className="font-medium">{item.label}</p>
                      <p className="mt-1 font-bold tabular-nums">
                        {formatVND(item.value)}{' '}
                        <span className="font-normal text-muted-foreground">
                          ({summary.grossSales > 0 ? formatFeeRate(item.value / summary.grossSales) : '0%'})
                        </span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </AnalyticsPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_1fr]">
        <AnalyticsPanel title="Trạng thái thu nhập" description="Phân bổ số dư và lịch sử chi trả hiện tại.">
          {loading ? (
            <LoadingState title="Đang tải số dư..." />
          ) : !summary ? (
            <p className="py-5 text-sm text-muted-foreground">Chưa tải được số dư. Hãy tải lại dữ liệu.</p>
          ) : (
            <div className="flex flex-col gap-2.5 pt-1">
              {statusRows.map((row) => {
                const share = statusTotal > 0 ? (Math.max(0, row.value) / statusTotal) * 100 : 0;
                return (
                  <div
                    key={row.label}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.1fr)_auto_minmax(60px,1.3fr)_42px]"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <row.icon className={cn('size-4 shrink-0', row.text)} aria-hidden="true" />
                      {row.label}
                    </span>
                    <span className="text-xs font-bold tabular-nums">{formatVND(row.value)}</span>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-primary/10"
                      role="progressbar"
                      aria-label={row.label}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(share)}
                      aria-valuetext={formatVND(row.value)}
                    >
                      <div className={cn('h-full rounded-full', row.color)} style={{ width: `${share}%` }} />
                    </div>
                    <span className="text-right text-[10px] tabular-nums text-muted-foreground">
                      {formatFeeRate(share / 100)}
                    </span>
                  </div>
                );
              })}
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Tỷ lệ tính trên tổng các khoản dương được hiển thị.{' '}
                {getPayoutAvailabilityHint(payoutCapability, availableBalance)}
                {summary.heldBalance > 0 || summary.allocatedBalance > 0
                  ? ` Đang giữ: ${formatVND(summary.heldBalance)}; phân bổ cho yêu cầu rút: ${formatVND(summary.allocatedBalance)}.`
                  : ''}
              </p>
            </div>
          )}
        </AnalyticsPanel>
        <AnalyticsPanel title="Hiệu suất nội dung" description="Tổng quan hoạt động khóa học trên nền tảng.">
          <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
            {[
              {
                label: 'Khóa học',
                value: courses?.length,
                icon: BookOpen,
                tone: 'bg-primary/5 text-primary',
              },
              {
                label: 'Đã xuất bản',
                value: courses?.filter((course) => course.status === 'PUBLISHED').length,
                icon: CheckCircle2,
                tone: 'bg-success/5 text-success',
              },
              {
                label: 'Bản nháp',
                value: courses?.filter((course) => (course.status || 'DRAFT') === 'DRAFT').length,
                icon: Pencil,
                tone: 'bg-warning/10 text-amber-700',
              },
              {
                label: 'Ghi danh',
                value: courses ? totalStudents : undefined,
                icon: Users,
                tone: 'bg-info/5 text-info',
              },
            ].map((item) => (
              <div key={item.label} className={cn('rounded-xl p-3', item.tone)}>
                <item.icon className="mb-2 size-5" aria-hidden="true" />
                <p className="text-[11px] font-medium text-foreground">{item.label}</p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-foreground">
                  {metricValue(item.value, false)}
                </p>
              </div>
            ))}
          </div>
          <Link
            href="/creator/studio/contents"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Quản lý nội dung
            <ArrowRight className="size-3" />
          </Link>
        </AnalyticsPanel>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1.8fr_1fr]">
        <AnalyticsPanel
          title="Bảng kê thu nhập theo đơn hàng"
          description="Đối soát doanh số, phí và thu nhập của từng đơn; toàn bộ lịch sử."
          actions={
            <Link
              href="/creator/studio/orders"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Xem đơn hàng
              <ArrowRight className="size-3" />
            </Link>
          }
        >
          {loading ? (
            <LoadingState title="Đang tải bảng kê..." />
          ) : earnings === null ? (
            <p role="status" className="py-6 text-sm text-muted-foreground">
              Không tải được bảng kê. Hãy tải lại dữ liệu.
            </p>
          ) : earnings.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              compact
              title="Chưa có khoản thu từ đơn hàng"
              description="Doanh số, phí và thu nhập sẽ xuất hiện khi có thanh toán được xác nhận."
            />
          ) : (
            <div
              className="max-h-80 overflow-auto rounded-lg border border-primary/10 focus-visible:outline-2 focus-visible:outline-ring"
              tabIndex={0}
              role="region"
              aria-label="Bảng kê thu nhập, cuộn để xem thêm"
            >
              <table className="w-full min-w-165 border-collapse text-left text-[11px]">
                <caption className="sr-only">Bảng kê toàn bộ khoản thu, bao gồm các đơn hoàn tiền</caption>
                <thead className="sticky top-0 z-10 bg-secondary">
                  <tr>
                    {['Sản phẩm', 'Ngày ghi nhận', 'Doanh số', 'Phí nền tảng', 'Thu nhập', 'Trạng thái'].map(
                      (label) => (
                        <th
                          key={label}
                          scope="col"
                          className="whitespace-nowrap px-2.5 py-2 font-semibold text-muted-foreground"
                        >
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sortedEarnings.map((earning) => (
                    <tr key={earning.id} className="border-t border-primary/10 bg-white/35 hover:bg-primary/5">
                      <td className="max-w-52 px-2.5 py-2">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 rounded-lg bg-primary/10 p-1.5 text-primary">
                            {earning.creatorPathId ? (
                              <Layers className="size-3.5" />
                            ) : (
                              <BookOpen className="size-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold" title={productTitle(earning)}>
                              {productTitle(earning)}
                            </p>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              Mã đơn #{earning.orderId.slice(0, 8).toUpperCase()}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums">{formatDateVi(earning.createdAt)}</td>
                      <td className="whitespace-nowrap px-2.5 py-2 font-semibold tabular-nums">
                        {formatVND(earning.grossAmount)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums">
                        {formatVND(earning.platformFee)}
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {formatFeeRate(earning.platformFeePct)}
                        </p>
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-2.5 py-2 font-bold tabular-nums',
                          isIncludedInNetEarnings(earning) ? 'text-success' : 'text-amber-700',
                        )}
                      >
                        {formatVND(earning.netAmount)}
                      </td>
                      <td className="min-w-30 px-2.5 py-2">
                        <p
                          className={cn(
                            'font-semibold',
                            isIncludedInNetEarnings(earning) ? 'text-success' : 'text-amber-700',
                          )}
                        >
                          {earningStatusLabel(earning)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">{payoutAllocationLabel(earning)}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AnalyticsPanel>
        <AnalyticsPanel
          title="Nội dung có thu nhập cao nhất"
          description="Khóa học và lộ trình, xếp theo thu nhập ròng."
        >
          {loading ? (
            <LoadingState title="Đang tải xếp hạng..." />
          ) : earnings === null ? (
            <p role="status" className="py-5 text-sm text-muted-foreground">
              Chưa tải được các khoản thu.
            </p>
          ) : topProducts.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              compact
              title="Chưa có thu nhập để xếp hạng"
              description="Nội dung có đơn thanh toán chưa hoàn tiền sẽ xuất hiện tại đây."
            />
          ) : (
            <div className="flex flex-col gap-3 py-1">
              {topProducts.map((product) => (
                <div key={product.id} className="flex items-start gap-2">
                  <span className="rounded-xl bg-primary/10 p-2 text-primary">
                    {product.isPath ? <Layers className="size-4" /> : <BookOpen className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2 text-[11px]">
                      <p className="truncate font-semibold" title={product.title}>
                        {product.title}
                      </p>
                      <p className="shrink-0 font-bold tabular-nums">{formatVND(product.revenue)}</p>
                    </div>
                    <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-primary/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-info"
                        style={{
                          width: `${topProducts[0].revenue > 0 ? (product.revenue / topProducts[0].revenue) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Link
            href="/creator/studio/learning-analytics"
            className="mt-3 flex items-center justify-end gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Xem hiệu suất nội dung
            <ArrowRight className="size-3" />
          </Link>
        </AnalyticsPanel>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Các chỉ số tổng quan, số dư và bảng kê hiển thị toàn bộ lịch sử. Bộ chọn thời gian chỉ áp dụng cho biểu đồ xu
        hướng.
      </p>
    </div>
  );
}
