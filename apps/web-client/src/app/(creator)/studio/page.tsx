'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { scheduleTask } from '@/lib/schedule-task';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { useHydrated } from '@/hooks/use-hydrated';
import { withReturnIntent } from '@/lib/return-intent';
import { useAppSelector } from '@/lib/redux/hooks';

export default function StudioEntryPage() {
  const router = useRouter();
  const isHydrated = useHydrated();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const role = user?.role?.toUpperCase();
  const isCreatorAccount = role === 'CREATOR';

  useEffect(() => {
    if (!isHydrated || isLoading || !isAuthenticated || !user?.id || !isCreatorAccount) return;
    return scheduleTask(() => router.replace('/creator/studio'));
  }, [isAuthenticated, isCreatorAccount, isHydrated, isLoading, router, user?.id]);

  if (!isHydrated || isLoading) {
    return <PublicPageShell mainClassName="py-8 md:py-10"><div className="mx-auto flex min-h-64 w-full max-w-3xl items-center justify-center" role="status" aria-label="Đang tải"><Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" /></div></PublicPageShell>;
  }

  if (!isAuthenticated || !user) {
    return (
      <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <PublicPageHeader title="Creator Studio" description="Đăng nhập bằng tài khoản Creator đã được cấp credential hoặc đăng ký tài khoản Creator mới." />
          <Card className="glass-panel border-white/60">
            <CardHeader><CardTitle>Đăng nhập để tiếp tục</CardTitle><CardDescription>Tài khoản Creator là identity riêng. Đăng ký Creator chưa tự cấp quyền authoring.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild><Link href="/contribute">Gửi hồ sơ Creator</Link></Button>
              <Button asChild variant="outline"><Link href={withReturnIntent('/login', '/creator/studio')}>Đăng nhập Creator</Link></Button>
            </CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  if (!isCreatorAccount) {
    return (
      <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <PublicPageHeader title="Dùng tài khoản Creator riêng" description="Tài khoản và lịch sử học Learner hiện tại vẫn được giữ nguyên." />
          <Card className="glass-panel border-white/60">
            <CardHeader><CardTitle>Tài khoản này không có quyền Creator</CardTitle><CardDescription>Hãy đăng xuất có chủ ý rồi đăng nhập hoặc tạo tài khoản Creator riêng. Không có dữ liệu học tập hay đơn hàng nào được chuyển.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-3"><Button asChild><Link href="/contribute">Gửi hồ sơ Creator</Link></Button><Button asChild variant="outline"><Link href="/roadmaps">Tiếp tục học tập</Link></Button></CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  return <PublicPageShell mainClassName="py-8 md:py-10"><div className="mx-auto flex min-h-64 w-full max-w-3xl items-center justify-center" role="status" aria-label="Đang tải"><Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" /></div></PublicPageShell>;
}
