import Link from 'next/link';
import { ArrowUpRight, Sparkles, Star, TrendingUp } from 'lucide-react';
import type { TechnologyOpportunityDto } from '@/app/actions/technology';
import { Button } from '@/components/ui/button';
import { withNestedReturnIntent } from '@/lib/return-intent';
import { formatCompactNumber, formatRelativeTime } from './radar-card';

export function RadarHero({ items, returnTo }: { items: TechnologyOpportunityDto[]; returnTo?: string | null }) {
  if (!items || items.length === 0) return null;

  const detailHref = (slug: string) => withNestedReturnIntent(`/technology/${encodeURIComponent(slug)}`, returnTo);

  const topItem = items[0];
  const sideItems = items.slice(1, 3);

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="size-4" />
        </span>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-foreground">
            Đáng chú ý theo nguồn
          </h2>
          <p className="text-xs text-muted-foreground">
            Tóm tắt cập nhật gần đây từ các nguồn đã chọn; số liệu tăng trưởng chỉ hiện khi nguồn cung cấp.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Spotlight Card */}
        <article className="glass-panel relative flex flex-col justify-between overflow-hidden rounded-3xl border-primary/30 bg-gradient-to-br from-primary/[0.07] via-background to-background p-6 md:p-8 shadow-sm lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/20 px-3 py-1 font-bold text-primary">
                  <Sparkles className="size-3.5" /> Theo nguồn
                </span>
                {topItem.vendor ? (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-muted-foreground">
                    {topItem.vendor}
                  </span>
                ) : null}
              </div>
            <span className="text-xs text-muted-foreground">{formatRelativeTime(topItem.itemType === 'REPOSITORY' || topItem.itemType === 'TOOL' ? topItem.lastSeenAt || topItem.publishedAt : topItem.publishedAt)}</span>
            </div>

            <h3 className="text-xl font-extrabold tracking-tight text-foreground transition-colors hover:text-primary sm:text-2xl">
              <Link href={detailHref(topItem.slug)}>
                {topItem.displayTitle || topItem.title}
              </Link>
            </h3>

            <p className="text-sm leading-relaxed text-muted-foreground">
              {topItem.whatItDoes || topItem.summary}
            </p>

            {/* Metrics highlight */}
            {typeof topItem.stars === 'number' && topItem.stars > 0 ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/20 bg-background/80 p-3.5 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-foreground">
                  <Star className="size-4 fill-amber-500 text-amber-500" />
                  ★ {formatCompactNumber(topItem.stars)}
                </span>
                {topItem.starsDelta7d && topItem.starsDelta7d > 0 ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                    <TrendingUp className="size-3.5" />
                    +{(topItem.starsDelta7d).toLocaleString('vi-VN')} tuần này
                  </span>
                ) : null}
                {topItem.primaryLanguage ? (
                  <span className="ml-auto text-muted-foreground">
                    {topItem.primaryLanguage}
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* Why trending */}
            {topItem.whyTrending || topItem.impactSummary ? (
              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-foreground">
                <p className="font-bold text-primary">Tín hiệu theo nguồn</p>
                <p className="mt-1 text-muted-foreground">{topItem.whyTrending || topItem.impactSummary}</p>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border/40 pt-5">
            <Button asChild size="default" className="gap-2 font-semibold">
              <Link href={detailHref(topItem.slug)}>
                Đọc phân tích trong 1 phút
              </Link>
            </Button>
            {topItem.actionUrl || topItem.sourceUrl ? (
              <Button asChild size="default" variant="outline" className="gap-2">
                <a href={topItem.actionUrl || topItem.sourceUrl} target="_blank" rel="noreferrer">
                  Mở nguồn gốc
                  <ArrowUpRight className="size-4" />
                </a>
              </Button>
            ) : null}
          </div>
        </article>

        {/* Side Trending Highlights */}
        {sideItems.length > 0 ? (
          <div className="flex flex-col gap-6 lg:col-span-5">
            {sideItems.map((item) => (
              <article
                key={item.id}
                className="glass-panel flex flex-1 flex-col justify-between rounded-3xl border-white/70 p-6 shadow-sm transition-all hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-foreground">
                      {item.vendor || item.sourceName}
                    </span>
                    <span>{formatRelativeTime(item.itemType === 'REPOSITORY' || item.itemType === 'TOOL' ? item.lastSeenAt || item.publishedAt : item.publishedAt)}</span>
                  </div>

                  <h4 className="mt-2.5 text-base font-bold text-foreground transition-colors hover:text-primary">
                    <Link href={detailHref(item.slug)}>
                      {item.displayTitle || item.title}
                    </Link>
                  </h4>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {item.whatItDoes || item.summary}
                  </p>

                  {typeof item.stars === 'number' && item.stars > 0 ? (
                    <div className="mt-3 flex items-center gap-2.5 text-xs font-medium">
                      <span className="font-bold text-foreground">★ {formatCompactNumber(item.stars)}</span>
                      {item.starsDelta7d && item.starsDelta7d > 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          +{(item.starsDelta7d).toLocaleString('vi-VN')} tuần này
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3">
                  <Button asChild size="sm" variant="ghost" className="gap-1 text-xs">
                    <Link href={detailHref(item.slug)}>
                      Xem nhanh →
                    </Link>
                  </Button>
                  {item.sourceUrl ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Nguồn ↗
                    </a>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
