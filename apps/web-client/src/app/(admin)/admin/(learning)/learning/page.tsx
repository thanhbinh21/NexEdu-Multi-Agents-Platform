'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  GitBranch,
  GraduationCap,
  RefreshCw,
} from 'lucide-react';
import {
  getAdminLearningSummaryAction,
  type AdminLearningSummaryDto,
} from '@/app/actions/admin/learning';
import {
  getAdminDashboardTrendsAction,
  type AdminDashboardTrendsDto,
} from '@/app/actions/admin/metrics';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart } from '@/components/admin/AdminTimeSeriesChart';
import { AdminDataState, AdminMetricCard } from '@/components/admin/admin-primitives';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DEFAULT_ADMIN_TIME_ZONE,
  getDefaultAdminTimeFilter,
  resolveAdminTimeRange,
  type AdminTimeFilterValue,
} from '@/lib/admin-time';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short',
});

export default function AdminLearningOverviewPage() {
  const [timeFilter, setTimeFilter] = useState<AdminTimeFilterValue>(() => getDefaultAdminTimeFilter());
  const [summary, setSummary] = useState<AdminLearningSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trends, setTrends] = useState<AdminDashboardTrendsDto | null>(null);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [trendsError, setTrendsError] = useState<string | null>(null);

  const timeRange = useMemo(
    () => resolveAdminTimeRange(timeFilter),
    [timeFilter],
  );

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminLearningSummaryAction({ from: timeRange.from, to: timeRange.to });
      if (res.success && res.data) setSummary(res.data);
      else setError(res.message || 'Chưa thể tải tổng quan hoạt động học tập.');
    } catch {
      setError('Chưa thể tải tổng quan hoạt động học tập.');
    } finally {
      setLoading(false);
    }
  }, [timeRange.from, timeRange.to]);

  const loadTrends = useCallback(async () => {
    setTrendsLoading(true);
    setTrendsError(null);
    try {
      const res = await getAdminDashboardTrendsAction({
        from: timeRange.from,
        to: timeRange.to,
        interval: timeRange.interval === 'month' ? 'week' : 'day',
      });
      if (res.success && res.data) setTrends(res.data);
      else setTrendsError('Chưa thể tải biểu đồ xu hướng học tập.');
    } catch {
      setTrendsError('Chưa thể tải biểu đồ xu hướng học tập.');
    } finally {
      setTrendsLoading(false);
    }
  }, [timeRange.from, timeRange.interval, timeRange.to]);

  useEffect(() => {
    void loadSummary();
    void loadTrends();
  }, [loadSummary, loadTrends]);

  const passRate =
    summary && summary.totalAssessmentAttempts > 0
      ? Math.round((summary.passedAssessmentAttempts / summary.totalAssessmentAttempts) * 100)
      : null;

  const chartData = useMemo(
    () =>
      (trends?.series ?? []).map((point) => ({
        bucketKey: point.bucketKey,
        values: {
          enrollments: point.enrollments,
          activeAccounts: point.activeAccounts,
        },
      })),
    [trends],
  );

  return (
    <div className="space-y-6 pb-4">
      <AdminPageHeader
        eyebrow="Học tập & Chứng chỉ"
        title="Hoạt động học tập"
        description="Theo dõi ghi danh, hoàn thành khóa học, chứng chỉ, My Roadmap cá nhân và đánh giá học thuật từ dữ liệu owner."
        meta={
          summary ? (
            <span>
              Cập nhật lúc {ICT_DATE_TIME.format(new Date(summary.capturedAt))} (UTC+7)
            </span>
          ) : undefined
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void loadSummary();
              void loadTrends();
            }}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Làm mới
          </Button>
        }
      />

      <AdminTimeFilter
        compact
        value={timeFilter}
        onApply={setTimeFilter}
        onReset={() => setTimeFilter(getDefaultAdminTimeFilter())}
        disabled={loading}
      />

      <AdminDataState
        loading={loading && !summary}
        error={error && !summary ? error : null}
        onRetry={() => void loadSummary()}
        skeletonRows={3}
      >
        <section aria-label="Chỉ số học tập tổng quan" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <AdminMetricCard
            label="Người học duy nhất (trong kỳ)"
            value={summary?.uniqueActiveLearners}
            hint="Đếm theo tài khoản ghi danh duy nhất trong khoảng lọc"
            icon={<GraduationCap className="size-4" />}
            loading={loading}
          />
          <AdminMetricCard
            label="Ghi danh đang hiệu lực"
            value={summary?.activeEnrollments}
            hint={
              summary
                ? `Trên ${summary.totalEnrollments.toLocaleString('vi-VN')} tổng lượt (${summary.revokedEnrollments.toLocaleString('vi-VN')} đã thu hồi)`
                : undefined
            }
            href="/admin/learning/enrollments"
            icon={<GraduationCap className="size-4" />}
            loading={loading}
          />
          <AdminMetricCard
            label="Hoàn thành khóa học"
            value={summary?.completedCourses}
            hint="Quyết định hoàn thành chính thức từ Learning owner"
            href="/admin/learning/enrollments?tab=certificates"
            icon={<CheckCircle2 className="size-4" />}
            loading={loading}
          />
          <AdminMetricCard
            label="Chứng chỉ đã cấp"
            value={summary?.issuedCertificates}
            hint={
              summary
                ? `${summary.revokedCertificates.toLocaleString('vi-VN')} chứng chỉ đã thu hồi`
                : undefined
            }
            href="/admin/learning/enrollments?tab=certificates"
            icon={<Award className="size-4" />}
            loading={loading}
          />
          <AdminMetricCard
            label="My Roadmap hoạt động"
            value={summary?.activePersonalRoadmaps}
            hint={
              summary
                ? `${summary.archivedPersonalRoadmaps.toLocaleString('vi-VN')} đã lưu trữ · chỉ đọc`
                : undefined
            }
            href="/admin/learning/enrollments?tab=roadmaps"
            icon={<GitBranch className="size-4" />}
            loading={loading}
          />
          <AdminMetricCard
            label="Đánh giá (Assessment)"
            value={summary?.totalAssessmentAttempts}
            delta={passRate !== null ? `${passRate}% đạt` : undefined}
            hint={
              summary
                ? `${summary.passedAssessmentAttempts.toLocaleString('vi-VN')} lượt đạt chuẩn`
                : undefined
            }
            href="/admin/learning/enrollments?tab=assessments"
            icon={<ClipboardCheck className="size-4" />}
            loading={loading}
          />
          <AdminMetricCard
            label="Tự đánh dấu Roadmap"
            value={summary?.roadmapItemProgressCount}
            hint="Tự báo cáo của người học · tách biệt đánh giá/mastery"
            href="/admin/learning/enrollments?tab=roadmaps"
            icon={<BookOpenCheck className="size-4" />}
            loading={loading}
          />
        </section>
      </AdminDataState>

      <AdminDataState
        loading={trendsLoading && !trends}
        error={trendsError}
        onRetry={() => void loadTrends()}
        skeletonRows={4}
      >
        {trends && (
          <AdminTimeSeriesChart
            title="Xu hướng ghi danh và người học hoạt động (Tháng hiện tại)"
            description="Đếm theo tài khoản duy nhất mỗi ngày (giờ Việt Nam UTC+7), không cộng dồn qua ngày."
            buckets={timeRange.buckets}
            series={[
              { key: 'enrollments', label: 'Lượt ghi danh mới', colorToken: 'primary' },
              { key: 'activeAccounts', label: 'Tài khoản hoạt động', colorToken: 'success' },
            ]}
            data={chartData}
            asOf={ICT_DATE_TIME.format(new Date(trends.capturedAt))}
            presentation="area"
          />
        )}
      </AdminDataState>

      <section aria-label="Lối tắt nghiệp vụ học tập" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: 'Ghi danh & Tiến độ',
            description: 'Tra cứu enrollment, phiên bản khóa học đã ghim và trạng thái quyền học.',
            href: '/admin/learning/enrollments',
            icon: GraduationCap,
          },
          {
            title: 'My Roadmap (Chỉ đọc)',
            description: 'Theo dõi lộ trình cá nhân hóa và liên kết canonical roadmap.',
            href: '/admin/learning/enrollments?tab=roadmaps',
            icon: GitBranch,
          },
          {
            title: 'Sổ đăng ký chứng chỉ',
            description: 'Tra cứu mã chứng chỉ đã cấp, người nhận và trạng thái xác thực.',
            href: '/admin/learning/enrollments?tab=certificates',
            icon: Award,
          },
          {
            title: 'Tài sản Media',
            description: 'Kiểm tra metadata video, tài liệu, phân lớp bảo mật và trạng thái xử lý.',
            href: '/admin/learning/assets',
            icon: FolderKanban,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.href} href={card.href} className="group block">
              <Card className="flex h-full flex-col rounded-2xl border-white/80 bg-card/85 p-4 shadow-xs transition-colors hover:bg-primary/[0.04]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-sm font-bold text-foreground">{card.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{card.description}</p>
              </Card>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
