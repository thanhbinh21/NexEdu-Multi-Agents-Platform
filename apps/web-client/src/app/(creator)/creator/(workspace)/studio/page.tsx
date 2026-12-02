'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  FileText,
  Inbox,
  MessageSquare,
  TrendingUp,
  Users,
  Video,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { getCreatorQaInboxAction } from '@/app/actions/qa';
import { CreatorOverviewMetrics } from '@/components/creator-content/creator-overview-metrics';
import { CreatorOverviewPerformance } from '@/components/creator-content/creator-overview-performance';
import { useAppSelector } from '@/lib/redux/hooks';
import { scheduleTask } from '@/lib/schedule-task';

function formatDate(value?: string) {
  if (!value) return 'Chưa cập nhật';
  return new Date(value).toLocaleDateString('vi-VN');
}

const quickLinks = [
  {
    href: '/creator/studio/learners',
    title: 'Học viên',
    description: 'Xem tiến độ học viên theo Content.',
    icon: Users,
    tone: 'bg-blue-50 text-blue-600',
  },
  {
    href: '/creator/studio/analytics',
    title: 'Xem doanh thu',
    description: 'Theo dõi đơn hàng và doanh thu thực tế.',
    icon: TrendingUp,
    tone: 'bg-violet-50 text-violet-600',
  },
  {
    href: '/creator/studio/qa',
    title: 'Hỏi đáp learner',
    description: 'Xem câu hỏi chưa trả lời và mở đúng bài học.',
    icon: MessageSquare,
    tone: 'bg-emerald-50 text-emerald-600',
  },
];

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

    const fetchCourses = async () => {
      setLoading(true);
      setErrorMessage('');
      setCourses(null);
      try {
        const result = await getInstructorCoursesAction();
        if (generation !== courseGeneration.current) return;
        if (!result.success || !result.data) {
          setErrorMessage('Không tải được dữ liệu Content. Hãy thử tải lại.');
          return;
        }
        const ownedCourses = result.data.filter((course) => course.creatorResourceKind === 'CONTENT');
        setCourses(ownedCourses);
        setAsOf(new Date().toLocaleString('vi-VN'));
      } catch {
        if (generation === courseGeneration.current) setErrorMessage('Không tải được dữ liệu Content. Hãy thử tải lại.');
      } finally {
        if (generation === courseGeneration.current) setLoading(false);
      }
    };

    const cancel = scheduleTask(() => {
      void loadPendingQaCount();
      void fetchCourses();
    });
    return () => { cancel(); courseGeneration.current += 1; qaGeneration.current += 1; };
  }, [accountId, loadPendingQaCount, reloadVersion]);

  const recentCourses = useMemo(
    () =>
      [...(courses ?? [])]
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
        .slice(0, 4),
    [courses],
  );

  return (
    <div className="mx-auto max-w-[1480px] space-y-4 pb-6">
      <header className="relative isolate flex min-h-[104px] flex-col justify-between gap-4 overflow-hidden px-1 py-2 sm:flex-row sm:items-center">
        <div className="relative z-10 max-w-xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">Creator Studio</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px]">Tổng quan Creator</h1>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
            Theo dõi nội dung, lượt ghi danh và các việc cần xử lý để kênh của bạn vận hành trơn tru.
          </p>
        </div>

        <div className="pointer-events-none absolute right-44 top-1/2 hidden -translate-y-1/2 opacity-80 min-[1400px]:block" aria-hidden="true">
          <div className="absolute -left-5 -top-3 size-16 rounded-full bg-blue-200/35 blur-xl" />
          <svg viewBox="0 0 178 104" className="relative h-[104px] w-[178px]">
            <rect x="22" y="10" width="112" height="72" rx="9" fill="#ffffff" stroke="#8bb4ff" strokeWidth="3" />
            <path d="M29 23h98" stroke="#dbeafe" strokeWidth="2" />
            <circle cx="36" cy="17" r="2" fill="#60a5fa" />
            <circle cx="43" cy="17" r="2" fill="#a5b4fc" />
            <path d="M74 38v23l19-11.5L74 38Z" fill="#3b82f6" />
            <path d="M10 88h137l-13 8H22l-12-8Z" fill="#bfd5ff" />
            <rect x="139" y="44" width="29" height="26" rx="7" fill="#fff" stroke="#c7d2fe" strokeWidth="2" />
            <path d="M145 53h17M145 58h13M145 63h15" stroke="#7c83e8" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>

        <Button asChild className="relative z-10 shrink-0 rounded-xl px-4 font-semibold shadow-sm">
          <Link href="/creator/studio/contents/create">
            <BookOpen className="mr-2 size-4" />
            Tạo Content
          </Link>
        </Button>
      </header>

      {errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/75 px-4 py-3">
          <StatusMessage type="error" message={errorMessage} />
          <Button type="button" variant="outline" size="sm" onClick={() => setReloadVersion((value) => value + 1)}>
            Thử tải lại
          </Button>
        </div>
      )}

      <CreatorOverviewMetrics courses={courses} loading={loading} asOf={asOf} />

      <section className="grid gap-4 xl:grid-cols-[1.12fr_0.88fr]">
        <CreatorOverviewPerformance />

        <Card className="glass-panel h-full rounded-2xl border-white/80 !bg-white/55 !shadow-none">
          <CardHeader className="flex flex-row items-center gap-3 p-4 pb-3 sm:p-5 sm:pb-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600" aria-hidden="true">
              <Inbox className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Hàng việc cần xử lý</h2>
              <p className="mt-0.5 text-xs text-slate-500">Phản hồi câu hỏi Q&A về Content đã xuất bản.</p>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1 sm:p-5 sm:pt-1">
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white/65 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600" aria-hidden="true">
                  <MessageSquare className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">Câu hỏi Q&A chưa trả lời</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {loadingQaCount ? 'Đang kiểm tra…' : pendingQaCount === null ? 'Chưa tải được số câu hỏi' : pendingQaCount + ' câu hỏi đang chờ'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                {pendingQaCount === null && !loadingQaCount && (
                  <Button size="sm" variant="outline" onClick={() => void loadPendingQaCount()}>Thử tải lại số liệu</Button>
                )}
                <Button asChild size="sm" variant={(pendingQaCount ?? 0) > 0 ? 'default' : 'outline'} className="rounded-xl font-semibold">
                  <Link href="/creator/studio/qa">
                    Xem Q&A <ArrowRight className="ml-1 size-3" />
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <Card className="glass-panel rounded-2xl border-white/80 !bg-white/55 !shadow-none">
        <CardHeader className="flex flex-col gap-3 border-b border-slate-200/60 p-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Nội dung cập nhật gần đây</h2>
            <p className="mt-0.5 text-xs text-slate-500">Mở trình biên tập để hoàn thiện, xem trước và xuất bản.</p>
          </div>
          <Button variant="ghost" size="sm" asChild className="w-fit rounded-xl text-xs font-semibold hover:bg-white/70">
            <Link href="/creator/studio/contents">
              Xem tất cả <ArrowRight className="ml-1 size-3" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5 p-3 sm:p-4">
          {loading ? (
            <LoadingState title="Đang tải danh sách Content..." />
          ) : courses === null ? (
            <p role="status" className="rounded-xl bg-white/50 px-4 py-5 text-sm text-muted-foreground">
              Không tải được danh sách Content. Hãy tải lại trang để thử lại.
            </p>
          ) : recentCourses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Chưa có Content"
              description="Tạo Content đầu tiên bằng video hoặc bài đọc."
              actionLabel="Tạo Content"
              actionHref="/creator/studio/contents/create"
            />
          ) : (
            recentCourses.map((course) => {
              const ResourceIcon = course.contentFormat === 'VIDEO' ? Video : FileText;
              const enrollmentLabel = course.enrollmentCount == null
                ? 'Chưa có dữ liệu ghi danh'
                : course.enrollmentCount.toLocaleString('vi-VN') + ' lượt ghi danh';
              const lessonLabel = course.totalLessons == null
                ? 'Chưa có dữ liệu bài học'
                : course.totalLessons.toLocaleString('vi-VN') + ' bài học';

              return (
                <Link
                  key={course.id}
                  href={'/creator/studio/contents/' + course.id}
                  className="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/70 bg-white/55 px-3 py-2 transition-colors hover:border-blue-200 hover:bg-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:px-4"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600" aria-hidden="true">
                    <ResourceIcon className="size-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800 group-hover:text-blue-700">{course.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" />Cập nhật {formatDate(course.updatedAt || course.createdAt)}</span>
                      <span>{enrollmentLabel}</span>
                      <span>{lessonLabel}</span>
                    </div>
                  </div>
                  <StatusBadge status={course.status || 'DRAFT'} size="sm" className="hidden shrink-0 sm:inline-flex" />
                  <StatusBadge status={course.status || 'DRAFT'} size="sm" className="shrink-0 sm:hidden" />
                  <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" aria-hidden="true" />
                </Link>
              );
            })
          )}
        </CardContent>
      </Card>

      <section aria-label="Lối tắt Creator" className="grid gap-3 md:grid-cols-3">
        {quickLinks.map((item) => (
          <Link key={item.href} href={item.href} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
            <Card className="glass-panel h-full rounded-2xl border-white/80 !bg-white/55 !shadow-none transition-all duration-normal hover:-translate-y-0.5 hover:!bg-white/85">
              <CardContent className="flex min-h-[90px] items-center gap-3 p-4">
                <div className={'flex size-10 shrink-0 items-center justify-center rounded-xl ' + item.tone} aria-hidden="true">
                  <item.icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-800 group-hover:text-blue-700">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.description}</p>
                </div>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/70 text-slate-500 transition-colors group-hover:border-blue-200 group-hover:text-blue-600" aria-hidden="true">
                  <ArrowRight className="size-4" />
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
    </div>
  );
}
