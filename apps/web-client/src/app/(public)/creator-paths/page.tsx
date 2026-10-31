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
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const pathsResult = await listPublicCreatorLearningPathsAction({ q: params.q || undefined, limit: 100 });
  const currentPaths = pathsResult.success
    ? (pathsResult.data ?? []).filter((path) => path.schemaVersion === 2)
    : null;

  return (
    <PublicPageShell mainClassName="space-y-8 py-8 md:py-10">
      <DiscoveryLayout paths={currentPaths} />
    </PublicPageShell>
  );
}
