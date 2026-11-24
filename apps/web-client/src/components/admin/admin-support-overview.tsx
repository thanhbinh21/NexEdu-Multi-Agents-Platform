'use client';

import { CheckCircle2, Headphones, Inbox, MessagesSquare } from 'lucide-react';
import type { SupportTicketAnalyticsDto } from '@/app/actions/support/support';
import type { AdminTimeBucket } from '@/lib/admin-time';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { AdminTimeSeriesChart, type AdminTimeSeriesDataPoint } from './AdminTimeSeriesChart';
import { DashboardMetric, DashboardRetry } from './admin-dashboard-widgets';

const SERIES = [
  { key: 'OPEN', label: 'Mới', colorToken: 'primary' },
  { key: 'IN_PROGRESS', label: 'Đang xử lý', colorToken: 'info' },
  { key: 'CLOSED', label: 'Đã đóng', colorToken: 'success' },
] as const;

export function AdminSupportOverview({ analytics, buckets, chartData, loading, error, onRetry }: {
  analytics: SupportTicketAnalyticsDto | null; buckets: readonly AdminTimeBucket[];
  chartData: readonly AdminTimeSeriesDataPoint[]; loading: boolean; error: string; onRetry: () => void;
}) {
  const metrics = [
    { label: 'Tổng yêu cầu', value: analytics?.summary.total, hint: 'Tất cả kết quả phù hợp với bộ lọc', icon: <Headphones className="size-5" /> },
    { label: 'Yêu cầu mới', value: analytics?.summary.byStatus.OPEN, hint: 'Trạng thái hiện tại: mới', icon: <Inbox className="size-5" /> },
    { label: 'Đang xử lý', value: analytics?.summary.byStatus.IN_PROGRESS, hint: 'Trạng thái hiện tại: đang xử lý', icon: <MessagesSquare className="size-5" /> },
    { label: 'Đã đóng', value: analytics?.summary.byStatus.CLOSED, hint: 'Trạng thái hiện tại: đã đóng', icon: <CheckCircle2 className="size-5" /> },
  ];
  return <section aria-label="Thống kê toàn bộ yêu cầu theo bộ lọc" className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((metric) => <DashboardMetric key={metric.label} {...metric} loading={loading} error={Boolean(error)} onRetry={onRetry} />)}</div>
    {loading ? <div role="status" aria-label="Đang tải thống kê hỗ trợ" className="h-96 animate-pulse rounded-2xl border border-white/80 bg-card/85" /> : analytics ? <>
      {analytics.summary.total > 0 ? <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm"><AdminTimeSeriesChart title="Yêu cầu hỗ trợ theo thời gian" description="Theo ngày tạo yêu cầu, phân theo trạng thái hiện tại; không phải số yêu cầu được đóng trong ngày." buckets={buckets} series={SERIES} data={chartData} presentation="area" /><p className="mt-2 text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p></div> : <Card className="rounded-2xl border-white/80 bg-card/85 shadow-sm"><CardContent className="p-5"><EmptyState icon={Headphones} title="Chưa có yêu cầu phù hợp" description="Không có yêu cầu hỗ trợ trong khoảng thời gian và bộ lọc đã chọn." /></CardContent></Card>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/80 bg-card/65 px-4 py-3 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Theo nhóm vấn đề</span>{([{ key: 'PAYMENT', label: 'Thanh toán' }, { key: 'COURSE', label: 'Khóa học' }, { key: 'ACCOUNT', label: 'Tài khoản' }, { key: 'SYSTEM', label: 'Hệ thống' }, { key: 'OTHER', label: 'Khác' }] as const).map((category) => <span key={category.key}>{category.label} <span className="font-semibold tabular-nums text-foreground">{analytics.summary.byCategory[category.key].toLocaleString('vi-VN')}</span></span>)}</div>
    </> : <div className="rounded-2xl border border-white/80 bg-card/85 p-5"><DashboardRetry label={error || 'Chưa tải được thống kê hỗ trợ.'} onRetry={onRetry} /></div>}
  </section>;
}
