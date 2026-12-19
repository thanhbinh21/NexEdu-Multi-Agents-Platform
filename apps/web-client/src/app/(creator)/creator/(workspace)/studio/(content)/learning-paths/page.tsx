import { CreatorLearningPathsHome } from '@/components/creator-path/creator-learning-paths-home';

export default async function CreatorLearningPathsPage({ searchParams }: {
  searchParams: Promise<{ contentId?: string | string[] }>;
}) {
  const params = await searchParams;
  const contentId = typeof params.contentId === 'string' && params.contentId.length <= 64 ? params.contentId : undefined;
  return <CreatorLearningPathsHome initialContentId={contentId} />;
}
