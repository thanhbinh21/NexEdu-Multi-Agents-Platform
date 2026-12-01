import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { AdminSessionRefreshGate } from '@/components/admin/AdminSessionRefreshGate';
import { getAdminLoginRedirect, getServerAdminSession } from '@/lib/auth/admin-server-session';

export const dynamic = 'force-dynamic';

function sanitizeAdminReturnTo(raw: string | null): string {
  if (!raw || !raw.startsWith('/admin')) return '/admin';
  if (raw.startsWith('//')) return '/admin';
  return raw;
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [session, headerList] = await Promise.all([
    getServerAdminSession(),
    headers(),
  ]);
  const returnTo = sanitizeAdminReturnTo(headerList.get('x-admin-return-to'));

  if (session.status === 'needs_refresh') {
    return <AdminSessionRefreshGate loginRedirect={getAdminLoginRedirect(returnTo)} />;
  }

  if (session.status === 'unauthenticated') {
    redirect(getAdminLoginRedirect(returnTo));
  }

  if (session.status === 'forbidden') {
    redirect('/dashboard');
  }

  if (session.status === 'unavailable') {
    return (
      <div className="glass-page flex min-h-screen items-center justify-center p-6 text-foreground">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-white/80 bg-card/95 p-6 text-center shadow-lg space-y-4"
        >
          <h1 className="text-lg font-bold tracking-tight">Hệ thống xác thực đang tạm gián đoạn</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Chưa thể xác minh phiên quản trị vào lúc này. Vui lòng thử tải lại trang hoặc quay về trang học.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/admin"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Thử lại
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground hover:bg-muted/60"
            >
              Về trang học
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <AdminShell user={session.user}>{children}</AdminShell>;
}
