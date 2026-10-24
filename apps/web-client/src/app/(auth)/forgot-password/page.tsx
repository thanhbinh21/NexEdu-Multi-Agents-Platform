'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail } from 'lucide-react';
import { SharedNavbar } from '@/components/shared/shared-navbar';
import { SharedFooter } from '@/components/shared/shared-footer';
import { requestPasswordResetAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setLoading(true);
    setError('');
    try {
      const res = await requestPasswordResetAction(email);
      if (res.success) {
        setSubmitted(true);
        setMessage(res.message || 'Hướng dẫn đặt lại mật khẩu đã được gửi đến email của bạn nếu tài khoản tồn tại.');
      } else {
        setError(res.message || 'Không thể gửi yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau.');
      }
    } catch {
      setError('Lỗi kết nối máy chủ. Vui lòng kiểm tra đường truyền và thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-page min-h-screen flex flex-col justify-between relative overflow-hidden">
      {/* Decorative glass background orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[60%] rounded-full bg-blue-300/15 blur-[120px] pointer-events-none" />

      <SharedNavbar />

      <main className="mx-auto w-full max-w-md px-4 py-12 md:py-20 relative z-10">
        <Card className="glass-panel w-full border-white/70 shadow-2xl shadow-primary/10 rounded-3xl overflow-hidden relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />

          <CardHeader className="space-y-3 pb-6 pt-10 px-8 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-xs">
              <KeyRound className="size-6" aria-hidden="true" />
            </div>
            <CardTitle role="heading" aria-level={1} className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              Quên Mật Khẩu
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground font-medium leading-relaxed">
              Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu an toàn
            </CardDescription>
          </CardHeader>

          <CardContent className="px-8 pb-8">
            {submitted ? (
              <div className="space-y-6 text-center">
                <div className="rounded-2xl border border-emerald-600/30 bg-emerald-50/80 p-5 text-sm text-foreground space-y-2">
                  <CheckCircle2 className="size-8 text-emerald-600 mx-auto" aria-hidden="true" />
                  <p className="font-semibold text-emerald-950">Yêu cầu đã được ghi nhận</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{message}</p>
                </div>
                <Button asChild className="w-full h-12 rounded-xl font-bold shadow-md shadow-primary/20">
                  <Link href="/login">
                    <ArrowLeft className="size-4 mr-2" aria-hidden="true" />
                    Quay lại đăng nhập
                  </Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" aria-busy={loading}>
                {error && <StatusMessage type="error" message={error} />}

                <div className="space-y-2">
                  <label htmlFor="email" className="block text-sm font-semibold text-foreground">
                    Địa chỉ Email
                  </label>
                  <div className="relative">
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tenban@example.com"
                      className="h-12 rounded-xl bg-white/60 backdrop-blur-sm border-white/80 focus-visible:ring-primary/40 focus-visible:border-primary shadow-xs text-sm px-4 pl-10"
                      disabled={loading}
                    />
                    <Mail className="absolute left-3.5 top-3.5 size-4.5 text-muted-foreground pointer-events-none" aria-hidden="true" />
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
                      Đang gửi yêu cầu...
                    </>
                  ) : (
                    'Gửi liên kết đặt lại mật khẩu'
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
            )}
          </CardContent>

          <CardFooter className="bg-muted/30 border-t border-border/50 py-4 px-8 justify-center">
            <p className="text-xs text-muted-foreground text-center">
              Chưa có tài khoản?{' '}
              <Link href="/register" className="font-semibold text-primary hover:underline">
                Đăng ký thành viên
              </Link>
            </p>
          </CardFooter>
        </Card>
      </main>

      <SharedFooter />
    </div>
  );
}
