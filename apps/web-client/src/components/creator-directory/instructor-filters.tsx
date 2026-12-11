'use client';

import { useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  ChevronDown,
  Code2,
  GraduationCap,
  Layers3,
  LayoutGrid,
  List,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserRound,
  Video,
  Zap,
} from 'lucide-react';
import { Button, IconButton } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { InstructorDirectoryFacets } from '@/app/actions/instructor/profile';

interface InstructorFiltersProps {
  initialQ: string;
  selectedExpertise: string;
  isVerified: boolean;
  hasPaths: boolean;
  facets: InstructorDirectoryFacets;
}

function updateDirectoryUrl(
  router: ReturnType<typeof useRouter>,
  searchParams: ReturnType<typeof useSearchParams>,
  updates: Record<string, string | null>,
) {
  const params = new URLSearchParams(searchParams.toString());
  for (const [key, value] of Object.entries(updates)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  params.delete('page');
  const query = params.toString();
  router.push(query ? `/creators?${query}` : '/creators');
}

function FilterPanelBody({
  instance,
  selectedExpertise,
  isVerified,
  hasPaths,
  facets,
  visibleExpertise,
  showAllExpertise,
  onToggleShowAll,
  onUpdateUrl,
  onClearFilters,
}: {
  instance: 'desktop' | 'mobile';
  selectedExpertise: string;
  isVerified: boolean;
  hasPaths: boolean;
  facets: InstructorDirectoryFacets;
  visibleExpertise: InstructorDirectoryFacets['expertise'];
  showAllExpertise: boolean;
  onToggleShowAll: () => void;
  onUpdateUrl: (updates: Record<string, string | null>) => void;
  onClearFilters: () => void;
}) {
  const expertiseFacets = facets.expertise;
  const radioName = instance === 'mobile' ? 'creator-expertise-mobile' : 'creator-expertise-desktop';

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-white/80 bg-white/80 p-4 shadow-sm backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Lĩnh vực chuyên môn</p>
        <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs text-primary" onClick={onClearFilters}>
          Xóa tất cả
        </Button>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Chọn lĩnh vực chuyên môn</legend>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm font-medium text-foreground hover:bg-primary/5">
          <input
            type="radio"
            name={radioName}
            checked={!selectedExpertise}
            onChange={() => onUpdateUrl({ expertise: null })}
            className="size-4 accent-primary"
          />
          <span className="flex-1">Tất cả lĩnh vực</span>
        </label>
        {visibleExpertise.map((facet) => (
          <label key={facet.value} className="flex min-h-9 cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1 text-sm font-medium text-foreground hover:bg-primary/5">
            <input
              type="radio"
              name={radioName}
              value={facet.value}
              checked={selectedExpertise === facet.value}
              onChange={() => onUpdateUrl({ expertise: facet.value })}
              className="mt-1 size-4 accent-primary"
            />
            <span className="min-w-0 flex-1">{facet.value}</span>
            <span className="text-xs tabular-nums text-muted-foreground">{facet.count}</span>
          </label>
        ))}
        {expertiseFacets.length === 0 ? <p className="text-xs text-muted-foreground">Chưa có lĩnh vực chuyên môn để lọc.</p> : null}
        {expertiseFacets.length > 6 ? (
          <Button type="button" variant="ghost" size="sm" className="h-8 justify-start px-1 text-xs text-primary" onClick={onToggleShowAll}>
            {showAllExpertise ? 'Thu gọn' : 'Xem thêm'} <ChevronDown className={cn('size-3.5 transition-transform', showAllExpertise && 'rotate-180')} aria-hidden="true" />
          </Button>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2.5 border-t border-border/60 pt-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Thông tin Creator</p>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm font-medium text-foreground hover:bg-primary/5">
          <input
            type="checkbox"
            checked={isVerified}
            onChange={(event) => onUpdateUrl({ verified: event.target.checked ? 'true' : null })}
            className="size-4 rounded accent-primary"
          />
          <ShieldCheck className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span className="flex-1">Đã xác minh</span>
          <span className="text-xs tabular-nums text-muted-foreground">{facets.verified}</span>
        </label>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm font-medium text-foreground hover:bg-primary/5">
          <input
            type="checkbox"
            checked={hasPaths}
            onChange={(event) => onUpdateUrl({ hasPaths: event.target.checked ? 'true' : null })}
            className="size-4 rounded accent-primary"
          />
          <BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="flex-1">Có lộ trình đã xuất bản</span>
          <span className="text-xs tabular-nums text-muted-foreground">{facets.hasPaths}</span>
        </label>
      </div>

      <div className="rounded-xl border border-primary/10 bg-primary/[0.04] p-3">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Creator đã xác minh
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Hồ sơ đã được xem xét theo thông tin chuyên môn và bằng chứng cung cấp.
        </p>
      </div>
    </div>
  );
}

export function InstructorFilters({ initialQ, selectedExpertise, isVerified, hasPaths, facets }: InstructorFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showAllExpertise, setShowAllExpertise] = useState(false);
  const expertiseFacets = facets.expertise;
  const selectedExpertiseFacet = expertiseFacets.find((facet) => facet.value === selectedExpertise);
  const selectedIsOutsideFirstSix = Boolean(selectedExpertiseFacet && !expertiseFacets.slice(0, 6).some((facet) => facet.value === selectedExpertise));
  const visibleExpertise = showAllExpertise
    ? expertiseFacets
    : selectedIsOutsideFirstSix
      ? [...expertiseFacets.slice(0, 6), selectedExpertiseFacet!]
      : expertiseFacets.slice(0, 6);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const query = String(formData.get('q') ?? '').trim().slice(0, 120);
    updateDirectoryUrl(router, searchParams, { q: query || null });
  };

  const applyUpdate = (updates: Record<string, string | null>) => updateDirectoryUrl(router, searchParams, updates);

  const clearFilters = () => applyUpdate({
    q: null,
    expertise: null,
    verified: null,
    hasPaths: null,
    sortBy: null,
    view: null,
  });

  const hasActiveSideFilters = Boolean(selectedExpertise || isVerified || hasPaths);

  return (
    <>
      <section className="glass-panel relative isolate col-span-full overflow-hidden rounded-3xl border-white/80 bg-gradient-to-br from-white/85 via-blue-50/75 to-sky-100/55 px-5 py-5 shadow-sm sm:px-7 sm:py-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 size-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.85fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(13rem,0.75fr)_minmax(15rem,0.85fr)]">
          <div className="min-w-0 space-y-3">
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]">
              Danh sách Creator
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Khám phá hồ sơ, lĩnh vực chuyên môn và lộ trình học tập của các Creator trên NexEdu.
            </p>
            <form
              onSubmit={handleSearch}
              className="flex max-w-[34rem] items-center gap-2 rounded-full border border-white/90 bg-white/90 p-1.5 pl-4 shadow-md shadow-primary/10 backdrop-blur-md focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/25"
            >
              <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <label htmlFor="creator-directory-query" className="sr-only">Tìm tên, chuyên môn hoặc lĩnh vực</label>
              <input
                key={initialQ}
                id="creator-directory-query"
                name="q"
                type="search"
                defaultValue={initialQ}
                maxLength={120}
                placeholder="Tìm tên, chuyên môn hoặc lĩnh vực..."
                className="h-10 min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" size="sm" className="h-10 shrink-0 rounded-full px-4">Tìm kiếm</Button>
            </form>
          </div>

          <div aria-hidden="true" className="relative mx-auto hidden h-44 w-full max-w-sm items-center justify-center lg:flex">
            <div className="absolute inset-x-8 bottom-3 top-8 rounded-[2rem] bg-gradient-to-br from-primary/10 via-sky-100/70 to-violet-100/70 blur-sm" />
            <div className="relative w-[82%] rounded-2xl border border-white/90 bg-white/90 p-3 shadow-glass backdrop-blur">
              <div className="flex items-center gap-1.5 border-b border-border/60 pb-2">
                <span className="size-1.5 rounded-full bg-primary/40" />
                <span className="size-1.5 rounded-full bg-primary/25" />
                <span className="size-1.5 rounded-full bg-primary/15" />
                <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Creator</span>
              </div>
              <div className="flex items-center gap-3 py-2.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UserRound className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <span className="block h-2 w-3/4 rounded-full bg-primary/20" />
                  <span className="mt-2 block h-1.5 w-1/2 rounded-full bg-slate-200" />
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-sky-50/80 p-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white text-primary shadow-xs"><Code2 className="size-4" /></span>
                <span className="flex-1">
                  <span className="block h-1.5 w-4/5 rounded-full bg-primary/15" />
                  <span className="mt-1.5 block h-1 w-1/2 rounded-full bg-slate-200" />
                </span>
                <Video className="size-4 text-primary/70" />
              </div>
            </div>
            <span className="absolute right-2 top-2 flex size-11 rotate-[-10deg] items-center justify-center rounded-2xl border border-white/90 bg-primary text-white shadow-md"><GraduationCap className="size-6" /></span>
            <span className="absolute bottom-1 left-0 flex size-9 items-center justify-center rounded-xl border border-white/80 bg-white/90 text-primary shadow-sm"><Sparkles className="size-4" /></span>
          </div>

          <div className="hidden gap-2.5 md:grid md:grid-cols-3 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
            {[
              { icon: Target, title: 'Học từ người làm nghề', detail: 'Kinh nghiệm thực tế từ cộng đồng Creator.' },
              { icon: Layers3, title: 'Nhiều lĩnh vực chuyên môn', detail: 'Khám phá theo kỹ năng và chủ đề.' },
              { icon: Zap, title: 'Lộ trình đã xuất bản', detail: 'Xem các lựa chọn học tập từ Creator.' },
            ].map(({ icon: Icon, title, detail }) => (
              <div key={title} className="flex items-center gap-3 rounded-xl border border-white/80 bg-white/80 p-3 shadow-xs">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4.5" /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-5 text-foreground">{title}</span>
                  <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{detail}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="col-span-full lg:hidden">
        <details className="rounded-2xl border border-white/80 bg-white/80 p-3 shadow-sm">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-2 py-1 font-semibold [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
              Bộ lọc
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {hasActiveSideFilters ? 'Đang áp dụng bộ lọc' : 'Chuyên môn, xác minh & lộ trình'}
            </span>
          </summary>
          <div className="pt-3">
            <FilterPanelBody
              instance="mobile"
              selectedExpertise={selectedExpertise}
              isVerified={isVerified}
              hasPaths={hasPaths}
              facets={facets}
              visibleExpertise={visibleExpertise}
              showAllExpertise={showAllExpertise}
              onToggleShowAll={() => setShowAllExpertise((current) => !current)}
              onUpdateUrl={applyUpdate}
              onClearFilters={clearFilters}
            />
          </div>
        </details>
      </div>

      <aside className="sticky top-24 hidden min-w-0 self-start lg:block" aria-label="Bộ lọc Creator">
        <FilterPanelBody
          instance="desktop"
          selectedExpertise={selectedExpertise}
          isVerified={isVerified}
          hasPaths={hasPaths}
          facets={facets}
          visibleExpertise={visibleExpertise}
          showAllExpertise={showAllExpertise}
          onToggleShowAll={() => setShowAllExpertise((current) => !current)}
          onUpdateUrl={applyUpdate}
          onClearFilters={clearFilters}
        />
      </aside>
    </>
  );
}

interface InstructorDirectoryToolbarProps {
  first: number;
  last: number;
  total: number;
  sortBy: string;
  view: 'grid' | 'list';
}

export function InstructorDirectoryToolbar({ first, last, total, sortBy, view }: InstructorDirectoryToolbarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  return (
    <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-end sm:justify-between">
      <p aria-live="polite" className="text-sm font-medium text-muted-foreground">
        {total === 0 ? 'Chưa có Creator phù hợp' : <>Hiển thị <span className="font-bold text-foreground">{first}–{last}</span> / <span className="font-bold text-foreground">{total.toLocaleString('vi-VN')}</span> Creator</>}
      </p>
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <label htmlFor="creator-directory-sort" className="shrink-0 text-xs font-semibold text-muted-foreground">Sắp xếp</label>
        <div className="w-44 shrink-0">
          <Select
            id="creator-directory-sort"
            aria-label="Sắp xếp danh sách Creator"
            value={sortBy}
            onChange={(event) => updateDirectoryUrl(router, searchParams, { sortBy: event.target.value === 'newest' ? null : event.target.value })}
            options={[
              { value: 'newest', label: 'Mới nhất' },
              { value: 'courses', label: 'Nhiều khóa học nhất' },
              { value: 'rating', label: 'Đánh giá cao nhất' },
            ]}
            className="h-10 w-full rounded-xl border-white/80 bg-white/85"
          />
        </div>
        <div role="group" aria-label="Cách hiển thị Creator" className="inline-flex h-10 items-center gap-1 rounded-xl border border-white/80 bg-white/85 p-1 shadow-xs">
          <IconButton type="button" size="icon-sm" variant={view === 'grid' ? 'default' : 'ghost'} aria-label="Hiển thị dạng lưới" aria-pressed={view === 'grid'} onClick={() => updateDirectoryUrl(router, searchParams, { view: null })}>
            <LayoutGrid className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton type="button" size="icon-sm" variant={view === 'list' ? 'default' : 'ghost'} aria-label="Hiển thị dạng danh sách" aria-pressed={view === 'list'} onClick={() => updateDirectoryUrl(router, searchParams, { view: 'list' })}>
            <List className="size-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
