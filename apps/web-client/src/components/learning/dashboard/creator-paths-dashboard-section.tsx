'use client';

import { useEffect, useState } from 'react';
import { getMyEnrollmentsAction } from '@/app/actions/student';
import { getMyLearnerCreatorPathManifestsAction, type LearnerCreatorPathManifestDto, type MyCourseSummary } from '@/app/actions/learning';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { MyUnlockedCreatorPaths } from '@/components/learning/dashboard/my-unlocked-creator-paths';

export function CreatorPathsDashboardSection({ userId }: { userId: string }) {
  const [courses, setCourses] = useState<MyCourseSummary[]>([]);
  const [orders, setOrders] = useState<OrderDto[] | null>(null);
  const [manifests, setManifests] = useState<LearnerCreatorPathManifestDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setCourses([]);
    setOrders(null);
    setManifests(null);
    setLoading(true);
    setError(null);

    void Promise.all([
      getMyEnrollmentsAction(userId),
      getMyOrdersAction(userId),
      getMyLearnerCreatorPathManifestsAction(userId),
    ]).then(([enrollmentResult, orderResult, manifestResult]) => {
      if (!active) return;
      if (!enrollmentResult.success || !Array.isArray(enrollmentResult.data)
        || !manifestResult.success || !Array.isArray(manifestResult.data)) {
        setError('Không thể tải lộ trình đã mở khóa lúc này. Vui lòng thử lại.');
        return;
      }
      setCourses(enrollmentResult.data as MyCourseSummary[]);
      setOrders(orderResult.success && Array.isArray(orderResult.data) ? orderResult.data : []);
      setManifests(manifestResult.data);
    }).catch(() => {
      if (active) setError('Không thể tải lộ trình đã mở khóa lúc này. Vui lòng thử lại.');
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [retryKey, userId]);

  return (
    <MyUnlockedCreatorPaths
      orders={orders}
      manifests={manifests}
      courses={courses}
      loading={loading}
      error={error}
      onRetry={() => setRetryKey((value) => value + 1)}
    />
  );
}
