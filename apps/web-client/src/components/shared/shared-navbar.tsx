'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import Image from 'next/image';
import { PaymentDemoNotice } from './payment-demo-notice';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  Award,
  ChevronDown,
  Clapperboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Route,
  Sparkles,
  X,
  Wallet,
  Users,
  Headphones,
  Activity,
} from 'lucide-react';
import { Agent1Avatar, Agent2Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { UserAvatar } from '@/components/ui/user-avatar';
import { logoutAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { logout } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { authToast } from '@/components/ui/toast';
import { NotificationBell } from './notification-bell';
import { useHydrated } from '@/hooks/use-hydrated';
import { withReturnIntent } from '@/lib/return-intent';
import { AuthSessionLockUnavailable, withAuthSessionLock } from '@/components/auth/auth-session-restore';

const primaryNavItems: { label: string; href: string }[] = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Lộ trình', href: '/roadmaps' },
];

const creatorNavItems = [
  { label: 'Nội dung Creator', href: '/creator-paths', icon: Clapperboard },
  { label: 'Danh sách Creator', href: '/creators', icon: Users },
];

const discoveryNavItems = [
  { label: 'Lộ trình', href: '/roadmaps' },
  { label: 'Nội dung Creator', href: '/creator-paths' },
  { label: 'Creator', href: '/creators' },
];

const aiNavItems = [
  {
    label: 'NexEdu AI',
    description: 'Hỏi đáp kiến thức, ôn tập, phân tích đa nguồn & lập My Roadmap',
    href: '/ai',
    kind: 'agent1' as 'agent1' | 'agent2' | 'cvjd',
  },
  {
    label: 'Lộ trình từ CV / JD',
    description: 'Trích xuất kỹ năng từ CV/JD tạo lộ trình',
    href: '/my-roadmaps/intelligence',
    kind: 'cvjd' as 'agent1' | 'agent2' | 'cvjd',
  },
];

export function getAiNavItemsForPath(_pathname: string) {
  return aiNavItems;
}

function isAiRouteActive(pathname: string) {
  return aiNavItems.some((item) => isActive(pathname, item.href))
    || isActive(pathname, '/my-roadmaps/operator')
    || isActive(pathname, '/research');
}

function isCreatorRouteActive(pathname: string) {
  return creatorNavItems.some((item) => isActive(pathname, item.href));
}

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function roleLabel(role?: string) {
  switch ((role || '').toUpperCase()) {
    case 'ADMIN':
      return 'Quản trị viên';
    case 'CREATOR':
      return 'Creator';
    case 'STUDENT':
    case 'LEARNER':
    default:
      return 'Học viên';
  }
}

export function SharedNavbar({
  presentation = 'default',
  fullWidth = false,
}: {
  presentation?: 'default' | 'discovery';
  fullWidth?: boolean;
} = {}) {
  const isDiscovery = presentation === 'discovery';
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [creatorMenuOpen, setCreatorMenuOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const creatorMenuRef = useRef<HTMLDivElement>(null);
  const creatorMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const creatorMenuLinksRef = useRef<HTMLElement>(null);
  const mounted = useHydrated();

  // Tránh hydration mismatch bằng cách chỉ render role-aware menu sau khi component đã mount trên client.
  const showRoleAware = mounted && isAuthenticated && user;
  const returnTo = `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ''}`;
  const loginHref = withReturnIntent('/login', returnTo);
  const registerHref = withReturnIntent('/register', returnTo);

  const normalizedRole = (user?.role || '').toUpperCase();
  const isCreator = normalizedRole === 'CREATOR';
  const isLearner = normalizedRole === 'STUDENT' || normalizedRole === 'LEARNER';
  const primaryHref = normalizedRole === 'ADMIN' ? '/admin' : isCreator ? '/creator/studio' : '/dashboard';
  const primaryLabel = normalizedRole === 'ADMIN' ? 'Admin' : isCreator ? 'Creator Studio' : 'Không gian học tập';
  const PrimaryIcon = isCreator ? Clapperboard : LayoutDashboard;

  const accountLinks = useMemo(() => {
    const links = [
      { label: primaryLabel, href: primaryHref, icon: PrimaryIcon },
      { label: 'Hồ sơ & cài đặt', href: '/profile', icon: Settings },
    ];
    if (isLearner) {
      links.push({ label: 'Đăng ký trở thành Creator', href: '/contribute', icon: Clapperboard });
    }
    if (normalizedRole === 'ADMIN') {
      links.push({ label: 'Quản trị hệ thống', href: '/admin/system', icon: ShieldCheck });
    }
    return links;
  }, [PrimaryIcon, isLearner, normalizedRole, primaryHref, primaryLabel]);

  const closeMobileMenu = useCallback(() => setMobileOpen(false), []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMobileMenu();
        mobileMenuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [closeMobileMenu, mobileOpen]);

  useEffect(() => {
    if (!creatorMenuOpen) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (!creatorMenuRef.current?.contains(event.target as Node)) {
        setCreatorMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [creatorMenuOpen]);

  const handleCreatorMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setCreatorMenuOpen(false);
      creatorMenuTriggerRef.current?.focus();
      return;
    }

    if (event.target !== creatorMenuTriggerRef.current) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setCreatorMenuOpen(true);
      const focusLast = event.key === 'ArrowUp';
      window.requestAnimationFrame(() => {
        const links = creatorMenuLinksRef.current?.querySelectorAll<HTMLElement>('a');
        links?.item(focusLast ? links.length - 1 : 0)?.focus();
      });
    }
  };

  const handleLogout = async () => {
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await logoutAction();
        dispatch(logout());
        return result;
      });
      authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
        ? 'Phiên đăng nhập đã được kết thúc.'
        : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
      window.location.replace(result.serverRevoked ? '/login' : '/login?logout=local');
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const result = await logoutAction();
        dispatch(logout());
        authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
          ? 'Phiên đăng nhập đã được kết thúc.'
          : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
        window.location.replace(result.serverRevoked ? '/login' : '/login?logout=local');
        return;
      }
      authToast('error', 'Chưa thể đăng xuất an toàn', 'Đã xảy ra lỗi khi đăng xuất. Vui lòng thử lại.');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/92 backdrop-blur-md">
      <PaymentDemoNotice />
      <div
        className={cn(
          'mx-auto flex h-16 w-full items-center justify-between px-4',
          fullWidth
            ? 'max-w-none gap-4 md:px-6 lg:px-8'
            : isDiscovery
              ? 'max-w-[1400px] gap-4 sm:px-6 lg:px-10'
              : 'max-w-7xl md:px-8',
        )}
      >
        <Link href="/" className={cn('flex items-center gap-2', (isDiscovery || fullWidth) && 'shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40')} aria-label="Về trang chủ NEXEDU">
          <Image src="/nexedu-logo.svg" alt="" width={36} height={36} priority className="h-9 w-9 shrink-0" />
          <span className="text-lg font-bold tracking-tight text-slate-900">NEXEDU</span>
        </Link>

        <nav className={cn('hidden items-center text-sm font-medium text-slate-600 lg:flex', isDiscovery ? 'gap-1.5' : 'gap-1.5')} aria-label="Điều hướng chính">
          {isDiscovery ? (
            discoveryNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isActive(pathname, item.href) && 'bg-primary/[0.08] font-semibold text-primary',
                )}
                aria-current={isActive(pathname, item.href) ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))
          ) : (
            <>
              {primaryNavItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isActive(pathname, item.href) && 'bg-primary/[0.08] font-semibold text-primary',
                  )}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              ))}

              <div
                ref={creatorMenuRef}
                className="relative"
                onBlurCapture={(event) => {
                  const nextTarget = event.relatedTarget;
                  if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setCreatorMenuOpen(false);
                }}
                onKeyDown={handleCreatorMenuKeyDown}
              >
                <button
                  ref={creatorMenuTriggerRef}
                  type="button"
                  aria-expanded={creatorMenuOpen}
                  aria-controls="creator-discovery-links"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isCreatorRouteActive(pathname) ? 'bg-primary/[0.08] font-semibold text-primary' : 'text-slate-600',
                  )}
                  onClick={() => setCreatorMenuOpen((open) => !open)}
                >
                  <Clapperboard className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>Creator</span>
                  <ChevronDown className={cn('size-3.5 transition-transform', creatorMenuOpen && 'rotate-180')} aria-hidden="true" />
                </button>
                {creatorMenuOpen ? (
                  <div className="absolute left-0 top-full z-50 w-56 pt-1.5">
                    <nav
                      ref={creatorMenuLinksRef}
                      id="creator-discovery-links"
                      aria-label="Khám phá Creator"
                      className="rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-lg shadow-slate-900/5"
                    >
                      {creatorNavItems.map((item) => {
                        const active = isActive(pathname, item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setCreatorMenuOpen(false)}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                              active ? 'bg-primary/[0.08] font-semibold text-primary' : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-900',
                            )}
                          >
                            <item.icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </nav>
                  </div>
                ) : null}
              </div>
            </>
          )}

          <Popover open={aiMenuOpen} onOpenChange={setAiMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-expanded={aiMenuOpen}
                aria-haspopup="true"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isDiscovery && 'whitespace-nowrap',
                  isAiRouteActive(pathname) || aiMenuOpen
                    ? 'bg-primary/[0.08] font-semibold text-primary'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{isDiscovery ? 'NexEdu AI' : 'Trợ lý AI'}</span>
                <ChevronDown className={cn('size-3.5 transition-transform duration-150', aiMenuOpen && 'rotate-180')} aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-80 rounded-xl border border-slate-200/90 bg-white p-2 shadow-lg shadow-slate-900/5">
              {(() => {
                const items = getAiNavItemsForPath(pathname);
                return (
                  <>
                    <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 px-2.5 pb-2 pt-1">
                      <span className="text-xs font-semibold text-slate-600">
                        Không gian Trợ lý AI
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                        {items.length} công cụ
                      </span>
                    </div>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const active = isActive(pathname, item.href);
                        const isResearch = item.kind === 'agent2';
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setAiMenuOpen(false)}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'group flex items-center gap-3 rounded-lg border p-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                              active
                                ? isResearch
                                  ? 'border-info/25 bg-info/[0.08] text-info'
                                  : 'border-primary/20 bg-primary/[0.06] text-primary'
                                : 'border-transparent text-slate-800 hover:bg-slate-50',
                            )}
                          >
                            <span
                              className={cn(
                                'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                                isResearch
                                  ? 'border-info/25 bg-info/10'
                                  : 'border-primary/15 bg-primary/[0.06]',
                              )}
                            >
                              {item.kind === 'agent1' ? (
                                <Agent1Avatar className="size-5" />
                              ) : item.kind === 'agent2' ? (
                                <Agent2Avatar className="size-5" />
                              ) : (
                                <CareerRoadmapAvatar className="size-5" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-snug">
                                <span className="truncate">{item.label}</span>
                                {active && (
                                  <span
                                    className={cn('size-1.5 shrink-0 rounded-full', isResearch ? 'bg-info' : 'bg-primary')}
                                    aria-hidden="true"
                                  />
                                )}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] font-normal leading-snug text-slate-500">
                                {item.description}
                              </span>
                            </span>
                            <ArrowUpRight
                              className="size-3.5 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 group-hover:text-slate-700"
                              aria-hidden="true"
                            />
                          </Link>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </PopoverContent>
          </Popover>
        </nav>

        <div className={cn('hidden items-center lg:flex', isDiscovery || fullWidth ? 'shrink-0 gap-2' : 'gap-2.5')}>
          {showRoleAware ? (
            <>
              <Button asChild variant="ghost" size="sm" className={cn('gap-2 rounded-lg font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900', (isDiscovery || fullWidth) && 'whitespace-nowrap')}>
                <Link href={primaryHref}>
                  <PrimaryIcon className="size-4 text-primary" />
                  {primaryLabel}
                </Link>
              </Button>
              <NotificationBell />
              <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button variant="ghost" className={cn('h-9 gap-2 rounded-full pl-1.5 pr-3 hover:bg-slate-100', (isDiscovery || fullWidth) && 'whitespace-nowrap')} aria-label="Mở menu tài khoản">
                    <UserAvatar src={user.avatar} alt={user.name || 'Ảnh đại diện'} size="sm" />
                    <span className="max-w-36 truncate text-sm font-medium text-slate-800">{user.name}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72 rounded-xl border border-slate-200/90 bg-white p-2 shadow-lg shadow-slate-900/5">
                  <div className="px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                    <p className="mt-1.5 inline-flex rounded-md bg-primary/[0.08] px-2 py-0.5 text-[11px] font-medium text-primary">
                      {roleLabel(user.role)}
                    </p>
                  </div>
                  <div className="my-1 h-px bg-slate-100" />
                  <div className="space-y-0.5">
                    {accountLinks.map((item) => (
                      <Button
                        key={item.href}
                        asChild
                        variant="ghost"
                        className="h-9 w-full justify-start gap-2.5 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                      >
                        <Link href={item.href} onClick={() => setPopoverOpen(false)}>
                          <item.icon className="size-4 shrink-0 text-slate-500" />
                          {item.label}
                        </Link>
                      </Button>
                    ))}
                  </div>
                  <div className="my-1 h-px bg-slate-100" />
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 w-full justify-start gap-2.5 rounded-lg px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                    onClick={async () => {
                      setPopoverOpen(false);
                      await handleLogout();
                    }}
                  >
                    <LogOut className="size-4 shrink-0" />
                    Đăng xuất
                  </Button>
                </PopoverContent>
              </Popover>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className={cn('font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900', isDiscovery && 'whitespace-nowrap')}>
                <Link href={loginHref}>Đăng nhập</Link>
              </Button>
              <Button asChild size="sm" className={cn('rounded-lg px-4 font-semibold', isDiscovery && 'whitespace-nowrap')}>
                <Link href={registerHref}>Đăng ký</Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          {mounted && isAuthenticated ? <NotificationBell /> : null}
          <Button
            ref={mobileMenuButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-controls="mobile-navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-slate-200 bg-white px-4 py-4 shadow-lg lg:hidden">
          <nav id="mobile-navigation" aria-label="Điều hướng chính trên thiết bị nhỏ" className="flex flex-col gap-1">
            {primaryNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobileMenu}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600',
                  isDiscovery && 'min-h-11',
                  isActive(pathname, item.href) && 'bg-primary/[0.08] font-semibold text-primary',
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-1 border-t border-slate-100 pt-2">
              <p className="inline-flex items-center gap-2 px-3 pb-1 text-xs font-semibold text-slate-500">
                <Clapperboard className="size-4 shrink-0 text-primary" aria-hidden="true" />
                Creator
              </p>
              {creatorNavItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobileMenu}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'inline-flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700',
                    isDiscovery && 'min-h-11',
                    isActive(pathname, item.href) && 'bg-primary/[0.08] font-semibold text-primary',
                  )}
                >
                  <item.icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="mt-1 border-t border-slate-100 pt-2.5">
              <p className="px-3 pb-1.5 text-xs font-semibold text-slate-500">Không gian Trợ lý AI</p>
              <div className="space-y-1">
                {getAiNavItemsForPath(pathname).map((item) => {
                  const active = isActive(pathname, item.href);
                  const isResearch = item.kind === 'agent2';
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMobileMenu}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-sm font-semibold transition-colors',
                        active
                          ? isResearch
                            ? 'border-info/25 bg-info/[0.08] text-info'
                            : 'border-primary/25 bg-primary/[0.08] text-primary'
                          : 'border-transparent text-foreground/90 hover:bg-muted/50',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-xl border',
                          isResearch ? 'border-info/25 bg-info/10' : 'border-primary/20 bg-primary/10',
                        )}
                      >
                        {item.kind === 'agent1' ? (
                          <Agent1Avatar className="size-4.5" />
                        ) : item.kind === 'agent2' ? (
                          <Agent2Avatar className="size-4.5" />
                        ) : (
                          <CareerRoadmapAvatar className="size-4.5" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold">{item.label}</span>
                        <span className="block truncate text-[11px] font-normal text-muted-foreground">{item.description}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </nav>
          <div className="mt-4 grid gap-2">
            {showRoleAware ? (
              <>
                <div className="flex items-center gap-3 rounded-2xl border border-white/60 bg-white/60 p-3 shadow-xs">
                  <UserAvatar src={user.avatar} alt={user.name || 'Ảnh đại diện'} size="md" className="size-10" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    <p className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {roleLabel(user.role)}
                    </p>
                  </div>
                </div>
                <div className="my-1 h-px bg-border/40" />
                {accountLinks.map((item) => (
                  <Button key={item.href} asChild variant="outline" className="w-full justify-start gap-2.5 rounded-xl bg-white/70 font-semibold hover:bg-white hover:text-primary transition-colors">
                    <Link href={item.href} onClick={closeMobileMenu}>
                      <item.icon className="size-4 shrink-0" />
                      {item.label}
                    </Link>
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full gap-2 rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700 font-semibold transition-colors"
                  onClick={async () => {
                    closeMobileMenu();
                    await handleLogout();
                  }}
                >
                  <LogOut className="size-4" />
                  Đăng xuất
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="outline" className="w-full rounded-xl bg-white/70">
                  <Link href={loginHref} onClick={closeMobileMenu}>Đăng nhập</Link>
                </Button>
                <Button asChild className="w-full rounded-xl">
                  <Link href={registerHref} onClick={closeMobileMenu}>Đăng ký</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
