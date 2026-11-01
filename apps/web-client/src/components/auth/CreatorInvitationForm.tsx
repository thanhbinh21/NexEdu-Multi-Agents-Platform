'use client';

import { useState } from 'react';
import Link from 'next/link';
import { KeyRound, Loader2, MailCheck } from 'lucide-react';
import { validateCreatorInvitationAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const invitationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nhập địa chỉ email hợp lệ.'),
  code: z.string().regex(/^[a-f0-9]{64}$/i, 'Mã mời phải gồm 64 ký tự chữ và số.'),
});
type InvitationInput = z.infer<typeof invitationSchema>;

export function CreatorInvitationForm({ onVerified }: { onVerified: (email: string) => void }) {
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const form = useForm<InvitationInput>({ resolver: zodResolver(invitationSchema), defaultValues: { email: '', code: '' } });

  const onSubmit = async (values: InvitationInput) => {
    setIsLoading(true);
    setError('');
    try {
      const result = await validateCreatorInvitationAction(values.email, values.code);
      if (!result.success || !result.data) {
        setError(result.message || 'Lời mời không hợp lệ hoặc đã hết hạn.');
        return;
      }
      onVerified(result.data.email);
    } catch {
      setError('Không thể xác nhận lời mời. Hãy thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="glass-panel w-full rounded-2xl border border-white/80 bg-white/90 p-2 shadow-lg backdrop-blur-2xl sm:rounded-3xl">
      <CardHeader className="gap-2 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
        <div className="flex items-center gap-2 text-indigo-700"><KeyRound className="size-4" aria-hidden="true" /><span className="text-xs font-semibold">Kích hoạt lời mời Creator</span></div>
        <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">Nhập email và mã mời</h1>
        <CardDescription className="text-sm leading-relaxed text-slate-600">Dùng đúng email đã gửi yêu cầu. Mã mời có trong email Admin gửi cho bạn.</CardDescription>
      </CardHeader>
      <CardContent className="px-5 pb-5 sm:px-6 sm:pb-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" aria-busy={isLoading}>
            <FormField control={form.control} name="email" render={({ field }) => (
              <FormItem>
                <FormLabel>Email nhận lời mời</FormLabel>
                <FormControl><Input type="email" autoComplete="email" spellCheck={false} {...field} disabled={isLoading} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="code" render={({ field }) => (
              <FormItem>
                <FormLabel>Mã mời</FormLabel>
                <FormControl><Input autoComplete="off" spellCheck={false} inputMode="text" className="font-mono tracking-wide" {...field} disabled={isLoading} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            {error && <StatusMessage type="error" message={error} />}
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang kiểm tra…</> : <><MailCheck className="mr-2 size-4" />Xác nhận lời mời</>}
            </Button>
          </form>
        </Form>
      </CardContent>
      <CardFooter className="justify-center px-5 pb-5 text-center text-sm text-muted-foreground sm:px-6">
        Chưa gửi yêu cầu? <Link href="/creator/request-access" className="ml-1 font-semibold text-primary underline underline-offset-4">Gửi yêu cầu Creator</Link>
      </CardFooter>
    </Card>
  );
}
