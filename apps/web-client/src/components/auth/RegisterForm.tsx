'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { GraduationCap, Loader2, MailCheck, UserPlus } from 'lucide-react';
import { logoutAction, registerAction } from '@/app/actions/auth';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { logout, setUser } from '@/lib/redux/authSlice';
import { useHydrated } from '@/hooks/use-hydrated';
import { PASSWORD_POLICY_HELP_TEXT, registerSchema, type RegisterInput } from '@/lib/schemas/auth.schema';
import { normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { clearGoogleRegisterDraft, readGoogleRegisterDraft } from '@/lib/auth/google-register-draft';
import { saveRegistrationPending } from '@/lib/auth/registration-pending';
import { googleOAuthErrorMessage } from '@/lib/auth/google-auth-ui';
import { mapUiErrorMessage } from '@/lib/ui-notification';
import { GoogleOAuthButton } from './google-oauth-button';
import { PasswordInput } from './PasswordInput';
import { CreatorInvitationForm } from './CreatorInvitationForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast } from '@/components/ui/toast';
import { withAuthSessionLock } from './auth-session-restore';

export default function RegisterForm({ accountType = 'LEARNER' }: { accountType?: 'LEARNER' | 'CREATOR' }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated, isLoading: isAuthLoading, user: currentUser } = useAppSelector((state) => state.auth);
  const isHydrated = useHydrated();
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [googleStarting, setGoogleStarting] = useState(false);
  const [invitationVerified, setInvitationVerified] = useState(false);
  const [invitationExpiresAt, setInvitationExpiresAt] = useState<string | null>(null);
  const [invitationRecoveryNotice, setInvitationRecoveryNotice] = useState('');
  const isCreator = accountType === 'CREATOR';
  const returnTo = normalizeReturnIntent(searchParams.get('returnTo'));
  const oauthError = searchParams.get('oauthError');
  const oauthMessage = googleOAuthErrorMessage(oauthError);

  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', accountType },
  });
  const { getValues, setValue } = form;

  useEffect(() => {
    if (oauthError !== 'cancelled' && oauthError !== 'callback_failed') return;
    try {
      const draft = readGoogleRegisterDraft(window.sessionStorage);
      if (!draft) return;
      setValue('name', draft.name);
      setValue('email', draft.email);
    } catch {
      // OAuth recovery must not block registration if browser storage is unavailable.
    }
  }, [oauthError, setValue]);

  useEffect(() => {
    if (!oauthError) return;
    if (oauthMessage) authToast('error', 'Đăng ký Google chưa hoàn tất', oauthMessage);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('oauthError');
    router.replace(`${pathname}${params.size ? `?${params.toString()}` : ''}`, { scroll: false });
  }, [oauthError, oauthMessage, pathname, router, searchParams]);

  const onSubmit = async (data: RegisterInput) => {
    if (isLoading || googleStarting) return;
    setIsLoading(true);
    setError('');
    let navigationStarted = false;
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await registerAction({ ...data, accountType });
        if (result.success && result.user && result.sessionRevision) {
          dispatch(setUser({
            user: result.user,
            sessionRevision: result.sessionRevision,
            accessTokenExpiresAt: result.accessTokenExpiresAt,
          }));
        }
        return result;
      });

      if (isCreator && result.success && result.user?.role === 'CREATOR' && result.sessionRevision) {
        clearGoogleRegisterDraft(window.sessionStorage);
        navigationStarted = true;
        window.location.replace('/creator/studio');
      } else if (!isCreator && result.success && result.verificationRequired && result.maskedEmail) {
        clearGoogleRegisterDraft(window.sessionStorage);
        saveRegistrationPending(window.sessionStorage, {
          maskedEmail: result.maskedEmail,
          accountType,
          returnTo,
          expiresAt: result.expiresAt,
          resendAvailableAt: result.resendAvailableAt,
        });
        authToast('success', 'Yêu cầu xác minh đã được ghi nhận', `Nếu email nhận được mã, hãy kiểm tra hộp thư ${result.maskedEmail}.`);
        navigationStarted = true;
        router.replace('/verify-email');
      } else {
        const message = result.message || 'Không thể bắt đầu đăng ký. Vui lòng thử lại.';
        setError(message);
        authToast('error', 'Đăng ký chưa thành công', message);
        if (isCreator && [401, 403, 410].includes(result.code ?? 0)) {
          setInvitationVerified(false);
          setInvitationExpiresAt(null);
          setInvitationRecoveryNotice(message);
          form.setValue('password', '');
          form.setValue('confirmPassword', '');
        }
      }
    } catch (cause) {
      const message = mapUiErrorMessage(cause, 'Không thể kết nối đến máy chủ. Vui lòng thử lại.');
      setError(message);
      authToast('error', 'Lỗi đăng ký', message);
    } finally {
      if (!navigationStarted) setIsLoading(false);
    }
  };

  const signOutToCreateCreator = async () => {
    setIsLoading(true);
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await logoutAction();
        dispatch(logout());
        return result;
      });
      authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
        ? 'Phiên đăng nhập đã được kết thúc.'
        : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
      router.replace('/register/creator');
    } finally {
      setIsLoading(false);
    }
  };

  if (isCreator && (!isHydrated || isAuthLoading)) {
    return <div className="flex min-h-64 items-center justify-center" role="status" aria-label="Đang tải"><Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" /></div>;
  }

  if (isCreator && isAuthenticated) {
    return (
      <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_48px_rgba(29,78,216,0.12),0_4px_16px_rgba(0,0,0,0.04)] backdrop-blur-2xl sm:rounded-3xl">
        <CardHeader className="gap-1.5 px-5 pb-3 pt-5 text-left sm:px-6 sm:pt-6">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-xs">
              <GraduationCap className="size-3.5" aria-hidden="true" />
            </div>
            <span className="text-[11px] font-semibold text-indigo-700">Tài khoản Creator</span>
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">Tạo tài khoản Creator riêng</h1>
          <CardDescription className="text-xs leading-relaxed text-slate-600">
            Bạn đang đăng nhập bằng <strong className="text-slate-800">{currentUser?.email || 'một tài khoản NexEdu'}</strong>. Creator cần một email riêng; NexEdu không chuyển đổi hoặc gộp tài khoản hiện tại.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5 px-5 pb-5 sm:px-6 sm:pb-6">
          <Button
            type="button"
            className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-xs font-bold text-white shadow-md transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99]"
            disabled={isLoading}
            aria-label={isLoading ? 'Đang tải' : undefined}
            onClick={() => void signOutToCreateCreator()}
          >
            {isLoading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : 'Đăng xuất để tạo tài khoản Creator'}
          </Button>
          <Button asChild variant="outline" className="h-10 w-full rounded-xl border-slate-200 bg-white/80 text-xs font-semibold hover:bg-slate-50">
            <Link href="/profile">Quay lại tài khoản hiện tại</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isCreator && !invitationVerified) {
    return <CreatorInvitationForm recoveryNotice={invitationRecoveryNotice || undefined} onVerified={(email, expiresAt) => {
      setValue('email', email, { shouldValidate: true });
      setInvitationExpiresAt(expiresAt);
      setInvitationRecoveryNotice('');
      setInvitationVerified(true);
    }} />;
  }

  return (
    <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_48px_rgba(29,78,216,0.12),0_4px_16px_rgba(0,0,0,0.04)] backdrop-blur-2xl sm:rounded-3xl">
      <CardHeader className="gap-1 px-4 pb-2 pt-4 text-left sm:px-6 sm:pt-4.5">
        <div className="flex items-center gap-1.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
            {isCreator ? (
              <GraduationCap className="size-3.5" aria-hidden="true" />
            ) : (
              <UserPlus className="size-3.5" aria-hidden="true" />
            )}
          </div>
          <span className="text-[11px] font-semibold text-blue-700">
            {isCreator ? 'Tài khoản Giảng viên / Creator' : 'Gia nhập NexEdu'}
          </span>
        </div>
        <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
          {isCreator ? 'Tạo tài khoản Creator' : 'Tạo tài khoản'}
        </h1>
        <CardDescription className="text-xs leading-normal text-slate-600">
          {isCreator
            ? 'Lời mời và email đã được xác nhận. Hoàn tất thông tin để tạo tài khoản và mở Creator Studio.'
            : 'Khởi đầu lộ trình học tập được chuẩn hóa và theo dõi tiến độ.'}
        </CardDescription>
        {isCreator && invitationExpiresAt && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Lượt xác nhận có hiệu lực tối đa 15 phút. Nếu hết hạn trước khi hoàn tất, hãy liên hệ Admin để được cấp lại lời mời và mã xác minh mới.
          </p>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-3 px-4 sm:px-6">
        {oauthMessage && <StatusMessage type="error" message={oauthMessage} />}

        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-2.5" aria-busy={isLoading}>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="space-y-1">
                  <FormLabel className="text-[11px] font-semibold text-slate-800">Họ và tên</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="name"
                      placeholder="Nguyễn Văn A"
                      className="h-9.5 rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                      {...field}
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage className="text-[10.5px] font-medium text-destructive" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="space-y-1">
                  <FormLabel className="text-[11px] font-semibold text-slate-800">Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      spellCheck={false}
                      placeholder="ban@example.com"
                      className="h-9.5 rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                      {...field}
                      disabled={isLoading || (isCreator && invitationVerified)}
                    />
                  </FormControl>
                  <FormMessage className="text-[10.5px] font-medium text-destructive" />
                </FormItem>
              )}
            />

            {/* Password inputs: 2-column on sm: screens to save vertical space */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-[11px] font-semibold text-slate-800">Mật khẩu</FormLabel>
                    <FormControl>
                      <PasswordInput
                        autoComplete="new-password"
                        placeholder="Mật khẩu mới"
                        className="h-9.5 rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                        {...field}
                        disabled={isLoading}
                      />
                    </FormControl>
                    <FormDescription className="text-[10px] leading-snug">{PASSWORD_POLICY_HELP_TEXT}</FormDescription>
                    <FormMessage className="text-[10.5px] font-medium text-destructive" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-[11px] font-semibold text-slate-800">Xác nhận mật khẩu</FormLabel>
                    <FormControl>
                      <PasswordInput
                        autoComplete="new-password"
                        placeholder="Nhập lại"
                        className="h-9.5 rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                        {...field}
                        disabled={isLoading}
                      />
                    </FormControl>
                    <FormMessage className="text-[10.5px] font-medium text-destructive" />
                  </FormItem>
                )}
              />
            </div>

            {error && <StatusMessage type="error" message={error} />}

            <Button
              type="submit"
              className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] flex items-center justify-center gap-1.5 mt-1"
              disabled={isLoading || googleStarting || !isHydrated}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  {isCreator ? 'Đang tạo tài khoản…' : 'Đang gửi mã xác minh…'}
                </>
              ) : (
                <>
                  {isCreator ? 'Tạo tài khoản Creator' : 'Gửi mã xác minh'}
                  <MailCheck className="size-3.5" />
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter className="flex flex-col gap-2.5 px-4 pb-3.5 pt-1 sm:px-6 sm:pb-4.5">
        {!isCreator && (
          <>
            <div className="relative w-full">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200/80" />
              </div>
              <div className="relative flex justify-center text-[10.5px] uppercase tracking-wider text-slate-500">
                <span className="bg-white/95 px-2.5 font-semibold backdrop-blur-sm">
                  Hoặc đăng ký với
                </span>
              </div>
            </div>

            <GoogleOAuthButton
              mode="register"
              starting={googleStarting}
              onStartingChange={setGoogleStarting}
              disabled={isLoading}
              returnTo={returnTo}
              getRegisterDraft={() => ({ name: getValues('name'), email: getValues('email') })}
              className="h-9.5 w-full rounded-xl text-xs font-semibold"
            />
          </>
        )}

        <div className="space-y-1 text-center pt-0.5">
          <p className="text-[11.5px] text-slate-600">
            Đã có tài khoản?{' '}
            <Link
              href={withReturnIntent('/login', returnTo || '')}
              className="font-bold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
            >
              Đăng nhập
            </Link>
          </p>

          {!isCreator ? (
            <p className="text-[10.5px] text-slate-500">
              Bạn là giảng viên hoặc chuyên gia?{' '}
              <Link
                href="/contribute"
                className="font-semibold text-indigo-700 hover:text-indigo-800 hover:underline underline-offset-2"
              >
                Gửi hồ sơ Creator
              </Link>
            </p>
          ) : (
            <p className="text-[10.5px] text-slate-500">
              Bạn là học viên?{' '}
              <Link
                href="/register"
                className="font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-2"
              >
                Đăng ký Học viên
              </Link>
            </p>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
