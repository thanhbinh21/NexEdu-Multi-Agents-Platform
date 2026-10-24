import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileCode2,
  FileText,
  GraduationCap,
  Layers,
  Network,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { getPublicCourseDetailAction, getPublicCoursesAction } from '@/app/actions/instructor';
import { InstructorRequestFlash } from '@/components/home/InstructorRequestFlash';
import { HomeLearningCta } from '@/components/home/home-learning-cta';
import { HomeRetryButton } from '@/components/home/home-retry-button';
import { HeroInteractivePipeline } from '@/components/home/hero-interactive-pipeline';
import { PublicPageShell } from '@/components/shared/public-page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import type { CourseCurriculumDto, CourseDto } from '@/app/actions/instructor/types';
import type { Roadmap } from '@lms/types';
import { withNestedReturnIntent } from '@/lib/return-intent';
import { RoadmapContinue } from '@/components/roadmap/learner/roadmap-continue';
import { getRoadmapKindTheme } from '@/components/roadmap/reader/roadmap-tech-theme';

function HomeCreatorCard({ course, detail }: { course: CourseDto; detail?: CourseCurriculumDto }) {
  const availableTypes = new Set(
    detail?.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => lesson.type).filter(Boolean)) ?? [],
  );
  const support = detail?.promise?.supportPromise;
  const supportSummary = support
    ? support.hasDirectSupport
      ? support.supportTermsSummary || 'Có hỗ trợ trực tiếp từ Creator theo điều kiện khóa học.'
      : detail?.creatorContent
        ? 'Không có hỗ trợ trực tiếp đi kèm nội dung Creator này.'
        : 'Quyền Hỏi đáp theo chính sách phiên bản và quyền truy cập.'
    : 'Xem điều kiện hỗ trợ chi tiết tại trang khóa học.';
  const price = Number(detail?.price ?? course.price);
  const isFree = price <= 0;
  const author = detail?.instructor?.displayName;
  const targetLearner = detail?.promise?.targetLearners?.[0];

  return (
    <Card className="glass-panel glass-card-hover flex h-full flex-col rounded-3xl border-white/80 shadow-md shadow-blue-950/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-900/10">
      <CardHeader className="gap-3.5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge
            variant={isFree ? 'secondary' : 'default'}
            className={
              isFree
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-bold'
                : 'border-primary/30 bg-primary/10 text-primary font-bold'
            }
          >
            {isFree ? 'Miễn phí' : 'Nội dung trả phí'}
          </Badge>

          <div className="flex items-center gap-1.5">
            {availableTypes.has('VIDEO') && (
              <Badge variant="outline" className="border-border/60 bg-white/60 text-xs">
                Video bài giảng
              </Badge>
            )}
            {availableTypes.has('ARTICLE') && (
              <Badge variant="outline" className="border-border/60 bg-white/60 text-xs">
                Bài đọc
              </Badge>
            )}
          </div>
        </div>

        <CardTitle className="text-xl font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
          {course.title}
        </CardTitle>

        <CardDescription className="line-clamp-2 text-xs md:text-sm leading-relaxed text-muted-foreground">
          {course.description || 'Thông tin nội dung do Creator công bố tại trang khóa học.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-0 text-xs md:text-sm leading-relaxed text-muted-foreground">
        <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-white/50 p-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UserRound aria-hidden="true" className="size-4 shrink-0" />
          </span>
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-medium text-muted-foreground">Người hướng dẫn</span>
            <span className="text-xs font-bold text-foreground truncate">
              {author || 'Creator NexEdu'}
            </span>
          </div>
        </div>

        {targetLearner && (
          <p className="flex items-start gap-2 text-xs">
            <BookOpen aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span className="line-clamp-2">Phù hợp: {targetLearner}</span>
          </p>
        )}

        <div className="rounded-xl border border-border/60 bg-muted/30 p-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 font-semibold text-foreground mb-1">
            <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
            <span>Chính sách hỗ trợ</span>
          </div>
          <p className="line-clamp-2 text-[11px] leading-normal">{supportSummary}</p>
        </div>
      </CardContent>

      <CardFooter className="flex items-center justify-between gap-3 border-t border-border/50 pt-3">
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground block">
            Học phí
          </span>
          <p className="text-lg font-black text-foreground">
            {isFree
              ? '0 ₫'
              : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(price)}
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-xl font-bold bg-white/80 hover:bg-white shadow-xs">
          <Link
            href={withNestedReturnIntent(
              `/courses/${encodeURIComponent(course.slug)}${detail?.activeVersionId ? `?resourceVersionId=${encodeURIComponent(detail.activeVersionId)}` : ''}`,
              '/',
            )}
          >
            Xem khóa học
            <ArrowRight className="size-3.5 ml-1.5" aria-hidden="true" />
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
        className={`group relative flex w-full flex-col justify-between rounded-3xl border ${theme.borderClass} bg-white/75 p-5 shadow-sm shadow-blue-900/5 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:bg-white/95 hover:shadow-xl hover:shadow-blue-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
      >
        <div className="flex flex-col gap-3.5">
          {/* Header with authentic tech logo, kind badge & status badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-2xl border border-white/80 bg-white shadow-xs ring-1 ring-black/5">
                <ThemeIcon className="size-5 shrink-0" aria-hidden="true" />
              </span>
              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${theme.badgeClass}`}>
                {isRole ? 'Nghề nghiệp' : 'Kỹ năng'}
              </span>
            </div>

            <Badge
              variant="outline"
              className={
                isSupported
                  ? 'border-emerald-600/30 bg-emerald-50 text-emerald-900 text-[11px] font-bold'
                  : 'border-amber-600/30 bg-amber-50 text-amber-900 text-[11px] font-bold'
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

          {/* Scope topic tags */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {roadmap.scope.inScope.slice(0, 3).map((topic) => (
              <span
                key={topic}
                className="inline-flex items-center gap-1 rounded-lg border border-border/50 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground/85"
              >
                <span className="size-1 rounded-full bg-primary/60" aria-hidden="true" />
                {topic}
              </span>
            ))}
            {roadmap.scope.inScope.length > 3 && (
              <span className="rounded-lg bg-muted/30 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                +{roadmap.scope.inScope.length - 3}
              </span>
            )}
          </div>
        </div>

        {/* Card footer metrics & CTA */}
        <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="font-bold text-foreground">{roadmap.placements.length}</span> chủ đề
            {roadmap.branches.length > 0 && (
              <>
                <span>·</span>
                <span className="font-bold text-foreground">{roadmap.branches.length}</span> nhánh
              </>
            )}
          </span>
          <span className="inline-flex items-center gap-1 font-bold text-primary transition-transform group-hover:translate-x-1">
            Xem chi tiết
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
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
            <Route className="size-3.5" aria-hidden="true" />
            Lộ trình tiêu biểu
          </div>
          <h2 id="featured-roadmaps-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Mỗi lộ trình được phân cấp rõ ràng thành các tầng tri thức: Cốt lõi (Required), Khuyến nghị (Recommended) và Mở rộng (Optional) giúp bạn học có trọng tâm.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0 font-bold rounded-xl bg-white/80 hover:bg-white shadow-xs">
          <Link href="/roadmaps">
            Xem tất cả {roadmaps.length} lộ trình
            <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      <div className="space-y-8">
        <div>
          <h3 className="mb-4 text-base font-bold text-foreground flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
              <Route className="size-3.5" aria-hidden="true" />
            </span>
            Lộ trình nghề nghiệp (Role-based Roadmaps)
          </h3>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {roleRoadmaps.map((roadmap) => (
              <FeaturedRoadmapCard key={roadmap.id} roadmap={roadmap} />
            ))}
          </div>
        </div>

        <div className="pt-2">
          <h3 className="mb-4 text-base font-bold text-foreground flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-lg bg-teal-100 text-teal-700">
              <Layers className="size-3.5" aria-hidden="true" />
            </span>
            Lộ trình kỹ năng chuyên sâu (Skill-based Roadmaps)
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
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800">
            <BookOpen className="size-3.5" aria-hidden="true" />
            Nội dung Creator
          </div>
          <h2 id="creator-content-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Học kinh nghiệm thực chiến cùng các chuyên gia
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Các chuyên đề và khóa học do Creator uy tín xuất bản. Minh bạch về học phí, tài liệu thực hành và cam kết hỗ trợ trực tiếp.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0 font-bold rounded-xl bg-white/80 hover:bg-white shadow-xs">
          <Link href="/courses">
            Khám phá tất cả khóa học
            <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Link>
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
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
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

      {/* Keep the landing hero first; group the learner widget with compact spacing. */}
      <div className="flex flex-col gap-5">
      <section className="relative overflow-hidden rounded-3xl border border-white/90 bg-white/60 p-6 shadow-xl shadow-blue-900/5 backdrop-blur-xl md:p-8 lg:p-10 xl:p-12">
        {/* Ambient Glass Glow Layers */}
        <div
          className="pointer-events-none absolute -right-20 -top-20 size-80 rounded-full bg-primary/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 -left-20 size-72 rounded-full bg-blue-300/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(37,99,235,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(37,99,235,0.02)_1px,transparent_1px)] bg-[size:32px_32px]"
          aria-hidden="true"
        />

        <div className="relative z-10 grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center xl:gap-12">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary shadow-2xs backdrop-blur-md">
              <Compass className="size-3.5 animate-spin-slow" aria-hidden="true" />
              Nền tảng học công nghệ theo lộ trình chuẩn hóa
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] xl:text-[2.85rem] font-black tracking-tight text-foreground leading-[1.15] text-balance">
              Định hướng sự nghiệp với{' '}
              <span className="bg-gradient-to-r from-primary via-blue-600 to-indigo-600 bg-clip-text text-transparent">
                lộ trình chuẩn hóa
              </span>
            </h1>

            <p className="max-w-2xl text-sm md:text-base font-medium leading-relaxed text-muted-foreground text-pretty">
              Khám phá bản đồ tri thức nghề nghiệp và kỹ năng thực tế. Hiểu bản chất từng chủ đề bằng tiếng Việt, học tài nguyên miễn phí được tuyển chọn và mở rộng chuyên sâu cùng Creator.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <HomeLearningCta />
              <Button asChild variant="outline" size="lg" className="rounded-xl border-border/80 bg-background/80 font-bold shadow-xs hover:bg-background">
                <Link href="/courses">
                  <BookOpen className="size-4 mr-2" aria-hidden="true" />
                  Nội dung từ Creator
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg" className="rounded-xl font-semibold text-muted-foreground hover:bg-white/60 hover:text-foreground">
                <Link href="/roadmaps#roadmap-search">
                  <Search className="size-4 mr-2" aria-hidden="true" />
                  Tìm kiếm chủ đề
                </Link>
              </Button>
            </div>

            {/* Micro-Trust Signals Strip */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/50 pt-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700">
                  <Check className="size-2.5" aria-hidden="true" />
                </span>
                <span>100% Tri thức cốt lõi mở</span>
              </div>
              <span className="hidden sm:inline">·</span>
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Route className="size-2.5" aria-hidden="true" />
                </span>
                <span>Cây sơ đồ phân cấp</span>
              </div>
              <span className="hidden sm:inline">·</span>
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-700">
                  <ShieldCheck className="size-2.5" aria-hidden="true" />
                </span>
                <span>Tài liệu gốc & Creator</span>
              </div>
            </div>
          </div>

          {/* Interactive Animated Pipeline Centerpiece */}
          <HeroInteractivePipeline />
        </div>
      </section>
      <RoadmapContinue />
      </div>

      {/* Redesigned Core Values: Asymmetric Bento Grid */}
      <section className="space-y-10" aria-labelledby="core-values-title">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Triết lý đào tạo vững chắc
          </div>
          <h2 id="core-values-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Học tập có định hướng thay vì ngụp lặn giữa biển video ngẫu nhiên
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
            NexEdu mang đến bản đồ tri thức rõ ràng: bạn biết chính xác mình đang ở đâu, cần học gì tiếp theo và đạt được kết quả cụ thể nào.
          </p>
        </div>

        {/* Bento Grid Layout */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Bento Card 1: Featured 2-column wide card on lg */}
          <div className="lg:col-span-2 relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/80 bg-white/75 p-6 md:p-8 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Network className="size-5" aria-hidden="true" />
                </span>
                <Badge variant="outline" className="border-primary/30 bg-primary/5 text-xs font-bold text-primary">
                  Phân cấp 3 tầng chuẩn hóa
                </Badge>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">
                  Bản đồ tri thức cấu trúc hình cây phân cấp rõ ràng
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground max-w-xl">
                  Không còn cảm giác quá tải hay học lan man. Mọi chủ đề trong lộ trình được phân loại theo mức độ ưu tiên: Bắt buộc (Required) cho nền tảng cốt lõi, Khuyến nghị (Recommended) cho chuyên môn và Mở rộng (Optional) cho công nghệ mở rộng.
                </p>
              </div>
            </div>

            {/* Visual Node Diagram representation */}
            <div className="mt-6 pt-5 border-t border-border/50 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-blue-200/90 bg-blue-50/70 p-3.5">
                <span className="inline-block rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-black text-white uppercase tracking-wider mb-2">
                  01. Required
                </span>
                <h4 className="text-xs font-bold text-blue-950">Kiến thức Cốt lõi</h4>
                <p className="text-[11px] text-blue-900/80 mt-1">HTTP, REST, Cấu trúc dữ liệu, Git & Linux CLI</p>
              </div>

              <div className="rounded-2xl border border-indigo-200/90 bg-indigo-50/70 p-3.5">
                <span className="inline-block rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white uppercase tracking-wider mb-2">
                  02. Recommended
                </span>
                <h4 className="text-xs font-bold text-indigo-950">Chuyên môn Khuyến nghị</h4>
                <p className="text-[11px] text-indigo-900/80 mt-1">Java / Spring Boot, React, SQL & CSDL Quan hệ</p>
              </div>

              <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/70 p-3.5">
                <span className="inline-block rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white uppercase tracking-wider mb-2">
                  03. Optional
                </span>
                <h4 className="text-xs font-bold text-emerald-950">Thực chiến & Mở rộng</h4>
                <p className="text-[11px] text-emerald-900/80 mt-1">Docker Container, CI/CD Pipeline, Cloud AWS</p>
              </div>
            </div>
          </div>

          {/* Bento Card 2: Tri thức cốt lõi tiếng Việt */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/80 bg-white/75 p-6 md:p-8 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-4">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <FileCode2 className="size-5" aria-hidden="true" />
              </span>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">
                  Tri thức bản chất bằng tiếng Việt
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Mỗi node kiến thức được tóm lược ngắn gọn, trực diện, giải thích bản chất cơ chế thay vì lý thuyết suông.
                </p>
              </div>
            </div>

            {/* Concept check illustration */}
            <div className="mt-6 rounded-2xl border border-border/60 bg-muted/30 p-3.5 text-xs space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-foreground">
                <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden="true" />
                <span>Câu hỏi ôn tập củng cố</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Trắc nghiệm kiểm tra độ hiểu sâu ngay sau mỗi khái niệm để tự tin trước khi bước tiếp.
              </p>
            </div>
          </div>

          {/* Bento Card 3: Tài nguyên mở tuyển chọn */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/80 bg-white/75 p-6 md:p-8 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-4">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                <Compass className="size-5" aria-hidden="true" />
              </span>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">
                  Tài nguyên tuyển chọn từ nguồn gốc
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Tuyển chọn liên kết trực tiếp tới tài liệu chính thức uy tín toàn cầu, tránh thông tin sai lệch hay kiến thức lỗi thời.
                </p>
              </div>
            </div>

            {/* Tech origin tags */}
            <div className="mt-6 flex flex-wrap gap-1.5">
              {['MDN Web Docs', 'RFC Protocols', 'Oracle Java', 'Docker Docs', 'Linux Foundation'].map((org) => (
                <span
                  key={org}
                  className="rounded-lg border border-border/60 bg-white/80 px-2 py-1 text-[11px] font-semibold text-foreground/80 shadow-2xs"
                >
                  {org}
                </span>
              ))}
            </div>
          </div>

          {/* Bento Card 4: Mở rộng chuyên sâu cùng Creator (2-col on lg) */}
          <div className="lg:col-span-2 flex flex-col justify-between rounded-3xl border border-white/80 bg-white/75 p-6 md:p-8 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <GraduationCap className="size-5" aria-hidden="true" />
                </span>
                <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800">
                  Chuyên môn thực chiến
                </Badge>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">
                  Đồng hành chuyên sâu cùng các chuyên gia trong ngành
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground max-w-2xl">
                  Khi bạn đã vững kiến thức nền và muốn giải quyết các bài toán sản phẩm thực tế, các Creator mang đến case study thực chiến, hướng dẫn video và giải đáp trực tiếp theo cam kết minh bạch.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border/50 pt-4">
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
                  Rõ ràng điều kiện hỗ trợ
                </span>
                <span>·</span>
                <span className="flex items-center gap-1.5">
                  <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
                  Không hứa hẹn phi thực tế
                </span>
              </div>
              <Button asChild variant="outline" className="rounded-xl font-bold bg-white/80 hover:bg-white shadow-xs">
                <Link href="/courses">
                  Khám phá nội dung Creator
                  <ArrowRight className="size-3.5 ml-1.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Redesigned 4-Step Journey: Connected Visual Pipeline */}
      <section className="space-y-10" aria-labelledby="how-it-works-title">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Route className="size-3.5" aria-hidden="true" />
            Hành trình học tập 4 bước
          </div>
          <h2 id="how-it-works-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Quy trình chuẩn hóa giúp bạn tự chủ năng lực công nghệ
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
            Mỗi bước đều có mục tiêu đo lường rõ ràng, giúp bạn tiến bộ bền vững qua từng chặng.
          </p>
        </div>

        {/* Connected Journey Rail */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 relative">
          {[
            {
              step: '01',
              actionTag: 'Định hình vai trò',
              title: 'Chọn mục tiêu',
              desc: 'Chọn lộ trình theo nghề nghiệp (Backend, Frontend, DevOps, AI) hoặc kỹ năng công nghệ cụ thể (Docker, Java, Git, React).',
              highlight: 'Định hướng nghề nghiệp',
            },
            {
              step: '02',
              actionTag: 'Sơ đồ phân cấp',
              title: 'Khám phá cây tri thức',
              desc: 'Theo dõi toàn cảnh sơ đồ, nắm bắt các mối quan hệ tiên quyết và các nhánh rẽ công nghệ cần trang bị.',
              highlight: 'Hiểu bức tranh toàn cảnh',
            },
            {
              step: '03',
              actionTag: 'Tri thức bản chất',
              title: 'Đọc & Thực hành',
              desc: 'Đọc tóm lược tiếng Việt súc tích, tham khảo tài liệu chính thức tuyển chọn và trả lời câu hỏi củng cố năng lực.',
              highlight: 'Học sâu, nhớ lâu',
            },
            {
              step: '04',
              actionTag: 'Tự chủ tiến độ',
              title: 'Kiểm chứng & Mở rộng',
              desc: 'Đánh dấu tiến độ cá nhân, đo lường năng lực qua bài trắc nghiệm và tham gia các khóa học chuyên sâu cùng Creator.',
              highlight: 'Đạt chuẩn năng lực',
            },
          ].map((item, idx) => (
            <div
              key={item.step}
              className="group relative flex flex-col justify-between rounded-3xl border border-white/80 bg-white/75 p-6 shadow-md shadow-blue-900/5 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:bg-white/95 hover:shadow-xl hover:shadow-blue-900/10"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 font-mono text-base font-black text-primary shadow-xs">
                    {item.step}
                  </span>
                  <span className="rounded-full bg-muted/60 px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
                    {item.actionTag}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-foreground transition-colors group-hover:text-primary">
                    {item.title}
                  </h3>
                  <p className="text-xs md:text-sm leading-relaxed text-muted-foreground">
                    {item.desc}
                  </p>
                </div>
              </div>

              <div className="mt-5 border-t border-border/50 pt-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Check className="size-3.5" aria-hidden="true" />
                  {item.highlight}
                </span>
              </div>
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

      {/* Redesigned Transparency & Commitments Section */}
      <section className="rounded-3xl border border-white/90 bg-white/75 p-8 shadow-lg shadow-blue-900/5 backdrop-blur-xl md:p-12">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.5fr] lg:items-center">
          <div className="space-y-3.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-600/30 bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-900">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Cam kết minh bạch của NexEdu
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Học tập thực chất, tôn trọng người học
            </h2>
            <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
              Chúng tôi xây dựng NexEdu với nguyên tắc minh bạch tối đa: không quảng cáo giật gân, không cam kết đầu ra phi thực tế và không giấu kiến thức cơ bản sau tường phí.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                title: '100% Tri thức cốt lõi mở',
                desc: 'Mọi lộ trình chuẩn hóa và tóm lược kiến thức nền tảng đều mở tự do cho mọi người học.',
              },
              {
                title: 'Rõ ràng điều kiện hỗ trợ',
                desc: 'Khóa học từ Creator ghi rõ phạm vi hỗ trợ: có giải đáp trực tiếp hay chỉ cung cấp tài liệu tự học.',
              },
              {
                title: 'Đánh giá năng lực khách quan',
                desc: 'Tiến độ được đo lường trung thực qua trắc nghiệm củng cố và bài tập thực hành, không thổi phồng thành tích.',
              },
              {
                title: 'Nguồn tài liệu chuẩn mực',
                desc: 'Mọi khái niệm đều được đối chiếu với tài liệu gốc chính thống (MDN, RFC, Oracle, Linux Foundation).',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex flex-col gap-2 rounded-2xl border border-border/60 bg-white/60 p-4 shadow-2xs backdrop-blur-sm"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <h3 className="font-bold text-sm text-foreground">{item.title}</h3>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground pl-6">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Redesigned Final CTA Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 via-blue-500/10 to-white/80 p-8 text-center shadow-xl shadow-blue-900/10 backdrop-blur-xl md:p-14">
        {/* Ambient Radial Lights */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 size-96 rounded-full bg-primary/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-2xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1 text-xs font-bold text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Khởi đầu hành trình ngay hôm nay
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-black tracking-tight text-foreground text-balance leading-tight">
            Sẵn sàng làm chủ con đường công nghệ của bạn?
          </h2>

          <p className="text-sm md:text-base leading-relaxed text-muted-foreground text-pretty max-w-xl mx-auto">
            Khám phá lộ trình theo vai trò nghề nghiệp hoặc kỹ năng mục tiêu. Toàn bộ kiến thức nền tảng hoàn toàn mở và miễn phí.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <Button asChild size="lg" className="rounded-xl font-bold shadow-lg shadow-primary/25 hover:shadow-primary/35">
              <Link href="/roadmaps">
                Khám phá lộ trình ngay
                <ArrowRight className="size-4 ml-2" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-xl font-bold bg-white/90 hover:bg-white border-border/80 shadow-xs">
              <Link href="/register">Tạo tài khoản miễn phí</Link>
            </Button>
          </div>

          <p className="text-xs text-muted-foreground font-medium pt-2">
            Không cần thẻ tín dụng · Truy cập ngay toàn bộ cây kiến thức mở
          </p>
        </div>
      </section>
    </PublicPageShell>
  );
}
