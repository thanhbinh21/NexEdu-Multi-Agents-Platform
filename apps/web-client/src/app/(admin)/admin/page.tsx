'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, BookOpen, GraduationCap, Flag, Headphones, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  getAdminUserStats,
  getAdminCourseStats,
  getAdminPilotMetricsAction,
  getAdminSupportMetricsAction,
} from '@/app/actions/admin';
import { getAdminSupportTicketsAction } from '@/app/actions/support/support';
import type { AdminCourseStatsDto, AdminUserStatsDto } from '@/app/actions/admin/types';
import type { PilotMetricsDto, SupportMetricsDto } from '@/app/actions/admin/metrics';

import { listAdminCreatorPaths } from '@/app/actions/admin/creator-paths';
import type { CreatorLearningPathAdminListDto } from '@lms/types';

interface StatCard {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  variant?: 'default' | 'warning' | 'danger';
  href?: string;
}

export default function AdminDashboardPage() {
  const [userStats, setUserStats] = useState<AdminUserStatsDto | null>(null);
  const [courseStats, setCourseStats] = useState<AdminCourseStatsDto | null>(null);
  const [supportStats, setSupportStats] = useState<{ open: number; inProgress: number } | null>(null);
  const [pilotMetrics, setPilotMetrics] = useState<PilotMetricsDto | null>(null);
  const [supportMetrics, setSupportMetrics] = useState<SupportMetricsDto | null>(null);
  const [paths, setPaths] = useState<CreatorLearningPathAdminListDto | null>(null);
  const [waitingFeedback, setWaitingFeedback] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const [userRes, courseRes, pilotRes, supportOpenRes, supportInProgRes, pathsRes, feedbackRes] = await Promise.all([
        getAdminUserStats(),
        getAdminCourseStats(),
        getAdminPilotMetricsAction(),
        getAdminSupportTicketsAction({ page: 1, limit: 1, status: 'OPEN' }),
        getAdminSupportTicketsAction({ page: 1, limit: 1, status: 'IN_PROGRESS' }),
        listAdminCreatorPaths({ page: 1, limit: 1 }),
        listAdminCreatorPaths({ page: 1, limit: 1, feedbackStatus: 'WAITING_ADMIN' }),
      ]);
      if (pathsRes.success) setPaths(pathsRes.data);
      if (feedbackRes.success && feedbackRes.data) setWaitingFeedback(feedbackRes.data.pagination.total);
      if (userRes.success) setUserStats(userRes.data);
      if (courseRes.success) setCourseStats(courseRes.data);
      if (pilotRes.success && pilotRes.data) {
        setPilotMetrics(pilotRes.data);
        const supportMetricsRes = await getAdminSupportMetricsAction(pilotRes.data.cohort.eligibleEnrollments);
        if (supportMetricsRes.success) setSupportMetrics(supportMetricsRes.data);
      }
      const open = supportOpenRes.data?.pagination?.total ?? 0;
      const inProg = supportInProgRes.data?.pagination?.total ?? 0;
      if (supportOpenRes.success && supportInProgRes.success) setSupportStats({ open, inProgress: inProg });
      setLoading(false);
    };
    void fetchStats().catch(() => setLoading(false));
  }, []);

  const totalSupport = supportStats ? supportStats.open + supportStats.inProgress : null;
  const flaggedReviews = courseStats?.flaggedReviews ?? 0;
  const activationMetric = pilotMetrics?.metrics.find((metric) => metric.key === 'activation_24h');

  const statCards: StatCard[] = [
    {
      label: 'Tổng người dùng',
      value: loading ? '...' : String(userStats?.totalUsers ?? 0),
      hint: loading ? 'Đang tải' : `${userStats?.activeUsers ?? 0} đang hoạt động`,
      icon: <Users className="size-5" />,
      variant: 'default',
    },
    {
      label: 'Khóa học đã xuất bản',
      value: loading ? '...' : String(courseStats?.publishedCourses ?? 0),
      hint: loading ? 'Đang tải' : `${courseStats?.totalCourses ?? 0} tổng khóa học`,
      icon: <BookOpen className="size-5" />,
      variant: 'default',
    },
    {
      label: 'Tổng lượt ghi danh',
      value: loading ? '...' : (courseStats?.totalEnrollments ?? 0).toLocaleString('vi-VN'),
      hint: 'Tổng học viên đã đăng ký',
      icon: <GraduationCap className="size-5" />,
      variant: 'default',
    },
    {
      label: 'Đánh giá bị gắn cờ',
      value: loading ? '...' : String(flaggedReviews),
      hint: 'Cần kiểm duyệt',
      icon: <Flag className="size-5" />,
      variant: flaggedReviews > 0 ? 'warning' : 'default',
      href: '/admin/reviews',
    },
    {
      label: 'Yêu cầu hỗ trợ',
      value: loading ? '...' : String(totalSupport ?? '—'),
      hint: loading ? 'Đang tải' : `${supportStats?.open ?? '—'} mới · ${supportStats?.inProgress ?? '—'} đang xử lý`,
      icon: <Headphones className="size-5" />,
      variant: (totalSupport ?? 0) > 0 ? 'warning' : 'default',
      href: '/admin/support',
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="NEXEDU Admin"
        title="Tổng quan hệ thống"
        description="Bảng điều khiển quản trị · theo dõi người dùng, khóa học, đánh giá và hệ thống."
        variant="workspace"
      />

      <section aria-labelledby="admin-work-heading" className="grid gap-3">
        <h2 id="admin-work-heading" className="text-lg font-bold">Việc cần xử lý</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { title: 'Hỗ trợ chưa hoàn tất', value: loading ? '…' : totalSupport ?? '—', href: '/admin/support', hint: 'Xem yêu cầu mới và đang xử lý' },
            { title: 'Lộ trình chờ Admin phản hồi', value: loading ? '…' : waitingFeedback ?? '—', href: '/admin/courses?tab=creatorPaths&pathFeedback=WAITING_ADMIN', hint: 'Mở trao đổi cần phản hồi hoặc kiểm tra' },
            { title: 'Đánh giá bị gắn cờ', value: loading ? '…' : courseStats?.flaggedReviews ?? '—', href: '/admin/reviews', hint: 'Kiểm tra các đánh giá cần xử lý' },
          ].map((item) => <Link key={item.title} href={item.href} className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><p className="text-sm font-semibold">{item.title}</p><p className="my-2 text-2xl font-bold tabular-nums">{item.value}</p><p className="text-xs text-muted-foreground">{item.hint} →</p></Link>)}
        </div>
      </section>

      <section aria-labelledby="admin-path-heading" className="grid gap-3">
        <h2 id="admin-path-heading" className="text-lg font-bold">Lộ trình Creator</h2>
        <p className="text-sm text-muted-foreground">Toàn bộ lộ trình đã xuất bản hoặc có lịch sử xuất bản. Số đã xuất bản có thể bao gồm lộ trình Admin đã ẩn.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label="Đã xuất bản" value={loading ? '…' : paths?.summary.publishedCount ?? '—'} hint="Theo trạng thái xuất bản" icon={<BookOpen className="size-5" />} />
          <MetricCard label="Admin đã ẩn" value={loading ? '…' : paths?.summary.hiddenCount ?? '—'} hint="Cần theo dõi quyết định hiển thị" icon={<Flag className="size-5" />} />
          <MetricCard label="Góp ý đang mở" value={loading ? '…' : paths?.summary.openFeedbackCount ?? '—'} hint="Bao gồm chờ Creator và chờ Admin" icon={<Headphones className="size-5" />} />
        </div>
        <Link href="/admin/courses?tab=creatorPaths" className="text-sm font-semibold text-primary underline underline-offset-4">Quản lý lộ trình Creator →</Link>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {statCards.map((stat) => {
          const cardNode = (
            <MetricCard
              key={stat.label}
              label={stat.label}
              value={stat.value}
              hint={stat.hint}
              icon={stat.icon}
              tone={stat.variant === 'warning' ? 'warning' : 'default'}
              className={stat.href ? 'cursor-pointer transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass' : ''}
            />
          );

          if (stat.href) {
            return (
              <Link key={stat.label} href={stat.href} className="block">
                {cardNode}
              </Link>
            );
          }

          return <div key={stat.label}>{cardNode}</div>;
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Tài khoản theo loại</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Phân bổ Learner, Creator và Admin</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-xl bg-white/60" />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {[
                  { role: 'LEARNER', count: userStats?.studentCount ?? 0 },
                  { role: 'CREATOR', count: userStats?.instructorCount ?? 0 },
                  { role: 'ADMIN', count: userStats?.adminCount ?? 0 },
                ].map((item) => (
                  <div key={item.role} className="flex items-center justify-between rounded-xl border border-white/70 bg-white/70 px-4 py-3 shadow-xs">
                    <StatusBadge status={item.role} size="sm" />
                    <span className="text-sm font-bold text-foreground">{item.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Khóa học theo trạng thái</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Phân bổ trạng thái khóa học</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-xl bg-white/60" />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {[
                  { status: 'PUBLISHED', count: courseStats?.publishedCourses ?? 0 },
                  { status: 'DRAFT', count: courseStats?.draftCourses ?? 0 },
                  { status: 'ARCHIVED', count: courseStats?.archivedCourses ?? 0 },
                ].map((item) => (
                  <div key={item.status} className="flex items-center justify-between rounded-xl border border-white/70 bg-white/70 px-4 py-3 shadow-xs">
                    <StatusBadge status={item.status} size="sm" />
                    <span className="text-sm font-bold text-foreground">{item.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { href: '/admin/support', title: 'Hỗ trợ & Giải quyết', desc: 'Xử lý ticket có context từ học viên và Creator' },
          { href: '/admin/courses', title: 'Vận hành nội dung', desc: 'Theo dõi, archive và xem lịch sử can thiệp' },
          { href: '/admin/reviews', title: 'Review bị gắn cờ', desc: 'Xử lý các review cần moderation' },
        ].map((item) => (
          <Link key={item.href} href={item.href}>
            <Card className="glass-panel rounded-2xl border-white/70 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
              <CardHeader>
                <CardTitle className="text-base font-bold text-foreground">{item.title}</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">{item.desc}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
            <BarChart3 className="size-5 text-primary" /> Chỉ số học tập thử nghiệm
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Chỉ số của nhóm thử nghiệm đủ dữ liệu; không đại diện cho toàn hệ thống.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-xs">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Bắt đầu học trong 24 giờ</p>
            <p className="mt-1 text-xl font-bold text-foreground">
              {activationMetric?.status === 'AVAILABLE' ? `${activationMetric.value}%` : 'Chưa đủ dữ liệu'}
            </p>
          </div>
          <div className="rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-xs">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Lượt ghi danh đủ dữ liệu</p>
            <p className="mt-1 text-xl font-bold text-foreground">{pilotMetrics?.cohort.eligibleEnrollments ?? '—'}</p>
          </div>
          <div className="rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-xs">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Thời điểm ghi nhận</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {pilotMetrics ? new Date(pilotMetrics.capturedAt).toLocaleString('vi-VN') : 'Chưa có dữ liệu'}
            </p>
          </div>
          <div className="rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-xs">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Sự cố hỗ trợ / 100 lượt ghi danh</p>
            <p className="mt-1 text-xl font-bold text-foreground">
              {supportMetrics?.ratePer100Enrollments.status === 'AVAILABLE' ? `${supportMetrics.ratePer100Enrollments.value}%` : 'Chưa đủ dữ liệu'}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


