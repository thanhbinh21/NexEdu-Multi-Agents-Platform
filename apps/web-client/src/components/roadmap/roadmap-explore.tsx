import Link from 'next/link';
import { ArrowRight, Search, Route, Layers, Compass, Sparkles, BookOpen } from 'lucide-react';
import type { RoadmapDataset, RoadmapKind } from '@lms/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PublicState } from '@/components/shared/public-page';
import { searchRoadmaps } from './roadmap-discovery';
import { getRoadmapKindTheme } from './roadmap-tech-theme';

export function RoadmapExplore({ dataset, query = '', kind, action = '/roadmaps' }: { dataset: RoadmapDataset; query?: string; kind?: RoadmapKind; action?: string }) {
  const result = searchRoadmaps(dataset, query, kind);
  const filterHref = (value?: RoadmapKind) => `${action}?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(value ? { kind: value } : {}) })}`;

  return (
    <div className="flex flex-col gap-10">
      {/* Search Bar with Glass Panel elevation */}
      <div className="rounded-2xl border border-white/80 bg-white/70 p-4 shadow-xs backdrop-blur-md md:p-6">
        <form action={action} className="flex flex-col gap-4 sm:flex-row sm:items-end" role="search" aria-label="Tìm Roadmap và chủ đề">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <div className="flex flex-1 flex-col gap-2">
            <label htmlFor="roadmap-search" className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Compass className="size-4 text-primary" aria-hidden="true" />
              Bạn muốn học gì?
            </label>
            <div className="relative">
              <Input
                id="roadmap-search"
                name="q"
                defaultValue={query}
                placeholder="Backend, Java, HTTP, cơ sở dữ liệu…"
                maxLength={160}
                className="min-h-12 border-border/80 bg-background/90 pl-11 text-base shadow-inner focus-visible:ring-primary"
              />
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
            </div>
          </div>
          <Button type="submit" size="lg" className="min-h-12 px-6 shadow-sm font-semibold">
            <Search aria-hidden="true" />
            Tìm kiếm
          </Button>
        </form>

        <nav aria-label="Loại roadmap" className="mt-5 flex flex-wrap items-center gap-2 pt-4 border-t border-border/60">
          <span className="text-xs font-medium text-muted-foreground mr-1">Bộ lọc:</span>
          {([
            { label: 'Tất cả', value: undefined },
            { label: 'Role-based · Nghề nghiệp', value: 'ROLE_BASED' },
            { label: 'Skill-based · Kỹ năng', value: 'SKILL_BASED' },
          ] as const).map(tab => (
            <Button
              key={tab.label}
              asChild
              variant={kind === tab.value ? 'default' : 'outline'}
              size="sm"
              className={kind === tab.value ? 'shadow-xs font-semibold' : 'bg-background/80 hover:bg-background'}
            >
              <Link href={filterHref(tab.value)} aria-current={kind === tab.value ? 'page' : undefined}>
                {tab.label}
              </Link>
            </Button>
          ))}
        </nav>
      </div>

      {query && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Sparkles className="size-4 text-primary shrink-0" aria-hidden="true" />
          <span>{result.roadmaps.length} roadmap · {result.items.length} chủ đề phù hợp với “{query}”</span>
        </div>
      )}

      {!result.roadmaps.length && !result.items.length ? (
        <PublicState
          title="Chưa có nội dung phù hợp"
          description="Thử tên công nghệ, tên tiếng Việt hoặc một từ khóa ngắn hơn."
          action={<Button asChild variant="outline"><Link href={action}>Xóa bộ lọc</Link></Button>}
        />
      ) : (
        <>
          {(['ROLE_BASED', 'SKILL_BASED'] as const).filter(value => !kind || value === kind).map(value => {
            const roadmaps = result.roadmaps.filter(r => r.kind === value);
            if (!roadmaps.length) return null;
            const Icon = value === 'ROLE_BASED' ? Route : Layers;
            return (
              <section key={value} className="flex flex-col gap-6" aria-labelledby={value}>
                <div className="flex items-start gap-3 border-b border-border/70 pb-4">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0 mt-0.5">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id={value} className="text-h2 text-foreground font-bold tracking-tight">
                      {value === 'ROLE_BASED' ? 'Role-based' : 'Skill-based'}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                      {value === 'ROLE_BASED'
                        ? 'Hiểu bức tranh kiến thức và các hướng thực hành của một vai trò.'
                        : 'Đi thẳng vào công nghệ bạn cần. Không cần chọn nghề nghiệp trước.'}
                    </p>
                  </div>
                </div>

                <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {roadmaps.map(r => {
                    const theme = getRoadmapKindTheme(r.slug, r.kind);
                    const ThemeIcon = theme.icon;
                    return (
                      <li key={r.id} className="flex">
                        <Link
                          href={`/roadmaps/${r.slug}`}
                          className={`group relative flex w-full flex-col justify-between rounded-2xl border ${theme.borderClass} bg-card/90 p-5 shadow-xs backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                        >
                          <div className="flex flex-col gap-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <div className={`flex size-8 items-center justify-center rounded-lg border ${theme.badgeClass}`}>
                                  <ThemeIcon className="size-4" aria-hidden="true" />
                                </div>
                                <h3 className="text-lg font-bold tracking-tight text-foreground group-hover:text-primary transition-colors">
                                  {r.title}
                                </h3>
                              </div>
                              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary transition-all duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className={
                                  r.status === 'SUPPORTED'
                                    ? 'border-emerald-600/30 bg-emerald-50 text-emerald-900 text-xs font-medium'
                                    : 'border-amber-600/30 bg-amber-50 text-amber-900 text-xs font-medium'
                                }
                              >
                                <span
                                  className={`mr-1.5 size-1.5 rounded-full ${r.status === 'SUPPORTED' ? 'bg-emerald-600' : 'bg-amber-600'}`}
                                  aria-hidden="true"
                                />
                                {r.status === 'SUPPORTED' ? 'Đã hỗ trợ' : 'Bản xem trước'}
                              </Badge>
                            </div>

                            <p className="text-sm font-medium text-foreground/80 line-clamp-2 leading-relaxed">
                              {r.scope.audience}
                            </p>

                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {r.scope.inScope.slice(0, 4).map((topic, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center rounded-md border border-border/50 bg-background/80 px-2 py-0.5 text-xs font-medium text-foreground/85"
                                >
                                  {topic}
                                </span>
                              ))}
                              {r.scope.inScope.length > 4 && (
                                <span className="inline-flex items-center rounded-md bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground">
                                  +{r.scope.inScope.length - 4}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                            <span className="font-mono font-medium text-foreground/70">
                              {r.placements.length} chủ đề
                            </span>
                            {r.branches.length > 0 && (
                              <span className="rounded-full bg-primary/5 px-2 py-0.5 text-primary font-medium">
                                {r.branches.length} nhánh
                              </span>
                            )}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {result.items.length > 0 && (
            <section className="flex flex-col gap-5 pt-4 border-t border-border" aria-labelledby="item-search-title">
              <div className="flex items-center gap-2 text-primary">
                <BookOpen className="size-5" aria-hidden="true" />
                <h2 id="item-search-title" className="text-h2 text-foreground font-bold">
                  Chủ đề kiến thức
                </h2>
              </div>
              <ul className="grid gap-3 md:grid-cols-2">
                {result.items.map(({ item, slug, roadmapTitle }) => (
                  <li
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          className="font-semibold text-primary underline-offset-4 hover:underline"
                          prefetch={false} href={`/roadmaps/${slug}/items/${item.id}`}
                        >
                          {item.title}
                        </Link>
                        <span className="text-xs text-muted-foreground shrink-0">{roadmapTitle}</span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                        {item.summary}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
