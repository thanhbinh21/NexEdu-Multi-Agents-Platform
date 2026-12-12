'use client';

import { type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutGrid, List, Search } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/button';
import { Select } from '@/components/ui/select';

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
  for (const removedFilter of ['expertise', 'verified', 'hasPaths']) params.delete(removedFilter);
  const query = params.toString();
  router.push(query ? `/creators?${query}` : '/creators');
}

export function CreatorDirectorySearch({ initialQ }: { initialQ: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const update = (values: Record<string, string | null>) => updateDirectoryUrl(router, searchParams, values);
  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    update({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim().slice(0, 120) || null });
  };
  return <section aria-labelledby="creator-directory-heading" className="space-y-6">
    <header className="space-y-2">
      <h1 id="creator-directory-heading" className="text-3xl font-semibold text-foreground">Danh sách Creator</h1>
      <p className="text-sm leading-6 text-muted-foreground">Khám phá người chia sẻ kiến thức, chuyên môn và lộ trình học trên NexEdu.</p>
    </header>
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-white/85 p-4 sm:p-6">
      <form onSubmit={handleSearch} className="flex min-w-0 items-center gap-3">
        <Search aria-hidden="true" className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
        <label htmlFor="creator-directory-query" className="sr-only">Tìm tên, chuyên môn hoặc lĩnh vực</label>
        <input key={initialQ} id="creator-directory-query" name="q" type="search" defaultValue={initialQ} maxLength={120} placeholder="Tìm tên, chuyên môn hoặc lĩnh vực" className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <Button type="submit" className="h-10 shrink-0">Tìm kiếm</Button>
      </form>

    </div>
  </section>;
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
