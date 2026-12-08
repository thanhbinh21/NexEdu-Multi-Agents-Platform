'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Layers, Route, Sparkles } from 'lucide-react';
import type { Roadmap } from '@lms/types';
import type { RoadmapSummaryItem } from '@/app/actions/roadmap';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getRoadmapKindTheme } from '@/components/roadmap/reader/roadmap-tech-theme';

const PREFERRED_ROLE_ORDER = [
  'backend',
  'frontend',
  'devops',
  'ai-ml-engineer',
  'full-stack',
  'cloud-engineer',
  'api-designer',
  'data-engineer',
  'security-engineer',
];

const PREFERRED_SKILL_ORDER = [
  'docker',
  'spring-boot',
  'react',
  'kubernetes',
  'postgresql',
  'git-github',
  'nextjs',
  'sql',
  'python',
  'linux',
];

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

export function RoadmapDiscoveryTabs({
  roleRoadmaps,
  skillRoadmaps,
  totalRoadmapsCount,
}: RoadmapDiscoveryTabsProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'role' | 'skill'>('all');

  const sortedRoleRoadmaps = useMemo(() => {
    return [...roleRoadmaps].sort((a, b) => {
      const idxA = PREFERRED_ROLE_ORDER.indexOf(a.slug);
      const idxB = PREFERRED_ROLE_ORDER.indexOf(b.slug);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.title.localeCompare(b.title, 'vi');
    });
  }, [roleRoadmaps]);

  const sortedSkillRoadmaps = useMemo(() => {
    return [...skillRoadmaps].sort((a, b) => {
      const idxA = PREFERRED_SKILL_ORDER.indexOf(a.slug);
      const idxB = PREFERRED_SKILL_ORDER.indexOf(b.slug);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.title.localeCompare(b.title, 'vi');
    });
  }, [skillRoadmaps]);

  const displayedRoadmaps =
    activeTab === 'role'
      ? sortedRoleRoadmaps.slice(0, 6)
      : activeTab === 'skill'
        ? sortedSkillRoadmaps.slice(0, 6)
        : [...sortedRoleRoadmaps.slice(0, 3), ...sortedSkillRoadmaps.slice(0, 3)];

  return (
    <div className="space-y-6">
      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/50 pb-3" role="tablist" aria-label="Phân loại lộ trình">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'all'}
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'all'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'border border-border/70 bg-white/70 text-muted-foreground hover:bg-white hover:text-foreground'
          }`}
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          Tất cả tiêu biểu ({roleRoadmaps.length + skillRoadmaps.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'role'}
          onClick={() => setActiveTab('role')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'role'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'border border-border/70 bg-white/70 text-muted-foreground hover:bg-white hover:text-foreground'
          }`}
        >
          <Route className="size-3.5" aria-hidden="true" />
          Lộ trình Nghề nghiệp ({roleRoadmaps.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'skill'}
          onClick={() => setActiveTab('skill')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'skill'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'border border-border/70 bg-white/70 text-muted-foreground hover:bg-white hover:text-foreground'
          }`}
        >
          <Layers className="size-3.5" aria-hidden="true" />
          Kỹ năng Chuyên sâu ({skillRoadmaps.length})
        </button>
      </div>

      {/* Roadmaps Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {displayedRoadmaps.map((roadmap) => {
          const isSupported = roadmap.status === 'SUPPORTED';
          const isRole = roadmap.kind === 'ROLE_BASED';
          const theme = getRoadmapKindTheme(roadmap.slug, roadmap.kind);
          const ThemeIcon = theme.icon;

          return (
            <article key={roadmap.id} className="flex h-full">
              <Link
                href={`/roadmaps/${roadmap.slug}`}
                className={`group relative flex w-full flex-col justify-between overflow-hidden rounded-3xl border ${theme.borderClass} bg-white/85 shadow-sm shadow-blue-900/5 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:bg-white/95 hover:shadow-xl hover:shadow-blue-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:-translate-y-1 focus-visible:shadow-xl motion-reduce:transform-none`}
              >
                {/* Top Full-Frame Visual Banner */}
                <div
                  className="relative flex h-24 items-center justify-between overflow-hidden border-b border-border/50 px-5"
                  style={{ background: theme.quarterCircleBg }}
                >
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(37,99,235,0.12)_1px,transparent_1px)] bg-[size:16px_16px] opacity-60" aria-hidden="true" />
                  <div className="relative z-10 flex items-center gap-3">
                    <span className="flex size-13 items-center justify-center rounded-2xl border border-white/90 bg-white/95 shadow-sm transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105">
                      <ThemeIcon size={32} className="shrink-0" aria-hidden="true" />
                    </span>
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${theme.badgeClass}`}>
                      {isRole ? 'Nghề nghiệp' : 'Kỹ năng'}
                    </span>
                  </div>
                  {isSupported && (
                    <Badge variant="outline" className="relative z-10 border-emerald-600/30 bg-emerald-50/95 text-emerald-900 text-[11px] font-bold">
                      <span className="mr-1.5 size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                      Đã hỗ trợ
                    </Badge>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5.5">
                  <div className="flex flex-col gap-3">
                    <h3 className="text-lg font-bold text-foreground transition-colors group-hover:text-primary group-focus-visible:text-primary">
                      {roadmap.title}
                    </h3>

                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {roadmap.description}
                    </p>

                    {/* Scope topic tags */}
                    {(() => {
                      const inScope = roadmapInScope(roadmap);
                      return (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {inScope.slice(0, 3).map((topic) => (
                            <span
                              key={topic}
                              className="inline-flex items-center gap-1 rounded-lg border border-border/50 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground/85"
                            >
                              <span className="size-1 rounded-full bg-primary/60" aria-hidden="true" />
                              {topic}
                            </span>
                          ))}
                          {inScope.length > 3 && (
                            <span className="rounded-lg bg-muted/30 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                              +{inScope.length - 3}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Footer metrics & CTA */}
                  <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className="font-bold text-foreground">{roadmapPlacementCount(roadmap)}</span> chủ đề
                      {roadmapBranchCount(roadmap) > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-bold text-foreground">{roadmapBranchCount(roadmap)}</span> nhánh
                        </>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-primary transition-transform group-hover:translate-x-1 group-focus-visible:translate-x-1">
                      Xem chi tiết
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            </article>
          );
        })}
      </div>

      {/* Central Action Button */}
      <div className="text-center pt-2">
        <Button asChild variant="outline" size="lg" className="rounded-xl font-bold bg-white/80 hover:bg-white shadow-xs">
          <Link href="/roadmaps">
            Xem toàn bộ {totalRoadmapsCount} lộ trình chuẩn hóa
            <ArrowRight className="size-4 ml-2" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
