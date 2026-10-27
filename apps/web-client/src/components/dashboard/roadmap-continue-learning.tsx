'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, Network, PlayCircle } from 'lucide-react';
import type { RoadmapProgressView, RoadmapResumeEntry } from '@lms/types';
import { loadRoadmapHistory, loadRoadmapProgress } from '@/components/roadmap/learner/progress-client';
import { useAppSelector } from '@/lib/redux/hooks';
import { getRoadmapKindTheme } from '@/components/roadmap/reader/roadmap-tech-theme';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/empty-state';

type ProgressByRoadmap = Record<string, RoadmapProgressView | undefined>;

function recentEntries(entries: RoadmapResumeEntry[]) {
  return [...entries].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 3);
}

function roadmapHref(entry: RoadmapResumeEntry, itemId: string | null) {
  const params = new URLSearchParams();
  if (itemId) params.set('item', itemId);
  for (const [key, value] of Object.entries(entry.choices)) params.set(`choice.${key}`, value);
  return `/roadmaps/${entry.slug}${params.size ? `?${params.toString()}` : ''}`;
}

export function RoadmapContinueLearning() {
  const actor = useAppSelector(state => state.auth.user?.id);
  const authLoading = useAppSelector(state => state.auth.isLoading);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    actor: string;
    attempt: number;
    entries: RoadmapResumeEntry[];
    progressByRoadmap: ProgressByRoadmap;
    failed: boolean;
  } | null>(null);

  useEffect(() => {
    if (authLoading || !actor) return;
    const requestedActor = actor;
    let active = true;
    async function load() {
      try {
        const history = await loadRoadmapHistory(requestedActor);
        if (!history.success || !history.data) throw new Error('Roadmap history unavailable');
        const entries = recentEntries(history.data.entries);
        const progress = await Promise.all(entries.map(async entry => {
          try {
            const response = await loadRoadmapProgress(entry.roadmapId, requestedActor);
            return [entry.roadmapId, response.success && response.data?.roadmapId === entry.roadmapId ? response.data : undefined] as const;
          } catch {
            return [entry.roadmapId, undefined] as const;
          }
        }));
        if (active) setResult({ actor: requestedActor, attempt, entries: history.data.entries, progressByRoadmap: Object.fromEntries(progress), failed: false });
      } catch {
        if (active) setResult({ actor: requestedActor, attempt, entries: [], progressByRoadmap: {}, failed: true });
      }
    }
    void load();
    return () => { active = false; };
  }, [actor, authLoading, attempt]);

  const scopedResult = result?.actor === actor ? result : null;
  const loading = authLoading || Boolean(actor && scopedResult?.attempt !== attempt);

  return <RoadmapContinueLearningContent
    entries={scopedResult?.entries ?? []}
    progressByRoadmap={scopedResult?.progressByRoadmap ?? {}}
    loading={loading}
    failed={scopedResult?.failed ?? false}
    onRetry={() => setAttempt(value => value + 1)}
  />;
}

