'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { createCourseAction } from '@/app/actions/instructor/courses';
import { useAppSelector } from '@/lib/redux/hooks';

import { PageHeader } from '@/components/ui/page-header';

type ContentFormat = 'VIDEO' | 'ARTICLE';


function getIdempotencyKey(storageKey: string, title: string, description: string, price: number, format?: ContentFormat): string {
  const previous = window.localStorage.getItem(storageKey);
  if (previous) {
    try {
      const saved = JSON.parse(previous) as { key?: string; title?: string; description?: string; price?: number; format?: ContentFormat };
      if (saved.key && saved.title === title && saved.description === description && saved.format === format && (saved.price ?? 0) === price) {
        return saved.key;
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }
  const key = crypto.randomUUID();
  window.localStorage.setItem(storageKey, JSON.stringify({ key, title, description, price, format }));
  return key;
}

export function CreateCreatorResourceForm({ kind }: { kind: 'CONTENT' | 'COURSE' }) {
  const isContent = kind === 'CONTENT';
  const label = isContent ? 'nội dung' : 'khóa học';
  const listPath = isContent ? '/creator/studio/contents' : '/creator/studio/courses';
  const accountId = useAppSelector((state) => state.auth.user?.id);
  const storageKey = 'nexedu-creator-create-' + kind + ':' + accountId;
  const router = useRouter();
  const submittingRef = useRef(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contentFormat, setContentFormat] = useState<ContentFormat>('VIDEO');
  const [pricingMode, setPricingMode] = useState<'FREE' | 'PAID'>('FREE');
  const [price, setPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || !accountId) return;
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 120) { setError('Tên cần từ 3 đến 120 ký tự.'); return; }
    if (cleanDescription.length < 10) { setError(isContent ? 'Mô tả nội dung cần ít nhất 10 ký tự.' : 'Tóm tắt cần ít nhất 10 ký tự.'); return; }
    const effectivePrice = isContent && pricingMode === 'PAID' ? Number(price) : 0;
    if (isContent && pricingMode === 'PAID' && (!Number.isSafeInteger(effectivePrice) || effectivePrice <= 0 || effectivePrice > 99_999_999)) {
      setError('Giá nội dung phải là số nguyên từ 1 đến 99.999.999 đồng.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const format = isContent ? contentFormat : undefined;
      const result = await createCourseAction(cleanTitle, cleanDescription, kind, getIdempotencyKey(storageKey, cleanTitle, cleanDescription, effectivePrice, format), effectivePrice, format);
      if (result.success && result.courseId) {
        window.localStorage.removeItem(storageKey);
        toast('success', 'Đã tạo bản nháp ' + label);
        router.push(listPath + '/' + encodeURIComponent(result.courseId));
        return;
      }
      setError('Không thể tạo ' + label + '. Hãy thử lại.');
    } catch {
      setError('Không thể kết nối để tạo ' + label + '. Hãy thử lại.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="workspace-page-tight pt-8 md:pt-10">
      <Link href={listPath} className="mb-6 flex w-fit items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-2 size-4" /> Quay lại danh sách
      </Link>
      <Card className="mx-auto max-w-3xl rounded-2xl border-white/60 bg-white/70 shadow-xl backdrop-blur-xl">
        <CardHeader className="p-6 md:p-8">
          <PageHeader title={isContent ? "Tạo nội dung" : "Tạo khóa học"} description={isContent ? "Lưu bài học để dùng trong các khóa học của bạn." : "Đặt tên và giới thiệu khóa học. Bạn có thể thêm bài học và đặt giá sau."} variant="workspace" />
        </CardHeader>
        <CardContent className="p-6 pt-0 md:p-8 md:pt-0">
          <form id="create-creator-content-form" onSubmit={onSubmit} className="space-y-5">
            {isContent && <fieldset className="space-y-2" aria-label="Dạng bài học chính">
              <legend className="text-sm font-bold text-foreground">Chọn dạng bài học chính</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['VIDEO', 'ARTICLE'] as const).map((format) => (
                  <label key={format} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 focus-within:ring-2 focus-within:ring-ring ${contentFormat === format ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white/70 hover:border-primary/40'}`}>
                    <input type="radio" name="content-format" value={format} checked={contentFormat === format} onChange={() => setContentFormat(format)} disabled={submitting} className="mt-1 size-4 accent-primary" />
                    <span>
                      <span className="block text-sm font-bold text-foreground">{format === 'VIDEO' ? 'Bài học video' : 'Bài đọc'}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{format === 'VIDEO' ? 'Tải video lên làm nội dung học chính.' : 'Soạn nội dung chữ; có thể chọn PDF ở bước tiếp theo.'}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>}
            <div className="space-y-2">
              <label htmlFor="creator-content-title" className="text-sm font-bold text-foreground">Tên {label} <span className="text-destructive">*</span></label>
              <Input id="creator-content-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required disabled={submitting} placeholder="Ví dụ: Thiết kế retry an toàn cho API" className="h-12 rounded-xl bg-white/80 text-base" />
            </div>
            <div className="space-y-2">
              <label htmlFor="creator-content-summary" className="text-sm font-bold text-foreground">{isContent ? 'Mô tả nội dung' : 'Tóm tắt'} <span className="text-destructive">*</span></label>
              <textarea id="creator-content-summary" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={4000} required disabled={submitting} placeholder="Người học sẽ hiểu hoặc làm được gì?" className="min-h-28 w-full rounded-xl border border-input bg-white/80 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            {isContent && <fieldset className="space-y-3" aria-label="Giá nội dung">
              <legend className="text-sm font-bold text-foreground">Miễn phí hoặc có phí</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['FREE', 'PAID'] as const).map((mode) => (
                  <label key={mode} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 focus-within:ring-2 focus-within:ring-ring ${pricingMode === mode ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white/70 hover:border-primary/40'}`}>
                    <input type="radio" name="content-pricing" value={mode} checked={pricingMode === mode} onChange={() => setPricingMode(mode)} disabled={submitting} className="size-4 accent-primary" />
                    <span className="text-sm font-semibold">{mode === 'FREE' ? 'Miễn phí' : 'Có phí'}</span>
                  </label>
                ))}
              </div>
              {pricingMode === 'PAID' && <div className="space-y-2">
                <label htmlFor="creator-content-price" className="text-sm font-bold text-foreground">Giá nội dung (VNĐ) <span className="text-destructive">*</span></label>
                <Input id="creator-content-price" type="number" min={1} max={99_999_999} step={1} inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value)} required disabled={submitting} placeholder="Ví dụ: 99000" className="h-12 rounded-xl bg-white/80" />
              </div>}
            </fieldset>}
            {error && <div role="alert"><StatusMessage type="error" message={error} /></div>}
          </form>
        </CardContent>
        <CardFooter className="flex justify-end gap-3 border-t border-white/40 bg-black/5 p-6 md:p-8">
          <Button type="button" variant="ghost" onClick={() => router.push(listPath)} disabled={submitting}>Hủy</Button>
          <Button type="submit" form="create-creator-content-form" disabled={submitting} className="h-11 rounded-xl px-6 font-bold shadow-md">
            {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            Tạo bản nháp
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
