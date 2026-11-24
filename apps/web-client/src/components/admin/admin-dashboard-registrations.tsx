'use client';

import { useCallback, useMemo, useState } from 'react';
import { getAdminDashboardTrendsAction } from '@/app/actions/admin/metrics';
import { Button } from '@/components/ui/button';
import { createAdminTimeQuickFilter, resolveAdminTimeRange, type AdminTimeFilterValue } from '@/lib/admin-time';
import { adminDashboardWeekBuckets } from '@/lib/admin-dashboard-week-buckets';
import { AdminTimeSeriesChart } from './AdminTimeSeriesChart';
import { DashboardRetry } from './admin-dashboard-widgets';
import { dashboardData, useDashboardResource } from './use-admin-dashboard';

type RegistrationPeriod = '7' | '30' | 'quarter';

function registrationRange(period: RegistrationPeriod): AdminTimeFilterValue {
  const week = createAdminTimeQuickFilter('last7Days');
  if (period === '7') return week;
  const [year, month, day] = week.endDate.split('-').map(Number);
  const start = period === '30'
    ? new Date(Date.UTC(year, month - 1, day - 29)).toISOString().slice(0, 10)
    : `${year}-${String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
  return { preset: 'custom', startDate: start, endDate: week.endDate };
}

const SERIES = [
  { key: 'enrollments', label: 'Lượt ghi danh', colorToken: 'primary' },
  { key: 'activeAccounts', label: 'Tài khoản hoạt động', colorToken: 'success' },
] as const;

export function AdminDashboardRegistrations() {
  const [selection, setSelection] = useState(() => ({ period: '30' as RegistrationPeriod, filter: registrationRange('30') }));
  const range = resolveAdminTimeRange(selection.filter);
  const rangeKey = `${range.from}/${range.to}/week`;
  const buckets = useMemo(() => adminDashboardWeekBuckets(range.from, range.to), [range.from, range.to]);
  const load = useCallback(async () => {
    const response = dashboardData(await getAdminDashboardTrendsAction({ from: range.from, to: range.to, interval: 'week' }));
    if (response.interval !== 'week') throw new Error('Weekly dashboard trends unavailable');
    return { rangeKey, rows: response.series };
  }, [range.from, range.to, rangeKey]);
  const resource = useDashboardResource(load);
  const pending = resource.loading || (!resource.error && resource.data?.rangeKey !== rangeKey);
  const rows = resource.data?.rangeKey === rangeKey ? resource.data.rows : [];
  const labelDate = (value: string) => value.split('-').reverse().join('/');

  return (
    <section aria-label="Hoạt động học tập và ghi danh" aria-busy={pending} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">Khoảng thời gian của biểu đồ</p>
        <div role="group" aria-label="Chọn thời gian biểu đồ hoạt động học tập và ghi danh" className="inline-flex rounded-xl border border-white/80 bg-card/70 p-1">
          {([{ period: '7', label: '7 ngày' }, { period: '30', label: '30 ngày' }, { period: 'quarter', label: 'Quý này' }] as const).map((option) => (
            <Button key={option.period} type="button" size="sm" variant={selection.period === option.period ? 'default' : 'ghost'} aria-pressed={selection.period === option.period} onClick={() => setSelection({ period: option.period, filter: registrationRange(option.period) })} className="h-9 px-3">{option.label}</Button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{labelDate(selection.filter.startDate)} – {labelDate(selection.filter.endDate)} · Giờ Việt Nam (UTC+7). Chỉ áp dụng cho biểu đồ này.</p>
      {pending ? (
        <div className="h-80 animate-pulse rounded-2xl border border-white/80 bg-card/70" role="status"><span className="sr-only">Đang tải hoạt động học tập và ghi danh</span></div>
      ) : resource.error ? (
        <div className="flex min-h-80 items-center justify-center rounded-2xl border border-white/80 bg-card/85 p-5"><DashboardRetry label="Chưa tải được biểu đồ hoạt động học tập và ghi danh." onRetry={() => void resource.reload()} /></div>
      ) : (
        <>
          <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm md:[&_svg]:min-w-0">
            <AdminTimeSeriesChart title="Hoạt động học tập & Ghi danh" description="Lượt ghi danh khóa học mới và tài khoản có hoạt động học tập được ghi nhận theo tuần." buckets={buckets} series={SERIES} data={rows.map((row) => ({ bucketKey: row.bucketKey, values: { enrollments: row.enrollments, activeAccounts: row.activeAccounts } }))} kind="line" presentation="area" />
          </div>
          <p className="text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p>
          <p className="text-xs leading-relaxed text-muted-foreground">Tuần từ Thứ Hai đến Chủ nhật; tuần đầu/cuối chỉ tính phần trong khoảng đã chọn, được đánh dấu *.</p>
          <p className="text-xs leading-relaxed text-muted-foreground">Mỗi tài khoản có hoạt động học tập được đếm một lần trong mỗi tuần, dù hoạt động nhiều ngày; tài khoản có thể xuất hiện ở nhiều tuần. Đây không phải số tài khoản đang trực tuyến hoặc có trạng thái hoạt động.</p>
          {rows.every((row) => row.enrollments + row.activeAccounts === 0) && <p className="text-xs text-muted-foreground">Chưa có lượt ghi danh mới hoặc hoạt động học tập được ghi nhận trong khoảng thời gian này.</p>}
        </>
      )}
    </section>
  );
}
