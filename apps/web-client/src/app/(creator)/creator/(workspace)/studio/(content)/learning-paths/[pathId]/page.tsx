import { CreatorLearningPathEditor } from '@/components/creator-path/creator-learning-path-editor';

export default async function CreatorLearningPathPage({ params, searchParams }: {
  params: Promise<{ pathId: string }>;
  searchParams: Promise<{ contentId?: string | string[] }>;
}) {
  const [{ pathId }, query] = await Promise.all([params, searchParams]);
  const contentId = typeof query.contentId === 'string' && query.contentId.length <= 64 ? query.contentId : undefined;
  return <CreatorLearningPathEditor pathId={pathId} initialContentId={contentId} />;
}
