'use client';

import { useEffect, useState } from 'react';
import { DollarSign, Percent, TrendingUp, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { LoadingState } from '@/components/ui/empty-state';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getAdminRevenueAnalyticsAction, type AdminRevenueAnalyticsDto } from '@/app/actions/admin';

function formatVnd(value: number) {
  return `${value.toLocaleString('vi-VN')} đ`;
}

export default function AdminRevenuePage() {
  const [data, setData] = useState<AdminRevenueAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      const result = await getAdminRevenueAnalyticsAction();
      if (result.success && result.data) {
        setData(result.data);
        setError('');
      } else {
        setError(result.message || 'Không thể tải dữ liệu doanh thu.');
      }
      setLoading(false);
    })();
  }, []);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Tài chính"
        title="Báo cáo doanh thu"
        description="Tổng hợp GMV, phí nền tảng, phần thực nhận của Creator và các khóa học tạo doanh thu hàng đầu."
        variant="workspace"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tổng GMV" value={loading ? '...' : formatVnd(data?.grossRevenue ?? 0)} hint="Đơn đã thanh toán" icon={<DollarSign className="size-5" />} tone="default" />
        <MetricCard label="Phí nền tảng" value={loading ? '...' : formatVnd(data?.platformFeeRevenue ?? 0)} hint="Doanh thu nền tảng" icon={<Percent className="size-5" />} tone="success" />
        <MetricCard label="Creator thực nhận" value={loading ? '...' : formatVnd(data?.instructorNetRevenue ?? 0)} hint="Ghi nhận earning" icon={<TrendingUp className="size-5" />} tone="primary" />
        <MetricCard label="Đơn hoàn tất" value={loading ? '...' : String(data?.totalCompletedOrders ?? 0)} hint="Số giao dịch thành công" icon={<Users className="size-5" />} tone="default" />
      </div>

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      {loading ? (
        <LoadingState title="Đang tải dữ liệu phân tích doanh thu..." />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">Khóa học doanh thu cao</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Xếp theo tổng GMV đã hoàn tất thanh toán.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-5">
              {(data?.topCourses ?? []).map((item) => (
                <div key={item.courseId} className="flex items-center justify-between rounded-xl border border-white/70 bg-white/50 p-3.5 shadow-xs">
                  <div>
                    <p className="font-mono text-xs font-bold text-foreground">{item.courseId}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.completedOrders} đơn hàng</p>
                  </div>
                  <p className="text-sm font-bold text-primary">{formatVnd(item.grossRevenue)}</p>
                </div>
              ))}
              {(data?.topCourses?.length ?? 0) === 0 && (
                <div className="rounded-xl border border-dashed border-white/60 bg-white/40 p-8 text-center text-xs text-muted-foreground">
                  Chưa có khóa học phát sinh doanh thu.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">Creator nổi bật</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Xếp theo GMV hoàn tất từ các khóa học.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-5">
              {(data?.topInstructors ?? []).map((item) => (
                <div key={item.instructorId} className="flex items-center justify-between rounded-xl border border-white/70 bg-white/50 p-3.5 shadow-xs">
                  <div>
                    <p className="font-mono text-xs font-bold text-foreground">{item.instructorId}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.completedOrders} đơn hàng</p>
                  </div>
                  <p className="text-sm font-bold text-primary">{formatVnd(item.grossRevenue)}</p>
                </div>
              ))}
              {(data?.topInstructors?.length ?? 0) === 0 && (
                <div className="rounded-xl border border-dashed border-white/60 bg-white/40 p-8 text-center text-xs text-muted-foreground">
                  Chưa có Creator phát sinh doanh thu.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
