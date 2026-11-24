'use client';

import { CheckCircle2, Clock3, FileText, XCircle } from 'lucide-react';
import type { CreatorApplicationAnalyticsDto } from '@/app/actions/instructor/requests';
import type { ResolvedAdminTimeRange } from '@/lib/admin-time';
import { AdminTimeSeriesChart } from './AdminTimeSeriesChart';
import { DashboardMetric, DashboardRetry } from './admin-dashboard-widgets';

export function AdminCreatorProfileOverview({ stats, range, loading, error, onRetry }: {
  stats: CreatorApplicationAnalyticsDto | null; range: ResolvedAdminTimeRange;
  loading: boolean; error: string; onRetry: () => void;
}) {
  const byBucket = new Map<string, Record<string, number>>();
  for (const row of stats?.series ?? []) {
    const values = byBucket.get(row.bucketKey) ?? { pending: 0, approved: 0, rejected: 0 };
    if (row.status in values) values[row.status] += row.count;
    byBucket.set(row.bucketKey, values);
  }
  const metrics = [
    { label: 'Tổng hồ sơ', value: stats?.total, hint: 'Theo ngày gửi trong khoảng đã chọn', icon: <FileText className="size-5" /> },
    { label: 'Chờ xem xét', value: stats?.pending, hint: 'Chưa có quyết định xử lý', icon: <Clock3 className="size-5" /> },
    { label: 'Đã duyệt', value: stats?.approved, hint: 'Hồ sơ hoặc cập nhật đã được xử lý', icon: <CheckCircle2 className="size-5" /> },
    { label: 'Đã từ chối', value: stats?.rejected, hint: 'Đã có quyết định từ chối', icon: <XCircle className="size-5" /> },
  ];
  return <div className="space-y-5">
    <section aria-label="Thống kê hồ sơ theo ngày gửi và trạng thái hiện tại" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => <DashboardMetric key={metric.label} {...metric} loading={loading} error={Boolean(error)} onRetry={onRetry}>
        {stats && stats.total > 0 && metric.value !== undefined && <p className="mt-2 text-xs font-semibold tabular-nums text-primary">{(metric.value / stats.total * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% hồ sơ trong khoảng đã chọn</p>}
      </DashboardMetric>)}
    </section>
    {loading ? <div role="status" aria-label="Đang tải thống kê hồ sơ" className="h-96 animate-pulse rounded-2xl border border-white/80 bg-card/85" /> : stats ? <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm">
      <AdminTimeSeriesChart title="Hồ sơ nhận theo thời gian" description="Theo ngày gửi, phân theo trạng thái hồ sơ hiện tại; không phải số quyết định duyệt trong ngày." buckets={range.buckets} series={[{ key: 'pending', label: 'Chờ xem xét', colorToken: 'primary' }, { key: 'approved', label: 'Đã duyệt', colorToken: 'success' }, { key: 'rejected', label: 'Đã từ chối', colorToken: 'destructive' }]} data={range.buckets.map((bucket) => ({ bucketKey: bucket.key, values: byBucket.get(bucket.key) ?? { pending: 0, approved: 0, rejected: 0 } }))} presentation="area" />
      <p className="mt-2 text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p>
    </div> : <div className="rounded-2xl border border-white/80 bg-card/85 p-5"><DashboardRetry label={error || 'Chưa tải được thống kê hồ sơ.'} onRetry={onRetry} /></div>}
  </div>;
}
