import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { RoadmapExplore } from '@/components/roadmap/discovery/roadmap-explore';
import { RoadmapRetry } from '@/components/roadmap/learner/roadmap-retry';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { CareerRoadmapAvatar } from '@/components/ai/agent-identities';

function parsePositiveInt(value: string | undefined, fallback = 1) {
  return typeof value === 'string' && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
}

export default async function RoadmapsPage({
  searchParams,
}: {
  searchParams: Promise<{
    kind?: string;
    q?: string;
    domain?: string;
    page?: string;
    all?: string;
    rolePage?: string;
    roleAll?: string;
    skillPage?: string;
    skillAll?: string;
  }>;
}) {
  const [params, result] = await Promise.all([searchParams, getRoadmapCatalog()]);
  const kind = params.kind === 'ROLE_BASED' || params.kind === 'SKILL_BASED' ? params.kind : undefined;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : '';
  const domain = typeof params.domain === 'string' ? params.domain.trim() : undefined;
  const legacyPage = parsePositiveInt(params.page, 1);
  const legacyAll = params.all === '1';
  const rolePage = parsePositiveInt(params.rolePage, kind === 'ROLE_BASED' ? legacyPage : 1);
  const skillPage = parsePositiveInt(params.skillPage, kind === 'SKILL_BASED' ? legacyPage : 1);
  const roleAll = params.roleAll === '1' || (legacyAll && (!kind || kind === 'ROLE_BASED'));
  const skillAll = params.skillAll === '1' || (legacyAll && (!kind || kind === 'SKILL_BASED'));

  return (
    <PublicPageShell mainClassName="flex flex-col gap-8 py-4 md:py-8">
      <PublicPageHeader
        title="Khám phá Roadmap"
        description="Chọn một nghề nghiệp hoặc kỹ năng. Đọc kiến thức cốt lõi tiếng Việt và học từ tài nguyên miễn phí, theo nhịp của bạn."
        actions={<Button asChild className="shadow-sm shadow-primary/20"><Link prefetch={false} href="/my-roadmaps/intelligence"><CareerRoadmapAvatar className="size-5 text-current" />Tạo lộ trình từ CV / JD</Link></Button>}
      />
      {!result.success || !result.data ? (
        <PublicState
          variant="error"
          title="Chưa tải được roadmap"
          description={result.message}
          action={<RoadmapRetry />}
        />
      ) : (
        <RoadmapExplore
          dataset={result.data.dataset}
          query={query}
          kind={kind}
          domain={domain}
          rolePage={rolePage}
          roleAll={roleAll}
          skillPage={skillPage}
          skillAll={skillAll}
        />
      )}
    </PublicPageShell>
  );
}
