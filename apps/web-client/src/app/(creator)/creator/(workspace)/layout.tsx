'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Headphones,
  Compass,
  Loader2,
  Settings,
  ShoppingBag,
  UserCircle,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FocusTrap } from 'focus-trap-react';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { AppShell } from '@/components/layout/AppShell';
import { SharedNavbar } from '@/components/shared/shared-navbar';
import { ErrorState } from '@/components/ui/empty-state';
import { withReturnIntent } from '@/lib/return-intent';
import { getMyPendingInstructorRequestAction } from '@/app/actions/instructor';
import { getStudioEntryDestination } from '@/lib/creator/studio-entry';
import { scheduleTask } from '@/lib/schedule-task';
import { cacheCreatorApplicationSnapshot } from '@/lib/creator/creator-application-snapshot';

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

const navGroups: NavGroup[] = [
  {
    title: 'Tổng quan',
    links: [
      { label: 'Bảng điều khiển', description: 'Việc cần làm hôm nay', href: '/creator/studio', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Nội dung Creator',
    links: [
      { label: 'Content', description: 'Tạo bài học video hoặc bài đọc/PDF', href: '/creator/studio/contents', icon: BookOpen },
      { label: 'Lộ trình Creator', description: 'Sắp xếp Content thành roadmap học tập', href: '/creator/studio/learning-paths', icon: Compass },
    ],
  },
  {
    title: 'Học viên & hỗ trợ',
    links: [
      { label: 'Hỏi & Đáp (Q&A)', description: 'Giải đáp thắc mắc học viên', href: '/creator/studio/qa', icon: MessageSquare },
      { label: 'Học viên', description: 'Hoạt động học tập và câu hỏi theo Content', href: '/creator/studio/learning-analytics', icon: BarChart3 },
      { label: 'Bài thực hành cần chấm', description: 'Xem và phản hồi bài nộp theo rubric', href: '/creator/studio/reviews', icon: ClipboardCheck },
      { label: 'Hỗ trợ', description: 'Trao đổi riêng với Admin', href: '/creator/studio/support', icon: Headphones },
    ],
  },
  {
    title: 'Doanh thu & thanh toán',
    links: [
      { label: 'Phân tích', description: 'Doanh thu và đơn hàng', href: '/creator/studio/analytics', icon: BarChart3 },
      { label: 'Đơn hàng', description: 'Trạng thái bán hàng theo sản phẩm', href: '/creator/studio/orders', icon: ShoppingBag },
      { label: 'Kênh thanh toán', description: 'Số dư, ngân hàng, rút tiền', href: '/creator/studio/settings', icon: Settings },
    ],
  },
  {
    title: 'Hồ sơ Creator',
    links: [
      { label: 'Hồ sơ công khai', description: 'Tên, bio, avatar, liên kết', href: '/creator/studio/profile', icon: UserCircle },
    ],
  },
];

function normalizePath(path: string) {
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path;
}

function isLinkActive(pathname: string, href: string) {
  const path = normalizePath(pathname);
  const normalizedHref = normalizePath(href);
  if (normalizedHref === '/creator/studio') return path === '/creator/studio';
  return path === normalizedHref || path.startsWith(`${normalizedHref}/`);
}

export default function CreatorLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const mounted = useHydrated();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const navigationRef = useRef<HTMLElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const identity = user ? `${user.id}:${user.role}` : '';
  const startedLookupKeyRef = useRef<string | null>(null);
  const verificationKey = `${identity}:${attempt}`;
  const [verification, setVerification] = useState<{ key: string; status: 'loading' | 'allowed' | 'denied' | 'error'; message?: string }>({ key: '', status: 'loading' });

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const update = () => {
      setIsDesktop(media.matches);
      if (media.matches) setMobileOpen(false);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!mobileOpen || isDesktop) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isDesktop, mobileOpen]);

  useEffect(() => {
    if (!mounted || isLoading) return;

    if (!isAuthenticated) {
      const currentPath = `${window.location.pathname}${window.location.search}`;
      router.replace(withReturnIntent('/login', currentPath));
      return;
    }
    if (user?.role?.toUpperCase() === 'ADMIN') {
      router.replace('/');
      return;
    }
    if (!user?.id || user.role.toUpperCase() !== 'CREATOR') {
      router.replace('/dashboard');
      return;
    }

    const expectedUserId = user.id;
    const expectedRole = user.role;
    const expectedIdentity = `${expectedUserId}:${expectedRole}`;
    const lookupKey = `${expectedIdentity}:${attempt}`;
    let active = true;
    const cancel = scheduleTask(() => {
      if (!active || startedLookupKeyRef.current === lookupKey) return;
      startedLookupKeyRef.current = lookupKey;
      void getMyPendingInstructorRequestAction(expectedUserId).then((result) => {
        if (!active) return;
        if (!result.success || !result.eligibility) {
          setVerification({ key: lookupKey, status: 'error', message: result.message || 'Không thể xác nhận credential Creator hiện hành.' });
          return;
        }
        const destination = getStudioEntryDestination({ authLoading: false, isAuthenticated: true, role: expectedRole, eligibility: result.eligibility });
        if (destination === '/creator/studio') {
          setVerification({ key: lookupKey, status: 'allowed' });
          return;
        }
        if (destination) cacheCreatorApplicationSnapshot(expectedUserId, { request: result.request, eligibility: result.eligibility });
        setVerification({ key: lookupKey, status: 'denied' });
        router.replace(destination || '/contribute/status');
      }).catch(() => {
        if (active) setVerification({ key: lookupKey, status: 'error', message: 'Không thể kết nối để xác nhận quyền Creator. Hãy thử lại.' });
      });
    });
    return () => { active = false; cancel(); };
  }, [attempt, isAuthenticated, isLoading, mounted, router, user?.id, user?.role]);

  if (!mounted || isLoading) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4" role="status" aria-label="Đang tải">
        <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (user.role?.toUpperCase() !== 'CREATOR') {
    return null;
  }

  if (verification.key !== verificationKey || verification.status === 'loading' || verification.status === 'denied') {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4" role="status" aria-label="Đang tải">
        <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
      </div>
    );
  }

  if (verification.status === 'error') {
    return (
      <main className="glass-page flex min-h-screen items-center justify-center px-4 py-10 text-foreground">
        <div className="w-full max-w-2xl space-y-4">
          <div role="alert"><ErrorState title="Không thể xác nhận quyền vào Studio" description={verification.message || 'Lỗi tra cứu không đồng nghĩa với việc chưa gửi hồ sơ. Creator Studio đang được khóa.'} onRetry={() => setAttempt((value) => value + 1)} retryLabel="Thử kiểm tra lại" /></div>
          <div className="flex justify-center"><Button asChild variant="outline"><Link href="/contribute/status">Xem trạng thái hồ sơ</Link></Button></div>
        </div>
      </main>
    );
  }

  return (
    <AppShell
      variant="workspace"
      topHeader={<SharedNavbar />}
      mainClassName="pt-14! md:pt-6!"
      sidebar={
        <>
          <div className="fixed left-4 top-[72px] z-30 md:hidden">
            <Button
              ref={mobileMenuButtonRef}
              variant="outline"
              size="sm"
              className="gap-2 rounded-xl border-white/80 bg-white/85 font-semibold shadow-sm backdrop-blur-md"
              aria-label="Mở menu Creator"
              aria-expanded={mobileOpen}
              aria-controls="creator-navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4" aria-hidden="true" />
              Menu Creator
            </Button>
          </div>

          {mobileOpen && !isDesktop && (
            <button
              type="button"
              data-creator-sidebar-backdrop
              className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs md:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Đóng menu Creator"
              tabIndex={-1}
            />
          )}

          <FocusTrap
            active={mobileOpen && !isDesktop}
            focusTrapOptions={{
              initialFocus: '#creator-navigation-close',
              fallbackFocus: () => navigationRef.current ?? document.body,
              escapeDeactivates: false,
              clickOutsideDeactivates: false,
              allowOutsideClick: (event) => event.target instanceof Element && event.target.closest('[data-creator-sidebar-backdrop]') !== null,
              returnFocusOnDeactivate: true,
              setReturnFocus: () => (window.matchMedia('(min-width: 768px)').matches ? navigationRef.current : mobileMenuButtonRef.current) ?? false,
            }}
          >
          <aside
            id="creator-navigation"
            ref={navigationRef}
            tabIndex={-1}
            role={mobileOpen && !isDesktop ? 'dialog' : undefined}
            aria-modal={mobileOpen && !isDesktop ? true : undefined}
            aria-labelledby={mobileOpen && !isDesktop ? 'creator-navigation-title' : undefined}
            aria-label={!mobileOpen || isDesktop ? 'Điều hướng Creator Studio' : undefined}
            aria-hidden={!mobileOpen && !isDesktop}
            inert={!mobileOpen && !isDesktop}
            className={`glass-panel glass-shell-panel fixed left-0 top-0 z-50 h-dvh w-64 shrink-0 border-r border-white/60 transition-transform duration-200 md:sticky md:top-16 md:z-20 md:h-[calc(100dvh-4rem)] md:translate-x-0 ${
              mobileOpen && !isDesktop ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible'
            }`}
          >
            <div className="flex h-full flex-col p-4">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/40 pb-3">
                <div>
                  <h2 id="creator-navigation-title" className="text-sm font-bold text-foreground">Creator Studio</h2>
                  <p className="text-[11px] text-muted-foreground">Quản lý nội dung và hoạt động Creator</p>
                </div>
                <Button id="creator-navigation-close" type="button" variant="ghost" size="icon" className="-mr-1 md:hidden" onClick={() => setMobileOpen(false)} aria-label="Đóng menu Creator">
                  <X className="size-4" />
                </Button>
              </div>

              <nav className="flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin] [scrollbar-color:hsl(var(--muted-foreground)/0.25)_transparent]" aria-label="Điều hướng Creator Studio">
                {navGroups.map((group) => (
                  <section key={group.title} className="space-y-1 pt-3 first:pt-0">
                    <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/75">
                      {group.title}
                    </p>
                    {group.links.map((link) => {
                      const active = isLinkActive(pathname, link.href);
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setMobileOpen(false)}
                          title={link.description}
                          aria-current={active ? 'page' : undefined}
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 ${
                            active
                              ? 'border-primary/25 bg-primary/12 text-primary shadow-xs'
                              : 'border-transparent text-muted-foreground hover:border-white/50 hover:bg-white/50 hover:text-foreground'
                          }`}
                        >
                          <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-primary/15 text-primary' : 'bg-black/5 text-muted-foreground'}`}>
                            <link.icon className="size-4" aria-hidden="true" />
                          </span>
                          <span className="truncate">{link.label}</span>
                        </Link>
                      );
                    })}
                  </section>
                ))}
              </nav>

              <div className="mt-3 flex flex-col gap-3 border-t border-white/40 pt-3">
                <Button variant="outline" className="w-full justify-start gap-2 rounded-xl font-semibold" onClick={() => { setMobileOpen(false); router.push('/dashboard'); }}>
                  <ArrowLeft className="size-4" /> Thoát Studio
                </Button>
                <Link href="/profile" onClick={() => setMobileOpen(false)} aria-label={`Hồ sơ & cài đặt ${user.name ?? ''}`} className={`flex min-w-0 items-center gap-2.5 rounded-xl border p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${pathname === '/profile' || pathname.startsWith('/profile/') ? 'border-primary/30 bg-primary/10 text-primary shadow-xs' : 'border-white/50 bg-white/45 hover:bg-white/75'}`}>
                  <UserAvatar src={user.avatar} alt={user.name || 'Creator'} size="md" />
                  <div className="min-w-0 overflow-hidden"><p className="truncate text-xs font-bold text-foreground">{user.name}</p><p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Creator · Cài đặt</p></div>
                </Link>
              </div>
            </div>
          </aside>
          </FocusTrap>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
