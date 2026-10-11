import Link from 'next/link';
import { ArrowLeft, ArrowRight, CopyPlus, Sparkles } from 'lucide-react';
import { getRoadmap, getRoadmapCatalog } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { RoadmapJourney } from '@/components/roadmap/roadmap-journey';
import { RoadmapScopeNotice } from '@/components/roadmap/roadmap-scope';
import { RoadmapRetry } from '@/components/roadmap/roadmap-retry';
import { Button } from '@/components/ui/button';

export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [result, catalog] = await Promise.all([getRoadmap(slug), getRoadmapCatalog()]);
  const related =
    result.data?.roadmap.links.flatMap(link => {
      const target = catalog.data?.dataset.roadmaps.find(r => r.id === link.targetRoadmapId);
      return target ? [{ target, reason: link.reason }] : [];
    }) ?? [];

  return (
    <PublicPageShell mainClassName="flex flex-col gap-8 py-4 md:py-8">
      <Link
        className="inline-flex items-center gap-2 self-start rounded-lg text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        href="/roadmaps"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Khám phá roadmap khác
      </Link>

      {result.success && result.data ? (
        <>
          <PublicPageHeader title={result.data.roadmap.title} description={result.data.roadmap.description} actions={<Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/new?source=${encodeURIComponent(result.data.roadmap.id)}`}><CopyPlus aria-hidden="true" />Tùy chỉnh roadmap này</Link></Button>} />
          <RoadmapScopeNotice roadmap={result.data.roadmap} />
          <RoadmapJourney key={result.data.roadmap.id} view={result.data} />
          {related.length > 0 && (
            <section className="flex flex-col gap-5 border-t border-border/70 pt-8">
              <div className="flex items-center gap-2 text-foreground font-bold">
                <Sparkles className="size-5 text-primary shrink-0" aria-hidden="true" />
                <h2 className="text-h2 font-bold tracking-tight">Học sâu hơn</h2>
              </div>
              <ul className="grid gap-4 md:grid-cols-2">
                {related.map(({ target, reason }) => (
                  <li key={target.id}>
                    <Link
                      href={`/roadmaps/${target.slug}`}
                      className="group flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-4 transition-all hover:border-primary/50 hover:bg-muted/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-foreground group-hover:text-primary transition-colors">
                          {target.title}
                        </span>
                        <ArrowRight className="size-4 text-primary shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{reason}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <PublicState
          variant="error"
          title="Chưa tải được roadmap"
          description={result.message}
          action={<RoadmapRetry />}
        />
      )}
    </PublicPageShell>
  );
}
