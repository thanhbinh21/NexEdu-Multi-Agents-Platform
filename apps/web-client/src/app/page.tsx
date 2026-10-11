import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileText,
  Layers,
  Network,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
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
import type { Roadmap } from '@lms/types';
import { withNestedReturnIntent } from '@/lib/return-intent';
import { RoadmapContinue } from '@/components/roadmap/roadmap-continue';
import { getRoadmapKindTheme } from '@/components/roadmap/roadmap-tech-theme';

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
        <CardDescription className="line-clamp-3 leading-relaxed">
          {course.description || 'Thông tin nội dung do Creator công bố tại trang khóa học.'}
        </CardDescription>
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
          <span>
            {availableTypes.size
              ? `Tài liệu học: ${[...availableTypes]
                  .map((type) => (type === 'VIDEO' ? 'video' : type === 'ARTICLE' ? 'bài đọc' : 'nội dung'))
                  .join(', ')}.`
              : 'Xem tài liệu học tại trang khóa học.'}
          </span>
        </p>
        <p className="border-t border-border/70 pt-3">{supportSummary}</p>
      </CardContent>
      <CardFooter className="flex items-center justify-between gap-3">
        <p className="font-bold text-foreground">
          {isFree
            ? 'Miễn phí'
            : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(price)}
        </p>
        <Button asChild variant="outline">
          <Link
            href={withNestedReturnIntent(
              `/courses/${encodeURIComponent(course.slug)}${detail?.activeVersionId ? `?resourceVersionId=${encodeURIComponent(detail.activeVersionId)}` : ''}`,
              '/',
            )}
          >
            Xem nội dung
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

