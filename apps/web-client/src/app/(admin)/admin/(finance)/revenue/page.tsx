'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, DollarSign, Percent, ShoppingCart, TrendingUp } from 'lucide-react';
import { getAdminRevenueAnalyticsAction, type AdminRevenueAnalyticsDto } from '@/app/actions/admin';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart, type AdminTimeSeries } from '@/components/admin/AdminTimeSeriesChart';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { AdminFinanceLoading, AdminFinanceMetric } from '@/components/admin/admin-finance-widgets';
import { scheduleTask } from '@/lib/schedule-task';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import {
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
  type AdminTimeFilterValue,
} from '@/lib/admin-time';

type RevenueMetricKey = 'grossRevenue' | 'platformFeeRevenue' | 'creatorAccruedRevenue';

interface RevenueRankingItem {
  id: string;
  label: string;
  grossRevenue: number;
  completedOrders: number;
}

interface RevenueRankingCardProps {
  title: string;
  description: string;
  items: RevenueRankingItem[];
}

const REVENUE_METRICS: Array<{
  key: RevenueMetricKey;
  label: string;
  colorToken: AdminTimeSeries['colorToken'];
}> = [
  { key: 'grossRevenue', label: 'GMV', colorToken: 'primary' },
  { key: 'platformFeeRevenue', label: 'Phí nền tảng', colorToken: 'info' },
  { key: 'creatorAccruedRevenue', label: 'Phần ghi nhận Creator', colorToken: 'success' },
];

