'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCurrentLearningJourneyAction, getFoundationPracticeAttemptsAction, getGoalHistoryAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { catalogPathHref } from '@/lib/learning-path-catalog-ui';
import { learningGoalLabel, learningLifecycleLabel } from '@/lib/learning-labels';

type History = NonNullable<Awaited<ReturnType<typeof getGoalHistoryAction>>['data']>;
type Attempts = NonNullable<Awaited<ReturnType<typeof getFoundationPracticeAttemptsAction>>['data']>;
type Journey = NonNullable<Awaited<ReturnType<typeof getCurrentLearningJourneyAction>>['data']>;

export function LearningActivity({ userId }: { userId: string }) {
  const [snapshot, setSnapshot] = useState<{ userId: string; goals: History; attempts: Attempts; journey: Journey | null; partial: boolean } | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [history, journey] = await Promise.all([getGoalHistoryAction(userId), getCurrentLearningJourneyAction(undefined, false, undefined, userId)]);
        if (!history.success || !history.data) throw new Error('Chưa tải được lịch sử lộ trình.');
        const current = history.data.find((goal) => goal.id === journey.data?.goalPlanId);
        const catalogPairs = current?.catalogSelection?.modules.flatMap((module) => module.references.map((reference) => ({ packVersionId: reference.packVersionId, unitKey: reference.unitKey }))) ?? [];
        const legacyPairs = current?.packVersionId && journey.data?.path
          ? journey.data.path.units.map((unit) => ({ packVersionId: current.packVersionId!, unitKey: unit.key }))
          : [];
        const pairs = [...new Map([...catalogPairs, ...legacyPairs].map((pair) => [`${pair.packVersionId}\u0000${pair.unitKey}`, pair])).values()];
        const responses = current ? await Promise.all(pairs.map((pair) => getFoundationPracticeAttemptsAction(pair.packVersionId, pair.unitKey, userId))) : [];
        if (!active) return;
        setError('');
        const unique = new Map(responses.flatMap((response) => response.data ?? []).filter((attempt) => attempt.goalPlanId === current?.id).map((attempt) => [attempt.id, attempt]));
        setSnapshot({ userId, goals: history.data, attempts: [...unique.values()].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt)), journey: journey.success ? journey.data ?? null : null, partial: !journey.success || responses.some((response) => !response.success) });
      } catch {
        if (active) setError('Chưa tải được hoạt động. Lỗi nguồn không có nghĩa lịch sử đã mất.');
      }
    })();
    return () => { active = false; };
  }, [userId, revision]);
  const data = snapshot?.userId === userId ? snapshot : null;
  const currentPlan = data?.goals.find((goal) => goal.id === data.journey?.goalPlanId) ?? null;
  const catalogSelection = data?.journey?.catalogSelection ?? currentPlan?.catalogSelection ?? null;
  const catalogModules = data?.journey?.modules ?? [];
  const detailHref = catalogSelection ? catalogPathHref(catalogSelection.catalogKey, catalogSelection.catalogVersion, '/dashboard/activity', catalogSelection) : null;
  return <section className="space-y-5">
    <p className="text-sm text-muted-foreground">Đọc nội dung, tự luyện, đánh giá chính thức và chứng chỉ có ý nghĩa riêng. Tự luyện không tự xác nhận mastery.</p>
    {error && <div role="alert" className="space-y-2"><p>{error}</p><Button variant="outline" onClick={() => setRevision((value) => value + 1)}>Tải lại hoạt động</Button></div>}
    {!data && !error && <p role="status">Đang tải hoạt động…</p>}
    {data && <>
      {data.partial && <p role="status">Một phần lịch sử tự luyện chưa tải được. <button className="underline" onClick={() => setRevision((value) => value + 1)}>Thử lại</button></p>}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Lịch sử lộ trình</h2>
        {data.goals.length === 0 ? <p>Chưa có lộ trình đã lưu.</p> : <ul className="divide-y">{data.goals.map((goal) => {
          const selection = goal.catalogSelection;
          const title = selection ? selection.title : goal.targetOutcome || goal.topicKey || learningGoalLabel(goal.goalId);
          const version = selection ? `bản ${selection.catalogVersion}` : goal.packLifecycle ? `${goal.packLifecycle.title} · bản ${goal.packLifecycle.version}` : goal.packVersionId ? 'Phiên bản kiến thức đã ghim' : 'Lộ trình trước đây';
          const mode = selection ? selection.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn' : null;
          const status = goal.status === 'ACTIVE' ? 'Đang học' : learningLifecycleLabel(goal.status);
          const lifecycle = goal.catalogLifecycle;
          const warning = lifecycle?.status === 'WITHDRAWN' ? lifecycle.notice || 'Phiên bản đã được rút; lịch sử và tự luyện cũ được giữ.' : lifecycle?.status === 'RETIRED' ? lifecycle.notice || 'Phiên bản đã ngừng nhận lựa chọn mới; lịch sử vẫn được giữ.' : lifecycle?.status === 'MISSING' ? 'Không tìm thấy đúng phiên bản; không tự thay bằng bản mới.' : null;
          const href = selection ? catalogPathHref(selection.catalogKey, selection.catalogVersion, '/dashboard/activity', selection) : null;
          return <li key={goal.id} className="space-y-1 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{title} · {status}</p><p className="text-sm text-muted-foreground">{[mode, version, lifecycle?.status && lifecycle.status !== 'PUBLISHED' ? learningLifecycleLabel(lifecycle.status) : null].filter(Boolean).join(' · ')}</p></div>{href && <Link href={href} className="text-sm font-semibold text-primary underline">Xem phiên bản</Link>}</div>{warning && <p role="status" className="text-xs text-amber-800">{warning}</p>}</li>;
        })}</ul>}
        <Link href="/learning-packs?mode=KNOWLEDGE" className="text-primary underline">Xem và chọn lộ trình học</Link>
      </div>
      {catalogSelection && <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Tiến trình tự luyện trong lộ trình hiện tại</h2>{detailHref && <Link href={detailHref} className="text-sm text-primary underline">Mở lộ trình</Link>}</div>
        <p className="text-sm text-muted-foreground">{catalogSelection.title} · bản {catalogSelection.catalogVersion}. Tiến trình được tính theo đúng catalog và nội dung đã ghim.</p>
        {catalogModules.length === 0 ? <p>Chưa tải được tiến trình mô-đun hiện tại.</p> : <ul className="divide-y">{catalogModules.map((module) => <li key={module.key} className="py-3"><p className="font-semibold">{module.title}</p><p className="mt-1 text-sm text-muted-foreground">{module.status === 'PLANNED' ? 'Đang lên nội dung' : module.status === 'UNAVAILABLE' ? 'Hiện không khả dụng' : module.progression === 'SELF_CHECK_RECORDED' ? 'Đã tự kiểm tra' : module.progression === 'NEEDS_REVISIT' ? 'Cần xem lại' : module.progression === 'IN_PROGRESS' ? 'Đang học' : 'Chưa bắt đầu'}{module.totalAttempts > 0 ? ` · ${module.attempted}/${module.totalAttempts} câu tự luyện` : ''}</p></li>)}</ul>}
      </div>}
      <div className="space-y-3"><h2 className="text-lg font-semibold">Lượt tự luyện gần đây</h2>{data.attempts.length === 0 ? <p>Chưa có lượt tự luyện được tải trong lộ trình hiện tại.</p> : <ul className="divide-y">{data.attempts.map((attempt) => <li key={attempt.id} className="py-3"><p>{attempt.unitKey} · {attempt.isCorrect ? 'Tự báo đã đúng' : 'Cần xem lại'}</p><p className="text-sm text-muted-foreground">{new Date(attempt.attemptedAt).toLocaleString('vi-VN')} · Phản hồi tự luyện, không phải điểm đánh giá chính thức</p></li>)}</ul>}</div>
    </>}
    <div className="flex flex-wrap gap-4"><Link href="/dashboard/courses" className="text-primary underline">Tiến độ trong nội dung Creator</Link><Link href="/dashboard/certificates" className="text-primary underline">Chứng chỉ theo chính sách khóa học</Link></div>
  </section>;
}
