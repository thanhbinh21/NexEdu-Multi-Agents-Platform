'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { useAppSelector } from '@/lib/redux/hooks';
import { GoogleOAuthButton } from '@/components/auth/google-oauth-button';
import { StatusMessage } from '@/components/ui/status-message';
import { googleOAuthErrorMessage, googleOAuthSuccessMessage } from '@/lib/auth/google-auth-ui';

export function SecurityPanel() {
  const { user } = useAppSelector((state) => state.auth);
  const searchParams = useSearchParams();
  const googleMessage = googleOAuthErrorMessage(searchParams.get('oauthError'));
  const googleSuccessMessage = googleOAuthSuccessMessage(searchParams.get('oauthStatus'));

  return (
    <div className="space-y-6">
      <Card className="glass-panel rounded-[2rem] border-white/60 shadow-xl">
        <CardHeader className="p-8 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <KeyRound className="size-5" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold">Đổi mật khẩu</CardTitle>
              <CardDescription className="text-sm font-medium">
                Đổi mật khẩu trực tiếp trong phiên chưa được hỗ trợ.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardFooter className="flex flex-col items-start gap-3 rounded-b-[2rem] border-t border-white/50 bg-white/10 px-8 py-6">
          <p className="text-sm leading-6 text-muted-foreground">Gửi email đặt lại mật khẩu đang được hoãn. Biểu mẫu yêu cầu có thể ghi nhận yêu cầu, nhưng hiện chưa thể bảo đảm gửi liên kết đến hộp thư.</p>
          <Button asChild className="rounded-xl font-bold shadow-md">
            <Link href="/forgot-password">Mở biểu mẫu đặt lại</Link>
          </Button>
        </CardFooter>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-6 pb-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold">Liên kết tài khoản Google</CardTitle>
              <CardDescription className="text-sm">
                Xác thực Google được liên kết với tài khoản NEXEDU hiện tại; lịch sử và quyền truy cập vẫn thuộc tài khoản này.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-2 md:p-6 md:pt-2">
          {googleMessage && <StatusMessage type="error" message={googleMessage} />}
          {googleSuccessMessage && <StatusMessage type="success" message={googleSuccessMessage} />}
          <GoogleOAuthButton mode="link" returnTo="/profile?tab=security" />
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-6 pb-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold">Phiên đăng nhập</CardTitle>
              <CardDescription className="text-sm">
                Email đang đăng nhập: <span className="font-bold">{user?.email}</span>
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <div className="px-6 pb-6 pt-2 text-sm text-muted-foreground">
          Phiên được gia hạn tự động khi cần. Nếu nghi ngờ tài khoản bị xâm phạm, hãy đăng xuất và đặt lại mật khẩu.
        </div>
      </Card>

      <Card className="glass-panel rounded-2xl border-dashed border-2 border-white/60">
        <CardHeader className="p-6 pb-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-slate-500/10 text-slate-500 flex items-center justify-center">
              <Smartphone className="size-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold">Xác thực 2 lớp (2FA)</CardTitle>
              <CardDescription className="text-sm">
                Xác thực hai lớp hiện chưa khả dụng cho tài khoản.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>
    </div>
  );
}
