'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2, Clock3, PlayCircle, BookOpen, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, FileText, Keyboard, ListChecks, LockKeyhole, X } from 'lucide-react';
import {
  completeLessonAction,
  getEnrollmentStatusAction,
  getLearnDataAction,
  getLearnerCreatorPathManifestAction,
  getMyLearnerCreatorPathManifestsAction,
  getMediaDeliveryAction,
  type LearnerCreatorPathManifestDto,
  type LearnerTranscriptDto,
  type LearnDataDto,
  type LearnLessonDto,
} from '@/app/actions/learning';
import { creatorAllowsDedicatedQa } from '@lms/types';
import { VideoPlayer } from '@/components/learning/lesson/video-player';
import { AssessmentPanel } from '@/components/learning/lesson/assessment-panel';
import { QaPanel } from '@/components/learning/lesson/qa-panel';
import { LearnerTranscriptPanel } from '@/components/learning/lesson/learner-transcript-panel';
import { LessonStudySidebar } from '@/components/learning/lesson/lesson-study-sidebar';
import { CreatorContentPanel } from '@/components/learning/lesson/creator-content-panel';
import { LessonReading } from '@/components/learning/lesson/lesson-reading';
import { PdfLessonViewer } from '@/components/learning/lesson/pdf-lesson-viewer';
import { CreatorPracticePanel } from '@/components/learning/lesson/creator-practice-panel';
import { CreatorPathLessonWorkspace } from '@/components/learning/lesson/creator-path-lesson-workspace';
import CreatorQaLessonPreview from '@/components/learning/lesson/creator-qa-lesson-preview';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { scheduleTask } from '@/lib/schedule-task';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';
import { resolveCreatorCourseEntry } from '@/lib/creator/creator-course-entry';
import {
  parseCreatorPathReturnContext,
  getCreatorPathReaderEntitlementCandidates,
  resolveCreatorPathReaderNavigation,
  resolveCreatorPathManifestReaderNavigation,
  type CreatorPathReaderNavigationEntry,
} from '@/lib/creator/creator-path-reader-navigation';
import { getPublicCreatorLearningPathAction } from '@/app/actions/creator-learning-path';
import { resolveLessonVideoSource, type LessonVideoSource } from '@/lib/learning/lesson-media-delivery';
import { useAppSelector } from '@/lib/redux/hooks';

type MediaDeliveryState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; source: LessonVideoSource }
  | { key: string; status: 'unavailable' };

