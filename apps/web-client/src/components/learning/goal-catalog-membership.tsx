'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getGoalHistoryAction, getPublicLearningPathCatalogAction } from '@/app/actions/learning';
import type { LearningPathCatalogDto } from '@lms/types';
import { catalogContainsPinnedPack, catalogPathHref } from '@/lib/learning-path-catalog-ui';
import { Button } from '@/components/ui/button';

type Goal = NonNullable<Awaited<ReturnType<typeof getGoalHistoryAction>>['data']>[number];

export function GoalCatalogMembership({ userId }: { userId: string }) {
  const [snapshot, setSnapshot] = useState<{ userId: string; goals: Goal[]; paths: LearningPathCatalogDto[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([getGoalHistoryAction(userId), getPublicLearningPathCatalogAction()]).then(([goals, paths]) => {
      if (!active) return;
      if (!goals.success || !goals.data || !paths.success || !paths.data) { setFailed(true); return; }
      setFailed(false);
      setSnapshot({ userId, goals: goals.data, paths: paths.data });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [userId, revision]);
  const data = snapshot?.userId === userId ? snapshot : null;
  return <section className="space-y-3 rounded-2xl border border-border bg-white p-5" aria-labelledby="goal-catalog-title">
    <h2 id="goal-catalog-title" className="text-lg font-semibold">Lộ trình có nội dung trong mục tiêu đã lưu</h2>
    <p className="text-sm text-muted-foreground">Liên kết dựa trên đúng phiên bản kiến thức đã ghim. Mục tiêu vẫn lưu một gói kiến thức; liên kết không lưu tiến trình toàn lộ trình hoặc chuyển bằng chứng sang phiên bản mới.</p>
    {failed ? <div role="status"><p>Chưa đối chiếu được danh mục với lịch sử mục tiêu.</p><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Thử đối chiếu lại</Button></div> : !data ? <p role="status">Đang đối chiếu lộ trình…</p> : data.goals.length === 0 ? <p className="text-sm">Chọn mục tiêu bên trên để lưu phiên bản kiến thức.</p> : <ul className="space-y-3">{data.goals.map(goal => {
      const matches = data.paths.filter(path => catalogContainsPinnedPack(path, goal.packVersionId));
      return <li key={goal.id} data-goal-plan-id={goal.id} className="space-y-1"><p className="text-sm font-semibold">{goal.targetOutcome || goal.topicKey || goal.goalId} · {goal.status === 'ACTIVE' ? 'Đang học' : 'Lịch sử'}</p>{matches.length === 0 ? <p className="text-sm text-muted-foreground">Phiên bản kiến thức đã lưu chưa nằm trong danh mục hiện tại; lịch sử được giữ nguyên.</p> : <ul className="flex flex-wrap gap-3">{matches.map(path => <li key={path.key}><Link className="text-sm text-primary underline" href={catalogPathHref(path.key, path.version.version, '/dashboard/paths')}>{path.version.titleVi || path.version.title} · bản {path.version.version}</Link></li>)}</ul>}</li>;
    })}</ul>}
  </section>;
}
