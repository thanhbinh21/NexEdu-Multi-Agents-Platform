'use client';

import { useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  ChevronDown,
  Code2,
  GraduationCap,
  Layers3,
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

  const clearFilters = () => updateDirectoryUrl(router, searchParams, {
    q: null,
    expertise: null,
    verified: null,
    hasPaths: null,
    sortBy: null,
    view: null,
  });

  return (
    <>
      <section className="glass-panel relative isolate col-span-full overflow-hidden rounded-3xl border-white/75 px-5 py-6 shadow-glass sm:px-7 sm:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 size-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.95fr)] xl:grid-cols-[minmax(0,1.1fr)_minmax(13rem,0.9fr)_minmax(13.5rem,0.8fr)]">
          <div className="min-w-0">
            <p className="text-overline text-primary">Creator</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Danh sách Creator</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Khám phá hồ sơ, lĩnh vực chuyên môn và lộ trình học tập của các Creator trên NexEdu.
            </p>
            <form onSubmit={handleSearch} className="mt-5 flex max-w-xl items-center gap-2 rounded-full border border-white/80 bg-white/80 p-1.5 pl-4 shadow-xs focus-within:ring-2 focus-within:ring-primary/25">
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
                className="h-9 min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" size="sm" className="rounded-full px-4">Tìm kiếm</Button>
            </form>
          </div>

          <div aria-hidden="true" className="relative mx-auto hidden h-48 w-full max-w-sm items-center justify-center lg:flex">
            <div className="absolute inset-x-8 bottom-3 top-8 rounded-[2rem] bg-gradient-to-br from-primary/10 via-sky-100/70 to-violet-100/70 blur-sm" />
            <div className="relative w-[82%] rounded-2xl border border-white/90 bg-white/85 p-3 shadow-glass backdrop-blur">
              <div className="flex items-center gap-1.5 border-b border-border/60 pb-2">
                <span className="size-1.5 rounded-full bg-primary/40" />
                <span className="size-1.5 rounded-full bg-primary/25" />
                <span className="size-1.5 rounded-full bg-primary/15" />
                <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Creator</span>
              </div>
              <div className="flex items-center gap-3 py-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UserRound className="size-6" /></span>
                <div className="min-w-0 flex-1">
                  <span className="block h-2 w-3/4 rounded-full bg-primary/20" />
                  <span className="mt-2 block h-1.5 w-1/2 rounded-full bg-slate-200" />
                  <span className="mt-2 block h-1.5 w-2/3 rounded-full bg-slate-100" />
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
            <span className="absolute right-2 top-2 flex size-12 rotate-[-10deg] items-center justify-center rounded-2xl border border-white/90 bg-primary text-white shadow-md"><GraduationCap className="size-7" /></span>
            <span className="absolute bottom-1 left-0 flex size-10 items-center justify-center rounded-xl border border-white/80 bg-white/90 text-primary shadow-sm"><Sparkles className="size-5" /></span>
          </div>

          <div className="grid gap-2.5">
            {[
              { icon: Target, title: 'Học từ người làm nghề', detail: 'Kinh nghiệm thực tế từ cộng đồng Creator.' },
              { icon: Layers3, title: 'Nhiều lĩnh vực chuyên môn', detail: 'Khám phá theo kỹ năng và chủ đề.' },
              { icon: Zap, title: 'Lộ trình đã xuất bản', detail: 'Xem các lựa chọn học tập từ Creator.' },
            ].map(({ icon: Icon, title, detail }) => (
              <div key={title} className="flex items-center gap-3 rounded-2xl border border-white/75 bg-white/65 p-3 shadow-xs">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-4.5" /></span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-foreground">{title}</span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">{detail}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <aside className="min-w-0 xl:sticky xl:top-4 xl:self-start">
        <details open className="group glass-panel rounded-2xl border-white/75 shadow-glass">
          <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-t-2xl border-b border-white/60 px-4 py-3.5 font-bold text-foreground marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
            <span className="flex-1 text-sm">Bộ lọc</span>
            <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="flex flex-col gap-4 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Lĩnh vực chuyên môn</p>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={clearFilters}>Xóa tất cả</Button>
            </div>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="sr-only">Chọn lĩnh vực chuyên môn</legend>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground">
                <input
                  type="radio"
                  name="creator-expertise"
                  checked={!selectedExpertise}
                  onChange={() => updateDirectoryUrl(router, searchParams, { expertise: null })}
                  className="size-4 accent-primary"
                />
                <span className="flex-1">Tất cả lĩnh vực</span>
              </label>
              {visibleExpertise.map((facet) => (
                <label key={facet.value} className="flex cursor-pointer items-start gap-2.5 text-xs font-medium text-foreground">
                  <input
                    type="radio"
                    name="creator-expertise"
                    value={facet.value}
                    checked={selectedExpertise === facet.value}
                    onChange={() => updateDirectoryUrl(router, searchParams, { expertise: facet.value })}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">{facet.value}</span>
                  <span className="text-[10px] tabular-nums text-muted-foreground">{facet.count}</span>
                </label>
              ))}
              {expertiseFacets.length === 0 ? <p className="text-xs text-muted-foreground">Chưa có lĩnh vực chuyên môn để lọc.</p> : null}
              {expertiseFacets.length > 6 ? (
                <Button type="button" variant="ghost" size="sm" className="h-7 justify-start px-0 text-xs text-primary" onClick={() => setShowAllExpertise((current) => !current)}>
                  {showAllExpertise ? 'Thu gọn' : 'Xem thêm'} <ChevronDown className={cn('size-3.5 transition-transform', showAllExpertise && 'rotate-180')} aria-hidden="true" />
                </Button>
              ) : null}
            </fieldset>

            <div className="flex flex-col gap-3 border-t border-border/60 pt-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Thông tin Creator</p>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground">
                <input type="checkbox" checked={isVerified} onChange={(event) => updateDirectoryUrl(router, searchParams, { verified: event.target.checked ? 'true' : null })} className="size-4 rounded accent-primary" />
                <ShieldCheck className="size-4 text-emerald-700" aria-hidden="true" />
                <span className="flex-1">Đã xác minh</span>
                <span className="text-[10px] tabular-nums text-muted-foreground">{facets.verified}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground">
                <input type="checkbox" checked={hasPaths} onChange={(event) => updateDirectoryUrl(router, searchParams, { hasPaths: event.target.checked ? 'true' : null })} className="size-4 rounded accent-primary" />
                <BookOpen className="size-4 text-primary" aria-hidden="true" />
                <span className="flex-1">Có lộ trình đã xuất bản</span>
                <span className="text-[10px] tabular-nums text-muted-foreground">{facets.hasPaths}</span>
              </label>
            </div>

            <div className="rounded-xl border border-primary/10 bg-primary/[0.04] p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground"><ShieldCheck className="size-4 text-primary" aria-hidden="true" /> Creator đã xác minh</div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">Hồ sơ đã được xem xét theo thông tin chuyên môn và bằng chứng cung cấp.</p>
            </div>
          </div>
        </details>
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
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p aria-live="polite" className="text-xs font-medium text-muted-foreground">
        {total === 0 ? 'Chưa có Creator phù hợp' : <>Hiển thị <span className="font-bold text-foreground">{first}–{last}</span> / <span className="font-bold text-foreground">{total.toLocaleString('vi-VN')}</span> Creator</>}
      </p>
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <label htmlFor="creator-directory-sort" className="shrink-0 text-xs font-semibold text-muted-foreground">Sắp xếp</label>
        <div className="w-40 shrink-0">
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
            className="w-full"
          />
        </div>
        <div role="group" aria-label="Cách hiển thị Creator" className="flex items-center gap-1 rounded-xl border border-white/80 bg-white/65 p-1">
          <IconButton type="button" size="icon-sm" variant={view === 'grid' ? 'default' : 'ghost'} aria-label="Hiển thị dạng lưới" aria-pressed={view === 'grid'} onClick={() => updateDirectoryUrl(router, searchParams, { view: null })}>
            <span aria-hidden="true" className="grid size-3.5 grid-cols-2 gap-0.5"><i className="rounded-[2px] bg-current" /><i className="rounded-[2px] bg-current" /><i className="rounded-[2px] bg-current" /><i className="rounded-[2px] bg-current" /></span>
          </IconButton>
          <IconButton type="button" size="icon-sm" variant={view === 'list' ? 'default' : 'ghost'} aria-label="Hiển thị dạng danh sách" aria-pressed={view === 'list'} onClick={() => updateDirectoryUrl(router, searchParams, { view: 'list' })}>
            <List />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
