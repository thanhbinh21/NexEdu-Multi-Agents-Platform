'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { getMyLearnerCreatorPathManifestsAction, type LearnerCreatorPathManifestDto } from '@/app/actions/learning';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { useAppSelector } from '@/lib/redux/hooks';
import { MyUnlockedCreatorPaths } from '@/components/learning/dashboard/my-unlocked-creator-paths';

export default function MyCreatorPathsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);
  const [pathOrders, setPathOrders] = useState<OrderDto[] | null>(null);
  const [pathManifests, setPathManifests] = useState<LearnerCreatorPathManifestDto[] | null>(null);
  const [pathLoading, setPathLoading] = useState(true);
  const [pathError, setPathError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const visiblePathOrders = ownerId === user?.id ? pathOrders : null;
  const visiblePathManifests = ownerId === user?.id ? pathManifests : null;

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.push('/login?returnTo=%2Fdashboard%2Fcreator-paths');
      return;
    }
    let active = true;
    async function loadCourses() {
      setPathOrders(null);
      setPathManifests(null);
      setPathError(null);
      setPathLoading(true);
      setOwnerId(user?.id ?? null);
      const [orderState, manifestState] = await Promise.allSettled([
        getMyOrdersAction(user?.id),
        getMyLearnerCreatorPathManifestsAction(user?.id),
      ]);
      if (!active) return;
      const ordersRes = orderState.status === 'fulfilled' ? orderState.value : null;
      const manifestsRes = manifestState.status === 'fulfilled' ? manifestState.value : null;
      setPathOrders(ordersRes?.success && Array.isArray(ordersRes.data) ? ordersRes.data : []);
      if (manifestsRes?.success && Array.isArray(manifestsRes.data)) {
        setPathManifests(manifestsRes.data);
      } else {
        const message = 'Không thể tải lộ trình đã mở khóa lúc này. Vui lòng thử lại.';
        setPathError(message);
      }
      setPathLoading(false);
    }
    void loadCourses();
    return () => { active = false; };
  }, [isAuthenticated, isLoading, retryKey, router, user?.id]);

  const pathContentStats = useMemo(() => {
    const manifests = visiblePathManifests ?? [];
    const contentIds = new Set(manifests.flatMap((manifest) => manifest.entitledContentIds ?? []));
    const completedContentIds = new Set(manifests.flatMap((manifest) =>
      manifest.completedContentIds.filter((contentId) => contentIds.has(contentId)),
    ));
    return { total: contentIds.size, completed: completedContentIds.size };
  }, [visiblePathManifests]);

  const unlockedPathCount = visiblePathManifests
    ? new Set(visiblePathManifests.map((manifest) => `${manifest.pathId}:${manifest.pathRevision}`)).size
    : undefined;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Nội dung Creator"
        title="Nội dung Creator của tôi"
        description="Xem các lộ trình và bài học Creator đã mở khóa, theo dõi điều kiện mở bài và xem chứng chỉ khi hoàn tất."
        variant="workspace"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="rounded-xl bg-white/75 font-semibold shadow-xs">
              <Link href="/dashboard/certificates">Chứng chỉ của tôi</Link>
            </Button>
            <Button asChild className="rounded-xl font-bold shadow-xs">
              <Link href="/creator-paths">Khám phá Nội dung Creator</Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Lộ trình đã mở khóa"
          value={unlockedPathCount === undefined ? '—' : unlockedPathCount.toLocaleString('vi-VN')}
          hint="Theo lượt ghi danh và quyền học"
          icon={<BookOpen className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Nội dung trong lộ trình"
          value={visiblePathManifests === null ? '—' : pathContentStats.total.toLocaleString('vi-VN')}
          hint="Thuộc các lộ trình đã mở khóa"
          icon={<Clock className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Hoàn thành"
          value={visiblePathManifests === null ? '—' : pathContentStats.completed.toLocaleString('vi-VN')}
          hint="Bài học đã hoàn thành trong lộ trình"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
      </div>

      <MyUnlockedCreatorPaths
        expandFirstPath
        orders={visiblePathOrders}
        manifests={visiblePathManifests}
        loading={pathLoading || visiblePathOrders === null || visiblePathManifests === null}
        error={pathError}
        onRetry={() => setRetryKey((value) => value + 1)}
      />

    </div>
  );
}
