'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { getMyPendingInstructorRequestAction } from '@/app/actions/instructor';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { getStudioEntryDestination } from '@/lib/studio-entry';

export default function StudioEntryPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const [status, setStatus] = useState<string>('loading');

  useEffect(() => {
    if (isLoading) return;
    const existingRoleDestination = getStudioEntryDestination({
      authLoading: isLoading,
      isAuthenticated,
      role: user?.role,
    });
    if (existingRoleDestination) {
      router.replace(existingRoleDestination);
      return;
    }

    let active = true;
    getMyPendingInstructorRequestAction().then((result) => {
      if (!active) return;
      const next = result.request?.status?.toLowerCase() || 'not_submitted';
      const destination = getStudioEntryDestination({
        authLoading: isLoading,
        isAuthenticated,
        role: user?.role,
        latestRequest: result.request,
      });
      if (destination) {
        router.replace(destination);
        return;
      }
      setStatus(next);
    }).catch(() => active && setStatus('not_submitted'));
    return () => { active = false; };
  }, [isAuthenticated, isLoading, router, user?.role]);

  if (status === 'loading') {
    return <main className="flex min-h-screen items-center justify-center"><Loader2 className="size-6 animate-spin text-primary" /></main>;
  }

  return (
    <main className="glass-page flex min-h-screen items-center justify-center px-4 py-12 text-foreground">
      <section className="w-full max-w-xl space-y-6 rounded-3xl border border-border/60 bg-card/80 p-8 shadow-xl">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Creator Studio</p>
        <h1 className="text-3xl font-bold tracking-tight">Gửi hồ sơ Creator để đóng góp nội dung</h1>
        <p className="text-muted-foreground">
          {status === 'rejected'
            ? 'Hồ sơ Creator cần được cập nhật trước khi gửi lại. Sau khi được duyệt, bạn có thể soạn và gửi nội dung để Admin xét duyệt; Admin quyết định nội dung nào được xuất bản.'
            : status === 'pending'
              ? 'Hồ sơ Creator đang chờ Admin xem xét. Sau khi được duyệt, bạn có thể soạn và gửi nội dung để Admin xét duyệt; Admin quyết định nội dung nào được xuất bản.'
              : 'Gửi hồ sơ Creator để Admin xem xét. Sau khi được duyệt, bạn có thể soạn và gửi nội dung để Admin xét duyệt; Admin quyết định nội dung nào được xuất bản.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/creator/apply">{status === 'rejected' ? 'Cập nhật hồ sơ' : status === 'pending' ? 'Xem hồ sơ Creator' : 'Gửi hồ sơ Creator'} <ArrowRight className="ml-2 size-4" /></Link></Button>
          <Button asChild variant="outline"><Link href="/roadmaps">Khám phá Roadmap</Link></Button>
        </div>
      </section>
    </main>
  );
}
