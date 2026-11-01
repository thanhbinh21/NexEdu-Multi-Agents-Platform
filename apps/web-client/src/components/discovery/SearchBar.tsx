'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SearchBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get('q') || '');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appliedQuery = useRef(searchParams.get('q') || '');

  useEffect(() => {
    const query = searchParams.get('q') || '';
    if (query === appliedQuery.current) return;
    appliedQuery.current = query;
    const timer = window.setTimeout(() => setValue(query), 0);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const pushSearch = useCallback(
    (query: string) => {
      const params = new URLSearchParams(searchParams.toString());
      const normalized = query.trim();
      if (normalized) params.set('q', normalized);
      else params.delete('q');
      params.delete('page');
      const queryString = params.toString();
      router.push(queryString ? `/creator-paths?${queryString}` : '/creator-paths');
    },
    [router, searchParams],
  );

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setValue(nextValue);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => pushSearch(nextValue), 450);
  };

  return (
    <form
      action="/creator-paths"
      method="get"
      role="search"
      className="flex w-full max-w-2xl items-center rounded-2xl border border-white/80 bg-white/70 p-2 shadow-xl shadow-primary/5 backdrop-blur-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30"
      onSubmit={(event) => {
        event.preventDefault();
        if (timerRef.current) clearTimeout(timerRef.current);
        pushSearch(String(new FormData(event.currentTarget).get('q') || ''));
      }}
    >
      {Array.from(searchParams.entries()).filter(([key]) => key !== 'q' && key !== 'page').map(([key, entry], index) => (
        <input key={`${key}-${index}`} type="hidden" name={key} value={entry} />
      ))}
      <Search className="ml-2 size-5 shrink-0 text-muted-foreground" />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        name="q"
        value={value}
        onChange={handleChange}
        placeholder="Tìm lộ trình Creator hoặc chủ đề học..."
        className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm font-medium outline-none placeholder:text-muted-foreground"
        aria-label="Tìm kiếm lộ trình Creator"
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 rounded-xl"
          aria-label="Xóa từ khóa"
          onClick={() => {
            if (timerRef.current) clearTimeout(timerRef.current);
            setValue('');
            pushSearch('');
          }}
        >
          <X className="size-4" />
        </Button>
      ) : null}
      <Button type="submit" size="sm" className="shrink-0">Tìm kiếm</Button>
    </form>
  );
}
