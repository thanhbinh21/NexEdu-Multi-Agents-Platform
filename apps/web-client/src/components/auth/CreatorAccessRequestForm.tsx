'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, MailCheck } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { submitCreatorAccessRequestAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';

const requestSchema = z.object({ email: z.string().trim().toLowerCase().email('Nhập địa chỉ email hợp lệ.') });
type RequestInput = z.infer<typeof requestSchema>;

export function CreatorAccessRequestForm() {
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const form = useForm<RequestInput>({ resolver: zodResolver(requestSchema), defaultValues: { email: '' } });

  const onSubmit = async ({ email }: RequestInput) => {
    setIsLoading(true);
    setError('');
    setAlreadyRegistered(false);
    try {
      const result = await submitCreatorAccessRequestAction(email);
      if (!result.success) {
        setError(result.message || 'Chưa thể gửi yêu cầu. Vui lòng thử lại.');
        return;
      }
      if (result.data?.alreadyRegistered) {
        setAlreadyRegistered(true);
        return;
      }
      setSubmitted(true);
    } catch {
      setError('Không thể kết nối lúc này. Vui lòng thử lại sau.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/90 p-2 shadow-lg backdrop-blur-2xl sm:rounded-3xl">
      <CardHeader className="gap-2 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
        <div className="flex items-center gap-2 text-indigo-700"><MailCheck className="size-4" aria-hidden="true" /><span className="text-xs font-semibold">Yêu cầu quyền đăng ký</span></div>
        <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">Trở thành Creator NexEdu</h1>
        <CardDescription className="text-sm leading-relaxed text-slate-600">Gửi email để Admin xem xét. Nếu được duyệt, bạn sẽ nhận hướng dẫn đăng ký tại email đó.</CardDescription>
      </CardHeader>
      <CardContent className="px-5 pb-5 sm:px-6 sm:pb-6">
        {submitted ? (
          <StatusMessage type="success" message="Đã ghi nhận yêu cầu. Nếu đủ điều kiện, NexEdu sẽ gửi email sau khi Admin xem xét." />
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" aria-busy={isLoading}>
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel>Email liên hệ</FormLabel>
                  <FormControl><Input type="email" autoComplete="email" spellCheck={false} placeholder="ban@example.com" {...field} onChange={(event) => { field.onChange(event); setAlreadyRegistered(false); }} disabled={isLoading} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              {error && <StatusMessage type="error" message={error} />}
              {alreadyRegistered && (
                <StatusMessage type="error" message="Email này đã được sử dụng. Vui lòng dùng email khác." />
              )}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang gửi…</> : 'Gửi yêu cầu'}
              </Button>
            </form>
          </Form>
        )}
      </CardContent>
      <CardFooter className="justify-center px-5 pb-5 text-center text-sm text-muted-foreground sm:px-6">
        Đã nhận lời mời? <Link href="/register/creator" className="ml-1 font-semibold text-primary underline underline-offset-4">Nhập mã mời</Link>
      </CardFooter>
    </Card>
  );
}
