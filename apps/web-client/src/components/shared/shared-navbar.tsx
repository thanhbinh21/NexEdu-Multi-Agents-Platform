'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  Award,
  ChevronDown,
  Clapperboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Route,
  X,
  Wallet,
} from 'lucide-react';
import { logoutAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { logout } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { NotificationBell } from './notification-bell';
import { useHydrated } from '@/hooks/use-hydrated';
import { withReturnIntent } from '@/lib/return-intent';

const primaryNavItems = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Lộ trình', href: '/roadmaps' },
];

const secondaryNavItems = [
  { label: 'Trung tâm hỗ trợ', href: '/support' },
  { label: 'Giới thiệu NexEdu', href: '/about' },
];

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function roleLabel(role?: string) {
  switch ((role || '').toUpperCase()) {
    case 'ADMIN':
      return 'Quản trị viên';
    case 'INSTRUCTOR':
    case 'CREATOR':
      return 'Creator';
    case 'STUDENT':
    case 'LEARNER':
    default:
      return 'Học viên';
  }
}

export function SharedNavbar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mounted = useHydrated();

  // Tránh hydration mismatch bằng cách chỉ render role-aware menu sau khi component đã mount trên client.
  const showRoleAware = mounted && isAuthenticated && user;
  const returnTo = `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ''}`;
  const searchHref = '/roadmaps#roadmap-search';
  const loginHref = withReturnIntent('/login', returnTo);
  const registerHref = withReturnIntent('/register', returnTo);

  const normalizedRole = (user?.role || '').toUpperCase();
  const isCreator = normalizedRole === 'INSTRUCTOR' || normalizedRole === 'CREATOR';
  const isLearner = normalizedRole === 'STUDENT' || normalizedRole === 'LEARNER';
  const primaryHref = normalizedRole === 'ADMIN' ? '/admin' : isCreator ? '/studio' : '/dashboard';
  const primaryLabel = normalizedRole === 'ADMIN' ? 'Admin' : isCreator ? 'Creator Studio' : 'Tổng quan học tập';
  const PrimaryIcon = isCreator ? Clapperboard : LayoutDashboard;

  const accountLinks = useMemo(() => {
    const links = [
      { label: primaryLabel, href: primaryHref, icon: PrimaryIcon },
      { label: 'Lộ trình của tôi', href: '/my-roadmaps', icon: Route },
      { label: 'Hồ sơ & cài đặt', href: '/settings', icon: Settings },
    ];
    if (isLearner) {
      links.splice(1, 0, { label: 'Khóa học của tôi', href: '/dashboard/courses', icon: BookOpen });
      links.splice(3, 0,
        { label: 'Chứng chỉ', href: '/dashboard/certificates', icon: Award },
        { label: 'Lịch sử đơn hàng', href: '/dashboard/orders', icon: Wallet },
      );
      links.push({ label: 'Đăng ký trở thành Creator', href: '/creator/apply', icon: Clapperboard });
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

  const handleLogout = async () => {
    await logoutAction();
    dispatch(logout());
    router.push('/login');
  };

  return (
    <header className="glass-navbar sticky top-0 z-40 shadow-sm">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3 md:px-8">
        <Link href="/" className="flex items-center gap-2" aria-label="Về trang chủ NEXEDU">
          <Image src="/nexedu-logo.svg" alt="" width={40} height={40} priority className="h-10 w-10 shrink-0" />
          <span className="text-xl font-black tracking-tight text-foreground">NEXEDU</span>
        </Link>

        <nav className="hidden items-center gap-2 text-sm font-semibold text-muted-foreground lg:flex" aria-label="Điều hướng chính">
          {primaryNavItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-lg px-3 py-1.5 transition-all hover:bg-white/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                isActive(pathname, item.href) && 'bg-primary/10 text-primary font-bold shadow-xs',
              )}
              aria-current={isActive(pathname, item.href) ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
          <Button asChild variant="ghost" size="icon" aria-label="Tìm kiếm nội dung">
            <Link href={searchHref}>
              <Search aria-hidden="true" />
            </Link>
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" className={cn('gap-1.5', secondaryNavItems.some((item) => isActive(pathname, item.href)) && 'text-primary')}>
                Thêm
                <ChevronDown aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 rounded-xl p-2">
              <div className="flex flex-col gap-1">
                {secondaryNavItems.map((item) => (
                  <Button key={item.href} asChild variant="ghost" className="justify-start font-medium">
                    <Link href={item.href} aria-current={isActive(pathname, item.href) ? 'page' : undefined}>
                      {item.label}
                    </Link>
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {showRoleAware ? (
            <>
              <Button asChild variant="ghost" className="gap-2 rounded-xl font-semibold hover:bg-primary/10">
                <Link href={primaryHref}>
                  <PrimaryIcon className="size-4" />
                  {primaryLabel}
                </Link>
              </Button>
              <NotificationBell />
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" className="h-10 gap-2 rounded-full pl-2 pr-3 hover:bg-white/70" aria-label="Mở menu tài khoản">
                    {user.avatar ? (
                      <span className="relative size-8 overflow-hidden rounded-full border border-primary/20 bg-primary/10">
                        <Image src={user.avatar} alt={user.name || 'Ảnh đại diện'} width={32} height={32} unoptimized className="size-full object-cover" />
                      </span>
                    ) : (
                      <span className="flex size-8 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-xs font-bold text-primary">
                        {user.name?.charAt(0) || 'U'}
                      </span>
                    )}
                    <span className="max-w-36 truncate text-sm font-semibold">{user.name}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72 rounded-xl p-2">
                  <div className="px-2 py-2">
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    <p className="mt-2 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                      {roleLabel(user.role)}
                    </p>
                  </div>
                  <div className="my-1 h-px bg-border/70" />
                  <div className="space-y-1">
                    {accountLinks.map((item) => (
                      <Button key={item.href} asChild variant="ghost" className="h-9 w-full justify-start gap-2 rounded-lg px-2 font-medium">
                        <Link href={item.href}>
                          <item.icon className="size-4" />
                          {item.label}
                        </Link>
                      </Button>
                    ))}
                  </div>
                  <div className="my-1 h-px bg-border/70" />
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 w-full justify-start gap-2 rounded-lg px-2 font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={handleLogout}
                  >
                    <LogOut className="size-4" />
                    Đăng xuất
                  </Button>
                </PopoverContent>
              </Popover>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" className="font-semibold">
                <Link href={loginHref}>Đăng nhập</Link>
              </Button>
              <Button asChild className="font-semibold shadow-md shadow-primary/20">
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
        <div className="glass-panel border-t border-white/50 px-4 py-4 lg:hidden">
          <nav id="mobile-navigation" aria-label="Điều hướng chính trên thiết bị nhỏ" className="flex flex-col gap-1">
            {primaryNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobileMenu}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground',
                  isActive(pathname, item.href) && 'bg-primary/10 text-primary',
                )}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href={searchHref}
              onClick={closeMobileMenu}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              aria-current={isActive(pathname, '/search') ? 'page' : undefined}
            >
              <Search aria-hidden="true" className="size-4" />
              Tìm kiếm nội dung
            </Link>
            <details className="group rounded-lg">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                Thêm
                <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <div className="ml-3 flex flex-col gap-1 border-l border-border/70 pl-2">
                {secondaryNavItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMobileMenu}
                    className={cn(
                      'rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                      isActive(pathname, item.href) && 'bg-primary/10 text-primary',
                    )}
                    aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </details>
          </nav>
          <div className="mt-4 grid gap-2">
            {showRoleAware ? (
              <>
                {accountLinks.map((item) => (
                  <Button key={item.href} asChild variant="outline" className="w-full justify-start gap-2 rounded-xl bg-white/70 font-semibold">
                    <Link href={item.href} onClick={closeMobileMenu}>
                      <item.icon className="size-4" />
                      {item.label}
                    </Link>
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full gap-2 text-red-600"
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
