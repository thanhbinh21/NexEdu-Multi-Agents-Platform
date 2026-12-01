'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Clock3, ExternalLink, List, LockKeyhole, Network, RefreshCw } from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { getLearnerCreatorPathManifestAction } from '@/app/actions/learning';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { Button } from '@/components/ui/button';
import { PublicPageShell } from '@/components/shared/public-page';
import { getCreatorPathContentLessonHref, withCreatorPathReturnContext } from '@/lib/creator/creator-path-reader-navigation';
import { withNestedReturnIntent } from '@/lib/return-intent';
import { cn } from '@/lib/utils';
import { useAppSelector } from '@/lib/redux/hooks';

function readManifestContentVersions(value: unknown): Record<string, string | null> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const manifest = typeof record.manifest === 'object' && record.manifest !== null && !Array.isArray(record.manifest)
    ? record.manifest as Record<string, unknown>
    : record;
  if (!Array.isArray(manifest.entries)) return {};
  const entitled = Array.isArray(record.entitledContentIds) ? new Set(record.entitledContentIds) : null;
  return Object.fromEntries(manifest.entries.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.contentId !== 'string' || !item.contentId) return [];
    if (entitled && !entitled.has(item.contentId)) return [];
    const versionId = typeof item.learnedCourseVersionId === 'string'
      ? item.learnedCourseVersionId
      : typeof item.requestedCourseVersionId === 'string' ? item.requestedCourseVersionId : null;
    return [[item.contentId, versionId]];
  }));
}

type LearnerPathProgress = {
  pathRevision: number;
  learningMode: 'FREE' | 'SEQUENTIAL';
  contentOrder: string[];
  completedContentIds: string[];
  unlockedContentIds: string[];
};

function readLearnerPathProgress(value: unknown): LearnerPathProgress | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Number.isSafeInteger(record.pathRevision)
    || (record.learningMode !== 'FREE' && record.learningMode !== 'SEQUENTIAL')
    || !Array.isArray(record.contentOrder)
    || !record.contentOrder.every((id) => typeof id === 'string')
    || !Array.isArray(record.completedContentIds)
    || !record.completedContentIds.every((id) => typeof id === 'string')
    || !Array.isArray(record.unlockedContentIds)
    || !record.unlockedContentIds.every((id) => typeof id === 'string')) return null;
  return {
    pathRevision: record.pathRevision as number,
    learningMode: record.learningMode,
    contentOrder: record.contentOrder,
    completedContentIds: record.completedContentIds,
    unlockedContentIds: record.unlockedContentIds,
  };
}

export type PathAccessSnapshot = {
  learnerId: string | null;
  status: 'ready' | 'waiting' | 'failed';
  manifest: unknown;
};

