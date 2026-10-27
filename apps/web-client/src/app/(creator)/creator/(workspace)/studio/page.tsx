'use client';
import { scheduleTask } from '@/lib/schedule-task';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  Inbox,
  MessageSquare,
  PlusCircle,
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
import { getCreatorGoalPacksAction, getInstructorCoursesAction, type CourseDto, type CreatorGoalPackDto } from '@/app/actions/instructor';
import { getCreatorPackOverview } from '@/lib/creator/creator-content-overview';
import { getPracticalReviewQueueAction } from '@/app/actions/learning';
import { listQuestionsAction } from '@/app/actions/qa';

function formatDate(value?: string) {
  if (!value) return 'Chưa cập nhật';
  return new Date(value).toLocaleDateString('vi-VN');
}

export default function InstructorStudioHomePage() {
  const [courses, setCourses] = useState<CourseDto[] | null>(null);
  const [creatorPacks, setCreatorPacks] = useState<CreatorGoalPackDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingCreatorPacks, setLoadingCreatorPacks] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [creatorPacksError, setCreatorPacksError] = useState('');
  const [pendingReviewsCount, setPendingReviewsCount] = useState<number | null>(null);
  const [pendingQaCount, setPendingQaCount] = useState<number | null>(null);
  const [loadingWorkQueue, setLoadingWorkQueue] = useState(false);

  const loadWorkQueue = useCallback(async (courseList: CourseDto[]) => {
    setLoadingWorkQueue(true);
    try {
      const reviewRes = await getPracticalReviewQueueAction(25);
      if (reviewRes.success && Array.isArray(reviewRes.data)) {
        setPendingReviewsCount(reviewRes.data.length);
      } else {
        setPendingReviewsCount(0);
      }
    } catch {
      setPendingReviewsCount(0);
    }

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
      setLoadingWorkQueue(false);
    }
  }, []);

  const loadCreatorPacks = useCallback(async () => {
    setLoadingCreatorPacks(true);
    setCreatorPacksError('');
    try {
      const result = await getCreatorGoalPacksAction();
      if (!result.success || !result.data) {
        setCreatorPacks(null);
        setCreatorPacksError(result.message || 'Không xác minh được nội dung kiến thức đã chia sẻ.');
        return;
      }
      setCreatorPacks(result.data);
    } catch {
      setCreatorPacks(null);
      setCreatorPacksError('Không tải được nội dung kiến thức. Hãy thử lại.');
    } finally {
      setLoadingCreatorPacks(false);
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
        setCourses(result.data);
        setErrorMessage('');
        void loadWorkQueue(result.data);
      } catch {
        setErrorMessage('Không tải được dữ liệu khóa học. Hãy thử tải lại trang.');
        setCourses(null);
      } finally {
        setLoading(false);
      }
    };

    void fetchCourses();
  }, []);

  useEffect(() => {
    return scheduleTask(() => void loadCreatorPacks());
  }, [loadCreatorPacks]);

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

  const creatorPackOverview = useMemo(() => getCreatorPackOverview(creatorPacks), [creatorPacks]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Tổng quan Creator"
        description="Theo dõi nội dung, lượt ghi danh và các việc cần xử lý để kênh của bạn vận hành trơn tru."
        variant="workspace"
        actions={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="rounded-xl font-bold shadow-xs">
              <Link href="/creator/studio/courses/create">
                <BookOpen className="mr-2 size-4" />
                Tạo nội dung Course
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl bg-white/70 font-bold shadow-xs">
              <Link href="/creator/studio/courses/create">
                <PlusCircle className="mr-2 size-4" />
                Tạo tài nguyên
              </Link>
            </Button>
          </div>
        }
      />

      {errorMessage && (
        <StatusMessage type="error" message={errorMessage} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <MetricCard
          label="Tổng khóa học"
          value={loading ? '...' : courses === null ? '0' : overviewStats.total.toLocaleString('vi-VN')}
          hint={courses === null && !loading ? 'Không tải được dữ liệu khóa học.' : `${overviewStats.published} đã xuất bản · ${overviewStats.draft} bản nháp`}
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
                Phản hồi thắc mắc Q&A và chấm bài thực hành để đảm bảo cam kết hỗ trợ người học.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/60 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <MessageSquare className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Câu hỏi Q&A chưa trả lời</p>
                  <p className="text-xs text-slate-500">
                    {loadingWorkQueue ? 'Đang kiểm tra...' : `${pendingQaCount ?? 0} câu hỏi đang chờ`}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant={(pendingQaCount ?? 0) > 0 ? 'default' : 'outline'} className="rounded-xl font-semibold">
                <Link href="/creator/studio/qa">
                  Xem Q&A <ArrowRight className="ml-1 size-3" />
                </Link>
              </Button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/60 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Bài thực hành chờ chấm</p>
                  <p className="text-xs text-slate-500">
                    {loadingWorkQueue ? 'Đang kiểm tra...' : `${pendingReviewsCount ?? 0} bài nộp đang chờ`}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant={(pendingReviewsCount ?? 0) > 0 ? 'default' : 'outline'} className="rounded-xl font-semibold">
                <Link href="/creator/studio/reviews">
                  Chấm bài <ArrowRight className="ml-1 size-3" />
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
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
                title="Chưa có Course"
                description="Tạo Course để cung cấp nội dung học có cấu trúc hoặc bắt đầu bằng một video đơn."
                actionLabel="Tạo nội dung Course"
                actionHref="/creator/studio/courses/create"
              />
            ) : (
              recentCourses.map((course) => (
                <Link key={course.id} href={`/creator/studio/courses/${course.id}?step=1`} className="block">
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
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="flex flex-col gap-3 border-b border-white/50 pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Pack lịch sử</CardTitle>
              <CardDescription className="mt-1 text-xs text-muted-foreground">
                Nội dung Pack hiện có được giữ để phục vụ lịch sử và bảo trì; nội dung mới tạo trong Course.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="rounded-xl bg-white/70 font-semibold shadow-xs">
              <Link href="/creator/studio/learning-packs">Quản lý Pack lịch sử</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {loadingCreatorPacks ? (
              <LoadingState title="Đang tải nội dung kiến thức..." />
            ) : creatorPacksError ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p role="status" className="text-sm text-muted-foreground">{creatorPacksError}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void loadCreatorPacks()} disabled={loadingCreatorPacks}>
                  Thử tải lại
                </Button>
              </div>
            ) : creatorPackOverview.rows.length === 0 ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  {creatorPackOverview.publishedPackCount === 0
                    ? 'Chưa có Pack lịch sử hoặc bản nháp cần bảo trì.'
                    : 'Không có Pack lịch sử hoặc bản nháp đang hoạt động.'}
                </p>
                <Button asChild size="sm" className="rounded-xl font-semibold">
                  <Link href="/creator/studio/courses/create">Tạo nội dung Course</Link>
                </Button>
              </div>
            ) : (
              <>
                <p className="text-xs font-semibold text-muted-foreground">
                  {creatorPackOverview.publishedPackCount === null ? 'Chưa xác minh được số pack public.' : `${creatorPackOverview.publishedPackCount} pack đang public`}
                </p>
                <ul className="divide-y divide-border/70">
                  {creatorPackOverview.rows.map((pack) => (
                    <li key={pack.id}>
                      <Link
                        href={pack.status === 'DRAFT'
                          ? `/creator/studio/learning-packs?versionId=${encodeURIComponent(pack.id)}`
                          : `/learning-packs/${encodeURIComponent(pack.packKey)}`}
                        className="flex flex-col gap-1 rounded-lg px-3 py-3 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="truncate text-sm font-semibold text-foreground">{pack.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {pack.status === 'PUBLISHED' ? 'Public' : 'Bản nháp'} · {pack.unitCount} Unit{pack.unitCount === 1 ? '' : 's'} · {formatDate(pack.updatedAt)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[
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
