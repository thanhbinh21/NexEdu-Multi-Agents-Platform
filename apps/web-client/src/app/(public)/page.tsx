import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { Agent1Avatar, Agent2Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { getRoadmapSummaries } from '@/app/actions/roadmap';
import { listPublicCreatorLearningPathCardsAction } from '@/app/actions/creator-learning-path';
import { InstructorRequestFlash } from '@/components/home/InstructorRequestFlash';
import { HomeFinalSecondaryCta, HomeLearningCta } from '@/components/home/home-learning-cta';
import { HomeRetryButton } from '@/components/home/home-retry-button';
import { HeroLivingRoadmap } from '@/components/home/hero-living-roadmap';
import { RoadmapDiscoveryTabs } from '@/components/home/roadmap-discovery-tabs';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';

const LEARNING_STEPS = [
  {
    step: '01',
    title: 'Chọn lộ trình mục tiêu',
    description: 'Xác định vị trí nghề nghiệp hoặc kỹ năng cần học với cấu trúc rõ từ cốt lõi (Required) đến mở rộng (Optional).',
  },
  {
    step: '02',
    title: 'Học từ nguồn chuẩn & ghi chú',
    description: 'Đọc tóm lược tiếng Việt đối chiếu tài liệu gốc (MDN, RFC, Linux Foundation), tự đánh dấu tiến độ và lưu ghi chú.',
  },
  {
    step: '03',
    title: 'Đào sâu cùng Creator & AI',
    description: 'Đăng ký lộ trình chuyên sâu của Creator hoặc dùng NexEdu AI giải đáp, phân tích và xây lộ trình cá nhân.',
  },
];

const AI_CAPABILITIES = [
  {
    id: 'qa',
    href: '/ai',
    title: 'Hỏi đáp & My Roadmap',
    description: 'Giải thích kiến thức theo đúng chủ đề đang học, ôn tập chủ động và gợi ý lộ trình cá nhân.',
    cta: 'Mở NexEdu AI',
    avatar: <Agent1Avatar className="size-6" />,
  },
  {
    id: 'research',
    href: '/ai',
    title: 'Phân tích đa nguồn',
    description: 'Tổng hợp và so sánh chủ đề kỹ thuật chuyên sâu có dẫn chứng rõ ràng trong cùng cuộc trò chuyện.',
    cta: 'Bắt đầu phân tích',
    avatar: <Agent2Avatar className="size-6" />,
  },
  {
    id: 'cvjd',
    href: '/my-roadmaps/intelligence',
    title: 'Lộ trình từ CV / JD',
    description: 'Trích xuất kỹ năng từ CV hoặc mô tả công việc, đối chiếu catalog NexEdu để dựng lộ trình phù hợp.',
    cta: 'Tạo từ CV / JD',
    avatar: <CareerRoadmapAvatar className="size-6" />,
  },
];

const TRANSPARENCY_POINTS = [
  {
    title: 'Tri thức cốt lõi mở 100%',
    description: 'Mọi lộ trình chuẩn hóa và tóm lược kiến thức nền tảng đều mở tự do cho người học.',
  },
  {
    title: 'Minh bạch điều kiện học Creator',
    description: 'Lộ trình Creator hiển thị rõ giá trọn gói, phạm vi hỗ trợ và quyền truy cập trước khi đăng ký.',
  },
  {
    title: 'Tiến độ trung thực theo nguồn',
    description: 'Tách bạch giữa tự đánh dấu trên lộ trình cá nhân và kết quả hoàn thành nội dung Creator.',
  },
  {
    title: 'Đối chiếu tài liệu gốc chuẩn mực',
    description: 'Khái niệm được liên kết trực tiếp với tài liệu chính thống như MDN, RFC, Oracle và Linux Foundation.',
  },
];

async function FeaturedRoadmapsSection() {
  const result = await getRoadmapSummaries({ limit: 100 });
  if (!result.success || !result.data) {
    return (
      <section className="mx-auto w-full max-w-[1400px] space-y-5 px-4 sm:px-6 lg:px-10" aria-labelledby="featured-roadmaps-title">
        <div className="space-y-1.5">
          <h2 id="featured-roadmaps-title" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Lộ trình chuẩn theo nghề nghiệp & kỹ năng
          </h2>
        </div>
        <ErrorState
          compact
          title="Chưa tải được danh mục lộ trình"
          description="Bạn có thể thử tải lại để khám phá các lộ trình chuẩn hóa."
          action={<HomeRetryButton />}
        />
      </section>
    );
  }

  const roadmaps = result.data.items;
  const roleRoadmaps = roadmaps.filter((r) => r.kind === 'ROLE_BASED');
  const skillRoadmaps = roadmaps.filter((r) => r.kind === 'SKILL_BASED');

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 px-4 sm:px-6 lg:px-10" aria-labelledby="featured-roadmaps-title">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h2 id="featured-roadmaps-title" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Lộ trình chuẩn theo nghề nghiệp & kỹ năng
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Phân cấp rõ kiến thức cốt lõi (Required), khuyến nghị (Recommended) và mở rộng (Optional) để tự học có định hướng.
          </p>
        </div>
        <Link
          href="/roadmaps"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-sm"
        >
          Mở danh mục lộ trình
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <RoadmapDiscoveryTabs
        roleRoadmaps={roleRoadmaps}
        skillRoadmaps={skillRoadmaps}
        totalRoadmapsCount={result.data.counts.total}
      />
    </section>
  );
}

