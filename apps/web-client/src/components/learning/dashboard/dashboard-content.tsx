'use client';

import Link from 'next/link';
import { ArrowUpRight, Compass, GraduationCap, Plus } from 'lucide-react';
import { LearningActivity } from '@/components/learning/dashboard/current-learning-activity';
import { DashboardSkeleton } from '@/components/learning/dashboard/dashboard-skeleton';
import { RoadmapContinueLearning } from '@/components/dashboard/roadmap-continue-learning';
import { Agent1Avatar, Agent2Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { PersonalRoadmapContinue } from '@/components/dashboard/personal-roadmap-continue';
import { CreatorPathsDashboardSection } from '@/components/learning/dashboard/creator-paths-dashboard-section';

export function DashboardContent({ view = 'overview' }: { view?: 'overview' | 'activity' }) {
  const { user } = useAppSelector((state) => state.auth);

  if (!user) return <DashboardSkeleton />;

  const isActivity = view === 'activity';

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={isActivity ? 'Lịch sử' : 'Không gian học tập'}
        title={isActivity ? 'Hoạt động học tập' : `Xin chào, ${user.name}`}
        description={isActivity
          ? 'Vị trí đọc đã lưu và các hoạt động học tập trước đây.'
          : 'Học tự do theo nhịp của bạn: tiếp tục từ vị trí gần nhất hoặc khám phá lộ trình mới.'}
        variant="workspace"
        actions={!isActivity ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="rounded-xl bg-white/75 font-semibold shadow-xs">
              <Link href="/roadmaps">
                <Compass className="mr-1.5 size-4" aria-hidden="true" />
                Khám phá lộ trình
              </Link>
            </Button>
            <Button asChild className="rounded-xl font-semibold shadow-xs">
              <Link href="/my-roadmaps/new">
                <Plus className="mr-1.5 size-4" aria-hidden="true" />
                Tạo lộ trình cá nhân
              </Link>
            </Button>
          </div>
        ) : undefined}
      />
      {isActivity ? (
        <LearningActivity userId={user.id} />
      ) : (
        <>
          <section aria-label="Lối tắt bắt đầu nhanh" className="grid gap-3 sm:grid-cols-3">
            <Link
              href="/roadmaps"
              className="glass-panel flex items-start gap-3 rounded-2xl border-border/70 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                <Compass className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Chọn lộ trình chuẩn</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Đọc kiến thức cốt lõi miễn phí theo Role hoặc Skill.</p>
              </div>
            </Link>
            <Link
              href="/my-roadmaps/intelligence"
              className="glass-panel flex items-start gap-3 rounded-2xl border-border/70 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
                <CareerRoadmapAvatar className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Tạo từ CV / JD</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Tổng hợp kỹ năng thành lộ trình cá nhân linh hoạt.</p>
              </div>
            </Link>
            <Link
              href="/creator-paths"
              className="glass-panel flex items-start gap-3 rounded-2xl border-border/70 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-success/20 bg-success/10 text-success">
                <GraduationCap className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Nội dung Creator</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Bài giảng chuyên sâu và lộ trình cấp chứng chỉ.</p>
              </div>
            </Link>
          </section>

          <section aria-labelledby="dashboard-ai-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="dashboard-ai-heading" className="text-sm font-semibold tracking-tight text-foreground">
                Không gian Trợ lý AI
              </h2>
              <span className="text-xs text-muted-foreground">3 công cụ hỗ trợ học tập</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  href: '/my-roadmaps/operator',
                  title: 'Trợ lý học tập',
                  desc: 'Hỏi đáp theo ngữ cảnh lộ trình & tạo My Roadmap',
                  tone: 'primary' as const,
                  avatar: <Agent1Avatar className="size-5" />,
                },
                {
                  href: '/research',
                  title: 'Nghiên cứu công nghệ',
                  desc: 'Tổng hợp chủ đề chuyên sâu có dẫn chứng & PDF',
                  tone: 'info' as const,
                  avatar: <Agent2Avatar className="size-5" />,
                },
                {
                  href: '/my-roadmaps/intelligence',
                  title: 'Lộ trình từ CV / JD',
                  desc: 'Trích xuất kỹ năng từ CV/JD & đối chiếu catalog',
                  tone: 'primary' as const,
                  avatar: <CareerRoadmapAvatar className="size-5" />,
                },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex items-center gap-3 rounded-2xl border border-border/70 bg-card/85 p-3.5 shadow-2xs backdrop-blur-md transition-all hover:border-primary/35 hover:bg-card hover:shadow-sm"
                >
                  <span
                    className={
                      item.tone === 'info'
                        ? 'flex size-9 shrink-0 items-center justify-center rounded-xl border border-info/25 bg-info/10'
                        : 'flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10'
                    }
                  >
                    {item.avatar}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>

          <RoadmapContinueLearning />
          <PersonalRoadmapContinue />
          <CreatorPathsDashboardSection userId={user.id} />
        </>
      )}
    </div>
  );
}
