'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getCreatorQaLessonPreviewAction } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { withReturnIntent } from '@/lib/return-intent';

function routeLessonId(value: string | null | undefined) {
  const withoutPrefix = value?.startsWith('lesson:') ? value.slice('lesson:'.length) : value;
  return withoutPrefix && /^[A-Za-z0-9_-]{1,160}$/.test(withoutPrefix) ? withoutPrefix : null;
}

export default function CreatorQaLessonPreviewRedirect({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = use(params);
  const router = useRouter();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void getCreatorQaLessonPreviewAction(questionId).then((response) => {
      if (!active) return;
      if (!response.success || !response.data) {
        if (response.code === 401) {
          router.replace(withReturnIntent('/login', `/creator/studio/qa/${encodeURIComponent(questionId)}/lesson`));
        } else {
          setError(response.code === 403
            ? 'Bạn không có quyền xem bài học được liên kết với câu hỏi này.'
            : response.code === 404
              ? 'Không tìm thấy câu hỏi hoặc bài học liên quan.'
              : response.code === 409
                ? 'Bài học theo phiên bản của câu hỏi hiện không còn khả dụng.'
                : 'Không thể tải bài học. Vui lòng thử lại sau.');
        }
        return;
      }

      const lessonId = routeLessonId(response.data.questionLessonId)
        ?? routeLessonId(response.data.lesson.id)
        ?? routeLessonId(response.data.lesson.stableLessonKey);
      if (response.data.questionId !== questionId || !lessonId || !/^[0-9a-f-]{36}$/i.test(response.data.course.id)) {
        setError('Không thể xác nhận khóa học và bài học được liên kết với câu hỏi.');
        return;
      }
      const query = new URLSearchParams({ questionId, creatorQaPreview: '1' });
      router.replace(`/learn/${response.data.course.id}/lesson/${encodeURIComponent(lessonId)}?${query.toString()}`);
    }).catch(() => {
      if (active) setError('Không thể tải bài học. Vui lòng thử lại sau.');
    });
    return () => { active = false; };
  }, [attempt, questionId, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      {error ? (
        <>
          <p role="alert" className="max-w-xl text-sm font-semibold text-slate-700">{error}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => { setError(''); setAttempt((current) => current + 1); }}>Thử lại</Button>
            <Button type="button" variant="ghost" onClick={() => router.replace(`/creator/studio/qa?questionId=${encodeURIComponent(questionId)}`)}>
              <ArrowLeft className="mr-2 size-4" />Quay lại hộp thư hỏi đáp
            </Button>
          </div>
        </>
      ) : (
        <div role="status" aria-live="polite" className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />Đang mở bài học và hỏi đáp...
        </div>
      )}
    </div>
  );
}
