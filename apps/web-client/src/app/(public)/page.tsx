import { Agent1Avatar, Agent2Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Check, CheckCircle2, FileSearch, MessagesSquare, Route, NotebookPen, Network, ShieldCheck } from 'lucide-react';
import { getRoadmap, getRoadmapSummaries } from '@/app/actions/roadmap';
import { listPublicCreatorLearningPathCardsAction } from '@/app/actions/creator-learning-path';
import { InstructorRequestFlash } from '@/components/home/InstructorRequestFlash';
import { HomeFinalSecondaryCta, HomeLearningCta } from '@/components/home/home-learning-cta';
import { HomeRetryButton } from '@/components/home/home-retry-button';
import { HeroLivingRoadmap } from '@/components/home/hero-living-roadmap';
import { toHeroRoadmapPreview } from '@/components/home/hero-roadmap-preview';
import { RoadmapDiscoveryTabs } from '@/components/home/roadmap-discovery-tabs';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import './home-page.css';

const LEARNING_STEPS = [
  { icon: Route, title: 'Chọn mục tiêu nghề nghiệp', description: 'Bắt đầu từ vai trò Backend, Frontend, DevOps hoặc một kỹ năng công nghệ cụ thể.', href: '/roadmaps', action: 'Tìm lộ trình phù hợp' },
  { icon: Network, title: 'Khám phá cây tri thức', description: 'Xem toàn cảnh lộ trình, phân biệt kiến thức cốt lõi và các nhánh chuyên sâu.', href: '#kham-pha-lo-trinh', action: 'Khám phá danh mục' },
  { icon: NotebookPen, title: 'Học sâu & tự luyện', description: 'Đọc tóm lược, đối chiếu tài liệu gốc, ghi chú và tự theo dõi tiến độ học.', href: '/my-roadmaps', action: 'Khám phá lộ trình cá nhân' },
  { icon: BookOpen, title: 'Thực hành cùng Creator', description: 'Học nội dung chuyên sâu và luyện tập theo lộ trình do Creator biên soạn.', href: '/creator-paths', action: 'Xem lộ trình Creator' },
];
const TRANSPARENCY_POINTS = [
  { title: 'Tri thức cốt lõi mở', description: 'Xem lộ trình chuẩn và tóm lược kiến thức mà không cần mua nội dung Creator.' },
  { title: 'Rõ nội dung, rõ chi phí', description: 'Kiểm tra giá, phạm vi hỗ trợ và điều kiện truy cập trước khi đăng ký.' },
  { title: 'Tiến độ có ngữ cảnh', description: 'Tự đánh dấu tiến độ không được xem là bằng chứng đã thành thạo.' },
  { title: 'Luôn có nguồn để đối chiếu', description: 'Tóm lược kiến thức đi cùng liên kết tham khảo đến tài liệu chuyên môn.' },
];

async function HeroPreview() {
  const results = await Promise.all(['backend', 'frontend', 'devops', 'ai-ml-engineer'].map(slug => getRoadmap(slug)));
  const tracks = results.flatMap(result => result.success && result.data ? [toHeroRoadmapPreview(result.data)] : [])
    .filter(track => track.topics.length > 0);
  return <HeroLivingRoadmap tracks={tracks} />;
}

async function FeaturedRoadmapsSection() {
  const result = await getRoadmapSummaries({ limit: 100 });
  return (
    <section id="kham-pha-lo-trinh" className="home-container home-section" aria-labelledby="featured-roadmaps-title">
      <div className="home-section-intro">
        <h2 id="featured-roadmaps-title" className="home-section-title">Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu</h2>
        <p className="home-section-description">Mỗi lộ trình phân biệt rõ kiến thức cốt lõi (Required), khuyến nghị (Recommended) và mở rộng (Optional), giúp bạn chọn phần cần học.</p>
      </div>
      {!result.success || !result.data ? (
        <ErrorState compact title="Chưa tải được danh mục lộ trình" description="Bạn có thể thử tải lại để khám phá các lộ trình chuẩn hóa." action={<HomeRetryButton />} />
      ) : (
        <RoadmapDiscoveryTabs roleRoadmaps={result.data.items.filter(roadmap => roadmap.kind === 'ROLE_BASED')}
          skillRoadmaps={result.data.items.filter(roadmap => roadmap.kind === 'SKILL_BASED')} totalRoadmapsCount={result.data.counts.total} />
      )}
    </section>
  );
}

