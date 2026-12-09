'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, PlayCircle } from 'lucide-react';
import { getMyLearnerCreatorPathManifestsAction, type LearnerCreatorPathManifestDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { scheduleTask } from '@/lib/schedule-task';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      setLoading(true);
      setError(false);
      setManifests(null);
      void getMyLearnerCreatorPathManifestsAction(userId).then((result) => {
        if (!active) return;
        if (!result.success || !Array.isArray(result.data)) setError(true);
        else setManifests(result.data);
      }).catch(() => { if (active) setError(true); })
        .finally(() => { if (active) setLoading(false); });
    });
    return () => { active = false; cancel(); };
  }, [retryKey, userId]);

  const paths = (manifests ?? []).filter((path) => (path.entitledContentIds?.length ?? 0) > 0);
  const total = paths.reduce((sum, path) => sum + path.contentOrder.length, 0);
  const completed = paths.reduce((sum, path) => sum + path.completedContentIds.length, 0);
  const next = paths.find((path) => path.completedContentIds.length < path.contentOrder.length) ?? paths[0];
  const nextProgress = next && next.contentOrder.length > 0
    ? Math.round((next.completedContentIds.length / next.contentOrder.length) * 100)
    : 0;
  const nextContinueHref = next ? buildContinueHref(next) : null;

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-white/50 pb-4">
        <CardTitle className="text-lg font-bold text-foreground">Lộ trình Creator đã mở khóa</CardTitle>
        <Button asChild size="sm" variant="outline">
          <Link href="/dashboard/courses">
            Xem tất cả <ArrowRight className="ml-1 size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="pt-5">
        {loading ? (
          <LoadingState role="status" aria-live="polite" title="Đang tải tóm tắt lộ trình..." />
        ) : error ? (
          <ErrorState
            compact
            role="alert"
            title="Chưa tải được tóm tắt lộ trình"
            description="Hệ thống tạm thời chưa tải được lộ trình đã mở khóa. Vui lòng thử lại."
            onRetry={() => setRetry((value) => value + 1)}
          />
        ) : paths.length === 0 ? (
          <EmptyState
            compact
            icon={BookOpen}
            title="Chưa có lộ trình Creator"
            description="Lộ trình đã mở khóa sẽ xuất hiện tại đây."
            actionLabel="Khám phá lộ trình"
            actionHref="/creator-paths"
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <p><strong className="text-lg text-foreground">{paths.length}</strong> <span className="text-muted-foreground">lộ trình đã mở khóa</span></p>
              <p><strong className="text-lg text-foreground">{completed}/{total}</strong> <span className="text-muted-foreground">nội dung hoàn thành</span></p>
            </div>
            <div className="flex flex-col gap-4 rounded-xl border border-white/70 bg-white/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-sky-100 to-indigo-100">
                  {next.thumbnailUrl ? (
                    <img src={next.thumbnailUrl} alt={next.pathTitle || 'Lộ trình Creator'} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-primary">
                      <BookOpen className="size-5" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    {next.completedContentIds.length >= next.contentOrder.length ? 'Đã hoàn thành' : 'Tiếp tục học'}
                  </p>
                  <p className="truncate font-semibold text-foreground">{next.pathTitle || 'Lộ trình Creator'}</p>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className={`h-full rounded-full ${nextProgress >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                        style={{ width: `${nextProgress}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {next.completedContentIds.length}/{next.contentOrder.length} ({nextProgress}%)
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {nextContinueHref && (
                  <Button asChild size="sm" className="gap-1.5 rounded-xl">
                    <Link href={nextContinueHref}>
                      <PlayCircle className="size-4" aria-hidden="true" />
                      {nextProgress >= 100 ? 'Xem lại' : 'Tiếp tục học'}
                    </Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="outline" className="rounded-xl">
                  <Link href={`/dashboard/courses?pathId=${encodeURIComponent(next.pathId)}`}>Xem nội dung</Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
