import Link from 'next/link';
import { notFound } from 'next/navigation';
import { callApi } from '@/lib/server/api-client';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { LessonReading } from '@/components/learning/lesson/lesson-reading';

type Media = { href?: string | null } | null;
type Caption = { language: string; label: string; src: string };
type Lesson = { id: string; title: string; type: string; content: string | null; media?: Media; captions?: Caption[] };
type Preview = {
  courseVersionId: string;
  course: { id: string; title: string; slug: string };
  lesson?: Lesson;
  lessons?: Lesson[];
  resource?: { title: string; description?: string | null };
  media?: Media;
};

function mediaUrl(media: Media | undefined): string | null {
  if (!media?.href) return null;
  if (media.href.startsWith('/media/api/public/preview/course-versions/')) {
    return `${process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:8000'}${media.href}`;
  }
  try { const url = new URL(media.href); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
}

export default async function FreeCreatorResourcePage({ params, searchParams }: {
  params: Promise<{ slug: string; versionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, versionId } = await params;
  const query = await searchParams;
  const selector = new URLSearchParams();
  for (const [key, ownerKey] of [['lessonId', 'lessonVersionId'], ['sectionId', 'sectionVersionId'], ['resourceKey', 'resourceKey']]) {
    if (typeof query[key] === 'string' && query[key].length <= 160) selector.set(ownerKey, query[key]);
  }
  if (selector.size !== 1) notFound();
  const result = await callApi<Preview>(`/course/api/public/course-versions/${encodeURIComponent(versionId)}/free-preview?${selector}`, { cache: 'no-store' });
  const returnTo = typeof query.returnTo === 'string' ? normalizeReturnIntent(query.returnTo) : null;
  if (!result.success || !result.data) {
    if ([400, 403, 404].includes(result.code)) notFound();
    return <PublicPageShell><PublicState variant="error" title="Chưa tải được tài nguyên" description="Quyền truy cập chưa được kiểm chứng. Tải lại trang để thử lại." /></PublicPageShell>;
  }
  const preview = result.data;
  if (preview.course.slug !== slug || preview.courseVersionId !== versionId) notFound();
  const lessons = preview.lesson ? [{ ...preview.lesson, media: preview.media }] : preview.lessons ?? [];
  const exactMediaPreview = (lesson: Lesson) => lesson.media?.href?.startsWith('/media/api/public/preview/course-versions/') === true;
  const resourceHref = mediaUrl(preview.media);
  return <PublicPageShell mainClassName="flex flex-col gap-6 py-6">
    <PublicPageHeader title={preview.resource?.title || preview.lesson?.title || preview.course.title} description="Tài nguyên miễn phí từ đúng phiên bản đã xuất bản. Tiến độ và quyền học đã mua được giữ nguyên." actions={<Button asChild variant="outline"><Link href={returnTo || '/roadmaps'}>Quay lại lộ trình</Link></Button>} />
    {lessons.map(lesson => <article key={lesson.id} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold">{lesson.title}</h2>
      {lesson.content && <LessonReading content={lesson.content} />}
      {lesson.type === 'VIDEO' && exactMediaPreview(lesson) && mediaUrl(lesson.media) && <video
        className="aspect-video w-full rounded-lg bg-black"
        controls
        playsInline
        crossOrigin="anonymous"
        preload="metadata"
        aria-label={`Video: ${lesson.title}`}
      >
        <source src={mediaUrl(lesson.media)!} />
        {(lesson.captions ?? []).map((caption, index) => <track
          key={`${caption.language}-${index}`}
          kind="captions"
          src={`${process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:8000'}${caption.src}`}
          srcLang={caption.language}
          label={caption.label}
          default={index === 0}
        />)}
        Video không được trình duyệt hỗ trợ. Hãy thử tải lại hoặc mở trên trình duyệt khác.
      </video>}
      {lesson.type === 'VIDEO' && !exactMediaPreview(lesson) && mediaUrl(lesson.media) && <Button asChild><a href={mediaUrl(lesson.media)!} target="_blank" rel="noopener noreferrer">Mở video miễn phí</a></Button>}
    </article>)}
    {preview.resource && <article className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"><p>{preview.resource.description}</p>{resourceHref && <Button asChild><a href={resourceHref} target="_blank" rel="noopener noreferrer">Mở tài nguyên miễn phí</a></Button>}</article>}
  </PublicPageShell>;
}
