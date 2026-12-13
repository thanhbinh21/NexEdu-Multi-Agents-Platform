'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Layers,
  LockKeyhole,
  PlayCircle,
  Search,
} from 'lucide-react';
import type { ApiResponse } from '@lms/types';
import {
  getMyCoursesAction,
  getMyLearnerCreatorPathManifestsAction,
  type LearnerCreatorPathManifestDto,
  type MyCourseSummary,
} from '@/app/actions/learning';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';

type PathStatusFilter = 'ALL' | 'IN_PROGRESS' | 'COMPLETED';

type ManifestEntryMeta = {
  contentId: string;
  contentTitle: string | null;
  learnedCourseVersionId: string | null;
};

type PathContentItem = {
  contentId: string;
  index: number;
  title: string;
  courseVersionId: string | null;
  totalLessons: number | null;
  totalDuration: number | null;
  progressPercent: number | null;
  isAvailable: boolean;
  isCompleted: boolean;
  isUnlocked: boolean;
  readerHref: string | null;
};

type NormalizedLearningPath = {
  id: string;
  pathId: string;
  pathRevision: number;
  pathSlug: string | null;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  estimatedHours: number | null;
  learningMode: 'FREE' | 'SEQUENTIAL';
  isTrial: boolean;
  createdAt: string;
  lastAccessedAt: string | null;
  contents: PathContentItem[];
  totalCount: number;
  completedCount: number;
  progressPercent: number;
  isCompleted: boolean;
  continueHref: string | null;
  continueLabel: string;
};

function parseManifestEntries(manifest: Record<string, unknown>): Map<string, ManifestEntryMeta> {
  const map = new Map<string, ManifestEntryMeta>();
  const rawEntries = Array.isArray(manifest.entries) ? manifest.entries : [];
  for (const item of rawEntries) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.contentId !== 'string' || !record.contentId) continue;
    const contentTitle = typeof record.contentTitle === 'string' && record.contentTitle.trim()
      ? record.contentTitle.trim()
      : typeof record.title === 'string' && record.title.trim()
        ? record.title.trim()
        : null;
    const learnedCourseVersionId = typeof record.learnedCourseVersionId === 'string' && record.learnedCourseVersionId.trim()
      ? record.learnedCourseVersionId.trim()
      : null;
    map.set(record.contentId, {
      contentId: record.contentId,
      contentTitle,
      learnedCourseVersionId,
    });
  }
  return map;
}

function buildPathReaderHref(input: {
  contentId: string;
  courseVersionId: string;
  pathId: string;
  pathRevision: number;
  returnTo?: string;
}): string {
  const params = new URLSearchParams({
    creatorVersionId: input.courseVersionId,
    creatorPathId: input.pathId,
    creatorPathRevision: String(input.pathRevision),
    returnTo: input.returnTo || '/dashboard/courses',
  });
  return `/learn/${encodeURIComponent(input.contentId)}?${params.toString()}`;
}

