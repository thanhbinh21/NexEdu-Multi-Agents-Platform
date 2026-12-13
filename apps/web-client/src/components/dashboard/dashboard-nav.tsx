'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { FocusTrap } from 'focus-trap-react';
import {
  GraduationCap,
  Award,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Route,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/app/actions/auth';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { logout } from '@/lib/redux/authSlice';
import { authToast } from '@/components/ui/toast';
import { AuthSessionLockUnavailable, withAuthSessionLock } from '@/components/auth/auth-session-restore';

type TabId =
  | 'overview'
  | 'my-roadmaps'
  | 'my-courses'
  | 'certificates'
  | 'qa'
  | 'orders'
  | 'support';

interface NavItem {
  id: TabId;
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  group: 'study' | 'account';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Tổng quan', href: '/dashboard', icon: LayoutDashboard, group: 'study' },
  { id: 'my-roadmaps', label: 'Lộ trình của tôi', href: '/my-roadmaps', icon: Route, group: 'study' },
  { id: 'my-courses', label: 'Khóa học của tôi', href: '/dashboard/courses', icon: GraduationCap, group: 'study' },
  { id: 'certificates', label: 'Chứng chỉ của tôi', href: '/dashboard/certificates', icon: Award, group: 'study' },
  { id: 'qa', label: 'Hỏi đáp bài học', href: '/dashboard/qa', icon: MessageCircle, group: 'study' },
  { id: 'orders', label: 'Đơn hàng', href: '/dashboard/orders', icon: Wallet, group: 'account' },
  { id: 'support', label: 'Hỗ trợ nền tảng', href: '/dashboard/support', icon: Headphones, group: 'account' },
];

const NAV_GROUPS: Array<{ key: NavItem['group']; label: string }> = [
  { key: 'study', label: 'Học tập' },
  { key: 'account', label: 'Quản lý' },
];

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

function isActivePath(pathname: string, href: string) {
  if (href === '/dashboard') {
    return pathname === '/dashboard' || pathname === '/dashboard/overview';
  }
  if (href === '/my-roadmaps') {
    if (pathname.startsWith('/my-roadmaps/operator')) return false;
    return pathname === '/dashboard/my-roadmaps' || pathname.startsWith('/dashboard/my-roadmaps/') || pathname === '/my-roadmaps' || pathname.startsWith('/my-roadmaps/');
  }
  if (href === '/dashboard/qa') {
    return pathname === '/dashboard/qa' || pathname.startsWith('/dashboard/qa/') || pathname.startsWith('/qa/');
  }
  if (href === '/dashboard/courses') return pathname === href || pathname === '/dashboard/creator-paths';
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface DashboardNavProps {
  activeTab?: TabId;
}

export function DashboardNav({ activeTab }: DashboardNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigationRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await logoutAction();
        dispatch(logout());
        return result;
      });
      authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
        ? 'Phiên đăng nhập đã được kết thúc.'
        : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
      setMobileOpen(false);
      router.push('/login');
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const result = await logoutAction();
        dispatch(logout());
        authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
          ? 'Phiên đăng nhập đã được kết thúc.'
          : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
        setMobileOpen(false);
        router.push('/login');
        return;
      }
      authToast('error', 'Chưa thể đăng xuất an toàn', 'Đã xảy ra lỗi khi đăng xuất. Vui lòng thử lại.');
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <>
      <div className="fixed left-4 top-[72px] z-30 md:hidden">
        <Button
          variant="outline"
          size="sm"
          className="gap-2 rounded-lg border-slate-200 bg-white font-semibold shadow-sm"
          onClick={() => setMobileOpen(true)}
          aria-label="Mở menu không gian học tập"
          aria-expanded={mobileOpen}
          aria-controls="dashboard-navigation"
        >
          <Menu className="size-4" />
          Menu học tập
        </Button>
      </div>

      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Đóng menu không gian học tập"
          tabIndex={-1}
        />
      )}

      <FocusTrap
        active={mobileOpen}
        focusTrapOptions={{
          initialFocus: '#dashboard-navigation-close',
          fallbackFocus: () => navigationRef.current ?? document.body,
          escapeDeactivates: false,
          clickOutsideDeactivates: false,
          returnFocusOnDeactivate: true,
        }}
      >
      <aside
        id="dashboard-navigation"
        ref={navigationRef}
        tabIndex={-1}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-labelledby="dashboard-navigation-title"
        aria-label={mobileOpen ? undefined : 'Điều hướng không gian học tập'}
        className={`glass-shell-panel fixed left-0 top-0 z-50 h-dvh w-60 shrink-0 border-r border-slate-200/85 bg-white transition-transform duration-200 md:sticky md:top-16 md:z-20 md:h-[calc(100vh-4rem)] md:translate-x-0 xl:w-[248px] ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible'
        }`}
      >
        <div className="flex h-full flex-col px-3 py-4">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-200/80 px-2 pb-3">
            <div>
              <h2 id="dashboard-navigation-title" className="text-sm font-semibold text-slate-900">
                Không gian học tập
              </h2>
              <p className="text-xs text-slate-500">Lộ trình &amp; tài khoản</p>
            </div>
            <Button
              id="dashboard-navigation-close"
              ref={closeButtonRef}
              type="button"
              variant="ghost"
              size="icon"
              className="-mr-1 md:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Đóng menu không gian học tập"
            >
              <X className="size-4" />
            </Button>
          </div>

          <nav
            className="flex-1 space-y-5 overflow-y-auto overscroll-contain py-1 pr-0.5 [scrollbar-color:hsl(var(--muted-foreground)/0.25)_transparent] [scrollbar-width:thin]"
            aria-label="Điều hướng không gian học tập"
          >
            {NAV_GROUPS.map((group) => (
              <div key={group.key} className="space-y-1">
                <p className="px-3 pb-1 text-xs font-medium text-slate-400">
                  {group.label}
                </p>
                {NAV_ITEMS.filter((item) => item.group === group.key).map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id || isActivePath(pathname, item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 ${
                        isActive
                          ? 'bg-primary/[0.08] font-semibold text-primary before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-r-full before:bg-primary'
                          : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`size-4 shrink-0 ${isActive ? 'text-primary' : 'text-slate-400'}`} aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          {user && (
            <div className="mt-3 flex items-center gap-1.5 border-t border-slate-200/80 pt-3">
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                aria-label={`Hồ sơ & cài đặt ${user.name ?? ''}`}
                className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  pathname === '/profile' || pathname.startsWith('/profile/')
                    ? 'border-primary/25 bg-primary/[0.07] text-primary'
                    : 'border-slate-200/80 bg-slate-50/70 hover:bg-slate-100/80'
                }`}
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  {user.name?.charAt(0) || 'U'}
                </div>
                <div className="min-w-0 overflow-hidden">
                  <p className="truncate text-xs font-semibold text-slate-900">{user.name}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {roleLabel(user.role)} · Cài đặt
                  </p>
                </div>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0 rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </aside>
      </FocusTrap>
    </>
  );
}
