import { CreatorLearningPathPublicDetail } from '@/components/creator-path/creator-learning-path-public-detail';

export default async function CreatorLearningPathPublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CreatorLearningPathPublicDetail slug={slug} />;
}
