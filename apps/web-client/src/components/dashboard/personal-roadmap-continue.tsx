'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PersonalRoadmapListResult, PersonalRoadmapView } from '@lms/types';
import { personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import { useAppSelector } from '@/lib/redux/hooks';

export function PersonalRoadmapContinue() {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  return <PersonalRoadmapContinueForActor key={actorId ?? 'signed-out'} actorId={actorId} />;
}

function PersonalRoadmapContinueForActor({ actorId }: { actorId: string | null }) {
  const requestId = useRef(0);
  const [revision, setRevision] = useState(0);
  const [plans, setPlans] = useState<PersonalRoadmapView[]>([]);
  const [loadedActorId, setLoadedActorId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [partialFailure, setPartialFailure] = useState(false);

  const refresh = useCallback(async (isActive: () => boolean = () => true) => {
    const requestedActorId = actorId;
    const currentRequestId = ++requestId.current;
    const isCurrent = () => isActive() && requestId.current === currentRequestId;

    if (!requestedActorId) {
      if (!isCurrent()) return;
      setPlans([]);
      setLoadedActorId(null);
      setFailed(false);
      setPartialFailure(false);
      return;
    }

    try {
      const list = await personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=10', undefined, requestedActorId);
      if (!isCurrent()) return;
      if (!list.success || !list.data) {
        setPlans([]);
        setLoadedActorId(requestedActorId);
        setFailed(true);
        setPartialFailure(false);
        return;
      }

      const details = await Promise.all(list.data.entries.slice(0, 5).map(async (entry) => {
        try {
          const result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(entry.id)}`, undefined, requestedActorId);
          return { plan: result.success && result.data ? result.data : null, failed: !result.success || !result.data };
        } catch {
          return { plan: null, failed: true };
        }
      }));
      if (!isCurrent()) return;

      setPlans(details.flatMap((result) => result.plan ? [result.plan] : []));
      setLoadedActorId(requestedActorId);
      setFailed(false);
      setPartialFailure(details.some((result) => result.failed));
    } catch {
      if (!isCurrent()) return;
      setPlans([]);
      setLoadedActorId(requestedActorId);
      setFailed(true);
      setPartialFailure(false);
    }
  }, [actorId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => { if (active) void refresh(() => active); }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [refresh, revision]);

  const actorLoaded = actorId !== null && loadedActorId === actorId;
  const visiblePlans = actorLoaded ? plans : [];
  const loading = actorId !== null && !actorLoaded;

  return <PersonalRoadmapContinueContent
    plans={visiblePlans}
    loading={loading}
    failed={actorLoaded && failed}
    partialFailure={actorLoaded && partialFailure}
    onRetry={() => setRevision((value) => value + 1)}
  />;
}

export function PersonalRoadmapContinueContent({
  plans,
  loading = false,
  failed = false,
  partialFailure = false,
  onRetry,
}: {
  plans: PersonalRoadmapView[];
  loading?: boolean;
  failed?: boolean;
  partialFailure?: boolean;
  onRetry?: () => void;
}) {
  const visiblePlans = plans.slice(0, 2);

  return <section className="space-y-4" aria-labelledby="personal-roadmap-continue-title">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id="personal-roadmap-continue-title" className="text-xl font-bold tracking-tight text-foreground">Lộ trình cá nhân</h2>
        <p className="mt-1 text-sm text-muted-foreground">Tiếp tục học hoặc mở lộ trình để chọn nhánh và chủ đề.</p>
      </div>
      <Button asChild variant="outline" size="sm" className="min-h-11">
        <Link prefetch={false} href="/dashboard/my-roadmaps">Quản lý lộ trình của tôi</Link>
      </Button>
    </div>

    {loading && visiblePlans.length === 0 ? <div role="status" aria-label="Đang tải lộ trình cá nhân" className="grid gap-3 sm:grid-cols-2">
      <span className="sr-only">Đang tải lộ trình cá nhân…</span>
      {[0, 1].map((index) => <div key={index} className="h-24 animate-pulse rounded-2xl border border-border bg-card/70" />)}
    </div> : failed ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      <p role="alert" className="text-foreground">Chưa tải được lộ trình cá nhân. Bản lưu của bạn vẫn được giữ.</p>
      <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={onRetry}>Tải lại</Button>
    </div> : <>
      {partialFailure && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-4 text-sm text-amber-950">
        <p role="status">Một số lộ trình chưa tải được. Các lộ trình đã tải vẫn hiển thị.</p>
        <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={onRetry}>Tải lại</Button>
      </div>}
      {partialFailure && visiblePlans.length === 0 ? <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        Chưa thể xác nhận các lộ trình đã lưu. Mở <Link prefetch={false} href="/dashboard/my-roadmaps" className="font-semibold text-primary underline underline-offset-4">Lộ trình của tôi</Link> để kiểm tra danh sách đầy đủ.
      </p> : visiblePlans.length > 0 ? <ul className="grid gap-3 sm:grid-cols-2">{visiblePlans.map((plan) => {
        const placementId = personalRoadmapNextPlacement(plan.document, plan.progress, plan.resolutions);
        const href = placementId
          ? `/my-roadmaps/${encodeURIComponent(plan.id)}/items/${encodeURIComponent(placementId)}`
          : `/my-roadmaps/${encodeURIComponent(plan.id)}`;
        const progressLabel = plan.summary.percent !== null
          ? `${plan.summary.percent}% phần bắt buộc theo tự báo cáo`
          : plan.summary.unresolvedRequiredChoices.length > 0
            ? 'Chọn nhánh học để xem tiến độ.'
            : 'Chưa đủ dữ liệu để tính tiến độ.';
        const complete = plan.summary.percent === 100;
        const actionLabel = placementId ? 'Tiếp tục học' : complete ? 'Xem lộ trình' : 'Chọn nhánh hoặc chủ đề';

        return <li key={plan.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 p-4">
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-foreground">{plan.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{progressLabel}</p>
          </div>
          <Button asChild size="sm" className="min-h-11 shrink-0">
            <Link prefetch={false} href={href}>{actionLabel}</Link>
          </Button>
        </li>;
      })}</ul> : <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        Chưa có lộ trình cá nhân đang học. <Link prefetch={false} href="/my-roadmaps/new" className="font-semibold text-primary underline underline-offset-4">Tạo lộ trình</Link>
      </p>}
    </>}
  </section>;
}
