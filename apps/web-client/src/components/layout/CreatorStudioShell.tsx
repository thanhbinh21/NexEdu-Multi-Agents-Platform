'use client';

import { useEffect, useId, useRef, useState, useTransition, type ComponentType } from 'react';
import Image from 'next/image';
import { PaymentDemoNotice } from '@/components/shared/payment-demo-notice';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FocusTrap } from 'focus-trap-react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ChevronRight,
  Compass,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  Settings,
  UserCircle,
  X,
} from 'lucide-react';
import { logoutAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { NotificationBell } from '@/components/shared/notification-bell';
import { isCreatorStudioNavItemActive, resolveCreatorBreadcrumb } from '@/lib/creator/studio-navigation';
import { CreatorWorkBadge, CreatorWorkProvider } from '@/components/creator-content/creator-work-provider';
import { scheduleTask } from '@/lib/schedule-task';
import { withReturnIntent } from '@/lib/return-intent';

interface CreatorStudioUser {
  name?: string | null;
  avatar?: string | null;
}

interface NavLink {
  label: string;
  description: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  links: NavLink[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Tổng quan',
    links: [
      { label: 'Bảng điều khiển', description: 'Tổng quan Creator Studio', href: '/creator/studio', icon: LayoutDashboard },
      { label: 'Việc cần xử lý', description: 'Công việc đang chờ bạn xử lý', href: '/creator/studio/work', icon: ClipboardCheck },
    ],
  },
  {
    title: 'Nội dung Creator',
    links: [
      { label: 'Nội dung của tôi', description: 'Soạn bài học dùng lại trong khóa học', href: '/creator/studio/contents', icon: BookOpen },
      { label: 'Lộ trình Creator', description: 'Quản lý lộ trình và sắp xếp Content', href: '/creator/studio/learning-paths', icon: Compass },
    ],
  },
  {
    title: 'Học viên & hỗ trợ',
    links: [
      { label: 'Hỏi & Đáp (Q&A)', description: 'Giải đáp thắc mắc học viên', href: '/creator/studio/qa', icon: MessageSquare },
      { label: 'Học viên', description: 'Theo dõi học viên theo lộ trình', href: '/creator/studio/learners', icon: BarChart3 },
      { label: 'Bài thực hành cần chấm', description: 'Kiểm tra bài nộp và gửi nhận xét cho học viên', href: '/creator/studio/reviews', icon: ClipboardCheck },
      { label: 'Hỗ trợ', description: 'Trao đổi riêng với Admin', href: '/creator/studio/support', icon: Headphones },
    ],
  },
  {
    title: 'Thu nhập',
    links: [
      { label: 'Phân tích', description: 'Doanh thu và đơn hàng', href: '/creator/studio/analytics', icon: BarChart3 },
      { label: 'Đơn hàng', description: 'Trạng thái bán hàng theo khóa học', href: '/creator/studio/orders', icon: ShoppingBag },
      { label: 'Nhận tiền', description: 'Số dư, ngân hàng, rút tiền', href: '/creator/studio/settings', icon: Settings },
    ],
  },
  {
    title: 'Hồ sơ Creator',
    links: [
      { label: 'Hồ sơ công khai', description: 'Tên, bio, avatar, liên kết', href: '/creator/studio/profile', icon: UserCircle },
    ],
  },
];

function CreatorNav({
  pathname,
  collapsed = false,
  onNavigate,
}: {
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const groupIdPrefix = useId();
  return (
    <nav
      aria-label="Điều hướng Creator Studio"
      className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 py-3 [scrollbar-width:thin] [scrollbar-color:hsl(var(--muted-foreground)/0.3)_transparent]"
    >
      {NAV_GROUPS.map((group, groupIndex) => (
        <section key={group.title} aria-labelledby={collapsed ? undefined : `${groupIdPrefix}-group-${groupIndex}`} className="space-y-1">
          {!collapsed && (
            <p id={`${groupIdPrefix}-group-${groupIndex}`} className="px-2.5 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/85">
              {group.title}
            </p>
          )}
          <ul className="space-y-0.5">
            {group.links.map((item) => {
              const Icon = item.icon;
              const active = isCreatorStudioNavItemActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : item.description}
                    className={`group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      collapsed ? 'justify-center px-0' : ''
                    } ${active ? 'bg-primary text-primary-foreground shadow-xs' : 'text-foreground/80 hover:bg-primary/10 hover:text-primary'}`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {item.href === '/creator/studio/work' && !collapsed && <CreatorWorkBadge />}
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

function CreatorBreadcrumbs({ pathname }: { pathname: string }) {
  const breadcrumbs = resolveCreatorBreadcrumb(pathname);

  return (
    <nav aria-label="Đường dẫn Creator Studio" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs sm:gap-2">
        {breadcrumbs.map((segment, index) => {
          const isLast = index === breadcrumbs.length - 1;
          return (
            <li key={`${segment.label}-${index}`} className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              {index > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />}
              {segment.href && !isLast ? (
                <Link href={segment.href} className="truncate font-medium text-muted-foreground transition-colors hover:text-primary">
                  {segment.label}
                </Link>
              ) : (
                <span aria-current={isLast ? 'page' : undefined} className={`truncate ${isLast ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}>
                  {segment.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function CreatorStudioShellContent({ user, children }: { user: CreatorStudioUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [loggingOut, startLogout] = useTransition();
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const displayName = user.name?.trim() || 'Creator';

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 768px)');
    const tabletQuery = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const syncViewport = () => {
      setIsDesktop(desktopQuery.matches);
      if (desktopQuery.matches) setMobileOpen(false);
      if (tabletQuery.matches) setCollapsed(true);
    };
    syncViewport();
    desktopQuery.addEventListener('change', syncViewport);
    tabletQuery.addEventListener('change', syncViewport);
    return () => {
      desktopQuery.removeEventListener('change', syncViewport);
      tabletQuery.removeEventListener('change', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (mobileOpen && !isDesktop) {
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') setMobileOpen(false);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isDesktop, mobileOpen]);

  useEffect(() => {
    return scheduleTask(() => setMobileOpen(false));
  }, [pathname]);

  function handleLogout() {
    startLogout(async () => {
      await logoutAction();
      router.replace(withReturnIntent('/login', pathname || '/creator/studio'));
      router.refresh();
    });
  }

  const profileHref = '/profile';
  const profileActive = pathname === profileHref || pathname.startsWith(`${profileHref}/`);

  return (
    <div className="glass-page relative flex h-dvh w-full flex-col overflow-hidden text-foreground md:flex-row">
      <a
        href="#creator-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Chuyển tới nội dung chính
      </a>

      <aside
        aria-label="Thanh điều hướng Creator Studio"
        className={`glass-panel hidden shrink-0 flex-col border-r border-white/60 transition-[width] duration-200 md:flex md:h-full ${collapsed ? 'w-16' : 'w-64'}`}
      >
        <div className={`flex h-14 shrink-0 items-center border-b border-white/50 px-3 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && (
            <Link href="/creator/studio" className="flex min-w-0 items-center gap-2.5">
              <Image src="/nexedu-logo.svg" alt="NexEdu" width={28} height={28} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-foreground">NexEdu Creator</p>
                <p className="truncate text-[11px] text-muted-foreground">Creator Studio</p>
              </div>
            </Link>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            id="creator-desktop-nav-toggle"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            onClick={() => setCollapsed((previous) => !previous)}
            className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
          >
            {collapsed ? <PanelLeftOpen className="size-4" aria-hidden="true" /> : <PanelLeftClose className="size-4" aria-hidden="true" />}
          </Button>
        </div>

        <CreatorNav pathname={pathname} collapsed={collapsed} />

        <div className="shrink-0 space-y-2 border-t border-white/50 p-2.5">
          <Link
            href={profileHref}
            aria-label={`Hồ sơ & cài đặt ${displayName}`}
            title={collapsed ? `Hồ sơ & cài đặt ${displayName}` : undefined}
            className={`flex items-center gap-2.5 rounded-xl border p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              collapsed ? 'justify-center p-1' : ''
            } ${profileActive ? 'border-primary/30 bg-primary/10 text-primary shadow-xs' : 'border-white/50 bg-white/45 hover:bg-white/75'}`}
          >
            <UserAvatar src={user.avatar} alt={displayName} size="sm" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-foreground">{displayName}</p>
                <p className="truncate text-[11px] font-semibold text-muted-foreground">Creator · Cài đặt</p>
              </div>
            )}
          </Link>
          <Button
            type="button"
            variant="ghost"
            disabled={loggingOut}
            onClick={handleLogout}
            title={collapsed ? 'Đăng xuất' : undefined}
            aria-label={collapsed ? 'Đăng xuất' : undefined}
            className={`h-9 w-full rounded-xl text-xs font-semibold text-foreground hover:bg-white/70 ${collapsed ? 'justify-center px-0' : 'justify-start gap-2 px-2.5'}`}
          >
            <LogOut className="size-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span>{loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>}
          </Button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="glass-navbar z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/60 px-3 md:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-4">
            <Button
              ref={mobileMenuButtonRef}
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Mở menu Creator Studio"
              aria-expanded={mobileOpen}
              aria-controls="creator-mobile-nav"
              onClick={() => setMobileOpen(true)}
              className="size-10 shrink-0 md:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </Button>
            <CreatorBreadcrumbs pathname={pathname} />
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2.5">
            <NotificationBell />
            <div className="flex min-w-0 max-w-28 items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-2 py-1 sm:max-w-48 sm:px-2.5">
              <UserAvatar src={user.avatar} alt="" size="xs" />
              <span className="truncate text-[11px] font-semibold text-primary sm:text-xs">{displayName}</span>
            </div>
          </div>
        </header>

        <PaymentDemoNotice />
        {mobileOpen && !isDesktop && (
          <FocusTrap
            focusTrapOptions={{
              initialFocus: '#creator-mobile-nav-close',
              fallbackFocus: () => mobileMenuButtonRef.current ?? document.body,
              escapeDeactivates: false,
              returnFocusOnDeactivate: true,
              setReturnFocus: () => (window.matchMedia('(min-width: 768px)').matches
                ? document.getElementById('creator-desktop-nav-toggle')
                : mobileMenuButtonRef.current) ?? false,
              allowOutsideClick: (event) => event.target instanceof Element && event.target.closest('[data-creator-sidebar-backdrop]') !== null,
            }}
          >
            <div className="fixed inset-0 z-50 flex md:hidden">
              <button
                type="button"
                data-creator-sidebar-backdrop
                tabIndex={-1}
                aria-label="Đóng menu Creator Studio"
                onClick={() => setMobileOpen(false)}
                className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px]"
              />
              <aside
                id="creator-mobile-nav"
                role="dialog"
                aria-modal="true"
                aria-label="Điều hướng Creator Studio"
                className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl"
              >
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-border/70 px-4">
                  <Link href="/creator/studio" onClick={() => setMobileOpen(false)} className="flex items-center gap-2">
                    <Image src="/nexedu-logo.svg" alt="NexEdu" width={28} height={28} />
                    <span className="text-sm font-bold">Creator Studio</span>
                  </Link>
                  <Button id="creator-mobile-nav-close" type="button" variant="ghost" size="icon" aria-label="Đóng menu Creator Studio" onClick={() => setMobileOpen(false)} className="size-9">
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <CreatorNav pathname={pathname} onNavigate={() => setMobileOpen(false)} />
                <div className="shrink-0 space-y-2 border-t border-border/70 p-3">
                  <Link href={profileHref} onClick={() => setMobileOpen(false)} className="flex min-w-0 items-center gap-2.5 rounded-xl bg-muted/60 px-3 py-2">
                    <UserAvatar src={user.avatar} alt={displayName} size="sm" />
                    <span className="min-w-0 truncate text-xs font-bold text-foreground">{displayName}</span>
                  </Link>
                  <Button type="button" variant="ghost" disabled={loggingOut} onClick={handleLogout} className="h-10 w-full gap-2 text-xs font-semibold">
                    <LogOut className="size-3.5" aria-hidden="true" />
                    {loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
                  </Button>
                </div>
              </aside>
            </div>
          </FocusTrap>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
          <main id="creator-main-content" tabIndex={-1} className="mx-auto w-full max-w-[1840px] px-4 py-5 sm:px-6 lg:px-8 focus:outline-none">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

export function CreatorStudioShell(props: { user: CreatorStudioUser; children: React.ReactNode }) {
  return <CreatorWorkProvider><CreatorStudioShellContent {...props} /></CreatorWorkProvider>;
}
