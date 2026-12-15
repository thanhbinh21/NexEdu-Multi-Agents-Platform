'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, GraduationCap, PlayCircle } from 'lucide-react';
import {
  getMyCoursesAction,
  getMyLearnerCreatorPathManifestsAction,
  type LearnerCreatorPathManifestDto,
  type MyCourseSummary,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { scheduleTask } from '@/lib/schedule-task';
import { getStandaloneDashboardCourses } from './dashboard-metrics';

function buildContinueHref(path: LearnerCreatorPathManifestDto): string | null {
  const entries = Array.isArray(path.manifest.entries) ? path.manifest.entries : [];
  const versionMap = new Map<string, string>();
  for (const item of entries) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.contentId === 'string' && typeof rec.learnedCourseVersionId === 'string') {
      versionMap.set(rec.contentId, rec.learnedCourseVersionId);
    }
  }
  const entitledSet = new Set(path.entitledContentIds ?? []);
  const targetContentId = (path.nextContentId && entitledSet.has(path.nextContentId) ? path.nextContentId : null)
    ?? path.contentOrder.find((id) => entitledSet.has(id) && !path.completedContentIds.includes(id) && path.unlockedContentIds.includes(id))
    ?? path.contentOrder.find((id) => entitledSet.has(id))
    ?? null;
  if (!targetContentId) return null;
  const versionId = versionMap.get(targetContentId);
  if (!versionId) return null;
  const params = new URLSearchParams({
    creatorVersionId: versionId,
    creatorPathId: path.pathId,
    creatorPathRevision: String(path.pathRevision),
    returnTo: '/dashboard',
  });
  return `/learn/${encodeURIComponent(targetContentId)}?${params.toString()}`;
}

