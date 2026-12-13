'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Layers, Route } from 'lucide-react';
import type { Roadmap } from '@lms/types';
import type { RoadmapSummaryItem } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { getRoadmapKindTheme } from '@/components/roadmap/reader/roadmap-tech-theme';
import { cn } from '@/lib/utils';

const PREFERRED_ROLE_ORDER = ['backend', 'frontend', 'devops', 'ai-ml-engineer', 'full-stack', 'cloud-engineer', 'api-designer', 'data-engineer', 'security-engineer'];
const PREFERRED_SKILL_ORDER = ['docker', 'spring-boot', 'react', 'kubernetes', 'postgresql', 'git-github', 'nextjs', 'sql', 'python', 'linux'];
type RoadmapDiscoveryCardItem = Roadmap | RoadmapSummaryItem;

interface RoadmapDiscoveryTabsProps {
  roleRoadmaps: RoadmapDiscoveryCardItem[];
  skillRoadmaps: RoadmapDiscoveryCardItem[];
  totalRoadmapsCount: number;
}

function roadmapInScope(roadmap: RoadmapDiscoveryCardItem): string[] {
  return 'inScopePreview' in roadmap ? roadmap.inScopePreview : roadmap.scope.inScope;
}
function roadmapPlacementCount(roadmap: RoadmapDiscoveryCardItem): number {
  return 'placementCount' in roadmap ? roadmap.placementCount : roadmap.placements.length;
}
function roadmapBranchCount(roadmap: RoadmapDiscoveryCardItem): number {
  return 'branchCount' in roadmap ? roadmap.branchCount : roadmap.branches.length;
}

export function RoadmapDiscoveryTabs({ roleRoadmaps, skillRoadmaps, totalRoadmapsCount }: RoadmapDiscoveryTabsProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'role' | 'skill'>('all');
  const sortedRoleRoadmaps = useMemo(() => [...roleRoadmaps].sort((a, b) => {
    const left = PREFERRED_ROLE_ORDER.indexOf(a.slug);
    const right = PREFERRED_ROLE_ORDER.indexOf(b.slug);
    return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right) || a.title.localeCompare(b.title, 'vi');
  }), [roleRoadmaps]);
  const sortedSkillRoadmaps = useMemo(() => [...skillRoadmaps].sort((a, b) => {
    const left = PREFERRED_SKILL_ORDER.indexOf(a.slug);
    const right = PREFERRED_SKILL_ORDER.indexOf(b.slug);
    return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right) || a.title.localeCompare(b.title, 'vi');
  }), [skillRoadmaps]);
  const displayedRoadmaps = activeTab === 'role' ? sortedRoleRoadmaps.slice(0, 6)
    : activeTab === 'skill' ? sortedSkillRoadmaps.slice(0, 6)
      : [...sortedRoleRoadmaps.slice(0, 3), ...sortedSkillRoadmaps.slice(0, 3)];

  return (
    <div className="flex flex-col gap-6">
      <div className="inline-flex w-fit flex-wrap gap-1 rounded-xl border border-slate-200/85 bg-slate-50 p-1" role="group" aria-label="Phân loại lộ trình">
        {([
          { id: 'all', title: 'Khám phá', count: roleRoadmaps.length + skillRoadmaps.length },
          { id: 'role', title: 'Theo nghề nghiệp', count: roleRoadmaps.length },
          { id: 'skill', title: 'Theo kỹ năng', count: skillRoadmaps.length },
        ] as const).map(tab => (
          <button
            type="button"
            key={tab.id}
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'inline-flex min-h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              activeTab === tab.id
                ? 'bg-white font-semibold text-primary shadow-2xs ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900',
            )}
          >
            {tab.title}
            <span className={cn('text-xs tabular-nums', activeTab === tab.id ? 'text-primary' : 'text-slate-400')}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {displayedRoadmaps.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có lộ trình trong nhóm này"
          description="Bạn có thể chọn nhóm khác hoặc mở danh mục để khám phá các lộ trình hiện có."
          action={<Button asChild variant="outline"><Link href="/roadmaps">Mở danh mục lộ trình</Link></Button>}
        />
      ) : (
        <div className="home-roadmap-collection" data-filter={activeTab}>
          {displayedRoadmaps.map(roadmap => {
            const isRole = roadmap.kind === 'ROLE_BASED';
            const theme = getRoadmapKindTheme(roadmap.slug, roadmap.kind);
            const ThemeIcon = theme.icon;
            const topics = roadmapInScope(roadmap).filter(topic => topic !== roadmap.title);
            return (
              <article key={roadmap.id} className={cn('home-discovery-entry', isRole ? 'is-role' : 'is-skill')}>
                <Link href={`/roadmaps/${roadmap.slug}`} className="home-discovery-link group">
                  <div className="home-discovery-meta">
                    <span className="home-discovery-icon">
                      <ThemeIcon className="size-7" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-slate-500">
                        {isRole ? 'Nghề nghiệp' : 'Kỹ năng'}
                      </span>
                      <h3>{roadmap.title}</h3>
                    </div>
                  </div>
                  <div className="home-discovery-copy">
                    <p>{roadmap.description}</p>
                    {topics.length > 0 && (
                      <div className="home-discovery-scope">
                        {topics.slice(0, 3).map(topic => <span key={topic}>{topic}</span>)}
                        {topics.length > 3 && <span>+{topics.length - 3}</span>}
                      </div>
                    )}
                  </div>
                  <div className="home-discovery-footer">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                      {isRole ? <Route className="size-3.5" aria-hidden="true" /> : <Layers className="size-3.5" aria-hidden="true" />}
                      {roadmapPlacementCount(roadmap)} chủ đề{roadmapBranchCount(roadmap) > 0 && ` · ${roadmapBranchCount(roadmap)} nhánh`}
                    </span>
                    <span className="home-discovery-action">
                      Xem chi tiết
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </article>
            );
          })}
        </div>
      )}

      {displayedRoadmaps.length > 0 && (
        <div className="home-catalog-footer">
          <Button asChild variant="outline" className="rounded-xl px-5">
            <Link href="/roadmaps">
              Xem toàn bộ {totalRoadmapsCount} lộ trình chuẩn hóa
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
