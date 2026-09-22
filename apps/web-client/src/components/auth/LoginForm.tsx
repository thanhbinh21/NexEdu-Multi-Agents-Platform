'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginAction } from '@/app/actions/auth';
import { loginSchema, type LoginFormInput, type LoginInput } from '@/lib/schemas/auth.schema';
import { useAppDispatch } from '@/lib/redux/hooks';
import { setUser } from '@/lib/redux/authSlice';
import { Loader2, LogIn } from 'lucide-react';
import Link from 'next/link';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { mapUiErrorMessage } from '@/lib/ui-notification';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { loginDestination, normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';

const AUTH_RETURN_INTENT_KEY = 'nexedu.auth.return-intent.v1';

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const queryReturnTo = normalizeReturnIntent(searchParams.get('returnTo'));
  const [returnTo, setReturnTo] = useState<string | null>(queryReturnTo);
  const oauthError = searchParams.get('oauthError');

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

  const form = useForm<LoginFormInput, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const onSubmit = async (data: LoginInput) => {
    setIsLoading(true);
    setError('');

    try {
      const result = await loginAction(data);

      if (result.success && result.user && result.accessToken) {
        const user = result.user;
        dispatch(setUser({ user, accessToken: result.accessToken }));
        toast('success', 'Đăng nhập thành công', `Chào mừng ${user.name}!`);

        const redirectPath = loginDestination(user.role, returnTo);
        try {
          sessionStorage.removeItem(AUTH_RETURN_INTENT_KEY);
        } catch {
          // A blocked storage API must not prevent a completed login.
        }

        setTimeout(() => router.push(redirectPath), 800);
      } else {
        const msg = mapUiErrorMessage(result.message, 'Tài khoản hoặc mật khẩu không chính xác.');
        setError(msg);
        toast('error', 'Đăng nhập thất bại', msg);
      }
    } catch (err) {
      const msg = mapUiErrorMessage(err, 'Lỗi kết nối máy chủ. Vui lòng thử lại.');
      setError(msg);
      toast('error', 'Lỗi đăng nhập', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const startGoogleLogin = () => {
    const gateway = process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:8000';
    if (returnTo) {
      try {
        sessionStorage.setItem(AUTH_RETURN_INTENT_KEY, returnTo);
      } catch {
        setError('Trình duyệt không thể lưu đường dẫn quay lại. Bạn vẫn có thể tiếp tục đăng nhập với Google.');
      }
    }
    const url = new URL('/auth/google', gateway);
    if (returnTo) url.searchParams.set('returnTo', returnTo);
    window.location.assign(url.toString());
  };

  return (
    <Card className="glass-panel w-full border-white/60 shadow-2xl shadow-primary/10 rounded-3xl overflow-hidden relative">
      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />

      <CardHeader className="space-y-2 pb-6 pt-10 px-8 text-center">
        <CardTitle className="text-3xl font-bold tracking-tight">Đăng Nhập</CardTitle>
        <CardDescription className="text-base text-muted-foreground font-medium">
          Truy cập nền tảng học tập thế hệ mới
        </CardDescription>
      </CardHeader>

      <CardContent className="px-8 flex flex-col gap-6">
        {oauthError ? <StatusMessage type="error" message={oauthError === 'cancelled' ? 'Bạn đã hủy đăng nhập Google. Nội dung đang viết vẫn được giữ trong tab này.' : 'Không thể hoàn tất đăng nhập Google. Bạn có thể thử lại hoặc dùng email.'} /> : null}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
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

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel className="font-semibold text-foreground">Mật khẩu</FormLabel>
                    <Link href="/forgot-password" className="text-xs font-semibold text-primary hover:underline hover:text-primary/80">
                      Quên mật khẩu?
                    </Link>
                  </div>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="Nhập mật khẩu của bạn"
                      className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-sm transition-all text-sm px-4"
                      {...field}
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage className="text-xs text-destructive font-medium" />
                </FormItem>
              )}
            />

            <div className="flex items-center pt-1">
              <FormField
                control={form.control}
                name="rememberMe"
                render={({ field }) => (
                  <label className="flex cursor-pointer items-center gap-2 group">
                    <input
                      type="checkbox"
                      disabled={isLoading}
                      checked={field.value}
                      onChange={(event) => field.onChange(event.target.checked)}
                      className="h-4 w-4 rounded border-2 border-primary/30 transition-all checked:border-primary checked:bg-primary disabled:opacity-50"
                    />
                    <span className="text-sm font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                      Ghi nhớ đăng nhập trên thiết bị này
                    </span>
                  </label>
                )}
              />
            </div>
            {error && <StatusMessage type="error" message={error} />}

            <Button
              type="submit"
              className="w-full h-12 rounded-xl text-base font-bold shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all hover:-translate-y-0.5 mt-2"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                <>
                  Đăng nhập
                  <LogIn className="ml-2 h-5 w-5" />
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter className="flex flex-col gap-4 pb-8 pt-2 px-8">
        <div className="relative w-full">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border/60" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white/80 backdrop-blur-sm px-2 text-muted-foreground font-semibold">
              Hoặc tiếp tục với
            </span>
          </div>
        </div>

        <Button type="button" variant="outline" className="w-full rounded-xl font-semibold" disabled={isLoading} onClick={startGoogleLogin}>
          Tiếp tục với Google
        </Button>

        <div className="text-center mt-2">
          <p className="text-sm text-muted-foreground font-medium">
            Chưa có tài khoản?{' '}
            <Link href={withReturnIntent('/register', returnTo || '')} className="text-primary hover:text-primary/80 font-bold hover:underline underline-offset-4">
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}
