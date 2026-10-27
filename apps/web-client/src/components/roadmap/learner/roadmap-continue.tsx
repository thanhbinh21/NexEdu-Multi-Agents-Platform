'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock3, Compass } from 'lucide-react';
import type { RoadmapProgressView, RoadmapResumeEntry } from '@lms/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/empty-state';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { loadRoadmapHistory, loadRoadmapProgress } from './progress-client';
import { getRoadmapKindTheme } from '../reader/roadmap-tech-theme';

type ProgressByRoadmap = Record<string, RoadmapProgressView | undefined>;

function recentEntries(entries: RoadmapResumeEntry[]) {
  return [...entries].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 2);
}

function roadmapHref(entry: RoadmapResumeEntry, itemId: string | null) {
  const params = new URLSearchParams();
  if (itemId) params.set('item', itemId);
  for (const [key, value] of Object.entries(entry.choices)) params.set('choice.' + key, value);
  return `/roadmaps/${entry.slug}${params.size ? '?' + params.toString() : ''}`;
}

export function RoadmapContinue() {
  const user = useAppSelector(state => state.auth.user);
  const loading = useAppSelector(state => state.auth.isLoading);
  const hydrated = useHydrated();
  if (!hydrated || loading || !user || !['LEARNER', 'STUDENT'].includes(user.role)) return null;
  // Remount on account changes so history and errors cannot cross accounts.
  return <RoadmapContinueForActor key={user.id} actor={user.id} />;
}

function RoadmapContinueForActor({ actor }: { actor: string }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number; entries: RoadmapResumeEntry[]; progressByRoadmap: ProgressByRoadmap; failed: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const history = await loadRoadmapHistory(actor);
        if (!history.success || !history.data) throw new Error('History unavailable');
        // History omits LEARNING/REVIEWED states. Read only the visible roadmaps,
        // in parallel, before deciding whether a roadmap has been started.
        const progress = await Promise.all(recentEntries(history.data.entries).map(async entry => {
          try {
            const response = await loadRoadmapProgress(entry.roadmapId, actor);
            return [entry.roadmapId, response.success && response.data?.roadmapId === entry.roadmapId ? response.data : undefined] as const;
          } catch {
            return [entry.roadmapId, undefined] as const;
          }
        }));
        if (active) setResult({ attempt, entries: history.data.entries, progressByRoadmap: Object.fromEntries(progress), failed: false });
      } catch {
        if (active) setResult({ attempt, entries: [], progressByRoadmap: {}, failed: true });
      }
    }
    void load();
    return () => { active = false; };
  }, [actor, attempt]);

  return <RoadmapContinueContent
    entries={result?.entries ?? []}
    progressByRoadmap={result?.progressByRoadmap ?? {}}
    loading={result?.attempt !== attempt}
    failed={result?.failed}
    onRetry={() => setAttempt(value => value + 1)}
  />;
}

export function RoadmapContinueContent({ entries, progressByRoadmap, loading = false, failed = false, onRetry }: {
  entries: RoadmapResumeEntry[];
  progressByRoadmap: ProgressByRoadmap;
  loading?: boolean;
  failed?: boolean;
  onRetry?: () => void;
}) {
  return (
    <section id="roadmap-continue" aria-labelledby="roadmap-continue-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="roadmap-continue-title" className="text-base font-semibold text-foreground sm:text-lg">Lộ trình gần đây của bạn</h2>
        {entries.length > 2 && !loading && !failed && <Button asChild variant="ghost" size="sm" className="min-h-11 shrink-0">
          <Link href="/dashboard">Xem tất cả<ArrowRight aria-hidden="true" /></Link>
        </Button>}
      </div>

      {loading ? <div role="status" aria-label="Đang tải lộ trình gần đây" className="grid gap-3 md:grid-cols-2">
        <span className="sr-only">Đang tải lộ trình gần đây…</span>
        <Skeleton className="h-40 motion-reduce:animate-none" />
        <Skeleton className="hidden h-40 motion-reduce:animate-none md:block" />
      </div> : failed ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 p-4">
        <p role="status" className="text-sm text-foreground/75">Chưa tải được lịch sử. Bạn vẫn có thể khám phá lộ trình.</p>
        <Button variant="outline" size="sm" className="min-h-11" onClick={onRetry}>Tải lại lịch sử</Button>
      </div> : entries.length ? <ul className="grid gap-3 md:grid-cols-2">
        {recentEntries(entries).map(entry => <RoadmapContinueCard key={entry.roadmapId} entry={entry} progress={progressByRoadmap[entry.roadmapId]} onRetry={onRetry} />)}
      </ul> : <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 p-4">
        <div className="flex items-center gap-3">
          <Compass className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-sm text-foreground/75">Chưa có lộ trình gần đây. Chọn một lộ trình để khám phá.</p>
        </div>
        <Button asChild variant="outline" size="sm" className="min-h-11"><Link href="/roadmaps">Khám phá lộ trình<ArrowRight aria-hidden="true" /></Link></Button>
      </div>}
    </section>
  );
}

