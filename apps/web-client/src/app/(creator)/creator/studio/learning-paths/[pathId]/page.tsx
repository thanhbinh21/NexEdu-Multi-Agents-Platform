import { CreatorLearningPathEditor } from '@/components/creator-path/creator-learning-path-editor';

export default async function CreatorLearningPathPage({ params }: { params: Promise<{ pathId: string }> }) {
  const { pathId } = await params;
  return <CreatorLearningPathEditor pathId={pathId} />;
}
