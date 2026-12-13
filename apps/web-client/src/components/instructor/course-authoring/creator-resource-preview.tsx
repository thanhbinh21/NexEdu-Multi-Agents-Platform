'use client';

import { CreatorVideoPreview } from './creator-video-preview';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Eye, FileEdit, List, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { PdfLessonViewer } from '@/components/learning/lesson/pdf-lesson-viewer';
import { LessonReading } from '@/components/learning/lesson/lesson-reading';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { formatDateTimeVi, formatVnd } from '@/lib/format';
import { getCreatorResourcePaths } from './creator-resource-paths';
import {
  getCourseByIdAction,
  getCourseCurriculumAction,
  type CourseDto,
  type CourseCurriculumDto,
  type ChapterDto,
  type LessonDto,
} from '@/app/actions/instructor';
import type { CreatorContentLesson } from '@lms/types';

interface LessonSelection {
  chapterTitle: string;
  lesson: LessonDto;
}

function getYoutubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace('www.', '');

    if (host === 'youtu.be') {
      const videoId = parsed.pathname.replace('/', '').trim();
      return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const videoId = parsed.searchParams.get('v')?.trim();
      if (videoId) {
        return `https://www.youtube.com/embed/${videoId}`;
      }

      const shortsMatch = parsed.pathname.match(/^\/shorts\/([^/?#]+)/);
      if (shortsMatch?.[1]) {
        return `https://www.youtube.com/embed/${shortsMatch[1]}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function previewVideoAssetId(lesson?: LessonDto | null, source?: CreatorContentLesson['source']) {
  if (source) return source.kind === 'MEDIA' ? source.mediaAssetId : null;
  return lesson?.sourceType === 'UPLOAD' ? lesson.mediaAssetId ?? null : null;
}

export function isCreatorContentSourceReady(input: {
  lesson?: CreatorContentLesson | null;
  format?: 'VIDEO' | 'ARTICLE';
  primaryLesson?: LessonDto | null;
}): boolean {
  if (input.lesson?.format === 'ARTICLE') {
    return input.lesson.source.kind === 'TEXT'
      ? Boolean(input.lesson.source.body.trim())
      : Boolean(input.lesson.source.mediaAssetId);
  }
  if (input.lesson?.format === 'VIDEO') {
    return input.lesson.source.kind === 'MEDIA'
      ? Boolean(input.lesson.source.mediaAssetId)
      : Boolean(input.lesson.source.url);
  }
  if (input.format !== 'VIDEO' || !input.primaryLesson) return false;
  return input.primaryLesson.sourceType === 'YOUTUBE'
    ? Boolean(input.primaryLesson.videoUrl?.trim())
    : Boolean(input.primaryLesson.mediaAssetId?.trim());
}

export function CreatorResourcePreview({ resourceKind = 'COURSE' }: { resourceKind?: 'COURSE' | 'SKILL' | 'CONTENT' }) {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const courseId = String(params.courseId);

  const [course, setCourse] = useState<CourseDto | null>(null);
  const effectiveKind = course?.creatorResourceKind ?? resourceKind;
  const isContent = effectiveKind === 'CONTENT';
  const isSkill = effectiveKind === 'SKILL';
  const resourceLabel = isContent ? 'Content' : isSkill ? 'Skill' : 'khóa học';
  const resourceTitle = isContent ? 'Content' : isSkill ? 'Skill' : 'Khóa học';
  const resourcePaths = getCreatorResourcePaths(effectiveKind, courseId);
  const resourceListPath = resourcePaths.listPath;
  const resourceEditorPath = resourcePaths.editorPath;
  const [curriculum, setCurriculum] = useState<CourseCurriculumDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusType, setStatusType] = useState<'success' | 'error'>('success');
  const [statusMessage, setStatusMessage] = useState('');
  const [selectedLessonId, setSelectedLessonId] = useState('');
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);

  const lessons = useMemo(() => {
    if (!curriculum) return [] as LessonSelection[];

    return curriculum.chapters.flatMap((chapter: ChapterDto) =>
      chapter.lessons.map((lesson: LessonDto) => ({
        chapterTitle: chapter.title,
        lesson,
      })),
    );
  }, [curriculum]);

  const selected = useMemo(
    () => lessons.find((item) => item.lesson.id === selectedLessonId) || lessons[0] || null,
    [lessons, selectedLessonId],
  );

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      const [courseResult, curriculumResult] = await Promise.all([
        getCourseByIdAction(courseId),
        getCourseCurriculumAction(courseId),
      ]);

      if (!courseResult.success || !courseResult.data) {
        setStatusType('error');
        setStatusMessage(safeCreatorActionError(courseResult.code, 'Không tải được thông tin nội dung.'));
        setLoading(false);
        return;
      }

      if (!curriculumResult.success || !curriculumResult.data) {
        setStatusType('error');
        setStatusMessage(safeCreatorActionError(curriculumResult.code, 'Không tải được giáo trình.'));
        setLoading(false);
        return;
      }

      setCourse(courseResult.data);
      setCurriculum(curriculumResult.data);
      const firstLesson = curriculumResult.data.chapters.flatMap((chapter) => chapter.lessons)[0];
      setSelectedLessonId(firstLesson?.id || '');
      setLoading(false);
    };

    fetchDetail();
  }, [courseId]);

  useEffect(() => {
    if (course && pathname !== `${resourceEditorPath}/detail`) {
      router.replace(`${resourceEditorPath}/detail`, { scroll: false });
    }
  }, [course, pathname, resourceEditorPath, router]);

  useEffect(() => {
    return scheduleTask(() => setIsPreviewExpanded(false));
  }, [selectedLessonId]);

  if (loading) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow={`Chi tiết ${resourceLabel}`}
          title={`Đang tải ${resourceLabel}...`}
          description="Trang chi tiết đầy đủ dành cho Creator."
          variant="workspace"
        />
        <LoadingState title={`Đang tải chi tiết ${resourceLabel}...`} />
      </div>
    );
  }

  if (!course || !curriculum) {
    return (
      <div className="space-y-8">
        <StatusMessage type="error" message={statusMessage || `Không tìm thấy ${resourceLabel}.`} />
      </div>
    );
  }

  const totalLessons = lessons.length;
  const publishedLessons = lessons.filter((l) => l.lesson.isPublished).length;
  const previewLesson = lessons.find((l) => l.lesson.isFree);
  const hasChapters = (curriculum?.chapters?.length ?? 0) > 0;
  const contentDocument = course.authoringDraft?.creatorContentDocument ?? course.creatorContentDocument ?? null;
  const contentLesson = contentDocument?.lesson;
  const contentFormat = course.authoringDraft?.creatorContentFormat;
  const primaryLesson = lessons.length === 1 ? lessons[0].lesson : null;
  const contentIsVideo = contentLesson?.format === 'VIDEO' || contentFormat === 'VIDEO';
  const videoAssetId = previewVideoAssetId(selected?.lesson, isContent ? contentLesson?.source : undefined);
  const contentText = contentLesson?.format === 'ARTICLE' && contentLesson.source.kind === 'TEXT'
    ? contentLesson.source.body
    : '';
  const youtubePreviewUrl = contentLesson?.format === 'VIDEO' && contentLesson.source.kind === 'YOUTUBE'
    ? contentLesson.source.url
    : primaryLesson?.sourceType === 'YOUTUBE' ? primaryLesson.videoUrl : null;
  const youtubeEmbedUrl = getYoutubeEmbedUrl(youtubePreviewUrl);
  const contentSourceReady = isCreatorContentSourceReady({
    lesson: contentLesson,
    format: contentFormat,
    primaryLesson,
  });

  const legacyChecklist = [
    {
      label: `Có tiêu đề ${resourceLabel}`,
      ok: !!course.title?.trim(),
      action: !course.title?.trim() ? 'Nhấn "Cấu hình" để thêm tiêu đề' : undefined,
    },
    {
      label: `Có mô tả ${resourceLabel}`,
      ok: !!course.description?.trim(),
      action: !course.description?.trim() ? 'Nhấn "Cấu hình" để thêm mô tả' : undefined,
    },
    {
      label: `Có ảnh bìa ${resourceLabel}`,
      ok: !!course.thumbnail,
      action: !course.thumbnail ? 'Nhấn "Cấu hình" để tải lên thumbnail' : undefined,
    },
    {
      label: 'Có ít nhất 1 chương',
      ok: hasChapters,
      action: !hasChapters ? 'Nhấn "Chương trình" để tạo chương' : undefined,
    },
    {
      label: 'Có ít nhất 1 bài học đã xuất bản',
      ok: publishedLessons > 0,
      action: publishedLessons === 0 ? 'Nhấn "Chương trình" để xuất bản bài học' : undefined,
    },
    {
      label: 'Có ít nhất 1 bài học xem trước (free)',
      ok: !!previewLesson,
      action: !previewLesson ? 'Nhấn "Chương trình" để đánh dấu 1 bài miễn phí' : undefined,
    },
    {
      label: `${resourceTitle} có giá hợp lệ`,
      ok: course.price > 0,
      action: course.price <= 0 ? 'Nhấn "Cấu hình" để đặt giá' : undefined,
    },
    {
      label: `Có thể xem trước ${resourceLabel}`,
      ok: !!previewVideoAssetId(previewLesson?.lesson) || !!previewLesson?.lesson.videoUrl || !!previewLesson?.lesson.content?.trim(),
      action: 'Kiểm tra bài học miễn phí có video hoặc nội dung',
    },
  ];
  const contentChecklist = [
    { label: 'Có tiêu đề Content', ok: !!course.title?.trim(), action: !course.title?.trim() ? 'Quay lại bước Cơ bản để thêm tiêu đề.' : undefined },
    { label: 'Có mô tả Content', ok: !!course.description?.trim(), action: !course.description?.trim() ? 'Quay lại phần Chi tiết để thêm mô tả.' : undefined },
    { label: 'Có đúng một bài học chính', ok: lessons.length === 1, action: lessons.length !== 1 ? 'Content chỉ có một bài học chính.' : undefined },
    { label: 'Nguồn bài học đã sẵn sàng', ok: contentSourceReady, action: !contentSourceReady ? 'Lưu bài đọc hoặc gắn video ở bước Nội dung.' : undefined },
  ];
  const checklist = isContent ? contentChecklist : legacyChecklist;

  const passCount = checklist.filter((c) => c.ok).length;
  const allPass = passCount === checklist.length;

  return (
    <div className="space-y-8">
      <Link href={resourceListPath} className="flex items-center text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors w-fit">
        <ArrowLeft className="w-4 h-4 mr-2" /> Quay lại danh sách {isContent ? 'Content' : isSkill ? 'Skills' : 'khóa học'}
      </Link>

      {statusMessage && <StatusMessage type={statusType} message={statusMessage} />}

      <PageHeader
        eyebrow="Preview & Checklist"
        title={course.title}
          description={isContent ? 'Xem lại bài học chính, thông tin và trạng thái sẵn sàng của Content.' : 'Trang chi tiết đầy đủ dành cho Creator: kiểm tra tính sẵn sàng trước khi xuất bản.'}
        variant="workspace"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={() => router.push(`${resourceEditorPath}?step=2`)}>
              <FileEdit className="w-4 h-4 mr-2" /> Cấu hình
            </Button>
              <Button variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={() => router.push(`${resourceEditorPath}?step=${isContent ? 4 : 3}`)}>
                <List className="w-4 h-4 mr-2" /> {isContent ? 'Bài học chính' : 'Chương trình'}
            </Button>
          </div>
        }
      />

      <div
        className={`glass-panel rounded-2xl border p-5 ${
          allPass
            ? 'border-emerald-300/80 bg-emerald-50/50'
            : passCount >= checklist.length - 2
            ? 'border-amber-300/80 bg-amber-50/50'
            : 'border-rose-300/80 bg-rose-50/40'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className={`font-bold text-base ${allPass ? 'text-emerald-800' : 'text-amber-800'}`}>
              Kiểm tra sẵn sàng xuất bản
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {passCount}/{checklist.length} điều kiện đã đạt
            </p>
          </div>
          {allPass ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Sẵn sàng
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <XCircle className="w-3.5 h-3.5" />
              Cần bổ sung
            </span>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          {checklist.map((item, i) => (
            <div key={i} className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${item.ok ? 'bg-white/70' : 'bg-white/80'}`}>
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
              )}
              <span className={item.ok ? 'text-emerald-900 font-medium' : 'text-rose-800'}>
                {item.label}
                {item.action && (
                  <span className="block text-xs text-muted-foreground font-normal mt-0.5">{item.action}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="glass-panel lg:col-span-2 rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Thông tin {resourceLabel}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-5 text-sm">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Trạng thái</p>
                <div className="mt-1">
                  <StatusBadge status={course.status || 'DRAFT'} size="sm" />
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Level</p>
                <p className="mt-1 font-bold text-foreground">{course.level}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{isContent ? 'Quyền truy cập' : 'Giá'}</p>
                <p className="mt-1 font-bold text-foreground">{isContent ? 'Học qua lộ trình Creator' : formatVnd(course.price, { freeLabel: 'Miễn phí' })}</p>
              </div>
              {isContent ? (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Bài học chính</p>
                  <p className="mt-1 font-bold text-foreground">{contentLesson?.title || lessons[0]?.lesson.title || course.title}</p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tổng bài học</p>
                  <p className="mt-1 font-bold text-foreground">{totalLessons}</p>
                </div>
              )}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Ngày tạo</p>
                <p className="mt-1 font-bold text-foreground">{formatDateTimeVi(course.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Cập nhật gần nhất</p>
                <p className="mt-1 font-bold text-foreground">{formatDateTimeVi(course.updatedAt)}</p>
              </div>
            </div>

            <div className="pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Mô tả</p>
              <p className="mt-1.5 font-medium text-foreground whitespace-pre-line rounded-xl bg-white/60 p-3.5 border border-white/70">{course.description || 'Chưa có mô tả.'}</p>
            </div>

            {course.thumbnail ? (
              <div className="pt-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Thumbnail</p>
                <Image src={course.thumbnail} alt="thumbnail" width={1280} height={720} unoptimized className="w-full max-h-85 rounded-xl object-cover border border-white/70 shadow-xs" />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground"><Eye className="w-4 h-4 text-primary" /> {isContent ? 'Bài học chính' : 'Danh sách bài học'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-5 max-h-155 overflow-auto">
            {lessons.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có bài học nào.</p>
            ) : (
              lessons.map((item) => (
                <button
                  key={item.lesson.id}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all duration-normal ${selected?.lesson.id === item.lesson.id ? 'border-primary/50 bg-primary/10 shadow-xs' : 'border-white/70 bg-white/60 hover:bg-white hover:shadow-glass'}`}
                  onClick={() => setSelectedLessonId(item.lesson.id)}
                >
                  {!isContent && <p className="text-xs text-muted-foreground font-semibold">{item.chapterTitle}</p>}
                  <p className="font-bold text-sm text-foreground mt-0.5">{item.lesson.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-2">
                    <span>{item.lesson.sourceType}</span>
                    <span>•</span>
                    <StatusBadge status={item.lesson.isPublished ? 'PUBLISHED' : 'DRAFT'} size="sm" />
                    <span>•</span>
                    <span>{item.lesson.isFree ? 'FREE' : 'PAID'}</span>
                  </p>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {isContent ? (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">
              {contentIsVideo ? 'Video chính' : 'Bài đọc chính'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            {contentText ? (
              <div className="min-w-0 rounded-xl border border-border bg-background p-5 sm:p-6"><LessonReading content={contentText} /></div>
            ) : contentLesson?.format === 'ARTICLE' && contentLesson.source.kind === 'PDF' ? (
              <div className="space-y-2">
                <p className="text-sm text-slate-700">PDF chính: <span className="font-semibold">{contentLesson.source.filename}</span></p>
                <div className="mx-auto w-full max-w-4xl"><PdfLessonViewer compact mediaAssetId={contentLesson.source.mediaAssetId} courseVersionId={`draft:${course.id}:${course.draftRevision ?? 0}`} title={contentLesson.title} /></div>
              </div>
            ) : videoAssetId ? (
              <CreatorVideoPreview key={videoAssetId} mediaAssetId={videoAssetId} title={contentLesson?.title ?? course.title} />
            ) : !contentLesson && selected?.lesson.videoUrl && selected.lesson.sourceType !== 'YOUTUBE' ? (
              <video controls preload="metadata" className={`w-full rounded-xl border border-white/70 bg-black ${isPreviewExpanded ? 'h-130' : 'h-75'}`} src={selected.lesson.videoUrl}>
                Trình duyệt không hỗ trợ phát video.
              </video>
            ) : contentIsVideo && youtubeEmbedUrl ? (
              <iframe title="Xem trước video Content" src={youtubeEmbedUrl} className={`w-full rounded-xl border border-white/70 bg-black ${isPreviewExpanded ? 'h-130' : 'h-75'}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
            ) : contentIsVideo ? (
              <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-muted-foreground">Video chính đã được gắn vào Content. Phát thử đầy đủ trong reader sau khi có bản học đã xuất bản.</p>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-sm text-muted-foreground">Chưa lưu nội dung bài học chính.</p>
            )}
            {contentDocument && contentDocument.attachments.length > 0 ? (
              <section className="space-y-4" aria-labelledby="creator-content-preview-attachments-title">
                <div>
                  <h3 id="creator-content-preview-attachments-title" className="text-sm font-semibold text-foreground">PDF đính kèm</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Xem trước tài liệu đã gắn vào bản nháp.</p>
                </div>
                {contentDocument.attachments.map((attachment) => (
                  <PdfLessonViewer compact
                    key={attachment.mediaAssetId}
                    mediaAssetId={attachment.mediaAssetId}
                    courseVersionId={`draft:${course.id}:${course.draftRevision ?? 0}`}
                    title={attachment.title}
                  />
                ))}
              </section>
            ) : null}
          </CardContent>
        </Card>
      ) : <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Video bài học</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          {!selected ? (
            <p className="text-muted-foreground">Chưa chọn bài học.</p>
          ) : videoAssetId ? (
            <CreatorVideoPreview key={videoAssetId} mediaAssetId={videoAssetId} title={selected.lesson.title} />
          ) : !selected.lesson.videoUrl ? (
            <p className="text-muted-foreground">Bài học chưa có video URL.</p>
          ) : selected.lesson.sourceType === 'YOUTUBE' ? (
            getYoutubeEmbedUrl(selected.lesson.videoUrl) ? (
              <iframe
                title={`preview-${selected.lesson.id}`}
                src={getYoutubeEmbedUrl(selected.lesson.videoUrl) || undefined}
                className={`w-full rounded-xl border border-white/70 ${isPreviewExpanded ? 'h-130' : 'h-75'}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            ) : (
              <p className="text-muted-foreground">URL YouTube chưa đúng định dạng để nhúng.</p>
            )
          ) : (
            <video
              controls
              preload="metadata"
              className={`w-full rounded-xl border border-white/70 bg-black ${isPreviewExpanded ? 'h-130' : 'h-75'}`}
              src={selected.lesson.videoUrl}
            >
              Trình duyệt không hỗ trợ phát video.
            </video>
          )}

          {!videoAssetId && selected?.lesson.videoUrl ? (
            <Button variant="outline" size="sm" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={() => setIsPreviewExpanded((prev) => !prev)}>
              {isPreviewExpanded ? 'Thu nhỏ' : 'Phóng to'}
            </Button>
          ) : null}
        </CardContent>
      </Card>}
    </div>
  );
}

