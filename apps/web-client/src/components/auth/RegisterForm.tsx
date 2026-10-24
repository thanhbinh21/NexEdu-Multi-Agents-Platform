'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { logoutAction, registerAction } from '@/app/actions/auth';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { logout, setUser } from '@/lib/redux/authSlice';
import { useHydrated } from '@/hooks/use-hydrated';
import { Loader2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { registerSchema, type RegisterInput } from '@/lib/schemas/auth.schema';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { mapUiErrorMessage } from '@/lib/ui-notification';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { loginDestination, normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { GoogleOAuthButton } from './google-oauth-button';
import { googleOAuthErrorMessage } from '@/lib/auth/google-auth-ui';
import { clearGoogleRegisterDraft, readGoogleRegisterDraft } from '@/lib/auth/google-register-draft';

export default function RegisterForm({ accountType = 'LEARNER' }: { accountType?: 'LEARNER' | 'CREATOR' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated, isLoading: isAuthLoading, user: currentUser } = useAppSelector((state) => state.auth);
  const isHydrated = useHydrated();
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const isCreatorRegistration = accountType === 'CREATOR';
  const oauthError = searchParams.get('oauthError');
  const oauthMessage = googleOAuthErrorMessage(oauthError);

  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      accountType,
    },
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

  const onSubmit = async (data: RegisterInput) => {
    setIsLoading(true);
    setError('');
    let navigationStarted = false;

    try {
      const result = await registerAction({ ...data, accountType });

      if (result.success && result.user && result.accessToken) {
        try { clearGoogleRegisterDraft(window.sessionStorage); } catch { /* registration remains successful when storage is unavailable */ }
        const user = result.user;
        dispatch(setUser({ user, accessToken: result.accessToken }));
        toast('success', 'Đăng ký thành công', isCreatorRegistration ? 'Tài khoản Creator đã được tạo. Hãy hoàn thiện hồ sơ để chờ duyệt.' : 'Chào mừng bạn đến với NEXEDU!');
        navigationStarted = true;
        router.replace(isCreatorRegistration ? '/creator/apply' : loginDestination(user.role, searchParams.get('returnTo')));
      } else {
        const msg = mapUiErrorMessage(result.message, 'Hệ thống đang bận. Đăng ký thất bại.');
        setError(msg);
        toast('error', 'Đăng ký thất bại', msg);
      }
    } catch (err) {
      const msg = mapUiErrorMessage(err, 'Lỗi kết nối máy chủ. Vui lòng thử lại.');
      setError(msg);
      toast('error', 'Lỗi đăng ký', msg);
    } finally {
      if (!navigationStarted) setIsLoading(false);
    }
  };

  const signOutToCreateCreator = async () => {
    setIsLoading(true);
    await logoutAction();
    dispatch(logout());
    router.replace('/register/creator');
  };

  if (isCreatorRegistration && (!isHydrated || isAuthLoading)) {
    return <Card className="glass-panel w-full border-white/60 shadow-2xl shadow-primary/10 rounded-3xl"><CardContent className="py-12 text-center text-sm text-muted-foreground" role="status">Đang kiểm tra phiên đăng nhập...</CardContent></Card>;
  }

  if (isCreatorRegistration && isAuthenticated) {
    return <Card className="glass-panel w-full border-white/60 shadow-2xl shadow-primary/10 rounded-3xl">
      <CardHeader className="space-y-2 px-8 pt-10 text-center">
        <CardTitle className="text-2xl font-bold tracking-tight">Tạo tài khoản Creator riêng</CardTitle>
        <CardDescription className="text-base font-medium text-muted-foreground">
          Bạn đang đăng nhập bằng {currentUser?.email || 'một tài khoản NexEdu'}. Creator cần email chưa được đăng ký; NexEdu không chuyển đổi hoặc gộp tài khoản hiện tại.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-8 pb-8">
        <Button type="button" className="h-12 w-full rounded-xl font-bold" disabled={isLoading} onClick={() => void signOutToCreateCreator()}>
          {isLoading ? <><Loader2 className="mr-2 size-5 animate-spin" />Đang đăng xuất...</> : 'Đăng xuất để tạo tài khoản Creator'}
        </Button>
        <Button asChild variant="outline" className="h-11 w-full rounded-xl">
          <Link href={loginDestination(currentUser?.role, null)}>Quay lại khu vực tài khoản hiện tại</Link>
        </Button>
      </CardContent>
    </Card>;
  }

  return (
    <Card className="glass-panel w-full border-white/60 shadow-2xl shadow-primary/10 rounded-3xl overflow-hidden relative">
      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />

      <CardHeader className="space-y-2 pb-6 pt-10 px-8 text-center">
        <CardTitle className="text-3xl font-bold tracking-tight">{isCreatorRegistration ? 'Tạo tài khoản Creator' : 'Tạo Tài Khoản'}</CardTitle>
        <CardDescription className="text-base text-muted-foreground font-medium">
          {isCreatorRegistration
            ? 'Đây là tài khoản Creator riêng. Sau khi đăng ký, bạn bổ sung hồ sơ để Admin cấp quyền tự xuất bản Course/Skill; lộ trình Creator và mapping Item chuẩn được xét duyệt riêng.'
            : 'Tạo tài khoản để lưu lộ trình và theo dõi tiến độ học tập'}
        </CardDescription>
      </CardHeader>

      <CardContent className="px-8 flex flex-col gap-6">
        {oauthMessage && <StatusMessage type="error" message={oauthMessage} />}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold text-foreground">Họ và Tên</FormLabel>
                  <FormControl>
                    <Input
                      type="text"
                      placeholder="Nguyễn Văn A"
                      className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-sm transition-all text-sm px-4"
                      {...field}
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage className="text-xs text-destructive font-medium" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold text-foreground">Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="nhapemail@domain.com"
                      className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-sm transition-all text-sm px-4"
                      {...field}
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage className="text-xs text-destructive font-medium" />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-semibold text-foreground">Mật khẩu</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder="••••••"
                        className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-sm transition-all text-sm px-4"
                        {...field}
                        disabled={isLoading}
                      />
                    </FormControl>
                    <FormMessage className="text-xs text-destructive font-medium" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-semibold text-foreground">Xác nhận MK</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder="••••••"
                        className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-sm transition-all text-sm px-4"
                        {...field}
                        disabled={isLoading}
                      />
                    </FormControl>
                    <FormMessage className="text-xs text-destructive font-medium" />
                  </FormItem>
                )}
              />
            </div>

            {error && <StatusMessage type="error" message={error} />}

            <Button 
              type="submit" 
              className="w-full h-12 rounded-xl text-base font-bold shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all hover:-translate-y-0.5 mt-4" 
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Đang khởi tạo...
                </>
              ) : (
                <>
                  {isCreatorRegistration ? 'Tạo tài khoản Creator' : 'Đăng ký miễn phí'}
                  <UserPlus className="ml-2 h-5 w-5" />
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
      
      <CardFooter className="flex flex-col gap-4 pb-8 pt-0 px-8">
        {accountType === 'LEARNER' && <>
          <div className="relative w-full mt-2">
            <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border/60" /></div>
            <div className="relative flex justify-center text-xs uppercase"><span className="bg-white/80 backdrop-blur-sm px-2 text-muted-foreground font-semibold">Hoặc</span></div>
          </div>
          <GoogleOAuthButton
            mode="register"
            returnTo={normalizeReturnIntent(searchParams.get('returnTo'))}
            getRegisterDraft={() => ({ name: getValues('name'), email: getValues('email') })}
            className="w-full rounded-xl font-semibold"
          />
        </>}
        
        <div className="text-center mt-2">
          <p className="text-sm text-muted-foreground font-medium">
            Đã có tài khoản?{' '}
            <Link href={withReturnIntent('/login', normalizeReturnIntent(searchParams.get('returnTo')) || '')} className="text-primary hover:text-primary/80 font-bold hover:underline underline-offset-4">
              Đăng nhập
            </Link>
          </p>
          {accountType === 'LEARNER' && <p className="mt-3 text-sm text-muted-foreground">Muốn đóng góp kiến thức? <Link href="/register/creator" className="font-bold text-primary hover:underline">Tạo tài khoản Creator riêng</Link></p>}
        </div>
      </CardFooter>
    </Card>
  );
}
