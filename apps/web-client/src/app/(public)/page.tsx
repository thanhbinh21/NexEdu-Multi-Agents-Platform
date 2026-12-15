import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Check,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  FileSearch,
  MessagesSquare,
  NotebookPen,
  Route,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { TechIcon } from '@/components/ui/tech-icon';
import { getRoadmapSummaries } from '@/app/actions/roadmap';
import { listPublicCreatorLearningPathCardsAction } from '@/app/actions/creator-learning-path';
import { InstructorRequestFlash } from '@/components/home/InstructorRequestFlash';
import { HomeFinalSecondaryCta, HomeLearningCta } from '@/components/home/home-learning-cta';
import { HomeRetryButton } from '@/components/home/home-retry-button';
import { RoadmapDiscoveryTabs } from '@/components/home/roadmap-discovery-tabs';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import './home-page.css';

const KNOWLEDGE_TIERS = [
  {
    code: '01',
    tier: 'Cốt lõi · Required',
    title: 'Kiến thức nền tảng bắt buộc',
    description: 'Những khái niệm quyết định khả năng hiểu sâu hệ thống: HTTP, REST, Git, cấu trúc dữ liệu.',
  },
  {
    code: '02',
    tier: 'Khuyến nghị · Recommended',
    title: 'Chuyên môn theo hướng đi',
    description: 'Công nghệ trọng tâm gắn với vai trò mục tiêu: Java, Spring Boot, React, TypeScript, SQL.',
  },
  {
    code: '03',
    tier: 'Mở rộng · Optional',
    title: 'Thực hành vận hành chuyên sâu',
    description: 'Mở rộng khi cần triển khai thực tế: Docker, Kubernetes, CI/CD và quan sát hệ thống.',
  },
];

const AI_CAPABILITIES = [
  {
    icon: MessagesSquare,
    title: 'NexEdu AI',
    description: 'Hỏi đáp trực tiếp theo ngữ cảnh chủ đề đang học và ôn lại kiến thức ngay trong hội thoại.',
    href: '/ai',
    action: 'Mở NexEdu AI',
    primary: true,
  },
  {
    icon: FileSearch,
    title: 'Phân tích & đối chiếu tài liệu',
    description: 'Tổng hợp vấn đề kỹ thuật phức tạp kèm liên kết nguồn tài liệu gốc để kiểm chứng.',
    href: '/ai',
    action: 'Phân tích cùng AI',
    primary: false,
  },
  {
    icon: Route,
    title: 'Lộ trình từ CV / JD',
    description: 'Trích xuất kỹ năng từ CV hoặc mô tả công việc để dựng lộ trình cá nhân theo khoảng trống năng lực.',
    href: '/my-roadmaps/intelligence',
    action: 'Đối chiếu CV / JD',
    primary: false,
  },
];

const LEARNING_STEPS = [
  {
    step: '01',
    title: 'Chọn mục tiêu nghề nghiệp',
    description: 'Bắt đầu từ vai trò Backend, Frontend, DevOps hoặc một kỹ năng công nghệ cụ thể.',
    href: '/roadmaps',
    action: 'Tìm lộ trình phù hợp',
  },
  {
    step: '02',
    title: 'Khám phá cây tri thức',
    description: 'Xem toàn cảnh lộ trình, phân biệt phần cốt lõi cần nắm và các chủ đề chuyên sâu.',
    href: '#kham-pha-lo-trinh',
    action: 'Khám phá danh mục',
  },
  {
    step: '03',
    title: 'Học sâu & tự theo dõi',
    description: 'Đọc tóm lược bản chất, đối chiếu tài liệu gốc và lưu ghi chú cá nhân theo nhịp riêng.',
    href: '/my-roadmaps',
    action: 'Mở lộ trình cá nhân',
  },
  {
    step: '04',
    title: 'Thực hành cùng Creator',
    description: 'Tham gia lộ trình chuyên sâu và bài tập thực tế do Creator biên soạn.',
    href: '/creator-paths',
    action: 'Xem lộ trình Creator',
  },
];

const TRANSPARENCY_POINTS = [
  {
    title: 'Tri thức cốt lõi mở',
    description: 'Xem lộ trình chuẩn và tóm lược kiến thức mà không cần mua nội dung Creator.',
  },
  {
    title: 'Rõ nội dung, rõ chi phí',
    description: 'Kiểm tra giá, phạm vi hỗ trợ và điều kiện truy cập trước khi đăng ký.',
  },
  {
    title: 'Tiến độ có ngữ cảnh',
    description: 'Tự đánh dấu tiến độ không được xem là bằng chứng đã thành thạo.',
  },
  {
    title: 'Luôn có nguồn để đối chiếu',
    description: 'Tóm lược kiến thức đi cùng liên kết tham khảo đến tài liệu chuyên môn.',
  },
];

