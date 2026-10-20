'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { scheduleTask } from '@/lib/schedule-task';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState } from '@/components/ui/empty-state';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { useHydrated } from '@/hooks/use-hydrated';
import { withReturnIntent } from '@/lib/return-intent';
import { useAppSelector } from '@/lib/redux/hooks';

export default function StudioEntryPage() {
  const router = useRouter();
  const isHydrated = useHydrated();
  const { user, isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const role = user?.role?.toUpperCase();
  const isCreatorAccount = role === 'CREATOR' || role === 'INSTRUCTOR';

  useEffect(() => {
    if (!isHydrated || isLoading || !isAuthenticated || !user?.id || !isCreatorAccount) return;
    return scheduleTask(() => router.replace('/instructor'));
  }, [isAuthenticated, isCreatorAccount, isHydrated, isLoading, router, user?.id]);

  if (!isHydrated || isLoading) {
    return <PublicPageShell mainClassName="py-8 md:py-10"><div className="mx-auto w-full max-w-3xl" role="status" aria-live="polite"><LoadingState title="Đang kiểm tra tài khoản..." /></div></PublicPageShell>;
  }

  if (!isAuthenticated || !user) {
    return (
      <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <PublicPageHeader title="Creator Studio" description="Đăng nhập bằng tài khoản Creator đã được cấp credential hoặc đăng ký tài khoản Creator mới." />
          <Card className="glass-panel border-white/60">
            <CardHeader><CardTitle>Đăng nhập để tiếp tục</CardTitle><CardDescription>Tài khoản Creator là identity riêng. Đăng ký Creator chưa tự cấp quyền authoring.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild><Link href="/register/creator">Đăng ký Creator</Link></Button>
              <Button asChild variant="outline"><Link href={withReturnIntent('/login', '/studio')}>Đăng nhập Creator</Link></Button>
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
            <CardContent className="flex flex-wrap gap-3"><Button asChild><Link href="/register/creator">Chuyển sang đăng ký Creator</Link></Button><Button asChild variant="outline"><Link href="/roadmaps">Tiếp tục học tập</Link></Button></CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  return <PublicPageShell mainClassName="py-8 md:py-10"><div className="mx-auto w-full max-w-3xl" role="status" aria-live="polite"><LoadingState title="Đang mở Creator Studio..." description="Auth sẽ xác nhận credential hiện hành trước khi mở workspace." /></div></PublicPageShell>;
}
