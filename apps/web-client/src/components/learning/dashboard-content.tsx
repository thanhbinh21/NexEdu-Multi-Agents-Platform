'use client';

import { LearningActivity } from '@/components/learning/learning-activity';
import { LearningFoundationPanel } from '@/components/learning/learning-foundation-panel';
import { DashboardSkeleton } from '@/components/learning/dashboard-skeleton';
import { PageHeader } from '@/components/ui/page-header';
import { useAppSelector } from '@/lib/redux/hooks';

export function DashboardContent({ view = 'overview' }: { view?: 'overview' | 'activity' }) {
  const { user } = useAppSelector((state) => state.auth);

  if (!user) return <DashboardSkeleton />;

  const isActivity = view === 'activity';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isActivity ? 'Học tập' : 'Tổng quan học tập'}
        title={isActivity ? 'Tiến trình & hoạt động' : `Xin chào, ${user.name}`}
        description={isActivity
          ? 'Lịch sử lộ trình và các lượt tự luyện gần đây.'
          : 'Tiếp tục bước học hiện tại hoặc chọn một lộ trình phù hợp.'}
        variant="workspace"
      />
      {isActivity
        ? <LearningActivity userId={user.id} />
        : <LearningFoundationPanel userId={user.id} compact />}
    </div>
  );
}
