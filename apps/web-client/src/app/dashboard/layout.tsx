'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAppSelector } from '@/lib/redux/hooks';
import { DashboardNav } from '@/components/dashboard/dashboard-nav';
import { useHydrated } from '@/hooks/use-hydrated';
import { AppShell } from '@/components/layout/AppShell';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const isMounted = useHydrated();

  const normalizedRole = (user?.role || '').toUpperCase();
  const isBlockedRole = normalizedRole === 'ADMIN';

  useEffect(() => {
    if (!isMounted || isLoading) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (isBlockedRole) {
      router.replace('/');
    }
  }, [isMounted, isAuthenticated, isLoading, isBlockedRole, router]);

  if (!isMounted || isLoading || !isAuthenticated || isBlockedRole) {
    return (
      <div className="glass-page flex min-h-screen items-center justify-center">
        <Loader2 className="size-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <AppShell variant="workspace" sidebar={<DashboardNav />}>
      {children}
    </AppShell>
  );
}
