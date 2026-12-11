import Link from 'next/link';
import { Agent1Avatar } from '@/components/ai/agent-identities';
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
      <PublicPageShell publicPresentation="discovery">
        <PublicState
          variant={roadmap.code === 404 ? 'empty' : 'error'}
          title={roadmap.code === 404 ? 'Không tìm thấy lộ trình' : 'Chưa tải được roadmap'}
          description={roadmap.code === 404
            ? 'Lộ trình bạn tìm không tồn tại hoặc chưa được công bố.'
            : 'Danh mục lộ trình hiện chưa tải được. Vui lòng thử lại sau.'}
          action={roadmap.code === 404 ? undefined : <RoadmapRetry />}
        />
      </PublicPageShell>
    );
  }

  const orderedPlacements = orderedRoadmapPlacements(roadmap.data.roadmap);
  const placement = orderedPlacements.find((p) => p.itemId === itemId);
  if (!placement) notFound();
  const placementIndex = orderedPlacements.findIndex((p) => p.id === placement.id);
  const placementNumber = placementIndex + 1;
  const prevPlacement = placementIndex > 0 ? orderedPlacements[placementIndex - 1] : null;
  const nextPlacement = placementIndex < orderedPlacements.length - 1 ? orderedPlacements[placementIndex + 1] : null;

  if (!result.success || !result.data) {
    return (
      <PublicPageShell publicPresentation="discovery">
        <PublicState
          variant={result.code === 404 ? 'empty' : 'error'}
          title={result.code === 404 ? 'Không tìm thấy chủ đề' : 'Chưa tải được Item'}
          description={result.code === 404
            ? 'Chủ đề bạn tìm không tồn tại hoặc chưa được công bố.'
            : 'Nội dung chủ đề hiện chưa tải được. Vui lòng thử lại sau.'}
          action={result.code === 404 ? undefined : <RoadmapRetry />}
        />
      </PublicPageShell>
    );
  }

  const group = roadmap.data.roadmap.groups.find((g) => g.id === placement.groupId);
  const theme = getTechTheme(itemId, result.data.item.title, result.data.item.summary);
  const DomainIcon = theme.icon;

  const importanceLabel =
    placement.importance === 'REQUIRED'
      ? 'Kiến thức cốt lõi'
      : placement.importance === 'RECOMMENDED'
        ? 'Khuyến nghị'
        : 'Tùy chọn';

  const detail = roadmap.data;
  const prevItem = prevPlacement ? detail.items.find((i) => i.id === prevPlacement.itemId) : null;
  const nextItem = nextPlacement ? detail.items.find((i) => i.id === nextPlacement.itemId) : null;
  const sameGroupPlacements = group
    ? orderedPlacements.filter((p) => p.groupId === group.id)
    : orderedPlacements.slice(0, 12);

  const placementById = new Map(detail.roadmap.placements.map((p) => [p.id, p]));
  const inboundRelations = detail.roadmap.relations.filter((r) => placementById.get(r.toPlacementId)?.itemId === itemId);
  const prerequisites = inboundRelations
    .map((rel) => {
      const item = detail.items.find((i) => i.id === placementById.get(rel.fromPlacementId)?.itemId);
      return item ? { rel, item } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const outboundRelations = detail.roadmap.relations.filter((r) => placementById.get(r.fromPlacementId)?.itemId === itemId);
  const unlocks = outboundRelations
    .map((rel) => {
      const item = detail.items.find((i) => i.id === placementById.get(rel.toPlacementId)?.itemId);
      return item ? { rel, item } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const query = await searchParams;
  const returnParams = new URLSearchParams();
  if (query.view === 'sections' || query.view === 'graph') returnParams.set('view', query.view);
  for (const choice of roadmap.data.roadmap.choiceSets) {
    const value = query['choice.' + choice.id];
    if (typeof value === 'string' && choice.candidates.some((candidate) => candidate.id === value)) {
      returnParams.set('choice.' + choice.id, value);
    }
  }
  const queryString = returnParams.size ? `?${returnParams.toString()}` : '';
  const returnHref = `/roadmaps/${slug}${queryString}#roadmap-item-${itemId}`;

  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="py-4 md:py-8">
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24" aria-label="Điều hướng chủ đề">
          <div className="glass-panel space-y-4 rounded-2xl border-white/75 p-4 shadow-xs">
            <Link
              prefetch={false}
              href={returnHref}
              className="inline-flex w-full items-center gap-2 rounded-xl border border-border/80 bg-white/80 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Quay lại {roadmap.data.roadmap.title}</span>
            </Link>

            {group && (
              <div className="space-y-2 border-t border-white/50 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Giai đoạn {String(group.order + 1).padStart(2, '0')}: {group.title}
                </p>
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
                  {sameGroupPlacements.map((p) => {
                    const sibling = detail.items.find((i) => i.id === p.itemId);
                    const isCurrent = p.itemId === itemId;
                    return (
                      <li key={p.id}>
                        <Link
                          prefetch={false}
                          href={`/roadmaps/${slug}/items/${p.itemId}${queryString}`}
                          aria-current={isCurrent ? 'page' : undefined}
                          className={`block truncate rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            isCurrent
                              ? 'bg-primary/12 font-bold text-primary'
                              : 'text-foreground/80 hover:bg-white/70 hover:text-primary'
                          }`}
                        >
                          {sibling?.title ?? p.itemId}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <nav aria-label="Mục lục bài học" className="hidden space-y-1 border-t border-white/50 pt-3 lg:block">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Trong mục này</p>
              <a href="#tang-1-cot-loi" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Kiến thức cốt lõi</a>
              {!!result.data.item.content?.examples?.length && (
                <a href="#vi-du-minh-hoa" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Ví dụ minh họa</a>
              )}
              <a href="#tang-2-tai-lieu" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Tài liệu đọc thêm</a>
              <a href="#tang-3-on-tap" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Câu hỏi ôn tập</a>
              <a href="#ghi-chu-ca-nhan" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Vị trí đọc &amp; Ghi chú</a>
            </nav>

            <div className="border-t border-white/50 pt-3">
              <Link
                prefetch={false}
                href={`/ai?${new URLSearchParams({ contextKind: 'ITEM', id: itemId, returnTo: `/roadmaps/${slug}/items/${itemId}${queryString}` })}`}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Agent1Avatar className="size-4" />
                Hỏi AI về mục này
              </Link>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 max-w-4xl flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
            <Link
              prefetch={false}
              href={returnHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Quay lại roadmap
            </Link>
          </div>

          <header className={`flex flex-col gap-4 rounded-3xl border ${theme.cardStyles} p-6 shadow-xs backdrop-blur-md md:p-8 relative overflow-hidden`}>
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
                    ? 'border-primary/30 bg-primary/10 text-blue-700 font-semibold text-xs'
                    : 'border-border/80 bg-muted/40 text-muted-foreground text-xs'
                }
              >
                {importanceLabel}
              </Badge>
              {group && (
                <span className="text-xs font-medium text-muted-foreground">
                  Giai đoạn {String(group.order + 1).padStart(2, '0')}: {group.title}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-foreground">
                {result.data.item.title}
              </h1>
              <p className="text-base leading-relaxed text-foreground/85 font-medium">
                {result.data.item.summary}
              </p>
            </div>
          </header>

          {(prerequisites.length > 0 || unlocks.length > 0) && (
            <section aria-label="Quan hệ chủ đề trong lộ trình" className="grid gap-5 rounded-2xl border border-white/80 bg-white/70 p-5 shadow-xs backdrop-blur-sm sm:grid-cols-2">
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

          <div className="rounded-3xl border border-white/85 bg-white/85 p-5 shadow-xs backdrop-blur-md md:p-9">
            <RoadmapItemContent view={result.data} />
          </div>

          <div id="ghi-chu-ca-nhan" className="scroll-mt-24 rounded-2xl border border-white/80 bg-white/75 p-5 shadow-xs backdrop-blur-md md:p-6">
            <ItemProgress roadmap={roadmap.data.roadmap} itemId={itemId} returnTo={`/roadmaps/${slug}/items/${itemId}${queryString}`} />
          </div>

          {(prevPlacement || nextPlacement) && (
            <nav aria-label="Điều hướng chủ đề trước sau" className="grid gap-3 sm:grid-cols-2">
              {prevPlacement ? (
                <Link
                  prefetch={false}
                  href={`/roadmaps/${slug}/items/${prevPlacement.itemId}${queryString}`}
                  className="glass-panel flex items-center gap-3 rounded-2xl border-white/75 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <ArrowLeft className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Chủ đề trước</p>
                    <p className="truncate text-sm font-bold text-foreground">{prevItem?.title ?? prevPlacement.itemId}</p>
                  </div>
                </Link>
              ) : <div />}
              {nextPlacement && (
                <Link
                  prefetch={false}
                  href={`/roadmaps/${slug}/items/${nextPlacement.itemId}${queryString}`}
                  className="glass-panel flex items-center justify-end gap-3 rounded-2xl border-white/75 p-4 text-right transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Chủ đề tiếp theo</p>
                    <p className="truncate text-sm font-bold text-foreground">{nextItem?.title ?? nextPlacement.itemId}</p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
    </PublicPageShell>
  );
}
