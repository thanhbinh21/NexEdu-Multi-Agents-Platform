import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { listPublicCreatorLearningPathCardsAction } from '@/app/actions/creator-learning-path';
import { DiscoveryLayout } from '@/components/discovery/DiscoveryLayout';
import { PublicPageShell } from '@/components/shared/public-page';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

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
  const parsedPage = typeof params.page === 'string' && /^\d+$/.test(params.page) ? Number(params.page) : 1;
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const price = params.price === 'free' || params.price === 'paid' ? params.price : 'all';
  const sortBy = params.sortBy === 'title' || params.sortBy === 'price_asc' || params.sortBy === 'price_desc' ? params.sortBy : 'newest';
  const pathsResult = await listPublicCreatorLearningPathCardsAction({ q: query, creatorId, page, limit: 12, price, sortBy });
  const currentPaths = pathsResult.success ? pathsResult.data?.items.filter((path) => path.schemaVersion === 2) ?? [] : null;
  const pageData = pathsResult.success ? pathsResult.data : null;
  if (pageData && page > Math.max(1, Math.ceil(pageData.total / pageData.limit))) {
    const next = new URLSearchParams();
    if (query) next.set('q', query);
    if (creatorId) next.set('creatorId', creatorId);
    if (price !== 'all') next.set('price', price);
    if (sortBy !== 'newest') next.set('sortBy', sortBy);
    next.set('page', String(Math.max(1, Math.ceil(pageData.total / pageData.limit))));
    redirect(`/creator-paths?${next}`);
  }
  const pageHref = (nextPage: number) => {
    const next = new URLSearchParams();
    if (query) next.set('q', query);
    if (creatorId) next.set('creatorId', creatorId);
    if (price !== 'all') next.set('price', price);
    if (sortBy !== 'newest') next.set('sortBy', sortBy);
    next.set('page', String(nextPage));
    return `/creator-paths?${next.toString()}`;
  };

  return (
    <PublicPageShell mainClassName="space-y-8 py-8 md:py-10">
      <nav aria-label="Loại nội dung Creator" className="flex flex-wrap gap-2 border-b pb-4">
        <Link className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted" href="/creator-content">Content</Link>
        <span aria-current="page" className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Lộ trình Creator</span>
      </nav>
      <DiscoveryLayout paths={currentPaths} creatorScoped={Boolean(creatorId)} totalCount={pageData?.total} priceCounts={pageData?.priceCounts} />
      {pageData && pageData.total > pageData.limit ? (
        <nav aria-label="Các trang lộ trình Creator" className="flex items-center justify-between gap-3 border-t border-border/70 pt-5">
          <span className="text-sm text-muted-foreground">Trang {pageData.page} · {pageData.total} lộ trình</span>
          {page > 1 ? <Button asChild variant="outline"><Link href={pageHref(page - 1)}>Trang trước</Link></Button> : <span />}
          {pageData.hasMore ? <Button asChild variant="outline"><Link href={pageHref(page + 1)}>Trang sau</Link></Button> : null}
        </nav>
      ) : null}
    </PublicPageShell>
  );
}