export function RoadmapContinueLearningContent({
  entries,
  progressByRoadmap,
  loading = false,
  failed = false,
  onRetry,
}: {
  entries: RoadmapResumeEntry[];
  progressByRoadmap: ProgressByRoadmap;
  loading?: boolean;
  failed?: boolean;
  onRetry?: () => void;
}) {
  const visibleEntries = recentEntries(entries);

  return (
    <section aria-labelledby="roadmap-continue-learning-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="roadmap-continue-learning-title" className="text-xl font-bold tracking-tight text-foreground">
            Tiếp tục học lộ trình Roadmap
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Trạng thái học lấy từ tiến độ đã lưu của bạn.</p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-xl font-semibold">
          <Link href="/dashboard/roadmaps" className="flex items-center gap-1.5">
            <Network className="size-4" aria-hidden="true" />
            Khám phá lộ trình
          </Link>
        </Button>
      </div>

      {loading ? (
        <div role="status" aria-label="Đang tải tiến độ roadmap" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <span className="sr-only">Đang tải tiến độ roadmap…</span>
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-40 motion-reduce:animate-none" />)}
        </div>
      ) : failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-5">
          <p role="alert" className="max-w-2xl text-sm text-foreground/80">Chưa tải được lịch sử lộ trình. Lịch sử của bạn vẫn được giữ; hãy thử tải lại.</p>
          <Button variant="outline" size="sm" className="min-h-11" onClick={onRetry}>Tải lại lịch sử</Button>
        </div>
      ) : visibleEntries.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleEntries.map(entry => <RoadmapContinueCard key={entry.roadmapId} entry={entry} progress={progressByRoadmap[entry.roadmapId]} onRetry={onRetry} />)}
        </ul>
      ) : (
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-white/80 bg-white/55 p-6 sm:flex-row sm:items-center">
          <div className="flex max-w-2xl items-start gap-3">
            <Compass className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h3 className="font-semibold text-foreground">Bắt đầu với một lộ trình công nghệ</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Chọn chủ đề phù hợp, lưu vị trí học và quay lại bất cứ lúc nào.</p>
            </div>
          </div>
          <Button asChild className="shrink-0 rounded-xl font-semibold">
            <Link href="/roadmaps">Khám phá roadmap<ArrowRight className="size-4" aria-hidden="true" /></Link>
          </Button>
        </div>
      )}
    </section>
  );
}

function RoadmapContinueCard({ entry, progress, onRetry }: { entry: RoadmapResumeEntry; progress?: RoadmapProgressView; onRetry?: () => void }) {
  const Icon = getRoadmapKindTheme(entry.slug, 'ROLE_BASED').icon;
  const summary = entry.summary;
  const started = Boolean(progress && Object.values(progress.statuses).some(status => status === 'LEARNING' || status === 'REVIEWED' || status === 'COMPLETED'));
  const target = started ? entry.nextItemId ?? entry.cursorItemId : entry.cursorItemId;
  const href = roadmapHref(entry, target);
  const label = !progress ? 'Tiến độ chưa tải được' : started ? summary.percent === 100 ? 'Cốt lõi hoàn thành' : 'Đang học' : 'Đã xem gần đây';
  const action = !progress || !started ? 'Xem lộ trình' : summary.percent === 100 ? 'Xem lộ trình' : 'Tiếp tục học';

  return <li className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/80 bg-white/55 p-5 backdrop-blur-sm">
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-semibold leading-5 text-foreground">{entry.title}</h3>
        <p className="mt-1 text-xs text-muted-foreground"><time dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</time></p>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${started ? 'bg-primary/10 text-primary' : 'bg-secondary text-secondary-foreground'}`}>{label}</span>
      {started && summary.percent !== null && <span className="text-sm font-semibold tabular-nums text-primary">{summary.percent}%</span>}
    </div>

    {started ? <div className="space-y-1.5">
      <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
        <span>{summary.requiredCompleted}/{summary.requiredTotal} chủ đề cốt lõi đã hoàn thành</span>
        {summary.unresolvedRequiredChoices.length > 0 && <span>Chưa chọn đủ nhánh</span>}
      </div>
      {summary.percent !== null && <div role="progressbar" aria-label={`Tiến độ cốt lõi ${entry.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.percent} className="h-2 overflow-hidden rounded-full bg-primary/10">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, summary.percent))}%` }} />
      </div>}
    </div> : <p className="text-xs leading-relaxed text-muted-foreground">
      {!progress ? 'Không thể xác nhận trạng thái học lúc này.' : 'Bạn đã mở lộ trình nhưng chưa lưu trạng thái học.'}
    </p>}

    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
      {!progress && onRetry ? <Button variant="ghost" size="sm" className="min-h-11" onClick={onRetry}>Tải lại tiến độ</Button> : <span />}
      <Button asChild size="sm" variant={started ? 'default' : 'outline'} className="min-h-11">
        <Link href={href} aria-label={`${action}: ${entry.title}`}>
          {started && <PlayCircle className="size-4" aria-hidden="true" />}{action}<ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Button>
    </div>
    {started && entry.cursorItemId && entry.cursorItemId !== target && <Link href={roadmapHref(entry, entry.cursorItemId)} className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Quay lại vị trí đã lưu</Link>}
  </li>;
}