async function CreatorSection() {
  const result = await listPublicCreatorLearningPathCardsAction({ page: 1, limit: 6, sortBy: 'newest' });
  const paths = result.success && result.data
    ? result.data.items.filter((path) => path.schemaVersion === 2).slice(0, 3)
    : null;

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 px-4 sm:px-6 lg:px-10" aria-labelledby="creator-discovery-title">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <h2 id="creator-discovery-title" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Học cùng Creator
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Lộ trình bài bản theo từng chặng, kết hợp nội dung thực chiến do các Creator biên soạn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
          <Link href="/creator-paths" className="inline-flex items-center gap-1 text-primary hover:underline underline-offset-4">
            Xem tất cả nội dung
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
          <Link href="/creators" className="text-muted-foreground transition-colors hover:text-primary">
            Danh sách Creator
          </Link>
          <Link href="/contribute" className="text-muted-foreground transition-colors hover:text-primary">
            Trở thành Creator
          </Link>
        </div>
      </div>

      {paths === null ? (
        <ErrorState
          compact
          title="Chưa tải được lộ trình Creator"
          description="Bạn có thể thử tải lại để xem các lộ trình đã xuất bản."
          action={<HomeRetryButton />}
        />
      ) : paths.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có lộ trình Creator để giới thiệu"
          description="Hãy xem danh sách Creator hoặc quay lại sau để khám phá các lộ trình mới."
          action={<Button asChild variant="outline"><Link href="/creators">Danh sách Creator</Link></Button>}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <CreatorLearningPathCards paths={paths} headingLevel={3} />
        </div>
      )}
    </section>
  );
}

