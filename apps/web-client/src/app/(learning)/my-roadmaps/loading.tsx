'use client';

import { usePathname } from 'next/navigation';
import { AiWorkspaceAuthLoading } from '@/components/ai/ai-workspace-shell';
import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';
import { Skeleton } from '@/components/ui/empty-state';

export default function MyRoadmapsLoading() {
  if (usePathname() === '/my-roadmaps/intelligence') {
    return <AiWorkspaceAuthLoading label="Đang tải lộ trình từ CV/JD…" />;
  }

  return (
    <LearnerWorkspaceShell>
      <div className="space-y-6" role="status" aria-live="polite" aria-label="Đang tải lộ trình của bạn">
        <div className="space-y-2 border-b border-slate-200/80 pb-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      </div>
    </LearnerWorkspaceShell>
  );
}
