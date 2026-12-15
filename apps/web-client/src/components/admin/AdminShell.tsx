'use client';

import { useEffect, useState, useTransition, type ComponentType, type FormEvent } from 'react';
import Image from 'next/image';
import { PaymentDemoNotice } from '@/components/shared/payment-demo-notice';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FocusTrap } from 'focus-trap-react';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Bot,
  ChevronRight,
  ClipboardList,
  FolderKanban,
  GitBranch,
  GraduationCap,
  Headphones,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Scale,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { logoutAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ADMIN_NAV_GROUPS,
  isAdminNavItemActive,
  resolveAdminBreadcrumb,
  resolveQuickEntityJump,
  type AdminNavIconKey,
} from '@/lib/admin-navigation';
import type { AdminSessionUser } from '@/lib/auth/admin-server-session';
import { cn } from '@/lib/utils';

const NAV_ICONS: Record<AdminNavIconKey, ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  work: Inbox,
  users: Users,
  creator: GraduationCap,
  roadmaps: GitBranch,
  skills: ClipboardList,
  courses: BookOpen,
  faq: ShieldAlert,
  reviews: Star,
  learning: BookOpenCheck,
  enrollments: Award,
  assets: FolderKanban,
  revenue: BarChart3,
  orders: Receipt,
  transactions: ArrowLeftRight,
  reconciliation: Scale,
  payouts: Wallet,
  ai: Bot,
  support: Headphones,
  notifications: Bell,
  settings: Settings2,
  system: Activity,
  dlq: AlertTriangle,
  audit: ClipboardList,
};

interface AdminNavListProps {
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}

