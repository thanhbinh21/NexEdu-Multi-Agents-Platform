'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, KeyRound, Loader2, MailCheck, ShieldCheck } from 'lucide-react';
import {
  changePasswordAction,
  getSecurityStateAction,
  reauthenticateAction,
  requestEmailVerificationAction,
  requestPasswordSetupAction,
  resendAccountEmailVerificationAction,
  refreshSessionIfNeededAction,
  startGoogleLinkAction,
  startGoogleReauthenticationAction,
  verifyAccountEmailAction,
} from '@/app/actions/auth';
import { useAppDispatch, useAppSelector, useAppStore } from '@/lib/redux/hooks';
import { logout } from '@/lib/redux/authSlice';
import { logoutAction } from '@/app/actions/auth';
import { googleOAuthErrorMessage, googleOAuthSuccessMessage } from '@/lib/auth/google-auth-ui';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { PASSWORD_POLICY_HELP_TEXT } from '@/lib/schemas/auth.schema';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SessionHistoryPanel } from './SessionHistoryPanel';
import { AuthSessionLockUnavailable, withAuthSessionLock, withVerifiedAuthSession } from '@/components/auth/auth-session-restore';

type SecurityState = {
  emailVerifiedAt: string | null;
  legacyAuthAllowed: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
};

type EmailChallenge = { maskedEmail: string; expiresAt: string; resendAvailableAt: string };

function remainingSeconds(value: string | undefined, now: number): number {
  if (!value || !now) return 0;
  const deadline = Date.parse(value);
  return Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}

