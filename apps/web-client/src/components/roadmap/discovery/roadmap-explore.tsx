import Link from 'next/link';
import { ArrowRight, Search, Route, Layers, Compass, Sparkles, BookOpen, X, Filter, Zap, LayoutGrid } from 'lucide-react';
import type { RoadmapDataset, RoadmapKind } from '@lms/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getCleanAudience, ROADMAP_DOMAINS, searchRoadmaps } from './roadmap-discovery';
import { getRoadmapKindTheme } from '../reader/roadmap-tech-theme';

export function RoadmapExplore({
  dataset,
  query = '',
  kind,
  domain,
  action = '/roadmaps',
}: {
  dataset: RoadmapDataset;
  query?: string;
  kind?: RoadmapKind;
  domain?: string;
  action?: string;
}) {
  const result = searchRoadmaps(dataset, query, kind, domain);

  const filterHref = (newKind?: RoadmapKind, newDomain?: string, newQuery = query) => {
    const params = new URLSearchParams();
    if (newQuery) params.set('q', newQuery);
    if (newKind) params.set('kind', newKind);
    if (newDomain) params.set('domain', newDomain);
    const qs = params.toString();
    return `${action}${qs ? `?${qs}` : ''}`;
  };

  const isFiltered = Boolean(query || kind || domain);

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      {/* Search Bar with Glass Panel elevation */}
      <div className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-xs backdrop-blur-xl md:p-7">
        <form
          action={action}
          className="flex flex-col gap-4 sm:flex-row sm:items-end"
          role="search"
          aria-label="Tìm Roadmap và chủ đề"
        >
          {kind && <input type="hidden" name="kind" value={kind} />}
          {domain && <input type="hidden" name="domain" value={domain} />}
          <div className="flex flex-1 flex-col gap-2">
            <label htmlFor="roadmap-search" className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Compass className="size-4 text-primary" aria-hidden="true" />
              Bạn muốn tìm lộ trình nghề nghiệp hay công nghệ nào?
            </label>
            <div className="relative">
              <Input
                id="roadmap-search"
                name="q"
                defaultValue={query}
                placeholder="Ví dụ: Backend, Java, Docker, Git, Frontend, AI, React..."
                maxLength={160}
                className="min-h-12 border-border/80 bg-background/95 pl-11 pr-10 text-base shadow-inner focus-visible:ring-primary"
              />
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none"
                aria-hidden="true"
              />
              {query && (
                <Link
                  href={filterHref(kind, domain, '')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Xóa từ khóa tìm kiếm"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
          <Button type="submit" size="lg" className="min-h-12 px-7 shadow-sm font-semibold">
            <Search className="size-4" aria-hidden="true" />
            Tìm kiếm
          </Button>
        </form>

        {/* Tier 1 Filter: Kind Pills (All / Role-based / Skill-based) */}
        <nav aria-label="Loại lộ trình" className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground mr-1 flex items-center gap-1.5">
              <Filter className="size-3.5" aria-hidden="true" />
              Định dạng:
            </span>
            {([
              { label: 'Tất cả', value: undefined, count: result.counts.total },
              { label: 'Nghề nghiệp (Role-based)', value: 'ROLE_BASED', count: result.counts.role },
              { label: 'Kỹ năng (Skill-based)', value: 'SKILL_BASED', count: result.counts.skill },
            ] as const).map((tab) => (
              <Button
                key={tab.label}
                asChild
                variant={kind === tab.value ? 'default' : 'outline'}
                size="sm"
                className={
                  kind === tab.value
                    ? 'shadow-xs font-semibold h-8'
                    : 'bg-background/80 hover:bg-background text-muted-foreground h-8'
                }
              >
                <Link href={filterHref(tab.value, domain)} aria-current={kind === tab.value ? 'page' : undefined}>
                  <span>{tab.label}</span>
                  <span
                    className={`ml-1.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      kind === tab.value
                        ? 'bg-white/25 text-white'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {tab.count}
                  </span>
                </Link>
              </Button>
            ))}
          </div>

          {isFiltered && (
            <Button asChild variant="ghost" size="sm" className="h-8 gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
              <Link href={action}>
                <X className="size-3.5" aria-hidden="true" />
                Xóa tất cả bộ lọc
              </Link>
            </Button>
          )}
        </nav>

        {/* Tier 2 Filter: Domain Categorization Pills */}
        <div className="mt-4 pt-3 border-t border-border/50">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground mr-1 flex items-center gap-1.5">
              <LayoutGrid className="size-3.5" aria-hidden="true" />
              Lĩnh vực:
            </span>
            <Button
              asChild
              variant={!domain ? 'secondary' : 'ghost'}
              size="sm"
              className={`h-7 px-3 text-xs font-medium rounded-full ${
                !domain ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Link href={filterHref(kind, undefined)}>
                Tất cả lĩnh vực
              </Link>
            </Button>
            {ROADMAP_DOMAINS.map((dom) => {
              const isActive = domain === dom.id;
              const domMeta = result.domains.find((d) => d.id === dom.id);
              const count = domMeta?.count ?? 0;
              return (
                <Button
                  key={dom.id}
                  asChild
                  variant={isActive ? 'secondary' : 'ghost'}
                  size="sm"
                  className={`h-7 px-3 text-xs font-medium rounded-full ${
                    isActive
                      ? 'bg-primary text-primary-foreground font-semibold shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  <Link href={filterHref(kind, isActive ? undefined : dom.id)}>
                    <span>{dom.label}</span>
                    <span
                      className={`ml-1 text-[10px] rounded-full px-1.5 py-0.2 ${
                        isActive ? 'bg-white/20 text-white' : 'text-muted-foreground/80'
                      }`}
                    >
                      {count}
                    </span>
                  </Link>
                </Button>
              );
            })}
          </div>

          {/* Dynamic Related Skills Chips for Active Domain */}
          {result.activeDomain && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary/[0.04] p-3 text-xs border border-primary/10">
              <span className="font-semibold text-primary flex items-center gap-1 shrink-0">
                <Zap className="size-3.5 text-primary" aria-hidden="true" />
                Công nghệ & kỹ năng then chốt trong {result.activeDomain.label}:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {result.activeDomain.suggestedSkills.map((skill) => (
                  <Link
                    key={skill.slug}
                    href={`/roadmaps/${skill.slug}`}
                    className="inline-flex items-center rounded-lg border border-border/80 bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary transition-all shadow-2xs"
                  >
                    {skill.title}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Query Status Bar */}
      {query && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-3 text-sm text-foreground" role="status">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary shrink-0" aria-hidden="true" />
            <span>
              Tìm thấy <strong className="text-primary font-bold">{result.roadmaps.length}</strong> lộ trình và{' '}
              <strong className="text-primary font-bold">{result.items.length}</strong> chủ đề cho từ khóa{' '}
              <span className="font-bold">“{query}”</span>
            </span>
          </div>
          <Link
            href={action}
            className="text-xs font-semibold text-primary hover:underline underline-offset-4"
          >
            Hiện tất cả lộ trình
          </Link>
        </div>
      )}

      {/* Empty State when no results */}
      {!result.roadmaps.length && !result.items.length ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-border/80 bg-white/70 p-10 text-center shadow-xs backdrop-blur-md">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4">
            <Search className="size-6" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Không tìm thấy lộ trình phù hợp</h3>
          <p className="mt-1 max-w-md text-sm text-muted-foreground leading-relaxed">
            Không có kết quả nào cho “{query}”. Thử tìm kiếm với các từ khóa phổ biến:
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {['Backend', 'Java', 'Frontend', 'React', 'Docker', 'DevOps', 'Python', 'SQL'].map((suggestion) => (
              <Button key={suggestion} asChild variant="outline" size="sm" className="rounded-lg text-xs bg-white/80">
                <Link href={`${action}?q=${encodeURIComponent(suggestion)}`}>
                  {suggestion}
                </Link>
              </Button>
            ))}
          </div>
          <div className="mt-6">
            <Button asChild variant="default" className="rounded-xl font-semibold shadow-xs">
              <Link href={action}>
                Xóa bộ lọc & xem tất cả
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Grouped Roadmaps */}
          {(['ROLE_BASED', 'SKILL_BASED'] as const)
            .filter((value) => !kind || value === kind)
            .map((value) => {
              const roadmaps = result.roadmaps.filter((r) => r.kind === value);
              if (!roadmaps.length) return null;
              const Icon = value === 'ROLE_BASED' ? Route : Layers;
              return (
                <section key={value} className="flex flex-col gap-6" aria-labelledby={value}>
                  <div className="flex items-start justify-between border-b border-border/70 pb-4">
                    <div className="flex items-start gap-3">
                      <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary shrink-0 mt-0.5 shadow-2xs">
                        <Icon className="size-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h2 id={value} className="text-xl sm:text-2xl text-foreground font-black tracking-tight">
                            {value === 'ROLE_BASED' ? 'Lộ trình nghề nghiệp (Role-based)' : 'Lộ trình kỹ năng chuyên sâu (Skill-based)'}
                          </h2>
                          <Badge variant="outline" className="border-border/60 bg-white/70 text-xs font-semibold">
                            {roadmaps.length}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                          {value === 'ROLE_BASED'
                            ? 'Bức tranh toàn cảnh về kiến trúc, kỹ năng cốt lõi và hướng phát triển cho một vị trí nghề nghiệp.'
                            : 'Đi thẳng vào công nghệ cụ thể bạn cần làm chủ. Độc lập, trọng tâm và thực tiễn.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {roadmaps.map((r) => {
                      const theme = getRoadmapKindTheme(r.slug, r.kind);
                      const ThemeIcon = theme.icon;
                      const cleanAudience = getCleanAudience(r);

                      return (
                        <li key={r.id} className="flex">
                          <Link
                            href={`/roadmaps/${r.slug}`}
                            className={`group relative flex w-full flex-col justify-between overflow-hidden rounded-3xl border ${theme.borderClass} bg-card/90 p-6 shadow-xs backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                          >
                            {/* Signature Quarter-Circle Visual Motif with Illustrative Tech Graphic */}
                            <div
                              className="pointer-events-none absolute -bottom-12 -right-12 size-48 rounded-full transition-all duration-500 ease-out group-hover:scale-125 group-hover:-translate-x-2 group-hover:-translate-y-2 opacity-60 group-hover:opacity-100"
                              style={{
                                background: theme.quarterCircleBg,
                                boxShadow: `inset 0 0 0 1.5px ${theme.ringColor}`,
                              }}
                              aria-hidden="true"
                            />

                            {/* Themed Tech Illustration Watermark — Fills in with full color & scales up on hover */}
                            <div
                              className="pointer-events-none absolute bottom-2 right-2 transition-all duration-500 ease-out transform group-hover:scale-110 group-hover:-translate-x-1.5 group-hover:-translate-y-1.5 z-0"
                              aria-hidden="true"
                            >
                              <ThemeIcon
                                size={76}
                                className="shrink-0 transition-all duration-500 opacity-20 grayscale group-hover:grayscale-0 group-hover:opacity-95 filter group-hover:drop-shadow-lg"
                              />
                            </div>

                            <div className="relative z-10 flex flex-col gap-4">
                              {/* Header: Prominent Tech Icon + Title + Arrow */}
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`flex size-11 items-center justify-center rounded-2xl border shadow-2xs transition-transform duration-300 group-hover:scale-105 ${theme.badgeClass}`}
                                  >
                                    <ThemeIcon size={24} className="shrink-0" aria-hidden="true" />
                                  </div>
                                  <div>
                                    <h3 className="text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-primary">
                                      {r.title}
                                    </h3>
                                    <span className="text-xs font-semibold text-muted-foreground">
                                      {r.kind === 'ROLE_BASED' ? 'Nghề nghiệp' : 'Kỹ năng'}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary transition-all duration-300 group-hover:bg-primary group-hover:text-primary-foreground group-hover:shadow-xs">
                                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
                                </div>
                              </div>

                              {/* Status Badge */}
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant="outline"
                                  className={
                                    r.status === 'SUPPORTED'
                                      ? 'border-emerald-600/30 bg-emerald-50 text-emerald-900 text-xs font-semibold'
                                      : 'border-amber-600/30 bg-amber-50 text-amber-900 text-xs font-semibold'
                                  }
                                >
                                  <span
                                    className={`mr-1.5 size-1.5 rounded-full ${
                                      r.status === 'SUPPORTED' ? 'bg-emerald-600' : 'bg-amber-600'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  {r.status === 'SUPPORTED' ? 'Đã hỗ trợ đầy đủ' : 'Bản xem trước'}
                                </Badge>
                              </div>

                              {/* Clean Audience Description */}
                              <p className="text-sm font-medium text-foreground/80 line-clamp-2 leading-relaxed">
                                {cleanAudience}
                              </p>

                              {/* In-Scope Skills / Topics pills */}
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {r.scope.inScope.slice(0, 4).map((topic, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center rounded-lg border border-border/60 bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground/85 shadow-2xs"
                                  >
                                    {topic}
                                  </span>
                                ))}
                                {r.scope.inScope.length > 4 && (
                                  <span className="inline-flex items-center rounded-lg bg-muted/50 px-2 py-1 text-xs text-muted-foreground font-medium">
                                    +{r.scope.inScope.length - 4} chủ đề
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Footer: Placements count & Branches count */}
                            <div className="relative z-10 mt-5 flex items-center justify-between border-t border-border/60 pt-3.5 text-xs text-muted-foreground">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-medium text-foreground/75">
                                  {r.placements.length} chủ đề học
                                </span>
                                {r.branches.length > 0 && (
                                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-primary font-bold text-[11px]">
                                    {r.branches.length} chuyên ngành
                                  </span>
                                )}
                              </div>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}

          {/* Matched Individual Topics / Items */}
          {result.items.length > 0 && (
            <section className="flex flex-col gap-5 pt-4 border-t border-border" aria-labelledby="item-search-title">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-primary">
                  <BookOpen className="size-5" aria-hidden="true" />
                  <h2 id="item-search-title" className="text-xl sm:text-2xl text-foreground font-black tracking-tight">
                    Chủ đề kiến thức khớp trực tiếp
                  </h2>
                </div>
                <Badge variant="outline" className="border-border/60 bg-white/60 text-xs font-semibold">
                  {result.items.length} chủ đề
                </Badge>
              </div>
              <ul className="grid gap-3 md:grid-cols-2">
                {result.items.map(({ item, slug, roadmapTitle }) => (
                  <li
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card/90 p-4 shadow-2xs backdrop-blur-xs transition-colors hover:border-primary/40 hover:bg-muted/30"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          className="font-bold text-primary underline-offset-4 hover:underline"
                          prefetch={false}
                          href={`/roadmaps/${slug}/items/${item.id}`}
                        >
                          {item.title}
                        </Link>
                        <span className="text-xs font-semibold text-muted-foreground bg-muted/60 rounded-md px-2 py-0.5 shrink-0">
                          {roadmapTitle}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs sm:text-sm leading-relaxed text-muted-foreground">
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
