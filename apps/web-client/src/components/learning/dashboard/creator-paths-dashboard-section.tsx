'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen } from 'lucide-react';
import { getMyLearnerCreatorPathManifestsAction, type LearnerCreatorPathManifestDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { scheduleTask } from '@/lib/schedule-task';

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

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-white/50 pb-4">
        <CardTitle className="text-lg font-bold text-foreground">Lộ trình Creator đã mở khóa</CardTitle>
        <Button asChild size="sm" variant="outline"><Link href="/dashboard/creator-paths">Xem chi tiết <ArrowRight className="ml-1 size-4" aria-hidden="true" /></Link></Button>
      </CardHeader>
      <CardContent className="pt-5">
        {loading ? <LoadingState title="Đang tải tóm tắt lộ trình..." /> : error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <p>Chưa tải được tóm tắt lộ trình. Vui lòng thử lại.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}>Thử lại</Button>
          </div>
        ) : paths.length === 0 ? (
          <EmptyState compact icon={BookOpen} title="Chưa có lộ trình Creator" description="Lộ trình đã mở khóa sẽ xuất hiện tại đây." actionLabel="Khám phá lộ trình" actionHref="/creator-paths" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <p><strong className="text-lg text-foreground">{paths.length}</strong> <span className="text-muted-foreground">lộ trình đã mở khóa</span></p>
              <p><strong className="text-lg text-foreground">{completed}/{total}</strong> <span className="text-muted-foreground">nội dung hoàn thành</span></p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/70 bg-white/35 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <BookOpen className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{next.completedContentIds.length >= next.contentOrder.length ? 'Đã hoàn thành' : 'Tiếp tục học'}</p>
                  <p className="truncate font-semibold text-foreground">{next.pathTitle || 'Lộ trình Creator'}</p>
                  <p className="text-xs text-muted-foreground">{next.completedContentIds.length}/{next.contentOrder.length} nội dung hoàn thành</p>
                </div>
              </div>
              <Button asChild size="sm"><Link href="/dashboard/creator-paths">Mở lộ trình</Link></Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
