'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { PersonalRoadmapListResult, PersonalRoadmapView } from '@lms/types';
import { personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import { useAppSelector } from '@/lib/redux/hooks';

export function PersonalRoadmapContinue() {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  const [plans, setPlans] = useState<PersonalRoadmapView[]>([]);
  const [failed, setFailed] = useState(false);
  const [loadedActorId, setLoadedActorId] = useState<string | null>(null);
  const refresh = useCallback(async (isActive: () => boolean = () => true) => {
    if (!actorId) { setPlans([]); setFailed(false); setLoadedActorId(null); return; }
    const list = await personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=10', undefined, actorId);
    if (!isActive()) return;
    if (!list.success || !list.data) { setPlans([]); setFailed(true); setLoadedActorId(actorId); return; }
    const details = await Promise.all(list.data.entries.slice(0, 5).map((entry) => personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${entry.id}`, undefined, actorId)));
    if (!isActive()) return;
    setPlans(details.flatMap((result) => result.success && result.data ? [result.data] : []));
    setFailed(details.some((result) => !result.success));
    setLoadedActorId(actorId);
  }, [actorId]);
  useEffect(() => { let active = true; const timer = window.setTimeout(() => { if (active) void refresh(() => active); }, 0); return () => { active = false; window.clearTimeout(timer); }; }, [refresh]);
  const visiblePlans = loadedActorId === actorId ? plans : [];
  const visibleFailure = loadedActorId === actorId && failed;
  const resumable = visiblePlans.map((plan) => ({ plan, placementId: personalRoadmapNextPlacement(plan.document, plan.progress, plan.resolutions) })).filter((entry) => entry.placementId);

  return <section className="space-y-4" aria-labelledby="personal-roadmap-continue-title">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="personal-roadmap-continue-title" className="text-xl font-bold tracking-tight text-foreground">Lộ trình cá nhân</h2><p className="mt-1 text-xs text-muted-foreground">Tiếp tục theo thứ tự và nhịp học bạn đã chọn.</p></div><Button asChild variant="outline" size="sm"><Link prefetch={false} href="/my-roadmaps">Quản lý lộ trình của tôi</Link></Button></div>
    {visibleFailure ? <p role="status" className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Chưa tải được lộ trình cá nhân. Bản lưu của bạn vẫn được giữ.</p> : resumable.length > 0 ? <ul className="grid gap-3 sm:grid-cols-2">{resumable.slice(0, 3).map(({ plan, placementId }) => <li key={plan.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 p-4"><div><h3 className="font-semibold">{plan.title}</h3><p className="text-sm text-muted-foreground">{plan.summary.percent === null ? 'Chọn tuyến học hoặc thêm mục.' : `${plan.summary.percent}% phần bắt buộc theo tự báo cáo`}</p></div><Button asChild size="sm"><Link prefetch={false} href={`/my-roadmaps/${plan.id}/items/${encodeURIComponent(placementId!)}`}>Tiếp tục</Link></Button></li>)}</ul> : <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Chưa có lộ trình cá nhân đang học. <Link prefetch={false} href="/my-roadmaps/new" className="font-semibold text-primary underline">Tạo lộ trình</Link></p>}
  </section>;
}