export default function Home() {
  return (
    <PublicPageShell publicPresentation="discovery" fullBleed mainClassName="space-y-12 pb-12 md:space-y-16 md:pb-16">
      <Suspense fallback={null}>
        <InstructorRequestFlash />
      </Suspense>

      {/* SECTION 1: FULL-BLEED HERO */}
      <section className="relative overflow-hidden border-b border-white/75 bg-gradient-to-b from-white/80 via-blue-50/50 to-transparent">
        <div
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-primary/12 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-12 size-72 rounded-full bg-sky-300/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto grid w-full max-w-[1400px] items-center gap-6 px-4 py-6 sm:px-6 md:py-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:px-10 lg:py-14">
          <div className="space-y-4 md:space-y-5">
            <h1 className="text-balance text-3xl font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-5xl lg:text-[3.25rem]">
              Biết học gì. Có lộ trình để bắt đầu.
            </h1>

            <p className="max-w-[52ch] text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base md:text-lg">
              Khám phá tri thức công nghệ mở, xây lộ trình cá nhân và học chuyên sâu cùng Creator.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <HomeLearningCta className="min-h-11 rounded-xl font-bold shadow-md shadow-primary/20 hover:shadow-primary/30" />
              <Button
                asChild
                variant="outline"
                size="lg"
                className="min-h-11 rounded-xl border-border/80 bg-white/90 font-bold shadow-xs hover:bg-white"
              >
                <Link href="/creator-paths">
                  <BookOpen className="mr-2 size-4" aria-hidden="true" />
                  Nội dung Creator
                </Link>
              </Button>
            </div>
          </div>

          <HeroLivingRoadmap />
        </div>
      </section>

      {/* SECTION 2: STANDARD ROADMAP CATALOG */}
      <Suspense
        fallback={(
          <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
            <LoadingState compact title="Đang tải danh mục lộ trình..." />
          </div>
        )}
      >
        <FeaturedRoadmapsSection />
      </Suspense>

      {/* SECTION 3: CREATOR LEARNING PATHS (3 FEATURED) */}
      <Suspense
        fallback={(
          <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
            <LoadingState compact title="Đang tải lộ trình Creator..." />
          </div>
        )}
      >
        <CreatorSection />
      </Suspense>

      {/* SECTION 4: LEARNING PROCESS + UNIFIED NEXEDU AI */}
      <section className="border-y border-white/75 bg-white/55 py-10 backdrop-blur-md md:py-14" aria-labelledby="how-nexedu-works-title">
        <div className="mx-auto w-full max-w-[1400px] space-y-10 px-4 sm:px-6 lg:px-10 md:space-y-12">
          <div className="space-y-6">
            <div className="max-w-2xl space-y-1.5">
              <h2 id="how-nexedu-works-title" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                Học trên NexEdu trong 3 bước
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Từ định vị kiến thức nền tảng đến theo học chuyên sâu theo nhịp riêng của bạn.
              </p>
            </div>

            <div className="grid gap-6 border-t border-border/70 pt-6 md:grid-cols-3 md:gap-8">
              {LEARNING_STEPS.map((item) => (
                <div key={item.step} className="space-y-2">
                  <span className="inline-flex h-7 items-center rounded-lg bg-primary/10 px-2.5 font-mono text-xs font-bold text-primary">
                    Bước {item.step}
                  </span>
                  <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div
            className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-blue-50/90 via-white/95 to-sky-50/80 p-6 shadow-sm md:p-9"
            aria-labelledby="nexedu-ai-title"
          >
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-xl space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-primary">
                  <Sparkles className="size-4" aria-hidden="true" />
                  <span>NexEdu AI</span>
                </div>
                <h2 id="nexedu-ai-title" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                  Một NexEdu AI đồng hành trong suốt quá trình học
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Kết hợp hỏi đáp theo ngữ cảnh bài học, phân tích tài liệu đa nguồn và gợi ý lộ trình từ hồ sơ cá nhân.
                </p>
              </div>
              <Button asChild className="min-h-11 shrink-0 rounded-xl font-bold shadow-sm shadow-primary/20">
                <Link href="/ai">
                  Trải nghiệm NexEdu AI
                  <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            <div className="mt-6 grid gap-4 border-t border-primary/10 pt-6 md:grid-cols-3">
              {AI_CAPABILITIES.map((cap) => (
                <Link
                  key={cap.id}
                  href={cap.href}
                  className="group flex flex-col justify-between gap-3 rounded-2xl border border-border/70 bg-white/90 p-4 transition-all hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
                        {cap.avatar}
                      </span>
                      <h3 className="text-base font-bold text-foreground transition-colors group-hover:text-primary">
                        {cap.title}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">{cap.description}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                    {cap.cta}
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: TRANSPARENCY & FINAL CTA */}
      <section className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10" aria-labelledby="transparency-title">
        <div className="grid gap-8 rounded-3xl border border-white/90 bg-white/80 p-6 shadow-sm backdrop-blur-xl md:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h2 id="transparency-title" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                Minh bạch tri thức và điều kiện học tập
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Không giấu kiến thức nền tảng sau tường phí và không phóng đại cam kết đầu ra.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {TRANSPARENCY_POINTS.map((item) => (
                <div key={item.title} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-foreground">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-blue-50/75 to-white p-6 md:p-7">
            <h3 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              Sẵn sàng bắt đầu lộ trình của bạn?
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Truy cập ngay toàn bộ sơ đồ tri thức mở theo vai trò nghề nghiệp hoặc kỹ năng công nghệ.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <HomeLearningCta className="min-h-11 rounded-xl font-bold shadow-md shadow-primary/20 hover:shadow-primary/30" />
              <HomeFinalSecondaryCta />
            </div>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
