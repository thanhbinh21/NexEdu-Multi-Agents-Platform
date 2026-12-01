'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CircleAlert,
  Inbox,
  MessageSquare,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { getCreatorQaInboxAction } from '@/app/actions/qa';
import { CreatorOverviewMetrics } from '@/components/creator-content/creator-overview-metrics';
import { useAppSelector } from '@/lib/redux/hooks';

function formatDate(value?: string) {
  if (!value) return 'Chưa cập nhật';
  return new Date(value).toLocaleDateString('vi-VN');
}

export default function InstructorStudioHomePage() {
  const accountId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [courses, setCourses] = useState<CourseDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingQaCount, setPendingQaCount] = useState<number | null>(null);
  const [loadingQaCount, setLoadingQaCount] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [asOf, setAsOf] = useState('');
  const courseGeneration = useRef(0);
  const qaGeneration = useRef(0);

  const loadPendingQaCount = useCallback(async () => {
    const generation = ++qaGeneration.current;
    setLoadingQaCount(true);
    setPendingQaCount(null);
    try {
      const response = await getCreatorQaInboxAction({ status: 'unanswered' });
      if (generation === qaGeneration.current && response.success && response.data) {
        setPendingQaCount(response.data.counts.unanswered);
      }
    } catch {
      if (generation === qaGeneration.current) setPendingQaCount(null);
    } finally {
      if (generation === qaGeneration.current) setLoadingQaCount(false);
    }
  }, []);

  useEffect(() => {
    const generation = ++courseGeneration.current;
    void loadPendingQaCount();
    const fetchCourses = async () => {
      setLoading(true);
      setErrorMessage('');
      setCourses(null);
      try {
        const result = await getInstructorCoursesAction();
        if (generation !== courseGeneration.current) return;
        if (!result.success || !result.data) {
          setErrorMessage('Không tải được dữ liệu khóa học. Hãy thử tải lại.');
          return;
        }
        const ownedCourses = result.data.filter((course) => course.creatorResourceKind === 'COURSE');
        setCourses(ownedCourses);
        setAsOf(new Date().toLocaleString('vi-VN'));
      } catch {
        if (generation === courseGeneration.current) setErrorMessage('Không tải được dữ liệu khóa học. Hãy thử tải lại.');
      } finally {
        if (generation === courseGeneration.current) setLoading(false);
      }
    };

    void fetchCourses();
    return () => { courseGeneration.current += 1; qaGeneration.current += 1; };
  }, [accountId, loadPendingQaCount, reloadVersion]);

  const recentCourses = useMemo(
    () =>
      [...(courses ?? [])]
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
        .slice(0, 4),
    [courses],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Tổng quan Creator"
        description="Theo dõi nội dung, lượt ghi danh và các việc cần xử lý để kênh của bạn vận hành trơn tru."
        variant="workspace"
        actions={
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link href="/creator/studio/courses/create">
              <BookOpen className="mr-2 size-4" />
              Tạo khóa học
            </Link>
          </Button>
        }
      />

      {errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3"><StatusMessage type="error" message={errorMessage} /><Button type="button" variant="outline" size="sm" onClick={() => setReloadVersion((value) => value + 1)}>Thử tải lại</Button></div>
      )}

      <CreatorOverviewMetrics courses={courses} loading={loading} asOf={asOf} />

      {/* Hàng việc cần xử lý (Actionable Work Queue) */}
      <Card className="glass-panel rounded-2xl border-white/70 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-white/50 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
              <Inbox className="size-5" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-foreground">Hàng việc cần xử lý</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Phản hồi câu hỏi Q&A từ học viên về khóa học đã xuất bản.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid max-w-2xl gap-4">
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/60 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <MessageSquare className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Câu hỏi Q&A chưa trả lời</p>
                  <p className="text-xs text-slate-500">
                    {loadingQaCount ? 'Đang kiểm tra…' : pendingQaCount === null ? 'Chưa tải được số câu hỏi' : pendingQaCount + ' câu hỏi đang chờ'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {pendingQaCount === null && !loadingQaCount && <Button size="sm" variant="outline" onClick={() => void loadPendingQaCount()}>Thử tải lại số liệu</Button>}
                <Button asChild size="sm" variant={(pendingQaCount ?? 0) > 0 ? 'default' : 'outline'} className="rounded-xl font-semibold">
                  <Link href="/creator/studio/qa">
                    Xem Q&A <ArrowRight className="ml-1 size-3" />
                  </Link>
                </Button>
              </div>
            </div>

          </div>
        </CardContent>
      </Card>

      <CreatorOverviewMetrics courses={courses} loading={loading} asOf={asOf} />

      <div className="grid gap-6">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-white/50 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Nội dung cập nhật gần đây</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Mở trình biên tập để hoàn thiện, xem trước và xuất bản.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="rounded-xl text-xs font-bold hover:bg-white/60">
              <Link href="/creator/studio/courses">
                Xem tất cả <ArrowRight className="ml-1 size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {loading ? (
              <LoadingState title="Đang tải danh sách khóa học..." />
            ) : courses === null ? (
              <p role="status" className="text-sm text-muted-foreground">Không tải được danh sách khóa học. Hãy tải lại trang để thử lại.</p>
            ) : recentCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Chưa có khóa học"
                description="Tạo khóa học đầu tiên và thêm bài học từ thư viện."
                actionLabel="Tạo khóa học"
                actionHref="/creator/studio/courses/create"
              />
            ) : (
              recentCourses.map((course) => (
                <Link key={course.id} href={`/creator/studio/courses/${course.id}`} className="block">
                  <div className="glass-panel rounded-xl border-white/70 p-4 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-sm font-bold text-foreground">{course.title}</p>
                      <StatusBadge status={course.status || 'DRAFT'} size="sm" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      Cập nhật: {formatDate(course.updatedAt || course.createdAt)} · {course.enrollmentCount ?? 0} lượt ghi danh · {course.totalLessons || 0} bài học
                    </p>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[
          { href: '/creator/studio/learners', title: 'Học viên', description: 'Xem tiến độ học viên theo khóa học.', icon: Users },
          { href: '/creator/studio/analytics', title: 'Xem doanh thu', description: 'Theo dõi đơn hàng và doanh thu thực tế.', icon: TrendingUp },
          { href: '/creator/studio/qa', title: 'Hỏi đáp learner', description: 'Xem câu hỏi chưa trả lời và mở đúng bài học.', icon: CircleAlert },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="block">
            <Card className="h-full glass-panel rounded-2xl border-white/70 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
              <CardContent className="flex items-start gap-3.5 p-5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <item.icon className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
