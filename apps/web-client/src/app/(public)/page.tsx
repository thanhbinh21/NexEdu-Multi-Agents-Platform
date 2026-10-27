import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Compass,
  FileCode2,
  GraduationCap,
  Layers,
  Network,
  Route,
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
import { HeroLivingRoadmap } from '@/components/home/hero-living-roadmap';
import { RoadmapDiscoveryTabs } from '@/components/home/roadmap-discovery-tabs';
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
    <Card className="glass-panel flex h-full flex-col rounded-3xl border-white/80 shadow-md shadow-blue-950/5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-blue-900/10">
      <CardHeader className="gap-3 pb-3">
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
              <Badge variant="outline" className="border-border/60 bg-white/70 text-xs">
                Video bài giảng
              </Badge>
            )}
            {availableTypes.has('ARTICLE') && (
              <Badge variant="outline" className="border-border/60 bg-white/70 text-xs">
                Bài đọc
              </Badge>
            )}
          </div>
        </div>

        <CardTitle className="text-lg font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
          {course.title}
        </CardTitle>

        <CardDescription className="line-clamp-2 text-xs md:text-sm leading-relaxed text-muted-foreground">
          {course.description || 'Thông tin nội dung do Creator công bố tại trang khóa học.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-0 text-xs md:text-sm leading-relaxed text-muted-foreground">
        <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-white/60 p-2.5">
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

async function FeaturedRoadmapsSection() {
  const result = await getRoadmapCatalog();
  if (!result.success || !result.data) {
    return null;
  }

  const { roadmaps } = result.data.dataset;
  const roleRoadmaps = roadmaps.filter((r) => r.kind === 'ROLE_BASED');
  const skillRoadmaps = roadmaps.filter((r) => r.kind === 'SKILL_BASED');

  return (
    <section className="space-y-8" aria-labelledby="featured-roadmaps-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Route className="size-3.5" aria-hidden="true" />
            Khám phá danh mục lộ trình
          </div>
          <h2 id="featured-roadmaps-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Mỗi lộ trình được phân cấp minh bạch thành các tầng tri thức: Cốt lõi (Required), Khuyến nghị (Recommended) và Mở rộng (Optional) giúp bạn học có định hướng vững vàng.
          </p>
        </div>
      </div>

      <RoadmapDiscoveryTabs
        roleRoadmaps={roleRoadmaps}
        skillRoadmaps={skillRoadmaps}
        totalRoadmapsCount={roadmaps.length}
      />
    </section>
  );
}

async function CreatorSection() {
  const result = await getPublicCoursesAction(1, 10).catch(() => null);
  const allCourses = result?.success ? result.data?.courses ?? [] : null;
  // Content Curation: filter out internal test/UAT fixtures
  const courses = allCourses
    ? allCourses.filter((c) => !c.slug.includes('uat') && !c.title.toLowerCase().includes('uat'))
    : null;

  const details = courses?.length
    ? await Promise.all(courses.map((course) => getPublicCourseDetailAction(course.slug).catch(() => null)))
    : [];

  return (
    <section className="space-y-8" aria-labelledby="creator-content-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-bold text-indigo-800">
            <BookOpen className="size-3.5" aria-hidden="true" />
            Nội dung chuyên sâu từ Creator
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
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {courses.slice(0, 2).map((course, index) => {
            const detailResult = details[index];
            const detail = detailResult?.success ? detailResult.data ?? undefined : undefined;
            return <HomeCreatorCard key={course.id} course={course} detail={detail} />;
          })}

          {/* Become Creator Invitation Card */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-white/90 via-blue-50/40 to-white/85 p-6 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <GraduationCap className="size-5" aria-hidden="true" />
                </span>
                <Badge variant="outline" className="border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-900">
                  Cộng tác chuyên gia
                </Badge>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">
                  Trở thành Creator trên NexEdu
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Chia sẻ kinh nghiệm thực chiến, xuất bản tài liệu chuẩn mực và đồng hành cùng thế hệ kỹ sư mới. Cam kết hỗ trợ minh bạch, tôn trọng người học.
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-border/50 pt-4">
              <Button asChild className="w-full rounded-xl font-bold bg-primary text-white shadow-md shadow-primary/20 hover:shadow-primary/30">
                <Link href="/creator/apply">
                  Đăng ký trở thành Creator
                  <ArrowRight className="size-4 ml-2" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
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

      {/* SECTION 1: HERO - THE LIVING ANIMATED ROADMAP */}
      <section className="relative overflow-hidden rounded-3xl border border-white/90 bg-white/60 p-6 shadow-2xl shadow-blue-900/10 backdrop-blur-2xl md:p-8 lg:p-10 xl:p-12">
        {/* Ambient Radial Glow Layers */}
        <div
          className="pointer-events-none absolute -right-20 -top-20 size-80 rounded-full bg-primary/15 blur-3xl"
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

        <div className="relative z-10 grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center xl:gap-12">
          {/* Left Column: Headline, Copy, Dual CTA, Trust Indicators */}
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary shadow-2xs backdrop-blur-md">
              <Compass className="size-3.5 animate-spin-slow" aria-hidden="true" />
              Nền tảng học công nghệ theo lộ trình chuẩn hóa
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] xl:text-[2.85rem] font-black tracking-tight text-foreground leading-[1.15] text-balance">
              Làm chủ sự nghiệp công nghệ qua{' '}
              <span className="bg-gradient-to-r from-primary via-blue-600 to-indigo-600 bg-clip-text text-transparent">
                lộ trình chuẩn hóa
              </span>
            </h1>

            <p className="max-w-xl text-base md:text-lg font-medium leading-relaxed text-muted-foreground text-pretty">
              Bản đồ kỹ năng phân cấp rõ ràng, tri thức bản chất mở và chuyên môn thực chiến từ các chuyên gia.
            </p>

            {/* Dual CTA: Primary & Secondary */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <HomeLearningCta />
              <Button
                asChild
                variant="outline"
                size="lg"
                className="rounded-xl border-border/80 bg-white/80 font-bold shadow-xs hover:bg-white"
              >
                <Link href="/courses">
                  <BookOpen className="size-4 mr-2" aria-hidden="true" />
                  Nội dung từ Creator
                </Link>
              </Button>
            </div>

            {/* Trust Indicators Strip */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-border/50 pt-4 text-xs text-muted-foreground sm:flex sm:flex-wrap sm:items-center sm:gap-x-4">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4.5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                <span>100% Tri thức cốt lõi mở</span>
              </div>
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4.5 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Route className="size-3" aria-hidden="true" />
                </span>
                <span>Nguồn tài liệu gốc</span>
              </div>
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4.5 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-700">
                  <ShieldCheck className="size-3" aria-hidden="true" />
                </span>
                <span>Minh bạch cam kết</span>
              </div>
              <div className="flex items-center gap-1.5 font-medium">
                <span className="flex size-4.5 items-center justify-center rounded-full bg-sky-500/15 text-sky-700">
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                </span>
                <span>Đánh giá thực chất</span>
              </div>
            </div>
          </div>

          {/* Right Column: Living Animated Roadmap Centerpiece */}
          <HeroLivingRoadmap />
        </div>
      </section>

      {/* SECTION 2: WHY NEXEDU - PRODUCT BENTO GRID WITH RICH VISUAL DIVERSITY */}
      <section className="space-y-10" aria-labelledby="core-values-title">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Triết lý đào tạo vững chắc
          </div>
          <h2 id="core-values-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Cấu trúc tri thức rõ ràng, không học lan man
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
            NexEdu định vị từng khái niệm trên sơ đồ phát triển năng lực dài hạn, giúp bạn biết chính xác mình đang ở đâu và cần học gì tiếp theo.
          </p>
        </div>

        {/* Asymmetric Bento Grid (Rich visual contrast to eliminate Card Fatigue) */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Bento Card 1: 3-Tier Visual Tree on Luminous Blueprint Dark Surface (Col-span 2 on lg) */}
          <div className="lg:col-span-2 relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 md:p-8 shadow-2xl text-white">
            {/* Subtle background blueprint grid */}
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(59,130,246,0.15)_1px,transparent_1px)] bg-[size:24px_24px] opacity-40"
              aria-hidden="true"
            />

            <div className="relative z-10 space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-400 border border-blue-400/30">
                  <Network className="size-5" aria-hidden="true" />
                </span>
                <span className="inline-flex items-center rounded-full border border-blue-400/40 bg-blue-500/15 px-3 py-1 text-xs font-bold text-blue-300">
                  Phân cấp 3 tầng chuẩn hóa
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl md:text-2xl font-bold tracking-tight text-white">
                  Bản đồ tri thức hình cây phân cấp 3 tầng rõ ràng
                </h3>
                <p className="text-sm leading-relaxed text-slate-300 max-w-xl">
                  Không còn cảm giác ngụp lặn giữa hàng trăm video ngẫu nhiên. Mọi chủ đề được phân định mức độ ưu tiên khoa học:
                </p>
              </div>
            </div>

            {/* Visual 3-Tier Architecture Display */}
            <div className="relative z-10 mt-6 pt-5 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-blue-500/40 bg-blue-950/60 p-4 shadow-inner">
                <span className="inline-block rounded-md bg-blue-500 px-2 py-0.5 text-[10px] font-black text-white uppercase tracking-wider mb-2">
                  01. Required
                </span>
                <h4 className="text-xs font-bold text-blue-200">Kiến thức Cốt lõi</h4>
                <p className="text-[11px] text-blue-300/80 mt-1">HTTP, REST, Git CLI, Cấu trúc dữ liệu & Linux</p>
              </div>

              <div className="rounded-2xl border border-indigo-500/40 bg-indigo-950/60 p-4 shadow-inner">
                <span className="inline-block rounded-md bg-indigo-500 px-2 py-0.5 text-[10px] font-black text-white uppercase tracking-wider mb-2">
                  02. Recommended
                </span>
                <h4 className="text-xs font-bold text-indigo-200">Chuyên môn Khuyến nghị</h4>
                <p className="text-[11px] text-indigo-300/80 mt-1">Java / Spring Boot, React 19, SQL & CSDL Quan hệ</p>
              </div>

              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/60 p-4 shadow-inner">
                <span className="inline-block rounded-md bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white uppercase tracking-wider mb-2">
                  03. Optional
                </span>
                <h4 className="text-xs font-bold text-emerald-200">Thực chiến & Mở rộng</h4>
                <p className="text-[11px] text-emerald-300/80 mt-1">Docker Container, CI/CD Pipeline, Cloud AWS</p>
              </div>
            </div>
          </div>

          {/* Bento Card 2: Tri thức bản chất tiếng Việt & Nguồn uy tín (Crisp White Card) */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/90 bg-white/85 p-6 md:p-8 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <FileCode2 className="size-5" aria-hidden="true" />
                </span>
                <Badge variant="outline" className="border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-900">
                  Bản chất cơ chế
                </Badge>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">
                  Tri thức bản chất tiếng Việt
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Mỗi node kiến thức được tóm lược ngắn gọn, trực diện, giải thích bản chất cơ chế vận hành thay vì lý thuyết suông.
                </p>
              </div>
            </div>

            {/* Reputable Global Documentation Tags */}
            <div className="mt-6 border-t border-border/50 pt-4 space-y-2">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Đối chiếu trực tiếp nguồn chuẩn mực:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {['MDN Web Docs', 'RFC Protocols', 'Oracle Java', 'Docker Docs', 'Linux Foundation'].map((org) => (
                  <span
                    key={org}
                    className="rounded-lg border border-border/60 bg-white/95 px-2 py-1 text-[11px] font-semibold text-foreground/85 shadow-2xs"
                  >
                    {org}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Bento Card 3: Checkpoint củng cố năng lực thực chất (Integrated Bottom Tile) */}
          <div className="lg:col-span-3 flex flex-col md:flex-row md:items-center justify-between gap-6 rounded-3xl border border-white/85 bg-white/80 p-6 md:p-8 shadow-md shadow-blue-900/5 backdrop-blur-md">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="size-4.5" aria-hidden="true" />
                </span>
                <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-900">
                  Kiểm chứng thực chất
                </Badge>
              </div>
              <h3 className="text-xl font-bold text-foreground">
                Đo lường năng lực qua Checkpoint củng cố
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Đánh giá mức độ hiểu sâu ngay sau mỗi khái niệm bằng các câu hỏi trắc nghiệm khách quan, giúp bạn củng cố kiến thức trước khi bước sang nhánh tiếp theo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-emerald-300/80 bg-emerald-50/80 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2 shadow-2xs">
                <Check className="size-4 text-emerald-600" aria-hidden="true" />
                <span>Không học vẹt lý thuyết</span>
              </div>
              <div className="rounded-2xl border border-blue-300/80 bg-blue-50/80 px-4 py-2.5 text-xs font-bold text-blue-900 flex items-center gap-2 shadow-2xs">
                <Zap className="size-4 text-blue-600" aria-hidden="true" />
                <span>Phản hồi kết quả tức thì</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: ROADMAP DISCOVERY - ROLE & SKILL ROADMAPS */}
      <Suspense fallback={<LoadingState compact title="Đang tải danh mục lộ trình..." />}>
        <FeaturedRoadmapsSection />
      </Suspense>

      {/* SECTION 4: HOW NEXEDU WORKS - CONNECTED 4-STEP VISUAL PIPELINE */}
      <section className="space-y-10" aria-labelledby="how-it-works-title">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Layers className="size-3.5" aria-hidden="true" />
            Quy trình học tập 4 bước
          </div>
          <h2 id="how-it-works-title" className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Hành trình chuẩn hóa giúp bạn tự chủ năng lực công nghệ
          </h2>
          <p className="text-sm md:text-base leading-relaxed text-muted-foreground">
            Mỗi chặng đều có mục tiêu đo lường rõ ràng, dẫn dắt bạn từ người mới bắt đầu đến khi làm chủ kỹ năng chuyên môn.
          </p>
        </div>

        {/* Connected Journey Rail with Visual Pipeline Track */}
        <div className="relative">
          {/* Background Connecting Rail Line (Desktop) */}
          <div
            className="hidden lg:block absolute top-12 left-12 right-12 h-0.5 bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-500 opacity-30 z-0"
            aria-hidden="true"
          />

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 relative z-10">
            {[
              {
                step: '01',
                actionTag: 'Định hình vai trò',
                title: 'Chọn mục tiêu nghề nghiệp',
                desc: 'Chọn lộ trình theo nghề nghiệp (Backend, Frontend, DevOps, AI) hoặc kỹ năng công nghệ cụ thể.',
                highlight: 'Xác định vị trí bắt đầu',
                badgeColor: 'bg-blue-600 text-white',
              },
              {
                step: '02',
                actionTag: 'Sơ đồ phân cấp',
                title: 'Khám phá cây tri thức',
                desc: 'Theo dõi toàn cảnh sơ đồ, nắm rõ các điều kiện tiên quyết và các nhánh công nghệ cần trang bị.',
                highlight: 'Bức tranh toàn cảnh',
                badgeColor: 'bg-indigo-600 text-white',
              },
              {
                step: '03',
                actionTag: 'Tri thức bản chất',
                title: 'Học sâu & Checkpoint',
                desc: 'Nghiên cứu tài liệu gốc chuẩn mực, đọc tóm lược tiếng Việt súc tích và củng cố bằng trắc nghiệm khách quan.',
                highlight: 'Hiểu sâu, nhớ lâu',
                badgeColor: 'bg-teal-600 text-white',
              },
              {
                step: '04',
                actionTag: 'Tự chủ tiến độ',
                title: 'Kiểm chứng & Bứt phá',
                desc: 'Đánh dấu tiến độ cá nhân, tham gia các chuyên đề thực chiến cùng Creator và nhận chứng nhận năng lực.',
                highlight: 'Đạt chuẩn năng lực',
                badgeColor: 'bg-emerald-600 text-white',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="group relative flex flex-col justify-between rounded-3xl border border-white/85 bg-white/80 p-6 shadow-md shadow-blue-900/5 backdrop-blur-md transition-all duration-300 hover:-translate-y-1.5 hover:bg-white/95 hover:shadow-xl hover:shadow-blue-900/10"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className={`flex size-10 items-center justify-center rounded-2xl ${item.badgeColor} font-mono text-base font-black shadow-sm`}>
                      {item.step}
                    </span>
                    <span className="rounded-full bg-muted/70 px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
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
        </div>
      </section>

      {/* SECTION 5A: FEATURE SPOTLIGHT - AI LEARNING OPERATOR */}
      <section className="relative overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-r from-white/90 via-blue-50/40 to-indigo-50/30 p-8 shadow-xl shadow-blue-900/10 backdrop-blur-xl md:p-10 lg:p-12">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
              <Bot className="size-3.5" aria-hidden="true" />
              Tính năng nổi bật
            </div>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-foreground leading-tight">
              Trợ lý AI Learning Operator đồng hành theo ngữ cảnh lộ trình
            </h2>

            <p className="text-sm md:text-base leading-relaxed text-muted-foreground max-w-xl">
              Không chỉ trả lời kiến thức chung chung, Trợ lý AI hiểu chính xác vị trí node bạn đang xem, giải thích bản chất kỹ thuật và gợi ý các bước học tiếp theo phù hợp.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-muted-foreground pt-1">
              <span className="flex items-center gap-1.5">
                <Check className="size-4 text-emerald-600" aria-hidden="true" />
                Giải đáp theo đúng ngữ cảnh node
              </span>
              <span>·</span>
              <span className="flex items-center gap-1.5">
                <Check className="size-4 text-emerald-600" aria-hidden="true" />
                Phân tích bản chất, không học vẹt
              </span>
            </div>

            <div className="pt-2">
              <Button asChild size="lg" className="rounded-xl font-bold bg-primary text-white shadow-lg shadow-primary/25 hover:shadow-primary/35">
                <Link href="/my-roadmaps/operator">
                  Trải nghiệm Trợ lý AI
                  <ArrowRight className="size-4 ml-2" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>

          {/* Interactive Chat Prompt Preview Mock */}
          <div className="rounded-2xl border border-white/90 bg-white/90 p-5 shadow-lg shadow-blue-950/5 backdrop-blur-md space-y-3.5">
            <div className="flex items-center gap-2 border-b border-border/50 pb-2.5">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bot className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold text-foreground">NexEdu AI Assistant</p>
                <p className="text-[10px] text-muted-foreground">Sẵn sàng hỗ trợ theo ngữ cảnh lộ trình</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-muted/50 p-3 text-foreground/90 font-medium ml-4">
                "Cần nắm vững kiến thức gì trước khi bắt đầu học Docker Container?"
              </div>

              <div className="rounded-xl border border-primary/20 bg-blue-50/70 p-3 text-foreground leading-relaxed mr-4 space-y-1.5">
                <p className="font-semibold text-primary text-[11px]">3 nền tảng cốt lõi:</p>
                <ol className="list-decimal pl-4 space-y-1 text-muted-foreground text-[11.5px]">
                  <li>Linux Process & Isolation cơ bản.</li>
                  <li>Khái niệm Namespaces & Cgroups.</li>
                  <li>Mạng cơ bản (Bridge Network & Port Mapping).</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5B: CREATOR VALUE */}
      <Suspense fallback={<LoadingState compact title="Đang tải nội dung Creator..." />}>
        <CreatorSection />
      </Suspense>

      {/* SECTION 5C: 4 PILLARS OF TRANSPARENCY */}
      <section className="rounded-3xl border border-white/90 bg-white/80 p-8 shadow-lg shadow-blue-900/5 backdrop-blur-xl md:p-12">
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
                className="flex flex-col gap-2 rounded-2xl border border-border/60 bg-white/70 p-4 shadow-2xs backdrop-blur-sm"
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

      {/* SECTION 6: HIGH-IMPACT FINAL CONVERSION BANNER */}
      <section className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 via-blue-500/10 to-white/85 p-8 text-center shadow-xl shadow-blue-900/10 backdrop-blur-xl md:p-14">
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
            Không cần thẻ tín dụng · Truy cập tức thì toàn bộ sơ đồ tri thức mở
          </p>
        </div>
      </section>
    </PublicPageShell>
  );
}
