'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, MailCheck } from 'lucide-react';
import { cancelRegistrationAction, resendRegistrationEmailAction, verifyRegistrationEmailAction } from '@/app/actions/auth';
import { clearRegistrationPending, readRegistrationPending, saveRegistrationPending, type RegistrationPending } from '@/lib/auth/registration-pending';
import { loginDestination } from '@/lib/return-intent';
import { useAppDispatch } from '@/lib/redux/hooks';
import { setUser } from '@/lib/redux/authSlice';
import { authToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { withAuthSessionLock } from './auth-session-restore';

function secondsUntil(value: string | undefined, now: number): number {
  if (!value || !now) return 0;
  const deadline = Date.parse(value);
  return Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}

export function EmailVerificationForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [pending, setPending] = useState<RegistrationPending | null>(null);
  const [now, setNow] = useState(0);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const codeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      try { setPending(readRegistrationPending(window.sessionStorage)); } catch { setPending(null); }
      setNow(Date.now());
    }, 0);
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, []);

  const resendSeconds = secondsUntil(pending?.resendAvailableAt, now);
  const expiresSeconds = secondsUntil(pending?.expiresAt, now);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code)) {
      setError('Nhập mã xác minh gồm 6 chữ số.');
      codeInputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await verifyRegistrationEmailAction(code);
        if (result.success && result.user && result.sessionRevision) {
          dispatch(setUser({
            user: result.user,
            sessionRevision: result.sessionRevision,
            accessTokenExpiresAt: result.accessTokenExpiresAt,
          }));
        }
        return result;
      });
      if (!result.success || !result.user || !result.sessionRevision) {
        if (result.code === 401) setExpired(true);
        setError(result.message || 'Mã xác minh không hợp lệ hoặc đã hết hạn.');
        authToast('error', 'Chưa thể xác minh email', result.message || 'Hãy kiểm tra lại mã và thử lại.');
        return;
      }

      clearRegistrationPending(window.sessionStorage);
      authToast('success', 'Email đã được xác minh', 'Tài khoản NexEdu của bạn đã sẵn sàng.');
      router.replace(pending?.accountType === 'CREATOR' ? '/creator/apply' : loginDestination(result.user.role, pending?.returnTo));
    } catch {
      const message = 'Không thể xác minh email lúc này. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể xác minh email', message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await resendRegistrationEmailAction();
      if (!result.success || !result.data) {
        if (result.code === 401) setExpired(true);
        setError(result.message || 'Chưa thể gửi lại mã xác minh.');
        authToast('error', 'Chưa thể gửi mã', result.message || 'Vui lòng thử lại sau.');
        return;
      }
      setPending((current) => {
        if (!current) return current;
        const updated = { ...current, expiresAt: result.data!.expiresAt, resendAvailableAt: result.data!.resendAvailableAt };
        saveRegistrationPending(window.sessionStorage, updated);
        return updated;
      });
      setNow(Date.now());
      setExpired(false);
      authToast('success', 'Đã yêu cầu mã mới', 'Nếu email nhận được mã, hãy kiểm tra hộp thư đến.');
    } catch {
      const message = 'Chưa thể gửi lại mã xác minh. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể gửi mã', message);
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = async () => {
    setBusy(true);
    try {
      await cancelRegistrationAction();
      clearRegistrationPending(window.sessionStorage);
      const destination = pending?.accountType === 'CREATOR' ? '/register/creator' : '/register';
      router.replace(pending?.returnTo ? `${destination}?returnTo=${encodeURIComponent(pending.returnTo)}` : destination);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_48px_rgba(29,78,216,0.12),0_4px_16px_rgba(0,0,0,0.04)] backdrop-blur-2xl sm:rounded-3xl">
      <CardHeader className="gap-2 px-5 pb-4 pt-5 text-left sm:px-7 sm:pt-6">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
            <MailCheck className="size-4" aria-hidden="true" />
          </div>
          <span className="text-xs font-semibold text-blue-700">Xác thực tài khoản</span>
        </div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Xác minh email</h1>
        <CardDescription className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          Nhập mã 6 chữ số nếu email nhận được: <strong className="font-semibold text-slate-800">{pending?.maskedEmail || 'Hãy kiểm tra địa chỉ email bạn vừa nhập.'}</strong> (Mã gồm cả số 0 ở đầu nếu có).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 px-5 sm:px-7">
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <div className="space-y-1.5">
            <label htmlFor="verification-code" className="text-xs font-semibold text-slate-800">
              Mã xác minh (6 chữ số)
            </label>
            <Input
              ref={codeInputRef}
              id="verification-code"
              value={code}
              onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              aria-invalid={Boolean(error)}
              aria-describedby={`verification-code-help${error ? ' verification-code-error' : ''}`}
              className="h-13 rounded-xl border border-slate-200/90 bg-white/95 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 shadow-xs focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
              disabled={busy || expired}
            />
            {error && <div id="verification-code-error"><StatusMessage type="error" message={error} /></div>}
            <p id="verification-code-help" className="text-xs text-slate-500">
              {expiresSeconds > 0
                ? `Mã hết hạn sau ${Math.floor(expiresSeconds / 60)}:${String(expiresSeconds % 60).padStart(2, '0')}.`
                : 'Mã có thời hạn. Yêu cầu mã mới nếu mã này đã hết hạn.'}
            </p>
          </div>
          <Button
            type="submit"
            className="h-11 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99]"
            disabled={busy || expired || code.length !== 6}
          >
            {busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang xác minh…</> : 'Xác minh email'}
          </Button>
        </form>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="h-10.5 flex-1 rounded-xl border-slate-200 text-xs font-semibold hover:bg-slate-50"
            onClick={() => void resend()}
            disabled={busy || resendSeconds > 0 || expired}
          >
            {resendSeconds > 0 ? `Gửi lại mã sau ${resendSeconds}s` : 'Gửi lại mã'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-10.5 flex-1 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900"
            onClick={() => void changeEmail()}
            disabled={busy}
          >
            Thay đổi email
          </Button>
        </div>
        {expired && <p className="text-xs text-destructive">Yêu cầu xác minh đã hết hạn. Hãy đăng ký lại để tiếp tục.</p>}
      </CardContent>

      <CardFooter className="px-5 pb-6 pt-1 text-xs text-slate-500 sm:px-7 sm:pb-7">
        <Link href="/login" className="font-semibold text-blue-700 hover:text-blue-800 hover:underline">
          Quay lại đăng nhập
        </Link>
      </CardFooter>
    </Card>
  );
}
