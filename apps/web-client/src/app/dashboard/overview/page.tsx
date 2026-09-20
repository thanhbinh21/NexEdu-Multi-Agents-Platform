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
    return () => { active = false; };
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
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            <TrendingUp className="size-3.5" />
            Dashboard học viên
          </div>
          <h1 className="workspace-page-title">Xin chào, {user.name}</h1>
          <p className="workspace-page-description">
            Chọn điều bạn muốn làm, xem phần kiến thức còn thiếu và bắt đầu từ bước có ích nhất hôm nay.
          </p>
        </div>
      </div>

      {errorMessage && (
        <Card className="rounded-2xl border-amber-200 bg-amber-50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-amber-800">
            <span>{errorMessage}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => setDashboardReloadKey((current) => current + 1)}>Thử lại dashboard</Button>
          </CardContent>
        </Card>
      )}

      <div id="goal-onboarding">
        <GoalOnboarding userId={user.id} onGoalChange={handleGoalChange} />
      </div>
      <LearningFoundationPanel userId={user.id} goalId={selectedGoalId} refreshKey={goalRevision} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          { label: 'Trong thư viện', value: enrolledCount, hint: 'Nội dung bạn có thể tiếp tục', icon: BookOpen },
          { label: 'Khóa học đang học', value: inProgressCount, hint: 'Khóa học chưa hoàn tất', icon: Clock3 },
          { label: 'Đã hoàn tất', value: completedCount, hint: 'Kết quả trong thư viện', icon: Award },
        ].map((stat) => (
          <Card key={stat.label} className="rounded-2xl border-slate-200 bg-white shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-[11px] font-bold uppercase tracking-[0.15em]">{stat.label}</CardDescription>
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <stat.icon className="size-4" />
              </div>
            </CardHeader>
            <CardContent>
              <CardTitle className="text-2xl font-bold">{stat.value.toLocaleString('vi-VN')}</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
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
            className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"
            onClick={() => router.push(item.href)}
          >
            <item.icon className="mb-3 size-8 text-primary" />
            <p className="font-bold">{item.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
          </button>
        ))}
      </div>

      <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Thư viện của bạn</CardTitle>
            <CardDescription className="text-xs">Các nội dung bạn đã có quyền truy cập, sắp xếp theo lần mở gần nhất.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" className="rounded-xl text-xs font-semibold" onClick={() => router.push('/dashboard/courses')}>
            Xem tất cả
          </Button>
        </CardHeader>
        <CardContent>
          {nextCourses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-white/40 py-12 text-center">
              <BookOpen className="mx-auto mb-3 size-10 text-muted-foreground/40" />
              <p className="text-sm font-semibold">Bạn chưa ghi danh khóa học nào</p>
              <p className="mt-1 text-xs text-muted-foreground">Khám phá thư viện khóa học để bắt đầu lộ trình học tập.</p>
              <Button className="mt-4 rounded-xl font-bold" onClick={() => router.push('/courses')}>Khám phá khóa học</Button>
            </div>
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
                    onClick={() => { if (!isRevoked) router.push(`/learn/${course.id}`); }}
                    className="rounded-2xl border border-slate-200/60 bg-white/60 p-4 text-left transition-colors hover:border-primary/30 hover:bg-white/80 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <p className="line-clamp-2 text-sm font-bold">{course.title}</p>
                      {isCompleted && <Award className="size-5 shrink-0 text-emerald-500" />}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">Tiến độ</span>
                        <span className={isRevoked ? 'text-rose-600' : isCompleted ? 'text-emerald-600' : 'text-primary'}>
                          {isRevoked ? 'Đã thu hồi' : `${course.progressPercent}%`}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                        <div className={`h-full rounded-full ${isRevoked ? 'bg-rose-400' : isCompleted ? 'bg-emerald-500' : 'bg-primary'}`} style={{ width: `${Math.min(100, course.progressPercent)}%` }} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {isRevoked ? 'Quyền học đã bị thu hồi' : `${course.completedLessons}/${course.totalLessons} bài · Lần học gần nhất: ${formatLastAccess(course)}`}
                        {!isCompleted && !isRevoked && course.progressPercent >= 100 ? ' · Đang chờ đánh giá điều kiện' : ''}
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
