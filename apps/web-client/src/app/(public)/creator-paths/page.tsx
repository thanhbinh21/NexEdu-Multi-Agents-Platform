import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Khóa học Creator | NEXEDU',
  description: 'Khám phá các khóa học do Creator biên soạn.',
};

export default async function CreatorLearningPathCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'creatorId', 'price', 'sortBy', 'page']) {
    const value = params[key];
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim());
  }
  redirect(`/creator-content${query.size ? `?${query.toString()}` : ''}`);
}
