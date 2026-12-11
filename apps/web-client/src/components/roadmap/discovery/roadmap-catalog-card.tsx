'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, X, CheckCircle2 } from 'lucide-react';
import type { Roadmap } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getRoadmapKindTheme } from '../reader/roadmap-tech-theme';

export function RoadmapCatalogCard({
  roadmap,
  cleanAudience,
}: {
  roadmap: Roadmap;
  cleanAudience: string;
}) {
  const theme = getRoadmapKindTheme(roadmap.slug, roadmap.kind);
  const ThemeIcon = theme.icon;

  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    if (open && pinned) closeButtonRef.current?.focus();
  }, [open, pinned]);

  const handleOpenChange = (nextOpen: boolean) => {
    clearTimers();
    setOpen(nextOpen);
    if (!nextOpen) {
      if (pinned) cardRef.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.focus();
      setPinned(false);
    }
  };

  const handleTriggerMouseEnter = () => {
    if (pinned) return;
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, 180);
  };

  const handleTriggerMouseLeave = () => {
    if (pinned) return;
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 160);
  };

  const handleContentMouseEnter = () => {
    clearTimers();
  };

  const handleContentMouseLeave = () => {
    if (pinned) return;
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 160);
  };

  const handleTriggerClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    clearTimers();
    event.preventDefault();
    event.stopPropagation();
    if (open && pinned) {
      setOpen(false);
      setPinned(false);
    } else {
      setOpen(true);
      setPinned(true);
    }
  };

  return (
    <article
      ref={cardRef}
      className={`group relative flex h-full w-full flex-col overflow-hidden rounded-3xl border ${theme.borderClass} bg-white/92 shadow-xs backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-lg focus-within:ring-2 focus-within:ring-primary/40 motion-reduce:transform-none`}
    >
      {/* Uniform Visual Banner */}
      <div
        className="relative flex h-24 shrink-0 items-center justify-between overflow-hidden border-b border-border/50 px-5"
        style={{ background: theme.quarterCircleBg }}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(37,99,235,0.12)_1px,transparent_1px)] bg-[size:16px_16px] opacity-60"
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center gap-3">
          <span className="flex size-13 items-center justify-center rounded-2xl border border-white/90 bg-white/95 shadow-sm transition-transform duration-300 group-hover:scale-105">
            <ThemeIcon size={32} className="shrink-0" aria-hidden="true" />
          </span>
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${theme.badgeClass}`}>
            {roadmap.kind === 'ROLE_BASED' ? 'Nghề nghiệp' : 'Kỹ năng'}
          </span>
        </div>
      </div>

      {/* Uniform Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-h-[3.25rem] line-clamp-2 text-base sm:text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-primary">
            <Link
              href={`/roadmaps/${roadmap.slug}`}
              className="rounded-sm after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {roadmap.title}
            </Link>
          </h3>
          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/8 text-primary transition-all duration-300 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
        </div>

        <p className="mt-2 min-h-[2.75rem] line-clamp-2 text-sm leading-relaxed text-foreground/80">
          {cleanAudience}
        </p>
      </div>

      {/* Uniform Card Footer with Interactive Quick View Trigger */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/50 bg-background/50 px-5 py-3 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-medium text-foreground/80">
            {roadmap.placements.length} chủ đề
          </span>
          {roadmap.branches.length > 1 && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
              {roadmap.branches.length} chuyên ngành
            </span>
          )}
        </div>

        <Popover open={open} onOpenChange={handleOpenChange}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Xem nhanh ${roadmap.title}`}
              onClick={handleTriggerClick}
              onMouseEnter={handleTriggerMouseEnter}
              onMouseLeave={handleTriggerMouseLeave}
              className="relative z-10 h-7 gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 hover:text-primary"
            >
              <Eye className="size-3.5" aria-hidden="true" />
              <span>Xem nhanh</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            role="dialog"
            aria-label={`Xem nhanh ${roadmap.title}`}
            align="end"
            side="top"
            sideOffset={8}
            onMouseEnter={handleContentMouseEnter}
            onMouseLeave={handleContentMouseLeave}
            className="w-[min(22rem,calc(100vw-1rem))] max-h-[75vh] overflow-y-auto rounded-2xl border border-border/80 bg-white/98 p-4 shadow-xl backdrop-blur-xl"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-2.5">
                <div className="min-w-0">
                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${theme.badgeClass}`}>
                    {roadmap.kind === 'ROLE_BASED' ? 'Nghề nghiệp' : 'Kỹ năng'}
                  </span>
                  <h4 className="mt-1.5 text-sm font-bold leading-snug text-foreground">
                    {roadmap.title}
                  </h4>
                </div>
                <Button
                  ref={closeButtonRef}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Đóng xem nhanh"
                  onClick={() => handleOpenChange(false)}
                  className="size-7 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              </div>

              <p className="text-xs leading-relaxed text-foreground/85">
                {roadmap.description || cleanAudience}
              </p>

              {roadmap.scope.inScope.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Nội dung chính
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {roadmap.scope.inScope.slice(0, 8).map((topic, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded-lg border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground/85"
                      >
                        {topic}
                      </span>
                    ))}
                    {roadmap.scope.inScope.length > 8 && (
                      <span className="inline-flex items-center rounded-lg bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        +{roadmap.scope.inScope.length - 8} chủ đề
                      </span>
                    )}
                  </div>
                </div>
              )}

              {roadmap.scope.outcomes.length > 0 && (
                <div className="flex flex-col gap-1.5 border-t border-border/50 pt-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Mục tiêu đầu ra
                  </span>
                  <ul className="space-y-1 text-xs text-foreground/85">
                    {roadmap.scope.outcomes.slice(0, 3).map((outcome) => (
                      <li key={outcome.id} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{outcome.description}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-end border-t border-border/50 pt-2.5">
                <Button asChild size="sm" className="h-8 rounded-xl text-xs font-semibold">
                  <Link href={`/roadmaps/${roadmap.slug}`}>
                    Mở lộ trình
                    <ArrowRight className="ml-1 size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </article>
  );
}
