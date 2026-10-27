import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { RoadmapExplore } from '@/components/roadmap/discovery/roadmap-explore';
import { RoadmapRetry } from '@/components/roadmap/learner/roadmap-retry';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';

export default async function RoadmapsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; q?: string; domain?: string }>;
}) {
  const [params, result] = await Promise.all([searchParams, getRoadmapCatalog()]);
  const kind = params.kind === 'ROLE_BASED' || params.kind === 'SKILL_BASED' ? params.kind : undefined;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : '';
  const domain = typeof params.domain === 'string' ? params.domain.trim() : undefined;

  return (
    <PublicPageShell mainClassName="flex flex-col gap-8 py-4 md:py-8">
      <PublicPageHeader
        title="Khám phá Roadmap"
        description="Chọn một nghề nghiệp hoặc kỹ năng. Đọc kiến thức cốt lõi tiếng Việt và học từ tài nguyên miễn phí, theo nhịp của bạn."
        actions={<Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/intelligence"><Sparkles aria-hidden="true" />Tạo lộ trình từ CV/JD</Link></Button>}
      />
      {!result.success || !result.data ? (
        <PublicState
          variant="error"
          title="Chưa tải được roadmap"
          description={result.message}
          action={<RoadmapRetry />}
        />
      ) : (
        <RoadmapExplore dataset={result.data.dataset} query={query} kind={kind} domain={domain} />
      )}
    </PublicPageShell>
  );
}