function formatDurationMinutes(seconds: number | null): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} phút`;
}

function formatShortDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toLocaleDateString('vi-VN');
}

export function MyCoursesView({
  initialPathsResult,
  initialCoursesResult,
  initialSelectedPathId = null,
}: {
  initialPathsResult: ApiResponse<LearnerCreatorPathManifestDto[]>;
  initialCoursesResult?: ApiResponse<MyCourseSummary[]>;
  initialSelectedPathId?: string | null;
}) {
  const fallbackCoursesResult: ApiResponse<MyCourseSummary[]> = initialCoursesResult ?? {
    success: true,
    code: 200,
    message: 'OK',
    data: [],
    trace_id: '',
  };

  const [pathsResult, setPathsResult] = useState<ApiResponse<LearnerCreatorPathManifestDto[]>>(initialPathsResult);
  const [coursesResult, setCoursesResult] = useState<ApiResponse<MyCourseSummary[]>>(fallbackCoursesResult);
  const [selectedPathId, setSelectedPathId] = useState<string | null>(initialSelectedPathId);
  const [statusFilter, setStatusFilter] = useState<PathStatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRetrying, startRetry] = useTransition();

  useEffect(() => {
    setPathsResult(initialPathsResult);
  }, [initialPathsResult]);

  useEffect(() => {
    if (initialCoursesResult) setCoursesResult(initialCoursesResult);
  }, [initialCoursesResult]);

  useEffect(() => {
    setSelectedPathId(initialSelectedPathId);
  }, [initialSelectedPathId]);

  const handleRetry = () => {
    startRetry(async () => {
      try {
        const [nextPaths, nextCourses] = await Promise.all([
          getMyLearnerCreatorPathManifestsAction(),
          getMyCoursesAction(),
        ]);
        if ((nextPaths.code === 401 || nextCourses.code === 401) && typeof window !== 'undefined') {
          window.location.assign('/login?returnTo=%2Fdashboard%2Fcourses');
          return;
        }
        setPathsResult(nextPaths);
        setCoursesResult(nextCourses);
      } catch {
        setPathsResult({
          success: false,
          code: 500,
          message: 'Không thể tải danh sách lộ trình và khóa học.',
          data: null,
          trace_id: '',
        });
      }
    });
  };

  const coursesById = useMemo(() => {
    const map = new Map<string, MyCourseSummary>();
    if (coursesResult.success && Array.isArray(coursesResult.data)) {
      for (const course of coursesResult.data) {
        map.set(course.id, course);
      }
    }
    return map;
  }, [coursesResult]);

  const { learningPaths, standaloneCourses } = useMemo(() => {
    const rawPaths = pathsResult.success && Array.isArray(pathsResult.data) ? pathsResult.data : [];
    const ownedPathContentIds = new Set<string>();

    const normalizedPaths: NormalizedLearningPath[] = rawPaths.flatMap((manifest) => {
      const entitledList = manifest.entitledContentIds ?? [];
      if (entitledList.length === 0) return [];

      const entryMetaByContent = parseManifestEntries(manifest.manifest);
      const completedSet = new Set(manifest.completedContentIds);
      const unlockedSet = new Set(manifest.unlockedContentIds);
      const entitledSet = new Set(entitledList);
      const detailReturnTo = `/dashboard/courses?pathId=${encodeURIComponent(manifest.pathId)}`;

      const contents: PathContentItem[] = manifest.contentOrder.map((contentId, index) => {
        ownedPathContentIds.add(contentId);
        const entryMeta = entryMetaByContent.get(contentId);
        const courseSummary = coursesById.get(contentId);
        const courseVersionId = entryMeta?.learnedCourseVersionId ?? null;
        const isCourseUnavailable = courseSummary
          ? courseSummary.courseAvailability === 'UNAVAILABLE'
            || courseSummary.curriculumAvailability === 'UNAVAILABLE'
            || courseSummary.accessStatus === 'REVOKED'
            || courseSummary.accessStatus === 'UNAVAILABLE'
          : false;
        const isAvailable = entitledSet.has(contentId) && Boolean(courseVersionId) && !isCourseUnavailable;
        const isUnlocked = unlockedSet.has(contentId);
        const isCompleted = completedSet.has(contentId);
        const canOpen = isAvailable && isUnlocked && Boolean(courseVersionId);

        return {
          contentId,
          index,
          title: entryMeta?.contentTitle || courseSummary?.title || `Nội dung ${index + 1}`,
          courseVersionId,
          totalLessons: typeof courseSummary?.totalLessons === 'number' ? courseSummary.totalLessons : null,
          totalDuration: typeof courseSummary?.totalDuration === 'number' ? courseSummary.totalDuration : null,
          progressPercent: typeof courseSummary?.progressPercent === 'number' ? courseSummary.progressPercent : null,
          isAvailable,
          isCompleted,
          isUnlocked,
          readerHref: canOpen && courseVersionId
            ? buildPathReaderHref({
                contentId,
                courseVersionId,
                pathId: manifest.pathId,
                pathRevision: manifest.pathRevision,
                returnTo: detailReturnTo,
              })
            : null,
        };
      });

      const totalCount = contents.length;
      const completedCount = contents.filter((item) => item.isCompleted).length;
      const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
      const isCompleted = totalCount > 0 && completedCount === totalCount;

      const preferredTarget = (manifest.nextContentId
        ? contents.find((item) => item.contentId === manifest.nextContentId && item.readerHref)
        : undefined)
        ?? contents.find((item) => !item.isCompleted && item.readerHref)
        ?? contents.find((item) => item.readerHref);

      const continueLabel = isCompleted
        ? 'Xem lại lộ trình'
        : completedCount > 0 || Boolean(manifest.lastAccessedAt)
          ? 'Tiếp tục học'
          : 'Bắt đầu học';

      return [{
        id: manifest.id,
        pathId: manifest.pathId,
        pathRevision: manifest.pathRevision,
        pathSlug: manifest.pathSlug ?? null,
        title: manifest.pathTitle?.trim() || 'Lộ trình học tập Creator',
        description: manifest.description ?? null,
        thumbnailUrl: manifest.thumbnailUrl ?? null,
        estimatedHours: manifest.estimatedHours ?? null,
        learningMode: manifest.learningMode,
        isTrial: manifest.accessType === 'TRIAL',
        createdAt: manifest.createdAt,
        lastAccessedAt: manifest.lastAccessedAt ?? null,
        contents,
        totalCount,
        completedCount,
        progressPercent,
        isCompleted,
        continueHref: preferredTarget?.readerHref ?? null,
        continueLabel,
      }];
    });

    const rawCourses = coursesResult.success && Array.isArray(coursesResult.data) ? coursesResult.data : [];
    const remainingCourses = rawCourses.filter((course) => !ownedPathContentIds.has(course.id));

    return {
      learningPaths: normalizedPaths,
      standaloneCourses: remainingCourses,
    };
  }, [coursesById, coursesResult, pathsResult]);

  const filteredPaths = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return learningPaths.filter((path) => {
      if (statusFilter === 'COMPLETED' && !path.isCompleted) return false;
      if (statusFilter === 'IN_PROGRESS' && path.isCompleted) return false;
      if (query && !path.title.toLowerCase().includes(query) && !(path.description || '').toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [learningPaths, searchQuery, statusFilter]);

  const selectedPath = useMemo(() => {
    if (!selectedPathId) return null;
    return learningPaths.find((path) => path.pathId === selectedPathId) ?? null;
  }, [learningPaths, selectedPathId]);

  const selectPath = (pathId: string | null) => {
    setSelectedPathId(pathId);
    if (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function') {
      const url = new URL(window.location.href);
      if (pathId) url.searchParams.set('pathId', pathId);
      else url.searchParams.delete('pathId');
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    }
  };

  if (isRetrying) {
    return (
      <LoadingState
        role="status"
        aria-live="polite"
        title="Đang tải danh sách lộ trình và khóa học..."
        description="Đang đồng bộ lộ trình học tập và tiến độ mới nhất của bạn."
      />
    );
  }

  const pathsFailed = !pathsResult.success || !Array.isArray(pathsResult.data);
  const coursesFailed = !coursesResult.success || !Array.isArray(coursesResult.data);

  if (pathsFailed || (learningPaths.length === 0 && coursesFailed)) {
    return (
      <ErrorState
        role="alert"
        title="Chưa tải được danh sách khóa học"
        description="Hệ thống tạm thời không thể tải lộ trình học tập của bạn. Vui lòng thử lại sau ít phút."
        onRetry={handleRetry}
        retryLabel="Thử lại"
      />
    );
  }

  if (learningPaths.length === 0 && standaloneCourses.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Bạn chưa sở hữu lộ trình học tập nào."
        description="Khám phá các lộ trình học tập từ Creator để bắt đầu học ngay hôm nay."
        actionLabel="Khám phá lộ trình Creator"
        actionHref="/creator-paths"
      />
    );
  }

  if (selectedPath) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => selectPath(null)} className="gap-1.5 rounded-xl">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại danh sách lộ trình
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {selectedPath.pathSlug && (
              <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
                <Link href={`/creator-paths/${encodeURIComponent(selectedPath.pathSlug)}`}>
                  Trang giới thiệu lộ trình
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
            {selectedPath.isCompleted && (
              <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl text-emerald-700">
                <Link href="/dashboard/certificates">
                  <Award className="size-4" aria-hidden="true" />
                  Xem chứng chỉ
                </Link>
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
          <section className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:sticky lg:top-20">
            <div className="space-y-5">
              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-100">
                {selectedPath.thumbnailUrl ? (
                  <img
                    src={selectedPath.thumbnailUrl}
                    alt={selectedPath.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-primary/60">
                    <BookOpen className="size-12" aria-hidden="true" />
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={selectedPath.isCompleted ? 'default' : 'secondary'} className={selectedPath.isCompleted ? 'bg-emerald-600 text-white' : ''}>
                    {selectedPath.isCompleted ? 'Đã hoàn thành' : 'Đang học'}
                  </Badge>
                  <Badge variant="outline">
                    {selectedPath.learningMode === 'SEQUENTIAL' ? 'Học tuần tự' : 'Học tự do'}
                  </Badge>
                  {selectedPath.isTrial && (
                    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                      Đang học thử
                    </Badge>
                  )}
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">{selectedPath.title}</h2>
                  {selectedPath.description && (
                    <p className="text-sm leading-relaxed text-slate-600">{selectedPath.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="size-4 text-primary" aria-hidden="true" />
                    {selectedPath.totalCount} nội dung
                  </span>
                  {selectedPath.estimatedHours != null && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 className="size-4 text-primary" aria-hidden="true" />
                      Khoảng {selectedPath.estimatedHours} giờ
                    </span>
                  )}
                  {formatShortDate(selectedPath.lastAccessedAt ?? selectedPath.createdAt) && (
                    <span>
                      {selectedPath.lastAccessedAt ? 'Học gần nhất' : 'Mở khóa ngày'}: {formatShortDate(selectedPath.lastAccessedAt ?? selectedPath.createdAt)}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium sm:text-sm">
                    <span className="text-slate-600">
                      Tiến độ hoàn thành: <strong className="text-slate-900 tabular-nums">{selectedPath.completedCount}/{selectedPath.totalCount}</strong> nội dung
                    </span>
                    <span className="font-semibold text-primary tabular-nums">{selectedPath.progressPercent}%</span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-slate-200"
                    role="progressbar"
                    aria-label={`Tiến độ ${selectedPath.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={selectedPath.progressPercent}
                  >
                    <div
                      className={`h-full rounded-full transition-all ${selectedPath.isCompleted ? 'bg-emerald-500' : 'bg-primary'}`}
                      style={{ width: `${selectedPath.progressPercent}%` }}
                    />
                  </div>
                </div>

                {selectedPath.continueHref && (
                  <Button asChild className="w-full gap-2 rounded-xl">
                    <Link href={selectedPath.continueHref}>
                      <PlayCircle className="size-4" aria-hidden="true" />
                      {selectedPath.continueLabel}
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 sm:text-lg">Nội dung trong lộ trình</h3>
                <p className="text-xs text-slate-500 sm:text-sm">
                  {selectedPath.learningMode === 'SEQUENTIAL'
                    ? 'Hoàn thành từng nội dung theo thứ tự để tự động mở khóa phần tiếp theo.'
                    : 'Bạn có thể tự chọn học bất kỳ nội dung nào đã mở khóa trong lộ trình.'}
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {selectedPath.completedCount}/{selectedPath.totalCount} hoàn thành
              </span>
            </div>

            <ol className="divide-y divide-slate-100">
              {selectedPath.contents.map((item) => {
                const durationLabel = formatDurationMinutes(item.totalDuration);
                const statusText = !item.isAvailable
                  ? 'Nội dung hiện không khả dụng'
                  : !item.isUnlocked
                    ? 'Hoàn thành nội dung trước để mở'
                    : item.isCompleted
                      ? 'Đã hoàn thành'
                      : item.progressPercent != null && item.progressPercent > 0
                        ? `Đang học (${item.progressPercent}%)`
                        : 'Sẵn sàng học';

                return (
                  <li key={`${selectedPath.id}:${item.contentId}`} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-xs font-semibold text-primary tabular-nums">
                        {item.index + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-words text-sm font-semibold text-slate-900">{item.title}</span>
                          {item.isCompleted && (
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Đã hoàn thành" />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span>{statusText}</span>
                          {item.totalLessons != null && item.totalLessons > 0 && (
                            <span className="tabular-nums">{item.totalLessons} bài học</span>
                          )}
                          {durationLabel && <span>{durationLabel}</span>}
                        </div>
                      </div>
                    </div>

                    {item.readerHref ? (
                      <Button asChild size="sm" variant={item.isCompleted ? 'outline' : 'default'} className="shrink-0 gap-1.5 rounded-xl">
                        <Link href={item.readerHref}>
                          <PlayCircle className="size-4" aria-hidden="true" />
                          {item.isCompleted ? 'Xem lại' : 'Vào học'}
                        </Link>
                      </Button>
                    ) : (
                      <Button type="button" size="sm" variant="outline" disabled className="shrink-0 gap-1.5 rounded-xl">
                        <LockKeyhole className="size-4" aria-hidden="true" />
                        {item.isAvailable ? 'Đang khóa' : 'Không khả dụng'}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {learningPaths.length > 0 && (
        <section className="space-y-5" aria-label="Danh sách lộ trình học tập của tôi">
          {learningPaths.length > 1 && (
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200/85 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc lộ trình theo trạng thái">
                {([
                  { key: 'ALL', label: `Tất cả (${learningPaths.length})` },
                  {
                    key: 'IN_PROGRESS',
                    label: `Đang học (${learningPaths.filter((p) => !p.isCompleted).length})`,
                  },
                  {
                    key: 'COMPLETED',
                    label: `Hoàn thành (${learningPaths.filter((p) => p.isCompleted).length})`,
                  },
                ] as const).map((tab) => (
                  <Button
                    key={tab.key}
                    type="button"
                    size="sm"
                    variant={statusFilter === tab.key ? 'default' : 'ghost'}
                    onClick={() => setStatusFilter(tab.key)}
                    className="h-8 rounded-lg text-xs"
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Tìm lộ trình của bạn..."
                  aria-label="Tìm lộ trình học tập"
                  className="h-9 rounded-lg border-slate-200/80 bg-slate-50/80 pl-9"
                />
              </div>
            </div>
          )}

          {filteredPaths.length === 0 ? (
            <EmptyState
              compact
              icon={Search}
              title="Không tìm thấy lộ trình phù hợp"
              description="Thử xóa bộ lọc hoặc từ khóa tìm kiếm để xem toàn bộ lộ trình bạn sở hữu."
              actionLabel="Xem tất cả lộ trình"
              onAction={() => {
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
            />
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredPaths.map((path) => (
                <li key={path.id} className="surface-card-interactive flex min-w-0 flex-col overflow-hidden rounded-2xl">
                  <button
                    type="button"
                    onClick={() => selectPath(path.pathId)}
                    className="group relative block aspect-video w-full overflow-hidden bg-slate-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                    aria-label={`Mở danh sách nội dung của ${path.title}`}
                  >
                    {path.thumbnailUrl ? (
                      <img
                        src={path.thumbnailUrl}
                        alt={path.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-primary/55">
                        <BookOpen className="size-11" aria-hidden="true" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${
                          path.isCompleted
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/95 text-slate-900'
                        }`}
                      >
                        {path.isCompleted ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <Clock3 className="size-3.5 text-primary" aria-hidden="true" />}
                        {path.isCompleted ? 'Hoàn thành' : `${path.progressPercent}%`}
                      </span>
                      {path.isTrial && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 shadow-sm">
                          Học thử
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                    <div className="space-y-2">
                      <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900">
                        {path.title}
                      </h2>
                      {path.description && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {path.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Layers className="size-3.5 text-primary" aria-hidden="true" />
                          {path.totalCount} nội dung
                        </span>
                        {path.estimatedHours != null && (
                          <span className="tabular-nums">~{path.estimatedHours} giờ</span>
                        )}
                        <span>{path.learningMode === 'SEQUENTIAL' ? 'Tuần tự' : 'Tự do'}</span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-slate-500">
                            {path.completedCount}/{path.totalCount} nội dung
                          </span>
                          <span className="font-semibold text-slate-800">{path.progressPercent}%</span>
                        </div>
                        <div
                          className="h-1.5 overflow-hidden rounded-full bg-slate-200"
                          role="progressbar"
                          aria-label={`Tiến độ ${path.title}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={path.progressPercent}
                        >
                          <div
                            className={`h-full rounded-full ${path.isCompleted ? 'bg-emerald-500' : 'bg-primary'}`}
                            style={{ width: `${path.progressPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {path.continueHref ? (
                          <Button asChild size="sm" className="flex-1 gap-1.5 rounded-xl">
                            <Link href={path.continueHref}>
                              <PlayCircle className="size-4" aria-hidden="true" />
                              {path.continueLabel}
                            </Link>
                          </Button>
                        ) : (
                          <Button type="button" size="sm" disabled className="flex-1 rounded-xl">
                            Hiện chưa khả dụng
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => selectPath(path.pathId)}
                          className="rounded-xl"
                        >
                          Xem nội dung
                        </Button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {coursesFailed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
          <p>Chưa đồng bộ được danh sách khóa học lẻ bổ sung. Các lộ trình của bạn vẫn hiển thị bình thường.</p>
          <Button type="button" size="sm" variant="outline" onClick={handleRetry}>Thử lại</Button>
        </div>
      )}

      {standaloneCourses.length > 0 && (
        <section className="space-y-3" aria-label="Khóa học và nội dung lẻ đã ghi danh">
          <h2 className="text-base font-semibold text-slate-900 sm:text-lg">Khóa học &amp; nội dung lẻ đã ghi danh</h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {standaloneCourses.map((course) => {
              const available = course.accessStatus !== 'REVOKED'
                && course.accessStatus !== 'UNAVAILABLE'
                && course.courseAvailability !== 'UNAVAILABLE'
                && course.curriculumAvailability !== 'UNAVAILABLE';
              const legacy = course.creatorResourceKind === 'CONTENT' || course.creatorResourceKind === 'SKILL';

              return (
                <li key={course.id} className="surface-card flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5">
                  <div className="min-w-0">
                    <h2 className="break-words text-sm font-semibold text-slate-900">{course.title || 'Khóa học'}</h2>
                    {legacy && <p className="text-xs text-slate-500">Nội dung đã ghi danh</p>}
                    {course.progressPercent != null && (
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">Tiến độ {course.progressPercent}%</p>
                    )}
                  </div>
                  {available ? (
                    <Button asChild size="sm" variant="outline" className="rounded-xl">
                      <Link href={`/learn/${encodeURIComponent(course.id)}?returnTo=%2Fdashboard%2Fcourses`}>Vào học</Link>
                    </Button>
                  ) : (
                    <span className="text-xs text-slate-500">Hiện không thể truy cập</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
