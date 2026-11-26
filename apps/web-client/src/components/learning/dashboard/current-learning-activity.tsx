'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  LearnerActivityEventDto,
  PersonalRoadmapListResult,
  RoadmapProgressHistory,
  RoadmapResumeEntry,
} from '@lms/types';
import { Activity, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Play, RefreshCw, Route } from 'lucide-react';
import {
  getLearnerActivityAction,
  getMyLearnerCreatorPathManifestsAction,
  type LearnerCreatorPathManifestDto,
} from '@/app/actions/learning';
import { loadRoadmapHistory } from '@/components/roadmap/learner/progress-client';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { SoftSelect } from '@/components/ui/soft-select';
import { LegacyLearningActivity } from './learning-activity';

type ActivityFilter = 'all' | 'roadmaps' | 'creator';
type ActivityRange = 7 | 30 | 90;
type ActivityRow = LearnerActivityEventDto;

type Snapshot = {
  requestKey: string;
  loadedAt: number;
  activity: Awaited<ReturnType<typeof getLearnerActivityAction>>['data'] | null;
  roadmaps: RoadmapProgressHistory | null;
  personal: PersonalRoadmapListResult | null;
  creatorPaths: LearnerCreatorPathManifestDto[] | null;
};

const PAGE_SIZE = 10;

export function LearningActivity({ userId }: { userId: string }) {
  return <ActivityForActor key={userId} userId={userId} />;
}

function toRoadmapEvent(entry: RoadmapResumeEntry): ActivityRow {
  const query = new URLSearchParams();
  if (entry.cursorItemId) query.set('item', entry.cursorItemId);
  for (const [key, value] of Object.entries(entry.choices)) query.set(`choice.${key}`, value);

  return {
    id: `roadmap:${entry.roadmapId}`,
    type: 'ROADMAP_CHECKPOINT',
    category: 'ROADMAP',
    occurredAt: entry.updatedAt,
    label: 'Vị trí học đã lưu',
    title: entry.title,
    detail: `${entry.summary.requiredCompleted}/${entry.summary.requiredTotal} mục cốt lõi đã tự ghi nhận${entry.summary.percent === null ? ' · Chưa chọn đủ nhánh' : ''}`,
    href: `/roadmaps/${encodeURIComponent(entry.slug)}${query.size ? `?${query.toString()}` : ''}`,
  };
}

