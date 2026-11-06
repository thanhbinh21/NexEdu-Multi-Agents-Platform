import { redirect } from 'next/navigation';

export default async function LegacyCourseCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  const q = params.q?.trim();
  const returnTo = params.returnTo?.trim();
  if (q) query.set('q', q);
  if (returnTo) query.set('returnTo', returnTo);
  redirect(`/creator-paths${query.size ? `?${query.toString()}` : ''}`);
}
