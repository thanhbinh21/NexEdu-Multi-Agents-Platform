'use client';

import Link from 'next/link';
import { ArrowUpRight, Compass, GraduationCap, Plus } from 'lucide-react';
import { LearningActivity } from '@/components/learning/dashboard/current-learning-activity';
import { DashboardSkeleton } from '@/components/learning/dashboard/dashboard-skeleton';
import { RoadmapContinueLearning } from '@/components/dashboard/roadmap-continue-learning';
import { Agent1Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { PersonalRoadmapContinue } from '@/components/dashboard/personal-roadmap-continue';
import { CreatorPathsDashboardSection } from '@/components/learning/dashboard/creator-paths-dashboard-section';

const WORKSPACE_SHORTCUTS = [
  {
    href: '/ai',
    title: 'NexEdu AI',
    description: 'Hỏi đáp theo ngữ cảnh, ôn tập & lập My Roadmap',
    iconKind: 'agent1' as const,
  },
  {
    href: '/my-roadmaps/intelligence',
    title: 'Lộ trình từ CV / JD',
    description: 'Trích xuất kỹ năng từ CV/JD & đối chiếu catalog',
    iconKind: 'cvjd' as const,
  },
  {
    href: '/roadmaps',
    title: 'Lộ trình chuẩn NexEdu',
    description: 'Đọc kiến thức cốt lõi miễn phí theo Role hoặc Skill',
    iconKind: 'roadmaps' as const,
  },
  {
    href: '/creator-paths',
    title: 'Nội dung Creator',
    description: 'Bài giảng thực hành chuyên sâu & cấp chứng chỉ',
    iconKind: 'creator' as const,
  },
];

export function DashboardContent({ view = 'overview' }: { view?: 'overview' | 'activity' }) {
  const { user } = useAppSelector((state) => state.auth);

  if (!user) return <DashboardSkeleton />;

  const isActivity = view === 'activity';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isActivity ? 'Lịch sử' : 'Không gian học tập'}
        title={isActivity ? 'Hoạt động học tập' : 'Tổng quan học tập'}
        description={
          isActivity
            ? 'Vị trí đọc đã lưu và các hoạt động học tập trước đây.'
            : `Chào ${user.name} · Tiếp tục lộ trình gần nhất hoặc mở không gian học phù hợp.`
        }
        variant="workspace"
        actions={
          !isActivity ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/roadmaps">
                  <Compass className="mr-1.5 size-4" aria-hidden="true" />
                  Khám phá lộ trình
                </Link>
              </Button>
              <Button asChild className="rounded-xl">
                <Link href="/my-roadmaps/new">
                  <Plus className="mr-1.5 size-4" aria-hidden="true" />
                  Tạo lộ trình cá nhân
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      {isActivity ? (
        <LearningActivity userId={user.id} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
          {/* Primary Learning Zone */}
          <div className="min-w-0 space-y-6">
            <RoadmapContinueLearning />
            <CreatorPathsDashboardSection userId={user.id} />
          </div>

          {/* Right Utility Rail */}
          <aside className="min-w-0 space-y-6" aria-label="Lộ trình cá nhân và công cụ học tập">
            <PersonalRoadmapContinue />

            <section
              aria-labelledby="dashboard-tools-heading"
              className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 id="dashboard-tools-heading" className="text-sm font-semibold text-slate-900">
                  Công cụ &amp; lối tắt
                </h2>
                <span className="text-xs text-slate-500">Không gian học tập</span>
              </div>

              <div className="divide-y divide-slate-100">
                {WORKSPACE_SHORTCUTS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50">
                      {item.iconKind === 'agent1' ? (
                        <Agent1Avatar className="size-5" />
                      ) : item.iconKind === 'cvjd' ? (
                        <CareerRoadmapAvatar className="size-5" />
                      ) : item.iconKind === 'roadmaps' ? (
                        <Compass className="size-4 text-primary" aria-hidden="true" />
                      ) : (
                        <GraduationCap className="size-4 text-emerald-600" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-primary">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">{item.description}</p>
                    </div>
                    <ArrowUpRight
                      className="size-4 shrink-0 text-slate-400 transition-colors group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