function ActivityForActor({ userId }: { userId: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [days, setDays] = useState<ActivityRange>(30);
  const [page, setPage] = useState(1);
  const requestKey = `${userId}|${filter}|${days}|${page}|${attempt}`;

  useEffect(() => {
    let active = true;
    void (async () => {
      const category = filter === 'creator' ? 'CREATOR' : 'ALL';
      const results = await Promise.allSettled([
        getLearnerActivityAction(days, Math.min(page * PAGE_SIZE, 1000), category, userId),
        loadRoadmapHistory(userId),
        personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50', undefined, userId),
        getMyLearnerCreatorPathManifestsAction(userId),
      ]);
      if (!active) return;
      const [activity, roadmaps, personal, creatorPaths] = results;
      setSnapshot({
        requestKey,
        loadedAt: Date.now(),
        activity: activity.status === 'fulfilled' && activity.value.success ? activity.value.data : null,
        roadmaps: roadmaps.status === 'fulfilled' && roadmaps.value.success ? roadmaps.value.data : null,
        personal: personal.status === 'fulfilled' && personal.value.success ? personal.value.data : null,
        creatorPaths: creatorPaths.status === 'fulfilled' && creatorPaths.value.success ? creatorPaths.value.data : null,
      });
    })();
    return () => { active = false; };
  }, [requestKey, userId, attempt, filter, days, page]);

  const currentSnapshot = snapshot?.requestKey === requestKey ? snapshot : null;
  const now = currentSnapshot?.loadedAt ?? 0;
  const roadmapRows = (currentSnapshot?.roadmaps?.entries ?? [])
    .filter((entry) => now >= Date.parse(entry.updatedAt) && now - Date.parse(entry.updatedAt) <= days * 24 * 60 * 60 * 1000)
    .map(toRoadmapEvent);
  const learningRows = filter === 'roadmaps' ? [] : currentSnapshot?.activity?.events ?? [];
  const rows = [...learningRows, ...(filter === 'creator' ? [] : roadmapRows)]
    .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt));
  const total = !currentSnapshot ? 0 : filter === 'roadmaps'
    ? roadmapRows.length
    : filter === 'creator'
      ? currentSnapshot.activity?.total ?? 0
      : (currentSnapshot.activity?.total ?? 0) + roadmapRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const visibleRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const timelineUnavailable = currentSnapshot && !currentSnapshot.activity && !currentSnapshot.roadmaps;
  const unavailableSources = currentSnapshot ? [
    !currentSnapshot.activity && 'dòng thời gian',
    !currentSnapshot.roadmaps && 'vị trí Roadmap đã lưu',
    !currentSnapshot.personal && 'lộ trình cá nhân',
    !currentSnapshot.creatorPaths && 'lộ trình Creator đã mở khóa',
  ].filter((source): source is string => Boolean(source)) : [];
  const partial = currentSnapshot && !timelineUnavailable && unavailableSources.length > 0;

  const countRoadmapsSince = (daysBack: number) => (currentSnapshot?.roadmaps?.entries ?? [])
    .filter((entry) => now >= Date.parse(entry.updatedAt) && now - Date.parse(entry.updatedAt) <= daysBack * 24 * 60 * 60 * 1000).length;
  const summaryAvailable = Boolean(currentSnapshot?.activity && currentSnapshot?.roadmaps);
  const last7Days = (currentSnapshot?.activity?.summary.last7Days ?? 0) + countRoadmapsSince(7);
  const last30Days = (currentSnapshot?.activity?.summary.last30Days ?? 0) + countRoadmapsSince(30);
  const formatDate = (value: string) => new Date(value).toLocaleString('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return <div className="space-y-6">
    <section aria-label="Tóm tắt hoạt động học tập" className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-border bg-white/60 p-4">
        <p className="text-sm text-muted-foreground">Hoạt động trong 7 ngày</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{summaryAvailable ? last7Days : '—'}</p>
        <p className="mt-1 text-xs text-muted-foreground">Sự kiện học tập và vị trí Roadmap đã lưu</p>
      </div>
      <div className="rounded-xl border border-border bg-white/60 p-4">
        <p className="text-sm text-muted-foreground">Hoạt động trong 30 ngày</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{summaryAvailable ? last30Days : '—'}</p>
        <p className="mt-1 text-xs text-muted-foreground">Sự kiện học tập và vị trí Roadmap đã lưu</p>
      </div>
    </section>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="Lọc hoạt động" className="flex flex-wrap gap-2">
        {([
          { value: 'all', label: 'Tất cả' },
          { value: 'roadmaps', label: 'Roadmap' },
          { value: 'creator', label: 'Creator' },
        ] as const).map((item) => <Button
          key={item.value}
          variant={filter === item.value ? 'default' : 'outline'}
          aria-pressed={filter === item.value}
          onClick={() => { setPage(1); setFilter(item.value); }}
        >{item.label}</Button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="activity-range" className="text-sm text-muted-foreground">Khoảng thời gian</label>
        <SoftSelect
          id="activity-range"
          size="sm"
          className="w-auto min-w-28"
          value={String(days)}
          onValueChange={(value) => { setPage(1); setDays(Number(value) as ActivityRange); }}
          options={[
            { value: '7', label: '7 ngày' },
            { value: '30', label: '30 ngày' },
            { value: '90', label: '90 ngày' },
          ]}
        />
        <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>
          <RefreshCw className="size-4" aria-hidden="true" />Làm mới
        </Button>
      </div>
    </div>

    {timelineUnavailable && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      <p>Chưa thể tải hoạt động học tập. Vui lòng thử lại.</p>
      <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>Thử lại</Button>
    </div>}
    {partial && <div role="alert" className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
      Chưa tải được {unavailableSources.join(', ')}. Các phần khác vẫn hiển thị; dùng “Làm mới” để thử lại.
    </div>}

    <section aria-labelledby="activity-timeline-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="activity-timeline-title" className="text-xl font-semibold">Dòng thời gian học tập</h2>
          <p className="mt-1 text-sm text-muted-foreground">Hoàn thành bài học, hoạt động Creator và vị trí Roadmap đã lưu được sắp theo thời gian.</p>
        </div>
        {total > 0 && <p className="text-sm text-muted-foreground">{total} hoạt động trong {days} ngày</p>}
      </div>

      {!currentSnapshot ? <LoadingState title="Đang tải hoạt động học tập…" /> : timelineUnavailable
        ? <p className="sr-only">Chưa thể tải hoạt động học tập.</p>
        : visibleRows.length === 0
        ? <EmptyState
          compact
          icon={Activity}
          title="Chưa có hoạt động trong khoảng thời gian này"
          description={filter === 'creator'
            ? 'Khi bạn bắt đầu hoặc hoàn thành Creator Content, sự kiện sẽ xuất hiện tại đây.'
            : filter === 'roadmaps'
              ? 'Vị trí Roadmap gần nhất đã lưu sẽ xuất hiện tại đây.'
              : 'Khi có tiến độ học được ghi nhận, hoạt động sẽ xuất hiện tại đây.'}
          actionLabel={filter === 'creator' ? 'Khám phá Creator' : 'Khám phá Roadmap'}
          actionHref={filter === 'creator' ? '/creator-paths' : '/roadmaps'}
        />
        : <ol className="space-y-0">
          {visibleRows.map((event, index) => {
            const EventIcon = event.category === 'ROADMAP'
              ? Route
              : event.type === 'LESSON_COMPLETED' || event.type === 'COURSE_COMPLETED' || event.type === 'CREATOR_CONTENT_COMPLETED'
                ? CheckCircle2
                : event.category === 'CREATOR' ? BookOpen : Play;
            return <li key={event.id} className="relative pb-6 pl-11 last:pb-0">
              {index < visibleRows.length - 1 && <span className="absolute bottom-0 left-[15px] top-9 w-px bg-border" aria-hidden="true" />}
              <span className="absolute left-0 top-0 flex size-8 items-center justify-center rounded-full border border-border bg-white text-primary" aria-hidden="true">
                <EventIcon className="size-4" />
              </span>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-sm font-medium text-muted-foreground">{event.label}</p>
                <time className="text-xs text-muted-foreground" dateTime={event.occurredAt}>{formatDate(event.occurredAt)}</time>
              </div>
              <h3 className="mt-1 font-semibold">
                <Link href={event.href} className="rounded-sm text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {event.title}
                </Link>
              </h3>
              {event.detail && <p className="mt-1 text-sm text-muted-foreground">{event.detail}</p>}
            </li>;
          })}
        </ol>}

      {currentSnapshot && totalPages > 1 && <nav aria-label="Phân trang hoạt động" className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p aria-live="polite" className="text-sm text-muted-foreground">Trang {page} / {totalPages}</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
            <ChevronLeft className="size-4" aria-hidden="true" />Trước
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>
            Sau<ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </nav>}
    </section>

    {currentSnapshot?.personal && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/5 p-4">
      <div>
        <p className="font-semibold">{currentSnapshot.personal.total} lộ trình cá nhân đang lưu</p>
        <p className="mt-1 text-sm text-muted-foreground">Xem các lộ trình đã lưu và trạng thái của chúng trong My Roadmaps.</p>
      </div>
      <Button asChild variant="outline"><Link href="/my-roadmaps">Lộ trình của tôi</Link></Button>
    </div>}

    {!!currentSnapshot?.creatorPaths?.length && <section aria-labelledby="creator-paths-summary-title" className="space-y-3">
      <div>
        <h2 id="creator-paths-summary-title" className="text-lg font-semibold">Lộ trình Creator của bạn</h2>
        <p className="mt-1 text-sm text-muted-foreground">Đây là tiến độ hiện tại của lộ trình, không phải sự kiện theo thời gian.</p>
      </div>
      <ul className="divide-y divide-border rounded-xl border border-border bg-white/60">
        {currentSnapshot.creatorPaths.map((path) => <li key={path.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <h3 className="font-semibold">{path.pathTitle || 'Lộ trình Creator'}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{path.completedContentIds.length}/{path.contentOrder.length} nội dung đã hoàn thành · Phiên bản {path.pathRevision}</p>
          </div>
          <Button asChild variant="outline" size="sm"><Link href="/dashboard/creator-paths">Mở lộ trình</Link></Button>
        </li>)}
      </ul>
    </section>}

    <section className="rounded-2xl border border-border bg-white/50 p-5">
      <Button variant="ghost" aria-expanded={legacyOpen} aria-controls="legacy-learning-history" onClick={() => setLegacyOpen((value) => !value)}>
        <Activity className="size-4" aria-hidden="true" />{legacyOpen ? 'Ẩn lịch sử trước đây' : 'Xem lịch sử mục tiêu & tự luyện trước đây'}
      </Button>
      <p className="mt-2 text-sm text-muted-foreground">Giữ các mục tiêu và phản hồi tự luyện cũ. Tự luyện không phải điểm Assessment hoặc chứng chỉ.</p>
      {legacyOpen && <div id="legacy-learning-history" className="mt-6"><LegacyLearningActivity userId={userId} /></div>}
    </section>
  </div>;
}
