'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { Compass, Loader2, PanelLeft } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Agent1Avatar, Agent2Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { useAiWorkspaceTheme } from '@/components/research/ai-workspace-theme';
import { cn } from '@/lib/utils';

export type AiWorkspaceId = 'agent1' | 'research' | 'career';

/**
 * Shared authentication-check state for full-viewport AI workspaces.
 */
export function AiWorkspaceAuthLoading({ label = 'Đang kiểm tra phiên đăng nhập…' }: { label?: string }) {
  const { resolvedTheme } = useAiWorkspaceTheme();
  return (
    <AppShell constrainedViewport withFooter={false}>
      <div
        data-ai-workspace-theme={resolvedTheme}
        className="ai-workspace-surface flex h-full min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card/75 shadow-sm backdrop-blur-xl"
      >
        <div
          role="status"
          className="m-auto inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/85 px-4 py-2 text-xs text-muted-foreground shadow-xs"
        >
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
          <span>{label}</span>
        </div>
      </div>
    </AppShell>
  );
}

const CROSS_WORKSPACE_LINKS: Array<{
  id: AiWorkspaceId;
  href: string;
  label: string;
  renderIcon: () => ReactNode;
}> = [
  {
    id: 'agent1',
    href: '/my-roadmaps/operator',
    label: 'Trợ lý học tập',
    renderIcon: () => <Agent1Avatar className="size-4" />,
  },
  {
    id: 'research',
    href: '/research',
    label: 'Nghiên cứu công nghệ',
    renderIcon: () => <Agent2Avatar className="size-4" />,
  },
  {
    id: 'career',
    href: '/my-roadmaps/intelligence',
    label: 'Lộ trình từ CV / JD',
    renderIcon: () => <CareerRoadmapAvatar className="size-4" />,
  },
];

/**
 * Consistent compact cross-workspace footer navigation for AI sidebars.
 * Excludes the currently active AI workspace so learners can switch cleanly between all three AI tools.
 */
export function AiWorkspaceCrossLinks({
  current,
  extra,
  className,
}: {
  current: AiWorkspaceId;
  extra?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-0.5 border-t border-border/50 pt-2.5 text-xs', className)}>
      {CROSS_WORKSPACE_LINKS.filter((item) => item.id !== current).map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {item.renderIcon()}
          <span className="truncate">{item.label}</span>
        </Link>
      ))}
      <Link
        href="/my-roadmaps"
        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Compass className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate">My Roadmap của tôi</span>
      </Link>
      {extra}
    </div>
  );
}

export interface AiWorkspaceFrameProps {
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  onCloseSidebar: () => void;
  sidebarId: string;
  sidebarLabel: string;
  sidebarContent: ReactNode;
  headerTitle: ReactNode;
  headerSubtitle?: ReactNode;
  headerAvatar: ReactNode;
  headerActions?: ReactNode;
  sidebarToggleRef?: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
  overlays?: ReactNode;
}

/**
 * Shared split-pane shell for conversational / session-driven AI Workspaces
 * (Learning Copilot & Research Advisor).
 *
 * Provides:
 * - Responsive desktop split-pane + mobile modal drawer with Escape, focus trap, and focus restore
 * - Unified semantic glass surface and compact top bar
 * - Eliminates duplicate desktop header avatar while sidebar is open
 */
export function AiWorkspaceFrame({
  sidebarOpen,
  onOpenSidebar,
  onCloseSidebar,
  sidebarId,
  sidebarLabel,
  sidebarContent,
  headerTitle,
  headerSubtitle,
  headerAvatar,
  headerActions,
  sidebarToggleRef,
  children,
  overlays,
}: AiWorkspaceFrameProps) {
  const { resolvedTheme } = useAiWorkspaceTheme();
  const internalToggleRef = useRef<HTMLButtonElement>(null);
  const toggleRef = sidebarToggleRef ?? internalToggleRef;
  const sidebarRef = useRef<HTMLElement>(null);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = (matches: boolean) => {
      setMobile(!matches);
      if (!matches) onCloseSidebar();
    };
    sync(mq.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [onCloseSidebar]);

  useEffect(() => {
    if (!mobile || !sidebarOpen) return;
    const drawer = sidebarRef.current;
    if (!drawer) return;
    const focusable = () =>
      [...drawer.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled)')];
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseSidebar();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    drawer.addEventListener('keydown', onKeyDown);
    return () => {
      drawer.removeEventListener('keydown', onKeyDown);
      toggleRef.current?.focus();
    };
  }, [mobile, onCloseSidebar, sidebarOpen, toggleRef]);

  return (
    <AppShell constrainedViewport withFooter={false}>
      <div
        data-ai-workspace-theme={resolvedTheme}
        className="ai-workspace-surface relative flex h-full min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card/75 text-foreground shadow-sm backdrop-blur-xl"
      >
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
            onClick={onCloseSidebar}
            aria-hidden="true"
          />
        )}

        <aside
          ref={sidebarRef}
          id={sidebarId}
          role={mobile && sidebarOpen ? 'dialog' : undefined}
          aria-modal={mobile && sidebarOpen ? true : undefined}
          aria-label={sidebarLabel}
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
          className={cn(
            'fixed inset-y-0 left-0 z-50 flex h-full min-h-0 w-72 shrink-0 flex-col border-r border-border/70 bg-card p-3.5 shadow-xl transition-transform duration-200 md:relative md:inset-auto md:z-auto md:bg-card/55 md:shadow-none md:backdrop-blur-md',
            sidebarOpen ? 'translate-x-0 md:w-72' : '-translate-x-full md:hidden',
          )}
        >
          {sidebarContent}
        </aside>

        <section
          inert={mobile && sidebarOpen}
          className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/40"
        >
          <header className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-card/85 px-4 py-2.5 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2.5">
              {!sidebarOpen && (
                <Button
                  ref={toggleRef}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Mở thanh bên"
                  title="Mở thanh bên"
                  aria-expanded={sidebarOpen}
                  aria-controls={sidebarId}
                  className="size-8 shrink-0"
                  onClick={onOpenSidebar}
                >
                  <PanelLeft className="size-4" />
                </Button>
              )}
              <span className={cn('shrink-0', sidebarOpen && 'md:hidden')}>{headerAvatar}</span>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold text-foreground">{headerTitle}</h1>
                {headerSubtitle && (
                  <p className="truncate text-[11px] text-muted-foreground">{headerSubtitle}</p>
                )}
              </div>
            </div>
            {headerActions && <div className="flex shrink-0 items-center gap-1.5">{headerActions}</div>}
          </header>

          {children}
        </section>

        {overlays}
      </div>
    </AppShell>
  );
}
