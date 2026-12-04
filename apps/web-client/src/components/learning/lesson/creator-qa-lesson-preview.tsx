'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowLeft, BookOpen, Clock3, Loader2, PlayCircle } from 'lucide-react';
import { creatorAllowsDedicatedQa } from '@lms/types';
import type { MuxPlayerRefAttributes } from '@mux/mux-player-react';
import { getCreatorQaLessonPreviewAction, type CreatorQaLessonPreviewDto } from '@/app/actions/qa';
import { getMediaDeliveryAction } from '@/app/actions/learning';
import { LessonReading } from '@/components/learning/lesson/lesson-reading';
import { MuxSignedPlaybackPlayer } from '@/components/learning/lesson/mux-signed-playback-player';
import { PdfLessonViewer } from '@/components/learning/lesson/pdf-lesson-viewer';
import { QaPanel } from '@/components/learning/lesson/qa-panel';
import { Button } from '@/components/ui/button';
import { getAllowlistedYoutubeVideoId, resolveLessonVideoSource, type LessonVideoSource } from '@/lib/learning/lesson-media-delivery';

type PreviewState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; data: CreatorQaLessonPreviewDto };

function getPreviewErrorMessage(code: number) {
  if (code === 403) return 'Bạn không có quyền xem bài học được liên kết với câu hỏi này.';
  if (code === 404) return 'Không tìm thấy câu hỏi hoặc bài học liên quan.';
  if (code === 409) return 'Bài học theo phiên bản của câu hỏi hiện không còn khả dụng. Hãy tải lại hộp thư hỏi đáp để kiểm tra.';
  return 'Không thể tải bài học. Vui lòng thử lại sau.';
}

function formatTimestamp(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

function normalizeLessonReference(value: string) {
  const withoutPrefix = value.startsWith('lesson:') ? value.slice('lesson:'.length) : value;
  try {
    return decodeURIComponent(withoutPrefix);
  } catch {
    return withoutPrefix;
  }
}

export default function CreatorQaLessonPreview({ courseId, lessonId, questionId }: {
  courseId: string;
  lessonId: string;
  questionId: string;
}) {
  const [retryRevision, setRetryRevision] = useState(0);
  const [state, setState] = useState<PreviewState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void getCreatorQaLessonPreviewAction(questionId).then((response) => {
      if (!active) return;
      if (!response.success || !response.data) {
        setState({ status: 'failed', message: getPreviewErrorMessage(response.code) });
      } else if (response.data.questionId !== questionId
        || response.data.course.id.toLowerCase() !== courseId.toLowerCase()
        || ![
          response.data.questionLessonId,
          response.data.lesson.id,
          response.data.lesson.stableLessonKey,
        ].filter((value): value is string => Boolean(value))
          .some((value) => normalizeLessonReference(value) === normalizeLessonReference(lessonId))) {
        setState({ status: 'failed', message: 'Không thể xác nhận khóa học và bài học được liên kết với câu hỏi.' });
      } else {
        setState({ status: 'ready', data: response.data });
      }
    }).catch(() => {
      if (active) setState({ status: 'failed', message: 'Không thể tải bài học. Vui lòng thử lại sau.' });
    });
    return () => { active = false; };
  }, [courseId, lessonId, questionId, retryRevision]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <Link href={`/creator/studio/qa?questionId=${encodeURIComponent(questionId)}`} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Quay lại hộp thư hỏi đáp
      </Link>

      {state.status === 'loading' ? (
        <section className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center" role="status">
          <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-600">Đang tải bài học theo phiên bản của câu hỏi...</p>
        </section>
      ) : state.status === 'failed' ? (
        <section className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center" role="alert">
          <BookOpen className="size-8 text-slate-400" aria-hidden="true" />
          <h1 className="text-lg font-bold text-slate-800">Không mở được bài học</h1>
          <p className="max-w-xl text-sm text-slate-600">{state.message}</p>
          <Button type="button" variant="outline" onClick={() => setRetryRevision((revision) => revision + 1)}>Thử lại</Button>
        </section>
      ) : (
        <PreviewContent key={state.data.questionId} preview={state.data} />
      )}
    </div>
  );
}

