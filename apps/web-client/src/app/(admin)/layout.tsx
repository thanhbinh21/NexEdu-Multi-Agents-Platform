'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  GraduationCap,
  GitBranch,
  Headphones,
  LayoutDashboard,
  Menu,
  Receipt,
  Settings2,
  ShieldAlert,
  Shapes,
  Sparkles,
  Star,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FocusTrap } from 'focus-trap-react';

import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { AppShell } from '@/components/layout/AppShell';
import { SharedNavbar } from '@/components/shared/shared-navbar';
import { withReturnIntent } from '@/lib/return-intent';

interface NavLink {
  label: string;
  description: string;
  href: string;
  aliases?: string[];
  icon: ComponentType<{ className?: string }>;
}

interface NavGroup {
  label: string;
  links: NavLink[];
}

const navGroups: NavGroup[] = [
  {
    label: 'Tổng quan',
    links: [
      {
        label: 'Bảng điều khiển',
        description: 'Chỉ số vận hành và việc cần xử lý',
        href: '/admin',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: 'Người dùng & Creator',
    links: [
      { label: 'Người dùng', description: 'Vai trò, trạng thái, tài khoản', href: '/admin/users', icon: Users },
      {
        label: 'Quản lý Creator',
        description: 'Duyệt hồ sơ và quản lý whitelist email Creator',
        href: '/admin/creator-applications',
        icon: GraduationCap,
      },
      { label: 'Hỗ trợ', description: 'Ticket từ học viên và Creator', href: '/admin/support', icon: Headphones },
    ],
  },
  {
    label: 'Tri thức chuẩn',
    links: [
      { label: 'Roadmap & Item', description: 'Quản lý roadmap, item, content và resources', href: '/admin/roadmaps', icon: GitBranch },
      { label: 'Yêu cầu kỹ năng', description: 'Xem xét kỹ năng Learner muốn bổ sung', href: '/admin/skill-support-requests', icon: ClipboardList },
    ],
  },
  {
    label: 'Lịch sử & tương thích',
    links: [
      { label: 'Knowledge & liên kết cũ', description: 'Xử lý review và nghĩa vụ của nội dung đã lưu', href: '/admin/knowledge', icon: GitBranch },
      { label: 'Foundation đã lưu', description: 'Tra cứu và xử lý phiên bản Foundation hiện có', href: '/admin/learning-foundation', icon: GitBranch },
      { label: 'Learning paths đã lưu', description: 'Tra cứu và rút phiên bản catalog cũ khi cần', href: '/admin/learning-path-catalog', icon: GitBranch },
    ],
  },
  {
    label: 'Nội dung & chất lượng',
    links: [
      { label: 'Nội dung Creator', description: 'Theo dõi và ẩn nội dung khi cần', href: '/admin/courses', icon: BookOpen },
      { label: 'Báo cáo FAQ', description: 'Rà soát câu trả lời đã ghim', href: '/admin/course-faq-reports', icon: ShieldAlert },
      { label: 'Cập nhật công nghệ', description: 'Biên tập learning opportunities', href: '/admin/technology', icon: Sparkles },
      { label: 'Danh mục', description: 'Nhóm chủ đề và thứ tự hiển thị', href: '/admin/categories', icon: Shapes },
      { label: 'Đánh giá', description: 'Gắn cờ và xử lý review vi phạm', href: '/admin/reviews', icon: Star },
    ],
  },
  {
    label: 'Thanh toán & doanh thu',
    links: [
      { label: 'Doanh thu', description: 'GMV, phí nền tảng, top khóa học', href: '/admin/revenue', icon: BarChart3 },
      {
        label: 'Đơn hàng',
        description: 'Vận hành order và lịch sử lifecycle bất biến',
        href: '/admin/orders',
        icon: Receipt,
      },
      {
        label: 'Rút tiền',
        description: 'Quản lý yêu cầu rút tiền của Creator',
        href: '/admin/payouts',
        icon: Wallet,
      },
    ],
  },

  {
    label: 'Vận hành hệ thống',
    links: [
      {
        label: 'Cấu hình',
        description: 'Phí, payout, thanh toán, bảo mật',
        href: '/admin/settings',
        aliases: ['/admin/system-config'],
        icon: Settings2,
      },
      {
        label: 'Thông báo',
        description: 'Lịch sử thông báo hệ thống',
        href: '/admin/notifications',
        icon: Bell,
      },
    ],
  },
  {
    label: 'Nhật ký & lỗi',
    links: [
      {
        label: 'Audit log',
        description: 'Dấu vết thao tác nhạy cảm',
        href: '/admin/audit-log',
        icon: ClipboardList,
      },
      {
        label: 'DLQ',
        description: 'Retry hoặc resolve sự kiện lỗi',
        href: '/admin/dlq',
        aliases: ['/admin/system'],
        icon: AlertTriangle,
      },
    ],
  },
];

function normalizePath(path: string) {
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path;
}

function isLinkActive(pathname: string, link: NavLink) {
  const path = normalizePath(pathname);
  const paths = [link.href, ...(link.aliases ?? [])].map(normalizePath);
  return paths.some((href) => (href === '/admin' ? path === '/admin' : path === href || path.startsWith(`${href}/`)));
}

function AdminNav({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav
      className="flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin] [scrollbar-color:hsl(var(--muted-foreground)/0.25)_transparent]"
      aria-label="Điều hướng quản trị"
    >
      {navGroups.map((group) => (
        <section key={group.label} className="space-y-1 pt-3 first:pt-0">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/75">{group.label}</p>
          {group.links.map((link) => {
            const active = isLinkActive(pathname, link);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={onNavigate}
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
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const mounted = useHydrated();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const navigationRef = useRef<HTMLElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);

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
    if (isLoading) return;
    if (!isAuthenticated) {
      const currentPath = `${window.location.pathname}${window.location.search}`;
      router.replace(withReturnIntent('/login', currentPath));
      return;
    }
    if (user?.role !== 'ADMIN') {
      router.push('/dashboard');
    }
  }, [user, isAuthenticated, isLoading, router]);

  if (!mounted || isLoading || !user) return null;
  if (user.role !== 'ADMIN') return null;

  return (
    <AppShell
      variant="workspace"
      topHeader={<SharedNavbar />}
      mainClassName="pt-14! md:pt-6!"
      sidebar={
        <>
          <div className="fixed left-4 top-[72px] z-30 md:hidden">
            <Button ref={mobileMenuButtonRef} variant="outline" size="sm" className="gap-2 rounded-xl border-white/80 bg-white/85 font-semibold shadow-sm backdrop-blur-md" aria-label="Mở menu quản trị" aria-expanded={mobileOpen} aria-controls="admin-navigation" onClick={() => setMobileOpen(true)}>
              <Menu className="size-4" aria-hidden="true" />
              Menu quản trị
            </Button>
          </div>

          {mobileOpen && !isDesktop && <button type="button" data-admin-sidebar-backdrop className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs md:hidden" onClick={() => setMobileOpen(false)} aria-label="Đóng menu quản trị" tabIndex={-1} />}

          <FocusTrap
            active={mobileOpen && !isDesktop}
            focusTrapOptions={{
              initialFocus: '#admin-navigation-close',
              fallbackFocus: () => navigationRef.current ?? document.body,
              escapeDeactivates: false,
              clickOutsideDeactivates: false,
              allowOutsideClick: (event) => event.target instanceof Element && event.target.closest('[data-admin-sidebar-backdrop]') !== null,
              returnFocusOnDeactivate: true,
              setReturnFocus: () => (window.matchMedia('(min-width: 768px)').matches ? navigationRef.current : mobileMenuButtonRef.current) ?? false,
            }}
          >
          <aside
            id="admin-navigation"
            ref={navigationRef}
            tabIndex={-1}
            role={mobileOpen && !isDesktop ? 'dialog' : undefined}
            aria-modal={mobileOpen && !isDesktop ? true : undefined}
            aria-labelledby={mobileOpen && !isDesktop ? 'admin-navigation-title' : undefined}
            aria-label={!mobileOpen || isDesktop ? 'Điều hướng quản trị' : undefined}
            aria-hidden={!mobileOpen && !isDesktop}
            inert={!mobileOpen && !isDesktop}
            className={`glass-panel glass-shell-panel fixed left-0 top-0 z-50 h-dvh w-64 shrink-0 border-r border-white/60 transition-transform duration-200 md:sticky md:top-16 md:z-20 md:h-[calc(100dvh-4rem)] md:translate-x-0 ${
              mobileOpen && !isDesktop ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible'
            }`}
          >
            <div className="flex h-full flex-col p-4">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/40 pb-3">
                <div>
                  <h2 id="admin-navigation-title" className="text-sm font-bold text-foreground">NEXEDU Admin</h2>
                  <p className="text-[11px] text-muted-foreground">Bảng vận hành LMS</p>
                </div>
                <Button id="admin-navigation-close" type="button" variant="ghost" size="icon" className="-mr-1 md:hidden" onClick={() => setMobileOpen(false)} aria-label="Đóng menu quản trị"><X className="size-4" /></Button>
              </div>

              <AdminNav pathname={pathname} onNavigate={() => setMobileOpen(false)} />

              <div className="mt-3 flex flex-col gap-3 border-t border-white/40 pt-3">
                <Button variant="outline" className="w-full justify-start gap-2 rounded-xl font-semibold" onClick={() => { setMobileOpen(false); router.push('/dashboard'); }}>
                  <ArrowLeft className="size-4" /> Thoát Admin
                </Button>
                <Link href="/profile" onClick={() => setMobileOpen(false)} aria-label={`Hồ sơ & cài đặt ${user.name ?? ''}`} className={`flex min-w-0 items-center gap-2.5 rounded-xl border p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${pathname === '/profile' || pathname.startsWith('/profile/') ? 'border-primary/30 bg-primary/10 text-primary shadow-xs' : 'border-white/50 bg-white/45 hover:bg-white/75'}`}>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">{user.name?.charAt(0) || 'A'}</div>
                  <div className="min-w-0 overflow-hidden"><p className="truncate text-xs font-bold text-foreground">{user.name}</p><p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Quản trị viên · Cài đặt</p></div>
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
