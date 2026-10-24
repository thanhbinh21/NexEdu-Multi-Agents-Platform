'use client';

import { LearningActivity } from '@/components/learning/dashboard/current-learning-activity';
import { DashboardSkeleton } from '@/components/learning/dashboard/dashboard-skeleton';
import { RoadmapContinueLearning } from '@/components/dashboard/roadmap-continue-learning';
import { PageHeader } from '@/components/ui/page-header';
import { useAppSelector } from '@/lib/redux/hooks';
import { PersonalRoadmapContinue } from '@/components/dashboard/personal-roadmap-continue';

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
          ? 'Vị trí học đã lưu, cập nhật gần nhất và lịch sử học trước đây.'
          : 'Tiếp tục roadmap đang học hoặc mở lộ trình cá nhân đã lưu.'}
        variant="workspace"
      />
      {isActivity ? (
        <LearningActivity userId={user.id} />
      ) : (
        <>
          <RoadmapContinueLearning />
          <PersonalRoadmapContinue />
        </>
      )}
    </div>
  );
}