export function SecurityPanel() {
  const { user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const oauthError = searchParams.get('oauthError');
  const oauthStatus = searchParams.get('oauthStatus');
  const [security, setSecurity] = useState<SecurityState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(0);
  const [setupMessage, setSetupMessage] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailChallenge, setEmailChallenge] = useState<EmailChallenge | null>(null);
  const [emailCode, setEmailCode] = useState('');
  const [passwordReauthReady, setPasswordReauthReady] = useState(false);
  const [oauthReauthReady] = useState(() => oauthStatus === 'google_reauthenticated');
  const reauthReady = passwordReauthReady || oauthReauthReady;
  const [reauthPassword, setReauthPassword] = useState('');
  const mountedRef = useRef(false);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getSecurityStateAction();
      if (!mountedRef.current) return;
      if (result.success && result.data) {
        setSecurity(result.data);
      } else {
        setError(result.message || 'Không thể tải cài đặt bảo mật. Hãy thử lại.');
      }
    } catch {
      if (!mountedRef.current) return;
      setError('Không thể tải cài đặt bảo mật. Hãy thử lại.');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
    getSecurityStateAction().then((result) => {
      if (!active) return;
      if (result.success && result.data) setSecurity(result.data);
      else setError(result.message || 'Không thể tải cài đặt bảo mật. Hãy thử lại.');
    }).catch(() => {
      if (active) setError('Không thể tải cài đặt bảo mật. Hãy thử lại.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; mountedRef.current = false; };
  }, []);
  useEffect(() => {
    const initialTick = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearTimeout(initialTick); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    const errorMessage = googleOAuthErrorMessage(oauthError);
    if (errorMessage) authToast('error', 'Xác thực Google chưa hoàn tất', errorMessage);
    if (oauthStatus === 'google_reauthenticated') {
      authToast('success', 'Đã xác nhận tài khoản', 'Tiếp tục để liên kết Google với tài khoản này.');
    } else {
      const successMessage = googleOAuthSuccessMessage(oauthStatus);
      if (successMessage) authToast('success', 'Cài đặt Google đã cập nhật', successMessage);
    }
    if (!oauthError && !oauthStatus) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('oauthError');
    params.delete('oauthStatus');
    router.replace(`${pathname}${params.size ? `?${params.toString()}` : ''}`, { scroll: false });
  }, [oauthError, oauthStatus, pathname, router, searchParams]);

  const handlePasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setBusy(true);
    try {
      const result = await changePasswordAction(currentPassword, newPassword);
      if (!result.success) {
        setError(result.message || 'Không thể đổi mật khẩu.');
        authToast('error', 'Chưa thể đổi mật khẩu', result.message);
        return;
      }
      authToast('success', 'Đã đổi mật khẩu', 'Đăng nhập lại bằng mật khẩu mới để tiếp tục.');
      try {
        await withAuthSessionLock(async () => {
          await logoutAction();
          dispatch(logout());
        });
      } catch (error) {
        if (error instanceof AuthSessionLockUnavailable) {
          await logoutAction();
          dispatch(logout());
        } else {
          throw error;
        }
      }
      router.replace('/login');
    } catch {
      const message = 'Không thể đổi mật khẩu. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể đổi mật khẩu', message);
    } finally {
      setBusy(false);
    }
  };

  const sendPasswordSetup = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await requestPasswordSetupAction();
      if (!result.success) {
        setError(result.message || 'Chưa thể gửi hướng dẫn thiết lập mật khẩu.');
        authToast('error', 'Chưa thể thiết lập mật khẩu', result.message);
        return;
      }
      setSetupMessage(result.message || 'Nếu tài khoản phù hợp, hướng dẫn thiết lập sẽ được gửi đến email của bạn.');
      authToast('success', 'Đã nhận yêu cầu', result.message);
    } catch {
      const message = 'Chưa thể gửi hướng dẫn thiết lập mật khẩu. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể thiết lập mật khẩu', message);
    } finally {
      setBusy(false);
    }
  };

  const startEmailVerification = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await requestEmailVerificationAction();
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa thể gửi mã xác minh email.');
        authToast('error', 'Chưa thể xác minh email', result.message);
        return;
      }
      setEmailChallenge(result.data);
      setEmailCode('');
      setNow(Date.now());
      authToast('success', 'Yêu cầu xác minh đã được ghi nhận', `Nếu email nhận được mã, hãy kiểm tra hộp thư ${result.data.maskedEmail}.`);
    } catch {
      const message = 'Chưa thể gửi mã xác minh email. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể xác minh email', message);
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(emailCode)) {
      setError('Nhập mã xác minh gồm 6 chữ số.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await verifyAccountEmailAction(emailCode);
      if (!result.success) {
        setError(result.message || 'Mã xác minh không hợp lệ hoặc đã hết hạn.');
        authToast('error', 'Chưa thể xác minh email', result.message);
        return;
      }
      setSecurity((current) => current ? { ...current, emailVerifiedAt: result.data?.emailVerifiedAt || new Date().toISOString() } : current);
      setEmailChallenge(null);
      setEmailCode('');
      authToast('success', 'Email đã được xác minh', 'Địa chỉ email của tài khoản NexEdu đã được xác minh.');
    } catch {
      const message = 'Không thể xác minh email lúc này. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể xác minh email', message);
    } finally {
      setBusy(false);
    }
  };

  const resendEmailVerification = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await resendAccountEmailVerificationAction();
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa thể gửi lại mã xác minh.');
        authToast('error', 'Chưa thể gửi mã', result.message);
        return;
      }
      setEmailChallenge((current) => current ? { ...current, ...result.data! } : current);
      setNow(Date.now());
      authToast('success', 'Đã yêu cầu mã mới', 'Nếu email nhận được mã, hãy kiểm tra hộp thư đến.');
    } catch {
      const message = 'Chưa thể gửi lại mã xác minh. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể gửi mã', message);
    } finally {
      setBusy(false);
    }
  };

  const startLink = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await withVerifiedAuthSession(
        store,
        refreshSessionIfNeededAction,
        () => startGoogleLinkAction('/profile?tab=security'),
      );
      if (!result.success || !result.authorizationUrl) {
        setError(result.message || 'Chưa thể bắt đầu liên kết Google.');
        authToast('error', 'Chưa thể liên kết Google', result.message);
        return;
      }
      window.location.assign(result.authorizationUrl);
    } catch {
      const message = 'Chưa thể bắt đầu liên kết Google. Tài khoản hiện tại vẫn được giữ nguyên.';
      setError(message);
      authToast('error', 'Chưa thể liên kết Google', message);
    } finally {
      setBusy(false);
    }
  };

  const confirmPasswordForLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await reauthenticateAction(reauthPassword);
      if (!result.success) {
        setError(result.message || 'Không thể xác nhận mật khẩu.');
        authToast('error', 'Chưa thể xác nhận lại', result.message);
        return;
      }
      setPasswordReauthReady(true);
      setReauthPassword('');
      authToast('success', 'Đã xác nhận lại', 'Bây giờ bạn có thể tiếp tục liên kết Google.');
    } catch {
      const message = 'Không thể xác nhận mật khẩu. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể xác nhận lại', message);
    } finally {
      setBusy(false);
    }
  };

  const startGoogleReauth = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await withVerifiedAuthSession(
        store,
        refreshSessionIfNeededAction,
        startGoogleReauthenticationAction,
      );
      if (!result.success || !result.authorizationUrl) {
        setError(result.message || 'Chưa thể xác nhận tài khoản Google.');
        authToast('error', 'Chưa thể xác nhận lại', result.message);
        return;
      }
      window.location.assign(result.authorizationUrl);
    } catch {
      const message = 'Chưa thể xác nhận tài khoản Google. Vui lòng thử lại.';
      setError(message);
      authToast('error', 'Chưa thể xác nhận lại', message);
    } finally {
      setBusy(false);
    }
  };

  const resendSeconds = remainingSeconds(emailChallenge?.resendAvailableAt, now);
  const expirySeconds = remainingSeconds(emailChallenge?.expiresAt, now);

  return (
    <div className="space-y-5">
      {error && !security ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1"><StatusMessage type="error" message={error} /></div>
          <Button type="button" variant="outline" className="rounded-xl" disabled={loading} onClick={() => void loadSecurity()}>
            {loading ? 'Đang tải…' : 'Thử lại'}
          </Button>
        </div>
      ) : error ? <StatusMessage type="error" message={error} /> : null}
      {loading ? <p role="status" className="text-sm text-muted-foreground">Đang tải cài đặt bảo mật…</p> : null}

      <Card className="auth-glass-panel glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-5 pb-3 sm:p-6 sm:pb-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><MailCheck className="size-5" aria-hidden="true" /></div>
            <div className="space-y-1">
              <CardTitle className="text-lg font-bold">Email</CardTitle>
              <CardDescription>{user?.email}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-2 sm:p-6 sm:pt-2">
          {security?.emailVerifiedAt ? (
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-700"><CheckCircle2 className="size-4" aria-hidden="true" />Email đã được xác minh.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Xác minh email để hoàn thiện bảo mật tài khoản.</p>
              {emailChallenge ? (
                <form onSubmit={verifyEmail} className="space-y-3" aria-busy={busy}>
                  <p className="text-sm">Mã đã gửi đến <strong>{emailChallenge.maskedEmail}</strong>.</p>
                  <Input
                    aria-label="Mã xác minh email"
                    value={emailCode}
                    onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    className="h-12 rounded-xl bg-white/70 font-mono tracking-[0.3em]"
                    disabled={busy || expirySeconds === 0}
                  />
                  <p className="text-xs text-muted-foreground">{expirySeconds > 0 ? `Mã hết hạn sau ${Math.floor(expirySeconds / 60)}:${String(expirySeconds % 60).padStart(2, '0')}.` : 'Mã đã hết hạn. Hãy yêu cầu mã mới.'}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" className="rounded-xl" disabled={busy || emailCode.length !== 6 || expirySeconds === 0}>Xác minh email</Button>
                    {expirySeconds > 0 ? (
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => void resendEmailVerification()} disabled={busy || resendSeconds > 0}>
                        {resendSeconds > 0 ? `Gửi lại sau ${resendSeconds}s` : 'Gửi lại mã'}
                      </Button>
                    ) : (
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => void startEmailVerification()} disabled={busy}>Yêu cầu mã mới</Button>
                    )}
                  </div>
                </form>
              ) : (
                <Button type="button" variant="outline" className="rounded-xl" disabled={busy || loading || !security} onClick={() => void startEmailVerification()}>
                  Gửi mã xác minh
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card className="auth-glass-panel glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-5 pb-3 sm:p-6 sm:pb-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><KeyRound className="size-5" aria-hidden="true" /></div>
            <div className="space-y-1"><CardTitle className="text-lg font-bold">Mật khẩu</CardTitle><CardDescription>{security?.hasPassword ? 'Đổi mật khẩu tài khoản của bạn.' : 'Tài khoản này chưa có mật khẩu.'}</CardDescription></div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-2 sm:p-6 sm:pt-2">
          {!security?.hasPassword ? (
            <>
              {setupMessage && <StatusMessage type="success" message={setupMessage} />}
              <p className="text-sm text-muted-foreground">Bạn có thể yêu cầu hướng dẫn thiết lập mật khẩu cho email tài khoản.</p>
              <Button type="button" variant="outline" className="rounded-xl" disabled={busy || loading || !security} onClick={() => void sendPasswordSetup()}>Gửi hướng dẫn thiết lập mật khẩu</Button>
            </>
          ) : (
            <form onSubmit={handlePasswordChange} className="space-y-3" aria-busy={busy}>
              <div className="space-y-2"><label htmlFor="current-password" className="text-sm font-medium">Mật khẩu hiện tại</label><PasswordInput id="current-password" name="currentPassword" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="h-11 rounded-xl bg-white/70" required disabled={busy} /></div>
              <div className="space-y-2"><label htmlFor="new-password" className="text-sm font-medium">Mật khẩu mới</label><PasswordInput id="new-password" name="newPassword" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="h-11 rounded-xl bg-white/70" required disabled={busy} /><p className="text-xs text-muted-foreground">{PASSWORD_POLICY_HELP_TEXT}</p></div>
              <div className="space-y-2"><label htmlFor="confirm-new-password" className="text-sm font-medium">Xác nhận mật khẩu mới</label><PasswordInput id="confirm-new-password" name="confirmNewPassword" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-11 rounded-xl bg-white/70" required disabled={busy} /></div>
              <Button type="submit" className="rounded-xl" disabled={busy || !currentPassword || !newPassword || !confirmPassword}>{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang cập nhật…</> : 'Đổi mật khẩu'}</Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card className="auth-glass-panel glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-5 pb-3 sm:p-6 sm:pb-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" aria-hidden="true" /></div>
            <div className="space-y-1"><CardTitle className="text-lg font-bold">Google</CardTitle><CardDescription>Liên kết Google với tài khoản NexEdu đang đăng nhập.</CardDescription></div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-2 sm:p-6 sm:pt-2">
          {loading || !security ? (
            <p role={loading ? 'status' : 'alert'} className="text-sm text-muted-foreground">{loading ? 'Đang tải trạng thái Google…' : 'Chưa thể xác định trạng thái Google. Hãy thử tải lại cài đặt bảo mật.'}</p>
          ) : security.googleLinked ? (
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-700"><CheckCircle2 className="size-4" aria-hidden="true" />Google đã liên kết với tài khoản này.</p>
          ) : reauthReady ? (
            <>
              <p className="text-sm text-muted-foreground">Xác nhận lại đã hoàn tất. Tiếp tục đến Google để liên kết tài khoản.</p>
              <Button type="button" className="rounded-xl" disabled={busy} onClick={() => void startLink()}>{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang chuyển…</> : 'Tiếp tục liên kết Google'}</Button>
            </>
          ) : security?.hasPassword ? (
            <form onSubmit={confirmPasswordForLink} className="space-y-3" aria-busy={busy}>
              <p className="text-sm text-muted-foreground">Nhập mật khẩu hiện tại để xác nhận danh tính trước khi liên kết.</p>
              <PasswordInput aria-label="Mật khẩu để xác nhận liên kết Google" autoComplete="current-password" value={reauthPassword} onChange={(event) => setReauthPassword(event.target.value)} className="h-11 rounded-xl bg-white/70" required disabled={busy} />
              <Button type="submit" variant="outline" className="rounded-xl" disabled={busy || !reauthPassword}>{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang xác nhận…</> : 'Xác nhận mật khẩu'}</Button>
            </form>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Tài khoản không có mật khẩu. Xác nhận lại bằng Google trước khi liên kết.</p>
              <Button type="button" variant="outline" className="rounded-xl" disabled={busy} onClick={() => void startGoogleReauth()}>{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang chuyển…</> : 'Xác nhận bằng Google'}</Button>
            </>
          )}
        </CardContent>
      </Card>

      <SessionHistoryPanel
        key={user?.id ?? 'signed-out'}
        accountId={user?.id ?? null}
        securityLoaded={Boolean(security)}
        hasPassword={security?.hasPassword ?? false}
        googleLinked={security?.googleLinked ?? false}
        googleReauthenticated={oauthStatus === 'google_reauthenticated'}
      />
    </div>
  );
}
