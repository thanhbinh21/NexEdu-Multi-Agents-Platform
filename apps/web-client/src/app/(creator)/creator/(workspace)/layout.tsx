'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Archive,
  BarChart3,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Compass,
  Settings,
  UserCircle,
  X,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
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
      { label: 'Hỏi & Đáp (Q&A)', description: 'Giải đáp thắc mắc học viên', href: '/creator/studio/qa', icon: MessageSquare },
      { label: 'Cập nhật công nghệ', description: 'Nối thay đổi với cơ hội học', href: '/creator/studio/technology', icon: Compass },
    ],
  },
  {
    title: 'Doanh thu & thanh toán',
    links: [
      { label: 'Phân tích', description: 'Doanh thu và đơn hàng', href: '/creator/studio/analytics', icon: BarChart3 },
      { label: 'Học viên', description: 'Content được học và câu hỏi thường gặp', href: '/creator/studio/learning-analytics', icon: BarChart3 },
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

const historicalNavLinks: NavLink[] = [
  { label: 'Khóa học cũ', description: 'Mở nội dung và phiên bản lịch sử', href: '/creator/studio/courses', icon: BookOpen },
  { label: 'Skills cũ', description: 'Quản lý nội dung Skill đã tạo trước đây', href: '/creator/studio/skills', icon: Sparkles },
  { label: 'Bài nộp lịch sử', description: 'Rà soát bài đã nộp từ khóa học cũ', href: '/creator/studio/reviews', icon: ClipboardCheck },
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
  const [historicalOpen, setHistoricalOpen] = useState<boolean | null>(null);
  const historicalActive = historicalNavLinks.some((link) => isLinkActive(pathname, link.href));
  const historicalExpanded = historicalOpen ?? historicalActive;
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const mounted = useHydrated();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const identity = user ? `${user.id}:${user.role}` : '';
  const startedLookupKeyRef = useRef<string | null>(null);
  const verificationKey = `${identity}:${attempt}`;
  const [verification, setVerification] = useState<{ key: string; status: 'loading' | 'allowed' | 'denied' | 'error'; message?: string }>({ key: '', status: 'loading' });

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
        router.replace(destination || '/creator/status');
      }).catch(() => {
        if (active) setVerification({ key: lookupKey, status: 'error', message: 'Không thể kết nối để xác nhận quyền Creator. Hãy thử lại.' });
      });
    });
    return () => { active = false; cancel(); };
  }, [attempt, isAuthenticated, isLoading, mounted, router, user?.id, user?.role]);

  if (!mounted || isLoading || !user) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center px-4"><div className="w-full" role="status" aria-live="polite"><LoadingState title="Đang tải Creator Studio..." /></div></div>
    );
  }

  if (!isAuthenticated || user.role?.toUpperCase() !== 'CREATOR') {
    return null;
  }

  if (verification.key !== verificationKey || verification.status === 'loading' || verification.status === 'denied') {
    return <div className="mx-auto flex min-h-screen max-w-3xl items-center px-4"><div className="w-full" role="status" aria-live="polite"><LoadingState title="Đang xác nhận credential Creator..." description="Role tài khoản chưa đủ để mở workspace." /></div></div>;
  }

  if (verification.status === 'error') {
    return (
      <main className="glass-page flex min-h-screen items-center justify-center px-4 py-10 text-foreground">
        <div className="w-full max-w-2xl space-y-4">
          <div role="alert"><ErrorState title="Không thể xác nhận quyền vào Studio" description={verification.message || 'Lỗi tra cứu không đồng nghĩa với việc chưa gửi hồ sơ. Creator Studio đang được khóa.'} onRetry={() => setAttempt((value) => value + 1)} retryLabel="Thử kiểm tra lại" /></div>
          <div className="flex justify-center"><Button asChild variant="outline"><Link href="/creator/status">Xem trạng thái hồ sơ</Link></Button></div>
        </div>
      </main>
    );
  }

  return (
    <AppShell
      variant="workspace"
      sidebar={
        <>
          <div className="glass-navbar fixed top-0 z-40 flex w-full items-center justify-between px-4 py-3 md:hidden">
            <Link href="/" className="flex items-center gap-2">
              <Image src="/nexedu-logo.svg" alt="NEXEDU Logo" width={28} height={28} />
              <span className="text-sm font-bold">NEXEDU Creator Studio</span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Mở menu Creator"
              aria-expanded={mobileOpen}
              aria-controls="creator-navigation"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
          </div>

          {mobileOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/30 md:hidden"
              onClick={() => setMobileOpen(false)}
              role="button"
              tabIndex={0}
              aria-label="Đóng menu Creator"
              onKeyDown={(event) => { if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') setMobileOpen(false); }}
            />
          )}

          <aside
            id="creator-navigation"
            aria-label="Điều hướng Creator Studio"
            className={`glass-panel glass-shell-panel fixed left-0 top-0 z-40 h-screen w-[19rem] border-r border-white/50 transition-transform duration-200 md:sticky md:translate-x-0 ${
              mobileOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
            onKeyDown={(event) => event.key === 'Escape' && setMobileOpen(false)}
          >
            <div className="flex h-full flex-col overflow-y-auto overscroll-contain p-5 pt-20 [scrollbar-width:thin] md:pt-6">
              <Link href="/" className="mb-6 flex items-center gap-2" onClick={() => setMobileOpen(false)}>
                <Image src="/nexedu-logo.svg" alt="NEXEDU Logo" width={32} height={32} />
                <span className="token-section-title">NEXEDU Creator Studio</span>
              </Link>

              <div className="mb-2 space-y-4">
                {navGroups.map((group) => (
                  <div key={group.title}>
                    <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground/70">
                      {group.title}
                    </p>
                    <div className="space-y-1">
                      {navGroups.find(g => g.title === group.title)?.links.map((link) => {
                        const active = isLinkActive(pathname, link.href);
                        return (
                          <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)}>
                            <div
                              aria-current={active ? 'page' : undefined}
                              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 ${
                                active
                                  ? 'border-primary/20 bg-primary/10 text-primary shadow-sm'
                                  : 'border-transparent bg-transparent text-muted-foreground hover:border-white/30 hover:bg-white/30 hover:text-foreground'
                              }`}
                            >
                              <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-primary/15' : 'bg-black/5'}`}>
                                <link.icon className="size-4" />
                              </span>
                              <span className="min-w-0">
                                <span className="block text-[13px] font-semibold">{link.label}</span>
                                <span className="mt-0.5 block text-[11px] font-normal leading-tight text-muted-foreground">{link.description}</span>
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div>
                  <button
                    type="button"
                    aria-expanded={historicalExpanded}
                    aria-controls="creator-history-navigation"
                    onClick={() => setHistoricalOpen((open) => !(open ?? historicalActive))}
                    className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground transition-all hover:border-white/30 hover:bg-white/30 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-black/5">
                      <Archive className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold">Nội dung cũ</span>
                      <span className="mt-0.5 block text-[11px] font-normal leading-tight text-muted-foreground">Course, Skill và bài nộp lịch sử</span>
                    </span>
                    <ChevronDown className={`size-4 shrink-0 transition-transform ${historicalExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  <div id="creator-history-navigation" hidden={!historicalExpanded} className="mt-1 space-y-1 pl-3">
                    {historicalNavLinks.map((link) => {
                      const active = isLinkActive(pathname, link.href);
                      return (
                        <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)}>
                          <div
                            aria-current={active ? 'page' : undefined}
                            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 ${
                              active
                                ? 'border-primary/20 bg-primary/10 text-primary shadow-sm'
                                : 'border-transparent bg-transparent text-muted-foreground hover:border-white/30 hover:bg-white/30 hover:text-foreground'
                            }`}
                          >
                            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-primary/15' : 'bg-black/5'}`}>
                              <link.icon className="size-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[13px] font-semibold">{link.label}</span>
                              <span className="mt-0.5 block text-[11px] font-normal leading-tight text-muted-foreground">{link.description}</span>
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-auto space-y-4 border-t border-white/20 pt-4">
                <Button variant="outline" className="w-full justify-start gap-2 text-sm font-semibold" onClick={() => router.push('/dashboard')}>
                  <ArrowLeft className="size-4" /> Thoát Studio
                </Button>
                <div className="flex items-center gap-3 rounded-xl border border-white/30 bg-white/25 p-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/20 text-sm font-bold text-primary">
                    {user.name?.charAt(0) || 'U'}
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <p className="truncate text-[13px] font-bold">{user.name}</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Creator</p>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
