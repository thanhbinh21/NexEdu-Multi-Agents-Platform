'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Compass,
  GraduationCap,
  Map as MapIcon,
  Plus,
  Route,
} from 'lucide-react';
import type { LearnerActivityFeedDto, PersonalRoadmapListResult, RoadmapProgressHistory } from '@lms/types';
import {
  getLearnerActivityAction,
  getMyCertificatesAction,
  getMyCoursesAction,
  getMyLearnerCreatorPathManifestsAction,
  type LearnerCreatorPathManifestDto,
  type MyCertificateSummary,
  type MyCourseSummary,
} from '@/app/actions/learning';
import { loadRoadmapHistory } from '@/components/roadmap/learner/progress-client';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import { LearningActivity } from '@/components/learning/dashboard/current-learning-activity';
import { DashboardSkeleton } from '@/components/learning/dashboard/dashboard-skeleton';
import { RoadmapContinueLearning } from '@/components/dashboard/roadmap-continue-learning';
import { Agent1Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { MetricCard } from '@/components/ui/metric-card';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { PersonalRoadmapContinue } from '@/components/dashboard/personal-roadmap-continue';
import { CreatorPathsDashboardSection } from '@/components/learning/dashboard/creator-paths-dashboard-section';
import { scheduleTask } from '@/lib/schedule-task';
import { countCompletedDashboardCourses, countSavedRoadmapPositions, countUnlockedCreatorPaths, getDashboardRecentEvents, getStandaloneDashboardCourses, summarizeDashboardActivity } from './dashboard-metrics';

const WORKSPACE_SHORTCUTS = [
  {
    href: '/ai',
    title: 'NexEdu AI',
    description: 'Hỏi đáp theo ngữ cảnh, ôn tập & lập My Roadmap',
    iconKind: 'agent1' as const,
  },
  {
    href: '/my-roadmaps/intelligence',
    title: 'Lộ trình từ CV / JD',
    description: 'Trích xuất kỹ năng từ CV/JD & đối chiếu catalog',
    iconKind: 'cvjd' as const,
  },
  {
    href: '/roadmaps',
    title: 'Lộ trình chuẩn NexEdu',
    description: 'Đọc kiến thức cốt lõi miễn phí theo Role hoặc Skill',
    iconKind: 'roadmaps' as const,
  },
  {
    href: '/creator-paths',
    title: 'Nội dung Creator',
    description: 'Bài giảng thực hành chuyên sâu & cấp chứng chỉ',
    iconKind: 'creator' as const,
  },
];

interface OverviewSnapshot {
  actorId: string;
  loadedAt: number;
  roadmapHistory: RoadmapProgressHistory | null;
  personalRoadmapsCount: number | null;
  creatorPaths: LearnerCreatorPathManifestDto[] | null;
  courses: MyCourseSummary[] | null;
  issuedCertificates: MyCertificateSummary[] | null;
  activityFeed: LearnerActivityFeedDto | null;
}

export function DashboardContent({ view = 'overview' }: { view?: 'overview' | 'activity' }) {
  const { user } = useAppSelector((state) => state.auth);
  const [snapshot, setSnapshot] = useState<OverviewSnapshot | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const isActivity = view === 'activity';

  useEffect(() => {
    if (!user?.id || isActivity) return;
    const requestedActor = user.id;
    let active = true;
    const cancel = scheduleTask(() => {
      void Promise.all([
        loadRoadmapHistory(requestedActor).catch(() => null),
        personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=10', undefined, requestedActor).catch(() => null),
        getMyLearnerCreatorPathManifestsAction(requestedActor).catch(() => null),
        getMyCoursesAction(requestedActor).catch(() => null),
        getMyCertificatesAction(requestedActor).catch(() => null),
        getLearnerActivityAction(30, 100, 'ALL', requestedActor).catch(() => null),
      ])
        .then(([roadmapHistoryRes, personalRes, pathsRes, coursesRes, certsRes, activityRes]) => {
          if (!active) return;
          const roadmapHistory = roadmapHistoryRes?.success && roadmapHistoryRes.data ? roadmapHistoryRes.data : null;
          const personalRoadmapsCount = personalRes?.success && personalRes.data ? personalRes.data.total : null;
          const creatorPaths = pathsRes?.success && Array.isArray(pathsRes.data) ? pathsRes.data : null;
          const courses = coursesRes?.success && Array.isArray(coursesRes.data) ? coursesRes.data : null;
          const rawCerts = certsRes?.success && Array.isArray(certsRes.data) ? certsRes.data : [];
          const issuedCertificates = certsRes?.success && Array.isArray(certsRes.data)
            ? rawCerts.filter((c) => c.status === 'ISSUED')
            : null;
          const activityFeed = activityRes?.success && activityRes.data ? activityRes.data : null;

          setSnapshot({
            actorId: requestedActor,
            loadedAt: Date.now(),
            roadmapHistory,
            personalRoadmapsCount,
            creatorPaths,
            courses,
            issuedCertificates,
            activityFeed,
          });
        });
    });
    return () => { active = false; cancel(); };
  }, [isActivity, retryKey, user?.id]);

  if (!user) return <DashboardSkeleton />;

  const data = snapshot?.actorId === user.id ? snapshot : null;
  const metricsLoading = !data;
  const roadmapEntries = data?.roadmapHistory?.entries ?? null;
  const savedRoadmapPositionCount = roadmapEntries ? countSavedRoadmapPositions(roadmapEntries) : null;
  const unlockedCreatorPathCount = countUnlockedCreatorPaths(data?.creatorPaths ?? null);
  const standaloneCourses = data?.courses && data.creatorPaths
    ? getStandaloneDashboardCourses(data.courses, data.creatorPaths)
    : null;
  const completedStandaloneCourses = countCompletedDashboardCourses(standaloneCourses);
  const activitySummary = summarizeDashboardActivity(
    data?.activityFeed?.summary ?? null,
    roadmapEntries,
    data?.loadedAt ?? 0,
  );
  const recentEvents = getDashboardRecentEvents(
    data?.activityFeed?.events ?? null,
    roadmapEntries,
    data?.loadedAt ?? 0,
  );
  const hasUnavailableData = Boolean(data && (
    !data.roadmapHistory || data.personalRoadmapsCount === null || !data.creatorPaths
    || !data.courses || !data.issuedCertificates || !data.activityFeed
  ));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isActivity ? 'Lịch sử' : 'Không gian học tập'}
        title={isActivity ? 'Hoạt động học tập' : 'Tổng quan học tập'}
        description={
          isActivity
            ? 'Vị trí đọc đã lưu và các hoạt động học tập trước đây.'
            : `Chào ${user.name} · Tiếp tục lộ trình gần nhất hoặc mở không gian học phù hợp.`
        }
        variant="workspace"
        actions={
          !isActivity ? (
            <div className="flex flex-wrap gap-2">
              {hasUnavailableData ? (
                <Button variant="outline" className="rounded-xl bg-white/80 backdrop-blur-sm" onClick={() => setRetryKey((value) => value + 1)}>
                  Tải lại dữ liệu
                </Button>
              ) : null}
              <Button asChild variant="outline" className="rounded-xl bg-white/80 backdrop-blur-sm">
                <Link href="/roadmaps">
                  <Compass className="mr-1.5 size-4" aria-hidden="true" />
                  Khám phá lộ trình
                </Link>
              </Button>
              <Button asChild className="rounded-xl">
                <Link href="/my-roadmaps/new">
                  <Plus className="mr-1.5 size-4" aria-hidden="true" />
                  Tạo lộ trình cá nhân
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      {isActivity ? (
        <LearningActivity userId={user.id} />
      ) : (
        <>
          {/* Real-data Summary Strip */}
          <section aria-label="Tóm tắt tiến độ học tập" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <MetricCard
              tone="primary"
              loading={metricsLoading}
              label="Vị trí Roadmap chuẩn đã lưu"
              value={savedRoadmapPositionCount ?? '—'}
              hint="Trong 20 Roadmap chuẩn gần nhất"
              icon={<MapIcon className="size-4" aria-hidden="true" />}
              className="border-white/85 bg-white/88 shadow-sm backdrop-blur-sm"
            />
            <MetricCard
              tone="info"
              loading={metricsLoading}
              label="My Roadmap đang hoạt động"
              value={data?.personalRoadmapsCount ?? '—'}
              hint="Lộ trình cá nhân của bạn"
              icon={<Route className="size-4" aria-hidden="true" />}
              className="border-white/85 bg-white/88 shadow-sm backdrop-blur-sm"
            />
            <MetricCard
              tone="success"
              loading={metricsLoading}
              label="Lộ trình Creator đã mở khóa"
              value={unlockedCreatorPathCount ?? '—'}
              hint="Có ít nhất một nội dung bạn có thể học"
              icon={<GraduationCap className="size-4" aria-hidden="true" />}
              className="border-white/85 bg-white/88 shadow-sm backdrop-blur-sm"
            />
            <MetricCard
              tone="primary"
              loading={metricsLoading}
              label="Khóa học độc lập"
              value={standaloneCourses?.length ?? '—'}
              hint={
                completedStandaloneCourses === null
                  ? 'Tiến độ khóa học chưa tải được'
                  : `${completedStandaloneCourses} khóa học đã hoàn thành`
              }
              icon={<BookOpen className="size-4" aria-hidden="true" />}
              className="border-white/85 bg-white/88 shadow-sm backdrop-blur-sm"
            />
            <MetricCard
              tone="success"
              loading={metricsLoading}
              label="Chứng chỉ"
              value={data?.issuedCertificates?.length ?? '—'}
              hint={
                data?.issuedCertificates && data.issuedCertificates.length > 0
                  ? 'Đang có hiệu lực'
                  : data?.issuedCertificates
                    ? 'Hoàn thành nội dung đủ điều kiện để nhận chứng chỉ'
                    : 'Thông tin chứng chỉ chưa tải được'
              }
              icon={<Award className="size-4" aria-hidden="true" />}
              className="border-white/85 bg-white/88 shadow-sm backdrop-blur-sm"
            />
            <MetricCard
              tone="warning"
              loading={metricsLoading}
              label="Hoạt động 7 ngày qua"
              value={activitySummary?.last7Days ?? '—'}
              hint={
                activitySummary
                  ? `${activitySummary.last30Days} hoạt động trong 30 ngày qua`
                  : 'Chưa tải đủ sự kiện học tập và vị trí Roadmap đã lưu'
              }
              icon={<Activity className="size-4" aria-hidden="true" />}
              className="border-white/85 bg-white/88 shadow-sm backdrop-blur-sm"
            />
          </section>

          {hasUnavailableData ? (
            <p role="alert" className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-slate-700">
              Một số số liệu chưa tải được nên được hiển thị là “—”. Dùng “Tải lại dữ liệu” để thử lại.
            </p>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
            {/* Primary Learning Zone */}
            <div className="min-w-0 space-y-6">
              <RoadmapContinueLearning />
              <CreatorPathsDashboardSection userId={user.id} />
            </div>

            {/* Right Utility Rail */}
            <aside className="min-w-0 space-y-6" aria-label="Lộ trình cá nhân, hoạt động và công cụ học tập">
              <PersonalRoadmapContinue />

              {/* Recent Learning Activity */}
              <section
                aria-labelledby="dashboard-recent-activity-heading"
                className="rounded-2xl border border-white/85 bg-white/88 p-5 shadow-sm backdrop-blur-sm"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 id="dashboard-recent-activity-heading" className="text-sm font-semibold text-slate-900">
                    Hoạt động gần đây
                  </h2>
                  <Link href="/dashboard/activity" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    Xem tất cả
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {metricsLoading ? (
                  <div className="space-y-2.5" role="status" aria-label="Đang tải hoạt động gần đây">
                    {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}
                  </div>
                ) : recentEvents === null ? (
                  <p className="text-xs leading-relaxed text-slate-500">
                    Chưa tải được hoạt động gần đây. Dùng “Tải lại dữ liệu” để thử lại.
                  </p>
                ) : recentEvents.length === 0 ? (
                  <p className="text-xs leading-relaxed text-slate-500">
                    Chưa có hoạt động nào trong 30 ngày qua. Bắt đầu đọc lộ trình hoặc học khóa học để ghi nhận tiến độ.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {recentEvents.map((event) => (
                      <li key={event.id} className="py-2.5 first:pt-0 last:pb-0">
                        <Link
                          href={event.href || '/dashboard/activity'}
                          className="group block rounded-lg px-1.5 py-1 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-primary">{event.label}</span>
                            <time dateTime={event.occurredAt} className="shrink-0 text-[11px] text-slate-400">
                              {new Date(event.occurredAt).toLocaleDateString('vi-VN')}
                            </time>
                          </div>
                          <p className="mt-0.5 truncate text-xs font-semibold text-slate-900 group-hover:text-primary">
                            {event.title}
                          </p>
                          {event.detail && (
                            <p className="truncate text-[11px] text-slate-500">{event.detail}</p>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Certificates Snapshot */}
              <section
                aria-labelledby="dashboard-certificates-heading"
                className="rounded-2xl border border-white/85 bg-white/88 p-5 shadow-sm backdrop-blur-sm"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 id="dashboard-certificates-heading" className="text-sm font-semibold text-slate-900">
                    Chứng chỉ của bạn
                  </h2>
                  <Link href="/dashboard/certificates" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    Quản lý
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {metricsLoading ? (
                  <div className="h-12 animate-pulse rounded-lg bg-slate-100" role="status" aria-label="Đang tải chứng chỉ" />
                ) : data?.issuedCertificates === null || !data ? (
                  <p className="text-xs leading-relaxed text-slate-500">
                    Chưa tải được thông tin chứng chỉ. Dùng “Tải lại dữ liệu” để thử lại.
                  </p>
                ) : data.issuedCertificates.length === 0 ? (
                  <p className="text-xs leading-relaxed text-slate-500">
                    Chứng chỉ sẽ được cấp khi bạn hoàn thành khóa học hoặc lộ trình Creator đủ điều kiện.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {data.issuedCertificates.slice(0, 2).map((cert) => (
                      <li key={cert.id} className="rounded-xl border border-slate-200/70 bg-slate-50/75 p-3">
                        <Link
                          href="/dashboard/certificates"
                          className="group flex items-start gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                        >
                          <Award className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900 group-hover:text-primary">
                              {cert.courseTitle || 'Chứng chỉ hoàn thành'}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                              Số hiệu: {cert.certificateNumber} · {new Date(cert.issuedAt).toLocaleDateString('vi-VN')}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section
                aria-labelledby="dashboard-tools-heading"
                className="rounded-2xl border border-white/85 bg-white/88 p-5 shadow-sm backdrop-blur-sm"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 id="dashboard-tools-heading" className="text-sm font-semibold text-slate-900">
                    Công cụ &amp; lối tắt
                  </h2>
                  <span className="text-xs text-slate-500">Không gian học tập</span>
                </div>

                <div className="divide-y divide-slate-100">
                  {WORKSPACE_SHORTCUTS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50">
                        {item.iconKind === 'agent1' ? (
                          <Agent1Avatar className="size-5" />
                        ) : item.iconKind === 'cvjd' ? (
                          <CareerRoadmapAvatar className="size-5" />
                        ) : item.iconKind === 'roadmaps' ? (
                          <Compass className="size-4 text-primary" aria-hidden="true" />
                        ) : (
                          <GraduationCap className="size-4 text-emerald-600" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-primary">
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-slate-500">{item.description}</p>
                      </div>
                      <ArrowUpRight
                        className="size-4 shrink-0 text-slate-400 transition-colors group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
