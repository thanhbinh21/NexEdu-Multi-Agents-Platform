'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2, Menu, X } from 'lucide-react';
import { getEnrollmentStatusAction, getLearnDataAction, getMyCertificatesAction, type LearnDataDto } from '@/app/actions/learning';
import { getPublicCourseDetailAction, type CourseCurriculumDto } from '@/app/actions/instructor';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { EnrollButton } from '@/app/(public)/courses/[slug]/enroll-button';
import { CurriculumSidebar } from '@/components/learning/lesson/curriculum-sidebar';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { normalizeReturnIntent, withNestedReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { parseCreatorPathReturnContext } from '@/lib/creator/creator-path-reader-navigation';

type AccessFailure = 'NOT_ENROLLED' | 'REVOKED' | 'VERSION_CONFLICT' | 'OTHER';

export default function LearnLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const origin = normalizeReturnIntent(searchParams.get('returnTo'));
  const requestedVersion = searchParams.get('resourceVersionId');
  const resourceVersionId = requestedVersion && requestedVersion.length <= 160 ? requestedVersion : null;
  const creatorPathReturnContext = parseCreatorPathReturnContext(origin);
  const creatorPathReturnHref = creatorPathReturnContext ? origin : null;
  const creatorPathId = searchParams.get('creatorPathId') || undefined;
  const rawCreatorPathRevision = searchParams.get('creatorPathRevision');
  const creatorPathRevision = rawCreatorPathRevision !== null && /^\d{1,10}$/.test(rawCreatorPathRevision)
    ? Number(rawCreatorPathRevision)
    : undefined;
  const requestedQaQuestionId = searchParams.get('questionId');
  const isCreatorQaPreviewRequested = searchParams.get('creatorQaPreview') === '1';
  const isCreatorQaPreview = isCreatorQaPreviewRequested
    && Boolean(requestedQaQuestionId && /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(requestedQaQuestionId));
  const params = useParams();
  const courseId = params.courseId as string;
  const currentLesson = pathname?.match(/^\/learn\/([0-9a-f-]{36})\/lesson\/([a-z0-9_-]{1,160})$/i);
  const isCreatorContentEntry = Boolean(searchParams.get('creatorVersionId'));
  const learnPath = currentLesson && currentLesson[1]?.toLowerCase() === courseId.toLowerCase()
    ? `/learn/${courseId}/lesson/${currentLesson[2]}`
    : `/learn/${courseId}`;
  const learnQuery = new URLSearchParams();
  for (const key of ['resourceVersionId', 'creatorVersionId', 'creatorResourceKey', 'creatorPathId', 'creatorPathRevision']) {
    const value = searchParams.get(key);
    if (value) learnQuery.set(key, value);
  }
  if (isCreatorQaPreview && requestedQaQuestionId) {
    learnQuery.set('questionId', requestedQaQuestionId);
    learnQuery.set('creatorQaPreview', '1');
  }
  const continuationPath = learnQuery.size
    ? normalizeReturnIntent(`${learnPath}?${learnQuery.toString()}`) ?? learnPath
    : learnPath;
  const learnHref = withNestedReturnIntent(continuationPath, origin);
  const courseListHref = creatorPathReturnHref ?? withNestedReturnIntent('/creator-paths', origin);
  const { isAuthenticated, isLoading: authLoading } = useAppSelector((state) => state.auth);

  const [data, setData] = useState<LearnDataDto | null>(null);
  const [certificateNumber, setCertificateNumber] = useState<string | null>(null);
  const certificateRequestId = useRef(0);
  const [publicCourse, setPublicCourse] = useState<CourseCurriculumDto | null>(null);
  const [contentOrders, setContentOrders] = useState<OrderDto[] | null>(null);
  const [accessFailure, setAccessFailure] = useState<AccessFailure | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const useContentReader = isCreatorContentEntry || Boolean(data?.enrolled
    && data.course.id === courseId && data.course.creatorResourceKind === 'CONTENT');

  useEffect(() => { setIsHydrated(true); }, []);

  const fetchData = useCallback(async () => {
    const requestId = ++certificateRequestId.current;
    setCertificateNumber(null);
    setLoading(true);
    setError(null);
    setAccessFailure(null);
    setPublicCourse(null);
    setContentOrders(null);

    const learnDataResult = await getLearnDataAction(courseId, creatorPathId, creatorPathRevision);
    const lockedContent = learnDataResult?.success && learnDataResult.data?.course.creatorResourceKind === 'CONTENT'
      && !learnDataResult.data.enrolled;
    if (learnDataResult?.success && learnDataResult.data && !lockedContent) {
      const learnData = learnDataResult.data;
      setData(learnData);
      const pinnedCourseVersionId = learnData.course.courseVersionId;
      if (
        pinnedCourseVersionId
        && learnData.completionDecision?.outcome === 'COMPLETED'
        && learnData.course.completionPolicy?.certificateEligible !== false
      ) {
        void getMyCertificatesAction().then((certificateResult) => {
          if (requestId !== certificateRequestId.current || !certificateResult.success || !certificateResult.data) return;
          const certificate = certificateResult.data.find((item) =>
            item.status === 'ISSUED'
            && item.courseId === learnData.course.id
            && item.courseVersionId === pinnedCourseVersionId,
          );
          setCertificateNumber(certificate?.certificateNumber ?? null);
        }).catch(() => {
          if (requestId === certificateRequestId.current) setCertificateNumber(null);
        });
      }
    } else if (learnDataResult?.code === 401) {
      router.push(withReturnIntent('/login', learnHref));
      setData(null);
    } else if (learnDataResult?.code === 403 || lockedContent) {
      setData(null);
      const statusResult = await getEnrollmentStatusAction(courseId);
      if (statusResult.success && statusResult.data?.status === 'REVOKED') {
        setAccessFailure('REVOKED');
      } else if (statusResult.success && statusResult.data?.status === 'NOT_ENROLLED') {
        setAccessFailure('NOT_ENROLLED');
        const courseResult = await getPublicCourseDetailAction(courseId);
        if (courseResult.success && courseResult.data) {
          const course = courseResult.data;
          if (course.creatorResourceKind === 'CONTENT' && Number(course.price) > 0) {
            const orders = await getMyOrdersAction().catch(() => null);
            if (requestId !== certificateRequestId.current) return;
            if (orders?.success) setContentOrders(orders.data ?? []);
          }
          if (requestId !== certificateRequestId.current) return;
          setPublicCourse(course);
        } else setError('Không thể tải thông tin nội dung. Hãy thử lại.');
      } else {
        setAccessFailure('OTHER');
        setError('Chưa thể xác nhận quyền truy cập khóa học. Hãy tải lại hoặc thử lại sau.');
      }
    } else if (learnDataResult?.code === 409) {
      setData(null);
      setAccessFailure('VERSION_CONFLICT');
      setError('Phiên bản khóa học đã thay đổi. Hãy tải lại trang học để đồng bộ nội dung.');
    } else {
      setData(null);
      setAccessFailure('OTHER');
      setError('Không thể tải nội dung khóa học. Hãy kiểm tra kết nối rồi thử lại.');
    }

    setLoading(false);
  }, [courseId, creatorPathId, creatorPathRevision, learnHref, router]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      if (isCreatorQaPreviewRequested && !isCreatorQaPreview) return;
      router.push(withReturnIntent('/login', learnHref));
      return;
    }
    if (isCreatorContentEntry || isCreatorQaPreviewRequested) return;
    const timer = window.setTimeout(() => void fetchData(), 0);
    return () => window.clearTimeout(timer);
  }, [authLoading, courseId, fetchData, isAuthenticated, isCreatorContentEntry, isCreatorQaPreviewRequested, learnHref, router]);

  useEffect(() => {
    if (useContentReader || isCreatorQaPreviewRequested) return;
    const handleProgressUpdated = () => void fetchData();
    window.addEventListener('lms:learn-progress-updated', handleProgressUpdated);
    return () => window.removeEventListener('lms:learn-progress-updated', handleProgressUpdated);
  }, [fetchData, isCreatorQaPreviewRequested, useContentReader]);

  const continuation = origin ? <Link className="block px-4 py-3 text-sm font-semibold underline" href={origin}>Quay lại nhu cầu học</Link> : null;

  if (isCreatorQaPreviewRequested) {
    if (!isHydrated || authLoading) {
      return (
        <div className="glass-page flex min-h-screen items-center justify-center" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Đang mở bài học và hỏi đáp...</p>
          </div>
        </div>
      );
    }

    if (!isCreatorQaPreview) {
      return <div className="glass-page flex min-h-screen items-center justify-center px-4 text-center" role="alert">
        <p className="text-sm font-semibold text-foreground">Không thể xác nhận câu hỏi cần mở.</p>
      </div>;
    }

    if (!isAuthenticated) {
      return (
        <div className="glass-page flex min-h-screen items-center justify-center" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Đang mở bài học và hỏi đáp...</p>
          </div>
        </div>
      );
    }

    return <>{children}</>;
  }

  if (useContentReader) {
    if (!isHydrated || authLoading || !isAuthenticated) {
      return (
        <div className="glass-page flex min-h-screen items-center justify-center" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Đang mở Content...</p>
          </div>
        </div>
      );
    }

    return <>{children}</>;
  }

  if (authLoading || loading) {
    return (
      <div className="glass-page flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="size-10 animate-spin text-primary" />
          <p className="text-sm font-semibold text-muted-foreground">Đang tải không gian học tập...</p>
        </div>
      </div>
    );
  }

  if (accessFailure === 'REVOKED') {
    return (
      <div className="glass-page flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">{continuation}
        <p className="max-w-xl text-lg font-bold text-foreground">Quyền truy cập khóa học đã bị thu hồi. Thanh toán lại không tự khôi phục quyền học.</p>
        <p className="text-sm text-muted-foreground">Liên hệ hỗ trợ nếu bạn cho rằng đây là nhầm lẫn.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline"><Link href={withNestedReturnIntent('/support', origin)}>Liên hệ hỗ trợ</Link></Button>
          <Button variant="ghost" onClick={() => void fetchData()}>Kiểm tra lại</Button>
        </div>
      </div>
    );
  }

  if (accessFailure === 'NOT_ENROLLED') {
    if (publicCourse?.creatorResourceKind === 'CONTENT') {
      const price = Number(publicCourse.price || 0);
      const pendingOrder = contentOrders?.filter((order) => order.courseId === courseId && order.status !== 'REFUNDED')
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null;
      return (
        <div className="glass-page flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="w-full max-w-md space-y-4">
            <h1 className="text-2xl font-bold text-foreground">{publicCourse.title}</h1>
            <p className="text-sm text-muted-foreground">
              {price === 0 ? 'Ghi danh miễn phí để mở bài học.' : 'Mua Content để mở bài học. Quyền học được cấp sau khi xác nhận thanh toán.'}
            </p>
            {creatorPathReturnHref ? (
              <Button asChild><Link href={creatorPathReturnHref}>Quay lại Lộ trình Creator</Link></Button>
            ) : (
              <EnrollButton
                courseId={courseId}
                courseSlug={publicCourse.slug ?? courseId}
                courseTitle={publicCourse.title}
                isEnrolled={false}
                isFree={price === 0}
                price={price}
                resourceLabel="Content"
                pendingOrder={pendingOrder}
                isOrderHistoryAvailable={price === 0 || contentOrders !== null}
                returnToAfterLogin={learnHref}
                resourceVersionReviewRequired={Boolean(resourceVersionId && publicCourse.activeVersionId && resourceVersionId !== publicCourse.activeVersionId)}
                resourceVersionUnverified={Boolean(resourceVersionId && !publicCourse.activeVersionId)}
                currentResourceVersionId={publicCourse.activeVersionId}
                currentVersionNumber={publicCourse.activeVersionNumber}
                primaryLessonId={publicCourse.chapters.flatMap((chapter) => chapter.lessons)[0]?.id}
              />
            )}
          </div>
          <Button variant="ghost" onClick={() => void fetchData()}>Kiểm tra lại quyền học</Button>
          <Link href={origin ?? courseListHref} className="text-sm font-semibold text-muted-foreground hover:text-primary">
            {origin ? 'Quay lại trang trước' : 'Khám phá Lộ trình Creator'}
          </Link>
        </div>
      );
    }

    return (
      <div className="glass-page flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
        {continuation}
        <div className="max-w-md space-y-2">
          <h2 className="text-2xl font-extrabold text-foreground">{publicCourse?.title || 'Bạn chưa ghi danh khóa học này'}</h2>
          {error && !publicCourse ? (
            <p role="status" className="text-sm font-medium text-amber-800">
              {error} Chưa thể mở lựa chọn ghi danh; hãy thử lại trước khi tiếp tục.
            </p>
          ) : (
            <p className="text-sm font-medium text-muted-foreground">
              {publicCourse?.price === 0
                ? 'Khóa học miễn phí. Ghi danh tại trang khóa học để mở nội dung.'
                : typeof publicCourse?.price === 'number'
                  ? 'Xem giá và trạng thái đơn tại trang khóa học. Quyền học chỉ mở sau khi thanh toán được xác nhận.'
                  : 'Mở trang khóa học để xem cách ghi danh và điều kiện truy cập.'}
            </p>
          )}
        </div>
        {publicCourse ? (
          <Button asChild className="rounded-xl px-8 py-6 text-base font-bold shadow-lg shadow-primary/20">
            <Link href={creatorPathReturnHref ?? withNestedReturnIntent(
              publicCourse.slug ? `/courses/${encodeURIComponent(publicCourse.slug)}` : '/creator-paths',
              origin,
            )}>
              {creatorPathReturnHref ? 'Quay lại lộ trình Creator' : publicCourse.price === 0
                ? 'Xem khóa học và ghi danh miễn phí'
                : typeof publicCourse.price === 'number'
                  ? 'Xem giá và tiếp tục thanh toán'
                  : 'Xem khóa học và lựa chọn ghi danh'}
            </Link>
          </Button>
        ) : null}
        <Button variant="ghost" onClick={() => void fetchData()}>{error && !publicCourse ? 'Tải lại thông tin khóa học' : 'Kiểm tra lại quyền học'}</Button>
        <Link href={courseListHref} className="text-sm font-semibold text-muted-foreground hover:text-primary">Khám phá Lộ trình Creator</Link>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="glass-page flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">{continuation}
        <p className="max-w-xl text-lg font-bold text-foreground">{accessFailure === 'VERSION_CONFLICT' ? 'Phiên bản khóa học đã ghi danh không còn khả dụng.' : error || 'Không tìm thấy khóa học.'}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={() => void fetchData()}>Thử lại</Button>
          <Button asChild variant="ghost">
            <Link href={courseListHref}>Quay lại Lộ trình Creator</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!data.enrolled) {
    return (
      <div className="glass-page flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
        <div className="max-w-md space-y-2">
          <h2 className="text-2xl font-extrabold text-foreground">{data.course.title}</h2>
          <p className="text-sm font-medium text-muted-foreground">Bạn cần đăng ký khóa học trước khi bắt đầu học.</p>
        </div>
        <Button asChild className="rounded-xl px-8 py-6 text-base font-bold shadow-lg shadow-primary/20">
          <Link href={creatorPathReturnHref ?? withNestedReturnIntent(`/courses/${data.course.slug}`, origin)}>{creatorPathReturnHref ? 'Quay lại lộ trình Creator' : 'Xem khóa học và tiếp tục đăng ký'}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="glass-page flex h-screen overflow-hidden text-foreground">
      <aside className="glass-panel glass-shell-panel hidden w-[320px] shrink-0 flex-col border-r border-white/60 bg-white/75 backdrop-blur-md lg:flex">
        <div className="flex items-center gap-3 border-b border-white/60 px-4 py-3 bg-white/40">
          <Link href={creatorPathReturnHref ?? withNestedReturnIntent(`/courses/${data.course.slug}`, origin)} className="flex items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="size-4" />
            {creatorPathReturnHref ? 'Quay lại lộ trình Creator' : 'Quay lại khóa học'}
          </Link>
        </div>
        <div className="border-b border-white/60 px-4 py-3 bg-white/30">
          <h2 className="line-clamp-2 text-sm font-bold leading-tight text-foreground">{data.course.title}</h2>
        </div>
        <div className="min-h-0 flex-1">
          <CurriculumSidebar
            courseId={courseId}
            chapters={data.chapters}
            enrolled={data.enrolled}
            completedLessons={data.completedLessons}
            totalLessons={data.totalLessons}
            progressPercent={data.progressPercent}
            certificateNumber={certificateNumber}
            returnTo={origin}
          />
        </div>
      </aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" aria-label="Đóng giáo trình" onClick={() => setSidebarOpen(false)} />
          <aside className="glass-panel glass-shell-panel absolute inset-y-0 left-0 flex w-[min(320px,90vw)] flex-col bg-white/95 shadow-elevated">
            <div className="flex items-center justify-between border-b border-white/60 px-4 py-3">
              <h2 className="line-clamp-1 text-sm font-bold text-foreground">{data.course.title}</h2>
              <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(false)} aria-label="Đóng menu giáo trình" className="text-muted-foreground hover:bg-slate-100 hover:text-foreground">
                <X className="size-5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1">
              <CurriculumSidebar
                courseId={courseId}
                chapters={data.chapters}
                enrolled={data.enrolled}
                completedLessons={data.completedLessons}
                totalLessons={data.totalLessons}
                progressPercent={data.progressPercent}
                certificateNumber={certificateNumber}
                returnTo={origin}
                onNavigate={() => setSidebarOpen(false)}
              />
            </div>
          </aside>
        </div>
      ) : null}

      <main id="learn-scroll-region" className="flex flex-1 flex-col overflow-y-auto">
        <header className={cn('sticky top-0 z-30 flex items-center gap-3 border-b border-white/70 bg-white/70 px-4 py-2.5 backdrop-blur-xl shadow-xs')}>
          <Button variant="ghost" size="icon" className="shrink-0 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Mở giáo trình">
            <Menu className="size-5" />
          </Button>
          <div className="hidden items-center gap-2 lg:flex">
            <Link href="/dashboard" className="text-xs font-semibold text-muted-foreground hover:text-primary">Dashboard</Link>
            <span className="text-xs text-muted-foreground">/</span>
          </div>
          <p className="line-clamp-1 flex-1 text-sm font-bold text-foreground">{data.course.title}</p>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="text-xs font-bold text-emerald-700">{data.progressPercent}%</span>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${data.progressPercent}%` }} />
            </div>
          </div>
        </header>

        <div className="flex-1 px-4 py-6 md:px-8 lg:px-12">
          {continuation}{children}
        </div>
      </main>
    </div>
  );
}
