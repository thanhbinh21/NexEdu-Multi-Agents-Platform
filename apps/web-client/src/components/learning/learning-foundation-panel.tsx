'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BrainCircuit, CheckCircle2, Clock3, Route, Send, Sparkles } from 'lucide-react';
import {
  answerSpacedReviewAction,
  createLearnerPathAction,
  getLearningPathsAction,
  getLearningPathVersionsAction,
  getCurrentKnowledgeStateAction,
  getNextRecommendationAction,
  getPracticalTasksAction,
  getSpacedReviewQueueAction,
  submitPracticalTaskAction,
  type LearningPathDto,
  type LearningPathVersionDto,
  type PracticalTaskDto,
  type SpacedReviewItemDto,
  type KnowledgeStateDto,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { LearningGoalId } from './goal-onboarding';

const LEARNING_FOUNDATION_ENABLED = process.env.NEXT_PUBLIC_LEARNING_FOUNDATION_ENABLED !== 'false';

const labels: Record<string, string> = {
  NEEDS_REVISION: 'Cần hoàn thiện evidence',
  RETRIEVAL_DUE: 'Ôn tập đến hạn',
  RESUME_UNIT: 'Tiếp tục học',
  PRACTICAL_TASK: 'Thực hành',
  BLOCKING_GAP: 'Skill gap ưu tiên',
  NEXT_CURATED_UNIT: 'Unit tiếp theo',
  SELECT_PATH: 'Chọn curated path',
  SET_GOAL: 'Chọn goal',
  CHOOSE_PATH: 'Chọn curated path',
  CONTINUE_LEARNING: 'Tiếp tục học',
  SPACED_REVIEW: 'Ôn tập đến hạn',
  REVIEW_PRACTICE: 'Chờ review bài thực hành',
};

export function LearningFoundationPanel({ userId, goalId }: { userId: string; goalId?: LearningGoalId }) {
  const [recommendation, setRecommendation] = useState<{ action: string; reason: string } | null>(null);
  const [paths, setPaths] = useState<LearningPathDto[]>([]);
  const [versionedPaths, setVersionedPaths] = useState<LearningPathVersionDto[]>([]);
  const [selectedVersionedPathId, setSelectedVersionedPathId] = useState('');
  const [tasks, setTasks] = useState<PracticalTaskDto[]>([]);
  const [reviews, setReviews] = useState<SpacedReviewItemDto[]>([]);
  const [reviewAttemptKey, setReviewAttemptKey] = useState('');
  const [selectedTask, setSelectedTask] = useState<PracticalTaskDto | null>(null);
  const [submission, setSubmission] = useState('');
  const [reviewResponse, setReviewResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [topicKey, setTopicKey] = useState('');
  const [knowledgeState, setKnowledgeState] = useState<KnowledgeStateDto | null>(null);

  useEffect(() => {
    let active = true;
    if (!LEARNING_FOUNDATION_ENABLED) return () => { active = false; };
    void Promise.all([getNextRecommendationAction(), getLearningPathsAction(goalId), getLearningPathVersionsAction(goalId), getPracticalTasksAction(goalId), getSpacedReviewQueueAction(), getCurrentKnowledgeStateAction()]).then(([next, pathResult, versionedPathResult, taskResult, reviewResult, knowledgeResult]) => {
      if (!active) return;
      if (next.success && next.data) setRecommendation(next.data);
      if (pathResult.success && pathResult.data) setPaths(pathResult.data);
      if (versionedPathResult.success && versionedPathResult.data) {
        setVersionedPaths(versionedPathResult.data);
        setSelectedVersionedPathId(versionedPathResult.data[0]?.id ?? '');
      }
      if (taskResult.success && taskResult.data) {
        setTasks(taskResult.data);
        setSelectedTask(taskResult.data[0] ?? null);
      }
      if (reviewResult.success && reviewResult.data) {
        setReviews(reviewResult.data);
        setReviewAttemptKey(reviewResult.data[0] ? `review:${reviewResult.data[0].id}:${crypto.randomUUID()}` : '');
      }
      if (knowledgeResult.success && knowledgeResult.data) setKnowledgeState(knowledgeResult.data);
    });
    return () => { active = false; };
  }, [goalId, userId]);

  if (!LEARNING_FOUNDATION_ENABLED) return null;

  const topics = [...new Map(paths.filter((path) => path.topicKey).map((path) => [path.topicKey!, path.title])).entries()];
  const selectedTopicKey = topics.some(([key]) => key === topicKey) ? topicKey : '';
  const visiblePaths = selectedTopicKey ? paths.filter((path) => path.topicKey === selectedTopicKey) : paths;
  const firstPath = visiblePaths[0];
  const firstReview = reviews[0];
  const latestSubmission = selectedTask?.submissions?.[0] ?? null;
  const canSubmit = Boolean(selectedTask && submission.trim().length >= 10 && !busy);

  const submit = async () => {
    if (!selectedTask || !canSubmit) return;
    setBusy(true);
    const result = await submitPracticalTaskAction(selectedTask.id, { textContent: submission.trim() });
    setMessage(result.success ? 'Đã gửi bài thực hành; chờ Instructor review.' : result.message);
    if (result.success) {
      setSubmission('');
      if (result.data) {
        setTasks((current) => current.map((task) => task.id === selectedTask.id ? { ...task, submissions: [result.data!, ...(task.submissions ?? []).slice(0, 4)] } : task));
        setSelectedTask((current) => current ? { ...current, submissions: [result.data!, ...(current.submissions ?? []).slice(0, 4)] } : current);
      }
    }
    setBusy(false);
  };

  const answerReview = async () => {
    if (!firstReview || !reviewResponse.trim() || !reviewAttemptKey || busy) return;
    setBusy(true);
    const result = await answerSpacedReviewAction(firstReview.id, reviewResponse.trim(), reviewAttemptKey);
    if (result.success) {
      setReviews((current) => current.slice(1));
      setReviewAttemptKey(reviews[1] ? `review:${reviews[1].id}:${crypto.randomUUID()}` : '');
      setReviewResponse('');
      const grading = result.data?.grading;
      setMessage(grading
        ? grading.serverGraded
          ? `${grading.isCorrect ? 'Đúng' : 'Chưa đúng'} · ${grading.attemptType} · lịch tiếp theo: ${grading.nextDueAt ? new Date(grading.nextDueAt).toLocaleString() : 'không reschedule'}`
          : 'Response đã được ghi nhưng item này không có answer key để server verify.'
        : 'Đã cập nhật lịch ôn tập.');
    }
    if (!result.success) setMessage(result.message);
    setBusy(false);
  };

  const activateVersionedPath = async () => {
    if (!selectedVersionedPathId || busy) return;
    setBusy(true);
    const result = await createLearnerPathAction(selectedVersionedPathId);
    setMessage(result.success ? 'Đã kích hoạt learner path theo version và entitlement hiện tại.' : result.message);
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
        <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 lg:col-span-3">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">Knowledge state theo goal</p>{knowledgeState?.revision && <span className="text-[11px] font-medium text-slate-500">revision {knowledgeState.revision.slice(0, 10)}</span>}</div>
          {knowledgeState?.status === 'NEEDS_PUBLISHED_PACK' && <p className="mt-2 text-sm text-amber-800">Goal hiện chưa pin published pack có structured requirements.</p>}
          {knowledgeState?.status === 'NO_ACTIVE_GOAL' && <p className="mt-2 text-sm text-muted-foreground">Chọn goal để bắt đầu tính knowledge state.</p>}
          {knowledgeState?.status === 'READY' && <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">{knowledgeState.projections.map((claim) => <div key={claim.claimKey} className="rounded-lg border border-white/80 bg-white/80 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">{claim.claimKey}</p><span className="text-[11px] font-bold text-primary">{claim.state}</span></div><p className="mt-1 text-xs text-slate-600">{claim.description}</p><p className="mt-2 text-[11px] text-slate-500">{claim.reasonCodes.length > 0 ? claim.reasonCodes.join(' · ') : 'Đã có evidence phù hợp'}</p></div>)}</div>}
        </div>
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
          {versionedPaths.length > 0 && <div className="mt-4 rounded-xl border border-primary/15 bg-primary/5 p-3"><p className="text-xs font-bold uppercase tracking-wide text-primary">Versioned learner path</p><div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center"><select aria-label="Chọn versioned learner path" value={selectedVersionedPathId} onChange={(event) => setSelectedVersionedPathId(event.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs">{versionedPaths.map((path) => <option key={path.id} value={path.id}>{path.title} · v{path.version}</option>)}</select><Button size="sm" variant="outline" disabled={busy || !selectedVersionedPathId} onClick={() => void activateVersionedPath()}>Activate path</Button></div><p className="mt-2 text-[11px] text-muted-foreground">Framework v{versionedPaths.find((path) => path.id === selectedVersionedPathId)?.frameworkVersion ?? '—'} · server sẽ kiểm tra prerequisite, entitlement và lifecycle.</p></div>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2"><BrainCircuit className="size-4 text-primary" /><p className="text-sm font-bold">Spaced retrieval</p></div>
          {firstReview ? <div className="mt-3"><p className="text-sm font-semibold text-slate-800">{firstReview.prompt}</p><p className="mt-1 text-xs text-muted-foreground">Skill: {firstReview.skillKey} · Purpose: {firstReview.purpose ?? 'TRAINING'} · policy {firstReview.schedulerVersion ?? 'fixed-v2'}</p><label className="mt-3 block text-xs font-semibold text-slate-600" htmlFor="retrieval-response">Câu trả lời của bạn</label><textarea id="retrieval-response" value={reviewResponse} onChange={(event) => setReviewResponse(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-200 p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /><Button size="sm" className="mt-3" disabled={busy || !reviewResponse.trim()} onClick={() => void answerReview()}><CheckCircle2 className="size-4" /> Gửi câu trả lời</Button></div> : <p className="mt-3 text-sm text-muted-foreground">Review queue đang trống.</p>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Send className="size-4 text-primary" /><p className="text-sm font-bold">Practical task</p></div>{tasks.length > 1 && <select className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs" value={selectedTask?.id ?? ''} onChange={(event) => setSelectedTask(tasks.find((task) => task.id === event.target.value) ?? null)}>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select>}</div>
          {selectedTask ? <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><div><p className="font-semibold text-slate-800">{selectedTask.title}</p><p className="mt-1 text-sm text-muted-foreground">{selectedTask.brief}</p><p className="mt-2 text-xs font-medium text-slate-500">Definition {selectedTask.definitionVersion ?? 'v1'} · rubric {selectedTask.rubricVersion ?? 'v1'} · {latestSubmission ? `Attempt ${latestSubmission.attemptNumber} · ${latestSubmission.status}${latestSubmission.score !== null ? ` · ${latestSubmission.score}/100` : ''}` : 'Chưa submit'}</p>{latestSubmission?.reviewNotes && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Feedback: {latestSubmission.reviewNotes}</p>}<p className="mt-2 text-xs font-medium text-slate-500">Rubric: {selectedTask.rubric.map((item) => item.label).join(' · ')}</p><textarea aria-label="Nội dung bài thực hành" value={submission} onChange={(event) => setSubmission(event.target.value)} placeholder="Mô tả cách bạn giải quyết task (ít nhất 10 ký tự)…" className="mt-3 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /></div><Button type="button" className="rounded-xl" disabled={!canSubmit} onClick={() => void submit()}>Gửi evidence <ArrowRight className="size-4" /></Button></div> : <p className="mt-3 text-sm text-muted-foreground">Chưa có task được publish cho goal này.</p>}
          {message && <p className="mt-3 text-xs font-medium text-muted-foreground" role="status">{message}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
