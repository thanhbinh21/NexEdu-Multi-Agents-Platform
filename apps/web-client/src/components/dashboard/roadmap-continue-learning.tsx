'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Compass,
  Network,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import type { RoadmapProgressHistory } from '@lms/types';
import { loadRoadmapHistory } from '@/components/roadmap/progress-client';
import { useAppSelector } from '@/lib/redux/hooks';
import { getRoadmapKindTheme } from '@/components/roadmap/roadmap-tech-theme';
import { Button } from '@/components/ui/button';

export function RoadmapContinueLearning() {
  const actor = useAppSelector(state => state.auth.user?.id);
  const authLoading = useAppSelector(state => state.auth.isLoading);
  const [history, setHistory] = useState<{ actor: string; data: RoadmapProgressHistory } | null>(null);
  const [failedActor, setFailedActor] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (authLoading || !actor) return;
    let active = true;
    void loadRoadmapHistory(actor)
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setFailedActor(null);
          setHistory({ actor, data: res.data });
        } else {
          setFailedActor(actor);
        }
      })
      .catch(() => {
        if (active) setFailedActor(actor);
      });
    return () => {
      active = false;
    };
  }, [actor, authLoading, retry]);

  const failed = Boolean(actor && failedActor === actor);
  const loading = authLoading || Boolean(actor && history?.actor !== actor && !failed);
  const entries = !authLoading && actor && history?.actor === actor ? history.data.entries : [];

  return (
    <section aria-labelledby="roadmap-continue-learning-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Compass className="size-4" aria-hidden="true" />
            </span>
            <h2 id="roadmap-continue-learning-title" className="text-xl font-bold tracking-tight text-foreground">
              Tiếp tục học lộ trình Roadmap
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Lộ trình công nghệ theo chuẩn sơ đồ cây kiến thức, tự theo dõi tiến độ từng vị trí.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-xl font-semibold hover:border-primary/50">
          <Link href="/roadmaps" className="flex items-center gap-1.5">
            <Network className="size-3.5" aria-hidden="true" />
            Tất cả lộ trình
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="glass-panel h-40 animate-pulse rounded-2xl border-white/70 p-5" />
          ))}
        </div>
      ) : failed ? (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-5 text-sm text-muted-foreground flex items-center justify-between gap-4">
          <p>Chưa tải được tiến độ lộ trình của bạn. Bạn vẫn có thể xem danh sách các lộ trình công nghệ.</p>
          <Button variant="outline" size="sm" onClick={() => { setFailedActor(null); setRetry(value => value + 1); }}>Tải lại lịch sử</Button>
          <Button asChild variant="outline" size="sm" className="rounded-xl shrink-0">
            <Link href="/roadmaps">Mở danh sách lộ trình</Link>
          </Button>
        </div>
      ) : entries.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => {
            const theme = getRoadmapKindTheme(entry.slug, 'ROLE_BASED');
            const RoleIcon = theme.icon;
            const percent = entry.summary.percent;
            const targetItemId = entry.nextItemId ?? entry.cursorItemId;
            const params = new URLSearchParams();
            for (const [key, value] of Object.entries(entry.choices)) params.set('choice.' + key, value);
            const mapHref = `/roadmaps/${entry.slug}` + (params.size ? '?' + params.toString() : '');
            if (targetItemId) params.set('item', targetItemId);
            const continueHref = `/roadmaps/${entry.slug}` + (params.size ? '?' + params.toString() : '');
            if (entry.cursorItemId) params.set('item', entry.cursorItemId);
            const cursorHref = `/roadmaps/${entry.slug}?${params.toString()}`;

            return (
              <div
                key={entry.roadmapId}
                className="glass-panel group relative flex flex-col justify-between overflow-hidden rounded-2xl border-white/80 p-5 transition-all duration-normal hover:-translate-y-1 hover:shadow-glass"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${theme.badgeClass}`}
                    >
                      <RoleIcon className="size-3.5" aria-hidden="true" />
                      <span>Lộ trình đang học</span>
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      {percent === null ? (entry.summary.unresolvedRequiredChoices.length ? 'Chưa chọn hướng' : 'Chưa đặt mục tiêu') : `${percent}%`}
                    </span>
                  </div>

                  <div>
                    <h3 className="line-clamp-1 text-base font-bold text-foreground group-hover:text-primary transition-colors">
                      {entry.title}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {entry.summary.requiredCompleted}/{entry.summary.requiredTotal} kiến thức cốt lõi đã hoàn thành
                    </p>
                  </div>

                  {/* Progress bar */}
                  {percent !== null && <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-700"
                        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                      />
                    </div>
                  </div>}

                  {entry.nextItemId && (
                    <div className="rounded-lg bg-primary/5 p-2 text-xs text-primary font-medium flex items-center gap-1.5 truncate">
                      <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Bước tiếp theo: {entry.nextItemId}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 pt-2 border-t border-border/50">
                  <Button asChild size="sm" className="flex-1 rounded-xl font-bold shadow-xs">
                    <Link href={continueHref} className="flex items-center justify-center gap-1.5">
                      <PlayCircle className="size-4" aria-hidden="true" />
                      Tiếp tục học
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="rounded-xl font-semibold">
                    <Link href={mapHref}>
                      Sơ đồ
                    </Link>
                  </Button>
                </div>
                {entry.cursorItemId && entry.cursorItemId !== entry.nextItemId && (
                  <Link href={cursorHref} className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Quay lại vị trí đã lưu</Link>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty state: prompt learner to start a roadmap */
        <div className="glass-panel flex flex-col items-center justify-between gap-5 rounded-2xl border-white/80 p-6 text-center sm:flex-row sm:text-left md:p-8">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Khởi đầu hành trình
            </div>
            <h3 className="text-lg font-bold text-foreground">
              Bắt đầu với một lộ trình công nghệ chuẩn
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Khám phá sơ đồ cây tri thức phân cấp từ cơ bản đến chuyên sâu cho Backend, Frontend, DevOps và AI/ML. Tự lưu tiến độ học tập và ghi chú cá nhân.
            </p>
          </div>
          <Button asChild className="rounded-xl font-bold px-6 shadow-xs shrink-0">
            <Link href="/roadmaps" className="flex items-center gap-2">
              Khám phá lộ trình ngay
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}
