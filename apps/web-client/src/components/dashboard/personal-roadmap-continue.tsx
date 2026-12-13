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

  return <section className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]" aria-labelledby="personal-roadmap-continue-title">
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
      <div>
        <h2 id="personal-roadmap-continue-title" className="text-sm font-semibold text-slate-900">Lộ trình của tôi</h2>
        <p className="mt-0.5 text-xs text-slate-500">Mở lại lộ trình cá nhân để đọc tiếp.</p>
      </div>
      <Button asChild variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-xs">
        <Link prefetch={false} href="/my-roadmaps">Quản lý</Link>
      </Button>
    </div>

    {loading && visiblePlans.length === 0 ? <div role="status" aria-label="Đang tải lộ trình cá nhân" className="space-y-2.5">
      <span className="sr-only">Đang tải lộ trình cá nhân…</span>
      {[0, 1].map((index) => <div key={index} className="h-16 animate-pulse rounded-xl bg-slate-100" />)}
    </div> : failed ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 text-xs">
      <p role="alert" className="text-slate-800">Chưa tải được lộ trình cá nhân. Bản lưu của bạn vẫn được giữ.</p>
      <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onRetry}>Tải lại</Button>
    </div> : <>
      {partialFailure && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
        <p role="status">Một số lộ trình chưa tải được. Các lộ trình đã tải vẫn hiển thị.</p>
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onRetry}>Tải lại</Button>
      </div>}
      {partialFailure && visiblePlans.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-3.5 text-xs text-slate-600">
        Chưa thể xác nhận các lộ trình đã lưu. Mở <Link prefetch={false} href="/my-roadmaps" className="font-semibold text-primary underline underline-offset-4">Lộ trình của tôi</Link> để kiểm tra danh sách đầy đủ.
      </p> : visiblePlans.length > 0 ? <ul className="divide-y divide-slate-100">{visiblePlans.map((plan) => {
        const placementId = plan.progress.cursorPlacementId || personalRoadmapNextPlacement(plan.document, plan.progress, plan.resolutions);
        const href = placementId
          ? `/my-roadmaps/${encodeURIComponent(plan.id)}/items/${encodeURIComponent(placementId)}`
          : `/my-roadmaps/${encodeURIComponent(plan.id)}`;
        const topicCount = plan.document.placements.length;
        const actionLabel = placementId ? 'Tiếp tục đọc' : 'Mở lộ trình';

        return <li key={plan.id} className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">{plan.title}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{topicCount} chủ đề trong lộ trình</p>
          </div>
          <Button asChild size="sm" className="h-8 shrink-0 rounded-lg px-3 text-xs">
            <Link prefetch={false} href={href}>{actionLabel}</Link>
          </Button>
        </li>;
      })}</ul> : <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-xs text-slate-600">
        Chưa có lộ trình cá nhân đang lưu. <Link prefetch={false} href="/my-roadmaps/new" className="font-semibold text-primary underline underline-offset-4">Tạo lộ trình</Link>
      </p>}
    </>}
  </section>;
}
