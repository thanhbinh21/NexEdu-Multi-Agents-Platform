import type { Metadata } from 'next';
import { listPublicCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { DiscoveryLayout } from '@/components/discovery/DiscoveryLayout';
import { PublicPageShell } from '@/components/shared/public-page';

export const metadata: Metadata = {
  title: 'Lộ trình Creator | NEXEDU',
  description: 'Khám phá các lộ trình học tập kết hợp Content do Creator biên soạn.',
};

export default async function CreatorLearningPathCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q : undefined;
  const creatorId = typeof params.creatorId === 'string' ? params.creatorId : undefined;
  const pathsResult = await listPublicCreatorLearningPathsAction({ q: query, creatorId, limit: 100 });
  const currentPaths = pathsResult.success
    ? (pathsResult.data ?? []).filter((path) => path.schemaVersion === 2)
    : null;

  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-6 md:py-10">
      <DiscoveryLayout paths={currentPaths} creatorScoped={Boolean(creatorId)} />
    </PublicPageShell>
  );
}
