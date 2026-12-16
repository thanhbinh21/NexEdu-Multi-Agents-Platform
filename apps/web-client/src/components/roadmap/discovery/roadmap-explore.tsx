import Link from 'next/link';
import { Search, Route, Layers, Compass, Sparkles, BookOpen, X, Filter, Zap, LayoutGrid, Code2, Database, Cloud } from 'lucide-react';
import type { RoadmapDataset, RoadmapKind } from '@lms/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getCleanAudience, ROADMAP_DOMAINS, searchRoadmaps, type RoadmapSort } from './roadmap-discovery';
import { RoadmapCatalogCard } from './roadmap-catalog-card';
import { RoadmapSortSelect } from './roadmap-sort-select';

const SECTION_PAGE_SIZE = 6;

function RoadmapHeroIllustration() {
  const steps = [
    { label: 'Nền tảng', Icon: Code2 },
    { label: 'Dữ liệu', Icon: Database },
    { label: 'Triển khai', Icon: Cloud },
  ];

  return (
    <div className="relative mx-auto hidden h-56 w-full max-w-[22rem] items-center justify-center lg:flex" aria-hidden="true">
      <div className="absolute inset-x-8 top-2 h-40 overflow-hidden rounded-t-[1.25rem] border-[5px] border-slate-800/90 bg-gradient-to-br from-blue-100 via-white to-sky-100 shadow-xl shadow-primary/15 sm:inset-x-10 sm:h-44">
        <div className="flex h-8 items-center gap-2 border-b border-slate-200/80 bg-white/80 px-3">
          <span className="size-2 rounded-full bg-sky-400" />
          <span className="size-2 rounded-full bg-blue-300" />
          <span className="ml-1 text-[11px] font-semibold text-slate-700">Lộ trình công nghệ</span>
        </div>
        <div className="px-4 pt-4">
          <p className="text-xs font-semibold text-slate-700">Từ nền tảng đến triển khai</p>
          <div className="relative mt-4 grid grid-cols-3 gap-2">
            <span className="absolute left-[16%] right-[16%] top-5 h-0.5 bg-primary/25" />
            {steps.map(({ label, Icon }) => (
              <div key={label} className="relative flex flex-col items-center gap-2 text-center">
                <span className="grid size-10 place-items-center rounded-xl border border-white bg-white text-primary shadow-sm ring-4 ring-white/60">
                  <Icon className="size-5" />
                </span>
                <span className="rounded-lg bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="absolute inset-x-5 top-[10.75rem] h-3 rounded-b-2xl bg-gradient-to-b from-slate-300 to-slate-100 shadow-md" />
      <span className="absolute right-2 top-1 grid size-11 place-items-center rounded-xl border border-white bg-white/90 text-primary shadow-lg shadow-primary/10 sm:right-4">
        <Route className="size-5" />
      </span>
      <span className="absolute bottom-1 left-1 grid size-10 place-items-center rounded-xl border border-white bg-white/90 text-primary shadow-lg shadow-primary/10 sm:left-3">
        <Layers className="size-5" />
      </span>
    </div>
  );
}

export function RoadmapExplore({
  dataset,
  query = '',
  kind,
  domain,
  sort = 'recommended',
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
  sort?: RoadmapSort;
  rolePage?: number;
  roleAll?: boolean;
  skillPage?: number;
  skillAll?: boolean;
  action?: string;
}) {
  const result = searchRoadmaps(dataset, query, kind, domain, sort);

  const buildHref = (overrides: {
    kind?: RoadmapKind;
    domain?: string;
    q?: string;
    sort?: RoadmapSort;
    rolePage?: number;
    roleAll?: boolean;
    skillPage?: number;
    skillAll?: boolean;
  } = {}) => {
    const nextKind = 'kind' in overrides ? overrides.kind : kind;
    const nextDomain = 'domain' in overrides ? overrides.domain : domain;
    const nextQuery = 'q' in overrides ? (overrides.q ?? '') : query;
    const nextSort = 'sort' in overrides ? (overrides.sort ?? 'recommended') : sort;
    const nextRolePage = overrides.rolePage ?? rolePage;
    const nextRoleAll = overrides.roleAll ?? roleAll;
    const nextSkillPage = overrides.skillPage ?? skillPage;
    const nextSkillAll = overrides.skillAll ?? skillAll;

    const params = new URLSearchParams();
    if (nextQuery) params.set('q', nextQuery);
    if (nextKind) params.set('kind', nextKind);
    if (nextDomain) params.set('domain', nextDomain);
    if (nextSort !== 'recommended') params.set('sort', nextSort);
    if (nextRolePage > 1 && !nextRoleAll) params.set('rolePage', String(nextRolePage));
    if (nextRoleAll) params.set('roleAll', '1');
    if (nextSkillPage > 1 && !nextSkillAll) params.set('skillPage', String(nextSkillPage));
    if (nextSkillAll) params.set('skillAll', '1');
    const qs = params.toString();
    return `${action}${qs ? `?${qs}` : ''}`;
  };

  const filterHref = (newKind?: RoadmapKind, newDomain?: string, newQuery = query, newSort = sort) =>
    buildHref({
      kind: newKind,
      domain: newDomain,
      q: newQuery,
      sort: newSort,
      rolePage: 1,
      roleAll: false,
      skillPage: 1,
      skillAll: false,
    });

  const sortHrefs: Record<RoadmapSort, string> = {
    recommended: filterHref(kind, domain, query, 'recommended'),
    topics_desc: filterHref(kind, domain, query, 'topics_desc'),
    topics_asc: filterHref(kind, domain, query, 'topics_asc'),
  };

  const isFiltered = Boolean(query || kind || domain);
  const starterRoadmaps = !isFiltered && sort === 'recommended'
    ? result.roadmaps.filter((r) => r.status === 'SUPPORTED').slice(0, 6)
    : [];

  const domainButtons = (
    <>
      <Button
        asChild
        variant={!domain ? 'secondary' : 'ghost'}
        size="sm"
        className={`h-8 rounded-full px-3 text-xs font-medium ${
          !domain ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground'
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
            className={`h-8 rounded-full px-3 text-xs font-medium ${
              isActive
                ? 'bg-primary font-semibold text-primary-foreground shadow-2xs'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            }`}
          >
            <Link href={filterHref(kind, isActive ? undefined : dom.id)}>
              <span>{dom.label}</span>
              <span
                className={`ml-1 rounded-full px-1.5 py-0.2 text-[11px] ${
                  isActive ? 'bg-white/20 text-white' : 'text-muted-foreground/80'
                }`}
              >
                {count}
              </span>
            </Link>
          </Button>
        );
      })}
    </>
  );

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      <section
        aria-labelledby="roadmap-explore-title"
        className="relative isolate grid grid-cols-1 items-center gap-x-6 gap-y-4 overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-white/85 via-blue-50/75 to-sky-100/55 p-5 shadow-sm shadow-primary/5 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(15rem,0.85fr)]"
      >
        <div className="relative z-10 min-w-0 space-y-4">
          <div className="space-y-2">
            <h1 id="roadmap-explore-title" className="text-3xl font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]">
              Khám phá <span className="text-primary">Roadmap</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Chọn một nghề nghiệp hoặc kỹ năng. Đọc kiến thức cốt lõi tiếng Việt và học từ tài nguyên miễn phí, theo nhịp của bạn.
            </p>
          </div>
          <form
            action={action}
            className="flex w-full max-w-[34rem] items-center rounded-full border border-white/90 bg-white/90 p-1.5 shadow-md shadow-primary/10 backdrop-blur-md focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/25"
            role="search"
            aria-label="Tìm Roadmap và chủ đề"
          >
            {kind && <input type="hidden" name="kind" value={kind} />}
            {domain && <input type="hidden" name="domain" value={domain} />}
            {sort !== 'recommended' && <input type="hidden" name="sort" value={sort} />}
            <label htmlFor="roadmap-search" className="sr-only">Bạn muốn tìm lộ trình nghề nghiệp hay công nghệ nào?</label>
            <Search className="ml-3 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <Input
              id="roadmap-search"
              name="q"
              defaultValue={query}
              placeholder="Ví dụ: Backend, Java, Docker, Git, React..."
              maxLength={160}
              className="h-10 min-w-0 flex-1 rounded-full border-0 bg-transparent px-3 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:text-base"
            />
            {query && (
              <Link
                href={filterHref(kind, domain, '')}
                className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Xóa từ khóa tìm kiếm"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="size-4" aria-hidden="true" />
              </Link>
            )}
            <Button type="submit" size="sm" className="h-10 shrink-0 rounded-full px-4">
              <Search className="size-4" aria-hidden="true" />
              Tìm kiếm
            </Button>
          </form>
        </div>
        <RoadmapHeroIllustration />
      </section>

      <div className="rounded-3xl border border-white/80 bg-white/80 p-4 shadow-xs backdrop-blur-xl sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <RoadmapSortSelect value={sort} hrefs={sortHrefs} />
        </div>

        {/* Tier 1 Filter: Kind Pills (All / Role-based / Skill-based) */}
        <nav aria-label="Loại lộ trình" className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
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
                    ? 'h-9 rounded-xl font-semibold shadow-xs'
                    : 'h-9 rounded-xl bg-background/85 text-muted-foreground hover:bg-background'
                }
              >
                <Link href={filterHref(tab.value, domain)} aria-current={kind === tab.value ? 'page' : undefined}>
                  <span>{tab.label}</span>
                  <span
                    className={`ml-1.5 rounded-full px-1.5 py-0.2 text-[11px] font-bold ${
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

          {(isFiltered || sort !== 'recommended') && (
            <Button asChild variant="ghost" size="sm" className="h-9 gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
              <Link href={action}>
                <X className="size-3.5" aria-hidden="true" />
                Xóa tất cả bộ lọc
              </Link>
            </Button>
          )}
        </nav>

        {/* Tier 2 Filter: Domain Categorization Pills */}
        <div className="mt-4 border-t border-border/50 pt-3">
          <details open={Boolean(domain)} className="sm:hidden">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <LayoutGrid className="size-3.5" aria-hidden="true" />
                Lĩnh vực {result.activeDomain ? `· ${result.activeDomain.label}` : ''}
              </span>
              <span className="text-primary">{domain ? 'Đang lọc' : 'Chọn lĩnh vực'}</span>
            </summary>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {domainButtons}
            </div>
          </details>

          <div className="hidden flex-wrap items-center gap-2 sm:flex">
            <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <LayoutGrid className="size-3.5" aria-hidden="true" />
              Lĩnh vực:
            </span>
            {domainButtons}
          </div>

          {/* Dynamic Related Skills Chips for Active Domain */}
          {result.activeDomain && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/10 bg-primary/[0.04] p-3 text-xs">
              <span className="flex shrink-0 items-center gap-1 font-semibold text-primary">
                <Zap className="size-3.5 text-primary" aria-hidden="true" />
                Công nghệ & kỹ năng then chốt trong {result.activeDomain.label}:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {result.activeDomain.suggestedSkills.map((skill) => (
                  <Link
                    key={skill.slug}
                    href={`/roadmaps/${skill.slug}`}
                    className="inline-flex items-center rounded-lg border border-border/80 bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs transition-all hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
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
                <Link href={filterHref(kind, domain, suggestion)}>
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
