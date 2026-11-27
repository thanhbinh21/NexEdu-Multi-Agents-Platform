'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  Clock3,
  EyeOff,
  Flag,
  GraduationCap,
  Headphones,
  MessagesSquare,
  RefreshCw,
  Route,
  Settings2,
  Users,
  Wallet,
} from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDashboardRegistrations } from '@/components/admin/admin-dashboard-registrations';
import {
  DashboardAction,
  DashboardDonut,
  DashboardMetric,
  DashboardMiniChart,
  DashboardPanel,
  DashboardRetry,
  dashboardNumber,
  dashboardTime,
} from '@/components/admin/admin-dashboard-widgets';
import { useAdminDashboard } from '@/components/admin/use-admin-dashboard';
import { Button } from '@/components/ui/button';

const COLORS = {
  primary: 'hsl(var(--primary))',
  info: 'hsl(var(--info))',
  success: 'hsl(var(--success))',
  warning: 'hsl(var(--warning))',
  muted: 'hsl(var(--muted-foreground))',
};

export default function AdminDashboardPage() {
  const { users, courses, paths, feedback, support, supportMetrics } = useAdminDashboard();
  const supportTotal = support.data ? support.data.open + support.data.inProgress : undefined;
  const incidents = supportMetrics.data?.incidentsByCategory;
  const incidentTotal = incidents ? incidents.PAYMENT + incidents.COURSE + incidents.SYSTEM : undefined;

  const otherRoles = users.data
    ? Object.entries(users.data.usersByRole)
        .filter(([role]) => !['CREATOR', 'LEARNER', 'STUDENT', 'ADMIN'].includes(role))
        .reduce((total, [, value]) => total + value, 0)
    : 0;
  const roles = users.data
    ? [
        { label: 'Creator', value: users.data.instructorCount, color: COLORS.primary },
        { label: 'Học viên', value: users.data.studentCount, color: COLORS.info },
        { label: 'Admin', value: users.data.adminCount, color: COLORS.success },
        ...(otherRoles > 0 ? [{ label: 'Vai trò khác', value: otherRoles, color: COLORS.muted }] : []),
      ]
    : [];

  const courseDistribution = courses.data
    ? [
        { label: 'Đã xuất bản', value: courses.data.publishedCourses, color: COLORS.success },
        { label: 'Bản nháp', value: courses.data.draftCourses, color: COLORS.warning },
        { label: 'Lưu trữ', value: courses.data.archivedCourses, color: COLORS.muted },
      ]
    : [];

  const pathDistribution = paths.data
    ? [
        { label: 'Hiển thị', value: paths.data.summary.publishedCount, color: COLORS.primary },
        { label: 'Đã ẩn', value: paths.data.summary.hiddenCount, color: COLORS.warning },
        {
          label: 'Lưu trữ / khác',
          value: Math.max(0, paths.data.pagination.total - paths.data.summary.publishedCount - paths.data.summary.hiddenCount),
          color: COLORS.muted,
        },
      ]
    : [];

  return (
    <div className="space-y-6 pb-2">
      <AdminPageHeader
        eyebrow="Tổng quan hệ thống"
        title="Bảng điều khiển quản trị"
        description="Giám sát chỉ số cốt lõi, cảnh báo vận hành và truy cập nhanh các phân hệ quản trị NexEdu."
        actions={
          <Link
            href="/admin/work"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90"
          >
            Mở việc cần xử lý
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <section aria-labelledby="admin-work-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-work-heading" className="text-sm font-bold">Việc ưu tiên & Cảnh báo</h2>
          <p className="text-xs text-muted-foreground">Cập nhật độc lập theo từng owner service</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardAction
            title="Hỗ trợ chưa hoàn tất"
            value={supportTotal}
            description={support.data ? `${dashboardNumber(support.data.open)} mới · ${dashboardNumber(support.data.inProgress)} đang xử lý` : 'Yêu cầu mới và đang xử lý'}
            href="/admin/support"
            icon={<Headphones className="size-4" />}
            tone="warning"
            loading={support.loading}
            error={support.error}
            onRetry={() => void support.reload()}
          />
          <DashboardAction
            title="Lộ trình Creator đã ẩn"
            value={paths.data?.summary.hiddenCount}
            description="Theo dõi các quyết định hiển thị"
            href="/admin/courses?tab=creatorPaths&pathModeration=HIDDEN"
            icon={<EyeOff className="size-4" />}
            loading={paths.loading}
            error={paths.error}
            onRetry={() => void paths.reload()}
          />
          <DashboardAction
            title="Lộ trình chờ phản hồi"
            value={feedback.data?.pagination.total}
            description="Trao đổi hậu kiểm từ Creator"
            href="/admin/courses?tab=creatorPaths&pathFeedback=WAITING_ADMIN"
            icon={<MessagesSquare className="size-4" />}
            tone="success"
            loading={feedback.loading}
            error={feedback.error}
            onRetry={() => void feedback.reload()}
          />
          <DashboardAction
            title="Đánh giá cần kiểm duyệt"
            value={courses.data?.flaggedReviews}
            description="Nội dung bị gắn cờ hoặc đã ẩn"
            href="/admin/reviews"
            icon={<Flag className="size-4" />}
            tone="warning"
            loading={courses.loading}
            error={courses.error}
            onRetry={() => void courses.reload()}
          />
        </div>
      </section>

      <section aria-label="Chỉ số cốt lõi" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardMetric
          label="Tổng tài khoản"
          value={users.data?.totalUsers}
          hint={users.data ? `${dashboardNumber(users.data.activeUsers)} đang hoạt động` : 'Tổng người dùng'}
          icon={<Users className="size-5" />}
          loading={users.loading}
          error={users.error}
          onRetry={() => void users.reload()}
        >
          {users.data && <DashboardMiniChart label="Phân bổ vai trò" segments={roles} />}
        </DashboardMetric>
        <DashboardMetric
          label="Khóa học xuất bản"
          value={courses.data?.publishedCourses}
          hint={courses.data ? `Trên ${dashboardNumber(courses.data.totalCourses)} tổng khóa học` : 'Catalog khóa học'}
          icon={<BookOpen className="size-5" />}
          loading={courses.loading}
          error={courses.error}
          onRetry={() => void courses.reload()}
        >
          {courses.data && <DashboardMiniChart label="Trạng thái khóa học" segments={courseDistribution} />}
        </DashboardMetric>
        <DashboardMetric
          label="Lượt ghi danh"
          value={courses.data?.totalEnrollments}
          hint="Số lượt ghi danh đã đồng bộ"
          icon={<GraduationCap className="size-5" />}
          loading={courses.loading}
          error={courses.error}
          onRetry={() => void courses.reload()}
        />
        <DashboardMetric
          label="Lộ trình Creator hiển thị"
          value={paths.data?.summary.publishedCount}
          hint={paths.data ? `${dashboardNumber(paths.data.summary.hiddenCount)} đang ẩn` : 'Lộ trình Creator đang mở'}
          icon={<Route className="size-5" />}
          loading={paths.loading}
          error={paths.error}
          onRetry={() => void paths.reload()}
        >
          {paths.data && <DashboardMiniChart label="Phân bổ lộ trình" segments={pathDistribution} />}
        </DashboardMetric>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <AdminDashboardRegistrations />
        </div>
        <DashboardPanel title="Phân bổ vai trò tài khoản" description="Cơ cấu người dùng hiện tại" icon={<Users className="size-4" />}>
          {users.loading ? (
            <div className="h-72 animate-pulse rounded-xl bg-muted" />
          ) : users.error ? (
            <DashboardRetry onRetry={() => void users.reload()} />
          ) : (
            <DashboardDonut segments={roles} label="Tổng tài khoản" />
          )}
        </DashboardPanel>
      </div>

      <DashboardPanel title="Truy cập nhanh nghiệp vụ & Sự cố 30 ngày" description="Các phân hệ vận hành chính của Admin" icon={<ArrowUpRight className="size-4" />}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: '/admin/users', title: 'Người dùng & Quyền', description: 'Khóa/mở khóa, cấp quyền và gửi thông báo', icon: <Users className="size-4" /> },
            { href: '/admin/creator-applications', title: 'Quản lý Creator', description: 'Danh sách Creator, hồ sơ duyệt và whitelist', icon: <GraduationCap className="size-4" /> },
            { href: '/admin/roadmaps', title: 'Roadmap & Item', description: 'Biên tập JSON chuẩn, review và publish CAS', icon: <Route className="size-4" /> },
            { href: '/admin/payouts', title: 'Rút tiền & Đối soát', description: 'Duyệt chi trả Creator và sổ cái tài chính', icon: <Wallet className="size-4" /> },
            { href: '/admin/learning', title: 'Hoạt động học', description: 'Ghi danh, chứng chỉ, media & đánh giá', icon: <BookOpen className="size-4" /> },
            { href: '/admin/ai', title: 'AI & Agents', description: 'Giám sát runtime, quota và tác vụ Agent', icon: <Bot className="size-4" /> },
            { href: '/admin/support', title: 'Hỗ trợ & Thông báo', description: 'Xử lý ticket và phát thông báo toàn hệ thống', icon: <Headphones className="size-4" /> },
            { href: '/admin/settings', title: 'Cấu hình & Chính sách', description: 'Feature flags và chính sách thương mại dual-control', icon: <Settings2 className="size-4" /> },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-xl border border-border/80 bg-background/40 p-3.5 transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between gap-2">
                <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {item.icon}
                </span>
                <ArrowUpRight aria-hidden="true" className="size-3.5 text-muted-foreground group-hover:text-primary" />
              </div>
              <h3 className="mt-2.5 text-xs font-bold">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
            </Link>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3 text-xs">
          <div className="flex items-center gap-2">
            <Clock3 aria-hidden="true" className="size-4 text-primary" />
            <span className="font-semibold">Sự cố hỗ trợ 30 ngày gần nhất:</span>
            <span className="font-bold tabular-nums text-foreground">
              {incidentTotal === undefined ? '—' : `${dashboardNumber(incidentTotal)} yêu cầu`}
            </span>
            {supportMetrics.data && (
              <span className="text-muted-foreground">({dashboardTime(supportMetrics.data.capturedAt)})</span>
            )}
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => void supportMetrics.reload()}>
            <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
            Làm mới
          </Button>
        </div>
      </DashboardPanel>
    </div>
  );
}