async function FeaturedRoadmapsSection() {
  const result = await getRoadmapSummaries({ limit: 100 });
  return (
    <section id="kham-pha-lo-trinh" className="bg-white home-section-pad" aria-labelledby="featured-roadmaps-title">
      <div className="home-band-inner">
        <div className="mb-8 max-w-2xl space-y-2">
          <h2 id="featured-roadmaps-title" className="home-section-title">
            Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu
          </h2>
          <p className="text-base leading-relaxed text-slate-600">
            Chọn lộ trình để xem các chủ đề cốt lõi, chủ đề tự chọn và tài liệu gốc đi kèm.
          </p>
        </div>

        {!result.success || !result.data ? (
          <ErrorState
            compact
            title="Chưa tải được danh mục lộ trình"
            description="Bạn có thể thử tải lại để khám phá các lộ trình chuẩn hóa."
            action={<HomeRetryButton />}
          />
        ) : (
          <RoadmapDiscoveryTabs
            roleRoadmaps={result.data.items.filter(roadmap => roadmap.kind === 'ROLE_BASED')}
            skillRoadmaps={result.data.items.filter(roadmap => roadmap.kind === 'SKILL_BASED')}
            totalRoadmapsCount={result.data.counts.total}
          />
        )}
      </div>
    </section>
  );
}

