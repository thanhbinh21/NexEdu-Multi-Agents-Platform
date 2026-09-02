'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BrainCircuit, CheckCircle2, Clock3, Route, Send, Sparkles } from 'lucide-react';
import {
  answerSpacedReviewAction,
  getLearningPathsAction,
  getNextRecommendationAction,
  getPracticalTasksAction,
  getSpacedReviewQueueAction,
  submitPracticalTaskAction,
  type LearningPathDto,
  type PracticalTaskDto,
  type SpacedReviewItemDto,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { LearningGoalId } from './goal-onboarding';

const labels: Record<string, string> = {
  SET_GOAL: 'Chọn goal',
  CHOOSE_PATH: 'Chọn curated path',
  CONTINUE_LEARNING: 'Tiếp tục học',
  SPACED_REVIEW: 'Ôn tập đến hạn',
  REVIEW_PRACTICE: 'Chờ review bài thực hành',
};

export function LearningFoundationPanel({ userId, goalId }: { userId: string; goalId?: LearningGoalId }) {
  const [recommendation, setRecommendation] = useState<{ action: string; reason: string } | null>(null);
  const [paths, setPaths] = useState<LearningPathDto[]>([]);
  const [tasks, setTasks] = useState<PracticalTaskDto[]>([]);
  const [reviews, setReviews] = useState<SpacedReviewItemDto[]>([]);
  const [selectedTask, setSelectedTask] = useState<PracticalTaskDto | null>(null);
  const [submission, setSubmission] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [topicKey, setTopicKey] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([getNextRecommendationAction(), getLearningPathsAction(goalId), getPracticalTasksAction(goalId), getSpacedReviewQueueAction()]).then(([next, pathResult, taskResult, reviewResult]) => {
      if (!active) return;
      if (next.success && next.data) setRecommendation(next.data);
      if (pathResult.success && pathResult.data) setPaths(pathResult.data);
      if (taskResult.success && taskResult.data) {
        setTasks(taskResult.data);
        setSelectedTask(taskResult.data[0] ?? null);
      }
      if (reviewResult.success && reviewResult.data) setReviews(reviewResult.data);
    });
    return () => { active = false; };
  }, [goalId, userId]);

  const topics = [...new Map(paths.filter((path) => path.topicKey).map((path) => [path.topicKey!, path.title])).entries()];
  const selectedTopicKey = topics.some(([key]) => key === topicKey) ? topicKey : '';
  const visiblePaths = selectedTopicKey ? paths.filter((path) => path.topicKey === selectedTopicKey) : paths;
  const firstPath = visiblePaths[0];
  const firstReview = reviews[0];
  const canSubmit = Boolean(selectedTask && submission.trim().length >= 10 && !busy);

  const submit = async () => {
    if (!selectedTask || !canSubmit) return;
    setBusy(true);
    const result = await submitPracticalTaskAction(selectedTask.id, { textContent: submission.trim() });
    setMessage(result.success ? 'Đã gửi bài thực hành; chờ Instructor review.' : result.message);
    if (result.success) setSubmission('');
    setBusy(false);
  };

  const answerReview = async (isCorrect: boolean) => {
    if (!firstReview || busy) return;
    setBusy(true);
    const result = await answerSpacedReviewAction(firstReview.id, isCorrect);
    if (result.success) setReviews((current) => current.slice(1));
    setMessage(result.success ? 'Đã cập nhật lịch ôn tập.' : result.message);
    setBusy(false);
  };

  return (
    <Card className="rounded-2xl border-slate-200 bg-white/80 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-primary"><Sparkles className="size-5" /><CardTitle className="text-lg">Learning foundation</CardTitle></div>
            <CardDescription className="mt-1">Goal → skill → path → practice → evidence, có giải thích.</CardDescription>
          </div>
          {recommendation && <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{labels[recommendation.action] ?? recommendation.action}</span>}
        </div>
        {recommendation && <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700"><strong>Next best action:</strong> {recommendation.reason}</p>}
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Route className="size-4 text-primary" /><p className="text-sm font-bold">Curated paths</p></div>
        {topics.length > 0 && <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><span className="sr-only">Chá»n topic há»c táº­p</span><select aria-label="Chá»n topic há»c táº­p" value={selectedTopicKey} onChange={(event) => setTopicKey(event.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"><option value="">Táº¥t cáº£ topic</option>{topics.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select></label>}
          </div>
          {firstPath ? <div className="mt-3 space-y-3">
            <div><p className="font-bold text-slate-800">{firstPath.title}</p><p className="text-xs text-muted-foreground">{firstPath.description}</p></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {firstPath.items.slice(0, 4).map((item) => <div key={item.id} className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-bold text-slate-500">Bước {item.order}</p><p className="mt-1 text-sm font-semibold text-slate-800">{item.course.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.skillKeys.join(' · ')}</p><span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700"><Clock3 className="size-3" />{item.course.freshness?.status ?? 'UNKNOWN'}</span><Link href={`/courses/${item.course.slug}${firstPath.topicKey ? `?topicKey=${encodeURIComponent(firstPath.topicKey)}` : ''}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">Mở topic <ArrowRight className="size-3" /></Link></div>)}
            </div>
          </div> : <p className="mt-3 text-sm text-muted-foreground">Chưa có path phù hợp; hãy lưu goal để bắt đầu.</p>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2"><BrainCircuit className="size-4 text-primary" /><p className="text-sm font-bold">Spaced retrieval</p></div>
          {firstReview ? <div className="mt-3"><p className="text-sm font-semibold text-slate-800">{firstReview.prompt}</p><p className="mt-1 text-xs text-muted-foreground">Skill: {firstReview.skillKey}</p><div className="mt-4 flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => void answerReview(false)}>Chưa nhớ</Button><Button size="sm" disabled={busy} onClick={() => void answerReview(true)}><CheckCircle2 className="size-4" /> Nhớ</Button></div></div> : <p className="mt-3 text-sm text-muted-foreground">Review queue đang trống.</p>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Send className="size-4 text-primary" /><p className="text-sm font-bold">Practical task</p></div>{tasks.length > 1 && <select className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs" value={selectedTask?.id ?? ''} onChange={(event) => setSelectedTask(tasks.find((task) => task.id === event.target.value) ?? null)}>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select>}</div>
          {selectedTask ? <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><div><p className="font-semibold text-slate-800">{selectedTask.title}</p><p className="mt-1 text-sm text-muted-foreground">{selectedTask.brief}</p><p className="mt-2 text-xs font-medium text-slate-500">Rubric: {selectedTask.rubric.map((item) => item.label).join(' · ')}</p><textarea aria-label="Nội dung bài thực hành" value={submission} onChange={(event) => setSubmission(event.target.value)} placeholder="Mô tả cách bạn giải quyết task (ít nhất 10 ký tự)…" className="mt-3 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /></div><Button type="button" className="rounded-xl" disabled={!canSubmit} onClick={() => void submit()}>Gửi evidence <ArrowRight className="size-4" /></Button></div> : <p className="mt-3 text-sm text-muted-foreground">Chưa có task được publish cho goal này.</p>}
          {message && <p className="mt-3 text-xs font-medium text-muted-foreground" role="status">{message}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