async function CreatorSection() {
  const result = await listPublicCreatorLearningPathCardsAction({ page: 1, limit: 6, sortBy: 'newest' });
  const paths = result.success && result.data ? result.data.items.filter(path => path.schemaVersion === 2).slice(0, 6) : null;
  return (
    <section className="home-container home-section" aria-labelledby="creator-discovery-title">
        <div className="home-creator-intro">
          <div className="home-section-intro">
            <h2 id="creator-discovery-title" className="home-section-title">Học cùng các Creator</h2>
            <p className="home-section-description">Khám phá lộ trình được biên soạn và xuất bản bởi các Creator trên NexEdu.</p>
          </div>
          <div className="home-section-actions">
            <Button asChild variant="outline"><Link href="/creator-paths">Xem tất cả lộ trình<ArrowRight aria-hidden="true" /></Link></Button>
            <Button asChild variant="ghost"><Link href="/creators">Danh sách Creator</Link></Button>
            <Button asChild variant="ghost"><Link href="/contribute">Trở thành Creator</Link></Button>
          </div>
        </div>
        {paths === null ? (
          <ErrorState compact title="Chưa tải được lộ trình Creator" description="Bạn có thể thử tải lại để xem các lộ trình đã xuất bản." action={<HomeRetryButton />} />
        ) : paths.length === 0 ? (
          <EmptyState compact title="Chưa có lộ trình Creator để giới thiệu" description="Hãy xem danh sách Creator hoặc quay lại sau để khám phá các lộ trình mới."
            action={<Button asChild variant="outline"><Link href="/creators">Danh sách Creator</Link></Button>} />
        ) : (
          <div className="home-creator-grid"><CreatorLearningPathCards paths={paths} headingLevel={3} /></div>
        )}
    </section>
  );
}

