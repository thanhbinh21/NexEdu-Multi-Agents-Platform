'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { getMyPendingInstructorRequestAction } from '@/app/actions/instructor';
import { Button } from '@/components/ui/button';

export default function StudioEntryPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string>('loading');

  useEffect(() => {
    let active = true;
    getMyPendingInstructorRequestAction().then((result) => {
      if (!active) return;
      const next = result.request?.status?.toLowerCase() || 'not_submitted';
      if (next === 'approved') {
        router.replace('/instructor');
        return;
      }
      setStatus(next);
    }).catch(() => active && setStatus('not_submitted'));
    return () => { active = false; };
  }, [router]);

  if (status === 'loading') {
    return <main className="flex min-h-screen items-center justify-center"><Loader2 className="size-6 animate-spin text-primary" /></main>;
  }

  return (
    <main className="glass-page flex min-h-screen items-center justify-center px-4 py-12 text-foreground">
      <section className="w-full max-w-xl space-y-6 rounded-3xl border border-border/60 bg-card/80 p-8 shadow-xl">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Creator Studio</p>
        <h1 className="text-3xl font-bold tracking-tight">Hoàn thiện hồ sơ để publish nội dung</h1>
        <p className="text-muted-foreground">
          {status === 'rejected' ? 'Hồ sơ cần được cập nhật trước khi gửi lại.' : 'Bạn có thể chuẩn bị draft ngay. Quyền publish được mở sau khi Admin duyệt hồ sơ Creator lần đầu.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/creator/apply">{status === 'rejected' ? 'Cập nhật hồ sơ' : 'Gửi hồ sơ Creator'} <ArrowRight className="ml-2 size-4" /></Link></Button>
          <Button asChild variant="outline"><Link href="/instructor/courses">Mở draft</Link></Button>
        </div>
      </section>
    </main>
  );
}
