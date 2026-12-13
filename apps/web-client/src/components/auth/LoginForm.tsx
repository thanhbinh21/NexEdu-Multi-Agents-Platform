'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginAction } from '@/app/actions/auth';
import { loginSchema, type LoginFormInput, type LoginInput } from '@/lib/schemas/auth.schema';
import { useAppDispatch } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { setUser } from '@/lib/redux/authSlice';
import { ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import Link from 'next/link';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { mapUiErrorMessage } from '@/lib/ui-notification';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast } from '@/components/ui/toast';
import { loginDestination, normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { googleOAuthErrorMessage } from '@/lib/auth/google-auth-ui';
import { GoogleOAuthButton } from './google-oauth-button';
import { withAuthSessionLock } from './auth-session-restore';

const AUTH_RETURN_INTENT_KEY = 'nexedu.auth.return-intent.v1';

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const isHydrated = useHydrated();
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [googleStarting, setGoogleStarting] = useState(false);
  const queryReturnTo = normalizeReturnIntent(searchParams.get('returnTo'));
  const [returnTo, setReturnTo] = useState<string | null>(queryReturnTo);
  const oauthError = searchParams.get('oauthError');
  const localLogout = searchParams.get('logout') === 'local';

  useEffect(() => {
    if (queryReturnTo) {
      try {
        sessionStorage.setItem(AUTH_RETURN_INTENT_KEY, queryReturnTo);
      } catch {
        window.setTimeout(() => setError('Trình duyệt không thể lưu đường dẫn quay lại. Bạn vẫn có thể đăng nhập và tiếp tục từ trang hiện tại.'), 0);
      }
      window.setTimeout(() => setReturnTo(queryReturnTo), 0);
      return;
    }
    try {
      const storedReturnTo = normalizeReturnIntent(sessionStorage.getItem(AUTH_RETURN_INTENT_KEY));
      window.setTimeout(() => setReturnTo(storedReturnTo), 0);
    } catch {
      window.setTimeout(() => setReturnTo(null), 0);
    }
  }, [queryReturnTo]);

  useEffect(() => {
    if (localLogout) {
      authToast('warning', 'Đã đăng xuất', 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
    }
    if (!oauthError && !localLogout) return;
    if (oauthError) {
      const message = googleOAuthErrorMessage(oauthError);
      if (message) authToast('error', 'Đăng nhập Google chưa hoàn tất', message);
    }
    const params = new URLSearchParams(searchParams.toString());
    if (oauthError) params.delete('oauthError');
    if (localLogout) params.delete('logout');
    router.replace(`${window.location.pathname}${params.size ? `?${params.toString()}` : ''}`, { scroll: false });
  }, [localLogout, oauthError, router, searchParams]);

  const form = useForm<LoginFormInput, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });
  const rememberMe = useWatch({ control: form.control, name: 'rememberMe' });
  const formBusy = !isHydrated || isLoading;

  const onSubmit = async (data: LoginInput) => {
    if (isLoading || googleStarting) return;
    setIsLoading(true);
    setError('');
    let navigationStarted = false;

    try {
      const result = await withAuthSessionLock(async () => {
        const result = await loginAction(data);
        if (result.success && result.user && result.sessionRevision) {
          dispatch(setUser({
            user: result.user,
            sessionRevision: result.sessionRevision,
            accessTokenExpiresAt: result.accessTokenExpiresAt,
          }));
        }
        return result;
      });

      if (result.success && result.user && result.sessionRevision) {
        const user = result.user;
        authToast('success', 'Đăng nhập thành công', `Chào mừng ${user.name}!`);

        const redirectPath = loginDestination(user.role, returnTo);
        try {
          sessionStorage.removeItem(AUTH_RETURN_INTENT_KEY);
        } catch {
          // A blocked storage API must not prevent a completed login.
        }

        navigationStarted = true;
        router.replace(redirectPath);
      } else {
        const msg = result.message || 'Tài khoản hoặc mật khẩu không chính xác.';
        setError(msg);
        authToast('error', 'Đăng nhập thất bại', msg);
      }
    } catch (err) {
      const msg = mapUiErrorMessage(err, 'Lỗi kết nối máy chủ. Vui lòng thử lại.');
      setError(msg);
      authToast('error', 'Lỗi đăng nhập', msg);
    } finally {
      if (!navigationStarted) setIsLoading(false);
    }
  };

  const oauthMessage = googleOAuthErrorMessage(oauthError);

  return (
    <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_48px_rgba(29,78,216,0.12),0_4px_16px_rgba(0,0,0,0.04)] backdrop-blur-2xl sm:rounded-3xl">
      <CardHeader className="gap-1 px-4 pb-2 pt-4 text-left sm:px-6 sm:pt-4.5">
        <div className="flex items-center gap-1.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
            <KeyRound className="size-3.5" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-semibold text-blue-700">Tài khoản học tập</span>
        </div>
        <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">Đăng nhập</h1>
        <CardDescription className="text-xs leading-normal text-slate-600">
          Tiếp tục lộ trình học tập và làm chủ kỹ năng công nghệ.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 px-4 sm:px-6">
        {oauthMessage ? <StatusMessage type="error" message={oauthMessage} /> : null}

        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-3" aria-busy={formBusy}>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="space-y-1">
                  <FormLabel className="text-[11.5px] font-semibold text-slate-800">Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="username"
                      spellCheck={false}
                      placeholder="nhapemail@domain.com"
                      className="h-10 rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                      {...field}
                      disabled={formBusy}
                    />
                  </FormControl>
                  <FormMessage className="text-[10.5px] font-medium text-destructive" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="space-y-1">
                  <div className="flex items-center justify-between">
                    <FormLabel className="text-[11.5px] font-semibold text-slate-800">Mật khẩu</FormLabel>
                    <Link
                      href="/forgot-password"
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-2"
                    >
                      Quên mật khẩu?
                    </Link>
                  </div>
                  <FormControl>
                    <PasswordInput
                      autoComplete="current-password"
                      placeholder="Nhập mật khẩu của bạn"
                      className="h-10 rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs shadow-xs transition-all placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
                      {...field}
                      disabled={formBusy}
                    />
                  </FormControl>
                  <FormMessage className="text-[10.5px] font-medium text-destructive" />
                </FormItem>
              )}
            />

            <div className="flex items-center justify-between pt-0.5">
              <FormField
                control={form.control}
                name="rememberMe"
                render={({ field }) => (
                  <label htmlFor="rememberMe" className="group flex cursor-pointer items-center gap-2">
                    <input
                      id="rememberMe"
                      type="checkbox"
                      disabled={formBusy}
                      checked={field.value}
                      onChange={(event) => field.onChange(event.target.checked)}
                      className="size-3.5 rounded-sm border-slate-300 text-blue-600 transition-all focus:ring-blue-500 disabled:opacity-50"
                    />
                    <span className="text-[11px] font-medium text-slate-600 transition-colors group-hover:text-slate-900">
                      Ghi nhớ tài khoản trên trình duyệt này
                    </span>
                  </label>
                )}
              />
            </div>

            {error && <StatusMessage type="error" message={error} />}

            <Button
              type="submit"
              className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] flex items-center justify-center gap-1.5 mt-1"
              disabled={formBusy || googleStarting}
              aria-label={isLoading ? 'Đang tải' : undefined}
            >
              {isLoading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  Đăng nhập
                  <ArrowRight className="size-3.5" />
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter className="flex flex-col gap-2.5 px-4 pb-3.5 pt-1 sm:px-6 sm:pb-4.5">
        <div className="relative w-full">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-slate-200/80" />
          </div>
          <div className="relative flex justify-center text-[10.5px] uppercase tracking-wider text-slate-500">
            <span className="bg-white/95 px-2.5 font-semibold backdrop-blur-sm">
              Hoặc tiếp tục với
            </span>
          </div>
        </div>

        <GoogleOAuthButton
          mode="login"
          starting={googleStarting}
          onStartingChange={setGoogleStarting}
          returnTo={returnTo}
          rememberMe={rememberMe}
          disabled={isLoading}
          className="h-9.5 w-full rounded-xl text-xs font-semibold"
        />

        <div className="text-center pt-0.5">
          <p className="text-[11.5px] text-slate-600">
            Chưa có tài khoản?{' '}
            <Link
              href={withReturnIntent('/register', returnTo || '')}
              className="font-bold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
            >
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}
