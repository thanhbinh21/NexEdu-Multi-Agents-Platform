'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { CreatorStudioShell } from '@/components/layout/CreatorStudioShell';
import { ErrorState } from '@/components/ui/empty-state';
import { withReturnIntent } from '@/lib/return-intent';
import { getMyPendingInstructorRequestAction } from '@/app/actions/instructor';
import { getStudioEntryDestination } from '@/lib/creator/studio-entry';
import { scheduleTask } from '@/lib/schedule-task';
import { cacheCreatorApplicationSnapshot } from '@/lib/creator/creator-application-snapshot';

export default function CreatorLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const mounted = useHydrated();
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

  return <CreatorStudioShell user={user}>{children}</CreatorStudioShell>;
}
