'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { refreshSessionIfNeededAction } from '@/app/actions/auth';
import { useAppStore } from '@/lib/redux/hooks';
import { restoreSessionIfCurrent } from '@/components/auth/auth-session-restore';

export function AdminSessionRefreshGate({ loginRedirect }: { loginRedirect: string }) {
  const router = useRouter();
  const store = useAppStore();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let active = true;

    void restoreSessionIfCurrent(store, refreshSessionIfNeededAction).then(() => {
      if (!active) return;
      const auth = store.getState().auth;
      if (auth.isAuthenticated && auth.user?.role?.toUpperCase() === 'ADMIN') {
        router.refresh();
      } else {
        router.replace(loginRedirect);
      }
    });

    return () => {
      active = false;
    };
  }, [loginRedirect, router, store]);

  return (
    <div className="glass-page flex min-h-screen items-center justify-center p-6 text-foreground" role="status" aria-label="Đang khôi phục phiên quản trị">
      <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
    </div>
  );
}
