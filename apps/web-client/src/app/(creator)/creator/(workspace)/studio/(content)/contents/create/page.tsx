'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BookOpen, Loader2, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { createCourseAction } from '@/app/actions/instructor/courses';
import { getCourseCategoriesAction, type CourseCategoryDto } from '@/app/actions/instructor';
import { SoftSelect } from '@/components/ui/soft-select';

type ContentFormat = 'VIDEO' | 'ARTICLE';
const REQUEST_KEY = 'nexedu-creator-content-create-request';

function getIdempotencyKey(title: string, description: string, format: ContentFormat, price: number, information: string): string {
  const previous = window.localStorage.getItem(REQUEST_KEY);
  if (previous) {
    try {
      const saved = JSON.parse(previous) as { key?: string; title?: string; description?: string; format?: ContentFormat; price?: number; information?: string };
      if (saved.key && saved.title === title && saved.description === description && saved.format === format && saved.price === price && saved.information === information) {
        return saved.key;
      }
    } catch {
      window.localStorage.removeItem(REQUEST_KEY);
    }
  }
  const key = crypto.randomUUID();
  window.localStorage.setItem(REQUEST_KEY, JSON.stringify({ key, title, description, format, price, information }));
  return key;
}

export default function CreateCreatorContentPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contentFormat, setContentFormat] = useState<ContentFormat>('VIDEO');
  const [pricingMode, setPricingMode] = useState<'FREE' | 'PAID'>('FREE');
  const [price, setPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState<CourseCategoryDto[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [level, setLevel] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('BEGINNER');
  const [language, setLanguage] = useState('vi');
  useEffect(() => {
    let active = true;
    void getCourseCategoriesAction().then(result => {
      if (!active) return;
      if (result.success && result.data) setCategories(result.data);
      else setError('Chưa tải được danh mục. Vui lòng tải lại trang để thử lại.');
    }).catch(() => { if (active) setError('Chưa tải được danh mục. Vui lòng tải lại trang để thử lại.'); });
    return () => { active = false; };
  }, []);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const amount = pricingMode === 'PAID' ? Number(price) : 0;
    if (cleanTitle.length < 3 || cleanTitle.length > 120) { setError('Tên Content cần từ 3 đến 120 ký tự.'); return; }
    if (cleanDescription.length < 10) { setError('Tóm tắt cần ít nhất 10 ký tự.'); return; }
    if (!categoryId) { setError('Vui lòng chọn danh mục.'); return; }
    if (pricingMode === 'PAID' && (!Number.isSafeInteger(amount) || amount < 1)) { setError('Giá Content trả phí phải là số nguyên dương.'); return; }

    setSubmitting(true);
    setError('');
    try {
      const information = { categoryId, level, language };
      const result = await createCourseAction(cleanTitle, cleanDescription, 'CONTENT', getIdempotencyKey(cleanTitle, cleanDescription, contentFormat, amount, JSON.stringify(information)), amount, contentFormat, information);
      if (result.success && result.courseId) {
        window.localStorage.removeItem(REQUEST_KEY);
        toast('success', 'Đã tạo Content nháp');
        router.push(`/creator/studio/contents/${result.courseId}?step=2`);
        return;
      }
      setError(result.message || 'Không thể tạo Content. Vui lòng thử lại.');
    } catch {
      setError('Chưa lưu được Content. Thông tin đã nhập vẫn được giữ; hãy thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="workspace-page-tight pt-8 md:pt-10">
      <Link href="/creator/studio/contents" className="mb-6 flex w-fit items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-2 size-4" /> Quay lại Content
      </Link>
      <Card className="mx-auto max-w-3xl rounded-2xl border-white/60 bg-white/70 shadow-xl backdrop-blur-xl">
        <CardHeader className="p-6 md:p-8">
          <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            {contentFormat === 'VIDEO' ? <Video className="size-3.5" /> : <BookOpen className="size-3.5" />}
            Creator Content
          </div>
          <h1 className="text-2xl font-bold leading-none tracking-tight md:text-3xl">Tạo Content mới</h1>
          <CardDescription className="text-base">Nhập thông tin một lần, sau đó soạn bài học và kiểm tra trước khi xuất bản.</CardDescription>
          <nav aria-label="Các bước tạo Content" className="flex flex-wrap gap-2 pt-4 text-sm font-semibold">
            <span aria-current="step" className="rounded-xl bg-primary px-3 py-2 text-white">1. Thông tin</span>
            <span className="rounded-xl bg-slate-100 px-3 py-2 text-muted-foreground">2. Soạn bài học</span>
            <span className="rounded-xl bg-slate-100 px-3 py-2 text-muted-foreground">3. Kiểm tra & xuất bản</span>
          </nav>
        </CardHeader>
        <CardContent className="p-6 pt-0 md:p-8 md:pt-0">
          <form id="create-creator-content-form" onSubmit={onSubmit} className="space-y-5">
            <fieldset className="space-y-2" aria-label="Dạng bài học chính">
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
            </fieldset>
            <div className="space-y-2">
              <label htmlFor="creator-content-title" className="text-sm font-bold text-foreground">Tên Content <span className="text-destructive">*</span></label>
              <Input id="creator-content-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required disabled={submitting} placeholder="Ví dụ: Thiết kế retry an toàn cho API" className="h-12 rounded-xl bg-white/80 text-base" />
            </div>
            <div className="space-y-2">
              <label htmlFor="creator-content-summary" className="text-sm font-bold text-foreground">Tóm tắt <span className="text-destructive">*</span></label>
              <textarea id="creator-content-summary" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={4000} required disabled={submitting} placeholder="Content giải quyết vấn đề gì và người học sẽ nhận được gì?" className="min-h-28 w-full rounded-xl border border-input bg-white/80 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            <fieldset className="space-y-2" aria-label="Giá Content">
              <legend className="text-sm font-bold text-foreground">Hình thức truy cập</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['FREE', 'PAID'] as const).map((mode) => (
                  <label key={mode} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 focus-within:ring-2 focus-within:ring-ring ${pricingMode === mode ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white/70 hover:border-primary/40'}`}>
                    <input type="radio" name="creator-content-price" value={mode} checked={pricingMode === mode} onChange={() => setPricingMode(mode)} disabled={submitting} className="mt-1 size-4 accent-primary" />
                    <span><span className="block text-sm font-bold text-foreground">{mode === 'FREE' ? 'Miễn phí' : 'Trả phí'}</span><span className="mt-1 block text-xs text-muted-foreground">{mode === 'FREE' ? 'Học viên mở bài học miễn phí.' : 'Học viên cần quyền truy cập Content.'}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <label htmlFor="new-content-category" className="text-sm font-bold">Danh mục *</label>
                <SoftSelect id="new-content-category" value={categoryId} onValueChange={setCategoryId} disabled={submitting} options={[{ value: '', label: 'Chọn danh mục' }, ...categories.map(category => ({ value: category.id, label: category.name }))]} />
              </div>
              <div className="space-y-2">
                <label htmlFor="new-content-level" className="text-sm font-bold">Trình độ</label>
                <SoftSelect id="new-content-level" value={level} onValueChange={value => setLevel(value as typeof level)} disabled={submitting} options={[{value:'BEGINNER',label:'Người mới bắt đầu'},{value:'INTERMEDIATE',label:'Trung cấp'},{value:'ADVANCED',label:'Nâng cao'}]} />
              </div>
              <div className="space-y-2">
                <label htmlFor="new-content-language" className="text-sm font-bold">Ngôn ngữ</label>
                <SoftSelect id="new-content-language" value={language} onValueChange={setLanguage} disabled={submitting} options={[{value:'vi',label:'Tiếng Việt'},{value:'en',label:'English'},{value:'ja',label:'Japanese'}]} />
              </div>
            </div>
            {pricingMode === 'PAID' && (
              <div className="space-y-2">
                <label htmlFor="creator-content-price" className="text-sm font-bold text-foreground">Giá dự kiến (đồng) <span className="text-destructive">*</span></label>
                <Input id="creator-content-price" type="number" min={1} step={1} value={price} onChange={(event) => setPrice(event.target.value)} required disabled={submitting} placeholder="Ví dụ: 49000" className="h-12 rounded-xl bg-white/80 text-base" />
              </div>
            )}
            {error && <div role="alert"><StatusMessage type="error" message={error} /></div>}
          </form>
        </CardContent>
        <CardFooter className="flex justify-end gap-3 border-t border-white/40 bg-black/5 p-6 md:p-8">
          <Button type="button" variant="ghost" onClick={() => router.push('/creator/studio/contents')} disabled={submitting}>Hủy</Button>
          <Button type="submit" form="create-creator-content-form" disabled={submitting} className="h-11 rounded-xl px-6 font-bold shadow-md">
            {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            Lưu và tiếp tục
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
