'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { KnowledgeLearningPathDto } from '@lms/types';
import { getKnowledgeLearningPaths } from '@/app/actions/knowledge-learning';
import { LearningActivity } from '@/components/learning/learning-activity';
import { LearningFoundationPanel } from '@/components/learning/learning-foundation-panel';
import { DashboardSkeleton } from '@/components/learning/dashboard-skeleton';
import { RoadmapContinueLearning } from '@/components/dashboard/roadmap-continue-learning';
import { PageHeader } from '@/components/ui/page-header';
import { useAppSelector } from '@/lib/redux/hooks';
import { PersonalRoadmapContinue } from '@/components/dashboard/personal-roadmap-continue';

function KnowledgePathContinuation({ userId }: { userId: string }) {
  const [paths, setPaths] = useState<KnowledgeLearningPathDto[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void getKnowledgeLearningPaths().then((result) => {
      if (!active) return;
      if (!result.success || !result.data) {
        setFailed(true);
        return;
      }
      setPaths(result.data.filter((path) => path.status === 'ACTIVE'));
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [userId]);

  const activePaths = paths ?? [];

  return (
    <section className="space-y-4" aria-labelledby="knowledge-path-continuation-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="knowledge-path-continuation-title" className="text-lg font-bold tracking-tight text-foreground">Lộ trình kiến thức đang học</h2>
          <p className="mt-1 text-xs text-muted-foreground">Tiếp tục từ học phần đã lưu trong lộ trình Knowledge của bạn.</p>
        </div>
        <Link href="/dashboard/knowledge-paths" className="text-xs font-bold text-primary hover:underline">Quản lý lộ trình của tôi</Link>
      </div>
      {failed ? (
        <p role="status" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-xs text-muted-foreground">
          Chưa tải được lộ trình kiến thức. Bạn vẫn có thể mở danh sách lộ trình để thử lại.
        </p>
      ) : paths === null ? (
        <p role="status" className="rounded-2xl border border-dashed border-border/80 bg-white/40 p-4 text-xs text-muted-foreground">
          Đang tải lộ trình kiến thức…
        </p>
      ) : activePaths.length ? (
        <ul className="divide-y divide-border/60 rounded-2xl border border-white/80 bg-card/80 shadow-2xs backdrop-blur-sm overflow-hidden">
          {activePaths.slice(0, 3).map((path) => {
            const unit = path.items.find((item) => item.nodeId === path.resumeUnitNodeId);
            const href = `/dashboard/knowledge-paths/${encodeURIComponent(path.id)}${unit ? `?unit=${encodeURIComponent(unit.nodeId)}` : ''}`;
            return (
              <li key={path.id} className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/30">
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-foreground">{path.title}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {path.items.length} học phần{unit ? ` · Tiếp tục: ${unit.title}` : ''}
                  </p>
                </div>
                <Link href={href} className="text-xs font-bold text-primary hover:underline">
                  {path.items.length ? 'Tiếp tục' : 'Mở lộ trình'}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-border/80 bg-white/40 p-5 text-xs text-muted-foreground">
          Chưa có lộ trình Knowledge đang học.{' '}
          <Link href="/knowledge" className="font-bold text-primary hover:underline">
            Khám phá kiến thức nền
          </Link>
        </p>
      )}
    </section>
  );
}

export function DashboardContent({ view = 'overview' }: { view?: 'overview' | 'activity' }) {
  const { user } = useAppSelector((state) => state.auth);

  if (!user) return <DashboardSkeleton />;

  const isActivity = view === 'activity';

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={isActivity ? 'Học tập' : 'Tổng quan học tập'}
        title={isActivity ? 'Tiến trình & hoạt động' : `Xin chào, ${user.name}`}
        description={isActivity
          ? 'Lịch sử lộ trình và các lượt tự luyện gần đây.'
          : 'Tiếp tục bước học theo hành trình hiện tại. Lộ trình đã lưu trước đây và lịch sử vẫn được giữ.'}
        variant="workspace"
      />
      {isActivity ? (
        <LearningActivity userId={user.id} />
      ) : (
        <>
          <RoadmapContinueLearning />

          <PersonalRoadmapContinue />

          <KnowledgePathContinuation key={user.id} userId={user.id} />

          <section className="space-y-4" aria-labelledby="goal-plan-history-title">
            <div>
              <h2 id="goal-plan-history-title" className="text-lg font-bold tracking-tight text-foreground">
                Hành trình theo mục tiêu đã lưu
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Các hành trình theo mục tiêu đã lưu và lịch sử học tập vẫn được giữ tại đây.
              </p>
            </div>
            <LearningFoundationPanel userId={user.id} compact />
          </section>
        </>
      )}
    </div>
  );
}
