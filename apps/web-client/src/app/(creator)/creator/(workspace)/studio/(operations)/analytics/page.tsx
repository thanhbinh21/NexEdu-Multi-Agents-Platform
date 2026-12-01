'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpen, TrendingUp, Users, Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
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
import { getPayoutAvailabilityHint, isIncludedInNetEarnings, type PayoutCapabilityState } from '@/lib/creator/creator-earnings';
import { formatDateVi, formatVnd } from '@/lib/format';

interface ChartBar {
  label: string;
  value: number;
}

function formatVND(value: number) {
  return formatVnd(value);
}

function formatCompactVND(value: number) {
  return new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(value) + ' đ';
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
  if (earning.payoutStatus === 'PENDING' || earning.payoutStatus === 'APPROVED') {
    return `${earning.payoutStatus === 'PENDING' ? 'Đang giữ' : 'Đã duyệt'} ${formatVND(earning.payoutAllocationAmount ?? earning.netAmount)}`;
  }
  if (earning.payoutStatus === 'PAID' || earning.status === 'WITHDRAWN') return 'Đã chi';
  if (earning.payoutStatus === 'REJECTED') return 'Đã trả về số dư';
  return 'Chưa phân bổ';
}

function SimpleBarChart({ data, maxValue }: { data: ChartBar[]; maxValue: number }) {
  if (data.length === 0 || maxValue === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-border bg-white/40 text-center text-sm font-medium text-muted-foreground">
        Chưa có doanh thu trong 6 tháng gần nhất.
      </div>
    );
  }

  return (
    <div className="flex min-h-56 items-end gap-2 sm:gap-3">
      {data.map((bar) => {
        const heightPct = maxValue > 0 ? Math.max((bar.value / maxValue) * 100, bar.value > 0 ? 8 : 0) : 0;
        const isHighest = bar.value === maxValue && bar.value > 0;
        return (
          <div key={bar.label} role="img" aria-label={`${bar.label}: ${formatVND(bar.value)}`} className="group relative flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex h-44 w-full flex-col items-center justify-end">
              <span className="mb-1 text-center text-[10px] font-semibold tabular-nums text-muted-foreground sm:text-xs">{formatCompactVND(bar.value)}</span>
              <div
                className={`w-full rounded-t-md transition-all ${isHighest ? 'bg-amber-400' : 'bg-primary/70 hover:bg-primary'}`}
                style={{ height: `${heightPct}%`, minHeight: bar.value > 0 ? '4px' : '0', maxHeight: '90%' }}
              />
              <div className="absolute bottom-12 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                {formatVND(bar.value)}
              </div>
            </div>
            <span className="truncate text-[10px] font-semibold text-muted-foreground">{bar.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function InstructorAnalyticsPage() {
  const [summary, setSummary] = useState<InstructorEarningsSummary | null>(null);
  const [earnings, setEarnings] = useState<InstructorEarningDto[] | null>(null);
  const [courses, setCourses] = useState<CourseDto[] | null>(null);
  const [payoutCapability, setPayoutCapability] = useState<PayoutCapabilityState>('CHECKING');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);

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

    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ label: date.toLocaleDateString('vi-VN', { month: 'short', year: '2-digit' }), value: 0 });
    }

    for (const earning of netEarnings) {
      const date = new Date(earning.createdAt);
      const monthDiff = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
      if (monthDiff >= 0 && monthDiff < 6) {
        months[5 - monthDiff].value += earning.netAmount;
      }
    }

    return months;
  }, [netEarnings]);

  const maxValue = useMemo(() => Math.max(...chartData.map((bar) => bar.value), 0), [chartData]);
  const courseNameById = useMemo(() => {
    const names = new Map((courses ?? []).map((course) => [course.id, course.title]));
    for (const earning of earnings ?? []) {
      if (earning.courseId && !names.has(earning.courseId) && earning.courseTitle) names.set(earning.courseId, earning.courseTitle);
    }
    return names;
  }, [courses, earnings]);
  const totalStudents = useMemo(() => (courses ?? []).reduce((sum, course) => sum + (course.enrollmentCount ?? 0), 0), [courses]);
  const topCourses = useMemo(() => {
    const revenueByCourse = new Map<string, { courseId: string; revenue: number; orders: number }>();
    for (const earning of netEarnings) {
      if (!earning.courseId) continue;
      const current = revenueByCourse.get(earning.courseId) || { courseId: earning.courseId, revenue: 0, orders: 0 };
      current.revenue += earning.netAmount;
      current.orders += 1;
      revenueByCourse.set(earning.courseId, current);
    }
    return Array.from(revenueByCourse.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [netEarnings]);

  const availableBalance = summary?.availableBalance ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader
          eyebrow="Analytics"
          title="Tổng quan thu nhập"
          description="Theo dõi doanh số, phí và số tiền bạn có thể rút."
          variant="workspace"
        />
        {!loading && !errorMessage && (
          <Button type="button" variant="outline" size="sm" onClick={() => setReloadVersion((version) => version + 1)}>
            Làm mới số liệu
          </Button>
        )}
      </div>

      {errorMessage && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm font-semibold text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <p>{errorMessage}</p>
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => setReloadVersion((version) => version + 1)}>
            {loading ? 'Đang tải lại...' : 'Tải lại dữ liệu'}
          </Button>
        </div>
      )}

      {summary && summary.refundOrderCount > 0 && (
        <div role="status" className="rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm text-amber-900">
          <p className="font-bold">Có đơn hàng đã hoàn tiền</p>
          <p className="mt-1 text-xs leading-relaxed">
            {summary.refundOrderCount} đơn, tổng số tiền đã hoàn {formatVND(summary.refundGrossAmount)} và thu nhập ròng đã giảm {formatVND(summary.refundNetAmount)}. Hoàn tiền sau khi đã chi: {summary.refundedAfterPayoutCount} đơn, doanh số {formatVND(summary.refundedAfterPayoutGrossAmount)}, thu nhập ròng {formatVND(summary.refundedAfterPayoutNetAmount)}. Tiền đã chi không tự bị trừ và cần được đối soát riêng.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          label="Doanh số"
          value={loading ? '...' : summary ? formatVND(summary.grossSales) : '—'}
          hint="Doanh số từ đơn hàng chưa hoàn tiền, tính theo giá lúc mua."
          icon={<BarChart3 className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Phí nền tảng"
          value={loading ? '...' : summary ? formatVND(summary.platformFees) : '—'}
          hint="Tính theo mức phí đã ghi nhận của từng đơn."
          icon={<TrendingUp className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Thu nhập ròng"
          value={loading ? '...' : summary ? formatVND(summary.totalEarned) : '—'}
          hint="Sau phí, đã loại đơn hoàn tiền; gồm khoản chờ, đã giữ khoản rút và đã chi."
          icon={<TrendingUp className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Khả dụng"
          value={loading ? '...' : summary ? formatVND(summary.availableBalance) : '—'}
          hint={getPayoutAvailabilityHint(payoutCapability, availableBalance)}
          icon={<Wallet className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Lượt ghi danh"
          value={loading ? '...' : courses ? totalStudents.toLocaleString('vi-VN') : '—'}
          hint="Tổng số lượt ghi danh của khóa học"
          icon={<Users className="size-5" />}
          tone="default"
        />
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Doanh thu 6 tháng gần nhất</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {earnings === null
              ? 'Không tải được các khoản thu. Hãy tải lại trang để thử lại.'
              : netEarnings.length > 0
                ? `Dựa trên ${netEarnings.length} khoản thu sau phí, đã loại các đơn hoàn tiền.`
                : earnings.length > 0
                  ? 'Các khoản thu hiện có đều đã hoàn tiền.'
                  : 'Chưa có khoản thu. Khi học viên thanh toán khóa học, dữ liệu sẽ xuất hiện tại đây.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải biểu đồ doanh thu..." />
          ) : earnings === null ? (
            <p role="status" className="flex min-h-44 items-center justify-center text-center text-sm text-muted-foreground">Không tải được biểu đồ doanh thu. Hãy tải lại dữ liệu để thử lại.</p>
          ) : (
            <SimpleBarChart data={chartData} maxValue={maxValue} />
          )}
        </CardContent>
      </Card>

      {summary && (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle role="heading" aria-level={2} className="text-base font-bold text-foreground">Trạng thái doanh thu</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Theo dõi các khoản chờ, đang giữ, đã chuyển và đã hoàn.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 pt-5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Đơn chưa hoàn', value: summary.totalOrders.toLocaleString('vi-VN') },
              { label: 'Chờ ghi nhận', value: formatVND(summary.pendingBalance) },
              { label: 'Đang giữ cho khoản rút', value: formatVND(summary.allocatedBalance) },
              { label: 'Lịch sử đã chi', value: formatVND(summary.withdrawnBalance) },
              { label: 'Doanh số đã hoàn', value: formatVND(summary.refundGrossAmount) },
              { label: 'Thu nhập ròng bị đảo', value: formatVND(summary.refundNetAmount) },
            ].map((item) => (
              <div key={item.label} className="glass-panel min-w-0 rounded-xl border-white/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{item.label}</p>
                <p className="mt-1 break-words text-sm font-bold text-foreground">{item.value}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle role="heading" aria-level={2} className="text-base font-bold text-foreground">Bảng kê theo đơn hàng</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Mỗi dòng cho biết số tiền thanh toán, phí và thu nhập của một đơn hàng.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          {loading ? (
            <LoadingState title="Đang tải bảng kê..." />
          ) : earnings === null ? (
            <p role="status" className="text-sm text-muted-foreground">Không tải được bảng kê. Hãy tải lại trang để thử lại.</p>
          ) : earnings.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              compact
              title="Chưa có khoản thu từ đơn hàng"
              description="Khi có đơn thanh toán được xác nhận, doanh số, phí và thu nhập ròng sẽ xuất hiện tại đây."
            />
          ) : (
            earnings.map((earning) => (
              <article key={earning.id} className="glass-panel grid min-w-0 gap-3 rounded-xl border-white/70 p-4 sm:grid-cols-[minmax(0,1.25fr)_repeat(4,minmax(0,1fr))] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    {earning.courseTitle || (earning.courseId ? courseNameById.get(earning.courseId) || `Khóa học #${earning.courseId.slice(0, 8).toUpperCase()}` : earning.creatorPathId ? `Lộ trình #${earning.creatorPathId.slice(0, 8).toUpperCase()}` : 'Lộ trình Creator')}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateVi(earning.createdAt)} · {earningStatusLabel(earning)}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">Mã đơn #{earning.orderId.slice(0, 8).toUpperCase()}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground">Tổng đơn hàng</p>
                  <p className="mt-1 text-sm font-bold text-foreground">{formatVND(earning.orderAmount ?? earning.grossAmount)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground">Phí nền tảng · {formatFeeRate(earning.platformFeePct)}</p>
                  <p className="mt-1 text-sm font-bold text-foreground">{formatVND(earning.platformFee)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground">Thực nhận</p>
                  <p className={`mt-1 text-sm font-bold ${earning.orderStatus === 'REFUNDED' || earning.status === 'REFUNDED' ? 'text-amber-700' : 'text-emerald-700'}`}>{formatVND(earning.netAmount)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground">Chi trả</p>
                  <p className="mt-1 break-words text-sm font-semibold text-foreground">{payoutAllocationLabel(earning)}</p>
                </div>
              </article>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">Thu nhập theo khóa học</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Xếp theo thu nhập ròng chưa được đánh dấu hoàn tiền.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {loading ? (
              <LoadingState title="Đang tải danh sách khóa học..." />
            ) : earnings === null ? (
              <p role="status" className="text-sm text-muted-foreground">Không tải được các khoản thu. Hãy tải lại trang để thử lại.</p>
            ) : topCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                compact
                title="Chưa có thu nhập ròng theo khóa học"
                description={earnings.length > 0 ? 'Các earning được đánh dấu hoàn tiền không được xếp hạng.' : 'Khi có đơn hàng hoàn tất, earning sẽ xuất hiện tại đây.'}
              />
            ) : (
              topCourses.map((course, index) => (
                <div key={course.courseId} className="glass-panel rounded-xl border-white/70 p-3.5 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">{index + 1}. {courseNameById.get(course.courseId) || `Khóa học #${course.courseId.slice(0, 8).toUpperCase()}`}</p>
                      <p className="mt-1 text-xs font-semibold text-muted-foreground">{course.orders} đơn hàng</p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-emerald-600">{formatVND(course.revenue)}</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-primary" />
            <CardTitle className="text-base font-bold text-foreground">Tín hiệu nội dung</CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">Tóm tắt các khóa học của bạn.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 pt-5 md:grid-cols-3">
          {[
            { label: 'Tổng khóa học', value: courses?.length ?? null },
            { label: 'Đã xuất bản', value: courses?.filter((course) => course.status === 'PUBLISHED').length ?? null },
            { label: 'Bản nháp', value: courses?.filter((course) => (course.status || 'DRAFT') === 'DRAFT').length ?? null },
          ].map((item) => (
            <div key={item.label} className="glass-panel rounded-xl border-white/70 p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{item.label}</p>
              <p className="mt-1 text-xl font-bold text-foreground">{loading ? '...' : item.value === null ? '—' : item.value.toLocaleString('vi-VN')}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
