'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { confirmPasswordResetAction } from '@/app/actions/auth';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { RecoveryShowcase } from '@/components/auth/AuthVisualShowcase';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast } from '@/components/ui/toast';
import { PASSWORD_POLICY_HELP_TEXT, newPasswordSchema } from '@/lib/schemas/auth.schema';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) {
      setError('Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.');
      return;
    }
    const parsed = newPasswordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Mật khẩu chưa đáp ứng yêu cầu.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const result = await confirmPasswordResetAction(token, password);
      if (!result.success) {
        const message = result.message || 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.';
        setError(message);
        authToast('error', 'Chưa thể đặt lại mật khẩu', message);
        return;
      }
      setSuccess(true);
      window.history.replaceState(window.history.state, '', '/reset-password?completed=1');
      authToast('success', 'Mật khẩu đã được cập nhật', 'Đăng nhập bằng mật khẩu mới để tiếp tục.');
    } catch {
      const message = 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể đặt lại mật khẩu', message);
    } finally {
      setBusy(false);
    }
  };

  if (success) {
    return (
      <div className="space-y-4">
        <StatusMessage type="success" message="Mật khẩu đã được cập nhật. Đăng nhập bằng mật khẩu mới để tiếp tục." />
        <Button asChild className="h-11 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-md">
          <Link href="/login">Đến trang đăng nhập</Link>
        </Button>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <StatusMessage type="error" message="Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới." />
        <Button asChild variant="outline" className="h-11 w-full rounded-xl border-slate-200 text-sm font-semibold">
          <Link href="/forgot-password">Yêu cầu liên kết mới</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
      {error && <StatusMessage type="error" message={error} />}
      <div className="space-y-1.5">
        <label htmlFor="new-password" className="text-xs font-semibold text-slate-800">Mật khẩu mới</label>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Nhập mật khẩu mới"
          className="h-11 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 text-sm shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
          disabled={busy}
        />
        <p className="text-[11px] text-slate-500">{PASSWORD_POLICY_HELP_TEXT}</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="confirm-password" className="text-xs font-semibold text-slate-800">Xác nhận mật khẩu</label>
        <PasswordInput
          id="confirm-password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Nhập lại mật khẩu mới"
          className="h-11 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 text-sm shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
          disabled={busy}
        />
      </div>
      <Button
        type="submit"
        className="h-11 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99]"
        disabled={busy}
      >
        {busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang cập nhật…</> : 'Lưu mật khẩu mới'}
      </Button>
      <div className="pt-1 text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Quay lại đăng nhập
        </Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthPageLayout
      showcase={<RecoveryShowcase />}
      tagline="Đặt mật khẩu mới"
      description="Tạo mật khẩu mạnh để bảo vệ tài khoản và toàn bộ tiến độ học tập NexEdu."
      headerAction={{
        href: '/login',
        label: 'Đăng nhập',
        text: 'Đã nhớ mật khẩu?',
      }}
    >
      <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_48px_rgba(29,78,216,0.12),0_4px_16px_rgba(0,0,0,0.04)] backdrop-blur-2xl sm:rounded-3xl">
        <CardHeader className="gap-2 px-5 pb-4 pt-5 text-left sm:px-7 sm:pt-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <KeyRound className="size-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-semibold text-blue-700">Thiết lập bảo mật</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Đặt lại mật khẩu</h1>
          <CardDescription className="text-xs leading-relaxed text-slate-600 sm:text-sm">
            Chọn mật khẩu mới an toàn cho tài khoản NexEdu của bạn.
          </CardDescription>
        </CardHeader>

        <CardContent className="px-5 pb-6 sm:px-7 sm:pb-7">
          <Suspense fallback={<div className="py-8 text-center text-xs text-slate-500">Đang tải biểu mẫu…</div>}>
            <ResetPasswordForm />
          </Suspense>
        </CardContent>
      </Card>
    </AuthPageLayout>
  );
}
