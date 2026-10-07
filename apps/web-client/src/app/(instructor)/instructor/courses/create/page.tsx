'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { createSingleVideoCourseAction } from '@/app/actions/creator-course';

const REQUEST_KEY = 'nexedu-single-video-create-request';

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
      const result = await createSingleVideoCourseAction({
        idempotencyKey: idempotencyKeyFor(cleanTitle, cleanDescription),
        title: cleanTitle,
        description: cleanDescription,
      });
      if (result.success && result.data?.id) {
        window.localStorage.removeItem(REQUEST_KEY);
        toast('success', 'Đã tạo nội dung nháp');
        router.push(`/instructor/courses/${result.data.id}/single-video`);
        return;
      }
      const message = result.message || 'Không thể tạo nội dung. Vui lòng thử lại.';
      setSubmitError(message);
      toast('error', 'Tạo nội dung thất bại', message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Đã có lỗi hệ thống. Vui lòng thử lại.';
      setSubmitError(message);
      toast('error', 'Tạo nội dung thất bại', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="workspace-page-tight pt-8 md:pt-10">
      <Link href="/instructor/courses" className="mb-6 flex w-fit items-center text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="mr-2 size-4" /> Quay lại danh sách
      </Link>

      <Card className="mx-auto max-w-3xl rounded-2xl border-white/60 bg-white/70 shadow-xl backdrop-blur-xl">
        <CardHeader className="p-6 md:p-8">
          <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            <Video className="size-3.5" /> Nội dung video
          </div>
          <CardTitle className="text-2xl font-bold md:text-3xl">Tạo nội dung mới</CardTitle>
          <CardDescription className="text-base">
            Bắt đầu bằng một chủ đề và phần tóm tắt. Bạn sẽ thêm video chính, kinh nghiệm, tài liệu và công bố rõ quyền truy cập cùng hỗ trợ.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 pt-0 md:p-8 md:pt-0">
          <form id="create-single-video-form" onSubmit={onSubmit} className="space-y-5">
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
              <p className="text-xs text-muted-foreground">Không cần tạo chương hay danh mục để bắt đầu.</p>
            </div>
            {submitError && <StatusMessage type="error" message={submitError} />}
          </form>
        </CardContent>

        <CardFooter className="flex justify-end gap-3 border-t border-white/40 bg-black/5 p-6 md:p-8">
          <Button type="button" variant="ghost" onClick={() => router.push('/instructor/courses')} className="rounded-xl font-bold" disabled={isLoading}>
            Hủy
          </Button>
          <Button type="submit" form="create-single-video-form" className="h-11 rounded-xl px-6 font-bold shadow-md" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
            Tiếp tục thêm video
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
