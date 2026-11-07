'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PersonalRoadmapListResult, RoadmapProgressHistory } from '@lms/types';
import { Activity, BookOpen, RefreshCw, Route } from 'lucide-react';
import { loadRoadmapHistory } from '@/components/roadmap/learner/progress-client';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import { getMyEnrollmentsAction } from '@/app/actions/student';
import type { MyCourseSummary } from '@/app/actions/learning';
import { courseHasStarted } from '@/lib/learning/course-learning-state';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { LegacyLearningActivity } from './learning-activity';

type Snapshot = {
  roadmaps: RoadmapProgressHistory | null;
  personal: PersonalRoadmapListResult | null;
  courses: MyCourseSummary[] | null;
};

export function LearningActivity({ userId }: { userId: string }) {
  return <ActivityForActor key={userId} userId={userId} />;
}

function ActivityForActor({ userId }: { userId: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'roadmaps' | 'courses'>('all');

  useEffect(() => {
    let active = true;
    void (async () => {
      const results = await Promise.allSettled([
        loadRoadmapHistory(userId),
        personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50', undefined, userId),
        getMyEnrollmentsAction(userId),
      ]);
      if (!active) return;
      const [roadmaps, personal, courses] = results;
      setSnapshot({
        roadmaps: roadmaps.status === 'fulfilled' && roadmaps.value.success ? roadmaps.value.data : null,
        personal: personal.status === 'fulfilled' && personal.value.success ? personal.value.data : null,
        courses: courses.status === 'fulfilled' && courses.value.success ? courses.value.data : null,
      });
    })();
    return () => { active = false; };
  }, [userId, attempt]);

  const partial = snapshot && (!snapshot.roadmaps || !snapshot.personal || !snapshot.courses);
  const recentRoadmaps = [...(snapshot?.roadmaps?.entries ?? [])].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const recentCourses = [...(snapshot?.courses ?? [])].filter(courseHasStarted).sort((a, b) => Date.parse(b.lastAccessedAt ?? b.enrolledAt ?? '') - Date.parse(a.lastAccessedAt ?? a.enrolledAt ?? ''));
  const date = (value: string) => new Date(value).toLocaleString('vi-VN');

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="Lọc hoạt động" className="flex flex-wrap gap-2">
        {([{ value: 'all', label: 'Tất cả' }, { value: 'roadmaps', label: 'Lộ trình' }, { value: 'courses', label: 'Khóa học' }] as const).map(item => <Button key={item.value} variant={filter === item.value ? 'default' : 'outline'} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</Button>)}
      </div>
      <Button variant="outline" onClick={() => setAttempt(value => value + 1)}><RefreshCw className="size-4" aria-hidden="true" />Làm mới</Button>
    </div>
    {!snapshot ? <LoadingState title="Đang tải hoạt động học tập…" /> : <>
      {partial && <div role="alert" className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">Một phần hoạt động chưa tải được. Dữ liệu đã tải vẫn được hiển thị; dùng “Làm mới” để thử lại.</div>}
      {filter !== 'courses' && <section aria-labelledby="roadmap-activity-title" className="space-y-4">
        <div><h2 id="roadmap-activity-title" className="text-xl font-semibold">Lộ trình cập nhật gần nhất</h2><p className="mt-1 text-sm text-muted-foreground">Vị trí và tiến độ hiện tại đã lưu. Đây là bản tổng quan, không phải từng sự kiện hoàn thành.</p></div>
        {snapshot.roadmaps && recentRoadmaps.length === 0 ? <EmptyState compact icon={Route} title="Chưa có vị trí học đã lưu" description="Mở một lộ trình và lưu trạng thái khi bạn bắt đầu học." actionLabel="Khám phá lộ trình" actionHref="/roadmaps" /> : <ul className="divide-y divide-border rounded-2xl border border-border bg-white/60">
          {recentRoadmaps.map(entry => {
            const query = new URLSearchParams();
            if (entry.cursorItemId) query.set('item', entry.cursorItemId);
            for (const [key, value] of Object.entries(entry.choices)) query.set(`choice.${key}`, value);
            return <li key={entry.roadmapId} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0"><h3 className="font-semibold">{entry.title}</h3><p className="mt-1 text-sm text-muted-foreground"><time dateTime={entry.updatedAt}>{date(entry.updatedAt)}</time> · {entry.summary.requiredCompleted}/{entry.summary.requiredTotal} Item cốt lõi đã học{entry.summary.percent === null ? ' · Chưa chọn đủ nhánh' : ''}</p></div>
              <Button asChild variant="outline" size="sm"><Link href={`/roadmaps/${encodeURIComponent(entry.slug)}${query.size ? `?${query}` : ''}`}>Mở vị trí đã lưu</Link></Button>
            </li>;
          })}
        </ul>}
        {snapshot.personal && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/5 p-4"><div><p className="font-semibold">{snapshot.personal.total} lộ trình cá nhân đang lưu</p><p className="mt-1 text-sm text-muted-foreground">Theo dõi học tập, ôn tập và xem các lộ trình đã lưu trữ tại My Roadmaps.</p></div><Button asChild variant="outline"><Link href="/my-roadmaps">Lộ trình của tôi</Link></Button></div>}
      </section>}
      {filter !== 'roadmaps' && <section aria-labelledby="course-activity-title" className="space-y-4">
        <h2 id="course-activity-title" className="text-xl font-semibold">Hoạt động khóa học</h2>
        {snapshot.courses && recentCourses.length === 0 ? <EmptyState compact icon={BookOpen} title="Chưa có hoạt động khóa học" description="Khóa mới ghi danh sẽ xuất hiện trong danh sách khóa học của bạn." actionLabel="Lộ trình Creator của tôi" actionHref="/dashboard/creator-paths" /> : <ul className="divide-y divide-border rounded-2xl border border-border bg-white/60">{recentCourses.map(course => <li key={course.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><h3 className="font-semibold">{course.title ?? 'Khóa học đã ghi danh'}</h3><p className="mt-1 text-sm text-muted-foreground">{course.lastAccessedAt ? date(course.lastAccessedAt) : 'Có tiến độ đã lưu'} · {course.progressPercent === null ? 'Tiến độ chưa xác định' : `${course.progressPercent}%`} · {course.accessStatus === 'ACTIVE' ? course.completionOutcome === 'COMPLETED' ? 'Đã hoàn thành' : 'Đang học' : course.accessStatus === 'REVOKED' ? 'Quyền học đã thu hồi' : 'Nội dung không khả dụng'}</p></div><Button asChild variant="outline" size="sm"><Link href={course.accessStatus === 'ACTIVE' ? `/learn/${course.id}?returnTo=${encodeURIComponent('/dashboard/activity')}` : '/dashboard/creator-paths'}>{course.accessStatus === 'ACTIVE' ? 'Mở khóa học' : 'Xem trạng thái'}</Link></Button></li>)}</ul>}
      </section>}
    </>}
    <section className="rounded-2xl border border-border bg-white/50 p-5">
      <Button variant="ghost" aria-expanded={legacyOpen} aria-controls="legacy-learning-history" onClick={() => setLegacyOpen(value => !value)}><Activity className="size-4" aria-hidden="true" />{legacyOpen ? 'Ẩn lịch sử trước đây' : 'Xem lịch sử mục tiêu & tự luyện trước đây'}</Button>
      <p className="mt-2 text-sm text-muted-foreground">Giữ các mục tiêu và phản hồi tự luyện cũ. Tự luyện không phải điểm Assessment hoặc chứng chỉ.</p>
      {legacyOpen && <div id="legacy-learning-history" className="mt-6"><LegacyLearningActivity userId={userId} /></div>}
    </section>
  </div>;
}
