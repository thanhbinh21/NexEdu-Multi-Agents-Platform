'use client';

import { type FormEvent, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Award,
  BookOpen,
  Compass,
  GraduationCap,
  LayoutGrid,
  List,
  Route,
  Search,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { Button, IconButton } from '@/components/ui/button';
import { Select } from '@/components/ui/select';

const DIRECTORY_FEATURE_ROWS = [
  {
    title: 'Chuyên môn rõ ràng',
    description: 'Xem lĩnh vực thế mạnh và hồ sơ xác minh của từng Creator.',
    Icon: Compass,
  },
  {
    title: 'Nội dung biên soạn',
    description: 'Theo dõi số lộ trình và khóa học đang chia sẻ công khai.',
    Icon: BookOpen,
  },
  {
    title: 'Đánh giá minh bạch',
    description: 'Tham khảo nhận xét thực tế từ học viên trước khi chọn học.',
    Icon: Star,
  },
];

function CreatorDirectoryIllustration() {
  return (
    <div className="relative mx-auto flex h-52 w-full max-w-[22rem] items-center justify-center sm:h-56" aria-hidden="true">
      <div className="absolute inset-x-8 top-5 h-36 overflow-hidden rounded-t-[1.25rem] border-[5px] border-slate-800/90 bg-gradient-to-br from-blue-100 via-white to-sky-100 shadow-xl shadow-primary/15 sm:inset-x-10 sm:h-40">
        <span className="absolute left-0 top-0 h-2 w-full bg-slate-800/90" />
        <span className="absolute left-3 top-4 size-2 rounded-full bg-sky-400" />
        <span className="absolute left-7 top-4 size-2 rounded-full bg-blue-300" />
        <div className="absolute left-4 top-10 grid size-10 place-items-center rounded-xl bg-primary text-white shadow-md shadow-primary/25">
          <GraduationCap className="size-5" />
        </div>
        <span className="absolute left-[4.25rem] top-11 h-2.5 w-20 rounded-full bg-primary/25" />
        <span className="absolute left-[4.25rem] top-[3.5rem] h-2.5 w-28 rounded-full bg-sky-300/70" />
        <span className="absolute left-[4.25rem] top-[4.25rem] h-2.5 w-16 rounded-full bg-blue-200" />
        <span className="absolute bottom-4 left-4 grid size-9 place-items-center rounded-xl bg-white/90 text-emerald-600 shadow-md">
          <ShieldCheck className="size-4" />
        </span>
        <span className="absolute bottom-4 right-4 grid size-9 place-items-center rounded-xl bg-white/90 text-primary shadow-md">
          <Route className="size-4" />
        </span>
      </div>
      <span className="absolute inset-x-5 top-[9rem] h-3 rounded-b-2xl bg-gradient-to-b from-slate-300 to-slate-100 shadow-md sm:top-[9.5rem]" />
      <span className="absolute right-2 top-2 grid size-11 place-items-center rounded-xl border border-white bg-white/90 text-primary shadow-lg shadow-primary/10 sm:right-4">
        <Award className="size-5" />
      </span>
      <span className="absolute bottom-3 left-1 grid size-10 place-items-center rounded-xl border border-white bg-white/90 text-primary shadow-lg shadow-primary/10 sm:left-3">
        <BookOpen className="size-5" />
      </span>
    </div>
  );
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
  for (const removedFilter of ['expertise', 'verified', 'hasPaths']) params.delete(removedFilter);
  const query = params.toString();
  router.push(query ? `/creators?${query}` : '/creators');
}

export function CreatorDirectorySearch({ initialQ }: { initialQ: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [queryDraft, setQueryDraft] = useState({ initialQ, value: initialQ });
  const value = queryDraft.initialQ === initialQ ? queryDraft.value : initialQ;
  const setValue = (nextValue: string) => setQueryDraft({ initialQ, value: nextValue });

  const update = (values: Record<string, string | null>) => updateDirectoryUrl(router, searchParams, values);
  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    update({ q: value.trim().slice(0, 120) || null });
  };

  return (
    <section
      aria-labelledby="creator-directory-heading"
      className="relative isolate grid grid-cols-1 items-center gap-x-6 gap-y-4 overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-white/85 via-blue-50/75 to-sky-100/55 p-5 shadow-sm shadow-primary/5 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(15rem,0.85fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.75fr)_minmax(16rem,0.85fr)]"
    >
      <div className="relative z-10 min-w-0 space-y-4 lg:row-span-2 xl:row-span-1">
        <div className="space-y-2">
          <h1
            id="creator-directory-heading"
            className="text-3xl font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]"
          >
            Chọn người dẫn dắt. <span className="text-primary">Học cùng Creator.</span>
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Khám phá hồ sơ Creator, lĩnh vực chuyên môn, khóa học và lộ trình được biên soạn trên NexEdu.
          </p>
        </div>

        <form
          action="/creators"
          method="get"
          role="search"
          onSubmit={handleSearch}
          className="flex w-full max-w-[34rem] items-center rounded-full border border-white/90 bg-white/90 p-1.5 shadow-md shadow-primary/10 backdrop-blur-md focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/25"
        >
          <Search aria-hidden="true" className="ml-3 size-4 shrink-0 text-muted-foreground" />
          <label htmlFor="creator-directory-query" className="sr-only">Tìm tên, chuyên môn hoặc lĩnh vực</label>
          <input
            id="creator-directory-query"
            name="q"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
            maxLength={120}
            placeholder="Tìm tên, chuyên môn hoặc lĩnh vực..."
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm font-medium outline-none placeholder:text-muted-foreground"
          />
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              aria-label="Xóa từ khóa"
              onClick={() => {
                setValue('');
                update({ q: null });
              }}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          <Button type="submit" size="sm" className="h-10 shrink-0 rounded-full px-4">
            Tìm kiếm
          </Button>
        </form>
      </div>

      <div className="hidden lg:block">
        <CreatorDirectoryIllustration />
      </div>

      <div className="hidden gap-2.5 md:grid md:grid-cols-3 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
        {DIRECTORY_FEATURE_ROWS.map(({ title, description, Icon }) => (
          <div
            key={title}
            className="flex items-center gap-3 rounded-xl border border-white/90 bg-white/80 px-3.5 py-3 shadow-sm shadow-slate-900/[0.025]"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold leading-5 text-foreground">{title}</h2>
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{description}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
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
      <div className="min-w-0">
        <h2 id="creator-directory-catalog-title" className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Danh sách Creator trên NexEdu
        </h2>
        <p aria-live="polite" className="mt-1 text-sm text-muted-foreground">
          {total === 0 ? (
            'Chưa có Creator phù hợp'
          ) : (
            <>
              Hiển thị <span className="font-semibold text-foreground">{first}–{last}</span> /{' '}
              <span className="font-semibold text-foreground">{total.toLocaleString('vi-VN')}</span> Creator phù hợp
            </>
          )}
        </p>
      </div>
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
