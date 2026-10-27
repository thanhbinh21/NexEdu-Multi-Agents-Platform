'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound, Loader2, Mail } from 'lucide-react';
import { requestPasswordResetAction } from '@/app/actions/auth';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { RecoveryShowcase } from '@/components/auth/AuthVisualShowcase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast } from '@/components/ui/toast';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await requestPasswordResetAction(email);
      if (!result.success) {
        const message = result.message || 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.';
        setError(message);
        authToast('error', 'Chưa thể gửi yêu cầu', message);
        return;
      }
      setSubmitted(true);
      authToast('success', 'Yêu cầu đã được ghi nhận', 'Nếu thông tin phù hợp, hướng dẫn đặt lại mật khẩu sẽ được gửi đến email.');
    } catch {
      const message = 'Không thể kết nối đến máy chủ. Vui lòng thử lại sau.';
      setError(message);
      authToast('error', 'Chưa thể gửi yêu cầu', message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPageLayout
      showcase={<RecoveryShowcase />}
      tagline="Lấy lại quyền truy cập an toàn"
      description="Nhập email tài khoản để nhận hướng dẫn đặt lại mật khẩu bảo vệ lộ trình học."
      headerAction={{
        href: '/login',
        label: 'Đăng nhập',
        text: 'Nhớ mật khẩu?',
      }}
    >
      <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_48px_rgba(29,78,216,0.12),0_4px_16px_rgba(0,0,0,0.04)] backdrop-blur-2xl sm:rounded-3xl">
        <CardHeader className="gap-2 px-5 pb-4 pt-5 text-left sm:px-7 sm:pt-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <KeyRound className="size-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-semibold text-blue-700">Khôi phục quyền truy cập</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Quên mật khẩu</h1>
          <CardDescription className="text-xs leading-relaxed text-slate-600 sm:text-sm">
            Nhập địa chỉ email tài khoản NexEdu của bạn.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 px-5 pb-6 sm:px-7 sm:pb-7">
          {submitted ? (
            <div className="space-y-4">
              <StatusMessage type="success" message="Nếu thông tin phù hợp, hướng dẫn đặt lại mật khẩu sẽ được gửi đến email." />
              <Button asChild className="h-11 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-md">
                <Link href="/login">Quay lại đăng nhập</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
              {error && <StatusMessage type="error" message={error} />}
              <div className="space-y-1.5">
                <label htmlFor="recovery-email" className="text-xs font-semibold text-slate-800">Email</label>
                <Input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nhapemail@domain.com"
                  className="h-11 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 text-sm shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                  disabled={busy}
                />
              </div>
              <Button
                type="submit"
                className="h-11 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99]"
                disabled={busy || !email.trim()}
              >
                {busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang gửi…</> : 'Gửi hướng dẫn'}
              </Button>
            </form>
          )}
          <div className="pt-1 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Quay lại đăng nhập
            </Link>
          </div>
        </CardContent>
      </Card>
    </AuthPageLayout>
  );
}
