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
    <section aria-labelledby="roadmap-continue-learning-title" className="space-y-3.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="roadmap-continue-learning-title" className="text-lg font-semibold tracking-tight text-slate-900">
            Đọc tiếp từ vị trí gần nhất
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">Quay lại lộ trình bạn đang xem bất cứ lúc nào.</p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-xl">
          <Link href="/roadmaps" className="flex items-center gap-1.5">
            <Network className="size-4" aria-hidden="true" />
            Khám phá lộ trình
          </Link>
        </Button>
      </div>

      {loading ? (
        <div role="status" aria-label="Đang tải tiến độ roadmap" className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          <span className="sr-only">Đang tải tiến độ roadmap…</span>
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-44 motion-reduce:animate-none" />)}
        </div>
      ) : failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/50 p-5">
          <p role="alert" className="max-w-2xl text-sm text-slate-800">Chưa tải được lịch sử lộ trình. Lịch sử của bạn vẫn được giữ; hãy thử tải lại.</p>
          <Button variant="outline" size="sm" className="min-h-10" onClick={onRetry}>Tải lại lịch sử</Button>
        </div>
      ) : visibleEntries.length > 0 ? (
        <ul className={visibleEntries.length === 1 ? 'grid grid-cols-1 gap-4' : 'grid gap-4 sm:grid-cols-2 2xl:grid-cols-3'}>
          {visibleEntries.map(entry => <RoadmapContinueCard key={entry.roadmapId} entry={entry} progress={progressByRoadmap[entry.roadmapId]} onRetry={onRetry} single={visibleEntries.length === 1} />)}
        </ul>
      ) : (
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-slate-200/85 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center">
          <div className="flex max-w-2xl items-start gap-3">
            <Compass className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h3 className="font-semibold text-slate-900">Bắt đầu với một lộ trình công nghệ</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">Chọn chủ đề phù hợp, lưu vị trí học và quay lại bất cứ lúc nào.</p>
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

function roadmapProgressMetrics(entry: RoadmapResumeEntry) {
  const totalItems = entry.summary.requiredTotal + entry.summary.recommendedTotal + entry.summary.optionalTotal;
  const completedItems = entry.summary.requiredCompleted + entry.summary.recommendedCompleted + entry.summary.optionalCompleted;
  const percent = entry.summary.percent ?? (totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0);
  return { totalItems, completedItems, percent };
}

function RoadmapContinueCard({ entry, progress, onRetry, single = false }: { entry: RoadmapResumeEntry; progress?: RoadmapProgressView; onRetry?: () => void; single?: boolean }) {
  const Icon = getRoadmapKindTheme(entry.slug, 'ROLE_BASED').icon;
  const hasSavedItem = Boolean(entry.cursorItemId || entry.nextItemId);
  const target = entry.cursorItemId ?? entry.nextItemId;
  const href = roadmapHref(entry, target);
  const label = !progress ? 'Chưa tải được trạng thái' : hasSavedItem ? 'Vị trí đọc gần nhất' : 'Đã xem gần đây';
  const action = hasSavedItem ? 'Tiếp tục đọc' : 'Xem lộ trình';
  const metrics = roadmapProgressMetrics(entry);

  if (single) {
    return (
      <li className="surface-card-interactive flex min-w-0 flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary"><Icon className="size-5" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold leading-5 text-slate-900">{entry.title}</h3>
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${hasSavedItem ? 'bg-primary/[0.08] text-primary' : 'bg-slate-100 text-slate-700'}`}>{label}</span>
            </div>
            {metrics.totalItems > 0 && (
              <div className="flex max-w-md items-center gap-2.5">
                <div
                  role="progressbar"
                  aria-label={`Tiến độ ${entry.title}`}
                  aria-valuenow={metrics.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80"
                >
                  <div
                    className={`h-full rounded-full ${metrics.percent >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                    style={{ width: `${metrics.percent}%` }}
                  />
                </div>
                <span className="shrink-0 text-xs font-medium text-slate-600 tabular-nums">
                  {metrics.completedItems}/{metrics.totalItems} chủ đề · {metrics.percent}%
                </span>
              </div>
            )}
            <p className="text-xs leading-relaxed text-slate-600">
              Cập nhật <time dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</time>
              {' · '}
              {!progress
                ? 'Không thể xác nhận vị trí đọc lúc này.'
                : hasSavedItem
                  ? 'Đã ghi nhớ chủ đề bạn đang xem để quay lại nhanh.'
                  : 'Mở lộ trình để chọn bất kỳ chủ đề nào theo nhu cầu.'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!progress && onRetry ? <Button variant="ghost" size="sm" className="min-h-9" onClick={onRetry}>Tải lại</Button> : null}
          <Button asChild size="sm" variant={hasSavedItem ? 'default' : 'outline'} className="min-h-9 rounded-xl px-4">
            <Link href={href} aria-label={`${action}: ${entry.title}`}>
              {hasSavedItem && <PlayCircle className="size-4" aria-hidden="true" />}{action}<ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </li>
    );
  }

  return <li className="surface-card-interactive flex min-w-0 flex-col gap-3.5 rounded-2xl p-5">
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary"><Icon className="size-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-semibold leading-5 text-slate-900">{entry.title}</h3>
        <p className="mt-1 text-xs text-slate-500">Cập nhật <time dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</time></p>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={`rounded-md px-2.5 py-0.5 text-xs font-medium ${hasSavedItem ? 'bg-primary/[0.08] text-primary' : 'bg-slate-100 text-slate-700'}`}>{label}</span>
    </div>

    {metrics.totalItems > 0 && (
      <div className="flex items-center gap-2.5">
        <div
          role="progressbar"
          aria-label={`Tiến độ ${entry.title}`}
          aria-valuenow={metrics.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80"
        >
          <div
            className={`h-full rounded-full ${metrics.percent >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
            style={{ width: `${metrics.percent}%` }}
          />
        </div>
        <span className="shrink-0 text-xs font-medium text-slate-600 tabular-nums">
          {metrics.completedItems}/{metrics.totalItems} · {metrics.percent}%
        </span>
      </div>
    )}

    <p className="text-xs leading-relaxed text-slate-600">
      {!progress
        ? 'Không thể xác nhận vị trí đọc lúc này.'
        : hasSavedItem
          ? 'Đã ghi nhớ chủ đề bạn đang xem để quay lại nhanh.'
          : 'Mở lộ trình để chọn bất kỳ chủ đề nào theo nhu cầu.'}
    </p>

    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
      {!progress && onRetry ? <Button variant="ghost" size="sm" className="min-h-9" onClick={onRetry}>Tải lại</Button> : <span />}
      <Button asChild size="sm" variant={hasSavedItem ? 'default' : 'outline'} className="min-h-9 rounded-xl">
        <Link href={href} aria-label={`${action}: ${entry.title}`}>
          {hasSavedItem && <PlayCircle className="size-4" aria-hidden="true" />}{action}<ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  </li>;
}
