'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  RefreshCw,
  RotateCcw,
  Route,
  Sparkles,
} from 'lucide-react';
import {
  getCurrentLearningJourneyAction,
  getFoundationPracticeAttemptsAction,
  getGoalHistoryAction,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { catalogPathHref } from '@/lib/learning-path-catalog-ui';
import { learningGoalLabel, learningLifecycleLabel } from '@/lib/learning-labels';

type History = NonNullable<Awaited<ReturnType<typeof getGoalHistoryAction>>['data']>;
type Attempts = NonNullable<Awaited<ReturnType<typeof getFoundationPracticeAttemptsAction>>['data']>;
type Journey = NonNullable<Awaited<ReturnType<typeof getCurrentLearningJourneyAction>>['data']>;
type ActivityFilter = 'all' | 'goals' | 'current' | 'attempts';

export function LearningActivity({ userId }: { userId: string }) {
  const [snapshot, setSnapshot] = useState<{
    userId: string;
    goals: History;
    attempts: Attempts;
    journey: Journey | null;
    partial: boolean;
  } | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [activeFilter, setActiveFilter] = useState<ActivityFilter>('all');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [history, journey] = await Promise.all([
          getGoalHistoryAction(userId),
          getCurrentLearningJourneyAction(undefined, false, undefined, userId),
        ]);
        if (!history.success || !history.data) throw new Error('Chưa tải được lịch sử lộ trình.');
        const current =
          history.data.find((goal) => goal.id === journey.data?.goalPlanId) ??
          history.data.find((goal) => goal.status === 'ACTIVE');
        const attempts = current
          ? await getFoundationPracticeAttemptsAction(undefined, undefined, userId, current.id)
          : null;
        if (!active) return;
        setError('');
        const currentAttempts = attempts?.success ? attempts.data ?? [] : [];
        setSnapshot({
          userId,
          goals: history.data,
          attempts: currentAttempts.filter((attempt) => attempt.goalPlanId === current?.id),
          journey: journey.success ? journey.data ?? null : null,
          partial: !journey.success || Boolean(current && !attempts?.success),
        });
      } catch {
        if (active) setError('Chưa tải được hoạt động. Lỗi nguồn không có nghĩa lịch sử đã mất.');
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, revision]);

  const data = snapshot?.userId === userId ? snapshot : null;

  const currentPlanId =
    data?.journey?.goalPlanId ?? data?.goals.find((goal) => goal.status === 'ACTIVE')?.id;
  const currentPlan = data?.goals.find((goal) => goal.id === currentPlanId) ?? null;
  const catalogSelection = data?.journey?.catalogSelection ?? currentPlan?.catalogSelection ?? null;
  const catalogModules = data?.journey?.modules ?? [];
  const personalPath = data?.journey?.personalPath ?? currentPlan?.personalPath ?? null;
  const personalPathRevision = data?.journey?.personalPathRevision ?? currentPlan?.personalPathRevision;
  const personalItems = data?.journey?.items ?? [];
  const personalProgression = data?.journey?.personalProgression;
  const isPersonalPath = data?.journey?.mode === 'PERSONAL_PATH' || Boolean(personalPath);
  const detailHref = isPersonalPath
    ? '/my-roadmaps'
    : catalogSelection
    ? catalogPathHref(catalogSelection.catalogKey, catalogSelection.catalogVersion, '/dashboard/activity', catalogSelection)
    : null;

  const stats = useMemo(() => {
    if (!data) return { totalGoals: 0, activeGoals: 0, totalAttempts: 0 };
    return {
      totalGoals: data.goals.length,
      activeGoals: data.goals.filter((g) => g.status === 'ACTIVE').length,
      totalAttempts: data.attempts.length,
    };
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Metric Cards Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Lộ trình đã lưu"
          value={data ? stats.totalGoals.toString() : '...'}
          hint="Mục tiêu học tập"
          icon={<Route className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đang theo học"
          value={data ? stats.activeGoals.toString() : '...'}
          hint="Lộ trình đang hoạt động"
          icon={<Compass className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Lượt tự luyện"
          value={data ? stats.totalAttempts.toString() : '...'}
          hint="Phản hồi ghi nhận gần đây"
          icon={<Activity className="size-5" />}
          tone="success"
        />
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc loại hoạt động">
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'goals', label: 'Lịch sử lộ trình' },
              { key: 'current', label: 'Tiến trình hiện tại' },
              { key: 'attempts', label: 'Lượt tự luyện' },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.key}
              type="button"
              variant={activeFilter === tab.key ? 'default' : 'outline'}
              className="rounded-xl font-semibold shadow-xs"
              onClick={() => setActiveFilter(tab.key)}
              role="tab"
              aria-selected={activeFilter === tab.key}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-xl font-bold bg-white/70 shadow-xs"
          onClick={() => setRevision((v) => v + 1)}
          disabled={!data && !error}
        >
          <RefreshCw className={`mr-2 size-3.5 ${!data && !error ? 'animate-spin' : ''}`} />
          Làm mới
        </Button>
      </div>

      {/* Info notice */}
      <div className="flex items-center gap-2 rounded-xl border border-white/60 bg-white/40 px-4 py-2.5 text-xs text-muted-foreground backdrop-blur-xs">
        <Sparkles className="size-4 shrink-0 text-primary" />
        <span>
          Đọc nội dung, tự luyện, đánh giá chính thức và chứng chỉ có ý nghĩa riêng biệt. Tự luyện là phản hồi tự báo cáo, không thay thế điểm đánh giá chính thức.
        </span>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-foreground">
          <span>{error}</span>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setRevision((value) => value + 1)}>
            Tải lại hoạt động
          </Button>
        </div>
      )}

      {!data && !error && (
        <LoadingState title="Đang tải lịch sử hoạt động..." />
      )}

      {data && (
        <div className="space-y-6">
          {data.partial && (
            <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-3 text-xs text-amber-950">
              <span>Một phần lịch sử tự luyện chưa tải được.</span>
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs font-semibold underline" onClick={() => setRevision((v) => v + 1)}>
                Thử lại
              </Button>
            </div>
          )}

          {/* Section 1: Lịch sử lộ trình */}
          {(activeFilter === 'all' || activeFilter === 'goals') && (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-bold text-foreground">Lịch sử lộ trình</CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      Các lộ trình chuẩn và lộ trình cá nhân bạn đã bắt đầu hoặc lưu trữ.
                    </CardDescription>
                  </div>
                  <Button asChild variant="outline" size="sm" className="rounded-xl font-bold bg-white/70">
                    <Link href="/roadmaps">
                      <Compass className="mr-1.5 size-4" /> Khám phá thêm
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-5">
                {data.goals.length === 0 ? (
                  <EmptyState
                    icon={Route}
                    compact
                    title="Chưa có lộ trình nào được lưu"
                    description="Khám phá các lộ trình nghề nghiệp và kỹ năng công nghệ để bắt đầu học tập."
                    actionLabel="Khám phá roadmap"
                    actionHref="/roadmaps"
                  />
                ) : (
                  <div className="space-y-3">
                    {data.goals.map((goal) => {
                      const selection = goal.catalogSelection;
                      const title =
                        goal.personalPath?.title ??
                        (selection ? selection.title : goal.targetOutcome || goal.topicKey || learningGoalLabel(goal.goalId));
                      const personalRevision = goal.personalPathRevision;
                      const isGoalActive = goal.status === 'ACTIVE';
                      const version =
                        goal.personalPath && selection
                          ? `Mẫu ${selection.title} · bản gốc ${selection.catalogVersion} · bản riêng ${personalRevision ?? 0}`
                          : selection
                          ? `Bản ${selection.catalogVersion}`
                          : goal.packLifecycle
                          ? `${goal.packLifecycle.title} · bản ${goal.packLifecycle.version}`
                          : goal.packVersionId
                          ? 'Phiên bản kiến thức đã ghim'
                          : 'Lộ trình trước đây';
                      const mode = selection ? (selection.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn') : null;
                      const lifecycle = goal.catalogLifecycle;
                      const warning =
                        lifecycle?.status === 'WITHDRAWN'
                          ? lifecycle.notice || 'Phiên bản đã được rút; lịch sử và tự luyện cũ vẫn được giữ.'
                          : lifecycle?.status === 'RETIRED'
                          ? lifecycle.notice || 'Phiên bản đã ngừng nhận lựa chọn mới; lịch sử vẫn được giữ.'
                          : lifecycle?.status === 'MISSING'
                          ? 'Không tìm thấy đúng phiên bản; hệ thống không tự thay bằng bản mới.'
                          : null;
                      const href = goal.personalPath
                        ? '/my-roadmaps'
                        : selection
                        ? catalogPathHref(selection.catalogKey, selection.catalogVersion, '/dashboard/activity', selection)
                        : null;
                      const linkLabel = goal.personalPath ? 'Mở lộ trình của tôi' : 'Xem phiên bản';

                      return (
                        <div
                          key={goal.id}
                          className="glass-panel flex flex-col justify-between gap-3 rounded-xl border-white/60 p-4 transition-all duration-normal hover:shadow-glass sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-foreground text-sm">{title}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                  isGoalActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {isGoalActive ? 'Đang học' : learningLifecycleLabel(goal.status)}
                              </span>
                              {goal.personalPath && (
                                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                                  Bản riêng #{personalRevision ?? 0}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {[version, mode, lifecycle?.status && lifecycle.status !== 'PUBLISHED' ? learningLifecycleLabel(lifecycle.status) : null]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {warning && (
                              <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-800">
                                <AlertCircle className="size-3.5 shrink-0" />
                                {warning}
                              </p>
                            )}
                          </div>
                          {href && (
                            <Button asChild size="sm" variant={isGoalActive ? 'default' : 'outline'} className="rounded-xl font-bold shadow-xs shrink-0">
                              <Link href={href}>
                                {linkLabel}
                                <ArrowRight className="ml-1.5 size-3.5" />
                              </Link>
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Section 2: Tiến trình tự luyện trong lộ trình hiện tại */}
          {(activeFilter === 'all' || activeFilter === 'current') && (
            <>
              {catalogSelection && !isPersonalPath && (
                <Card className="glass-panel rounded-2xl border-white/70">
                  <CardHeader className="border-b border-white/50 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle className="text-base font-bold text-foreground">
                          Tiến trình lộ trình: {catalogSelection.title}
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                          Bản {catalogSelection.catalogVersion} · Tính theo đúng catalog và nội dung kiến thức đã ghim.
                        </CardDescription>
                      </div>
                      {detailHref && (
                        <Button asChild size="sm" variant="outline" className="rounded-xl font-bold bg-white/70">
                          <Link href={detailHref}>Mở chi tiết lộ trình</Link>
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {catalogModules.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Chưa tải được tiến trình mô-đun hiện tại.</p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {catalogModules.map((module) => {
                          const isDone = module.progression === 'SELF_CHECK_RECORDED';
                          const isNeedsRevisit = module.progression === 'NEEDS_REVISIT';
                          return (
                            <div key={module.key} className="glass-panel rounded-xl border-white/60 p-3.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold text-sm text-foreground leading-tight">{module.title}</p>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isDone
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : isNeedsRevisit
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {module.status === 'PLANNED'
                                    ? 'Đang lên nội dung'
                                    : module.status === 'UNAVAILABLE'
                                    ? 'Không khả dụng'
                                    : isDone
                                    ? 'Đã tự kiểm tra'
                                    : isNeedsRevisit
                                    ? 'Cần xem lại'
                                    : module.progression === 'IN_PROGRESS'
                                    ? 'Đang học'
                                    : 'Chưa bắt đầu'}
                                </span>
                              </div>
                              {module.totalAttempts > 0 && (
                                <p className="mt-2 text-xs font-semibold text-muted-foreground">
                                  {module.attempted}/{module.totalAttempts} câu tự luyện đã thử
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {isPersonalPath && personalPath && (
                <Card className="glass-panel rounded-2xl border-white/70">
                  <CardHeader className="border-b border-white/50 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle className="text-base font-bold text-foreground">
                          Lộ trình riêng: {personalPath.title}
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                          Bản #{personalPathRevision ?? 0} ·{' '}
                          {personalProgression
                            ? `${personalProgression.recorded}/${personalProgression.total} nội dung đã ghi nhận tự luyện`
                            : 'Lượt tự luyện là phản hồi tự báo cáo, không phải điểm đánh giá chính thức.'}
                        </CardDescription>
                      </div>
                      {detailHref && (
                        <Button asChild size="sm" variant="outline" className="rounded-xl font-bold bg-white/70">
                          <Link href={detailHref}>Chỉnh sửa lộ trình</Link>
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {personalItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Chưa tải được nội dung của lộ trình riêng hiện tại.</p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {personalItems.map((item, index) => {
                          const isDone = item.selfPractice?.completed;
                          const isRevisit = item.selfPractice?.needsRevisit;
                          return (
                            <div key={item.itemId} className="glass-panel rounded-xl border-white/60 p-3.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold text-sm text-foreground leading-tight">
                                  {index + 1}. {item.title}
                                </p>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isDone
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : isRevisit
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {item.kind === 'CREATOR'
                                    ? 'Creator'
                                    : isRevisit
                                    ? 'Cần xem lại'
                                    : isDone
                                    ? 'Đã tự kiểm tra'
                                    : item.selfPractice?.attempted
                                    ? 'Đang tự luyện'
                                    : 'Chưa bắt đầu'}
                                </span>
                              </div>
                              {item.selfPractice?.attempted ? (
                                <p className="mt-2 text-xs font-semibold text-muted-foreground">
                                  {item.selfPractice.attempted}
                                  {item.selfPractice.total ? `/${item.selfPractice.total}` : ''} lượt tự luyện
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* Section 3: Lượt tự luyện gần đây */}
          {(activeFilter === 'all' || activeFilter === 'attempts') && (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="text-base font-bold text-foreground">Lượt tự luyện gần đây</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Lịch sử phản hồi câu hỏi tự luyện trong lộ trình đang học.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                {data.attempts.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    compact
                    title="Chưa có lượt tự luyện nào"
                    description="Khi bạn trả lời câu hỏi tự kiểm tra trong từng bài học, kết quả sẽ xuất hiện tại đây."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.attempts.map((attempt) => {
                      const unitTitle =
                        personalItems.find(
                          (item) =>
                            item.kind === 'KNOWLEDGE' &&
                            item.packVersionId === attempt.packVersionId &&
                            item.unitId === attempt.unitId,
                        )?.title ??
                        catalogModules.find((module) =>
                          module.references.some(
                            (reference) =>
                              reference.packVersionId === attempt.packVersionId &&
                              reference.unitId === attempt.unitId,
                          ),
                        )?.title ??
                        'Chủ đề tự luyện';

                      return (
                        <div
                          key={attempt.id}
                          className="glass-panel flex items-start gap-3.5 rounded-xl border-white/60 p-3.5"
                        >
                          <div
                            className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                              attempt.isCorrect
                                ? 'bg-emerald-100 text-emerald-600'
                                : 'bg-amber-100 text-amber-600'
                            }`}
                          >
                            {attempt.isCorrect ? (
                              <CheckCircle2 className="size-4" />
                            ) : (
                              <RotateCcw className="size-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-bold text-sm text-foreground">{unitTitle}</p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  attempt.isCorrect
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {attempt.isCorrect ? 'Tự báo đã đúng' : 'Cần xem lại'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {new Date(attempt.attemptedAt).toLocaleString('vi-VN')} · Phản hồi tự luyện
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Bottom Quick Links Bar */}
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-white/60 p-4">
            <span className="text-xs font-semibold text-muted-foreground">Liên kết nhanh:</span>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="ghost" size="sm" className="rounded-xl text-xs font-bold text-primary">
                <Link href="/my-roadmaps">Lộ trình của tôi</Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="rounded-xl text-xs font-bold text-primary">
                <Link href="/roadmaps">Khám phá roadmap</Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="rounded-xl text-xs font-bold text-primary">
                <Link href="/dashboard/courses">Nội dung Creator</Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="rounded-xl text-xs font-bold text-primary">
                <Link href="/dashboard/certificates">Chứng chỉ của tôi</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