async function CreatorSection() {
  const result = await listPublicCreatorLearningPathCardsAction({ page: 1, limit: 6, sortBy: 'newest' });
  const paths = result.success && result.data
    ? result.data.items.filter(path => path.schemaVersion === 2).slice(0, 6)
    : null;

  return (
    <section className="bg-white home-section-pad" aria-labelledby="creator-discovery-title">
      <div className="home-band-inner space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl space-y-2">
            <h2 id="creator-discovery-title" className="home-section-title">Học cùng các Creator</h2>
            <p className="text-base leading-relaxed text-slate-600">
              Khám phá các lộ trình thực hành mới nhất do Creator biên soạn theo từng kỹ năng cụ thể.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/creator-paths">
                Xem tất cả lộ trình
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="ghost" className="rounded-xl">
              <Link href="/creators">Danh sách Creator</Link>
            </Button>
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
          <div className="home-creator-grid">
            <CreatorLearningPathCards paths={paths} headingLevel={3} />
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/85 bg-[#f5f8fd] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-slate-700">
            Bạn có kinh nghiệm thực chiến và muốn xây dựng lộ trình bài bản cho cộng đồng?
          </p>
          <Link
            href="/contribute"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
          >
            Trở thành Creator
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function LearningEcosystem() {
  const connections = [
    'M112 78 C280 78 190 260 280 260 C390 260 295 390 448 390',
    'M448 78 C280 78 370 260 280 260 C170 260 265 390 112 390',
  ];
  return (
    <figure className="home-ecosystem" aria-label="Hệ sinh thái học tập NexEdu">
      <svg viewBox="0 0 560 520" preserveAspectRatio="none" fill="none" stroke="currentColor" aria-hidden="true">
        <path
          d="M112 78 Q280 -24 448 78 C580 78 580 390 448 390 Q280 500 112 390 C-20 390 -20 78 112 78Z"
          strokeDasharray="4 7"
          strokeWidth="1.5"
          opacity=".35"
        />
        <path d={connections.join(' ')} strokeWidth="2" opacity=".48" />
        {connections.map((path) => (
          <path key={path} className="home-ecosystem-flow" d={path} pathLength="516" strokeWidth="6" strokeLinecap="round" />
        ))}
        <circle cx="13" cy="234" r="6" fill="white" strokeWidth="3" />
        <circle cx="547" cy="234" r="6" fill="white" strokeWidth="3" />
      </svg>
      <div className="home-ecosystem-core">
        <Image src="/nexedu-logo.svg" alt="" width={76} height={76} />
        NexEdu
      </div>
      <ul>
        {[
          { icon: Route, title: 'Lộ trình', detail: 'Định hướng' },
          { icon: BookOpen, title: 'Kiến thức', detail: 'Xây nền tảng' },
          { icon: Clapperboard, title: 'Creator', detail: 'Thực hành' },
          { icon: BrainCircuit, title: 'NexEdu AI', detail: 'Cá nhân hóa' },
        ].map(({ icon: Icon, title, detail }) => (
          <li key={title}>
            <Icon aria-hidden="true" />
            <strong>{title}</strong>
            <span>{detail}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default function Home() {
  return (
    <PublicPageShell publicPresentation="discovery" fullBleed className="home-page" mainClassName="home-main">
      <Suspense fallback={null}><InstructorRequestFlash /></Suspense>

      {/* Band 1: Restored Original NexEdu Ecosystem Hero */}
      <section className="home-hero-band" aria-labelledby="home-title">
        <div className="home-band-inner py-8 lg:py-10">
          <div className="home-hero">
            <div className="home-hero-composition">
              <div className="home-hero-copy">
                <div className="home-tech-rail" aria-hidden="true">
                  {['java', 'spring-boot', 'react', 'docker', 'postgresql'].map((technology) => (
                    <span key={technology}><TechIcon technology={technology} size={32} fetchPriority="low" /></span>
                  ))}
                </div>
                <h1 id="home-title" className="home-title">
                  Làm chủ sự nghiệp công nghệ qua <span>lộ trình chuẩn hóa</span>
                </h1>
                <p>Bản đồ kỹ năng phân cấp rõ ràng, tri thức bản chất mở và nội dung thực hành từ các Creator.</p>
                <div className="home-hero-actions">
                  <Button asChild size="lg">
                    <Link href="/roadmaps">
                      Khám phá lộ trình
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href="/creator-paths">
                      <BookOpen aria-hidden="true" />
                      Nội dung từ Creator
                    </Link>
                  </Button>
                </div>
                <ul className="home-hero-assurances" aria-label="Cam kết của NexEdu">
                  <li><CheckCircle2 aria-hidden="true" />Tri thức cốt lõi mở</li>
                  <li><BookOpen aria-hidden="true" />Nguồn tài liệu gốc</li>
                  <li><ShieldCheck aria-hidden="true" />Minh bạch cam kết</li>
                  <li><CheckCircle2 aria-hidden="true" />Học theo nhịp riêng</li>
                </ul>
              </div>
              <LearningEcosystem />
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: 3-Tier Knowledge Structure */}
      <section className="home-band-tinted home-section-pad" aria-labelledby="home-knowledge-title">
        <div className="home-band-inner">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-12">
            <div className="space-y-6">
              <div className="space-y-2.5">
                <h2 id="home-knowledge-title" className="home-section-title">
                  Cấu trúc tri thức rõ ràng, không học lan man
                </h2>
                <p className="text-base leading-relaxed text-slate-600">
                  Mỗi lộ trình phân tách rõ phần nền tảng bắt buộc, chuyên môn trọng tâm và kiến thức mở rộng để bạn luôn biết bước tiếp theo.
                </p>
              </div>

              <div className="divide-y divide-slate-200/85 border-y border-slate-200/85">
                {KNOWLEDGE_TIERS.map((item) => (
                  <div key={item.code} className="flex items-start gap-4 py-4">
                    <span className="mt-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
                      {item.code}
                    </span>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-primary">{item.tier}</p>
                      <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-slate-600">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Topic Anatomy Card */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">Bên trong một chủ đề trên NexEdu</p>
                  <h3 className="mt-0.5 text-lg font-semibold text-slate-900">
                    HTTP &amp; Giao thức REST
                  </h3>
                </div>
                <span className="rounded-md border border-primary/20 bg-primary/[0.08] px-2.5 py-1 text-xs font-medium text-primary">
                  Cốt lõi
                </span>
              </div>

              <div className="mt-5 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900">Tóm lược bản chất tiếng Việt</p>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Giải thích ngắn gọn cơ chế vận hành, lý do kỹ thuật và các sai lầm thường gặp khi áp dụng trong dự án thực tế.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <ExternalLink className="size-3.5 text-primary" aria-hidden="true" />
                    Nguồn tài liệu gốc để đối chiếu
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    MDN Web Docs · RFC 9110 · Oracle Java Docs · Docker Official Docs
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                    <NotebookPen className="size-4 text-primary" aria-hidden="true" />
                    Ghi chú cá nhân &amp; đánh dấu trạng thái học tự do
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <Check className="size-3.5" aria-hidden="true" />
                    Học theo nhịp riêng
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Featured Standardized Roadmaps */}
      <Suspense
        fallback={
          <section className="bg-white home-section-pad">
            <div className="home-band-inner">
              <LoadingState compact title="Đang tải danh mục lộ trình…" />
            </div>
          </section>
        }
      >
        <FeaturedRoadmapsSection />
      </Suspense>

      {/* Band 4: NexEdu AI Spotlight */}
      <section className="home-band-tinted home-section-pad" aria-labelledby="nexedu-ai-title">
        <div className="home-band-inner">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-5">
              <div className="space-y-2.5">
                <h2 id="nexedu-ai-title" className="home-section-title">
                  Một trợ lý AI, đồng hành xuyên suốt hành trình học
                </h2>
                <p className="text-base leading-relaxed text-slate-600">
                  Giải đáp theo ngữ cảnh lộ trình, tổng hợp tài liệu chuyên môn và đối chiếu kỹ năng từ CV hoặc mô tả công việc.
                </p>
              </div>

              <div className="space-y-3">
                {AI_CAPABILITIES.map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <Link
                      key={cap.title}
                      href={cap.href}
                      className="group flex items-start gap-3.5 rounded-xl border border-slate-200/90 bg-white p-4 transition-colors hover:border-primary/40 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className={
                          cap.primary
                            ? 'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white'
                            : 'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary'
                        }
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 group-hover:text-primary">
                            {cap.title}
                          </h3>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                            {cap.action}
                            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{cap.description}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Grounded AI Workspace Preview */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.14)] sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Sparkles className="size-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-slate-900">Phiên hỏi đáp NexEdu AI</span>
                  </div>
                  <span className="text-xs text-slate-500">Ngữ cảnh: Lộ trình Backend</span>
                </div>

                <div className="mt-4 space-y-4">
                  <div className="ml-auto max-w-[90%] rounded-xl border border-primary/15 bg-primary/[0.06] px-4 py-3 text-sm font-medium text-slate-900">
                    @Transactional trong Spring Boot hoạt động như thế nào và vì sao self-invocation lại làm mất transaction?
                  </div>

                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/75 p-4">
                    <p className="text-sm leading-relaxed text-slate-700">
                      Spring AOP tạo proxy bao quanh bean để mở và commit transaction khi lời gọi đi từ bên ngoài proxy. Khi một phương thức trong cùng class gọi trực tiếp <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs text-slate-800">this.methodB()</code>, lời gọi bỏ qua proxy nên interceptor không chạy.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                        Nguồn: Spring Framework Docs · Transaction Management
                      </span>
                      <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                        Chủ đề: Spring Boot Core
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>Phản hồi bám sát chủ đề và tài liệu tham khảo</span>
                  <Link href="/ai" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                    Trải nghiệm NexEdu AI
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 5: Creator Paths Discovery */}
      <Suspense
        fallback={
          <section className="bg-white home-section-pad">
            <div className="home-band-inner">
              <LoadingState compact title="Đang tải nội dung Creator…" />
            </div>
          </section>
        }
      >
        <CreatorSection />
      </Suspense>

      {/* Band 6: 4-Step Learning Progression, Transparency & Final CTA */}
      <section className="home-band-tinted home-section-pad" aria-labelledby="how-nexedu-works-title">
        <div className="home-band-inner space-y-14">
          {/* 4-Step Horizontal Progression */}
          <div className="space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 id="how-nexedu-works-title" className="home-section-title">
                Hành trình học tập theo nhịp của bạn
              </h2>
              <p className="text-base leading-relaxed text-slate-600">
                Bốn bước từ chọn mục tiêu đến học sâu và thực hành. Bạn tự quyết định thứ tự và tốc độ phù hợp.
              </p>
            </div>

            <ol className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {LEARNING_STEPS.map((step) => (
                <li key={step.step} className="flex flex-col border-t-2 border-primary/25 pt-4">
                  <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                    Bước {step.step}
                  </span>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{step.description}</p>
                  <Link
                    href={step.href}
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                  >
                    {step.action}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ol>
          </div>

          {/* Transparency Principles */}
          <div
            className="grid grid-cols-1 gap-8 border-t border-slate-200/85 pt-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-center"
            aria-labelledby="transparency-title"
          >
            <div className="space-y-2">
              <h2 id="transparency-title" className="home-section-title">
                Học tập thực chất, tôn trọng người học
              </h2>
              <p className="text-base leading-relaxed text-slate-600">
                Kiến thức có nguồn, nội dung có phạm vi và lựa chọn có thông tin rõ ràng.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {TRANSPARENCY_POINTS.map((point) => (
                <div key={point.title} className="flex items-start gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900">{point.title}</h3>
                    <p className="text-xs leading-relaxed text-slate-600">{point.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Final CTA Banner */}
          <div
            className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-6 py-10 text-center shadow-[0_12px_36px_-20px_rgba(15,23,42,0.16)] sm:px-10 md:py-12"
            aria-labelledby="home-final-title"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-primary" aria-hidden="true" />
            <h2 id="home-final-title" className="mx-auto max-w-2xl text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Sẵn sàng làm chủ con đường công nghệ của bạn?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Khám phá lộ trình theo vai trò nghề nghiệp hoặc kỹ năng mục tiêu. Kiến thức nền tảng luôn mở để bạn bắt đầu.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <HomeLearningCta className="rounded-xl font-semibold" />
              <HomeFinalSecondaryCta />
            </div>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
