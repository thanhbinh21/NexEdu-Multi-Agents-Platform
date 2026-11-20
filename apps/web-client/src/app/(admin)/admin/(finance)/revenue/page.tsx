'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DollarSign, Percent, ShoppingCart, TrendingUp } from 'lucide-react';
import { getAdminRevenueAnalyticsAction, type AdminRevenueAnalyticsDto } from '@/app/actions/admin';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart, type AdminTimeSeries } from '@/components/admin/AdminTimeSeriesChart';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { MetricCard } from '@/components/ui/metric-card';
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
  { key: 'platformFeeRevenue', label: 'Phí nền tảng', colorToken: 'primary' },
  { key: 'creatorAccruedRevenue', label: 'Phần ghi nhận Creator', colorToken: 'primary' },
];

function formatVnd(value: number): string {
  return `${value.toLocaleString('vi-VN')} đ`;
}

function RevenueRankingCard({ title, description, items }: RevenueRankingCardProps) {
  const maximumRevenue = Math.max(0, ...items.map((item) => item.grossRevenue));

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border px-5 py-4">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <CardDescription>{description}</CardDescription>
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
                  <p className="break-all font-mono text-xs font-semibold text-foreground">{item.id}</p>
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

export default function AdminRevenuePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsValue = searchParams.toString();
  const filter = useMemo(
    () => parseAdminTimeFilter(new URLSearchParams(searchParamsValue)),
    [searchParamsValue],
  );
  const timeRange = useMemo(() => resolveAdminTimeRange(filter), [filter]);

  const [data, setData] = useState<AdminRevenueAnalyticsDto | null>(null);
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

    void loadRevenue();
    return () => {
      current = false;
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
    grossRevenue: item.grossRevenue,
    completedOrders: item.completedOrders,
  }));
  const topCreators = (data?.topInstructors ?? []).map((item) => ({
    id: item.instructorId,
    grossRevenue: item.grossRevenue,
    completedOrders: item.completedOrders,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tài chính"
        title="Báo cáo doanh thu"
        description="Theo dõi GMV, phí nền tảng và phần ghi nhận của Creator theo thời gian."
        variant="workspace"
        className="py-2 md:py-3"
      />

      <AdminTimeFilter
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
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="GMV"
              value={formatVnd(data?.grossRevenue ?? 0)}
              hint="Từ các đơn đã thanh toán"
              icon={<DollarSign className="size-5" />}
              tone="default"
              loading={loading}
            />
            <MetricCard
              label="Phí nền tảng"
              value={formatVnd(data?.platformFeeRevenue ?? 0)}
              hint="Tính từ các khoản phí đã ghi nhận"
              icon={<Percent className="size-5" />}
              tone="success"
              loading={loading}
            />
            <MetricCard
              label="Phần ghi nhận Creator"
              value={formatVnd(data?.creatorAccruedRevenue ?? 0)}
              hint="Khoản đã ghi nhận, chưa đồng nghĩa đã chi trả"
              icon={<TrendingUp className="size-5" />}
              tone="primary"
              loading={loading}
            />
            <MetricCard
              label="Đơn hoàn tất"
              value={(data?.totalCompletedOrders ?? 0).toLocaleString('vi-VN')}
              hint="Giao dịch trong khoảng đã chọn"
              icon={<ShoppingCart className="size-5" />}
              tone="default"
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
              <AdminTimeSeriesChart
                title={`Xu hướng ${selectedMetricInfo.label.toLocaleLowerCase('vi-VN')}`}
                buckets={chartBuckets}
                series={chartSeries}
                data={chartData}
                kind="line"
                valueFormatter={formatVnd}
              />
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
                  title="Khóa học"
                  description="Xếp theo GMV từ đơn hoàn tất."
                  items={topCourses}
                />
                <RevenueRankingCard
                  title="Creator"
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
