'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BookOpen, Loader2, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { createSingleVideoCourseAction } from '@/app/actions/creator-course';
import { createCourseAction } from '@/app/actions/instructor/courses';

const REQUEST_KEY = 'nexedu-single-video-create-request';
type CreationMode = 'SINGLE_VIDEO' | 'COURSE';

function idempotencyKeyFor(title: string, description: string): string {
  const saved = window.localStorage.getItem(REQUEST_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as { key?: string; title?: string; description?: string };
      if (parsed.key && parsed.title === title && parsed.description === description) return parsed.key;
    } catch {
      window.localStorage.removeItem(REQUEST_KEY);
    }
  }
  const key = crypto.randomUUID();
  window.localStorage.setItem(REQUEST_KEY, JSON.stringify({ key, title, description }));
  return key;
}

export default function CreateCoursePage() {
  const router = useRouter();
  const [creationMode, setCreationMode] = useState<CreationMode>('SINGLE_VIDEO');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 120) {
      setSubmitError('Chủ đề cần từ 3 đến 120 ký tự.');
      return;
    }
    if (cleanDescription.length < 10) {
      setSubmitError('Tóm tắt cần ít nhất 10 ký tự.');
      return;
    }

    setIsLoading(true);
    setSubmitError('');
    try {
      if (creationMode === 'COURSE') {
        const result = await createCourseAction(cleanTitle, cleanDescription);
        if (result.success && result.courseId) {
          toast('success', 'Đã tạo khóa học nháp');
          router.push(`/creator/studio/courses/${result.courseId}?step=1`);
          return;
        }
        const message = result.message || 'Không thể tạo khóa học. Vui lòng thử lại.';
        setSubmitError(message);
        toast('error', 'Tạo khóa học thất bại', message);
      } else {
        const result = await createSingleVideoCourseAction({
          idempotencyKey: idempotencyKeyFor(cleanTitle, cleanDescription),
          title: cleanTitle,
          description: cleanDescription,
        });
        if (result.success && result.data?.id) {
          window.localStorage.removeItem(REQUEST_KEY);
          toast('success', 'Đã tạo nội dung nháp');
          router.push(`/creator/studio/courses/${result.data.id}/single-video`);
          return;
        }
        const message = result.message || 'Không thể tạo nội dung. Vui lòng thử lại.';
        setSubmitError(message);
        toast('error', 'Tạo nội dung thất bại', message);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Đã có lỗi hệ thống. Vui lòng thử lại.';
      setSubmitError(message);
      toast('error', creationMode === 'COURSE' ? 'Tạo khóa học thất bại' : 'Tạo nội dung thất bại', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="workspace-page-tight pt-8 md:pt-10">
      <Link href="/creator/studio/courses" className="mb-6 flex w-fit items-center text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="mr-2 size-4" /> Quay lại danh sách
      </Link>

      <Card className="mx-auto max-w-3xl rounded-2xl border-white/60 bg-white/70 shadow-xl backdrop-blur-xl">
        <CardHeader className="p-6 md:p-8">
          <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            {creationMode === 'SINGLE_VIDEO' ? <Video className="size-3.5" /> : <BookOpen className="size-3.5" />}
            {creationMode === 'SINGLE_VIDEO' ? 'Nội dung video' : 'Khóa học nhiều bài'}
          </div>
          <CardTitle className="text-2xl font-bold md:text-3xl">Tạo nội dung mới</CardTitle>
          <CardDescription className="text-base">
            Bắt đầu bằng một chủ đề và phần tóm tắt. Bạn có thể mở Studio cho một video chính hoặc tạo khóa học với nhiều chương và bài học.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 pt-0 md:p-8 md:pt-0">
          <form id="create-single-video-form" onSubmit={onSubmit} className="space-y-5">
            <fieldset className="space-y-2" aria-label="Hình thức nội dung">
              <legend className="text-sm font-bold text-foreground">Chọn cách bắt đầu</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  htmlFor="creation-mode-single-video"
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring ${creationMode === 'SINGLE_VIDEO' ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white/70 hover:border-primary/40'}`}
                >
                  <input
                    id="creation-mode-single-video"
                    type="radio"
                    name="creation-mode"
                    value="SINGLE_VIDEO"
                    aria-label="Một video chính"
                    checked={creationMode === 'SINGLE_VIDEO'}
                    onChange={() => setCreationMode('SINGLE_VIDEO')}
                    className="mt-1 size-4 shrink-0 accent-primary"
                    disabled={isLoading}
                  />
                  <span>
                    <span className="block text-sm font-bold text-foreground">Một video chính</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Mở Studio để thêm video, tài liệu và chính sách cho một nội dung.</span>
                  </span>
                </label>
                <label
                  htmlFor="creation-mode-course"
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring ${creationMode === 'COURSE' ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white/70 hover:border-primary/40'}`}
                >
                  <input
                    id="creation-mode-course"
                    type="radio"
                    name="creation-mode"
                    value="COURSE"
                    aria-label="Khóa học nhiều bài"
                    checked={creationMode === 'COURSE'}
                    onChange={() => setCreationMode('COURSE')}
                    className="mt-1 size-4 shrink-0 accent-primary"
                    disabled={isLoading}
                  />
                  <span>
                    <span className="block text-sm font-bold text-foreground">Khóa học nhiều bài</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Mở quy trình để tạo chương, bài học và xuất bản khóa học.</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <div className="space-y-2">
              <label htmlFor="creator-topic" className="text-sm font-bold text-foreground">Chủ đề <span className="text-destructive">*</span></label>
              <Input
                id="creator-topic"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ví dụ: Thiết kế retry an toàn cho API"
                className="h-12 rounded-xl bg-white/80 text-base"
                maxLength={120}
                disabled={isLoading}
                required
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="creator-summary" className="text-sm font-bold text-foreground">Tóm tắt nội dung <span className="text-destructive">*</span></label>
              <textarea
                id="creator-summary"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Nêu vấn đề nội dung giúp giải quyết và người xem sẽ nhận được gì."
                className="min-h-32 w-full rounded-xl border border-input bg-white/80 p-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
                maxLength={4_000}
                disabled={isLoading}
                required
              />
              {creationMode === 'SINGLE_VIDEO' && <p className="text-xs text-muted-foreground">Không cần tạo chương hay danh mục để bắt đầu.</p>}
            </div>
            {submitError && <StatusMessage type="error" message={submitError} />}
          </form>
        </CardContent>

        <CardFooter className="flex justify-end gap-3 border-t border-white/40 bg-black/5 p-6 md:p-8">
          <Button type="button" variant="ghost" onClick={() => router.push('/creator/studio/courses')} className="rounded-xl font-bold" disabled={isLoading}>
            Hủy
          </Button>
          <Button type="submit" form="create-single-video-form" className="h-11 rounded-xl px-6 font-bold shadow-md" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
            {creationMode === 'SINGLE_VIDEO' ? 'Tiếp tục thêm video' : 'Tạo khóa học nhiều bài'}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
