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
      className="flex w-full max-w-[34rem] items-center rounded-full border border-white/90 bg-white/90 p-1.5 shadow-md shadow-primary/10 backdrop-blur-md focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/25"
      onSubmit={(event) => {
        event.preventDefault();
        if (timerRef.current) clearTimeout(timerRef.current);
        pushSearch(String(new FormData(event.currentTarget).get('q') || ''));
      }}
    >
      {Array.from(searchParams.entries()).filter(([key]) => key !== 'q' && key !== 'page').map(([key, entry], index) => (
        <input key={`${key}-${index}`} type="hidden" name={key} value={entry} />
      ))}
      <Search className="ml-3 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        name="q"
        value={value}
        onChange={handleChange}
        placeholder="Tìm lộ trình Creator hoặc chủ đề học..."
        className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm font-medium outline-none placeholder:text-muted-foreground"
        aria-label="Tìm kiếm lộ trình Creator"
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 rounded-full"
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
      <Button type="submit" size="sm" className="h-10 shrink-0 rounded-full px-4">Tìm kiếm</Button>
    </form>
  );
}
