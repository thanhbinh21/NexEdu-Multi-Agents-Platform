import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronLeft, ChevronRight, LockKeyhole } from 'lucide-react';
import type { CreatorPathReaderNavigationEntry } from '@/lib/creator/creator-path-reader-navigation';

type ReaderSection = { id: string; label: string };

type CreatorPathLessonWorkspaceProps = {
  enabled: boolean;
  wide?: boolean;
  pathTitle: string;
  returnHref: string;
  currentTitle: string;
  previous: CreatorPathReaderNavigationEntry | null;
  next: CreatorPathReaderNavigationEntry | null;
  previousLocked: boolean;
  nextLocked: boolean;
  sections: ReaderSection[];
  children: ReactNode;
};

export function CreatorPathLessonWorkspace({
  enabled,
  wide = false,
  pathTitle,
  returnHref,
  currentTitle,
  previous,
  next,
  previousLocked,
  nextLocked,
  sections,
  children,
}: CreatorPathLessonWorkspaceProps) {
  if (!enabled) {
    return wide ? (
      <div className="mx-auto flex w-full max-w-[1920px] min-w-0 flex-1 px-4 pt-4">
        {children}
      </div>
    ) : <>{children}</>;
  }

  const navigation = (
    <>
      <nav aria-label="Nội dung trong lộ trình" className="space-y-1">
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Nội dung trong lộ trình</p>
        {previous ? (
          previousLocked ? (
            <span aria-disabled="true" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-muted-foreground">
              <ChevronLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{previous.title}</span>
              <LockKeyhole className="size-3.5 shrink-0" aria-label="Đang khóa" />
            </span>
          ) : (
            <Link prefetch={false} href={previous.href} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground/75 transition-colors hover:bg-white/70 hover:text-primary">
              <ChevronLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{previous.title}</span>
              <span className="sr-only">Content trước</span>
            </Link>
          )
        ) : null}
        <div aria-current="page" className="rounded-lg bg-primary/12 px-2.5 py-2 text-xs font-bold text-primary">
          <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-primary/75">Đang học</span>
          <span className="block truncate">{currentTitle}</span>
        </div>
        {next ? (
          nextLocked ? (
            <span aria-disabled="true" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-muted-foreground">
              <span className="min-w-0 flex-1 truncate">{next.title}</span>
              <LockKeyhole className="size-3.5 shrink-0" aria-label="Đang khóa" />
              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
            </span>
          ) : (
            <Link prefetch={false} href={next.href} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground/75 transition-colors hover:bg-white/70 hover:text-primary">
              <span className="min-w-0 flex-1 truncate">{next.title}</span>
              <span className="sr-only">Content tiếp theo</span>
              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
          )
        ) : null}
        {next && nextLocked ? <p className="px-2.5 text-[11px] leading-relaxed text-muted-foreground">Hoàn thành Content hiện tại để mở nội dung tiếp theo.</p> : null}
      </nav>

      {sections.length > 0 ? (
        <nav aria-label="Mục lục bài học" className="space-y-1 border-t border-white/50 pt-3">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Trong bài học</p>
          {sections.map((section) => (
            <a key={section.id} href={`#${section.id}`} className="block rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/60 hover:text-foreground">
              {section.label}
            </a>
          ))}
        </nav>
      ) : null}
    </>
  );

  return (
    <div className={wide
      ? 'mx-auto grid w-full max-w-[1920px] flex-1 grid-cols-1 grid-rows-[auto_1fr] items-start gap-4 px-4 pt-4 md:gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[280px_minmax(0,1fr)]'
      : 'mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 grid-rows-[auto_1fr] items-start gap-4 px-4 pt-5 md:gap-8 md:px-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-1'}>
      <div className="lg:hidden">
        <details className="glass-panel rounded-2xl border-white/75 shadow-xs">
          <summary className="cursor-pointer list-none rounded-2xl px-4 py-3 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Lộ trình: {pathTitle} · Mục lục
          </summary>
          <div className="space-y-4 border-t border-white/50 p-4">
            <Link
              prefetch={false}
              href={returnHref}
              className="inline-flex w-full items-center gap-2 rounded-xl border border-border/80 bg-white/80 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Quay lại {pathTitle}</span>
            </Link>
            {navigation}
          </div>
        </details>
      </div>

      <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block" aria-label="Điều hướng nội dung Creator">
        <div className="glass-panel space-y-4 rounded-2xl border-white/75 p-4 shadow-xs">
          <Link
            prefetch={false}
            href={returnHref}
            title={`Quay lại ${pathTitle}`}
            className="inline-flex w-full items-center gap-2 rounded-xl border border-border/80 bg-white/80 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Quay lại {pathTitle}</span>
          </Link>
          <div className="border-t border-white/50 pt-3">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Lộ trình Creator</p>
            <p className="truncate text-sm font-semibold text-foreground" title={pathTitle}>{pathTitle}</p>
          </div>
          {navigation}
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-col self-stretch">{children}</main>
    </div>
  );
}
