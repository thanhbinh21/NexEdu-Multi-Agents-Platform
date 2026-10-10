import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, FileText, UserRound } from 'lucide-react';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { getPublicCourseDetailAction, getPublicCoursesAction } from '@/app/actions/instructor';
import { InstructorRequestFlash } from '@/components/home/InstructorRequestFlash';
import { HomeLearningCta } from '@/components/home/home-learning-cta';
import { HomeRetryButton } from '@/components/home/home-retry-button';

import { PublicPageShell } from '@/components/shared/public-page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import type { CourseCurriculumDto, CourseDto } from '@/app/actions/instructor/types';
import { withNestedReturnIntent } from '@/lib/return-intent';

function HomeCreatorCard({ course, detail }: { course: CourseDto; detail?: CourseCurriculumDto }) {
  const availableTypes = new Set(
    detail?.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => lesson.type).filter(Boolean)) ?? [],
  );
  const support = detail?.promise?.supportPromise;
  const supportSummary = support
    ? support.hasDirectSupport
      ? support.supportTermsSummary || 'Có hỗ trợ trực tiếp theo điều kiện của khóa học.'
      : detail?.creatorContent
        ? 'Không có hỗ trợ trực tiếp đi kèm theo nội dung Creator này.'
        : 'Không có cam kết hỗ trợ trực tiếp được công bố. Quyền Hỏi đáp của khóa học hiện hữu vẫn theo chính sách phiên bản và quyền truy cập.'
    : 'Xem điều kiện hỗ trợ tại trang khóa học.';
  const price = Number(detail?.price ?? course.price);
  const isFree = price <= 0;
  const author = detail?.instructor?.displayName;
  const targetLearner = detail?.promise?.targetLearners?.[0];

  return (
    <Card className="glass-panel glass-card-hover flex h-full flex-col rounded-2xl border-white/70 shadow-xs transition-all">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isFree ? 'secondary' : 'outline'}>{isFree ? 'Miễn phí' : 'Trả phí'}</Badge>
          {availableTypes.has('VIDEO') ? <Badge variant="outline">Video</Badge> : null}
          {availableTypes.has('ARTICLE') ? <Badge variant="outline">Bài đọc</Badge> : null}
        </div>
        <CardTitle className="text-xl leading-snug">{course.title}</CardTitle>
        <CardDescription className="line-clamp-3 leading-relaxed">{course.description || 'Thông tin nội dung do Creator công bố tại trang khóa học.'}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p className="flex items-start gap-2">
          <UserRound aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{author ? `Creator: ${author}` : 'Thông tin Creator xem tại trang khóa học.'}</span>
        </p>
        <p className="flex items-start gap-2">
          <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{targetLearner ? `Theo Creator, nội dung phù hợp với: ${targetLearner}` : 'Xem nội dung và đối tượng phù hợp tại trang khóa học.'}</span>
        </p>
        <p className="flex items-start gap-2">
          <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{availableTypes.size ? `Tài liệu học: ${[...availableTypes].map((type) => type === 'VIDEO' ? 'video' : type === 'ARTICLE' ? 'bài đọc' : 'nội dung').join(', ')}.` : 'Xem tài liệu học tại trang khóa học.'}</span>
        </p>
        <p className="border-t border-border/70 pt-3">{supportSummary}</p>
      </CardContent>
      <CardFooter className="flex items-center justify-between gap-3">
        <p className="font-bold text-foreground">{isFree ? 'Miễn phí' : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(price)}</p>
        <Button asChild variant="outline">
          <Link href={withNestedReturnIntent(
            `/courses/${encodeURIComponent(course.slug)}${detail?.activeVersionId ? `?resourceVersionId=${encodeURIComponent(detail.activeVersionId)}` : ''}`,
            '/',
          )}>Xem nội dung</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

async function KnowledgeSection() {
  const result = await getRoadmapCatalog();
  return <section className="space-y-5" aria-labelledby="knowledge-title"><h2 id="knowledge-title" className="text-h2">Khám phá Roadmap</h2><p>Chọn hướng nghề nghiệp hoặc một kỹ năng. Mở Item để học kiến thức cốt lõi và tài nguyên.</p><div className="flex flex-wrap gap-4"><Button asChild><Link href="/roadmaps?kind=ROLE_BASED">Role-based</Link></Button><Button asChild variant="outline"><Link href="/roadmaps?kind=SKILL_BASED">Skill-based</Link></Button></div>{result.success && result.data ? <ul className="grid gap-3 md:grid-cols-2">{result.data.dataset.roadmaps.filter(r => ['backend', 'frontend', 'java', 'python'].includes(r.slug)).map(r => <li key={r.id}><Link className="text-primary underline" href={`/roadmaps/${r.slug}?catalogRevision=${result.data!.catalogRevision}`}>{r.title}</Link></li>)}</ul> : <ErrorState compact title="Chưa tải được roadmap" description={result.message} />}</section>;
}

async function CreatorSection() {
  const result = await getPublicCoursesAction(1, 3).catch(() => null);
  const courses = result?.success ? result.data?.courses ?? [] : null;
  const details = courses?.length
    ? await Promise.all(courses.map((course) => getPublicCourseDetailAction(course.slug).catch(() => null)))
    : [];

  return (
    <section className="space-y-6" aria-labelledby="creator-content-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h2 id="creator-content-title" className="text-h2">Học kinh nghiệm thực tế từ Creator</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Nội dung theo chủ đề do Creator xuất bản; xem giá, tài liệu và điều kiện hỗ trợ cụ thể trên từng khóa học.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link href="/courses">Xem tất cả nội dung</Link>
        </Button>
      </div>

      {courses === null ? (
        <div className="space-y-3" role="alert">
          <ErrorState compact title="Chưa tải được nội dung Creator" description={!result ? 'Không thể kết nối tới danh mục nội dung.' : result.message || 'Danh mục nội dung hiện không khả dụng.'} />
          <HomeRetryButton />
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có nội dung Creator công khai"
          description="Khi Creator xuất bản nội dung, thông tin chủ đề và điều kiện sẽ xuất hiện tại đây."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course, index) => {
            const detailResult = details[index];
            const detail = detailResult?.success ? detailResult.data ?? undefined : undefined;
            return <HomeCreatorCard key={course.id} course={course} detail={detail} />;
          })}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  return (
    <PublicPageShell mainClassName="space-y-14 py-10 md:space-y-16 md:py-14">
      <Suspense fallback={null}>
        <InstructorRequestFlash />
      </Suspense>
      <section className="grid gap-7 border-b border-border/70 pb-10 md:pb-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="max-w-3xl space-y-4">
          <h1 className="text-display font-extrabold tracking-tight text-foreground">Học kiến thức nền theo lộ trình</h1>
          <p className="max-w-2xl text-body font-medium leading-relaxed text-muted-foreground">
            Khám phá kiến thức nền miễn phí theo điều bạn muốn học. Nội dung Creator là lựa chọn học sâu hơn, có thể miễn phí hoặc trả phí.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <HomeLearningCta />
          <Link href="/courses" className="inline-flex min-h-11 items-center gap-2 rounded-lg font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            Khám phá nội dung Creator
            <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <Suspense fallback={<LoadingState compact title="Đang tải kiến thức nền..." />}>
        <KnowledgeSection />
      </Suspense>
      <Suspense fallback={<LoadingState compact title="Đang tải nội dung Creator..." />}>
        <CreatorSection />
      </Suspense>
    </PublicPageShell>
  );
}
