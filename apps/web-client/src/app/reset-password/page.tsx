'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, KeyRound, Loader2, Lock } from 'lucide-react';
import { SharedNavbar } from '@/components/shared/shared-navbar';
import { SharedFooter } from '@/components/shared/shared-footer';
import { confirmPasswordResetAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError('Thiếu mã xác thực (token) đặt lại mật khẩu.');
      return;
    }
    if (password.length < 8) {
      setError('Mật khẩu mới phải có tối thiểu 8 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await confirmPasswordResetAction(token, password);
      if (res.success) {
        setSuccess(true);
        setTimeout(() => {
          router.push('/login');
        }, 2200);
      } else {
        setError(res.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn.');
      }
    } catch {
      setError('Lỗi kết nối máy chủ. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="space-y-5 text-center">
        <div className="rounded-2xl border border-amber-600/30 bg-amber-50/80 p-5 text-sm text-foreground space-y-2">
          <AlertTriangle className="size-8 text-amber-600 mx-auto" aria-hidden="true" />
          <p className="font-semibold text-amber-950">Liên kết không hợp lệ</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Thiếu mã xác thực trong đường dẫn. Vui lòng gửi lại yêu cầu để nhận liên kết mới.
          </p>
        </div>
        <Button asChild className="w-full h-12 rounded-xl font-bold shadow-md shadow-primary/20">
          <Link href="/forgot-password">
            Yêu cầu liên kết mới
          </Link>
        </Button>
      </div>
    );
  }

  if (success) {
    return (
      <div className="space-y-5 text-center">
        <div className="rounded-2xl border border-emerald-600/30 bg-emerald-50/80 p-5 text-sm text-foreground space-y-2">
          <CheckCircle2 className="size-8 text-emerald-600 mx-auto" aria-hidden="true" />
          <p className="font-semibold text-emerald-950">Đặt lại mật khẩu thành công</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Mật khẩu mới đã được cập nhật. Hệ thống đang chuyển hướng bạn tới trang đăng nhập...
          </p>
        </div>
        <Button asChild variant="outline" className="w-full h-12 rounded-xl font-semibold">
          <Link href="/login">
            <ArrowLeft className="size-4 mr-2" aria-hidden="true" />
            Đến trang đăng nhập ngay
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" aria-busy={loading}>
      {error && <StatusMessage type="error" message={error} />}

      <div className="space-y-2">
        <label htmlFor="password" className="block text-sm font-semibold text-foreground">
          Mật khẩu mới
        </label>
        <div className="relative">
          <Input
            id="password"
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Tối thiểu 8 ký tự"
            className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-xs text-sm px-4 pl-10"
            disabled={loading}
          />
          <Lock className="absolute left-3.5 top-3.5 size-4.5 text-muted-foreground pointer-events-none" aria-hidden="true" />
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="confirmPassword" className="block text-sm font-semibold text-foreground">
          Xác nhận mật khẩu mới
        </label>
        <div className="relative">
          <Input
            id="confirmPassword"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-xs text-sm px-4 pl-10"
            disabled={loading}
          />
          <Lock className="absolute left-3.5 top-3.5 size-4.5 text-muted-foreground pointer-events-none" aria-hidden="true" />
        </div>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 rounded-xl font-bold shadow-md shadow-primary/20 transition-all hover:opacity-95"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 mr-2 animate-spin" aria-hidden="true" />
            Đang cập nhật mật khẩu...
          </>
        ) : (
          'Lưu mật khẩu mới'
        )}
      </Button>

      <div className="pt-2 text-center">
        <Link
          href="/login"
          className="inline-flex items-center text-xs font-semibold text-muted-foreground hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-md py-1 px-2"
        >
          <ArrowLeft className="size-3.5 mr-1" aria-hidden="true" />
          Quay lại màn hình đăng nhập
        </Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="glass-page min-h-screen flex flex-col justify-between relative overflow-hidden">
      {/* Decorative glass background orbs */}
      <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-primary/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[60%] rounded-full bg-blue-300/15 blur-[120px] pointer-events-none" />

      <SharedNavbar />

      <main className="mx-auto w-full max-w-md px-4 py-12 md:py-20 relative z-10">
        <Card className="glass-panel w-full border-white/70 shadow-2xl shadow-primary/10 rounded-3xl overflow-hidden relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />

          <CardHeader className="space-y-3 pb-6 pt-10 px-8 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-xs">
              <KeyRound className="size-6" aria-hidden="true" />
            </div>
            <CardTitle role="heading" aria-level={1} className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              Đặt Lại Mật Khẩu
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground font-medium leading-relaxed">
              Nhập mật khẩu mới an toàn cho tài khoản NEXEDU của bạn
            </CardDescription>
          </CardHeader>

          <CardContent className="px-8 pb-8">
            <Suspense fallback={<div className="text-sm text-muted-foreground text-center py-6">Đang tải biểu mẫu...</div>}>
              <ResetPasswordForm />
            </Suspense>
          </CardContent>

          <CardFooter className="bg-muted/30 border-t border-border/50 py-4 px-8 justify-center">
            <p className="text-xs text-muted-foreground text-center">
              Nhớ mật khẩu của bạn?{' '}
              <Link href="/login" className="font-semibold text-primary hover:underline">
                Đăng nhập ngay
              </Link>
            </p>
          </CardFooter>
        </Card>
      </main>

      <SharedFooter />
    </div>
  );
}
