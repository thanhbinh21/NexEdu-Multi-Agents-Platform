'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Award, BookOpen, Clock3, Compass, MessageCircle, Target, TrendingUp } from 'lucide-react';
import { getDashboardData } from '@/app/actions/dashboard';
import type { MyCourseSummary } from '@/app/actions/learning';
import { DashboardSkeleton } from '@/components/learning/dashboard-skeleton';
import { GoalOnboarding, type LearningGoalId } from '@/components/learning/goal-onboarding';
import { LearningFoundationPanel } from '@/components/learning/learning-foundation-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { useAppSelector } from '@/lib/redux/hooks';

type DashboardPayload = Awaited<ReturnType<typeof getDashboardData>>['data'];

function formatLastAccess(course: MyCourseSummary) {
  const value = course.lastAccessedAt || course.enrolledAt;
  return new Date(value).toLocaleDateString('vi-VN');
}

export default function DashboardOverviewPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedGoalId, setSelectedGoalId] = useState<LearningGoalId | undefined>();
  const [goalRevision, setGoalRevision] = useState(0);
  const [dashboardReloadKey, setDashboardReloadKey] = useState(0);

  const handleGoalChange = useCallback((nextGoalId: LearningGoalId) => {
    setSelectedGoalId(nextGoalId);
    setGoalRevision((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    let active = true;
    const fetchData = async () => {
      setLoading(true);
      const res = await getDashboardData();
      if (!active) return;
      if (res.success && res.data) {
        setData(res.data);
        setErrorMessage('');
      } else {
        const message = 'Không thể tải dữ liệu dashboard. Vui lòng thử lại.';
        setErrorMessage(message);
        toast('error', 'Tải dashboard thất bại', message);
      }
      setLoading(false);
    };
    void fetchData();
    return () => {
      active = false;
    };
  }, [dashboardReloadKey, isAuthenticated, router]);

  const dashboardCourses = data?.myCourses;
  const myCourses: MyCourseSummary[] = useMemo(() => dashboardCourses || [], [dashboardCourses]);

  if (!user || loading) {
    return <DashboardSkeleton />;
  }

  const enrolledCount = myCourses.length;
  const completedCount = myCourses.filter((course) => course.completionOutcome === 'COMPLETED').length;
  const inProgressCount = myCourses.filter((course) => course.accessStatus !== 'REVOKED' && course.completionOutcome !== 'COMPLETED').length;
  const nextCourses = [...myCourses]
    .sort((a, b) => new Date(b.lastAccessedAt || b.enrolledAt).getTime() - new Date(a.lastAccessedAt || a.enrolledAt).getTime())
    .slice(0, 3);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Dashboard học viên"
        title={`Xin chào, ${user.name}`}
        description="Chọn điều bạn muốn làm, xem phần kiến thức còn thiếu và bắt đầu từ bước có ích nhất hôm nay."
        variant="workspace"
      />

      {errorMessage && (
        <Card className="glass-panel rounded-2xl border-amber-300/60 bg-amber-50/50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm font-semibold text-amber-800">
            <span>{errorMessage}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl border-amber-300 bg-white"
              onClick={() => setDashboardReloadKey((current) => current + 1)}
            >
              Thử lại dashboard
            </Button>
          </CardContent>
        </Card>
      )}

      <div id="goal-onboarding">
        <GoalOnboarding userId={user.id} onGoalChange={handleGoalChange} />
      </div>

      <LearningFoundationPanel userId={user.id} goalId={selectedGoalId} refreshKey={goalRevision} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Trong thư viện"
          value={enrolledCount.toLocaleString('vi-VN')}
          hint="Nội dung bạn có thể tiếp tục"
          icon={<BookOpen className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Khóa học đang học"
          value={inProgressCount.toLocaleString('vi-VN')}
          hint="Khóa học chưa hoàn tất"
          icon={<Clock3 className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Đã hoàn tất"
          value={completedCount.toLocaleString('vi-VN')}
          hint="Kết quả trong thư viện"
          icon={<Award className="size-5" />}
          tone="success"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {[
          { title: 'Gói kiến thức', description: 'Chọn mục tiêu và học đúng phần cốt lõi', href: '/learning-packs', icon: Target },
          { title: 'Khám phá công nghệ', description: 'Tìm thay đổi mới gắn với kiến thức cần học', href: '/technology', icon: Compass },
          { title: 'Khóa học của tôi', description: 'Mở lại nội dung đã lưu trong thư viện', href: '/dashboard/courses', icon: BookOpen },
          { title: 'Chứng chỉ', description: 'Xem chứng chỉ đã nhận', href: '/dashboard/certificates', icon: Award },
          { title: 'Hỏi đáp', description: 'Theo dõi câu hỏi và trả lời', href: '/dashboard/qa', icon: MessageCircle },
        ].map((item) => (
          <button
            key={item.href}
            type="button"
            className="glass-panel rounded-2xl border-white/70 p-5 text-left transition-all duration-normal ease-spring hover:-translate-y-0.5 hover:shadow-glass hover:border-primary/30"
            onClick={() => router.push(item.href)}
          >
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary mb-3">
              <item.icon className="size-5" />
            </div>
            <p className="font-bold text-foreground text-sm">{item.title}</p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{item.description}</p>
          </button>
        ))}
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-white/50 pb-4">
          <div>
            <CardTitle className="text-lg font-bold text-foreground">Thư viện của bạn</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Các nội dung bạn đã có quyền truy cập, sắp xếp theo lần mở gần nhất.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-xl text-xs font-semibold bg-white/70"
            onClick={() => router.push('/dashboard/courses')}
          >
            Xem tất cả
          </Button>
        </CardHeader>
        <CardContent className="pt-5">
          {nextCourses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Bạn chưa ghi danh khóa học nào"
              description="Khám phá thư viện khóa học để bắt đầu lộ trình học tập."
              actionLabel="Khám phá khóa học"
              actionHref="/courses"
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {nextCourses.map((course) => {
                const isCompleted = course.completionOutcome === 'COMPLETED';
                const isRevoked = course.accessStatus === 'REVOKED' || course.completionOutcome === 'REVOKED';
                return (
                  <button
                    key={course.id}
                    type="button"
                    disabled={isRevoked}
                    onClick={() => {
                      if (!isRevoked) router.push(`/learn/${course.id}`);
                    }}
                    className="glass-panel rounded-2xl border-white/80 p-4 text-left transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass hover:border-primary/30 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <p className="line-clamp-2 text-sm font-bold text-foreground">{course.title}</p>
                      {isCompleted && <Award className="size-5 shrink-0 text-emerald-600" />}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">Tiến độ</span>
                        <span className={isRevoked ? 'text-rose-600' : isCompleted ? 'text-emerald-700' : 'text-primary'}>
                          {isRevoked ? 'Đã thu hồi' : `${course.progressPercent}%`}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            isRevoked ? 'bg-rose-500' : isCompleted ? 'bg-emerald-500' : 'bg-primary'
                          }`}
                          style={{ width: `${Math.min(100, course.progressPercent)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {isRevoked
                          ? 'Quyền học đã bị thu hồi'
                          : `${course.completedLessons}/${course.totalLessons} bài · Lần học gần nhất: ${formatLastAccess(course)}`}
                        {!isCompleted && !isRevoked && course.progressPercent >= 100
                          ? ' · Đang chờ đánh giá điều kiện'
                          : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
