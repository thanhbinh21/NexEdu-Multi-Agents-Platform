'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { FocusTrap } from 'focus-trap-react';
import {
  Activity,
  ArrowLeft,
  Award,
  Compass,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Route,
  Sparkles,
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
  | 'roadmaps'
  | 'my-roadmaps'
  | 'ai-operator'
  | 'activity'
  | 'my-creator-paths'
  | 'certificates'
  | 'qa'
  | 'orders'
  | 'support';

interface NavItem {
  id: TabId;
  label: string;
  description: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Tổng quan',
    items: [
      { id: 'overview', label: 'Tổng quan học tập', description: 'Bước tiếp theo và việc học gần đây', href: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Học tập',
    items: [
      { id: 'roadmaps', label: 'Khám phá lộ trình', description: 'Sơ đồ tri thức & kỹ năng', href: '/roadmaps', icon: Compass },
      { id: 'my-roadmaps', label: 'Lộ trình của tôi', description: 'Học và ôn tập lộ trình đã lưu', href: '/my-roadmaps', icon: Route },
      { id: 'ai-operator', label: 'Trợ lý AI', description: 'Tạo lộ trình học theo mục tiêu', href: '/my-roadmaps/operator', icon: Sparkles },
    ],
  },
  {
    title: 'Lịch sử & tài khoản',
    items: [
      { id: 'my-creator-paths', label: 'Lộ trình Creator đã mở khóa', description: 'Tiếp tục các bài học và video trong lộ trình', href: '/dashboard/creator-paths', icon: GraduationCap },
      { id: 'activity', label: 'Tiến trình & hoạt động', description: 'Tự luyện, đánh giá và lịch sử học', href: '/dashboard/activity', icon: Activity },
      { id: 'certificates', label: 'Chứng chỉ', description: 'Chứng chỉ đã nhận', href: '/dashboard/certificates', icon: Award },
      { id: 'qa', label: 'Hỏi đáp', description: 'Theo dõi câu hỏi và trả lời', href: '/dashboard/qa', icon: MessageCircle },
      { id: 'orders', label: 'Lịch sử đơn hàng', description: 'Đơn hàng và quyền học', href: '/dashboard/orders', icon: Wallet },
      { id: 'support', label: 'Hỗ trợ', description: 'Ticket với admin', href: '/dashboard/support', icon: Headphones },
    ],
  },
];

function isActivePath(pathname: string, href: string) {
  if (href === '/dashboard') {
    return pathname === '/dashboard' || pathname === '/dashboard/overview';
  }
  if (href === '/roadmaps') {
    return pathname === '/dashboard/roadmaps' || pathname.startsWith('/dashboard/roadmaps/') || pathname === '/roadmaps' || pathname.startsWith('/roadmaps/');
  }
  if (href === '/my-roadmaps/operator') {
    return pathname === '/my-roadmaps/operator' || pathname.startsWith('/my-roadmaps/operator/');
  }
  if (href === '/my-roadmaps') {
    if (pathname.startsWith('/my-roadmaps/operator')) return false;
    return pathname === '/dashboard/my-roadmaps' || pathname.startsWith('/dashboard/my-roadmaps/') || pathname === '/my-roadmaps' || pathname.startsWith('/my-roadmaps/');
  }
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
      <div className="glass-navbar fixed top-0 z-40 flex w-full items-center justify-between px-4 py-3 md:hidden">
        <Link href="/dashboard" className="text-sm font-bold text-foreground">NEXEDU Dashboard</Link>
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Mở menu dashboard" aria-expanded={mobileOpen} aria-controls="dashboard-navigation">
          <Menu className="size-5" />
        </Button>
      </div>

      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Đóng menu dashboard"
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
        aria-label={mobileOpen ? undefined : 'Điều hướng dashboard học viên'}
        className={`glass-panel glass-shell-panel fixed left-0 top-0 z-40 h-dvh w-[19rem] border-r border-white/50 transition-transform duration-200 md:sticky md:h-screen md:translate-x-0 ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible'
        }`}
      >
        <div className="flex h-full flex-col overflow-y-auto overscroll-contain p-5 pt-20 [scrollbar-width:thin] md:pt-6">
          <div className="mb-6">
            <div className="flex items-start justify-between gap-3">
              <h2 id="dashboard-navigation-title" className="text-base font-bold text-foreground">Dashboard học viên</h2>
              <Button id="dashboard-navigation-close" ref={closeButtonRef} type="button" variant="ghost" size="icon" className="-mr-2 -mt-2 md:hidden" onClick={() => setMobileOpen(false)} aria-label="Đóng menu dashboard">
                <X className="size-5" />
              </Button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Theo dõi học tập, đơn hàng và hỗ trợ trong một nơi.</p>
          </div>

          <nav className="space-y-4" aria-label="Điều hướng dashboard">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-2 px-1 text-overline text-muted-foreground/80">{group.title}</p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id || isActivePath(pathname, item.href);
                    return (
                      <Link key={item.id} href={item.href} onClick={() => setMobileOpen(false)} aria-current={isActive ? 'page' : undefined}>
                        <div
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 ${
                            isActive
                              ? 'border-primary/20 bg-primary/10 text-primary shadow-xs'
                              : 'border-transparent bg-transparent text-muted-foreground hover:border-white/40 hover:bg-white/40 hover:text-foreground'
                          }`}
                        >
                          <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${isActive ? 'bg-primary/15' : 'bg-black/5'}`}>
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold">{item.label}</span>
                            <span className="mt-0.5 block text-[11px] font-normal leading-tight text-muted-foreground">{item.description}</span>
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="mt-auto space-y-3 border-t border-white/30 pt-4">
            <Button asChild variant="outline" className="w-full justify-start gap-2 text-sm font-semibold rounded-xl bg-white/40 hover:bg-white/70">
              <Link href="/">
                <ArrowLeft className="size-4" /> Về trang chủ
              </Link>
            </Button>
            {user && (
              <div className="flex items-center gap-2">
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  aria-label={`Cài đặt tài khoản ${user.name ?? ''}`}
                  className={`flex flex-1 min-w-0 items-center gap-3 rounded-xl border p-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    pathname === '/profile' || pathname.startsWith('/profile/')
                      ? 'border-primary/30 bg-primary/10 text-primary shadow-xs'
                      : 'border-white/50 bg-white/40 hover:bg-white/70'
                  }`}
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                    {user.name?.charAt(0) || 'U'}
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <p className="truncate text-xs font-bold text-foreground">{user.name}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Học viên · Cài đặt</p>
                  </div>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10 shrink-0 rounded-xl text-muted-foreground hover:bg-red-50 hover:text-red-600 transition-colors"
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
        </div>
      </aside>
      </FocusTrap>
    </>
  );
}
