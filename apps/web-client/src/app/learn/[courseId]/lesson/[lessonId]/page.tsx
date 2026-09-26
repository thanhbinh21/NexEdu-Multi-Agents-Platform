'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, Clock3, PlayCircle, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Keyboard, ListChecks, X } from 'lucide-react';
import { completeLessonAction, getLearnDataAction, getMediaDeliveryAction, type LearnDataDto, type LearnLessonDto } from '@/app/actions/learning';
import { VideoPlayer } from '@/components/learning/video-player';
import { AssessmentPanel } from '@/components/learning/assessment-panel';
import { QaPanel } from '@/components/learning/qa-panel';
import { LearnerTranscriptPanel } from '@/components/learning/learner-transcript-panel';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { scheduleTask } from '@/lib/schedule-task';

function formatDuration(seconds: number) {
  if (!seconds) return '0 phút';
  const h = Math.floor(seconds / 3600);
  const m = Math.ceil((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}ph`;
  return `${m} phút`;
}

export default function LessonPage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.courseId as string;
  const lessonId = params.lessonId as string;

  const [data, setData] = useState<LearnDataDto | null>(null);
  const [lesson, setLesson] = useState<LearnLessonDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingComplete, setTogglingComplete] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState<number | undefined>(undefined);
  const [deliveryUrl, setDeliveryUrl] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const normalizedLessonId = useMemo(() => {
    try {
      return decodeURIComponent(lessonId);
    } catch {
      return lessonId;
    }
  }, [lessonId]);

  const fetchData = useCallback(async () => {
    const res = await getLearnDataAction(courseId);
    if (res.success && res.data) {
      setData(res.data);
      const allLessons = res.data.chapters.flatMap((ch) => ch.lessons);
      const found = allLessons.find((l) => l.id === lessonId || l.id === normalizedLessonId);
      if (!found && allLessons.length > 0) {
        router.replace(`/learn/${courseId}/lesson/${allLessons[0].id}`);
        return;
      }
      setLesson(found || null);
    }
    setLoading(false);
  }, [courseId, lessonId, normalizedLessonId, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      setCurrentTimeSec(undefined);
      void fetchData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      setDeliveryUrl(lesson?.videoUrl || null);
      if (!lesson?.mediaAssetId) return;
      void getMediaDeliveryAction(lesson.mediaAssetId).then((result) => {
        if (active && result.success && result.data) setDeliveryUrl(result.data.deliveryUrl);
      });
    });
    return () => { active = false; cancel(); };
  }, [lesson?.mediaAssetId, lesson?.videoUrl]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleComplete = () => {
    void fetchData();
    window.dispatchEvent(new Event('lms:learn-progress-updated'));
  };

  const handleToggleComplete = async () => {
    if (!lesson || togglingComplete) return;
    if (lesson.progress?.isCompleted) return;
    setTogglingComplete(true);
    const result = await completeLessonAction(lesson.id, courseId);
    await fetchData();
    if (result.success) window.dispatchEvent(new Event('lms:learn-progress-updated'));
    setTogglingComplete(false);
  };

  const lessonMeta = useMemo(() => {
    if (!data || !lesson) return { lessonNumber: 0, chapterTitle: '', chapterLessonDone: 0, chapterLessonTotal: 0 };
    const allLessons = data.chapters.flatMap((chapter) =>
      chapter.lessons.map((item) => ({ ...item, chapterTitle: chapter.title, chapterLessons: chapter.lessons })),
    );
    const index = allLessons.findIndex((item) => item.id === lesson.id);
    const current = index >= 0 ? allLessons[index] : null;
    const chapterLessonDone = current ? current.chapterLessons.filter((l) => l.progress?.isCompleted).length : 0;
    return {
      lessonNumber: index + 1,
      chapterTitle: current?.chapterTitle || '',
      chapterLessonDone,
      chapterLessonTotal: current?.chapterLessons.length || 0,
      prev: index > 0 ? allLessons[index - 1] : null,
      next: index < allLessons.length - 1 ? allLessons[index + 1] : null,
    };
  }, [data, lesson]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="size-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!data || !lesson) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
        <BookOpen className="size-12 text-slate-300" />
        <p className="text-lg font-semibold text-slate-500">Bài học không tồn tại</p>
        <Link href="/dashboard/courses">
          <Button variant="outline" className="rounded-xl">Về khóa học của tôi</Button>
        </Link>
      </div>
    );
  }

  const hasVideo = !!deliveryUrl;
  const hasTextContent = lesson.contentType === 'TEXT' && lesson.content;
  const isCompleted = lesson.progress?.isCompleted || false;

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Video / Content Area */}
      <div className="mx-auto max-w-5xl space-y-4 px-4 pt-4">
        {/* Meta Bar */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
            <BookOpen className="size-3.5 text-slate-400" />
            Bài {lessonMeta.lessonNumber}/{data.totalLessons}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
            <ListChecks className="size-3.5 text-slate-400" />
            {lessonMeta.chapterTitle || 'Nội dung'}
          </span>
          {lesson.duration > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
              <Clock3 className="size-3.5 text-slate-400" />
              {formatDuration(lesson.duration)}
            </span>
          )}
          {lesson.isFree && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">Miễn phí</span>
          )}
          {isCompleted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="size-3" />Đã xong
            </span>
          )}
        </div>

        {/* Title */}
        <h1 className="text-xl font-bold text-slate-800 leading-snug">{lesson.title}</h1>

        {/* Video */}
        {hasVideo ? (
          <VideoPlayer
            lessonId={lesson.id}
            videoUrl={deliveryUrl!}
            sourceType={lesson.sourceType}
            duration={lesson.duration}
            lastPosition={lesson.progress?.lastWatched || 0}
            isCompleted={isCompleted}
            onComplete={handleComplete}
            onPositionChange={setCurrentTimeSec}
          />
        ) : !hasTextContent ? (
          <div className="flex aspect-video items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white">
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <PlayCircle className="size-16 stroke-1" />
              <p className="text-sm font-medium">Video chưa được tải lên</p>
            </div>
          </div>
        ) : null}

        {/* Text Content */}
        {hasTextContent && (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-sm">
            <h2 className="mb-4 text-base font-bold text-slate-800">Nội dung bài học</h2>
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{lesson.content}</div>
          </div>
        )}

        {lesson.contentType !== 'TEXT' && (
          <LearnerTranscriptPanel
            lessonId={lesson.id}
            lessonVersionId={lesson.lessonVersionId}
            currentTimeSec={currentTimeSec}
          />
        )}

        <section className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm" aria-labelledby="completion-checklist-title">
          <h2 id="completion-checklist-title" className="text-base font-bold text-slate-800">Điều kiện hoàn thành</h2>
          <p className="mt-1 text-sm text-slate-600">
            Đã hoàn thành {data.completedLessons}/{data.totalLessons} bài bắt buộc.
          </p>
          {(data.course.completionPolicy?.requiredAssessmentKeys.length || 0) > 0 && (
            <p className="mt-1 text-sm text-slate-600">
              Cần đạt {data.course.completionPolicy!.requiredAssessmentKeys.length} bài đánh giá bắt buộc.
            </p>
          )}
          {data.completionDecision?.outcome === 'COMPLETED' ? (
            <p className="mt-3 font-semibold text-emerald-700">Bạn đã đáp ứng toàn bộ điều kiện của phiên bản khóa học này.</p>
          ) : data.completionDecision?.missingRequirements.length ? (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-800">
              {data.completionDecision.missingRequirements.map((requirement) => (
                <li key={requirement}>
                  {requirement.startsWith('MISSING_LESSON:')
                    ? 'Còn bài học bắt buộc chưa hoàn thành'
                    : 'Còn bài đánh giá bắt buộc chưa đạt'}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Trạng thái sẽ được đánh giá sau khi bạn hoàn thành một yêu cầu.</p>
          )}
        </section>

        {!lessonMeta.next && (data.course.completionPolicy?.requiredAssessmentKeys.length || 0) > 0 && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">Bài đánh giá bắt buộc</h2>
            {data.course.completionPolicy!.requiredAssessmentKeys.map((assessmentVersionId) => (
              <AssessmentPanel key={assessmentVersionId} assessmentVersionId={assessmentVersionId} onCompleted={handleComplete} />
            ))}
          </div>
        )}

        <QaPanel courseId={courseId} lessonId={lesson.id} />
      </div>

      {/* Floating Bottom Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-xl shadow-[0_-4px_24px_rgba(0,0,0,0.08)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          {/* Prev */}
          {lessonMeta.prev ? (
            <Link href={`/learn/${courseId}/lesson/${lessonMeta.prev.id}`} data-nav="prev" className="min-w-0 flex-1">
              <Button
                variant="ghost"
                className="w-full justify-start gap-1.5 rounded-xl px-3 py-5 h-auto text-xs font-semibold"
              >
                <ChevronLeft className="size-4 shrink-0" />
                <span className="truncate">{lessonMeta.prev.title}</span>
              </Button>
            </Link>
          ) : (
            <div className="flex-1" />
          )}

          {/* Action Icons */}
          <div className="flex items-center gap-2">
            {/* Complete Toggle */}
            <button
              type="button"
              onClick={handleToggleComplete}
              disabled={togglingComplete}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-xl border px-3 py-2.5 text-[10px] font-semibold transition-all',
                isCompleted
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600',
                togglingComplete && 'opacity-50',
              )}
            >
              {togglingComplete ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              <span>{isCompleted ? 'Đã xong' : 'Xong'}</span>
            </button>

          </div>

          {/* Next */}
          {lessonMeta.next ? (
            <Link href={`/learn/${courseId}/lesson/${lessonMeta.next.id}`} data-nav="next" className="min-w-0 flex-1">
              <Button
                className="w-full justify-end gap-1.5 rounded-xl px-3 py-5 h-auto text-xs font-semibold shadow-md shadow-primary/20"
              >
                <span className="truncate">{lessonMeta.next.title}</span>
                <ChevronRight className="size-4 shrink-0" />
              </Button>
            </Link>
          ) : (
            <div className="flex-1 flex justify-end">
              {isCompleted && !lessonMeta.next && (
                <Link href="/dashboard/courses">
                  <Button className="rounded-xl px-4 py-5 h-auto text-xs font-semibold shadow-md shadow-primary/20">
                    Về danh sách
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Keyboard shortcut hint */}
      <button
        onClick={() => setShowShortcuts(true)}
        className="fixed bottom-24 right-4 z-30 flex size-8 items-center justify-center rounded-full bg-white text-slate-400 shadow-md hover:bg-slate-100 hover:text-slate-600 transition-colors border border-slate-200"
        title="Phím tắt (?)"
      >
        <Keyboard className="size-4" />
      </button>

      {/* Shortcuts overlay */}
      {showShortcuts && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
          onClick={() => setShowShortcuts(false)}
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800">Phím tắt</h3>
              <button onClick={() => setShowShortcuts(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="size-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center gap-4">
                <kbd className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs shadow-sm"><ChevronLeft className="size-3 inline" /></kbd>
                <span>Bài học trước</span>
              </div>
              <div className="flex items-center gap-4">
                <kbd className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs shadow-sm"><ChevronRight className="size-3 inline" /></kbd>
                <span>Bài học tiếp theo</span>
              </div>
              <div className="flex items-center gap-4">
                <kbd className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs shadow-sm">?</kbd>
                <span>Đóng hướng dẫn</span>
              </div>
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
