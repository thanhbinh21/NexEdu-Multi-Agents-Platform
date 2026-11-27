'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { listQuestionsAction } from '@/app/actions/qa';

function formatDate(value?: string) {
  if (!value) return 'Chưa cập nhật';
  return new Date(value).toLocaleDateString('vi-VN');
}

export default function InstructorStudioHomePage() {
  const [courses, setCourses] = useState<CourseDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingQaCount, setPendingQaCount] = useState<number | null>(null);
  const [loadingQaCount, setLoadingQaCount] = useState(false);

  const loadPendingQaCount = useCallback(async (courseList: CourseDto[]) => {
    setLoadingQaCount(true);
    try {
      const published = courseList.filter((c) => c.status === 'PUBLISHED');
      if (published.length === 0) {
        setPendingQaCount(0);
      } else {
        const qaResults = await Promise.allSettled(
          published.map((c) => listQuestionsAction(c.id, undefined, true))
        );
        let totalUnanswered = 0;
        for (const res of qaResults) {
          if (res.status === 'fulfilled' && res.value.success && Array.isArray(res.value.data)) {
            totalUnanswered += res.value.data.filter((q) => !q.isAnswered).length;
          }
        }
        setPendingQaCount(totalUnanswered);
      }
    } catch {
      setPendingQaCount(0);
    } finally {
      setLoadingQaCount(false);
    }
  }, []);

  useEffect(() => {
    const fetchCourses = async () => {
      setLoading(true);
      try {
        const result = await getInstructorCoursesAction();
        if (!result.success || !result.data) {
          setErrorMessage(result.message || 'Không tải được dữ liệu khóa học.');
          setCourses(null);
          return;
        }
        const contents = result.data.filter((course) => course.creatorResourceKind === 'CONTENT');
        setCourses(contents);
        setErrorMessage('');
        void loadPendingQaCount(contents);
      } catch {
        setErrorMessage('Không tải được dữ liệu khóa học. Hãy thử tải lại trang.');
        setCourses(null);
      } finally {
        setLoading(false);
      }
    };

    void fetchCourses();
  }, [loadPendingQaCount]);

  const overviewStats = useMemo(() => {
    const availableCourses = courses ?? [];
    const total = availableCourses.length;
    const published = availableCourses.filter((course) => course.status === 'PUBLISHED').length;
    const draft = availableCourses.filter((course) => (course.status || 'DRAFT') === 'DRAFT').length;
    const totalEnrollments = availableCourses.reduce((acc, course) => acc + (course.enrollmentCount ?? 0), 0);
    return { total, published, draft, totalEnrollments };
  }, [courses]);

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
            <Link href="/creator/studio/contents/create">
              <BookOpen className="mr-2 size-4" />
              Tạo Content
            </Link>
          </Button>
        }
      />

      {errorMessage && (
        <StatusMessage type="error" message={errorMessage} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <MetricCard
          label="Tổng Content"
          value={loading ? '...' : courses === null ? '0' : overviewStats.total.toLocaleString('vi-VN')}
          hint={courses === null && !loading ? 'Không tải được dữ liệu Content.' : `${overviewStats.published} đã xuất bản · ${overviewStats.draft} bản nháp`}
          icon={<BookOpen className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Lượt ghi danh"
          value={loading ? '...' : courses === null ? '0' : overviewStats.totalEnrollments.toLocaleString('vi-VN')}
          hint={courses === null && !loading ? 'Không tải được dữ liệu lượt ghi danh.' : 'Tổng lượt ghi danh'}
          icon={<Users className="size-5" />}
          tone="primary"
        />
      </div>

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
                Phản hồi câu hỏi Q&A từ học viên về Content đã xuất bản.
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
                    {loadingQaCount ? 'Đang kiểm tra...' : `${pendingQaCount ?? 0} câu hỏi đang chờ`}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant={(pendingQaCount ?? 0) > 0 ? 'default' : 'outline'} className="rounded-xl font-semibold">
                <Link href="/creator/studio/qa">
                  Xem Q&A <ArrowRight className="ml-1 size-3" />
                </Link>
              </Button>
            </div>

          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-white/50 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Nội dung cập nhật gần đây</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Mở trình biên tập để hoàn thiện, xem trước và xuất bản.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="rounded-xl text-xs font-bold hover:bg-white/60">
              <Link href="/creator/studio/contents">
                Xem tất cả <ArrowRight className="ml-1 size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {loading ? (
              <LoadingState title="Đang tải danh sách Content..." />
            ) : courses === null ? (
              <p role="status" className="text-sm text-muted-foreground">Không tải được danh sách Content. Hãy tải lại trang để thử lại.</p>
            ) : recentCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Chưa có Content"
                description="Tạo bài học video hoặc bài đọc/PDF đầu tiên cho learner."
                actionLabel="Tạo Content"
                actionHref="/creator/studio/contents/create"
              />
            ) : (
              recentCourses.map((course) => (
                <Link key={course.id} href={`/creator/studio/contents/${course.id}`} className="block">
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
          { href: '/creator/studio/learning-analytics', title: 'Hoạt động theo lộ trình', description: 'Theo dõi lượt học theo lộ trình và câu hỏi trên Content.', icon: Users },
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