function FeaturedRoadmapCard({ roadmap }: { roadmap: Roadmap }) {
  const isSupported = roadmap.status === 'SUPPORTED';
  const isRole = roadmap.kind === 'ROLE_BASED';
  const theme = getRoadmapKindTheme(roadmap.slug, roadmap.kind);
  const ThemeIcon = theme.icon;

  return (
    <article className="flex h-full">
      <Link
        href={`/roadmaps/${roadmap.slug}`}
        className={`group relative flex w-full flex-col justify-between rounded-2xl border ${theme.borderClass} bg-card/90 p-5 shadow-xs backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badgeClass}`}
              >
                <ThemeIcon className="size-3" aria-hidden="true" />
                {isRole ? 'Nghề nghiệp' : 'Kỹ năng'}
              </span>
            </div>
            <Badge
              variant="outline"
              className={
                isSupported
                  ? 'border-emerald-600/30 bg-emerald-50 text-emerald-900 text-xs font-semibold'
                  : 'border-amber-600/30 bg-amber-50 text-amber-900 text-xs font-semibold'
              }
            >
              <span
                className={`mr-1.5 size-1.5 rounded-full ${isSupported ? 'bg-emerald-600' : 'bg-amber-600'}`}
                aria-hidden="true"
              />
              {isSupported ? 'Đã hỗ trợ' : 'Bản xem trước'}
            </Badge>
          </div>

          <h3 className="text-lg font-bold text-foreground transition-colors group-hover:text-primary">
            {roadmap.title}
          </h3>

          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {roadmap.description}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {roadmap.scope.inScope.slice(0, 3).map((topic) => (
              <span
                key={topic}
                className="rounded-md bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-foreground/80"
              >
                {topic}
              </span>
            ))}
            {roadmap.scope.inScope.length > 3 && (
              <span className="rounded-md bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                +{roadmap.scope.inScope.length - 3}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <span>{roadmap.placements.length} chủ đề</span>
            {roadmap.branches.length > 0 && (
              <>
                <span>·</span>
                <span>{roadmap.branches.length} nhánh</span>
              </>
            )}
          </span>
          <span className="flex items-center gap-1 font-semibold text-primary transition-transform group-hover:translate-x-0.5">
            Xem lộ trình
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </span>
        </div>
      </Link>
    </article>
  );
}

async function FeaturedRoadmapsSection() {
  const result = await getRoadmapCatalog();
  if (!result.success || !result.data) {
    return null;
  }

  const { roadmaps } = result.data.dataset;
  const roleRoadmaps = roadmaps.filter((r) => r.kind === 'ROLE_BASED').slice(0, 3);
  const skillRoadmaps = roadmaps.filter((r) => r.kind === 'SKILL_BASED').slice(0, 3);

  return (
    <section className="space-y-8" aria-labelledby="featured-roadmaps-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
            <Route className="size-3.5" aria-hidden="true" />
            Lộ trình tiêu biểu
          </div>
          <h2 id="featured-roadmaps-title" className="text-h2 font-bold tracking-tight text-foreground">
            Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng mục tiêu
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Mỗi lộ trình được cấu trúc theo dạng cây kiến thức phân cấp rõ ràng: cốt lõi (Required), khuyến nghị (Recommended) và mở rộng (Optional).
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0 font-semibold">
          <Link href="/roadmaps">
            Xem tất cả {roadmaps.length} lộ trình
            <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      <div className="space-y-6">
        <div>
          <h3 className="mb-4 text-base font-bold text-foreground flex items-center gap-2">
            <Route className="size-4 text-primary" aria-hidden="true" />
            Lộ trình nghề nghiệp (Role-based)
          </h3>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {roleRoadmaps.map((roadmap) => (
              <FeaturedRoadmapCard key={roadmap.id} roadmap={roadmap} />
            ))}
          </div>
        </div>

        <div className="pt-2">
          <h3 className="mb-4 text-base font-bold text-foreground flex items-center gap-2">
            <Layers className="size-4 text-indigo-600" aria-hidden="true" />
            Lộ trình kỹ năng chuyên sâu (Skill-based)
          </h3>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {skillRoadmaps.map((roadmap) => (
              <FeaturedRoadmapCard key={roadmap.id} roadmap={roadmap} />
            ))}
          </div>
        </div>
      </div>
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
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <BookOpen className="size-3.5" aria-hidden="true" />
            Nội dung Creator
          </div>
          <h2 id="creator-content-title" className="text-h2 font-bold tracking-tight text-foreground">
            Học kinh nghiệm thực tế từ các chuyên gia
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Nội dung chuyên sâu do Creator xuất bản. Minh bạch về giá, tài liệu học và điều kiện hỗ trợ cụ thể trên từng khóa học.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0 font-semibold">
          <Link href="/courses">Xem tất cả nội dung Creator</Link>
        </Button>
      </div>

      {courses === null ? (
        <div className="space-y-3" role="alert">
          <ErrorState
            compact
            title="Chưa tải được nội dung Creator"
            description={!result ? 'Không thể kết nối tới danh mục nội dung.' : result.message || 'Danh mục nội dung hiện không khả dụng.'}
          />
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
    <PublicPageShell mainClassName="space-y-16 py-8 md:space-y-24 md:py-12">
      <Suspense fallback={null}>
        <InstructorRequestFlash />
      </Suspense>

      {/* Hero Section */}
      <RoadmapContinue />
      <section className="relative overflow-hidden rounded-3xl border border-white/80 bg-white/40 p-6 shadow-sm backdrop-blur-md md:p-12 lg:p-16">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary shadow-2xs">
              <Compass className="size-4" aria-hidden="true" />
              Nền tảng học công nghệ theo lộ trình chuẩn hóa
            </div>

            <h1 className="text-display font-extrabold tracking-tight text-foreground text-balance">
              Định hướng sự nghiệp công nghệ với <span className="text-primary">lộ trình chuẩn hóa</span>
            </h1>

            <p className="max-w-2xl text-base md:text-lg font-medium leading-relaxed text-muted-foreground text-pretty">
              Khám phá bản đồ tri thức nghề nghiệp và kỹ năng thực tế. Hiểu bản chất từng chủ đề bằng tiếng Việt, học tài nguyên miễn phí được tuyển chọn và mở rộng chuyên sâu cùng Creator.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <HomeLearningCta />
              <Button asChild variant="outline" size="lg" className="font-semibold bg-background/80 hover:bg-background">
                <Link href="/courses">
                  <BookOpen className="size-4 mr-2" aria-hidden="true" />
                  Nội dung từ Creator
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg" className="font-semibold text-muted-foreground hover:text-foreground">
                <Link href="/roadmaps#roadmap-search">
                  <Search className="size-4 mr-2" aria-hidden="true" />
                  Tìm kiếm chủ đề
                </Link>
              </Button>
            </div>
          </div>

          {/* Visual Roadmap Preview Diagram snippet */}
          <div className="relative flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm backdrop-blur-sm">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <span className="flex items-center gap-2 text-xs font-bold text-primary">
                <Network className="size-4" aria-hidden="true" />
                Mẫu cấu trúc lộ trình tiêu chuẩn
              </span>
              <Badge variant="outline" className="border-emerald-600/30 bg-emerald-50 text-emerald-900 text-[11px] font-semibold">
                Chuẩn hóa
              </Badge>
            </div>

            <div className="space-y-3 py-1">
              {/* Milestone 1 */}
              <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-foreground mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="flex size-4 items-center justify-center rounded bg-primary/10 font-mono text-[10px] text-primary">01</span>
                    Nền tảng cốt lõi
                  </span>
                  <span className="text-[11px] text-blue-800 font-medium">Bắt buộc</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                  <span className="rounded bg-muted/60 px-2 py-0.5">HTTP & Web API</span>
                  <span className="rounded bg-muted/60 px-2 py-0.5">Cấu trúc dữ liệu</span>
                  <span className="rounded bg-muted/60 px-2 py-0.5">Git & Linux</span>
                </div>
              </div>

              {/* Connector line */}
              <div className="flex justify-center -my-1">
                <div className="h-4 w-0.5 bg-primary/40" />
              </div>

              {/* Milestone 2 */}
              <div className="rounded-xl border border-primary/40 bg-primary/[0.03] p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-foreground mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="flex size-4 items-center justify-center rounded bg-primary/10 font-mono text-[10px] text-primary">02</span>
                    Chuyên môn & Ngôn ngữ
                  </span>
                  <span className="text-[11px] text-sky-900 font-medium">Khuyến nghị</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs text-foreground/80">
                  <span className="rounded border border-primary/30 bg-background px-2 py-0.5 font-medium">Java / Node.js / Python</span>
                  <span className="rounded border border-primary/30 bg-background px-2 py-0.5 font-medium">Cơ sở dữ liệu SQL</span>
                </div>
              </div>

              {/* Connector line */}
              <div className="flex justify-center -my-1">
                <div className="h-4 w-0.5 bg-primary/40" />
              </div>

              {/* Milestone 3 */}
              <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-foreground mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="flex size-4 items-center justify-center rounded bg-primary/10 font-mono text-[10px] text-primary">03</span>
                    Thực chiến & Triển khai
                  </span>
                  <span className="text-[11px] text-slate-800 font-normal">Tùy chọn</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                  <span className="rounded bg-muted/60 px-2 py-0.5">Docker & CI/CD</span>
                  <span className="rounded bg-muted/60 px-2 py-0.5">Kiến trúc Microservices</span>
                </div>
              </div>
            </div>

            <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground text-center">
              Mỗi chủ đề có phần tóm lược tiếng Việt, ví dụ minh họa và tài nguyên chính thức.
            </p>
          </div>
        </div>
      </section>

      {/* Core Values / Triết lý giáo dục */}
      <section className="space-y-10" aria-labelledby="core-values-title">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Triết lý đào tạo
          </div>
          <h2 id="core-values-title" className="text-h2 font-bold tracking-tight text-foreground">
            Tại sao nên học theo lộ trình cùng NexEdu?
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
            Học lập trình không phải là xem hàng trăm video ngẫu nhiên. NexEdu xây dựng một khung học tập rõ ràng, giúp bạn biết mình đang ở đâu và cần đi tiếp về đâu.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Network,
              title: 'Cấu trúc chuẩn hóa',
              desc: 'Phân định rõ ràng giữa kiến thức cốt lõi (Required), công nghệ khuyến nghị (Recommended) và tùy chọn mở rộng (Optional).',
            },
            {
              icon: FileText,
              title: 'Tri thức cốt lõi tiếng Việt',
              desc: 'Tóm lược bản chất khái niệm ngắn gọn, chuẩn xác, kèm giải thích thực tế và câu hỏi ôn tập không bị rào cản ngoại ngữ.',
            },
            {
              icon: Compass,
              title: 'Tài nguyên mở tuyển chọn',
              desc: 'Liên kết trực tiếp tới tài liệu chính thức, bài viết uy tín và video chất lượng cao từ các tổ chức công nghệ hàng đầu thế giới.',
            },
            {
              icon: BookOpen,
              title: 'Chuyên sâu từ Creator',
              desc: 'Tiếp cận các khóa học và case study thực tế từ những chuyên gia giàu kinh nghiệm trong ngành khi bạn muốn đào sâu.',
            },
          ].map((pillar) => (
            <div
              key={pillar.title}
              className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/80 p-6 shadow-xs backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-primary/40"
            >
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <pillar.icon className="size-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-foreground">{pillar.title}</h3>
              <p className="text-xs md:text-sm leading-relaxed text-muted-foreground">{pillar.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works: 4 steps */}
      <section className="space-y-10" aria-labelledby="how-it-works-title">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
            <Route className="size-3.5" aria-hidden="true" />
            Cách thức hoạt động
          </div>
          <h2 id="how-it-works-title" className="text-h2 font-bold tracking-tight text-foreground">
            Hành trình 4 bước chinh phục mục tiêu công nghệ
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
            Thiết kế đơn giản, tập trung vào năng lực tự học và phát triển chuyên môn bền vững.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01',
              title: 'Chọn mục tiêu',
              desc: 'Chọn lộ trình theo nghề nghiệp (Role-based) như Backend, Frontend, DevOps hoặc kỹ năng cụ thể (Skill-based).',
            },
            {
              step: '02',
              title: 'Khám phá sơ đồ',
              desc: 'Theo dõi toàn cảnh cây sơ đồ kiến thức, hiểu mối quan hệ tiên quyết và các nhánh rẽ công nghệ tương ứng.',
            },
            {
              step: '03',
              title: 'Đọc & Thực hành',
              desc: 'Đọc tóm lược tiếng Việt, tham khảo nguồn mở chính thức và trả lời câu hỏi ôn tập để củng cố kiến thức.',
            },
            {
              step: '04',
              title: 'Tự chủ tiến độ',
              desc: 'Đánh dấu tiến độ học tập, tùy biến các chủ đề quan tâm và học các khóa chuyên sâu cùng Creator.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="relative flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/80 p-6 shadow-xs backdrop-blur-sm"
            >
              <span className="font-mono text-2xl font-black text-primary/40">{item.step}</span>
              <h3 className="text-base font-bold text-foreground">{item.title}</h3>
              <p className="text-xs md:text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Roadmaps Section */}
      <Suspense fallback={<LoadingState compact title="Đang tải lộ trình tiêu biểu..." />}>
        <FeaturedRoadmapsSection />
      </Suspense>

      {/* Creator Content Section */}
      <Suspense fallback={<LoadingState compact title="Đang tải nội dung Creator..." />}>
        <CreatorSection />
      </Suspense>

      {/* Transparency & Commitments */}
      <section className="rounded-3xl border border-border/80 bg-card/70 p-8 shadow-xs backdrop-blur-sm md:p-12">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.5fr] lg:items-center">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-600/30 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Cam kết minh bạch
            </div>
            <h2 className="text-h2 font-bold tracking-tight text-foreground">
              Học tập thực chất, không ngộ nhận
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              NexEdu tôn trọng thời gian và nỗ lực của người học bằng thông tin minh bạch, không quảng cáo sai lệch.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                title: '100% Tri thức cốt lõi mở',
                desc: 'Mọi lộ trình và kiến thức nền tảng đều mở tự do cho mọi người học. Không giấu nội dung cơ bản sau tường phí.',
              },
              {
                title: 'Rõ ràng cam kết hỗ trợ',
                desc: 'Nội dung miễn phí hoạt động độc lập. Các khóa học trả phí từ Creator có cam kết hỗ trợ và điều khoản minh bạch.',
              },
              {
                title: 'Đánh giá năng lực thực tế',
                desc: 'Không hứa hẹn bao đậu việc làm hay cam kết đầu ra phi thực tế. Bạn tiến bộ nhờ năng lực tự học và rèn luyện có kỷ luật.',
              },
              {
                title: 'Nguồn tham khảo chuẩn xác',
                desc: 'Mỗi chủ đề đều có trích dẫn nguồn tài liệu gốc từ các tổ chức uy tín (MDN, Oracle, Python Software Foundation, RFC).',
              },
            ].map((item) => (
              <div key={item.title} className="flex flex-col gap-1.5 rounded-xl border border-border/60 bg-background/50 p-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <h3 className="font-semibold text-sm text-foreground">{item.title}</h3>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground ml-6">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-background p-8 text-center shadow-md md:p-14">
        <div className="max-w-2xl mx-auto space-y-5">
          <h2 className="text-h2 md:text-display font-extrabold tracking-tight text-foreground text-balance">
            Sẵn sàng làm chủ con đường công nghệ của bạn?
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground text-pretty">
            Bắt đầu từ một vai trò nghề nghiệp hoặc kỹ năng bạn muốn nâng cao. Khám phá miễn phí ngay hôm nay.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Button asChild size="lg" className="font-bold shadow-md shadow-primary/20">
              <Link href="/roadmaps">
                Khám phá Lộ trình ngay
                <ArrowRight className="size-4 ml-2" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="font-semibold bg-background/90">
              <Link href="/register">Tạo tài khoản miễn phí</Link>
            </Button>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
