'use client';

import Link from 'next/link';
import { ArrowUpRight, BookOpen, Clock3, EyeOff, Flag, FlaskConical, GraduationCap, Headphones, MessagesSquare, RefreshCw, Route, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { AdminDashboardRegistrations } from '@/components/admin/admin-dashboard-registrations';
import { DashboardAction, DashboardDonut, DashboardMetric, DashboardMiniChart, DashboardPanel, DashboardRetry, dashboardNumber, dashboardTime } from '@/components/admin/admin-dashboard-widgets';
import { useAdminDashboard } from '@/components/admin/use-admin-dashboard';

const COLORS = {
  primary: 'hsl(var(--primary))', info: 'hsl(var(--info))', success: 'hsl(var(--success))',
  warning: 'hsl(var(--warning))', muted: 'hsl(var(--muted-foreground))',
};

export default function AdminDashboardPage() {
  const { users, courses, paths, feedback, support, pilot, supportMetrics } = useAdminDashboard();
  const supportTotal = support.data ? support.data.open + support.data.inProgress : undefined;
  const activation = pilot.data?.metrics.find((metric) => metric.key === 'activation_24h');
  const activationValue = activation?.status === 'AVAILABLE' && activation.value !== null ? activation.value : null;
  const incidents = supportMetrics.data?.incidentsByCategory;
  const incidentTotal = incidents ? incidents.PAYMENT + incidents.COURSE + incidents.SYSTEM : undefined;
  const otherRoles = users.data ? Object.entries(users.data.usersByRole).filter(([role]) => !['CREATOR', 'LEARNER', 'STUDENT', 'ADMIN'].includes(role)).reduce((total, [, value]) => total + value, 0) : 0;
  const roles = users.data ? [
    { label: 'Creator', value: users.data.instructorCount, color: COLORS.primary },
    { label: 'Học viên', value: users.data.studentCount, color: COLORS.info },
    { label: 'Admin', value: users.data.adminCount, color: COLORS.success },
    ...(otherRoles > 0 ? [{ label: 'Vai trò khác', value: otherRoles, color: COLORS.muted }] : []),
  ] : [];
  const otherCourses = courses.data ? Object.entries(courses.data.coursesByStatus).filter(([status]) => !['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(status)).reduce((total, [, value]) => total + value, 0) : 0;
  const courseDistribution = courses.data ? [
    { label: 'Đã xuất bản', value: courses.data.publishedCourses, color: COLORS.success },
    { label: 'Bản nháp', value: courses.data.draftCourses, color: COLORS.warning },
    { label: 'Lưu trữ', value: courses.data.archivedCourses, color: COLORS.muted },
    ...(otherCourses > 0 ? [{ label: 'Trạng thái khác', value: otherCourses, color: COLORS.info }] : []),
  ] : [];
  const enrollmentCounts = courses.data?.enrollmentsByCourseStatus;
  const otherEnrollments = enrollmentCounts ? Object.entries(enrollmentCounts).filter(([status]) => !['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(status)).reduce((total, [, value]) => total + value, 0) : 0;
  const enrollmentDistribution = enrollmentCounts ? [
    { label: 'Đã xuất bản', value: enrollmentCounts.PUBLISHED ?? 0, color: COLORS.success },
    { label: 'Bản nháp', value: enrollmentCounts.DRAFT ?? 0, color: COLORS.warning },
    { label: 'Lưu trữ', value: enrollmentCounts.ARCHIVED ?? 0, color: COLORS.muted },
    ...(otherEnrollments > 0 ? [{ label: 'Trạng thái khác', value: otherEnrollments, color: COLORS.info }] : []),
  ] : null;
  const pathDistribution = paths.data ? [
    { label: 'Hiển thị', value: paths.data.summary.publishedCount, color: COLORS.primary },
    { label: 'Đã ẩn', value: paths.data.summary.hiddenCount, color: COLORS.warning },
    { label: 'Lưu trữ / khác', value: Math.max(0, paths.data.pagination.total - paths.data.summary.publishedCount - paths.data.summary.hiddenCount), color: COLORS.muted },
  ] : [];

  return (
    <div className="space-y-6 pb-2 pt-12 md:pt-0">
      <PageHeader title="Tổng quan hệ thống" description="Theo dõi người dùng, nội dung và các công việc quản trị." variant="workspace" className="py-2 md:py-2" status={<span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">NEXEDU Admin</span>} />

      <section aria-labelledby="admin-work-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-work-heading" className="text-sm font-bold">Việc cần theo dõi</h2>
          <p className="text-xs text-muted-foreground">Số liệu tại lần tải gần nhất</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardAction title="Hỗ trợ chưa hoàn tất" value={supportTotal} description={support.data ? `${dashboardNumber(support.data.open)} mới · ${dashboardNumber(support.data.inProgress)} đang xử lý` : 'Yêu cầu mới và đang xử lý'} href="/admin/support" icon={<Headphones className="size-4" />} tone="warning" loading={support.loading} error={support.error} onRetry={() => void support.reload()} />
          <DashboardAction title="Lộ trình Admin đã ẩn" value={paths.data?.summary.hiddenCount} description="Theo dõi các quyết định hiển thị" href="/admin/courses?tab=creatorPaths&pathModeration=HIDDEN" icon={<EyeOff className="size-4" />} loading={paths.loading} error={paths.error} onRetry={() => void paths.reload()} />
          <DashboardAction title="Lộ trình chờ Admin phản hồi" value={feedback.data?.pagination.total} description="Lộ trình có trao đổi đang chờ phản hồi" href="/admin/courses?tab=creatorPaths&pathFeedback=WAITING_ADMIN" icon={<MessagesSquare className="size-4" />} tone="success" loading={feedback.loading} error={feedback.error} onRetry={() => void feedback.reload()} />
          <DashboardAction title="Đánh giá đã ẩn" value={courses.data?.flaggedReviews} description="Theo dõi và xem xét quyết định kiểm duyệt" href="/admin/reviews" icon={<Flag className="size-4" />} tone="success" loading={courses.loading} error={courses.error} onRetry={() => void courses.reload()} />
        </div>
      </section>

      <section aria-label="Chỉ số tổng quan" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardMetric label="Tổng người dùng" value={users.data?.totalUsers} hint={users.data ? `${dashboardNumber(users.data.activeUsers)} tài khoản có trạng thái hoạt động` : 'Tổng tài khoản trong hệ thống'} icon={<Users className="size-5" />} loading={users.loading} error={users.error} onRetry={() => void users.reload()}>
          {users.data && <DashboardMiniChart label="Phân bổ vai trò hiện tại" segments={roles} />}
        </DashboardMetric>
        <DashboardMetric label="Khóa học đã xuất bản" value={courses.data?.publishedCourses} hint={courses.data ? `Trên ${dashboardNumber(courses.data.totalCourses)} tổng khóa học` : 'Theo trạng thái xuất bản'} icon={<BookOpen className="size-5" />} loading={courses.loading} error={courses.error} onRetry={() => void courses.reload()}>
          {courses.data && <DashboardMiniChart label="Phân bổ trạng thái khóa học" segments={courseDistribution} />}
        </DashboardMetric>
        <DashboardMetric label="Lượt ghi danh đã đồng bộ" value={courses.data?.totalEnrollments} hint="Số lượt ghi danh đã được đồng bộ sang danh mục khóa học" icon={<GraduationCap className="size-5" />} loading={courses.loading} error={courses.error} onRetry={() => void courses.reload()}>
          {enrollmentDistribution ? <DashboardMiniChart label="Ghi danh theo trạng thái khóa học hiện tại" segments={enrollmentDistribution} /> : <p className="mt-3 text-xs text-muted-foreground">Chưa có phân bổ ghi danh.</p>}
        </DashboardMetric>
        <DashboardMetric label="Lộ trình đang hiển thị" value={paths.data?.summary.publishedCount} hint={paths.data ? `${dashboardNumber(paths.data.summary.hiddenCount)} Admin đã ẩn · ${dashboardNumber(paths.data.summary.openFeedbackCount)} trao đổi đang mở` : 'Đã xuất bản, đang hiển thị và chưa lưu trữ'} icon={<Route className="size-5" />} loading={paths.loading} error={paths.error} onRetry={() => void paths.reload()}>
          {paths.data && <DashboardMiniChart label="Lộ trình từng xuất bản" segments={pathDistribution} />}
        </DashboardMetric>
      </section>

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 md:col-span-2"><AdminDashboardRegistrations /></div>
        <DashboardPanel title="Tài khoản theo loại" description="Phân bổ vai trò hiện tại" icon={<Users className="size-4" />}>
          {users.loading ? <div className="h-72 animate-pulse rounded-xl bg-muted" /> : users.error ? <DashboardRetry onRetry={() => void users.reload()} /> : <DashboardDonut segments={roles} label="Tổng tài khoản" />}
        </DashboardPanel>
        <DashboardPanel title="Khóa học theo trạng thái" description="Phân bổ nội dung hiện tại" icon={<BookOpen className="size-4" />}>
          {courses.loading ? <div className="h-72 animate-pulse rounded-xl bg-muted" /> : courses.error ? <DashboardRetry onRetry={() => void courses.reload()} /> : <DashboardDonut segments={courseDistribution} label="Tổng khóa học" />}
        </DashboardPanel>
      </div>

      <div className="grid items-stretch gap-4 xl:grid-cols-2">
        <DashboardPanel title="Chỉ số học tập thử nghiệm" description="Nhóm ghi danh đủ dữ liệu; không đại diện cho toàn hệ thống." icon={<FlaskConical className="size-4" />}>
          {pilot.loading ? <div className="h-56 animate-pulse rounded-xl bg-muted" /> : pilot.error ? <DashboardRetry onRetry={() => void pilot.reload()} /> : (
            <>
              <div className="grid items-center gap-6 sm:grid-cols-2">
                <div className="text-center">
                  <div className="relative mx-auto size-36">
                    <svg viewBox="0 0 144 144" className="size-full -rotate-90" aria-hidden="true"><circle cx="72" cy="72" r="56" fill="none" stroke="hsl(var(--muted))" strokeWidth="10" />{activationValue !== null && <circle cx="72" cy="72" r="56" fill="none" stroke="hsl(var(--info))" strokeWidth="10" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.max(0, Math.min(100, activationValue))} 100`} />}</svg>
                    <p className="absolute inset-0 flex items-center justify-center px-5 text-lg font-extrabold tabular-nums">{activationValue === null ? '—' : `${dashboardNumber(activationValue)}%`}</p>
                  </div>
                  <h3 className="mt-2 text-xs font-semibold">Bắt đầu học trong 24 giờ</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{activationValue === null ? 'Chưa đủ dữ liệu để tính' : `${activation?.numerator === null || activation?.numerator === undefined ? '—' : dashboardNumber(activation.numerator)} / ${dashboardNumber(activation?.denominator ?? 0)} lượt ghi danh đủ điều kiện`}</p>
                </div>
                <dl className="divide-y divide-border/70">
                  <div className="py-3 first:pt-0"><dt className="text-xs text-muted-foreground">Lượt ghi danh đủ dữ liệu</dt><dd className="mt-1 text-xl font-bold tabular-nums">{pilot.data ? dashboardNumber(pilot.data.cohort.eligibleEnrollments) : '—'}</dd></div>
                  <div className="py-3"><dt className="text-xs text-muted-foreground">Thời điểm ghi nhận</dt><dd className="mt-1 text-xs font-semibold">{pilot.data ? dashboardTime(pilot.data.capturedAt) : '—'}</dd></div>
                  <div className="py-3 last:pb-0"><dt className="text-xs text-muted-foreground">Cửa sổ ghi danh của nhóm thử nghiệm</dt><dd className="mt-1 text-xs leading-relaxed">{pilot.data ? `${dashboardTime(pilot.data.cohort.from)} – ${dashboardTime(pilot.data.cohort.to)}` : '—'}</dd></div>
                </dl>
              </div>
              <div className="mt-5 flex justify-end border-t border-border/70 pt-2"><Button type="button" size="sm" variant="ghost" onClick={() => void pilot.reload()}><RefreshCw aria-hidden="true" className="size-3.5" /> Cập nhật chỉ số</Button></div>
            </>
          )}
        </DashboardPanel>

        <DashboardPanel title="Điều hướng & vận hành nhanh" description="Truy cập công việc và theo dõi hỗ trợ" icon={<ArrowUpRight className="size-4" />}>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { href: '/admin/courses?tab=creatorPaths', title: 'Quản lý lộ trình Creator', description: 'Trạng thái hiển thị, lịch sử và trao đổi', icon: <Route className="size-4" /> },
              { href: '/admin/support', title: 'Hỗ trợ & giải quyết', description: 'Xử lý yêu cầu từ học viên và Creator', icon: <Headphones className="size-4" /> },
              { href: '/admin/courses', title: 'Vận hành nội dung', description: 'Theo dõi xuất bản và lịch sử can thiệp', icon: <BookOpen className="size-4" /> },
              { href: '/admin/reviews', title: 'Quản lý đánh giá', description: 'Xem xét, ẩn và khôi phục đánh giá', icon: <Flag className="size-4" /> },
            ].map((item) => <Link key={item.href} href={item.href} className="group rounded-xl border border-border/80 bg-background/40 p-4 transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary"><div className="flex items-center justify-between gap-2"><span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">{item.icon}</span><ArrowUpRight aria-hidden="true" className="size-3.5 text-muted-foreground group-hover:text-primary" /></div><h3 className="mt-3 text-xs font-bold">{item.title}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p></Link>)}
          </div>
          <div className="mt-5 border-t border-border/70 pt-4">
            <h3 className="flex items-center gap-2 text-xs font-semibold"><Clock3 aria-hidden="true" className="size-4 text-primary" /> Sự cố hỗ trợ trong 30 ngày</h3>
            {supportMetrics.loading ? <div className="mt-3 h-8 animate-pulse rounded-md bg-muted" /> : supportMetrics.error ? <DashboardRetry onRetry={() => void supportMetrics.reload()} /> : <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2"><p className="text-xl font-bold tabular-nums">{incidentTotal === undefined ? '—' : dashboardNumber(incidentTotal)} <span className="text-xs font-normal text-muted-foreground">yêu cầu hỗ trợ</span></p><Button type="button" variant="ghost" size="sm" onClick={() => void supportMetrics.reload()}>Cập nhật</Button><p className="w-full text-xs leading-relaxed text-muted-foreground">Thanh toán, khóa học và hệ thống · 30 ngày gần nhất.<br />{supportMetrics.data ? `Ghi nhận: ${dashboardTime(supportMetrics.data.capturedAt)} (giờ Việt Nam)` : 'Chưa có dữ liệu'}</p></div>}
          </div>
        </DashboardPanel>
      </div>
    </div>
  );
}