function AdminNavList({ pathname, collapsed = false, onNavigate }: AdminNavListProps) {
  return (
    <nav
      className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 py-3 [scrollbar-width:thin] [scrollbar-color:hsl(var(--muted-foreground)/0.3)_transparent]"
      aria-label="Điều hướng quản trị"
    >
      {ADMIN_NAV_GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={collapsed ? undefined : `nav-group-${group.id}`} className="space-y-1">
          {!collapsed && (
            <p
              id={`nav-group-${group.id}`}
              className="px-2.5 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/85"
            >
              {group.label}
            </p>
          )}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              const active = isAdminNavItemActive(pathname, item);
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                      collapsed && 'justify-center px-0',
                      active
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-foreground/80 hover:bg-primary/10 hover:text-primary',
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

export interface AdminShellProps {
  user: AdminSessionUser;
  children: React.ReactNode;
}

export function AdminShell({ user, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [loggingOut, startLogout] = useTransition();

  const breadcrumbs = resolveAdminBreadcrumb(pathname);

  // Auto-collapse sidebar into icon rail at tablet widths (768px - 1023px)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const tabletQuery = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const sync = () => {
      if (tabletQuery.matches) setCollapsed(true);
    };
    sync();
    tabletQuery.addEventListener('change', sync);
    return () => tabletQuery.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  function handleQuickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const destination = resolveQuickEntityJump(quickQuery);
    if (!destination) return;
    setQuickQuery('');
    router.push(destination);
  }

  function handleLogout() {
    startLogout(async () => {
      await logoutAction();
      router.replace('/login?returnTo=/admin');
      router.refresh();
    });
  }

  return (
    <div className="glass-page relative flex h-dvh w-full flex-col overflow-hidden text-foreground md:flex-row">
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Chuyển tới nội dung chính
      </a>

      {/* Mobile Header */}
      <header className="glass-navbar z-30 flex h-14 shrink-0 items-center justify-between border-b border-white/60 px-4 md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Mở menu quản trị"
            aria-expanded={mobileOpen}
            aria-controls="admin-mobile-nav"
            onClick={() => setMobileOpen(true)}
            className="size-10 shrink-0"
          >
            <Menu className="size-5" aria-hidden="true" />
          </Button>
          <Link href="/admin" className="flex min-w-0 items-center gap-2">
            <Image src="/nexedu-logo.svg" alt="NexEdu" width={26} height={26} />
            <span className="truncate text-sm font-bold tracking-tight">NexEdu Admin</span>
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden xs:inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
            <ShieldCheck className="size-3" aria-hidden="true" />
            {user.name}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loggingOut}
            onClick={handleLogout}
            className="h-9 gap-1.5 px-2.5 text-xs"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            Đăng xuất
          </Button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <FocusTrap
          focusTrapOptions={{
            escapeDeactivates: false,
            returnFocusOnDeactivate: true,
            allowOutsideClick: true,
          }}
        >
          <div
            id="admin-mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Điều hướng quản trị"
            className="fixed inset-0 z-50 flex md:hidden"
          >
            <div
              className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl">
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-border/70 px-4">
                <Link
                  href="/admin"
                  className="flex items-center gap-2"
                  onClick={() => setMobileOpen(false)}
                >
                  <Image src="/nexedu-logo.svg" alt="NexEdu" width={28} height={28} />
                  <span className="text-sm font-bold">NexEdu Admin</span>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Đóng menu quản trị"
                  onClick={() => setMobileOpen(false)}
                  className="size-9"
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </div>

              <AdminNavList pathname={pathname} onNavigate={() => setMobileOpen(false)} />

              <div className="shrink-0 space-y-2.5 border-t border-border/70 p-3">
                <div className="flex items-center gap-2.5 rounded-xl bg-muted/60 px-3 py-2">
                  <UserAvatar src={user.avatar} alt={user.name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-foreground">{user.name}</p>
                    <p className="truncate text-[11px] font-semibold text-muted-foreground">
                      Quản trị viên · {user.email}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loggingOut}
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="h-10 w-full gap-2 text-xs font-semibold"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  {loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất phiên Admin'}
                </Button>
              </div>
            </aside>
          </div>
        </FocusTrap>
      )}

      {/* Fixed Viewport Desktop / Tablet Sidebar */}
      <aside
        aria-label="Thanh điều hướng quản trị"
        className={cn(
          'glass-panel hidden shrink-0 flex-col border-r border-white/60 transition-[width] duration-200 md:flex md:h-full',
          collapsed ? 'w-[68px]' : 'w-60',
        )}
      >
        <div
          className={cn(
            'flex h-14 shrink-0 items-center border-b border-white/50 px-3',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          {!collapsed && (
            <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
              <Image src="/nexedu-logo.svg" alt="NexEdu" width={28} height={28} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-foreground">NexEdu Admin</p>
                <p className="truncate text-[11px] text-muted-foreground">Trung tâm quản trị</p>
              </div>
            </Link>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            onClick={() => setCollapsed((prev) => !prev)}
            className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        <AdminNavList pathname={pathname} collapsed={collapsed} />

        <div className="shrink-0 space-y-2 border-t border-white/50 p-2.5">
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl bg-white/65 p-2',
              collapsed && 'justify-center',
            )}
          >
            <div title={`${user.name} (${user.email})`} className="shrink-0">
              <UserAvatar src={user.avatar} alt={user.name} size="sm" />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-foreground">{user.name}</p>
                <p className="truncate text-[11px] font-medium text-muted-foreground">Quản trị viên</p>
              </div>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            disabled={loggingOut}
            onClick={handleLogout}
            title={collapsed ? 'Đăng xuất phiên Admin' : undefined}
            aria-label={collapsed ? 'Đăng xuất phiên Admin' : undefined}
            className={cn(
              'h-9 w-full rounded-xl border-white/80 bg-white/75 text-xs font-semibold text-foreground hover:bg-white',
              collapsed ? 'justify-center px-0' : 'justify-start gap-2 px-2.5',
            )}
          >
            <LogOut className="size-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span>{loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>}
          </Button>
        </div>
      </aside>

      {/* Main Workspace Column with Independent Viewport Scroll */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Desktop Top Workspace Bar (56px) */}
        <header className="glass-navbar z-20 hidden h-14 shrink-0 items-center justify-between gap-4 border-b border-white/60 px-6 md:flex">
          <nav aria-label="Đường dẫn" className="flex min-w-0 items-center gap-1.5 text-xs">
            {breadcrumbs.map((segment, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <span key={`${segment.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                  {index > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />}
                  {segment.href && !isLast ? (
                    <Link
                      href={segment.href}
                      className="truncate font-medium text-muted-foreground transition-colors hover:text-primary"
                    >
                      {segment.label}
                    </Link>
                  ) : (
                    <span
                      className={cn(
                        'truncate',
                        isLast ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground',
                      )}
                    >
                      {segment.label}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <form onSubmit={handleQuickSearch} role="search" className="relative w-72 lg:w-80">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={quickQuery}
                onChange={(event) => setQuickQuery(event.target.value)}
                placeholder="Tìm nhanh (ord:, user:, ticket:, payout:, roadmap:)"
                aria-label="Tìm nhanh đối tượng quản trị"
                className="h-8 rounded-lg border-white/80 bg-white/80 pl-8 pr-3 text-xs placeholder:text-muted-foreground/80"
              />
            </form>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              {user.name}
            </span>
          </div>
        </header>

        <PaymentDemoNotice />
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <main
            id="admin-main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1840px] px-4 py-5 sm:px-6 lg:px-8 focus:outline-none"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
