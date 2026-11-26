import Link from 'next/link';
import { Search, Route, Layers, Compass, Sparkles, BookOpen, X, Filter, Zap, LayoutGrid } from 'lucide-react';
import type { RoadmapDataset, RoadmapKind } from '@lms/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getCleanAudience, ROADMAP_DOMAINS, searchRoadmaps } from './roadmap-discovery';
import { RoadmapCatalogCard } from './roadmap-catalog-card';

const SECTION_PAGE_SIZE = 6;

export function RoadmapExplore({
  dataset,
  query = '',
  kind,
  domain,
  rolePage = 1,
  roleAll = false,
  skillPage = 1,
  skillAll = false,
  action = '/roadmaps',
}: {
  dataset: RoadmapDataset;
  query?: string;
  kind?: RoadmapKind;
  domain?: string;
  rolePage?: number;
  roleAll?: boolean;
  skillPage?: number;
  skillAll?: boolean;
  action?: string;
}) {
  const result = searchRoadmaps(dataset, query, kind, domain);

  const buildHref = (overrides: {
    kind?: RoadmapKind;
    domain?: string;
    q?: string;
    rolePage?: number;
    roleAll?: boolean;
    skillPage?: number;
    skillAll?: boolean;
  } = {}) => {
    const nextKind = 'kind' in overrides ? overrides.kind : kind;
    const nextDomain = 'domain' in overrides ? overrides.domain : domain;
    const nextQuery = 'q' in overrides ? (overrides.q ?? '') : query;
    const nextRolePage = overrides.rolePage ?? rolePage;
    const nextRoleAll = overrides.roleAll ?? roleAll;
    const nextSkillPage = overrides.skillPage ?? skillPage;
    const nextSkillAll = overrides.skillAll ?? skillAll;

    const params = new URLSearchParams();
    if (nextQuery) params.set('q', nextQuery);
    if (nextKind) params.set('kind', nextKind);
    if (nextDomain) params.set('domain', nextDomain);
    if (nextRolePage > 1 && !nextRoleAll) params.set('rolePage', String(nextRolePage));
    if (nextRoleAll) params.set('roleAll', '1');
    if (nextSkillPage > 1 && !nextSkillAll) params.set('skillPage', String(nextSkillPage));
    if (nextSkillAll) params.set('skillAll', '1');
    const qs = params.toString();
    return `${action}${qs ? `?${qs}` : ''}`;
  };

  const filterHref = (newKind?: RoadmapKind, newDomain?: string, newQuery = query) =>
    buildHref({
      kind: newKind,
      domain: newDomain,
      q: newQuery,
      rolePage: 1,
      roleAll: false,
      skillPage: 1,
      skillAll: false,
    });

  const isFiltered = Boolean(query || kind || domain);
  const starterRoadmaps = !isFiltered ? result.roadmaps.filter((r) => r.status === 'SUPPORTED').slice(0, 6) : [];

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
          {/* Band 1: Editorial Starter Picks (when unfiltered) */}
          {starterRoadmaps.length > 0 && rolePage === 1 && skillPage === 1 && !roleAll && !skillAll && (
            <section className="flex flex-col gap-5" aria-labelledby="starter-catalog-title">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/70 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Sparkles className="size-4.5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="starter-catalog-title" className="text-lg sm:text-xl font-black tracking-tight text-foreground">
                      Lộ trình gợi ý bắt đầu
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Lựa chọn biên tập từ NexEdu với kiến thức nền tảng tiếng Việt và ví dụ thực hành.
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="border-primary/25 bg-primary/5 text-primary font-semibold">
                  {starterRoadmaps.length} lộ trình gợi ý
                </Badge>
              </div>
              <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {starterRoadmaps.map((r) => (
                  <li key={`starter-${r.id}`} className="flex">
                    <RoadmapCatalogCard roadmap={r} cleanAudience={getCleanAudience(r)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Grouped Roadmaps: Independent Role-based & Skill-based sections with separate pagination */}
          {(['ROLE_BASED', 'SKILL_BASED'] as const)
            .filter((value) => !kind || value === kind)
            .map((value) => {
              const groupRoadmaps = result.roadmaps.filter((r) => r.kind === value);
              if (!groupRoadmaps.length) return null;
              const isRole = value === 'ROLE_BASED';
              const currentPage = isRole ? rolePage : skillPage;
              const isShowAll = isRole ? roleAll : skillAll;
              const groupTotalPages = Math.max(1, Math.ceil(groupRoadmaps.length / SECTION_PAGE_SIZE));
              const safeGroupPage = Math.min(Math.max(currentPage, 1), groupTotalPages);
              const visibleGroupRoadmaps = isShowAll
                ? groupRoadmaps
                : groupRoadmaps.slice((safeGroupPage - 1) * SECTION_PAGE_SIZE, safeGroupPage * SECTION_PAGE_SIZE);

              const sectionHref = (nextPage: number, nextAll: boolean) =>
                isRole
                  ? buildHref({ rolePage: nextPage, roleAll: nextAll })
                  : buildHref({ skillPage: nextPage, skillAll: nextAll });

              const Icon = isRole ? Route : Layers;
              return (
                <section key={value} className="flex flex-col gap-6" aria-labelledby={value}>
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-4">
                    <div className="flex items-start gap-3">
                      <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary shrink-0 mt-0.5 shadow-2xs">
                        <Icon className="size-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h2 id={value} className="text-xl sm:text-2xl text-foreground font-black tracking-tight">
                            {isRole ? 'Lộ trình nghề nghiệp (Role-based)' : 'Lộ trình kỹ năng chuyên sâu (Skill-based)'}
                          </h2>
                          <Badge variant="outline" className="border-border/60 bg-white/70 text-xs font-semibold">
                            {groupRoadmaps.length}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                          {isRole
                            ? 'Bức tranh toàn cảnh về kiến trúc, kỹ năng cốt lõi và hướng phát triển cho một vị trí nghề nghiệp.'
                            : 'Đi thẳng vào công nghệ cụ thể bạn cần làm chủ. Độc lập, trọng tâm và thực tiễn.'}
                        </p>
                      </div>
                    </div>

                    {groupRoadmaps.length > SECTION_PAGE_SIZE && (
                      <Button asChild variant="outline" size="sm" className="rounded-xl font-semibold bg-white/80 shrink-0">
                        <Link href={sectionHref(1, !isShowAll)}>
                          {isShowAll ? 'Thu gọn' : `Xem tất cả (${groupRoadmaps.length})`}
                        </Link>
                      </Button>
                    )}
                  </div>

                  <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {visibleGroupRoadmaps.map((r) => (
                      <li key={r.id} className="flex">
                        <RoadmapCatalogCard roadmap={r} cleanAudience={getCleanAudience(r)} />
                      </li>
                    ))}
                  </ul>

                  {groupRoadmaps.length > SECTION_PAGE_SIZE && (
                    <nav
                      aria-label={`Phân trang ${isRole ? 'Lộ trình nghề nghiệp' : 'Lộ trình kỹ năng'}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/75 bg-white/70 p-3.5 backdrop-blur-sm"
                    >
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        {isShowAll
                          ? `Đang hiển thị toàn bộ ${groupRoadmaps.length} lộ trình`
                          : `Trang ${safeGroupPage} / ${groupTotalPages} · ${groupRoadmaps.length} lộ trình`}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {!isShowAll && (
                          <>
                            <Button asChild variant="outline" size="sm" disabled={safeGroupPage <= 1} className="rounded-xl">
                              <Link href={sectionHref(Math.max(1, safeGroupPage - 1), false)} aria-disabled={safeGroupPage <= 1}>
                                Trang trước
                              </Link>
                            </Button>
                            <Button asChild variant="outline" size="sm" disabled={safeGroupPage >= groupTotalPages} className="rounded-xl">
                              <Link href={sectionHref(Math.min(groupTotalPages, safeGroupPage + 1), false)} aria-disabled={safeGroupPage >= groupTotalPages}>
                                Trang sau
                              </Link>
                            </Button>
                          </>
                        )}
                        <Button asChild variant={isShowAll ? 'default' : 'ghost'} size="sm" className="rounded-xl font-semibold">
                          <Link href={sectionHref(1, !isShowAll)}>
                            {isShowAll ? 'Thu gọn theo trang' : `Xem tất cả (${groupRoadmaps.length})`}
                          </Link>
                        </Button>
                      </div>
                    </nav>
                  )}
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