export function CreatorPathsDashboardSection({ userId }: { userId: string }) {
  const [manifests, setManifests] = useState<LearnerCreatorPathManifestDto[] | null>(null);
  const [courses, setCourses] = useState<MyCourseSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      setLoading(true);
      setError(false);
      setManifests(null);
      void Promise.all([
        getMyLearnerCreatorPathManifestsAction(userId),
        getMyCoursesAction(userId).catch(() => null),
      ])
        .then(([pathsResult, coursesResult]) => {
          if (!active) return;
          if (!pathsResult.success || !Array.isArray(pathsResult.data)) {
            setError(true);
          } else {
            setManifests(pathsResult.data);
          }
          if (coursesResult?.success && Array.isArray(coursesResult.data)) {
            setCourses(coursesResult.data);
          } else {
            setCourses(null);
          }
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => { active = false; cancel(); };
  }, [retryKey, userId]);

  const { paths, visiblePaths, standaloneCourses, completed, total } = useMemo(() => {
    const rawPaths = manifests ?? [];
    const unlocked = rawPaths.filter((path) => (path.entitledContentIds?.length ?? 0) > 0);
    const sorted = [...unlocked].sort((a, b) => {
      const aDone = a.completedContentIds.length >= a.contentOrder.length ? 1 : 0;
      const bDone = b.completedContentIds.length >= b.contentOrder.length ? 1 : 0;
      return aDone - bDone;
    });
    const remainingCourses = courses ? getStandaloneDashboardCourses(courses, unlocked) : null;
    return {
      paths: sorted,
      visiblePaths: sorted.slice(0, 3),
      standaloneCourses: remainingCourses?.slice(0, 3) ?? null,
      completed: sorted.reduce((sum, path) => sum + path.completedContentIds.length, 0),
      total: sorted.reduce((sum, path) => sum + path.contentOrder.length, 0),
    };
  }, [courses, manifests]);

  const hasAnyLearningContent = paths.length > 0 || (standaloneCourses?.length ?? 0) > 0;

  return (
    <Card className="rounded-2xl border border-white/85 bg-white/88 shadow-sm backdrop-blur-sm">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100/90 pb-4">
        <div className="space-y-0.5">
          <CardTitle className="text-base font-semibold text-slate-900">Khóa học &amp; Lộ trình Creator</CardTitle>
          {!loading && !error && standaloneCourses !== null && (paths.length > 0 || standaloneCourses.length > 0) && (
            <p className="text-xs text-slate-500 tabular-nums">
              {paths.length > 0 ? `${paths.length} lộ trình Creator · ${completed}/${total} nội dung hoàn thành` : ''}
              {paths.length > 0 && (standaloneCourses?.length ?? 0) > 0 ? ' · ' : ''}
              {(standaloneCourses?.length ?? 0) > 0 ? `${standaloneCourses?.length} khóa học lẻ` : ''}
            </p>
          )}
        </div>
        <Button asChild size="sm" variant="outline" className="rounded-xl">
          <Link href="/dashboard/courses">
            Xem tất cả <ArrowRight className="ml-1 size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="pt-5">
        {loading ? (
          <LoadingState role="status" aria-live="polite" title="Đang tải tóm tắt lộ trình và khóa học..." />
        ) : error ? (
          <ErrorState
            compact
            role="alert"
            title="Chưa tải được khóa học của bạn"
            description="Hệ thống tạm thời chưa tải được nội dung đã mở khóa. Vui lòng thử lại."
            onRetry={() => setRetry((value) => value + 1)}
          />
        ) : standaloneCourses === null && paths.length === 0 ? (
          <ErrorState
            compact
            role="alert"
            title="Chưa tải được danh sách khóa học"
            description="Hệ thống tạm thời chưa tải được nội dung học tập. Vui lòng thử lại."
            onRetry={() => setRetry((value) => value + 1)}
          />
        ) : !hasAnyLearningContent ? (
          <EmptyState
            compact
            icon={BookOpen}
            title="Chưa có nội dung Creator hoặc khóa học"
            description="Lộ trình Creator và khóa học bạn tham gia sẽ xuất hiện tại đây."
            actionLabel="Khám phá nội dung Creator"
            actionHref="/creator-paths"
          />
        ) : (
          <div className="space-y-4">
            {standaloneCourses === null ? (
              <p role="alert" className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-slate-700">
                Chưa tải được danh sách khóa học. Các lộ trình Creator vẫn hiển thị; hãy thử tải lại để xem khóa học độc lập.
                {' '}<button type="button" className="font-semibold text-primary underline underline-offset-2" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>
              </p>
            ) : null}
            {visiblePaths.length > 0 && (
              <ul className="space-y-3" aria-label="Lộ trình Creator đang học">
                {visiblePaths.map((path) => {
                  const pct = path.contentOrder.length > 0
                    ? Math.round((path.completedContentIds.length / path.contentOrder.length) * 100)
                    : 0;
                  const continueHref = buildContinueHref(path);
                  const isDone = path.completedContentIds.length >= path.contentOrder.length;
                  return (
                    <li
                      key={path.pathId}
                      className="flex flex-col gap-3.5 rounded-xl border border-slate-200/75 bg-slate-50/75 p-4 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                          {path.thumbnailUrl ? (
                            <img src={path.thumbnailUrl} alt={path.pathTitle || 'Lộ trình Creator'} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-primary">
                              <BookOpen className="size-5" aria-hidden="true" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-xs font-medium text-slate-500">
                            {isDone ? 'Đã hoàn thành' : 'Đang học'}
                          </p>
                          <p className="truncate text-sm font-semibold text-slate-900">{path.pathTitle || 'Lộ trình Creator'}</p>
                          <div className="flex items-center gap-2.5">
                            <div
                              role="progressbar"
                              aria-label={`Tiến độ ${path.pathTitle || 'Lộ trình Creator'}`}
                              aria-valuenow={pct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"
                            >
                              <div
                                className={`h-full rounded-full ${pct >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="shrink-0 text-xs font-medium text-slate-600 tabular-nums">
                              {path.completedContentIds.length}/{path.contentOrder.length} ({pct}%)
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {continueHref && (
                          <Button asChild size="sm" className="gap-1.5 rounded-xl">
                            <Link href={continueHref}>
                              <PlayCircle className="size-4" aria-hidden="true" />
                              {isDone ? 'Xem lại' : 'Tiếp tục học'}
                            </Link>
                          </Button>
                        )}
                        <Button asChild size="sm" variant="outline" className="rounded-xl">
                          <Link href={`/dashboard/courses?pathId=${encodeURIComponent(path.pathId)}`}>Xem nội dung</Link>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {(standaloneCourses?.length ?? 0) > 0 && (
              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Khóa học đã ghi danh
                </p>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {standaloneCourses?.map((course) => {
                    const available = course.accessStatus !== 'REVOKED'
                      && course.accessStatus !== 'UNAVAILABLE'
                      && course.courseAvailability !== 'UNAVAILABLE'
                      && course.curriculumAvailability !== 'UNAVAILABLE';
                    const pct = typeof course.progressPercent === 'number' ? Math.round(course.progressPercent) : null;
                    return (
                      <li key={course.id} className="flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-slate-200/75 bg-slate-50/75 p-3.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-primary">
                            <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
                            <p className="truncate text-sm font-semibold text-slate-900">{course.title || 'Khóa học'}</p>
                          </div>
                          {pct !== null && (
                            <p className="text-xs text-slate-500 tabular-nums">
                              Tiến độ {pct}%
                              {typeof course.completedLessons === 'number' && typeof course.totalLessons === 'number'
                                ? ` · ${course.completedLessons}/${course.totalLessons} bài`
                                : ''}
                            </p>
                          )}
                        </div>
                        {available ? (
                          <Button asChild size="sm" variant="outline" className="w-full rounded-xl">
                            <Link href={`/learn/${encodeURIComponent(course.id)}?returnTo=%2Fdashboard`}>Vào học</Link>
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-500">Hiện không thể truy cập</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
