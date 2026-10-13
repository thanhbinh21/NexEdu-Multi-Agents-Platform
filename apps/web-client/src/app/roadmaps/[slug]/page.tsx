import Link from 'next/link';
import { ArrowLeft, ArrowRight, CopyPlus, Sparkles, Route, Layers, GitBranch } from 'lucide-react';
import { getRoadmap, getRoadmapCatalog } from '@/app/actions/roadmap';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { RoadmapJourney } from '@/components/roadmap/roadmap-journey';
import { RoadmapScopeNotice } from '@/components/roadmap/roadmap-scope';
import { RoadmapRetry } from '@/components/roadmap/roadmap-retry';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getRoadmapKindTheme } from '@/components/roadmap/roadmap-tech-theme';

export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [result, catalog] = await Promise.all([getRoadmap(slug), getRoadmapCatalog()]);
  const related =
    result.data?.roadmap.links.flatMap(link => {
      const target = catalog.data?.dataset.roadmaps.find(r => r.id === link.targetRoadmapId);
      return target ? [{ target, reason: link.reason }] : [];
    }) ?? [];

  const roadmap = result.data?.roadmap;
  const theme = roadmap ? getRoadmapKindTheme(roadmap.slug, roadmap.kind) : null;
  const ThemeIcon = theme?.icon;

  return (
    <PublicPageShell mainClassName="flex flex-col gap-8 py-4 md:py-8">
      <Link
        className="inline-flex items-center gap-2 self-start rounded-lg text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        href="/roadmaps"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Khám phá roadmap khác
      </Link>

      {result.success && result.data && roadmap && ThemeIcon ? (
        <>
          {/* Unified Clean Header */}
          <header className="flex flex-col gap-6 rounded-3xl border border-white/80 bg-white/75 p-6 shadow-xs backdrop-blur-xl md:p-8">
            <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
              <div className="flex items-start gap-4">
                <div
                  className={`flex size-14 shrink-0 items-center justify-center rounded-2xl border shadow-xs ${theme.badgeClass}`}
                >
                  <ThemeIcon size={32} className="shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-2">
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-foreground">
                    {roadmap.title}
                  </h1>
                  <p className="max-w-3xl text-sm sm:text-base text-muted-foreground leading-relaxed">
                    {roadmap.description}
                  </p>
                </div>
              </div>

              <Button asChild variant="outline" className="self-start md:self-auto shrink-0 shadow-2xs font-semibold">
                <Link prefetch={false} href={`/my-roadmaps/new?source=${encodeURIComponent(roadmap.id)}`}>
                  <CopyPlus className="size-4 mr-1.5" aria-hidden="true" />
                  Tùy chỉnh roadmap này
                </Link>
              </Button>
            </div>

            {/* Metadata Tags Bar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-border/60">
              <Badge variant="outline" className="gap-1.5 bg-background/80 py-1 px-2.5 text-xs font-semibold">
                {roadmap.kind === 'ROLE_BASED' ? (
                  <>
                    <Route className="size-3.5 text-primary" aria-hidden="true" />
                    <span>Lộ trình nghề nghiệp (Role-based)</span>
                  </>
                ) : (
                  <>
                    <Layers className="size-3.5 text-primary" aria-hidden="true" />
                    <span>Kỹ năng chuyên sâu (Skill-based)</span>
                  </>
                )}
              </Badge>

              <Badge
                variant="outline"
                className={
                  roadmap.status === 'SUPPORTED'
                    ? 'border-emerald-600/30 bg-emerald-50 text-emerald-900 text-xs font-semibold py-1 px-2.5'
                    : 'border-amber-600/30 bg-amber-50 text-amber-900 text-xs font-semibold py-1 px-2.5'
                }
              >
                <span
                  className={`mr-1.5 size-1.5 rounded-full ${
                    roadmap.status === 'SUPPORTED' ? 'bg-emerald-600' : 'bg-amber-600'
                  }`}
                  aria-hidden="true"
                />
                {roadmap.status === 'SUPPORTED' ? 'Đã hỗ trợ đầy đủ' : 'Bản xem trước'}
              </Badge>

              <span className="rounded-xl border border-border/60 bg-background/80 px-3 py-1 font-mono text-xs font-semibold text-foreground/85 shadow-2xs">
                {roadmap.placements.length} chủ đề học
              </span>

              {roadmap.branches.length > 0 && (
                <span className="flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary shadow-2xs">
                  <GitBranch className="size-3.5" aria-hidden="true" />
                  {roadmap.branches.length} chuyên ngành
                </span>
              )}
            </div>
          </header>

          <RoadmapScopeNotice roadmap={roadmap} />
          <RoadmapJourney key={roadmap.id} view={result.data} />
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
