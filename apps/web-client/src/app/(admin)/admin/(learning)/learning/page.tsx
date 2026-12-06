'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  GitBranch,
  GraduationCap,
  Map as MapIcon,
  MessageSquarePlus,
  RefreshCw,
  Users,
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
  type AdminTimeInterval,
} from '@/lib/admin-time';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatFilterPeriodLabel(filter: AdminTimeFilterValue): string {
  if (filter.preset === 'day') {
    const [y, m, d] = filter.startDate.split('-');
    return `Ngày ${d}/${m}/${y}`;
  }
  if (filter.preset === 'month') {
    const [y, m] = filter.startDate.split('-');
    return `Tháng ${m}/${y}`;
  }
  if (filter.preset === 'year') {
    return `Năm ${filter.startDate.slice(0, 4)}`;
  }
  const [sy, sm, sd] = filter.startDate.split('-');
  const [ey, em, ed] = filter.endDate.split('-');
  return `${sd}/${sm}/${sy} – ${ed}/${em}/${ey}`;
}

function intervalUnitLabel(interval: AdminTimeInterval): string {
  if (interval === 'hour') return 'mỗi giờ';
  if (interval === 'month') return 'mỗi tháng';
  return 'mỗi ngày';
}

export default function AdminLearningOverviewPage() {
  const [timeFilter, setTimeFilter] = useState<AdminTimeFilterValue>(() => getDefaultAdminTimeFilter());
  const [summary, setSummary] = useState<AdminLearningSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trends, setTrends] = useState<AdminDashboardTrendsDto | null>(null);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [trendsError, setTrendsError] = useState<string | null>(null);

  const summarySeqRef = useRef(0);
  const trendsSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const timeRange = useMemo(() => resolveAdminTimeRange(timeFilter), [timeFilter]);

  const loadSummary = useCallback(async () => {
    const seq = ++summarySeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminLearningSummaryAction({ from: timeRange.from, to: timeRange.to });
      if (!mountedRef.current || seq !== summarySeqRef.current) return;
      if (res.success && res.data) {
        setSummary(res.data);
      } else {
        setError(res.message || 'Chưa thể tải tổng quan hoạt động học tập.');
      }
    } catch {
      if (!mountedRef.current || seq !== summarySeqRef.current) return;
      setError('Chưa thể tải tổng quan hoạt động học tập.');
    } finally {
      if (mountedRef.current && seq === summarySeqRef.current) {
        setLoading(false);
      }
    }
  }, [timeRange.from, timeRange.to]);

  const loadTrends = useCallback(async () => {
    const seq = ++trendsSeqRef.current;
    setTrendsLoading(true);
    setTrendsError(null);
    try {
      const res = await getAdminDashboardTrendsAction({
        from: timeRange.from,
        to: timeRange.to,
        interval: timeRange.interval,
      });
      if (!mountedRef.current || seq !== trendsSeqRef.current) return;
      if (res.success && res.data) {
        setTrends(res.data);
      } else {
        setTrendsError(res.message || 'Chưa thể tải biểu đồ xu hướng học tập.');
      }
    } catch {
      if (!mountedRef.current || seq !== trendsSeqRef.current) return;
      setTrendsError('Chưa thể tải biểu đồ xu hướng học tập.');
    } finally {
      if (mountedRef.current && seq === trendsSeqRef.current) {
        setTrendsLoading(false);
      }
    }
  }, [timeRange.from, timeRange.interval, timeRange.to]);

  useEffect(() => {
    void loadSummary();
    void loadTrends();
  }, [loadSummary, loadTrends]);

  const isBusy = loading || trendsLoading;
  const periodLabel = useMemo(() => formatFilterPeriodLabel(timeFilter), [timeFilter]);
  const chartDescription = useMemo(
    () =>
      `Đếm tài khoản hoạt động duy nhất ${intervalUnitLabel(timeRange.interval)} theo giờ Việt Nam (UTC+7) từ sự kiện hành trình học tập (loại trừ ghi danh), không cộng dồn qua các mốc.`,
    [timeRange.interval],
  );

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

  const newEnrollments = summary?.newEnrollmentsInRange ?? summary?.totalEnrollments;
  const activeStock = summary?.activeEnrollmentsStock ?? summary?.activeEnrollments;
  const coverage = summary?.canonicalCoverage;

  return (
    <div className="space-y-6 pb-4">
      <AdminPageHeader
        eyebrow="Học tập & Lộ trình"
        title="Hoạt động học tập"
        description="Theo dõi người học hoạt động, ghi danh mới, hoàn thành khóa học, độ phủ Roadmap chuẩn và My Roadmap cá nhân từ dữ liệu owner."
        meta={
          summary ? (
            <span>Cập nhật lúc {ICT_DATE_TIME.format(new Date(summary.capturedAt))} (UTC+7)</span>
          ) : undefined
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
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
        disabled={isBusy}
      />

      {error && summary && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {error} Đang hiển thị số liệu gần nhất trước đó.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadSummary()} className="h-7 gap-1 text-xs">
            <RefreshCw className="size-3" aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      )}

      <AdminDataState
        loading={loading && !summary}
        error={error && !summary ? error : null}
        onRetry={() => void loadSummary()}
        skeletonRows={4}
      >
        <div className="space-y-5">
          <section aria-label="Hoạt động phát sinh trong kỳ lọc" className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold text-foreground">Trong kỳ lọc ({periodLabel})</h2>
              <span className="text-xs text-muted-foreground">Số liệu phát sinh trong khoảng thời gian đã chọn</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <AdminMetricCard
                label="Người học hoạt động"
                value={summary?.uniqueActiveLearners}
                hint="Tài khoản duy nhất có sự kiện học tập thực tế (không tính ghi danh)"
                icon={<Users className="size-4" />}
                loading={loading}
              />
              <AdminMetricCard
                label="Lượt ghi danh mới"
                value={newEnrollments}
                hint={
                  summary
                    ? `${summary.revokedEnrollments.toLocaleString('vi-VN')} lượt ghi danh trong kỳ đã thu hồi`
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
                href="/admin/learning/enrollments"
                icon={<CheckCircle2 className="size-4" />}
                loading={loading}
              />
              <AdminMetricCard
                label="Tự đánh dấu Roadmap"
                value={summary?.roadmapItemProgressCount}
                hint="Tự báo cáo của người học trên Canonical Item · tách biệt mastery"
                href="/admin/roadmaps"
                icon={<BookOpenCheck className="size-4" />}
                loading={loading}
              />
            </div>
          </section>

          <section aria-label="Hiện trạng tích lũy tại thời điểm hiện tại" className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold text-foreground">Tại thời điểm hiện tại</h2>
              <span className="text-xs text-muted-foreground">Quy mô tích lũy hiện hành (không phụ thuộc kỳ lọc)</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <AdminMetricCard
                label="Ghi danh đang hiệu lực"
                value={activeStock}
                hint="Tổng số quyền học đang hoạt động trên toàn hệ thống"
                href="/admin/learning/enrollments"
                icon={<GraduationCap className="size-4" />}
                loading={loading}
              />
              <AdminMetricCard
                label="My Roadmap hoạt động"
                value={summary?.activePersonalRoadmaps}
                hint={
                  summary
                    ? `${summary.archivedPersonalRoadmaps.toLocaleString('vi-VN')} đã lưu trữ · ${(summary.personalRoadmapsWithNotesStock ?? 0).toLocaleString('vi-VN')} lộ trình có ghi chú (${(summary.totalPersonalNotesCount ?? 0).toLocaleString('vi-VN')} ghi chú)`
                    : undefined
                }
                href="/admin/learning/enrollments?tab=roadmaps"
                icon={<GitBranch className="size-4" />}
                loading={loading}
              />
              <AdminMetricCard
                label="Roadmap chuẩn công khai"
                value={coverage?.available ? coverage.publishedRoadmapsCount : null}
                hint={
                  coverage?.available
                    ? `${coverage.roleRoadmapsCount.toLocaleString('vi-VN')} Role · ${coverage.skillRoadmapsCount.toLocaleString('vi-VN')} Skill · ${coverage.publishedItemsCount.toLocaleString('vi-VN')} Canonical Item`
                    : 'Chưa kết nối được danh mục Roadmap công khai'
                }
                href="/admin/roadmaps"
                icon={<Compass className="size-4" />}
                loading={loading}
              />
            </div>
          </section>
        </div>
      </AdminDataState>

      {trendsError && trends && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {trendsError} Đang giữ dữ liệu biểu đồ trước đó.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadTrends()} className="h-7 gap-1 text-xs">
            <RefreshCw className="size-3" aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      )}

      <AdminDataState
        loading={trendsLoading && !trends}
        error={trendsError && !trends ? trendsError : null}
        onRetry={() => void loadTrends()}
        skeletonRows={4}
      >
        {trends && (
          <AdminTimeSeriesChart
            title={`Xu hướng ghi danh và người học hoạt động (${periodLabel})`}
            description={chartDescription}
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
            title: 'Roadmap & Canonical Item',
            description: 'Biên tập Role/Skill Roadmap, Item chuẩn, nguồn và độ phủ nội dung.',
            href: '/admin/roadmaps',
            icon: MapIcon,
          },
          {
            title: 'Yêu cầu bổ sung kỹ năng',
            description: 'Tiếp nhận kỹ năng Learner yêu cầu và liên kết vào Item chuẩn hiện có.',
            href: '/admin/skill-support-requests',
            icon: MessageSquarePlus,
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