function RoadmapContinueCard({ entry, progress, onRetry }: { entry: RoadmapResumeEntry; progress?: RoadmapProgressView; onRetry?: () => void }) {
  const Icon = getRoadmapKindTheme(entry.slug, 'SKILL_BASED').icon;
  const summary = entry.summary;
  const completedCount = summary.requiredCompleted + summary.recommendedCompleted + summary.optionalCompleted;
  const started = completedCount > 0 || Boolean(progress && Object.values(progress.statuses).some(status => status === 'LEARNING' || status === 'REVIEWED' || status === 'COMPLETED'));
  const known = started || Boolean(progress);
  const coreComplete = started && summary.percent === 100;
  const label = !known ? 'Tiến độ chưa tải được' : coreComplete ? 'Cốt lõi hoàn thành' : started ? 'Đang học' : 'Đã xem gần đây';
  const target = started ? entry.nextItemId ?? entry.cursorItemId : entry.cursorItemId;
  const action = !started ? 'Xem lại' : coreComplete ? 'Xem lộ trình' : 'Tiếp tục học';

  return <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-white/90 bg-card/80 p-4 backdrop-blur-md transition-colors hover:bg-card/95 motion-reduce:transition-none">
    <div className="flex items-start gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-6" aria-hidden="true" /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="text-sm font-semibold leading-5 text-foreground"><Link href={roadmapHref(entry, target)} className="rounded-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{entry.title}</Link></h3>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={started ? 'default' : 'secondary'}>{label}</Badge>
          <time className="text-xs text-foreground/70" dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</time>
        </div>
      </div>
    </div>

    {started ? <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-foreground/75">
        <span>{summary.requiredCompleted}/{summary.requiredTotal} chủ đề cốt lõi đã hoàn thành</span>
        {summary.percent !== null && <span className="font-semibold tabular-nums text-primary">{summary.percent}%</span>}
      </div>
      {summary.percent !== null && <div role="progressbar" aria-label={`Tiến độ cốt lõi ${entry.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.percent} className="h-1.5 overflow-hidden rounded-full bg-primary/10">
        <div className="h-full rounded-full bg-primary" style={{ width: `${summary.percent}%` }} />
      </div>}
      {summary.unresolvedRequiredChoices.length > 0 && <p className="text-xs text-foreground/75">Chưa chọn đủ nhánh · Chưa tính tổng tiến độ</p>}
    </div> : known ? <p className="text-xs text-foreground/75">Bạn chưa lưu trạng thái học cho lộ trình này.</p> : <p className="text-xs text-foreground/75">Xem lại lộ trình; tiến độ hiện chưa khả dụng.</p>}

    <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
      {started && entry.cursorItemId && entry.cursorItemId !== target ? <Link href={roadmapHref(entry, entry.cursorItemId)} aria-label={`Vị trí đã lưu trong ${entry.title}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs text-foreground/75 underline underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Clock3 className="size-3.5" aria-hidden="true" />Vị trí đã lưu</Link> : !known && onRetry ? <Button variant="ghost" size="sm" className="min-h-11" onClick={onRetry}>Tải lại tiến độ</Button> : <span />}
      <Button asChild variant={started ? 'default' : 'outline'} size="sm" className="min-h-11"><Link href={roadmapHref(entry, target)} aria-label={`${action}: ${entry.title}`}>{action}<ArrowRight aria-hidden="true" /></Link></Button>
    </div>
  </li>;
}