function PreviewContent({ preview }: { preview: CreatorQaLessonPreviewDto }) {
  const { course, chapter, lesson } = preview;
  const timestamp = Number.isSafeInteger(preview.videoTimestampSeconds) && (preview.videoTimestampSeconds ?? -1) >= 0
    ? preview.videoTimestampSeconds
    : null;
  const contentDocument = lesson.creatorContentDocument ?? null;
  const primaryDocumentLesson = contentDocument && contentDocument.lesson.stableLessonKey === lesson.stableLessonKey
    ? contentDocument.lesson
    : null;
  const articleBody = primaryDocumentLesson?.format === 'ARTICLE' && primaryDocumentLesson.source.kind === 'TEXT'
    ? primaryDocumentLesson.source.body
    : lesson.content;
  const pdfMediaAssetId = primaryDocumentLesson?.format === 'ARTICLE' && primaryDocumentLesson.source.kind === 'PDF'
    ? primaryDocumentLesson.source.mediaAssetId
    : null;
  const hasTextContent = Boolean((lesson.contentType === 'TEXT' || primaryDocumentLesson?.format === 'ARTICLE') && articleBody);
  const videoMediaAssetId = primaryDocumentLesson?.format === 'VIDEO' && primaryDocumentLesson.source.kind === 'MEDIA'
    ? primaryDocumentLesson.source.mediaAssetId
    : lesson.mediaAssetId ?? null;
  const videoUrl = primaryDocumentLesson?.format === 'VIDEO' && primaryDocumentLesson.source.kind === 'YOUTUBE'
    ? primaryDocumentLesson.source.url
    : lesson.videoUrl;
  const isVideoLesson = lesson.contentType === 'VIDEO' || lesson.contentType === 'YOUTUBE' || primaryDocumentLesson?.format === 'VIDEO';
  const attachments = contentDocument?.attachments ?? [];
  const questionLessonId = preview.questionLessonId || lesson.id;
  const [seekRequest, setSeekRequest] = useState({ seconds: timestamp ?? 0, sequence: 0 });
  const videoRef = useRef<MuxPlayerRefAttributes>(null);
  const qaPanelRef = useRef<HTMLElement>(null);
  const seekToQuestionTime = useCallback((seconds: number) => {
    setSeekRequest((current) => ({ seconds, sequence: current.sequence + 1 }));
    const player = videoRef.current;
    if (player) {
      player.currentTime = seconds;
      if (player.paused) void player.play().catch(() => undefined);
    }
  }, []);
  const supportEnabled = course.effectiveQaEnabled ?? creatorAllowsDedicatedQa(course.creatorContent);

  useEffect(() => {
    const qaPanel = qaPanelRef.current;
    if (!qaPanel) return;
    qaPanel.focus({ preventScroll: true });
    qaPanel.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

  return (
    <article className="space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Bài học được hỏi</p>
        <h1 className="mt-2 text-2xl font-bold leading-snug text-slate-900">{lesson.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{course.title} · {chapter.title} · Phiên bản {course.courseVersionNumber ?? '—'}</p>
        {timestamp !== null ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary">
            <Clock3 className="size-3.5" aria-hidden="true" />
            Mốc trong câu hỏi: {formatTimestamp(timestamp)}
          </p>
        ) : null}
      </header>

      {isVideoLesson ? (
        <LessonVideoPreview lesson={lesson} mediaAssetId={videoMediaAssetId} videoUrl={videoUrl}
          startTime={seekRequest.seconds} seekRequest={seekRequest} videoRef={videoRef} />
      ) : null}

      {pdfMediaAssetId && course.courseVersionId ? (
        <PdfLessonViewer mediaAssetId={pdfMediaAssetId} courseVersionId={course.courseVersionId} title={lesson.title} />
      ) : null}

      {hasTextContent && articleBody ? (
        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:px-6" aria-labelledby="creator-qa-lesson-content-title">
          <h2 id="creator-qa-lesson-content-title" className="mb-4 text-base font-bold text-slate-800">Nội dung bài học</h2>
          <LessonReading content={articleBody} />
        </section>
      ) : null}

      <section ref={qaPanelRef} id="creator-qa-preview-panel" tabIndex={-1} className="scroll-mt-4 space-y-3 outline-none" aria-label="Hỏi đáp về bài học">
        <QaPanel
          courseId={course.id}
          lessonId={questionLessonId}
          courseVersionId={course.courseVersionId ?? undefined}
          creatorPathId={preview.creatorPathId ?? undefined}
          creatorPathRevision={preview.creatorPathRevision ?? undefined}
          supportEnabled={supportEnabled}
          contentMode={course.creatorResourceKind === 'CONTENT'}
          isVideoLesson={isVideoLesson}
          initialQuestionId={preview.questionId}
          initialTimestampSeconds={timestamp ?? undefined}
          onSeekVideo={seekToQuestionTime}
        />
      </section>

      {attachments.length > 0 && course.courseVersionId ? (
        <section className="space-y-4" aria-labelledby="creator-qa-lesson-attachments-title">
          <div>
            <h2 id="creator-qa-lesson-attachments-title" className="text-base font-bold text-slate-800">PDF đính kèm</h2>
            <p className="mt-1 text-sm text-slate-600">Tài liệu đi kèm bài học này.</p>
          </div>
          {attachments.map((attachment) => (
            <PdfLessonViewer
              key={attachment.mediaAssetId}
              mediaAssetId={attachment.mediaAssetId}
              courseVersionId={course.courseVersionId!}
              title={attachment.title}
            />
          ))}
        </section>
      ) : null}

      {!isVideoLesson && !pdfMediaAssetId && !hasTextContent && attachments.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-600">
          Chưa có nội dung xem trước cho bài học này.
        </p>
      ) : null}
    </article>
  );
}

function LessonVideoPreview({ lesson, mediaAssetId, videoUrl, startTime, seekRequest, videoRef }: {
  lesson: CreatorQaLessonPreviewDto['lesson'];
  mediaAssetId: string | null;
  videoUrl: string | null;
  startTime: number;
  seekRequest: { seconds: number; sequence: number };
  videoRef: RefObject<MuxPlayerRefAttributes | null>;
}) {
  const sourceKey = `${mediaAssetId ?? ''}:${videoUrl ?? ''}`;
  const [retryRevision, setRetryRevision] = useState(0);
  const [delivery, setDelivery] = useState<{ key: string; status: 'loading' | 'ready' | 'unavailable'; source?: LessonVideoSource }>({ key: '', status: 'loading' });
  const visibleDelivery = delivery.key === sourceKey ? delivery : { key: sourceKey, status: 'loading' as const };

  useEffect(() => {
    const player = videoRef.current;
    if (!player || visibleDelivery.status !== 'ready' || !visibleDelivery.source?.signedPlayback || seekRequest.sequence === 0) return;
    player.currentTime = seekRequest.seconds;
    if (player.paused) void player.play().catch(() => undefined);
  }, [seekRequest, videoRef, visibleDelivery]);

  useEffect(() => {
    let active = true;
    setDelivery({ key: sourceKey, status: 'loading' });
    void (async () => {
      let source: LessonVideoSource | null = null;
      if (mediaAssetId) {
        const response = await getMediaDeliveryAction(mediaAssetId);
        if (!response.success || !response.data) {
          if (active) setDelivery({ key: sourceKey, status: 'unavailable' });
          return;
        }
        source = resolveLessonVideoSource({ mediaAssetId, delivery: response.data });
      } else {
        source = resolveLessonVideoSource({ legacyVideoUrl: videoUrl });
      }
      if (active) setDelivery(source ? { key: sourceKey, status: 'ready', source } : { key: sourceKey, status: 'unavailable' });
    })().catch(() => {
      if (active) setDelivery({ key: sourceKey, status: 'unavailable' });
    });
    return () => { active = false; };
  }, [mediaAssetId, retryRevision, sourceKey, videoUrl]);

  if (visibleDelivery.status === 'loading') {
    return <div className="flex aspect-video items-center justify-center rounded-2xl border border-slate-200 bg-white" role="status"><Loader2 className="mr-2 size-5 animate-spin text-primary" aria-hidden="true" />Đang xác nhận quyền phát video...</div>;
  }
  if (visibleDelivery.status !== 'ready' || !visibleDelivery.source) {
    return (
      <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 text-center" role="alert">
        <PlayCircle className="size-10 text-slate-400" aria-hidden="true" />
        <div><p className="font-semibold text-slate-800">Video chưa sẵn sàng</p><p className="mt-1 text-sm text-slate-600">Không thể xác nhận nguồn phát cho bài học này.</p></div>
        {mediaAssetId ? <Button type="button" variant="outline" onClick={() => setRetryRevision((revision) => revision + 1)}>Thử lại</Button> : null}
      </div>
    );
  }

  const { source } = visibleDelivery;
  if (source.signedPlayback) {
    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
        <MuxSignedPlaybackPlayer ref={videoRef} playback={source.signedPlayback} title={lesson.title} startTime={startTime} />
      </div>
    );
  }

  const youtubeId = source.sourceType === 'YOUTUBE' ? getAllowlistedYoutubeVideoId(source.url) : null;
  if (!youtubeId) {
    return <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Nguồn video chưa được hỗ trợ để xem trước.</p>;
  }
  const iframeStartTime = seekRequest.sequence > 0 ? seekRequest.seconds : startTime;
  const startParam = iframeStartTime > 0 ? `?start=${Math.floor(iframeStartTime)}` : '';
  return (
    <div className="aspect-video overflow-hidden rounded-2xl bg-black">
      <iframe
        key={seekRequest.sequence}
        title={`Video bài học: ${lesson.title}`}
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}${startParam}`}
        className="size-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  );
}
