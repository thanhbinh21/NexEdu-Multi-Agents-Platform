import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PageHeader } from '@/components/ui/page-header';
import { RoadmapExplore } from '@/components/roadmap/roadmap-explore';
import { RoadmapRetry } from '@/components/roadmap/roadmap-retry';
import { EmptyState } from '@/components/ui/empty-state';

export default async function DashboardRoadmapsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; q?: string; domain?: string }>;
}) {
  const [params, result] = await Promise.all([searchParams, getRoadmapCatalog()]);
  const kind = params.kind === 'ROLE_BASED' || params.kind === 'SKILL_BASED' ? params.kind : undefined;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : '';
  const domain = typeof params.domain === 'string' ? params.domain.trim() : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Học tập"
        title="Khám phá lộ trình"
        description="Chọn một nghề nghiệp hoặc kỹ năng. Đọc kiến thức cốt lõi tiếng Việt và học từ tài nguyên miễn phí, theo nhịp của bạn."
        variant="workspace"
      />
      {!result.success || !result.data ? (
        <EmptyState
          title="Chưa tải được roadmap"
          description={result.message || 'Không thể tải danh mục roadmap lúc này.'}
          action={<RoadmapRetry />}
        />
      ) : (
        <RoadmapExplore dataset={result.data.dataset} query={query} kind={kind} domain={domain} action="/dashboard/roadmaps" />
      )}
    </div>
  );
}
