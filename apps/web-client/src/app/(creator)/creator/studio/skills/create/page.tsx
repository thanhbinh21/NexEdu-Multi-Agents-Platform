'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BookOpen, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { createCourseAction } from '@/app/actions/instructor/courses';

export default function CreateCreatorSkillPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pricingMode, setPricingMode] = useState<'FREE' | 'PAID'>('FREE');
  const [price, setPrice] = useState('');
  const [requestKey, setRequestKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const amount = pricingMode === 'PAID' ? Number(price) : 0;
    if (cleanTitle.length < 3 || cleanTitle.length > 120) { setError('Tên Skill cần từ 3 đến 120 ký tự.'); return; }
    if (cleanDescription.length < 10) { setError('Tóm tắt cần ít nhất 10 ký tự.'); return; }
    if (pricingMode === 'PAID' && (!Number.isSafeInteger(amount) || amount < 1)) { setError('Giá Skill trả phí phải là số nguyên dương.'); return; }

    setSubmitting(true);
    setError('');
    const key = requestKey || crypto.randomUUID();
    setRequestKey(key);
    try {
      const result = await createCourseAction(cleanTitle, cleanDescription, 'SKILL', key, amount);
      if (result.success && result.courseId) {
        toast('success', 'Đã tạo Skill nháp');
        router.push(`/creator/studio/skills/${result.courseId}?step=1`);
        return;
      }
      const message = result.message || 'Không thể tạo Skill. Vui lòng thử lại.';
      setError(message);
      toast('error', 'Tạo Skill thất bại', message);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Đã có lỗi hệ thống. Vui lòng thử lại.';
      setError(message);
      toast('error', 'Tạo Skill thất bại', message);
    } finally {
      setSubmitting(false);
    }
  };

  const updateTitle = (value: string) => { setTitle(value); setRequestKey(''); };
  const updateDescription = (value: string) => { setDescription(value); setRequestKey(''); };
  const updatePrice = (value: string) => { setPrice(value); setRequestKey(''); };

  return (
    <div className="workspace-page-tight pt-8 md:pt-10">
      <Link href="/creator/studio/skills" className="mb-6 flex w-fit items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-2 size-4" /> Quay lại danh sách Skill
      </Link>
      <Card className="mx-auto max-w-3xl rounded-2xl border-white/60 bg-white/70 shadow-xl backdrop-blur-xl">
        <CardHeader className="p-6 md:p-8">
          <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            <BookOpen className="size-3.5" /> Creator Skill
          </div>
          <CardTitle className="text-2xl font-bold md:text-3xl">Tạo Skill mới</CardTitle>
          <CardDescription className="text-base leading-relaxed">
            Skill là nội dung học độc lập, có thể gồm nhiều chương và bài học như một lộ trình chuyên sâu. Bạn có thể đặt miễn phí hoặc trả phí; sau khi tạo, Studio sẽ hướng dẫn hoàn thiện để bạn tự xuất bản khi hồ sơ Creator đã được duyệt và nội dung đạt readiness.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 pt-0 md:p-8 md:pt-0">
          <form id="create-creator-skill-form" onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="creator-skill-title" className="text-sm font-bold text-foreground">Tên Skill <span className="text-destructive">*</span></label>
              <Input id="creator-skill-title" value={title} onChange={(event) => updateTitle(event.target.value)} maxLength={120} required disabled={submitting} placeholder="Ví dụ: Xây dựng API an toàn với Node.js" className="h-12 rounded-xl bg-white/80 text-base" />
            </div>
            <div className="space-y-2">
              <label htmlFor="creator-skill-summary" className="text-sm font-bold text-foreground">Tóm tắt <span className="text-destructive">*</span></label>
              <textarea id="creator-skill-summary" value={description} onChange={(event) => updateDescription(event.target.value)} maxLength={4000} required disabled={submitting} placeholder="Skill giải quyết vấn đề gì và người học sẽ làm được gì?" className="min-h-32 w-full rounded-xl border border-input bg-white/80 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            <fieldset className="space-y-2" aria-label="Giá Skill">
              <legend className="text-sm font-bold text-foreground">Hình thức truy cập</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['FREE', 'PAID'] as const).map((mode) => (
                  <label key={mode} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 focus-within:ring-2 focus-within:ring-ring ${pricingMode === mode ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white/70 hover:border-primary/40'}`}>
                    <input type="radio" name="creator-skill-price" value={mode} checked={pricingMode === mode} onChange={() => { setPricingMode(mode); setRequestKey(''); }} disabled={submitting} className="mt-1 size-4 accent-primary" />
                    <span>
                      <span className="block text-sm font-bold text-foreground">{mode === 'FREE' ? 'Miễn phí' : 'Trả phí'}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{mode === 'FREE' ? 'Người học có thể mở nội dung miễn phí theo quyền hiện có.' : 'Người học cần entitlement cho phiên bản đã xuất bản.'}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {pricingMode === 'PAID' && (
              <div className="space-y-2">
                <label htmlFor="creator-skill-price" className="text-sm font-bold text-foreground">Giá dự kiến (đồng) <span className="text-destructive">*</span></label>
                <Input id="creator-skill-price" type="number" min={1} step={1} value={price} onChange={(event) => updatePrice(event.target.value)} required disabled={submitting} placeholder="Ví dụ: 99000" className="h-12 rounded-xl bg-white/80 text-base" />
                <p className="text-xs text-muted-foreground">Giá được áp dụng theo quy trình duyệt/xuất bản hiện có.</p>
              </div>
            )}
            {error && <div role="alert"><StatusMessage type="error" message={error} /></div>}
          </form>
        </CardContent>
        <CardFooter className="flex justify-end gap-3 border-t border-white/40 bg-black/5 p-6 md:p-8">
          <Button type="button" variant="ghost" onClick={() => router.push('/creator/studio/skills')} disabled={submitting}>Hủy</Button>
          <Button type="submit" form="create-creator-skill-form" disabled={submitting} className="h-11 rounded-xl px-6 font-bold shadow-md">
            {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            Tạo Skill và mở Studio
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