export default function Home() {
  return (
    <PublicPageShell className="home-page" mainClassName="home-main">
      <Suspense fallback={null}><InstructorRequestFlash /></Suspense>
      <section className="home-container home-hero" aria-labelledby="home-title">
        <div className="home-hero-composition">
          <div className="home-hero-copy">
            <h1 id="home-title" className="home-title">Làm chủ sự nghiệp công nghệ qua <span>lộ trình chuẩn hóa</span></h1>
            <p>Bản đồ kỹ năng phân cấp rõ ràng, tri thức bản chất mở và nội dung thực hành từ các Creator.</p>
            <div className="home-hero-actions">
              <Button asChild size="lg"><Link href="/roadmaps">Khám phá lộ trình<ArrowRight aria-hidden="true" /></Link></Button>
              <Button asChild variant="outline" size="lg"><Link href="/creator-paths"><BookOpen aria-hidden="true" />Nội dung từ Creator</Link></Button>
            </div>
            <ul className="home-hero-assurances" aria-label="Cam kết của NexEdu">
              <li><CheckCircle2 aria-hidden="true" />Tri thức cốt lõi mở</li>
              <li><BookOpen aria-hidden="true" />Nguồn tài liệu gốc</li>
              <li><ShieldCheck aria-hidden="true" />Minh bạch cam kết</li>
              <li><CheckCircle2 aria-hidden="true" />Học theo nhịp riêng</li>
            </ul>
          </div>
          <Suspense fallback={<div className="home-preview-loading"><LoadingState compact title="Đang mở lộ trình mẫu…" /></div>}><HeroPreview /></Suspense>
        </div>
      </section>

      <section className="home-container home-section" aria-labelledby="home-knowledge-title">
        <div className="home-section-intro home-centered-intro">
          <h2 id="home-knowledge-title" className="home-section-title">Cấu trúc tri thức rõ ràng, không học lan man</h2>
          <p className="home-section-description">NexEdu đặt từng chủ đề trong bức tranh kiến thức chung, giúp bạn biết mình đang ở đâu và chọn bước học tiếp theo.</p>
        </div>
        <div className="home-knowledge-features">
          <div className="home-feature home-feature-hierarchy">
            <Network className="home-feature-icon" aria-hidden="true" />
            <h3>Bản đồ tri thức phân cấp 3 tầng</h3>
            <p>Phân biệt phần nền tảng cần nắm, chuyên môn nên học và những hướng mở rộng phù hợp với mục tiêu.</p>
            <div className="home-knowledge-levels">
              <div><span>Cốt lõi · Required</span><strong>Kiến thức nền tảng</strong><p>HTTP, REST, Git, cấu trúc dữ liệu</p></div>
              <div><span>Khuyến nghị · Recommended</span><strong>Chuyên môn theo hướng đi</strong><p>Java, Spring Boot, React, SQL</p></div>
              <div><span>Mở rộng · Optional</span><strong>Thực hành chuyên sâu</strong><p>Docker, CI/CD, Cloud</p></div>
            </div>
          </div>
          <div className="home-feature">
            <BookOpen className="home-feature-icon" aria-hidden="true" />
            <h3>Tri thức bản chất tiếng Việt</h3>
            <p>Tóm lược ngắn gọn, giải thích cơ chế vận hành và có nguồn tham khảo để bạn đọc sâu hơn.</p>
            <p className="home-source-note">Đối chiếu tài liệu gốc như MDN Web Docs, RFC, Oracle và Docker Docs.</p>
          </div>
          <div className="home-feature home-feature-progress">
            <div><NotebookPen className="home-feature-icon" aria-hidden="true" /><h3>Tự theo dõi tiến độ & ghi chú từng chủ đề</h3><p>Đánh dấu trạng thái học, lưu ghi chú cá nhân và luyện tập củng cố trên từng chủ đề.</p></div>
            <span><Check aria-hidden="true" />Học tự do theo nhịp riêng</span>
          </div>
        </div>
      </section>

      <Suspense fallback={<div className="home-container home-section"><LoadingState compact title="Đang tải danh mục lộ trình…" /></div>}><FeaturedRoadmapsSection /></Suspense>
      <Suspense fallback={<div className="home-container home-section"><LoadingState compact title="Đang tải nội dung Creator…" /></div>}><CreatorSection /></Suspense>

      <section className="home-container home-section" aria-labelledby="how-nexedu-works-title">
        <div className="home-section-intro home-centered-intro">
          <h2 id="how-nexedu-works-title" className="home-section-title">Hành trình học tập theo nhịp của bạn</h2>
          <p className="home-section-description">Bốn bước từ lựa chọn mục tiêu đến học sâu và thực hành. Bạn tự quyết định thứ tự và tốc độ phù hợp.</p>
        </div>
        <ol className="home-learning-journey">
          {LEARNING_STEPS.map(({ icon: Icon, ...step }, index) => (
            <li key={step.title}>
              <div className="home-journey-node"><Icon aria-hidden="true" /><span>{index + 1}</span></div>
              <h3>{step.title}</h3><p>{step.description}</p>
              <Link href={step.href} className="home-text-link">{step.action}<ArrowRight className="size-4" aria-hidden="true" /></Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-container home-section home-panel" aria-labelledby="nexedu-ai-title">
        <div className="home-section-intro">
          <h2 id="nexedu-ai-title" className="home-section-title">Một trợ lý AI, đồng hành xuyên suốt hành trình học</h2>
          <p className="home-section-description">Từ giải đáp theo chủ đề đang học, ôn tập và phân tích kiến thức đến đối chiếu lộ trình với CV hoặc mô tả công việc.</p>
        </div>
        <div className="home-ai-cards">
          <div className="home-ai-card">
            <MessagesSquare className="home-feature-icon" aria-hidden="true" />
            <h3>NexEdu AI</h3>
            <p>Làm rõ khái niệm theo ngữ cảnh đang học, ôn tập chủ động và tiếp tục hỏi đáp trong cùng hội thoại.</p>
            <Button asChild><Link href="/ai">Mở NexEdu AI<ArrowRight aria-hidden="true" /></Link></Button>
          </div>
          <div className="home-ai-card">
            <FileSearch className="home-feature-icon" aria-hidden="true" />
            <h3>Phân tích & nghiên cứu</h3>
            <p>Đối chiếu tài liệu, tổng hợp vấn đề kỹ thuật có nguồn tham khảo và lưu kết quả trong cuộc trò chuyện.</p>
            <Button asChild variant="outline"><Link href="/ai">Phân tích cùng AI<ArrowRight aria-hidden="true" /></Link></Button>
          </div>
          <div className="home-ai-card">
            <Route className="home-feature-icon" aria-hidden="true" />
            <h3>Lộ trình từ CV / JD</h3>
            <p>Kết nối kỹ năng trong hồ sơ hoặc mô tả công việc với Catalog NexEdu để tìm hướng học phù hợp.</p>
            <Button asChild variant="outline"><Link href="/my-roadmaps/intelligence">Đối chiếu CV / JD<ArrowRight aria-hidden="true" /></Link></Button>
          </div>
        </div>
      </section>

      <section className="home-container home-section home-panel home-trust-section" aria-labelledby="transparency-title">
        <div className="home-section-intro">
          <h2 id="transparency-title" className="home-section-title">Học tập thực chất, tôn trọng người học</h2>
          <p className="home-section-description">Kiến thức có nguồn, nội dung có phạm vi và lựa chọn có thông tin rõ ràng.</p>
        </div>
        <div className="home-trust-points">
          {TRANSPARENCY_POINTS.map(point => (
            <div key={point.title}><Check aria-hidden="true" /><h3>{point.title}</h3><p>{point.description}</p></div>
          ))}
        </div>
      </section>
      <section className="home-container home-final-section" aria-labelledby="home-final-title">
        <div className="home-final-composition"><div><h2 id="home-final-title">Sẵn sàng làm chủ con đường công nghệ của bạn?</h2><p>Khám phá lộ trình theo vai trò nghề nghiệp hoặc kỹ năng mục tiêu. Kiến thức nền tảng mở để bạn bắt đầu.</p></div>
          <div className="home-final-actions"><HomeLearningCta className="font-medium" /><HomeFinalSecondaryCta /></div>
        </div>
      </section>
    </PublicPageShell>
  );
}
