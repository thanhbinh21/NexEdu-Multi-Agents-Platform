'use client';

import * as React from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PaginationProps extends React.HTMLAttributes<HTMLDivElement> {
  page: number;
  totalPages?: number;
  total?: number;
  limit?: number;
  onPageChange?: (page: number) => void;
  baseUrl?: string;
}

export function Pagination({
  page,
  totalPages: propTotalPages,
  total,
  limit = 10,
  onPageChange,
  baseUrl,
  className,
  ...props
}: PaginationProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const totalPages = propTotalPages ?? (total !== undefined ? Math.ceil(total / limit) : 1);

  if (totalPages <= 1) return null;

  const goTo = (p: number) => {
    if (p < 1 || p > totalPages || p === page) return;

    if (onPageChange) {
      onPageChange(p);
      return;
    }

    const currentTarget = baseUrl || pathname;
    const params = new URLSearchParams(searchParams?.toString() || '');
    if (p <= 1) {
      params.delete('page');
    } else {
      params.set('page', String(p));
    }

    const query = params.toString();
    router.push(query ? `${currentTarget}?${query}` : currentTarget);
  };

  const pages: (number | '...')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push('...');
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) {
      pages.push(i);
    }
    if (page < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }

  return (
    <nav
      role="navigation"
      aria-label="Điều hướng phân trang"
      className={cn('flex items-center justify-center gap-1.5 pt-6', className)}
      {...props}
    >
      <button
        type="button"
        onClick={() => goTo(page - 1)}
        disabled={page <= 1}
        aria-label="Trang trước"
        className={cn(
          'flex size-10 items-center justify-center rounded-xl border border-white/70 bg-white/70 backdrop-blur-xs',
          'transition-all duration-fast hover:border-white/90 hover:bg-white hover:shadow-xs active:scale-[0.98]',
          'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/70 disabled:hover:bg-white/70'
        )}
      >
        <ChevronLeft className="size-4" />
      </button>

      {pages.map((p, idx) =>
        p === '...' ? (
          <span key={`dots-${idx}`} className="flex size-10 items-center justify-center text-sm font-bold text-muted-foreground">
            ...
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => goTo(p)}
            aria-current={p === page ? 'page' : undefined}
            aria-label={`Trang ${p}`}
            className={cn(
              'min-w-10 h-10 rounded-xl px-2.5 text-sm font-bold transition-all duration-fast active:scale-[0.98]',
              p === page
                ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                : 'border border-white/70 bg-white/70 text-foreground backdrop-blur-xs hover:border-white/90 hover:bg-white hover:shadow-xs'
            )}
          >
            {p}
          </button>
        )
      )}

      <button
        type="button"
        onClick={() => goTo(page + 1)}
        disabled={page >= totalPages}
        aria-label="Trang tiếp theo"
        className={cn(
          'flex size-10 items-center justify-center rounded-xl border border-white/70 bg-white/70 backdrop-blur-xs',
          'transition-all duration-fast hover:border-white/90 hover:bg-white hover:shadow-xs active:scale-[0.98]',
          'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/70 disabled:hover:bg-white/70'
        )}
      >
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}
