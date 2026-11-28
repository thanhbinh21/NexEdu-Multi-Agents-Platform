import { redirect } from 'next/navigation';

export default async function LegacyCourseCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'creatorId', 'price', 'sortBy', 'page', 'returnTo']) {
    const value = params[key];
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim());
  }
  redirect(`/creator-content${query.size ? `?${query.toString()}` : ''}`);
}