export function CreatorLearningPathPublicDetail({ slug, path, pathError, initialAccess }: {
  slug: string;
  path: CreatorLearningPathPublicDto | null;
  pathError: string | null;
  initialAccess: PathAccessSnapshot;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const clientLearnerId = useAppSelector((state) => state.auth.user?.id);
  const restoringSession = useAppSelector((state) => state.auth.isLoading);
  const learnerId = clientLearnerId ?? (restoringSession ? initialAccess.learnerId : null);
  const [sectionsView, setSectionsView] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [accessUpdate, setAccessUpdate] = useState<PathAccessSnapshot | null>(null);
  const access = accessUpdate && accessUpdate.learnerId === learnerId
    ? accessUpdate
    : initialAccess.learnerId === learnerId ? initialAccess : null;
  const accessChecking = refreshing || ((access?.status === 'waiting' || !access) && Boolean(learnerId || restoringSession));
  const accessUnavailable = !accessChecking && access?.status === 'failed';
  const enrolledContentVersions = readManifestContentVersions(access?.manifest);
  const enrollmentProgress = readLearnerPathProgress(access?.manifest);
  const enrolledContentIds = Object.keys(enrolledContentVersions);
  const pathContentIds = path?.schemaVersion === 2
    ? path.stages.flatMap((stage) => stage.entries)
      .flatMap((entry) => entry.kind === 'CONTENT' && entry.contentId ? [entry.contentId] : [])
    : [];
  const registeredPathContentIds = enrollmentProgress?.contentOrder ?? pathContentIds;
  const hasFullPathAccess = registeredPathContentIds.length > 0
    && registeredPathContentIds.every((contentId) => enrolledContentIds.includes(contentId));
  const completedContentIds = new Set(enrollmentProgress?.completedContentIds ?? []);
  const pathContentEntries = path?.schemaVersion === 2 ? path.stages.flatMap((stage) => stage.entries) : [];
  const firstEnrolledContent = path?.schemaVersion === 2
    ? pathContentEntries.find((entry) => entry.kind === 'CONTENT'
        && entry.contentId
        && enrolledContentIds.includes(entry.contentId)
        && !completedContentIds.has(entry.contentId)
        && entry.availability === 'AVAILABLE'
        && entry.courseVersionId)
      ?? (hasFullPathAccess ? pathContentEntries.find((entry) => entry.kind === 'CONTENT'
        && entry.contentId
        && enrolledContentIds.includes(entry.contentId)
        && entry.availability === 'AVAILABLE'
        && entry.courseVersionId) : undefined)
    : undefined;
  const firstEnrolledContentHref = firstEnrolledContent
    ? getCreatorPathContentLessonHref(
        firstEnrolledContent,
        firstEnrolledContent.contentId ? enrolledContentVersions[firstEnrolledContent.contentId] : null,
      )
    : null;
  const learningHref = path && firstEnrolledContent && firstEnrolledContentHref
    ? withCreatorPathReturnContext(firstEnrolledContentHref, {
        slug: path.slug,
        view: sectionsView ? 'sections' : 'graph',
        entryId: firstEnrolledContent.id,
        ...(enrollmentProgress ? { pathId: path.id, pathRevision: enrollmentProgress.pathRevision } : {}),
      })
    : null;
  const contextForEntry = (entryId: string, view: 'graph' | 'sections') => ({
    slug: path?.slug ?? slug,
    view,
    entryId,
    ...(path && enrollmentProgress ? { pathId: path.id, pathRevision: enrollmentProgress.pathRevision } : {}),
  });
  const hrefForEntry = (entry: CreatorLearningPathPublicDto['stages'][number]['entries'][number], view: 'graph' | 'sections') => {
    const learnedVersionId = entry.kind === 'CONTENT' && entry.contentId
      ? enrolledContentVersions[entry.contentId]
      : null;
    const readerHref = learnedVersionId ? getCreatorPathContentLessonHref(entry, learnedVersionId) : null;
    const destination = readerHref ?? entry.href;
    if (!destination) return '#';
    const context = contextForEntry(entry.id, view);
    return withCreatorPathReturnContext(destination, {
      ...context,
      ...(entry.kind !== 'CONTENT' ? { pathId: undefined, pathRevision: undefined } : {}),
    });
  };
  const isSequentiallyLocked = (entry: { kind: string; contentId?: string }) => Boolean(
    enrollmentProgress?.learningMode === 'SEQUENTIAL'
    && entry.kind === 'CONTENT'
    && entry.contentId
    && (!enrollmentProgress.contentOrder.includes(entry.contentId)
      || !enrollmentProgress.unlockedContentIds.includes(entry.contentId)),
  );

  useEffect(() => {
    const syncViewFromUrl = () => setSectionsView(new URLSearchParams(window.location.search).get('view') === 'sections');
    syncViewFromUrl();
    window.addEventListener('popstate', syncViewFromUrl);
    return () => window.removeEventListener('popstate', syncViewFromUrl);
  }, []);

  function updateView(view: 'graph' | 'sections') {
    const url = new URL(window.location.href);
    if (view === 'graph') url.searchParams.delete('view');
    else url.searchParams.set('view', view);
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSectionsView(view === 'sections');
  }

  function refreshPage() {
    setAccessUpdate(null);
    startRefresh(() => router.refresh());
  }

  useEffect(() => {
    if (!path || path.schemaVersion !== 2 || !clientLearnerId
      || (initialAccess.status !== 'waiting' && initialAccess.learnerId === clientLearnerId)) return;
    let active = true;
    void getLearnerCreatorPathManifestAction(path.id, undefined, clientLearnerId).then((result) => {
      if (active) setAccessUpdate({
        learnerId: clientLearnerId,
        status: result.success || result.code === 404 ? 'ready' : 'failed',
        manifest: result.success ? result.data : null,
      });
    }).catch(() => {
      if (active) setAccessUpdate({ learnerId: clientLearnerId, status: 'failed', manifest: null });
    });
    return () => { active = false; };
  }, [path, clientLearnerId, initialAccess.learnerId, initialAccess.status]);

  useEffect(() => {
    const entryId = searchParams.get('entry');
    if (!path || !entryId || !/^[A-Za-z0-9._~-]{1,160}$/.test(entryId)) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`creator-path-entry-${entryId}`)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [path, searchParams]);

  return (
    <PublicPageShell withFooter={path?.schemaVersion !== 2} mainClassName={cn('max-w-5xl py-8', path?.schemaVersion === 2 && 'pb-28 md:pb-8')}>
      <div className="space-y-6">
        <Button asChild variant="ghost" size="sm"><Link href="/creator-content"><ArrowLeft className="mr-2 size-4" aria-hidden="true" />Khóa học Creator</Link></Button>
        {!path ? (
          <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-white/65 p-6"><h1 className="text-xl font-semibold">Chưa tải được lộ trình</h1><p className="text-sm text-muted-foreground">{pathError || 'Lộ trình này không còn công khai.'}</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={refreshing} onClick={refreshPage}><RefreshCw className="mr-2 size-4" aria-hidden="true" />{refreshing ? 'Đang tải lại…' : 'Thử lại'}</Button><Button asChild variant="ghost"><Link href="/creator-content">Khám phá khóa học Creator</Link></Button></div></div>
        ) : <>
          <header className="space-y-3">
            <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{path.schemaVersion === 2 ? 'Lộ trình Content Creator' : 'Lộ trình Creator lịch sử'}</span>
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{path.title}</h1>
            <p className="max-w-3xl text-muted-foreground">{path.description}</p>
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden="true">
                <InstructorAvatar src={path.creatorAvatar} alt="" fallback={path.creatorName?.trim().charAt(0).toLocaleUpperCase() || 'C'} />
              </span>
              <p className="text-sm text-muted-foreground">
                {path.creatorProfileSlug ? (
                  <>Tác giả: <Link className="rounded-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href={withNestedReturnIntent(`/creators/${encodeURIComponent(path.creatorProfileSlug)}`, `/creator-paths/${encodeURIComponent(path.slug)}`)}>{path.creatorName || 'Xem hồ sơ Creator'}</Link></>
                ) : path.creatorName ? `Tác giả: ${path.creatorName}` : 'Tác giả Creator'}
                {path.targetAudience ? ` · Dành cho ${path.targetAudience}` : ''}
              </p>
            </div>
          </header>
          {path.schemaVersion === 2 && <section aria-labelledby="path-purchase-title" className="rounded-2xl border border-primary/20 bg-white/80 p-5 shadow-sm sm:p-6">
              {accessChecking ? (
                <h2 id="path-purchase-title" role="status" className="font-medium text-muted-foreground">Đang kiểm tra quyền học…</h2>
              ) : accessUnavailable ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 id="path-purchase-title" className="text-lg font-semibold">Chưa kiểm tra được quyền học</h2>
                    <p className="text-sm text-muted-foreground">Hãy thử lại để xác nhận quyền học lộ trình.</p>
                  </div>
                  <Button variant="outline" onClick={refreshPage}>Thử lại</Button>
                </div>
              ) : <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 id="path-purchase-title" className="text-lg font-semibold">{hasFullPathAccess ? 'Bạn đã có quyền học lộ trình' : learningHref ? 'Bạn đã có Content được mở khóa' : 'Lộ trình đã ngừng đăng ký mới'}</h2>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{hasFullPathAccess ? 'Tiếp tục từ Content đầu tiên đã được mở khóa trong lộ trình.' : learningHref ? 'Bạn vẫn có thể tiếp tục học Content đã mở khóa trước đây.' : 'Quyền truy cập hiện có vẫn được giữ. Khám phá khóa học Creator mới tại danh mục khóa học.'}</p>
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-xs font-medium text-muted-foreground">Trạng thái</p>
                  <p className="text-2xl font-bold">{hasFullPathAccess || learningHref ? 'Đã mở khóa' : 'Đã ngừng bán'}</p>
                </div>
                <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
                  {learningHref && <Button asChild className="w-full sm:w-auto"><Link href={learningHref} target="_blank" rel="noreferrer"><BookOpen className="mr-2 size-4" aria-hidden="true" />Vào học</Link></Button>}
                  {!learningHref && <Button asChild variant="outline" className="w-full sm:w-auto"><Link href="/creator-content">Khám phá khóa học</Link></Button>}
                </div>
              </div>}
            </section>}
          <section aria-labelledby="path-goal" className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-white/70 bg-white/60 p-5"><h2 id="path-goal" className="font-semibold">Mục tiêu</h2><p className="mt-2 text-sm text-muted-foreground">{path.goal || 'Tác giả chưa thêm mục tiêu mô tả.'}</p></div><div className="rounded-xl border border-white/70 bg-white/60 p-5"><h2 className="font-semibold">Đầu vào và thời lượng</h2><p className="mt-2 text-sm text-muted-foreground">{path.prerequisites.length ? path.prerequisites.join(' · ') : 'Không yêu cầu kiến thức đầu vào cụ thể.'}</p><p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground"><Clock3 className="size-4" aria-hidden="true" />{path.estimatedHours === null ? 'Thời lượng chưa ước lượng' : `Ước lượng ${path.estimatedHours} giờ`}</p></div></section>
          <section aria-labelledby="path-stages" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="path-stages" className="text-2xl font-bold">Các chặng gợi ý</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {enrollmentProgress
                    ? enrollmentProgress.learningMode === 'SEQUENTIAL'
                      ? 'Lộ trình này học tuần tự. Hoàn thành bài đang mở để tiếp tục theo thứ tự đã ghi danh.'
                      : 'Lộ trình này cho phép học Content theo thứ tự tùy chọn.'
                    : path.learningMode === 'SEQUENTIAL'
                      ? 'Lộ trình học tuần tự sau khi ghi danh; thứ tự được ghim theo phiên bản đăng ký.'
                      : 'Bạn có thể chọn Content bất kỳ; thứ tự gợi ý không khóa bài phía sau.'}
                </p>
              </div>
              {path.schemaVersion === 2 && <div className="flex flex-wrap gap-2" role="group" aria-label="Cách xem lộ trình">
                <Button type="button" variant={sectionsView ? 'outline' : 'default'} aria-pressed={!sectionsView} onClick={() => updateView('graph')}><Network className="mr-2 size-4" aria-hidden="true" />Sơ đồ lộ trình</Button>
                <Button type="button" variant={sectionsView ? 'default' : 'outline'} aria-pressed={sectionsView} onClick={() => updateView('sections')}><List className="mr-2 size-4" aria-hidden="true" />Danh sách theo phần</Button>
              </div>}
            </div>
            {path.schemaVersion === 2 && !sectionsView ? (
              <ol
                aria-label="Sơ đồ các chặng và Content"
                className="relative space-y-5 before:absolute before:bottom-10 before:left-[1.2rem] before:top-6 before:w-0.5 before:bg-gradient-to-b before:from-primary/70 before:via-primary/35 before:to-primary/10 sm:space-y-8 sm:before:left-1/2"
              >
                {path.stages.map((stage, index) => {
                  const onLeft = index % 2 === 0;
                  return (
                    <li key={stage.id} className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] items-stretch gap-x-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)] sm:gap-x-0">
                      <div className="relative z-10 col-start-1 row-start-1 flex justify-center pt-5 sm:col-start-2 sm:items-center sm:pt-0">
                        <span className="grid size-10 place-items-center rounded-full border-4 border-background bg-primary text-xs font-bold text-primary-foreground shadow-md ring-1 ring-primary/20" aria-label={`Chặng ${index + 1}`}>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                      </div>
                      <section
                        aria-labelledby={`stage-${stage.id}`}
                        className={cn(
                          'relative col-start-2 row-start-1 rounded-2xl border border-primary/15 bg-gradient-to-br from-white/95 via-white/85 to-primary/5 p-4 shadow-sm shadow-primary/5 backdrop-blur-sm transition-all duration-200 hover:border-primary/25 hover:shadow-md sm:p-5',
                          onLeft
                            ? 'sm:col-start-1 sm:mr-5'
                            : 'sm:col-start-3 sm:ml-5',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Chặng {String(index + 1).padStart(2, '0')}</p>
                          <h3 id={`stage-${stage.id}`} className="mt-0.5 text-lg font-semibold tracking-tight">{stage.title}</h3>
                          {stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}
                        </div>
                        <ol className="mt-4 space-y-3">
                          {stage.entries.map((entry, entryIndex) => <li key={entry.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-primary/15 border-l-[3px] border-l-primary/50 bg-white/90 p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md lg:flex-row lg:items-center lg:justify-between">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/10" aria-hidden="true"><BookOpen className="size-[18px]" /></span>
                              <div className="min-w-0 flex-1">
                                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">Content {String(entryIndex + 1).padStart(2, '0')}</span>
                                  <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold', enrolledContentVersions[entry.contentId ?? ''] ? 'bg-emerald-50 text-emerald-700' : 'bg-muted text-muted-foreground')}>
                                    {enrolledContentVersions[entry.contentId ?? ''] ? 'Đã mở khóa' : 'Đã ngừng bán'}
                                  </span>
                                </div>
                                <p className="text-[15px] font-semibold leading-snug tracking-tight text-foreground">{entry.title}</p>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{entry.context}</p>
                                {entry.reason && <p className="mt-1 text-xs text-amber-800">{entry.reason}</p>}
                              </div>
                            </div>
                            {entry.availability === 'UNAVAILABLE' || !entry.href ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Hiện chưa khả dụng</span> : entry.access === 'EXTERNAL' ? <a className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={entry.href} target="_blank" rel="noreferrer">Mở tài liệu <ExternalLink className="ml-2 size-4" aria-hidden="true" /></a> : isSequentiallyLocked(entry) ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground" aria-label="Content đang khóa theo tiến độ lộ trình"><LockKeyhole className="size-4" aria-hidden="true" />Hoàn thành bài trước để mở</span> : entry.kind === 'CONTENT' && (entry.access === 'FREE' || entry.access === 'PAID') && !enrolledContentVersions[entry.contentId ?? ''] ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Lộ trình đã ngừng đăng ký mới</span> : <Button asChild size="sm" className="min-h-10 shrink-0 rounded-xl px-4 shadow-sm"><Link id={`creator-path-entry-${entry.id}`} href={hrefForEntry(entry, 'graph')} target={entry.kind === 'CONTENT' ? '_blank' : undefined} rel={entry.kind === 'CONTENT' ? 'noreferrer' : undefined}>{entry.kind === 'CONTENT' ? 'Học' : 'Mở nội dung'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Link></Button>}
                          </li>)}
                        </ol>
                      </section>
                    </li>
                  );
                })}
              </ol>
            ) : path.stages.map((stage, index) => <section key={stage.id} aria-labelledby={`stage-${stage.id}`} className="rounded-2xl border border-white/70 bg-white/55 p-4 shadow-sm sm:p-6"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary" aria-hidden="true">{index + 1}</span><div><h3 id={`stage-${stage.id}`} className="text-lg font-semibold">{stage.title}</h3>{stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}</div></div>
              <ul className="mt-4 space-y-3">{stage.entries.map((entry, entryIndex) => <li key={entry.id} className={path.schemaVersion === 2 ? `relative flex items-start gap-3 ${sectionsView ? 'rounded-xl border border-border/70 bg-white/70 p-3' : ''}` : 'flex flex-col gap-3 rounded-lg border bg-white/75 p-4 sm:flex-row sm:items-center sm:justify-between'}>
                  {path.schemaVersion === 2 && <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground" aria-label={`Content ${entryIndex + 1}`}>{entryIndex + 1}</span>}
                  <div className={path.schemaVersion === 2 ? `flex min-w-0 flex-1 flex-col gap-3 rounded-xl border border-white/80 bg-white/85 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between ${sectionsView ? 'border-transparent bg-transparent p-0 shadow-none' : ''}` : 'contents'}><div className="min-w-0"><p className="font-semibold">{entry.title}</p><p className="mt-1 text-sm text-muted-foreground">{entry.context}</p>{entry.reason && <p className="mt-1 text-xs text-amber-800">{entry.reason}</p>}</div>
                    {entry.availability === 'UNAVAILABLE' || !entry.href ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Hiện chưa khả dụng</span> : entry.access === 'EXTERNAL' ? <a className="inline-flex shrink-0 items-center justify-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={entry.href} target="_blank" rel="noreferrer">Mở tài liệu <ExternalLink className="ml-2 size-4" aria-hidden="true" /></a> : isSequentiallyLocked(entry) ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground" aria-label="Content đang khóa theo tiến độ lộ trình"><LockKeyhole className="size-4" aria-hidden="true" />Hoàn thành bài trước để mở</span> : path.schemaVersion === 2 && entry.kind === 'CONTENT' && (entry.access === 'FREE' || entry.access === 'PAID') && !enrolledContentVersions[entry.contentId ?? ''] ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Lộ trình đã ngừng đăng ký mới</span> : <Button asChild variant="outline" className="shrink-0"><Link id={`creator-path-entry-${entry.id}`} href={path.schemaVersion === 2 ? hrefForEntry(entry, sectionsView ? 'sections' : 'graph') : entry.href} target={entry.kind === 'CONTENT' ? '_blank' : undefined} rel={entry.kind === 'CONTENT' ? 'noreferrer' : undefined}>{entry.kind === 'CONTENT' ? 'Học' : 'Mở nội dung'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Link></Button>}
                  </div>
                </li>)}</ul>
            </section>)}
          </section>
          {path.schemaVersion !== 2 && <p className="text-xs text-muted-foreground">Lộ trình lịch sử tiếp tục mở nội dung theo quyền truy cập đã lưu trước đây.</p>}
        </>}
      </div>
    </PublicPageShell>
  );
}