function getMediaDeliveryKey(lesson: LearnLessonDto, courseVersionId?: string): string {
  return JSON.stringify([
    lesson.id,
    courseVersionId ?? null,
    lesson.mediaAssetId ?? null,
    lesson.mediaAssetId == null ? lesson.videoUrl ?? null : null,
  ]);
}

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
  const searchParams = useSearchParams();
  const courseId = params.courseId as string;
  const lessonId = params.lessonId as string;
  const origin = normalizeReturnIntent(searchParams.get('returnTo'));
  const requestedCreatorResourceKey = searchParams.get('creatorResourceKey');
  const requestedCreatorVersionId = searchParams.get('creatorVersionId') || searchParams.get('courseVersionId');
  const initialQaTimestamp = Number(searchParams.get('t'));
  const [qaSeekRequest, setQaSeekRequest] = useState<{ seconds: number; sequence: number }>();
  const creatorQaQuestionId = searchParams.get('questionId') || '';
  const isCreatorQaPreviewRequested = searchParams.get('creatorQaPreview') === '1';
  const isCreatorQaPreview = isCreatorQaPreviewRequested
    && /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(creatorQaQuestionId);
  const isCreatorPathPreview = searchParams.get('creatorPathPreview') === '1';
  const creatorPathId = searchParams.get('creatorPathId') || undefined;
  const rawCreatorPathRevision = searchParams.get('creatorPathRevision');
  const creatorPathRevision = rawCreatorPathRevision !== null && /^\d{1,10}$/.test(rawCreatorPathRevision)
    ? Number(rawCreatorPathRevision)
    : undefined;
  const userId = useAppSelector((state) => state.auth.user?.id);

  const [data, setData] = useState<LearnDataDto | null>(null);
  const [lesson, setLesson] = useState<LearnLessonDto | null>(null);
  const [learnerTranscript, setLearnerTranscript] = useState<LearnerTranscriptDto | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingComplete, setTogglingComplete] = useState(false);
  const [completionError, setCompletionError] = useState('');
  const [currentTimeSec, setCurrentTimeSec] = useState<number | undefined>(undefined);
  const [mediaDelivery, setMediaDelivery] = useState<MediaDeliveryState>({ key: '', status: 'loading' });
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [creatorPathContext, setCreatorPathContext] = useState<{
    slug?: string;
    data: Awaited<ReturnType<typeof getPublicCreatorLearningPathAction>>['data'] | null;
    ownedContentVersions: Record<string, string | null>;
    manifest?: LearnerCreatorPathManifestDto;
    pathId?: string;
    pathRevision?: number;
    learningMode?: 'FREE' | 'SEQUENTIAL';
    contentOrder?: string[];
    unlockedContentIds?: string[];
  } | null>(null);
  const deliveryRequestId = useRef(0);
  const loadRequestId = useRef(0);
  const courseVersionId = data?.course.courseVersionId;
  const learnerPathId = creatorPathContext?.pathId ?? creatorPathId;
  const learnerPathRevision = creatorPathContext?.pathRevision ?? creatorPathRevision;

  const normalizedLessonId = useMemo(() => {
    try {
      return decodeURIComponent(lessonId);
    } catch {
      return lessonId;
    }
  }, [lessonId]);

  useEffect(() => {
    if (isCreatorQaPreviewRequested) return;
    const context = parseCreatorPathReturnContext(origin);
    const pathId = context?.pathId ?? creatorPathId;
    const pathRevision = context?.pathRevision ?? creatorPathRevision;
    const clearPathContext = scheduleTask(() => setCreatorPathContext(null));
    if (!context && !pathId && !requestedCreatorVersionId) return clearPathContext;

    let active = true;
    void (async () => {
      const [pathResult, manifestResult, manifestsResult] = await Promise.all([
        context ? getPublicCreatorLearningPathAction(context.slug).catch(() => null) : Promise.resolve(null),
        pathId ? getLearnerCreatorPathManifestAction(pathId, pathRevision).catch(() => null) : Promise.resolve(null),
        !pathId && requestedCreatorVersionId
          ? getMyLearnerCreatorPathManifestsAction(userId).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!active) return;
      const publicPath = pathResult?.success && pathResult.data?.schemaVersion === 2 ? pathResult.data : null;
      const explicitManifest = manifestResult?.success && manifestResult.data ? manifestResult.data : null;
      const matchingManifests = !explicitManifest && manifestsResult?.success && manifestsResult.data && requestedCreatorVersionId
        ? manifestsResult.data.filter((candidate) => {
          if (context?.pathId && candidate.pathId !== context.pathId) return false;
          if (context?.pathRevision !== undefined && candidate.pathRevision !== context.pathRevision) return false;
          if (context?.slug && candidate.pathSlug && candidate.pathSlug !== context.slug) return false;
          if (!candidate.contentOrder.includes(courseId)) return false;
          const entries = Array.isArray(candidate.manifest.entries) ? candidate.manifest.entries : [];
          return entries.some((value) => value && typeof value === 'object' && !Array.isArray(value)
            && (value as Record<string, unknown>).contentId === courseId
            && (value as Record<string, unknown>).learnedCourseVersionId === requestedCreatorVersionId);
        })
        : [];
      const manifest = explicitManifest ?? (matchingManifests.length === 1 ? matchingManifests[0] : null);
      if (!publicPath && !manifest) {
        setCreatorPathContext(null);
        return;
      }
      const candidates = !manifest && publicPath ? getCreatorPathReaderEntitlementCandidates(publicPath, courseId) : [];
      const access = await Promise.all(candidates.map(async (candidate) => {
        const status = await getEnrollmentStatusAction(candidate.contentId);
        return [candidate.contentId, status.success && status.data?.enrolled
          ? status.data.courseVersionId
          : null] as const;
      }));
      if (active) setCreatorPathContext({
        slug: context?.slug ?? publicPath?.slug,
        data: publicPath,
        manifest: manifest ?? undefined,
        ownedContentVersions: manifest
          ? Object.fromEntries((Array.isArray(manifest.manifest.entries) ? manifest.manifest.entries : []).flatMap((value) => {
            if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
            const entry = value as Record<string, unknown>;
            return typeof entry.contentId === 'string' && typeof entry.learnedCourseVersionId === 'string'
              ? [[entry.contentId, entry.learnedCourseVersionId] as const]
              : [];
          }))
          : Object.fromEntries(access),
        ...(manifest ? {
          pathId: manifest.pathId,
          pathRevision: manifest.pathRevision,
          learningMode: manifest.learningMode,
          contentOrder: manifest.contentOrder,
          unlockedContentIds: manifest.unlockedContentIds,
        } : {}),
      });
    })().catch(() => {
      if (active) setCreatorPathContext(null);
    });
    return () => { active = false; clearPathContext(); };
  }, [courseId, creatorPathId, creatorPathRevision, isCreatorQaPreviewRequested, origin, requestedCreatorVersionId, userId]);

  const fetchData = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    try {
      const res = await getLearnDataAction(courseId, creatorPathId, creatorPathRevision);
      if (requestId !== loadRequestId.current) return;
      if (!res.success || !res.data) {
        setData(null);
        setLesson(null);
        setEntryError(res.code === 401
          ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục học.'
          : res.code === 403
            ? 'Bạn chưa có quyền học nội dung này. Hãy kiểm tra ghi danh hoặc lộ trình.'
            : res.code === 409
              ? 'Nội dung đang khóa theo thứ tự lộ trình hoặc phiên bản đã ghi danh đã thay đổi.'
              : 'Không thể tải bài học lúc này. Vui lòng thử lại.');
        setLoading(false);
        return;
      }

      const creatorEntry = resolveCreatorCourseEntry({
        courseVersionId: res.data.course.courseVersionId,
        requestedCreatorVersionId,
        requestedCreatorResourceKey,
        creatorContent: res.data.course.creatorContent,
        creatorContentDocument: res.data.course.creatorContentDocument,
      });
      if (creatorEntry.status === 'invalid') {
        setData(null);
        setLesson(null);
        setEntryError('Tài nguyên đã chọn không khớp với phiên bản Course bạn đã ghi danh. Hãy thử kiểm tra lại hoặc quay lại lộ trình.');
        setLoading(false);
        return;
      }
      if (creatorEntry.status === 'redirect' && creatorEntry.lessonId !== normalizedLessonId) {
        const query = new URLSearchParams({ creatorVersionId: requestedCreatorVersionId! });
        if (requestedCreatorResourceKey) query.set('creatorResourceKey', requestedCreatorResourceKey);
        if (creatorPathId) query.set('creatorPathId', creatorPathId);
        if (creatorPathRevision !== undefined) query.set('creatorPathRevision', String(creatorPathRevision));
        router.replace(withNestedReturnIntent(`/learn/${courseId}/lesson/${encodeURIComponent(creatorEntry.lessonId)}?${query.toString()}`, origin));
        return;
      }

      setEntryError(null);
      setData(res.data);
      const allLessons = res.data.chapters.flatMap((ch) => ch.lessons);
      const found = allLessons.find((l) => l.id === lessonId || l.id === normalizedLessonId);
      if (!found && allLessons.length > 0) {
        if (creatorEntry.status === 'redirect') {
          setData(null);
          setLesson(null);
          setEntryError('Tài nguyên không còn gắn với bài học trong phiên bản đã ghim. Hãy thử lại hoặc quay lại lộ trình.');
          setLoading(false);
          return;
        }
        router.replace(withNestedReturnIntent(`/learn/${courseId}/lesson/${allLessons[0].id}`, origin));
        return;
      }
      setLesson(found || null);
      setLearnerTranscript(null);
      setLoading(false);
    } catch {
      if (requestId !== loadRequestId.current) return;
      setData(null);
      setLesson(null);
      setEntryError('Chưa thể kiểm tra quyền truy cập theo phiên bản đã chọn. Hãy thử lại hoặc quay lại lộ trình.');
      setLoading(false);
    }
  }, [courseId, lessonId, normalizedLessonId, origin, requestedCreatorResourceKey, requestedCreatorVersionId, creatorPathId, creatorPathRevision, router]);

  useEffect(() => {
    if (isCreatorQaPreviewRequested) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setCurrentTimeSec(undefined);
      setCompletionError('');
      setEntryError(null);
      void fetchData();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      loadRequestId.current += 1;
    };
  }, [fetchData, isCreatorQaPreviewRequested, userId]);

  useEffect(() => {
    const scrollRegion = document.getElementById('learn-scroll-region');
    if (scrollRegion) scrollRegion.scrollTop = 0;
  }, [normalizedLessonId]);

  const mediaDeliveryKey = useMemo(() => lesson
    ? getMediaDeliveryKey(lesson, courseVersionId)
    : '', [lesson, courseVersionId]);

  const requestMediaDelivery = useCallback(async () => {
    if (!lesson) return;

    const key = getMediaDeliveryKey(lesson, courseVersionId);
    const requestId = ++deliveryRequestId.current;
    setMediaDelivery({ key, status: 'loading' });

    if (lesson.mediaAssetId == null) {
      const source = resolveLessonVideoSource({ legacyVideoUrl: lesson.videoUrl });
      if (requestId === deliveryRequestId.current) {
        setMediaDelivery(source ? { key, status: 'ready', source } : { key, status: 'unavailable' });
      }
      return;
    }

    try {
      const result = await getMediaDeliveryAction(lesson.mediaAssetId);
      if (requestId !== deliveryRequestId.current) return;
      if (!result.success || !result.data) {
        setMediaDelivery({ key, status: 'unavailable' });
        return;
      }

      const source = resolveLessonVideoSource({
        mediaAssetId: lesson.mediaAssetId,
        delivery: result.data,
      });
      setMediaDelivery(source ? { key, status: 'ready', source } : { key, status: 'unavailable' });
    } catch {
      if (requestId === deliveryRequestId.current) setMediaDelivery({ key, status: 'unavailable' });
    }
  }, [lesson, courseVersionId]);

  useEffect(() => {
    if (isCreatorQaPreviewRequested) return;
    if (!lesson) return;
    const cancel = scheduleTask(() => { void requestMediaDelivery(); });
    return () => {
      deliveryRequestId.current += 1;
      cancel();
    };
  }, [isCreatorQaPreviewRequested, lesson, requestMediaDelivery]);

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

  const refreshCreatorPathProgress = async () => {
    if (!learnerPathId) return;
    try {
      const response = await getLearnerCreatorPathManifestAction(learnerPathId, learnerPathRevision);
      const manifestData = response.success ? response.data : null;
      if (!manifestData || manifestData.pathId !== learnerPathId
        || (learnerPathRevision !== undefined && manifestData.pathRevision !== learnerPathRevision)) {
        setCompletionError('Tiến độ đã được lưu nhưng chưa tải lại được lộ trình. Hãy tải lại trang để tiếp tục.');
        return;
      }
      setCreatorPathContext((current) => current
        && current.pathId === learnerPathId
        && (current.pathRevision === undefined || current.pathRevision === manifestData.pathRevision)
        ? {
          ...current,
          manifest: manifestData,
          pathRevision: manifestData.pathRevision,
          learningMode: manifestData.learningMode,
          contentOrder: manifestData.contentOrder,
          unlockedContentIds: manifestData.unlockedContentIds,
        } : current);
    } catch {
      setCompletionError('Tiến độ đã được lưu nhưng chưa tải lại được lộ trình. Hãy tải lại trang để tiếp tục.');
    }
  };

  const handleComplete = async () => {
    await Promise.all([fetchData(), refreshCreatorPathProgress()]);
    window.dispatchEvent(new Event('lms:learn-progress-updated'));
  };

  const retryMediaDelivery = () => { void requestMediaDelivery(); };

  const handleToggleComplete = async () => {
    if (!lesson || togglingComplete) return;
    if (lesson.progress?.isCompleted) return;
    setTogglingComplete(true);
    setCompletionError('');
    try {
      const result = await completeLessonAction(lesson.id, courseId, undefined, learnerPathId, learnerPathRevision);
      if (result.success) {
        await handleComplete();
      }
      else setCompletionError(result.code === 409
        ? 'Chưa đủ điều kiện hoàn thành bài học hoặc lộ trình yêu cầu hoàn thành bài trước.'
        : result.code === 403
          ? 'Bạn không còn quyền ghi nhận tiến độ cho bài học này.'
          : 'Chưa thể ghi nhận hoàn thành bài học. Vui lòng thử lại.');
      if (!result.success) await fetchData();
    } catch {
      setCompletionError('Không thể hoàn thành bài học lúc này. Hãy thử lại.');
    } finally {
      setTogglingComplete(false);
    }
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

  const creatorPathReturnContext = parseCreatorPathReturnContext(origin);
  const isCreatorPathLearning = Boolean(
    requestedCreatorVersionId
    || creatorPathContext?.manifest
    || creatorPathReturnContext
    || data?.course.creatorResourceKind === 'CONTENT'
    || data?.course.creatorContentDocument
    || data?.course.creatorContent?.format === 'SINGLE_VIDEO',
  );
  const manifest = creatorPathContext?.manifest;
  const inferredCreatorPathHref = manifest?.pathSlug
    ? `/creator-paths/${encodeURIComponent(manifest.pathSlug)}?${new URLSearchParams({
      view: 'sections',
      pathId: manifest.pathId,
      revision: String(manifest.pathRevision),
    }).toString()}`
    : '/dashboard/creator-paths';
  const creatorPathReturnHref = creatorPathReturnContext && origin
    ? origin
    : inferredCreatorPathHref;
  const readerReturnHref = isCreatorPathLearning
    ? creatorPathReturnHref
    : origin || (data?.course.slug
      ? `/courses/${encodeURIComponent(data.course.slug)}?readerReturnFocus=1`
      : '/dashboard/courses');
  const creatorPathNavigation = isCreatorPathPreview ? null : creatorPathContext?.manifest
    ? resolveCreatorPathManifestReaderNavigation(
      creatorPathContext.manifest,
      courseId,
      origin || '/dashboard/creator-paths',
      creatorPathContext.data,
    )
    : creatorPathReturnContext && creatorPathContext?.data && creatorPathReturnContext.slug === creatorPathContext.slug
      ? resolveCreatorPathReaderNavigation(creatorPathContext.data, courseId, creatorPathReturnContext, creatorPathContext.ownedContentVersions)
      : null;
  const hasCreatorPathNavigation = creatorPathNavigation !== null;
  const previousNavigation: CreatorPathReaderNavigationEntry | null = isCreatorPathPreview ? null : hasCreatorPathNavigation
    ? creatorPathNavigation.previous
    : lessonMeta.prev ? {
      contentId: courseId,
      title: lessonMeta.prev.title,
      href: withNestedReturnIntent(`/learn/${courseId}/lesson/${lessonMeta.prev.id}`, origin),
    } : null;
  const nextNavigation: CreatorPathReaderNavigationEntry | null = isCreatorPathPreview ? null : hasCreatorPathNavigation
    ? creatorPathNavigation.next
    : lessonMeta.next ? {
      contentId: courseId,
      title: lessonMeta.next.title,
      href: withNestedReturnIntent(`/learn/${courseId}/lesson/${lessonMeta.next.id}`, origin),
    } : null;
  const nextContentIsLocked = Boolean(
    creatorPathContext?.learningMode === 'SEQUENTIAL'
    && nextNavigation
    && creatorPathContext.unlockedContentIds
    && !creatorPathContext.unlockedContentIds.includes(nextNavigation.contentId),
  );
  const previousContentIsLocked = Boolean(
    creatorPathContext?.learningMode === 'SEQUENTIAL'
    && creatorPathContext.unlockedContentIds
    && previousNavigation
    && !creatorPathContext.unlockedContentIds.includes(previousNavigation.contentId),
  );

  const closeContentReader = () => router.push(readerReturnHref);

  if (isCreatorQaPreviewRequested) {
    if (!isCreatorQaPreview) {
      return <div className="flex min-h-screen items-center justify-center px-4 text-center" role="alert">
        <p className="text-sm font-semibold text-slate-700">Không thể xác nhận câu hỏi cần mở.</p>
      </div>;
    }
    return <CreatorQaLessonPreview courseId={courseId} lessonId={lessonId} questionId={creatorQaQuestionId} />;
  }

  if (loading && data && lesson) {
    const nextLesson = data.chapters.flatMap((chapter) => chapter.lessons).find((item) => item.id === normalizedLessonId);

    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-5xl items-start px-4 py-8 md:px-8" aria-busy="true">
        <section className="w-full" role="status" aria-live="polite">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">Đang chuyển bài học</span>
              <span className="block truncate text-xs text-muted-foreground">
                {nextLesson?.title ? `Đang mở “${nextLesson.title}”…` : 'Đang tải nội dung bài học mới…'}
              </span>
            </span>
          </div>
          <div className="space-y-4" aria-hidden="true">
            <div className="h-6 w-2/5 rounded-md bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
            <div className="aspect-video w-full rounded-2xl bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
            <div className="h-20 w-full rounded-2xl border border-slate-200 bg-white/80 motion-safe:animate-pulse motion-reduce:animate-none" />
          </div>
        </section>
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-xl lg:left-80" aria-hidden="true">
          <div className="mx-auto flex max-w-5xl justify-end px-4 py-3">
            <div className="h-12 w-full max-w-[22rem] rounded-xl bg-primary/15 motion-safe:animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    );
  }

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
        {entryError ? <p role="alert" className="max-w-xl text-center text-sm font-semibold text-slate-700">{entryError}</p> : <p className="text-lg font-semibold text-slate-500">Bài học không tồn tại</p>}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {entryError && <Button type="button" variant="outline" className="rounded-xl" onClick={() => { setLoading(true); void fetchData(); }}>Thử lại</Button>}
          <Link href={withNestedReturnIntent('/dashboard?resume=goal', origin)}>
            <Button variant="outline" className="rounded-xl">Quay lại lộ trình</Button>
          </Link>
          <Link href="/dashboard/courses">
            <Button variant="ghost" className="rounded-xl">Về khóa học của tôi</Button>
          </Link>
        </div>
      </div>
    );
  }

  const visibleMediaDelivery: MediaDeliveryState = mediaDelivery.key === mediaDeliveryKey
    ? mediaDelivery
    : { key: mediaDeliveryKey, status: 'loading' };
  const hasVideo = visibleMediaDelivery.status === 'ready';
  const contentDocument = lesson.creatorContentDocument ?? data.course.creatorContentDocument;
  const isNewCreatorContent = data.course.creatorResourceKind === 'CONTENT' || Boolean(data.course.creatorContentDocument);
  const isCreatorContent = isNewCreatorContent || Boolean(data.course.creatorContent?.format === 'SINGLE_VIDEO');
  const contentPractices = contentDocument?.practice ?? [];
  const primaryDocumentLesson = contentDocument && Boolean(lesson.stableLessonKey)
    && contentDocument.lesson.stableLessonKey === lesson.stableLessonKey
    ? contentDocument.lesson
    : null;
  const articleBody = primaryDocumentLesson?.format === 'ARTICLE' && primaryDocumentLesson.source.kind === 'TEXT'
    ? primaryDocumentLesson.source.body
    : lesson.content;
  const pdfMediaAssetId = primaryDocumentLesson?.format === 'ARTICLE' && primaryDocumentLesson.source.kind === 'PDF'
    ? primaryDocumentLesson.source.mediaAssetId
    : null;
  const hasTextContent = Boolean((lesson.contentType === 'TEXT' || primaryDocumentLesson?.format === 'ARTICLE') && articleBody);
  const isVideoLesson = lesson.contentType === 'VIDEO' || lesson.contentType === 'YOUTUBE' || !!lesson.videoUrl || !!lesson.mediaAssetId;
  const isCreatorWorkspace = isNewCreatorContent;
  const isCreatorVideoWorkspace = isNewCreatorContent
    && isVideoLesson
    && lesson.contentType !== 'TEXT'
    && primaryDocumentLesson?.format !== 'ARTICLE';
  const isCompleted = lesson.progress?.isCompleted || false;
  const isCreatorPathReader = Boolean(
    isNewCreatorContent
    && !isCreatorPathPreview
    && (creatorPathId || creatorPathReturnContext || creatorPathContext?.manifest),
  );
  const creatorContent = data.course.creatorContent?.format === 'SINGLE_VIDEO' ? data.course.creatorContent : null;
  const hasDedicatedCreatorQa = data.course.effectiveQaEnabled ?? creatorAllowsDedicatedQa(
    data.course.creatorContent,
    data.course.completionPolicy?.supportPromise,
  );
  const creatorPathReaderSections = [
    ...(isVideoLesson ? [{ id: 'creator-path-video', label: 'Video bài học' }] : []),
    ...(hasTextContent ? [{ id: 'creator-path-reading', label: 'Nội dung bài học' }] : []),
    ...(pdfMediaAssetId && data.course.courseVersionId ? [{ id: 'creator-path-pdf', label: 'Tài liệu PDF' }] : []),
    ...(contentPractices.length > 0 && lesson.lessonVersionId && data.course.courseVersionId ? [{ id: 'creator-path-practice', label: 'Bài tập tự luyện' }] : []),
    ...(!isCreatorWorkspace && data.enrolled && hasDedicatedCreatorQa ? [{ id: 'creator-path-qa', label: 'Hỏi đáp' }] : []),
    ...(!isCreatorWorkspace && contentDocument && contentDocument.attachments.length > 0 && data.course.courseVersionId ? [{ id: 'creator-path-attachments', label: 'PDF đính kèm' }] : []),
  ];

  const lessonMainContent = (
      <div key={lesson.id} className={isCreatorWorkspace
        ? 'w-full min-w-0 space-y-4 animate-in fade-in duration-200 motion-reduce:animate-none'
        : `mx-auto w-full max-w-5xl space-y-4 px-4 pt-4 animate-in fade-in duration-200 motion-reduce:animate-none ${isNewCreatorContent ? 'flex-1' : ''}`}>
        {/* Meta Bar */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
          {isCreatorContent ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
              {isVideoLesson ? <PlayCircle className="size-3.5 text-primary" /> : <BookOpen className="size-3.5 text-primary" />}
              {isVideoLesson ? 'Video chính' : 'Bài học chính'}
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
                <BookOpen className="size-3.5 text-slate-400" />
                Bài {lessonMeta.lessonNumber}/{data.totalLessons}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
                <ListChecks className="size-3.5 text-slate-400" />
                {lessonMeta.chapterTitle || 'Nội dung'}
              </span>
            </>
          )}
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
        {hasVideo && visibleMediaDelivery.status === 'ready' ? (
          <div id={isCreatorPathReader ? 'creator-path-video' : undefined} className={isCreatorPathReader ? 'scroll-mt-24' : undefined}>
          <VideoPlayer
            lessonId={lesson.id}
            courseId={courseId}
            creatorPathId={learnerPathId}
            creatorPathRevision={learnerPathRevision}
            videoUrl={visibleMediaDelivery.source.url}
            sourceType={visibleMediaDelivery.source.sourceType}
            signedPlayback={visibleMediaDelivery.source.signedPlayback}
            publicExternalReference={visibleMediaDelivery.source.publicExternalReference}
            onRetryDelivery={lesson.mediaAssetId != null ? retryMediaDelivery : undefined}
            duration={lesson.duration}
            lastPosition={lesson.progress?.lastWatched || 0}
            isCompleted={isCompleted}
            completionRule={lesson.completionRule}
            captions={learnerTranscript?.segments}
            captionLanguage={learnerTranscript?.language}
            onComplete={handleComplete}
            onPositionChange={setCurrentTimeSec}
            seekRequest={qaSeekRequest ?? (searchParams.has('t') && Number.isFinite(initialQaTimestamp) && initialQaTimestamp >= 0 ? { seconds: initialQaTimestamp, sequence: 0 } : undefined)}
          />
          </div>
        ) : isVideoLesson ? (
          <div id={isCreatorPathReader ? 'creator-path-video' : undefined} className={`flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 text-center ${isCreatorPathReader ? 'scroll-mt-24' : ''}`}>
            {visibleMediaDelivery.status === 'loading' ? (
              <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 text-slate-600">
                <Loader2 className="size-8 animate-spin text-primary" />
                <p className="text-sm font-medium">Đang xác nhận quyền phát video...</p>
              </div>
            ) : (
              <div role="alert" className="flex flex-col items-center gap-3 text-slate-700">
                <PlayCircle className="size-12 stroke-1 text-slate-400" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Video chưa sẵn sàng</p>
                  <p className="max-w-md text-sm text-slate-600">Không thể xác nhận nguồn phát. Hãy thử lại hoặc liên hệ hỗ trợ.</p>
                </div>
                {lesson.mediaAssetId != null && (
                  <Button type="button" variant="outline" onClick={retryMediaDelivery} className="rounded-xl">
                    Thử lại
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : pdfMediaAssetId ? null : !hasTextContent ? (
          <div className="flex aspect-video items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white">
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <PlayCircle className="size-16 stroke-1" />
              <p className="text-sm font-medium">Video chưa được tải lên</p>
            </div>
          </div>
        ) : null}

        {isCreatorVideoWorkspace ? (
          <details className="rounded-xl border border-white/80 bg-white/75 shadow-xs">
            <summary aria-label="Phụ đề và bản chép lời đã duyệt" className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">Phụ đề và bản chép lời đã duyệt</span>
              <span className="hidden text-xs font-medium text-muted-foreground sm:inline">Trong thẻ Transcript</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </summary>
            <p className="border-t border-slate-100 px-4 py-3 text-sm text-muted-foreground">
              Bản chép lời có thể tìm kiếm và chọn thời điểm trong thẻ Transcript của bảng học tập.
            </p>
          </details>
        ) : null}

        {pdfMediaAssetId && data.course.courseVersionId ? (
          <div id={isCreatorPathReader ? 'creator-path-pdf' : undefined} className={isCreatorPathReader ? 'scroll-mt-24' : undefined}>
            <PdfLessonViewer mediaAssetId={pdfMediaAssetId} courseVersionId={data.course.courseVersionId} title={lesson.title} />
          </div>
        ) : null}

        {/* Text Content */}
        {hasTextContent && (
          <div id={isCreatorPathReader ? 'creator-path-reading' : undefined} className={`min-w-0 rounded-2xl border border-border/60 bg-white p-5 sm:p-8 ${isCreatorPathReader ? 'scroll-mt-24' : ''}`}>
            <div className="mx-auto max-w-[72ch]"><h2 className="mb-6 text-lg font-semibold text-foreground">Nội dung bài học</h2>
            <LessonReading content={articleBody!} /></div>
          </div>
        )}

        {completionError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {completionError}
          </p>
        )}

        {(!isNewCreatorContent || isVideoLesson) && !isCreatorVideoWorkspace && lesson.contentType !== 'TEXT' && (
          <LearnerTranscriptPanel
            key={`${lesson.id}:${lesson.lessonVersionId || ''}`}
            lessonId={lesson.id}
            lessonVersionId={lesson.lessonVersionId}
            currentTimeSec={currentTimeSec}
            onTranscriptChange={setLearnerTranscript}
            onSeekVideo={(seconds) => setQaSeekRequest((current) => ({ seconds, sequence: (current?.sequence ?? 0) + 1 }))}
          />
        )}

        {creatorContent ? (
          <CreatorContentPanel
            creatorContent={creatorContent}
            courseVersionNumber={data.course.courseVersionNumber}
            focusedResourceKey={requestedCreatorVersionId === data.course.courseVersionId ? requestedCreatorResourceKey : null}
          />
        ) : null}

        {contentPractices.length > 0 && lesson.lessonVersionId && data.course.courseVersionId ? (
          <div id={isCreatorPathReader ? 'creator-path-practice' : undefined} className={isCreatorPathReader ? 'scroll-mt-24' : undefined}>
          <CreatorPracticePanel
            courseId={courseId}
            courseVersionId={data.course.courseVersionId}
            lessonVersionId={lesson.lessonVersionId}
            practices={contentPractices}
            canSelfCheck={data.enrolled}
            supportsSubmissions={data.course.creatorResourceKind === 'CONTENT'}
          />
          </div>
        ) : null}

        {!isCreatorContent ? <section className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm" aria-labelledby="completion-checklist-title">
          <h2 id="completion-checklist-title" className="text-base font-bold text-slate-800">{isCreatorContent ? 'Tiến độ Content' : 'Điều kiện hoàn thành'}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {isCreatorContent
              ? `Đã hoàn thành ${data.completedLessons}/${data.totalLessons} bài học chính.`
              : `Đã hoàn thành ${data.completedLessons}/${data.totalLessons} bài bắt buộc.`}
          </p>
          {!creatorContent && (data.course.completionPolicy?.requiredAssessmentKeys.length || 0) > 0 && (
            <p className="mt-1 text-sm text-slate-600">
              Cần đạt {data.course.completionPolicy!.requiredAssessmentKeys.length} bài đánh giá bắt buộc.
            </p>
          )}
          {!creatorContent && lessonMeta.next && (data.course.completionPolicy?.requiredAssessmentKeys.length || 0) > 0 && (
            <p className="mt-1 text-sm text-slate-600">Bài đánh giá tổng kết sẽ xuất hiện sau bài học cuối.</p>
          )}
          {data.completionDecision?.outcome === 'COMPLETED' ? (
            <p className="mt-3 font-semibold text-emerald-700">{isCreatorContent
              ? 'Bạn đã hoàn thành bài học trong phiên bản Content này.'
              : 'Bạn đã đáp ứng toàn bộ điều kiện của phiên bản khóa học này.'}</p>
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
            <p className="mt-3 text-sm text-slate-500">{isCreatorContent
              ? 'Tiến độ được lưu theo phiên bản Content bạn đang học.'
              : 'Trạng thái sẽ được đánh giá sau khi bạn hoàn thành một yêu cầu.'}</p>
          )}
          {creatorContent && data.course.completionPolicy?.certificateEligible === false ? (
            <p className="mt-2 text-sm text-slate-600">Phiên bản này không cấp chứng chỉ.</p>
          ) : null}
        </section> : null}

        {!creatorContent && !lessonMeta.next && (data.course.completionPolicy?.requiredAssessmentKeys.length || 0) > 0 && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">Bài đánh giá bắt buộc</h2>
            {data.course.completionPolicy!.requiredAssessmentKeys.map((assessmentVersionId) => (
              <AssessmentPanel key={assessmentVersionId} assessmentVersionId={assessmentVersionId} onCompleted={handleComplete} />
            ))}
          </div>
        )}

        {data.enrolled && !isCreatorWorkspace ? (
          <div id={isCreatorPathReader ? 'creator-path-qa' : undefined} className={isCreatorPathReader ? 'scroll-mt-24' : undefined}>
            <QaPanel courseId={courseId} lessonId={lesson.id} supportEnabled={hasDedicatedCreatorQa} contentMode={isNewCreatorContent}
              courseVersionId={courseVersionId} creatorPathId={learnerPathId} creatorPathRevision={learnerPathRevision}
              currentTimeSec={currentTimeSec} isVideoLesson={lesson.contentType === 'VIDEO' || lesson.contentType === 'YOUTUBE'}
              initialQuestionId={searchParams.get('questionId') || undefined}
              onSeekVideo={(seconds) => setQaSeekRequest((current) => ({ seconds, sequence: (current?.sequence ?? 0) + 1 }))} />
          </div>
        ) : null}

        {contentDocument && contentDocument.attachments.length > 0 && data.course.courseVersionId && !isCreatorWorkspace ? (
          <section id={isCreatorPathReader ? 'creator-path-attachments' : undefined} className={`space-y-4 ${isCreatorPathReader ? 'scroll-mt-24' : ''}`} aria-labelledby="creator-content-attachments-title">
            <div>
              <h2 id="creator-content-attachments-title" className="text-base font-bold text-slate-800">PDF đính kèm</h2>
              <p className="mt-1 text-sm text-slate-600">Tài liệu đi kèm bài học này.</p>
            </div>
            {contentDocument.attachments.map((attachment) => (
              <PdfLessonViewer
                key={attachment.mediaAssetId}
                mediaAssetId={attachment.mediaAssetId}
                courseVersionId={data.course.courseVersionId!}
                title={attachment.title}
              />
            ))}
          </section>
        ) : null}
      </div>
  );

  const lessonOverview = (
    <section className="space-y-4 p-4" aria-labelledby="lesson-overview-title">
      <div>
        <h2 id="lesson-overview-title" className="text-sm font-bold text-foreground">Bài học</h2>
        <p className="mt-1 break-words text-sm text-muted-foreground">{lesson.title}</p>
      </div>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Khóa học</dt>
          <dd className="mt-0.5 break-words font-semibold text-foreground">{data.course.title}</dd>
        </div>
        {creatorPathContext?.data?.title ? (
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Lộ trình Creator</dt>
            <dd className="mt-0.5 break-words font-semibold text-foreground">{creatorPathContext.data.title}</dd>
          </div>
        ) : null}
        {lesson.duration > 0 ? (
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Thời lượng</dt>
            <dd className="mt-0.5 font-semibold text-foreground">{formatDuration(lesson.duration)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Trạng thái</dt>
          <dd className="mt-0.5 font-semibold text-foreground">{isCompleted ? 'Đã hoàn thành' : 'Chưa hoàn thành'}</dd>
        </div>
      </dl>
    </section>
  );

  const lessonTranscript = (
    <LearnerTranscriptPanel
      key={`${lesson.id}:${lesson.lessonVersionId || ''}`}
      lessonId={lesson.id}
      lessonVersionId={lesson.lessonVersionId}
      currentTimeSec={currentTimeSec}
      onTranscriptChange={setLearnerTranscript}
      onSeekVideo={(seconds) => setQaSeekRequest((current) => ({ seconds, sequence: (current?.sequence ?? 0) + 1 }))}
      variant="sidebar"
    />
  );

  const lessonQa = data.enrolled ? (
    <div>
      <QaPanel courseId={courseId} lessonId={lesson.id} supportEnabled={hasDedicatedCreatorQa} contentMode={isNewCreatorContent}
        courseVersionId={courseVersionId} creatorPathId={learnerPathId} creatorPathRevision={learnerPathRevision}
        currentTimeSec={currentTimeSec} isVideoLesson={lesson.contentType === 'VIDEO' || lesson.contentType === 'YOUTUBE'}
        initialQuestionId={searchParams.get('questionId') || undefined}
        onSeekVideo={(seconds) => setQaSeekRequest((current) => ({ seconds, sequence: (current?.sequence ?? 0) + 1 }))} />
      <p role="status" className="hidden only:block p-4 text-sm text-muted-foreground">Bài học này chưa có nội dung hỏi đáp.</p>
    </div>
  ) : (
    <p className="p-4 text-sm text-muted-foreground">Hỏi đáp chỉ khả dụng với người học đã ghi danh khóa học.</p>
  );

  const lessonResources = contentDocument && contentDocument.attachments.length > 0 && data.course.courseVersionId ? (
    <section className="space-y-4 p-4" aria-labelledby="creator-content-attachments-title">
      <div>
        <h2 id="creator-content-attachments-title" className="text-sm font-bold text-foreground">PDF đính kèm</h2>
        <p className="mt-1 text-sm text-muted-foreground">Tài liệu đi kèm bài học này.</p>
      </div>
      {contentDocument.attachments.map((attachment) => (
        <PdfLessonViewer
          key={attachment.mediaAssetId}
          mediaAssetId={attachment.mediaAssetId}
          courseVersionId={data.course.courseVersionId!}
          title={attachment.title}
        />
      ))}
    </section>
  ) : (
    <p className="p-4 text-sm text-muted-foreground">Bài học này chưa có tài liệu đính kèm.</p>
  );

  const lessonNavigationContent = (
    <div className={cn(
      'mx-auto grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4',
      isCreatorWorkspace ? 'max-w-none' : 'max-w-5xl'
    )}>
      {previousNavigation && !previousContentIsLocked ? (
        <Button asChild variant="ghost" className="h-auto min-w-0 w-full max-w-[22rem] justify-self-start justify-start gap-2 rounded-xl px-2 py-2.5 text-left text-xs font-semibold sm:px-3">
          <Link href={previousNavigation.href} data-nav="prev">
            <ChevronLeft className="size-4 shrink-0" />
            <span className="min-w-0">
              <span className="block text-[10px] font-medium text-muted-foreground">{hasCreatorPathNavigation ? 'CONTENT TRƯỚC' : 'BÀI TRƯỚC'}</span>
              <span className="block max-w-[32vw] truncate">{previousNavigation.title}</span>
            </span>
          </Link>
        </Button>
      ) : previousNavigation ? (
        <div aria-disabled="true" className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-2.5 text-xs font-semibold text-muted-foreground sm:px-3">
          <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-medium">{hasCreatorPathNavigation ? 'CONTENT TRƯỚC' : 'BÀI TRƯỚC'}</span>
            <span className="block max-w-[32vw] truncate">{previousNavigation.title}</span>
          </span>
          <LockKeyhole className="size-3.5 shrink-0" aria-label="Đang khóa" />
        </div>
      ) : <div aria-hidden="true" />}

      <div className="flex items-center justify-center gap-2">
        {!isVideoLesson ? (
          <button
            type="button"
            onClick={handleToggleComplete}
            disabled={togglingComplete}
            className={cn(
              'flex flex-col items-center gap-0.5 rounded-xl border px-3 py-2.5 text-[10px] font-semibold transition-colors',
              isCompleted
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-200 bg-white text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800',
              togglingComplete && 'opacity-50',
            )}
          >
            {togglingComplete ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            <span>{isCompleted ? 'Đã xong' : 'Xong'}</span>
          </button>
        ) : isCreatorVideoWorkspace && isCompleted ? (
          <div role="status" className="flex flex-col items-center gap-0.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[10px] font-semibold text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            <span>Đã xong</span>
          </div>
        ) : null}
      </div>

      {nextNavigation && !nextContentIsLocked ? (
        <Button asChild className="h-auto min-w-0 w-full max-w-[22rem] justify-self-end justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold shadow-md shadow-primary/20 sm:px-4">
          <Link href={nextNavigation.href} data-nav="next">
            <span className="min-w-0">
              <span className="block text-[10px] font-medium text-primary-foreground/75">{hasCreatorPathNavigation ? 'CONTENT TIẾP THEO' : 'TIẾP THEO'}</span>
              <span className="block max-w-[32vw] truncate">{nextNavigation.title}</span>
            </span>
            <ChevronRight className="size-4 shrink-0" />
          </Link>
        </Button>
      ) : (
        <div className="flex min-w-0 justify-self-end">
          {nextNavigation && nextContentIsLocked ? (
            <p className="max-w-[18rem] text-right text-xs font-medium text-muted-foreground">Hoàn thành Content hiện tại để mở bài tiếp theo.</p>
          ) : null}
          {isCompleted && !nextNavigation ? (
            <Button asChild className="h-auto rounded-xl px-4 py-3 text-xs font-semibold shadow-md shadow-primary/20">
              <Link href={readerReturnHref}>
                {isCreatorPathLearning ? 'Về lộ trình Creator' : 'Về danh sách'}
              </Link>
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );

  const lessonExperience = (
    <div className={isNewCreatorContent ? 'glass-page flex min-h-dvh flex-col' : 'min-h-screen bg-slate-50/60 pb-24'}>
      {isNewCreatorContent && (
        <header className="glass-navbar sticky top-0 z-30 border-b border-white/70">
          <div className={cn(
            'relative mx-auto flex w-full items-center justify-between gap-3 px-4',
            isCreatorWorkspace ? 'max-w-[1920px] py-4' : 'max-w-5xl py-3',
          )}>
            <Button type="button" variant="outline" size="sm" onClick={closeContentReader} className="shrink-0 gap-1.5 rounded-xl bg-white/80 font-semibold">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Quay lại
            </Button>
            <p className={cn(
              'truncate font-bold text-foreground/85',
              isCreatorWorkspace
                ? 'pointer-events-none absolute left-1/2 max-w-[calc(100%-13rem)] -translate-x-1/2 text-center text-base lg:max-w-[calc(100%-14rem)] lg:text-lg'
                : 'min-w-0 flex-1 text-center text-xs sm:text-sm',
            )}>
              {lesson.title}
            </p>
            <span className="w-16 shrink-0" aria-hidden="true" />
          </div>
        </header>
      )}
      <CreatorPathLessonWorkspace
        enabled={isCreatorPathReader}
        wide={isCreatorWorkspace}
        pathTitle={creatorPathContext?.data?.title || 'Lộ trình Creator'}
        returnHref={readerReturnHref}
        currentTitle={lesson.title}
        previous={previousNavigation}
        next={nextNavigation}
        previousLocked={previousContentIsLocked}
        nextLocked={nextContentIsLocked}
        sections={creatorPathReaderSections}
      >
        {isCreatorWorkspace ? (
          <div className="mx-auto grid w-full max-w-[1920px] min-h-0 flex-1 grid-cols-1 items-start gap-5 pt-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,min(38vw,520px))] xl:items-stretch xl:gap-6">
            <div className="flex min-h-0 min-w-0 flex-col gap-4 xl:min-h-[calc(100dvh-81px)]">
              {lessonMainContent}
              <div className="sticky bottom-0 z-20 mt-auto w-full min-w-0 shrink-0 rounded-t-2xl border border-b-0 border-white/80 bg-white/95 shadow-sm backdrop-blur-xl">
                {lessonNavigationContent}
              </div>
            </div>
            <aside className="min-w-0 xl:sticky xl:top-20 xl:self-start" aria-label="Bảng học tập">
              <LessonStudySidebar
                key={lesson.id}
                showTranscript={isCreatorVideoWorkspace}
                initialTab={searchParams.has('questionId') ? 'qa' : isCreatorVideoWorkspace ? 'transcript' : 'overview'}
                overview={lessonOverview}
                transcript={lessonTranscript}
                qa={lessonQa}
                resources={lessonResources}
              />
            </aside>
          </div>
        ) : (
          <>
            {lessonMainContent}
            <div className={isNewCreatorContent
              ? 'sticky bottom-0 inset-x-0 z-30 mt-auto border-t border-slate-200/80 bg-white/95 backdrop-blur-xl shadow-[0_-4px_24px_rgba(0,0,0,0.08)]'
              : 'fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-xl shadow-[0_-4px_24px_rgba(0,0,0,0.08)] lg:left-80'}>
              {lessonNavigationContent}
            </div>
          </>
        )}
      </CreatorPathLessonWorkspace>

      {/* Keyboard shortcut hint */}
      <button
        type="button"
        onClick={() => setShowShortcuts(true)}
        aria-label="Mở hướng dẫn phím tắt"
        aria-haspopup="dialog"
        className="fixed bottom-24 right-4 z-30 flex size-8 items-center justify-center rounded-full bg-white text-slate-400 shadow-md hover:bg-slate-100 hover:text-slate-600 transition-colors border border-slate-200"
        title="Phím tắt (?)"
      >
        <Keyboard className="size-4" />
      </button>

      {/* Shortcuts overlay */}
      <Dialog
        open={showShortcuts}
        onOpenChange={setShowShortcuts}
        aria-labelledby="shortcut-dialog-title"
      >
        <DialogContent className="max-w-md">
          <div className="mb-4 flex items-center justify-between">
            <DialogTitle id="shortcut-dialog-title" className="text-base">Phím tắt</DialogTitle>
            <button type="button" onClick={() => setShowShortcuts(false)} aria-label="Đóng hướng dẫn phím tắt" className="rounded-lg p-1 hover:bg-slate-100">
              <X className="size-4 text-slate-500" />
            </button>
          </div>
          <div className="space-y-3 text-sm text-slate-600">
            <div className="flex items-center gap-4">
              <kbd className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs shadow-sm">?</kbd>
              <span>Mở hoặc đóng hướng dẫn</span>
            </div>
            <div className="flex items-center gap-4">
              <kbd className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs shadow-sm">Esc</kbd>
              <span>Đóng hướng dẫn</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>


    </div>
  );

  if (!isNewCreatorContent) return lessonExperience;

  return lessonExperience;
}
