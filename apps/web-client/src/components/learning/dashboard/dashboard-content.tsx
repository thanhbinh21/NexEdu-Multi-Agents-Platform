'use client';

import Link from 'next/link';
import { Compass, GraduationCap, Plus, Route, Sparkles } from 'lucide-react';
import { LearningActivity } from '@/components/learning/dashboard/current-learning-activity';
import { DashboardSkeleton } from '@/components/learning/dashboard/dashboard-skeleton';
import { RoadmapContinueLearning } from '@/components/dashboard/roadmap-continue-learning';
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
              className="glass-panel flex items-start gap-3 rounded-2xl border-white/75 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <Compass className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Chọn lộ trình chuẩn</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Đọc kiến thức cốt lõi miễn phí theo Role hoặc Skill.</p>
              </div>
            </Link>
            <Link
              href="/my-roadmaps/intelligence"
              className="glass-panel flex items-start gap-3 rounded-2xl border-white/75 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Tạo từ CV / JD</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Tổng hợp kỹ năng thành lộ trình cá nhân linh hoạt.</p>
              </div>
            </Link>
            <Link
              href="/creator-paths"
              className="glass-panel flex items-start gap-3 rounded-2xl border-white/75 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <GraduationCap className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Nội dung Creator</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Bài giảng chuyên sâu và lộ trình cấp chứng chỉ.</p>
              </div>
            </Link>
          </section>

          <RoadmapContinueLearning />
          <PersonalRoadmapContinue />
          <CreatorPathsDashboardSection userId={user.id} />
        </>
      )}
    </div>
  );
}
