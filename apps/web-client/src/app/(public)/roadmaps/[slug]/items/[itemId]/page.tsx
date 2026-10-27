import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, CornerDownRight } from 'lucide-react';
import { getRoadmap, getRoadmapItem } from '@/app/actions/roadmap';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { ItemProgress } from '@/components/roadmap/learner/item-progress';
import { RoadmapItemContent } from '@/components/roadmap/reader/roadmap-item-content';
import { RoadmapRetry } from '@/components/roadmap/learner/roadmap-retry';
import { orderedRoadmapPlacements } from '@/components/roadmap/reader/roadmap-placement-order';
import { getTechTheme } from '@/components/roadmap/reader/roadmap-tech-theme';
import { Badge } from '@/components/ui/badge';

export default async function RoadmapItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; itemId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, itemId } = await params;
  const [roadmap, result] = await Promise.all([getRoadmap(slug), getRoadmapItem(itemId)]);

  if (!roadmap.success || !roadmap.data) {
    return (
      <PublicPageShell>
        <PublicState
          variant="error"
          title="Chưa tải được roadmap"
          description={roadmap.message}
          action={<RoadmapRetry />}
        />
      </PublicPageShell>
    );
  }

  const orderedPlacements = orderedRoadmapPlacements(roadmap.data.roadmap);
  const placement = orderedPlacements.find(p => p.itemId === itemId);
  if (!placement) notFound();
  const placementNumber = orderedPlacements.findIndex(p => p.id === placement.id) + 1;

  if (!result.success || !result.data) {
    return (
      <PublicPageShell>
        <PublicState
          variant="error"
          title="Chưa tải được Item"
          description={result.message}
          action={<RoadmapRetry />}
        />
      </PublicPageShell>
    );
  }

  const group = roadmap.data.roadmap.groups.find(g => g.id === placement.groupId);
  const theme = getTechTheme(itemId, result.data.item.title, result.data.item.summary);
  const DomainIcon = theme.icon;

  const importanceLabel =
    placement.importance === 'REQUIRED'
      ? 'Kiến thức cốt lõi'
      : placement.importance === 'RECOMMENDED'
      ? 'Khuyến nghị'
      : 'Tùy chọn';

  // Prerequisites
  const detail = roadmap.data;
  const placementById = new Map(detail.roadmap.placements.map(p => [p.id, p]));
  const inboundRelations = detail.roadmap.relations.filter(r => placementById.get(r.toPlacementId)?.itemId === itemId);
  const prerequisites = inboundRelations
    .map(rel => {
      const item = detail.items.find(i => i.id === placementById.get(rel.fromPlacementId)?.itemId);
      return item ? { rel, item } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  // Unlocked items
  const outboundRelations = detail.roadmap.relations.filter(r => placementById.get(r.fromPlacementId)?.itemId === itemId);
  const unlocks = outboundRelations
    .map(rel => {
      const item = detail.items.find(i => i.id === placementById.get(rel.toPlacementId)?.itemId);
      return item ? { rel, item } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const query = await searchParams;
  const returnParams = new URLSearchParams();
  if (query.view === 'sections' || query.view === 'graph') returnParams.set('view', query.view);
  for (const choice of roadmap.data.roadmap.choiceSets) {
    const value = query['choice.' + choice.id];
    if (typeof value === 'string' && choice.candidates.some(candidate => candidate.id === value)) {
      returnParams.set('choice.' + choice.id, value);
    }
  }
  const returnHref = '/roadmaps/' + slug + (returnParams.size ? '?' + returnParams.toString() : '') + '#roadmap-item-' + itemId;

  return (
    <PublicPageShell mainClassName="mx-auto flex max-w-4xl flex-col gap-8 py-4 md:py-8">
      {/* Breadcrumb Trail */}
      <nav aria-label="Đường dẫn trang" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-primary transition-colors">
          Trang chủ
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/roadmaps" className="hover:text-primary transition-colors">
          Lộ trình
        </Link>
        <span aria-hidden="true">/</span>
        <Link prefetch={false} href={`/roadmaps/${slug}`} className="hover:text-primary transition-colors font-medium text-foreground/80">
          {roadmap.data.roadmap.title}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-foreground truncate max-w-[200px] sm:max-w-md">
          {result.data.item.title}
        </span>
      </nav>

      {/* Top Bar with Return Action and Stage Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          prefetch={false}
          href={returnHref}
          className="inline-flex items-center gap-2 rounded-xl border border-border/80 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-2xs backdrop-blur-sm transition-all hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Quay lại roadmap
        </Link>

        <Link
          prefetch={false}
          href={`/my-roadmaps/operator?${new URLSearchParams({ contextKind: 'ITEM', id: itemId, returnTo: returnHref })}`}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Hỏi AI về mục này
        </Link>

        {group && (
          <span className="text-xs font-semibold text-muted-foreground">
            Giai đoạn {String(group.order + 1).padStart(2, '0')}: {group.title}
          </span>
        )}
      </div>

      {/* Tech-Themed Hero Header Banner */}
      <header className={`flex flex-col gap-5 rounded-2xl border ${theme.cardStyles} p-6 shadow-xs backdrop-blur-md md:p-8 relative overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${theme.badgeStyles}`}>
            <DomainIcon className="size-3.5" aria-hidden="true" />
            <span>{theme.domainLabel}</span>
          </div>
          <span className="inline-flex items-center rounded-md border border-border/60 bg-background/80 px-2 py-0.5 text-xs font-mono font-semibold text-muted-foreground">
            #{String(placementNumber).padStart(2, '0')}
          </span>
          <Badge
            variant="outline"
            className={
              placement.importance === 'REQUIRED'
                ? 'border-primary/30 bg-primary/10 text-primary font-semibold text-xs'
                : 'border-border/80 bg-muted/40 text-muted-foreground text-xs'
            }
          >
            {importanceLabel}
          </Badge>
        </div>

        <div className="flex flex-col gap-3">
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-foreground">
            {result.data.item.title}
          </h1>
          <p className="text-base leading-relaxed text-foreground/80 max-w-3xl font-medium">
            {result.data.item.summary}
          </p>
        </div>
      </header>

      {/* Prerequisites & Next Steps Context Card */}
      {(prerequisites.length > 0 || unlocks.length > 0) && (
        <section aria-label="Quan hệ chủ đề trong lộ trình" className="grid gap-5 rounded-2xl border border-white/80 bg-white/60 p-5 shadow-xs backdrop-blur-sm sm:grid-cols-2">
          {/* Prerequisites */}
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CornerDownRight className="size-3.5 text-primary" aria-hidden="true" />
              Nền tảng nên học trước
            </span>
            {prerequisites.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {prerequisites.map(({ rel, item: prereqItem }) => (
                  <li key={rel.id}>
                    <Link
                      prefetch={false}
                      href={`/roadmaps/${slug}/items/${prereqItem.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/90 px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition-colors shadow-2xs"
                    >
                      <span>{prereqItem.title}</span>
                      <span className="text-[10px] text-muted-foreground font-normal">
                        ({rel.type === 'PREREQUISITE' ? 'gợi ý nền tảng' : 'khuyến nghị'})
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">Chưa có gợi ý nền tảng học trước cho chủ đề này.</p>
            )}
          </div>

          {/* Unlocks */}
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ArrowRight className="size-3.5 text-emerald-600" aria-hidden="true" />
              Chủ đề tiếp nối
            </span>
            {unlocks.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {unlocks.map(({ rel, item: unlockItem }) => (
                  <li key={rel.id}>
                    <Link
                      prefetch={false}
                      href={`/roadmaps/${slug}/items/${unlockItem.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/90 px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition-colors shadow-2xs"
                    >
                      <span>{unlockItem.title}</span>
                      <span className="text-[10px] text-muted-foreground font-normal">
                        ({rel.type === 'PREREQUISITE' ? 'gợi ý nền tảng' : 'khuyến nghị'})
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">Chủ đề kết thúc chặng hoặc chuyên sâu.</p>
            )}
          </div>
        </section>
      )}

      {/* Main Content Card */}
      <div className="rounded-2xl border border-white/80 bg-white/70 p-6 shadow-xs backdrop-blur-md md:p-10">
        <RoadmapItemContent view={result.data} />
      </div>

      {/* Learner Progress Section */}
      <div className="rounded-2xl border border-white/80 bg-white/70 p-6 shadow-xs backdrop-blur-md">
        <ItemProgress roadmap={roadmap.data.roadmap} itemId={itemId} returnTo={`/roadmaps/${slug}/items/${itemId}${returnParams.size ? '?' + returnParams.toString() : ''}`} />
      </div>
    </PublicPageShell>
  );
}
