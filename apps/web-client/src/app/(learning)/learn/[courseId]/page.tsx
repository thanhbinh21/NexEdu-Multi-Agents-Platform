'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, Loader2 } from 'lucide-react';
import { getLearnDataAction } from '@/app/actions/learning';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { resolveCreatorCourseEntry } from '@/lib/creator/creator-course-entry';
import { Button } from '@/components/ui/button';

export default function LearnCoursePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const origin = normalizeReturnIntent(searchParams.get('returnTo'));
  const creatorResourceKey = searchParams.get('creatorResourceKey');
  const creatorVersionId = searchParams.get('creatorVersionId');
  const creatorPathId = searchParams.get('creatorPathId') || undefined;
  const rawCreatorPathRevision = searchParams.get('creatorPathRevision');
  const creatorPathRevision = rawCreatorPathRevision !== null && /^\d{1,10}$/.test(rawCreatorPathRevision)
    ? Number(rawCreatorPathRevision)
    : undefined;
  const params = useParams();
  const courseId = params.courseId as string;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryRevision, setRetryRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      setError(null);
      setLoading(true);
      let result: Awaited<ReturnType<typeof getLearnDataAction>>;
      try {
        result = await getLearnDataAction(courseId, creatorPathId, creatorPathRevision);
      } catch {
        if (!active) return;
        setError('Không thể tải dữ liệu khóa học. Vui lòng thử lại.');
        setLoading(false);
        return;
      }
      if (!active) return;
      if (!result.success || !result.data) {
        setError(result.code === 401
          ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục học.'
          : result.code === 403
            ? 'Bạn chưa có quyền học nội dung này. Hãy kiểm tra ghi danh hoặc lộ trình.'
            : result.code === 409
              ? 'Phiên bản nội dung không khớp với lượt học đã ghi danh. Hãy mở lại từ lộ trình.'
              : 'Không thể tải dữ liệu khóa học. Vui lòng thử lại.');
        setLoading(false);
        return;
      }

      const creatorEntry = resolveCreatorCourseEntry({
        courseVersionId: result.data.course.courseVersionId,
        requestedCreatorVersionId: creatorVersionId,
        requestedCreatorResourceKey: creatorResourceKey,
        creatorContent: result.data.course.creatorContent,
        creatorContentDocument: result.data.course.creatorContentDocument,
      });
      if (creatorEntry.status === 'invalid') {
        setError('Tài nguyên đã chọn không khớp với phiên bản Course bạn đã ghi danh. Mở lại lộ trình để kiểm tra phiên bản.');
        setLoading(false);
        return;
      }
      if (creatorEntry.status === 'redirect') {
        const query = new URLSearchParams({ creatorVersionId: creatorVersionId! });
        if (creatorResourceKey) query.set('creatorResourceKey', creatorResourceKey);
        if (creatorPathId) query.set('creatorPathId', creatorPathId);
        if (creatorPathRevision !== undefined) query.set('creatorPathRevision', String(creatorPathRevision));
        if (origin) query.set('returnTo', origin);
        router.replace(`/learn/${courseId}/lesson/${encodeURIComponent(creatorEntry.lessonId)}?${query.toString()}`);
        return;
      }

      const allLessons = result.data.chapters.flatMap((chapter) => chapter.lessons);
      const lastInProgress = allLessons.find((lesson) => lesson.progress && !lesson.progress.isCompleted && lesson.progress.lastWatched > 0);
      const firstIncomplete = allLessons.find((lesson) => !lesson.progress?.isCompleted);
      const target = lastInProgress || firstIncomplete || allLessons[0];

      if (target) {
        const query = new URLSearchParams();
        const readerVersion = creatorVersionId || (result.data.course.creatorResourceKind === 'CONTENT' ? result.data.course.courseVersionId : undefined);
        if (readerVersion) query.set('creatorVersionId', readerVersion);
        if (creatorPathId) query.set('creatorPathId', creatorPathId);
        if (creatorPathRevision !== undefined) query.set('creatorPathRevision', String(creatorPathRevision));
        if (origin) query.set('returnTo', origin);
        router.replace(`/learn/${courseId}/lesson/${target.id}${query.size ? `?${query.toString()}` : ''}`);
        return;
      }

      setError('Khóa học chưa có bài học để bắt đầu.');
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [courseId, router, origin, creatorResourceKey, creatorVersionId, creatorPathId, creatorPathRevision, retryRevision]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">Đang chuyển đến bài học phù hợp...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
        <BookOpen className="size-12 text-slate-300" />
        <p className="text-sm font-semibold text-slate-700">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" onClick={() => setRetryRevision((revision) => revision + 1)}>Thử lại</Button>
          {origin ? <Button asChild variant="ghost"><Link href={origin}>Quay lại nhu cầu học</Link></Button> : null}
          <Button asChild variant="ghost">
            <Link href="/dashboard/creator-paths">Về lộ trình Creator của tôi</Link>
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