function formatVnd(value: number): string {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} đ`;
}

function RevenueRankingCard({ title, description, items }: RevenueRankingCardProps) {
  const maximumRevenue = Math.max(0, ...items.map((item) => item.grossRevenue));

  return (
    <Card className="min-w-0 overflow-hidden rounded-2xl border-white/80 bg-card/85 shadow-sm">
      <CardHeader className="border-b border-border/60 px-5 py-4">
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        <CardDescription className="text-xs leading-relaxed">{description}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {items.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Chưa có giao dịch trong khoảng thời gian này.
          </p>
        ) : (
          <ol className="divide-y divide-border px-5">
            {items.map((item, index) => (
              <li key={item.id} className="flex min-w-0 items-center gap-3 py-3.5">
                <span className="w-5 shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground" title={item.id}>{item.label}</p>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="text-xs text-muted-foreground">
                      {item.completedOrders.toLocaleString('vi-VN')} đơn hoàn tất
                    </p>
                    <p className="max-w-[45%] text-right text-sm font-semibold tabular-nums text-foreground [overflow-wrap:anywhere]">
                      {formatVnd(item.grossRevenue)}
                    </p>
                  </div>
                  <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted/60">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${maximumRevenue > 0 ? (item.grossRevenue / maximumRevenue) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

type AdminRevenueAnalyticsWithIntegrityDto = AdminRevenueAnalyticsDto & {
  integrityWarning?: boolean;
  anomalousEarningsCount?: number;
};

function AdminRevenueContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsValue = searchParams.toString();
  const filter = useMemo(
    () => parseAdminTimeFilter(new URLSearchParams(searchParamsValue)),
    [searchParamsValue],
  );
  const timeRange = useMemo(() => resolveAdminTimeRange(filter), [filter]);

  const [data, setData] = useState<AdminRevenueAnalyticsWithIntegrityDto | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<RevenueMetricKey>('grossRevenue');
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const updateFilter = useCallback((value: AdminTimeFilterValue) => {
    const query = serializeAdminTimeFilter(value, searchParamsValue).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParamsValue]);

  useEffect(() => {
    let current = true;

    async function loadRevenue() {
      setLoading(true);
      setHasError(false);
      setData(null);

      try {
        const result = await getAdminRevenueAnalyticsAction({
          from: timeRange.from,
          to: timeRange.to,
          interval: timeRange.interval,
          toExclusive: true,
        });

        if (!current) return;
        if (result.success && result.data && Array.isArray(result.data.series)) {
          setData(result.data);
        } else {
          setHasError(true);
        }
      } catch {
        if (current) setHasError(true);
      } finally {
        if (current) setLoading(false);
      }
    }

    const cancel = scheduleTask(() => void loadRevenue());
    return () => {
      current = false;
      cancel();
    };
  }, [retryCount, timeRange.from, timeRange.interval, timeRange.to]);

  const selectedMetricInfo = REVENUE_METRICS.find((metric) => metric.key === selectedMetric)!;
  const chartSeries: AdminTimeSeries[] = [{
    key: selectedMetric,
    label: selectedMetricInfo.label,
    colorToken: selectedMetricInfo.colorToken,
  }];
  const revenueByBucket = new Map((data?.series ?? []).map((point) => [point.bucketKey, point]));
  const chartData = timeRange.buckets.map((bucket) => ({
    bucketKey: bucket.key,
    values: { [selectedMetric]: revenueByBucket.get(bucket.key)?.[selectedMetric] ?? 0 },
  }));
  const chartBuckets = data?.totalCompletedOrders ? timeRange.buckets : [];

  const topCourses = (data?.topCourses ?? []).map((item) => ({
    id: item.courseId,
    label: item.courseTitle || `Khóa học #${item.courseId.slice(0, 8)}`,
    grossRevenue: item.grossRevenue,
    completedOrders: item.completedOrders,
  }));
  const topCreators = (data?.topInstructors ?? []).map((item) => ({
    id: item.instructorId,
    label: item.instructorName || `Creator #${item.instructorId.slice(0, 8)}`,
    grossRevenue: item.grossRevenue,
    completedOrders: item.completedOrders,
  }));

  return (
    <div className="min-w-0 space-y-5 pb-2">
      <PageHeader
        title="Báo cáo doanh thu"
        description="Theo dõi GMV, phí nền tảng và phần ghi nhận của Creator theo thời gian."
        variant="workspace"
        className="py-2 md:py-2 [&_h1]:text-2xl [&_p]:text-sm"
      />

      <AdminTimeFilter compact
        value={filter}
        onApply={updateFilter}
        onReset={() => updateFilter(getDefaultAdminTimeFilter())}
        disabled={loading}
      />

      {hasError ? (
        <ErrorState
          title="Chưa thể tải báo cáo doanh thu"
          description="Hãy thử tải lại. Nếu tình trạng tiếp diễn, vui lòng quay lại sau."
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      ) : (
        <>
          {data?.integrityWarning && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-bold">Phát hiện dữ liệu thu nhập bất thường hoặc thiếu khớp nối</p>
                  <p className="leading-relaxed text-amber-900">
                    Tổng GMV trong kỳ không khớp với tổng phí nền tảng và phần ghi nhận Creator
                    {typeof data.anomalousEarningsCount === 'number' && data.anomalousEarningsCount > 0
                      ? ` (${data.anomalousEarningsCount.toLocaleString('vi-VN')} đơn hoàn tất thiếu hoặc lệch bản ghi doanh thu).`
                      : '.'}{' '}
                    Vui lòng kiểm tra và xử lý tại mục Đối soát tài chính.
                  </p>
                </div>
              </div>
              <Link href="/admin/reconciliation">
                <Button type="button" size="sm" variant="outline" className="border-amber-400 bg-white text-amber-950 hover:bg-amber-100">
                  Mở đối soát tài chính
                </Button>
              </Link>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <AdminFinanceMetric
              label="GMV"
              value={data ? formatVnd(data.grossRevenue) : undefined}
              hint="Đơn hoàn tất, theo ngày thanh toán"
              icon={<DollarSign className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Phí nền tảng"
              value={data ? formatVnd(data.platformFeeRevenue) : undefined}
              hint="Phí ghi nhận thực tế của các đơn hoàn tất"
              icon={<Percent className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Phần ghi nhận Creator"
              value={data ? formatVnd(data.creatorAccruedRevenue) : undefined}
              hint="Khoản đã ghi nhận, chưa đồng nghĩa đã chi trả"
              icon={<TrendingUp className="size-5" />}
              loading={loading}
            />
            <AdminFinanceMetric
              label="Đơn hoàn tất"
              value={data?.totalCompletedOrders}
              hint="Đơn hoàn tất có ngày thanh toán trong kỳ"
              icon={<ShoppingCart className="size-5" />}
              loading={loading}
            />
          </div>

          <section aria-labelledby="revenue-chart-heading" className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader
                id="revenue-chart-heading"
                title="Xu hướng doanh thu"
                description="Chọn một chỉ số để xem biến động trong khoảng thời gian đã chọn."
                className="pb-0"
              />
              <div className="flex flex-wrap gap-2" role="group" aria-label="Chỉ số biểu đồ">
                {REVENUE_METRICS.map((metric) => (
                  <Button
                    key={metric.key}
                    type="button"
                    size="sm"
                    variant={selectedMetric === metric.key ? 'default' : 'outline'}
                    aria-pressed={selectedMetric === metric.key}
                    onClick={() => setSelectedMetric(metric.key)}
                  >
                    {metric.label}
                  </Button>
                ))}
              </div>
            </div>

            {loading ? (
              <LoadingState compact title="Đang tải biểu đồ doanh thu..." />
            ) : (
              <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm">
              <AdminTimeSeriesChart
                title={`Xu hướng ${selectedMetricInfo.label.toLocaleLowerCase('vi-VN')}`}
                buckets={chartBuckets}
                series={chartSeries}
                data={chartData}
                kind="line"
                presentation="area"
                description="Theo ngày thanh toán của đơn hoàn tất; phí và phần Creator lấy từ khoản ghi nhận thực tế."
                valueFormatter={formatVnd}
                axisValueFormatter={(value) => new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(value) + ' đ'}
              />
              <p className="mt-2 text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p>
              </div>
            )}
          </section>

          <section aria-label="Xếp hạng theo GMV" className="space-y-3">
            <SectionHeader
              title="Xếp hạng theo GMV"
              description="Các khóa học và Creator có GMV cao nhất trong khoảng thời gian đã chọn."
            />
            {loading ? (
              <LoadingState compact title="Đang tải bảng xếp hạng..." />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <RevenueRankingCard
                  title="Khóa học theo GMV"
                  description="GMV đơn khóa học hoàn tất; không gồm lộ trình Creator."
                  items={topCourses}
                />
                <RevenueRankingCard
                  title="Creator theo GMV"
                  description="Xếp theo GMV từ đơn hoàn tất."
                  items={topCreators}
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default function AdminRevenuePage() {
  return (
    <Suspense fallback={<AdminFinanceLoading label="Đang tải báo cáo doanh thu..." />}>
      <AdminRevenueContent />
    </Suspense>
  );
}
