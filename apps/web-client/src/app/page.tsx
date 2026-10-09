import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, FileText, Search, UserRound } from 'lucide-react';
import { getPublicLearningPathCatalogAction } from '@/app/actions/learning';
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
import type { LearningPathCatalogDto } from '@lms/types';
import { catalogPathHref, learningPathCoverageLabel } from '@/lib/learning-path-catalog-ui';
import { withNestedReturnIntent } from '@/lib/return-intent';

const TERM_LABELS: Record<string, string> = {
  'distributed-systems': 'Hệ thống phân tán',
  html: 'HTML',
  http: 'HTTP',
  java: 'Java',
  javascript: 'JavaScript',
  jdk: 'JDK',
  jvm: 'JVM',
  microservices: 'Microservices',
  operations: 'Vận hành',
  postgresql: 'PostgreSQL',
  programming: 'Lập trình',
  rest: 'REST',
  'relational-database': 'Cơ sở dữ liệu quan hệ',
  'spring-boot': 'Spring Boot',
  'spring-data-jpa': 'Spring Data JPA',
  'spring-mvc': 'Spring MVC',
  sql: 'SQL',
  'system-design': 'Thiết kế hệ thống',
  web: 'Web',
  'web-apis': 'Web API',
};

function readableTerm(value: string): string {
  return TERM_LABELS[value.toLowerCase()]
    ?? value.replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase('vi-VN'));
}

function pathModeLabel(path: LearningPathCatalogDto): string | null {
  const mode = path.version.selection?.mode;
  if (mode === 'KNOWLEDGE') return 'Học và ôn';
  if (mode === 'INTERVIEW') return 'Luyện phỏng vấn';
  return null;
}

function hasAvailableContent(path: LearningPathCatalogDto): boolean {
  return path.version.sections.some((section) => section.modules.some((module) =>
    module.canStart || module.references.some((reference) => reference.status === 'PUBLISHED' || reference.status === 'RETIRED'),
  ));
}

function LearningPathCard({ path }: { path: LearningPathCatalogDto }) {
  const version = path.version;
  const topics = version.selection?.topicKey
    ? [readableTerm(version.selection.topicKey)]
    : version.technologyKeys.slice(0, 3).map(readableTerm);
  const audience = version.selection?.roleKey
    ? readableTerm(version.selection.roleKey)
    : version.audience[0];
  const mode = pathModeLabel(path);

  return (
    <Card className="glass-panel glass-card-hover flex h-full flex-col rounded-2xl border-white/70 shadow-xs transition-all">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {mode ? <Badge variant="secondary">{mode}</Badge> : null}
          {topics.map((topic) => <Badge key={topic} variant="outline">{topic}</Badge>)}
        </div>
        <CardTitle className="text-xl leading-snug">{version.titleVi || version.title}</CardTitle>
        <CardDescription className="line-clamp-3 leading-relaxed">{version.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-3">
        {audience ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">Phù hợp với: </span>{audience}
          </p>
        ) : null}
        <p className="text-sm leading-relaxed text-muted-foreground">
          {learningPathCoverageLabel(version.coverage.status, version.coverage.supportedModuleCount, version.coverage.totalModuleCount)}
        </p>
        {version.notice ? <p className="text-sm leading-relaxed text-amber-800">{version.notice}</p> : null}
      </CardContent>
      <CardFooter>
        <Button asChild variant="outline" className="w-full">
          <Link href={catalogPathHref(path.key, version.version, '/', version.selection ?? undefined)}>Xem lộ trình</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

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

async function LearningPathSection() {
  const result = await getPublicLearningPathCatalogAction().catch(() => null);
  const paths = result?.success && result.data ? result.data.filter(hasAvailableContent) : null;
  const error = !result
    ? 'Không thể kết nối tới danh mục lộ trình học.'
    : result.success
      ? null
      : result.message || 'Chưa tải được danh mục lộ trình học.';

  return (
    <section className="space-y-6" aria-labelledby="learning-paths-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h2 id="learning-paths-title" className="text-h2">Lộ trình học theo chủ đề</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Xem chủ đề, đối tượng phù hợp và phạm vi nội dung đã công bố trước khi chọn lộ trình.
          </p>
        </div>
        <Button asChild variant="ghost" className="shrink-0">
          <Link href="/search"><Search aria-hidden="true" />Tìm nội dung</Link>
        </Button>
      </div>

      {paths === null ? (
        <div className="space-y-3" role="alert">
          <ErrorState compact title="Chưa tải được lộ trình học" description={error} />
          <HomeRetryButton />
        </div>
      ) : paths.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có lộ trình với nội dung học khả dụng"
          description="Danh mục sẽ hiển thị lộ trình khi có phần học công khai. Bạn vẫn có thể xem toàn bộ danh mục."
          action={<Button asChild variant="outline"><Link href="/learning-packs">Xem danh mục lộ trình</Link></Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paths.slice(0, 6).map((path) => <LearningPathCard key={`${path.key}-${path.version.version}`} path={path} />)}
        </div>
      )}
    </section>
  );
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
          <h1 className="text-display font-extrabold tracking-tight text-foreground">Học theo lộ trình NEXEDU</h1>
          <p className="max-w-2xl text-body font-medium leading-relaxed text-muted-foreground">
            Chọn chủ đề và lộ trình phù hợp với điều bạn muốn học. Kiến thức nền được cung cấp miễn phí; nội dung Creator là lựa chọn học sâu hơn, có thể miễn phí hoặc trả phí.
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

      <Suspense fallback={<LoadingState compact title="Đang tải lộ trình học..." />}>
        <LearningPathSection />
      </Suspense>
      <Suspense fallback={<LoadingState compact title="Đang tải nội dung Creator..." />}>
        <CreatorSection />
      </Suspense>
    </PublicPageShell>
  );
}
