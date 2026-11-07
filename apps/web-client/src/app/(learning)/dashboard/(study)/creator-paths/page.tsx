'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { toast } from '@/components/ui/toast';
import { getMyEnrollmentsAction } from '@/app/actions/student';
import { getMyLearnerCreatorPathManifestsAction, type LearnerCreatorPathManifestDto, type MyCourseSummary } from '@/app/actions/learning';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { useAppSelector } from '@/lib/redux/hooks';
import { MyUnlockedCreatorPaths } from '@/components/learning/dashboard/my-unlocked-creator-paths';

export default function MyCreatorPathsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);
  const [items, setItems] = useState<MyCourseSummary[] | null>(null);
  const [pathOrders, setPathOrders] = useState<OrderDto[] | null>(null);
  const [pathManifests, setPathManifests] = useState<LearnerCreatorPathManifestDto[] | null>(null);
  const [pathLoading, setPathLoading] = useState(true);
  const [pathError, setPathError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const visibleItems = ownerId === user?.id ? items : null;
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
      setItems(null);
      setPathOrders(null);
      setPathManifests(null);
      setPathError(null);
      setPathLoading(true);
      setOwnerId(user?.id ?? null);
      const [res, ordersRes, manifestsRes] = await Promise.all([
        getMyEnrollmentsAction(user?.id),
        getMyOrdersAction(user?.id),
        getMyLearnerCreatorPathManifestsAction(user?.id),
      ]);
      if (!active) return;
      if (res.success && res.data) {
        setItems(res.data as MyCourseSummary[]);
      } else {
        const message = 'Không thể tải nội dung học tập lúc này. Vui lòng thử lại.';
        setItems(null);
        toast('error', 'Tải khóa học thất bại', message);
      }
      setPathOrders(ordersRes.success && Array.isArray(ordersRes.data) ? ordersRes.data : []);
      if (manifestsRes.success && Array.isArray(manifestsRes.data)) {
        setPathManifests(manifestsRes.data);
      } else {
        const message = 'Không thể tải lộ trình đã mở khóa lúc này. Vui lòng thử lại.';
        setPathError(message);
        toast('error', 'Tải lộ trình thất bại', message);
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
        eyebrow="Học tập"
        title="Lộ trình Creator của tôi"
        description="Xem lộ trình đã mở khóa và chọn bài học hoặc video để tiếp tục."
        variant="workspace"
        actions={
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link href="/creator-paths">Khám phá Lộ trình Creator</Link>
          </Button>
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
        orders={visiblePathOrders}
        manifests={visiblePathManifests}
        courses={visibleItems ?? []}
        loading={pathLoading || visiblePathOrders === null || visiblePathManifests === null}
        error={pathError}
        onRetry={() => setRetryKey((value) => value + 1)}
      />

    </div>
  );
}
