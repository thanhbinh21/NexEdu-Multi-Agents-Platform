'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, ChevronDown, Clock3, LockKeyhole, PlayCircle } from 'lucide-react';
import type { OrderDto } from '@/app/actions/payment';
import type { LearnerCreatorPathManifestDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { withCreatorPathReturnContext } from '@/lib/creator/creator-path-reader-navigation';

interface MyUnlockedCreatorPathsProps {
  orders: OrderDto[] | null;
  manifests: LearnerCreatorPathManifestDto[] | null;
  loading: boolean;
  error: string | null;
  expandFirstPath?: boolean;
  onRetry: () => void;
}

function formatDate(value?: string | null) {
  if (!value) return 'Chưa học';
  return new Date(value).toLocaleDateString('vi-VN');
}

export function MyUnlockedCreatorPaths({
  orders,
  manifests,
  loading,
  error,
  expandFirstPath = false,
  onRetry,
}: MyUnlockedCreatorPathsProps) {
  const library = useMemo(() => {
    if (!orders || !manifests) return { paths: [], pendingOrders: [] };

    const purchasedOrders = orders.filter((order) =>
      order.productType === 'CREATOR_PATH' && order.status === 'COMPLETED' && Boolean(order.creatorPathId),
    );
    const orderById = new Map(orders.map((order) => [order.id, order]));
    const paths = manifests.flatMap((manifest) => {
      const order = manifest.sourceOrderId ? orderById.get(manifest.sourceOrderId) ?? null : null;
      const pathSlug = manifest.pathSlug || order?.creatorPathSlug || null;
      if ((manifest.entitledContentIds?.length ?? 0) === 0
        || (manifest.sourceOrderId && order && (order.productType !== 'CREATOR_PATH' || order.status !== 'COMPLETED'))) return [];

      const versionEntries = Array.isArray(manifest.manifest.entries) ? manifest.manifest.entries : [];
      const versions = new Map(versionEntries.flatMap((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
        const entry = value as Record<string, unknown>;
        return typeof entry.contentId === 'string' && typeof entry.learnedCourseVersionId === 'string'
          ? [[entry.contentId, entry.learnedCourseVersionId] as const]
          : [];
      }));
      const entryTitles = new Map(versionEntries.flatMap((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
        const entry = value as Record<string, unknown>;
        const label = typeof entry.contentTitle === 'string'
          ? entry.contentTitle
          : typeof entry.title === 'string'
            ? entry.title
            : null;
        return typeof entry.contentId === 'string' && label ? [[entry.contentId, label] as const] : [];
      }));
      const entries = manifest.contentOrder.map((contentId) => {
        const expectedVersionId = versions.get(contentId) ?? null;
        const isAvailable = Boolean(manifest.entitledContentIds?.includes(contentId) && expectedVersionId);
        return {
          contentId,
          contentTitle: entryTitles.get(contentId) ?? null,
          isAvailable,
          isCompleted: manifest.completedContentIds.includes(contentId),
          isUnlocked: manifest.unlockedContentIds.includes(contentId),
        };
      });
      const completedCount = entries.filter((entry) => entry.isCompleted).length;
      return [{
        order,
        manifest,
        pathSlug,
        versions,
        title: manifest.pathTitle || order?.productTitle || `Lộ trình Creator · ${manifest.pathId.slice(0, 8)}`,
        entries,
        completedCount,
        progress: entries.length > 0 ? Math.round((completedCount / entries.length) * 100) : 0,
        isCompleted: entries.length > 0 && completedCount === entries.length,
      }];
    });

    const manifestOrderIds = new Set(manifests
      .filter((manifest) => (manifest.entitledContentIds?.length ?? 0) > 0)
      .flatMap((manifest) => manifest.sourceOrderId ? [manifest.sourceOrderId] : []));
    const pendingOrders = purchasedOrders.filter((order) => !manifestOrderIds.has(order.id));
    return { paths, pendingOrders };
  }, [manifests, orders]);

  const hasUnlockedPath = Boolean(
    manifests?.some((manifest) => (manifest.entitledContentIds?.length ?? 0) > 0) || library.pendingOrders.length > 0,
  );

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="border-b border-white/50 pb-4">
        <CardTitle className="text-lg font-bold text-foreground">Lộ trình Creator đã mở khóa</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Nội dung được nhóm theo từng lộ trình. Mở lộ trình để chọn video hoặc bài học.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-5">
        {error ? (
          <ErrorState
            title="Chưa tải được nội dung Creator"
            description={error}
            onRetry={onRetry}
          />
        ) : loading ? (
          <LoadingState title="Đang tải lộ trình đã mở khóa..." />
        ) : !hasUnlockedPath ? (
          <EmptyState
            compact
            icon={BookOpen}
              title="Bạn chưa mở khóa lộ trình Creator nào"
              description="Lộ trình sẽ xuất hiện tại đây sau khi bạn được ghi danh hoặc hoàn tất thanh toán."
            actionLabel="Khám phá lộ trình Creator"
            actionHref="/creator-paths"
          />
        ) : library.paths.length === 0 && library.pendingOrders.length === 0 ? (
          <EmptyState compact icon={BookOpen} title="Chưa có lộ trình khả dụng" description="Các lộ trình đã mở khóa sẽ xuất hiện tại đây." />
        ) : (
          <>
            {library.pendingOrders.length > 0 && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/15 bg-white/45 p-4 text-sm">
                <p className="text-muted-foreground">Một số lộ trình đang đồng bộ nội dung học tập.</p>
                <Button type="button" size="sm" variant="outline" onClick={onRetry}>Tải lại</Button>
              </div>
            )}
            {library.paths.map(({ order, manifest, pathSlug, versions, title, entries, completedCount, progress, isCompleted }, pathIndex) => (
              <details key={manifest.id} open={expandFirstPath && pathIndex === 0} className="group rounded-xl border border-white/70 bg-white/35">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-4 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <BookOpen className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block line-clamp-2 font-semibold text-foreground">{title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{entries.length} nội dung · Mở khóa ngày {formatDate(order?.paidAt || order?.createdAt || manifest.createdAt)} · Phiên bản {manifest.pathRevision}</span>
                      {isCompleted && (
                        <Link
                          href="/dashboard/certificates"
                          className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
                        >
                          Xem chứng chỉ
                        </Link>
                      )}
                    </span>
                  </span>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${isCompleted ? 'bg-emerald-100 text-emerald-800' : 'bg-primary/10 text-primary'}`}>
                    {isCompleted ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <Clock3 className="size-3.5" aria-hidden="true" />}
                    {isCompleted ? 'Hoàn thành' : `${completedCount}/${manifest.contentOrder.length} hoàn thành`}
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                  <span className="sr-only">Mở danh sách bài học của {title}</span>
                  <span className="sr-only">Tiến độ {progress}%</span>
                </summary>
                <div className="border-t border-white/60 px-4 pb-4">
                  <div className="my-3 h-1.5 overflow-hidden rounded-full bg-slate-200/80" role="progressbar" aria-label={`Tiến độ ${title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                    <div className={`h-full rounded-full ${isCompleted ? 'bg-emerald-500' : 'bg-primary'}`} style={{ width: `${progress}%` }} />
                  </div>
                  <ul className="divide-y divide-border/70">
                    {entries.map(({ contentId, contentTitle, isAvailable, isCompleted: contentCompleted, isUnlocked }, index) => {
                      const title = contentTitle || `Bài học ${index + 1}`;
                      const versionId = versions.get(contentId);
                      const query = new URLSearchParams({ creatorVersionId: versionId || '' });
                      const readerHref = `/learn/${contentId}?${query.toString()}`;
                      const href = pathSlug
                        ? withCreatorPathReturnContext(readerHref, {
                          slug: pathSlug,
                          view: 'sections',
                          pathId: manifest.pathId,
                          pathRevision: manifest.pathRevision,
                        })
                        : readerHref;
                      const readerUrl = new URL(href, 'https://nexedu.invalid');
                      readerUrl.searchParams.set('creatorPathId', manifest.pathId);
                      readerUrl.searchParams.set('creatorPathRevision', String(manifest.pathRevision));
                      if (!readerUrl.searchParams.has('returnTo')) readerUrl.searchParams.set('returnTo', '/dashboard/creator-paths');
                      const pathReaderHref = `${readerUrl.pathname}${readerUrl.search}${readerUrl.hash}`;
                      const canOpen = isAvailable && isUnlocked && Boolean(versionId);
                      const status = !isAvailable ? 'Nội dung hiện không khả dụng' : !isUnlocked ? 'Hoàn thành bài trước để mở' : contentCompleted ? 'Đã hoàn thành' : 'Chưa bắt đầu';
                      return (
                        <li key={`${contentId}:${versionId || 'missing'}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span className="mt-0.5 text-muted-foreground" aria-hidden="true">{index + 1}.</span>
                            {contentCompleted ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <PlayCircle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />}
                            <span className="min-w-0">
                              <span className="block line-clamp-2 text-sm font-medium text-foreground">{title}</span>
                              <span className="mt-1 block text-xs text-muted-foreground">{status}</span>
                            </span>
                          </div>
                          {canOpen ? (
                            <Button asChild size="sm" variant="outline" className="shrink-0 gap-1.5 rounded-lg">
                              <Link href={pathReaderHref} target="_blank" rel="noreferrer"><PlayCircle className="size-4" aria-hidden="true" />{contentCompleted ? 'Xem lại' : 'Xem bài học'}</Link>
                            </Button>
                          ) : (
                            <Button type="button" size="sm" variant="outline" disabled className="shrink-0 gap-1.5 rounded-lg">
                              <LockKeyhole className="size-4" aria-hidden="true" />{isAvailable ? 'Đang khóa' : 'Không khả dụng'}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </details>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
