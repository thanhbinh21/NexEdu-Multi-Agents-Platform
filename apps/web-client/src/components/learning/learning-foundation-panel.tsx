'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BrainCircuit, CheckCircle2, Clock3, Route, Send, Sparkles } from 'lucide-react';
import {
  answerSpacedReviewAction,
  getLearningPathsAction,
  getCurrentKnowledgeStateAction,
  getCurrentLearningJourneyAction,
  getPracticalTasksAction,
  getSpacedReviewQueueAction,
  submitPracticalTaskAction,
  type LearningPathDto,
  type PracticalTaskDto,
  type SpacedReviewItemDto,
  type KnowledgeStateDto,
  type GoalJourneyDto,
} from '@/app/actions/learning';
import type { ApiResponse } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { LearningGoalId } from './goal-onboarding';
import { useObservationHeartbeat } from '@/hooks/use-observation-heartbeat';
import { AssessmentPanel } from './assessment-panel';
import { buildLearningUnitHref, getGoalJourneyContextKey, getJourneyStatusCopy } from '@/lib/goal-journey';

const LEARNING_FOUNDATION_ENABLED = process.env.NEXT_PUBLIC_LEARNING_FOUNDATION_ENABLED !== 'false';

export function LearningFoundationPanel({ userId, goalId, refreshKey = 0 }: { userId: string; goalId?: LearningGoalId; refreshKey?: number }) {
  const [paths, setPaths] = useState<LearningPathDto[]>([]);
  const [tasks, setTasks] = useState<PracticalTaskDto[]>([]);
  const [reviews, setReviews] = useState<SpacedReviewItemDto[]>([]);
  const [reviewAttemptKey, setReviewAttemptKey] = useState('');
  const [selectedTask, setSelectedTask] = useState<PracticalTaskDto | null>(null);
  const [submission, setSubmission] = useState('');
  const [submissionAttemptKey, setSubmissionAttemptKey] = useState('');
  const [reviewResponse, setReviewResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [topicKey, setTopicKey] = useState('');
  const [knowledgeState, setKnowledgeState] = useState<KnowledgeStateDto | null>(null);
  const [journey, setJourney] = useState<GoalJourneyDto | null>(null);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [supportingError, setSupportingError] = useState<string | null>(null);
  const [journeyReloadKey, setJourneyReloadKey] = useState(0);
  const [supportingReloadKey, setSupportingReloadKey] = useState(0);
  const journeyContextKey = getGoalJourneyContextKey(journey);

  useEffect(() => {
    let active = true;
    if (!LEARNING_FOUNDATION_ENABLED) return () => { active = false; };
    const loadJourney = async () => {
      await Promise.resolve();
      if (!active) return;
      setJourney(null);
      setJourneyError(null);
      try {
        const result = await getCurrentLearningJourneyAction();
      if (!active) return;
      if (result.success && result.data) {
        setJourney(result.data);
        return;
      }
      setJourneyError(result.message || 'Không thể tải hành trình học hiện tại.');
      } catch {
      if (active) setJourneyError('Không thể kết nối tới dịch vụ học tập.');
      }
    };
    void loadJourney();
    return () => { active = false; };
  }, [goalId, journeyReloadKey, refreshKey, userId]);

  useEffect(() => {
    let active = true;
    const loadSupporting = async () => {
      await Promise.resolve();
      if (!active) return;
      setPaths([]);
      setTasks([]);
      setReviews([]);
      setKnowledgeState(null);
      setSelectedTask(null);
      setReviewAttemptKey('');
      setSubmissionAttemptKey('');
      setSupportingError(null);

      if (!journey || journey.status !== 'READY') return;

      const activeGoalId = journey.goalId ?? goalId;
      if (!activeGoalId) return;

      const apply = <T,>(
      result: PromiseSettledResult<ApiResponse<T>>,
      onValue: (value: T) => void,
    ) => {
      if (result.status === 'fulfilled' && result.value.success && result.value.data != null) {
        onValue(result.value.data);
        return;
      }
      const errorMessage = result.status === 'fulfilled'
        ? result.value.message
        : 'Không thể kết nối tới dịch vụ học tập.';
      setSupportingError(errorMessage || 'Không thể tải đầy đủ dữ liệu hỗ trợ.');
    };

      const [pathsResult, tasksResult, reviewsResult, knowledgeResult] = await Promise.allSettled([
      getLearningPathsAction(activeGoalId),
      getPracticalTasksAction(activeGoalId),
      getSpacedReviewQueueAction(),
      getCurrentKnowledgeStateAction(journey.goalPlanId ?? undefined),
      ]);
      if (!active) return;
      apply(pathsResult, setPaths);
      apply(tasksResult, (value) => {
        setTasks(value);
        setSelectedTask(value[0] ?? null);
      });
      apply(reviewsResult, (value) => {
        setReviews(value);
        setReviewAttemptKey(value[0] ? `review:${value[0].id}:${crypto.randomUUID()}` : '');
      });
      apply(knowledgeResult, setKnowledgeState);
    };
    void loadSupporting();

    return () => { active = false; };
  }, [goalId, journeyContextKey, journey?.goalId, journey?.goalPlanId, journey?.status, supportingReloadKey]);

  const targetReviewId = journey?.nextAction.targetType === 'RETRIEVAL_ITEM' ? journey.nextAction.targetId : null;
  const firstReview = targetReviewId ? reviews.find((review) => review.id === targetReviewId) : undefined;
  const targetPracticeId = journey?.nextAction.targetType === 'PRACTICAL_TASK'
    ? journey.nextAction.targetId
    : null;
  const targetKnowledgeCheckId = journey?.nextAction.action === 'TAKE_KNOWLEDGE_CHECK'
    ? journey.nextAction.targetId
    : null;
  const targetSubmissionId = journey?.nextAction.targetType === 'PRACTICAL_SUBMISSION'
    ? journey.nextAction.targetId
    : null;
  const targetTask = targetSubmissionId
    ? tasks.find((task) => task.submissions?.some((candidate) => candidate.id === targetSubmissionId))
    : targetPracticeId
      ? tasks.find((task) => task.id === targetPracticeId)
      : null;
  const hasCanonicalPracticeTarget = journey?.nextAction.action === 'START_PRACTICE'
    || journey?.nextAction.action === 'REVISE_PRACTICE';
  const activeTask = hasCanonicalPracticeTarget ? targetTask : selectedTask;
  const missingCanonicalTarget = Boolean(journey?.status === 'READY' && (
    (journey.nextAction.action === 'LEARN_UNIT' && !journey.nextAction.targetId)
    || ((journey.nextAction.action === 'VERIFY_CLAIM' || journey.nextAction.action === 'RETRIEVAL_DUE') && !firstReview)
    || (hasCanonicalPracticeTarget && !activeTask)
    || (journey.nextAction.action === 'TAKE_KNOWLEDGE_CHECK' && !targetKnowledgeCheckId)
  ));

  // Active effort instrumentation on current learning activity (Finding 5)
  // Only attribute to PRACTICAL_TASK if journey is actively on practice or user is actively typing submission
  const isPracticing = Boolean((hasCanonicalPracticeTarget && activeTask) || (submission.trim().length > 0 && selectedTask));
  const isRetrieving = Boolean(!isPracticing && firstReview && journey?.nextAction.targetType === 'RETRIEVAL_ITEM');
  const isStudyingUnit = Boolean(!isPracticing && !isRetrieving && journey?.nextAction.targetType === 'LEARN_UNIT');

  const currentTargetType: 'PRACTICAL_TASK' | 'RETRIEVAL' | 'UNIT' = isPracticing
    ? 'PRACTICAL_TASK'
    : isRetrieving
      ? 'RETRIEVAL'
      : 'UNIT';
  const currentTargetId = isPracticing
    ? (activeTask?.id ?? selectedTask?.id ?? '')
    : isRetrieving
      ? (firstReview?.id ?? '')
      : isStudyingUnit
        ? (journey?.nextAction.targetId ?? '')
        : '';

  useObservationHeartbeat({
    targetType: currentTargetType,
    targetId: currentTargetId,
    goalPlanId: journey?.goalPlanId ?? undefined,
    enabled: Boolean(currentTargetId),
  });

  if (!LEARNING_FOUNDATION_ENABLED) return null;

  const topics = [...new Map(paths.filter((path) => path.topicKey).map((path) => [path.topicKey!, path.title])).entries()];
  const selectedTopicKey = topics.some(([key]) => key === topicKey) ? topicKey : '';
  const visiblePaths = selectedTopicKey ? paths.filter((path) => path.topicKey === selectedTopicKey) : paths;
  const firstPath = visiblePaths[0];
  const journeyStateCopy = journey ? getJourneyStatusCopy(journey) : '';
  const latestSubmission = (targetSubmissionId
    ? activeTask?.submissions?.find((candidate) => candidate.id === targetSubmissionId)
    : activeTask?.submissions?.[0]) ?? null;
  const canSubmit = Boolean(activeTask && submission.trim().length >= 10 && !busy);

  const submit = async () => {
    if (!activeTask || !canSubmit) return;
    setBusy(true);
    try {
      const logicalKey = submissionAttemptKey || `practical:${activeTask.id}:${crypto.randomUUID()}`;
      if (!submissionAttemptKey) setSubmissionAttemptKey(logicalKey);
      const result = await submitPracticalTaskAction(activeTask.id, { textContent: submission.trim() }, logicalKey);
      setMessage(result.success ? 'Đã gửi bài thực hành; kết quả sẽ xuất hiện sau khi được phản hồi.' : result.message);
      if (result.success) {
        setSubmission('');
        setSubmissionAttemptKey('');
        if (result.data) {
          setTasks((current) => current.map((task) => task.id === activeTask.id ? { ...task, submissions: [result.data!, ...(task.submissions ?? []).slice(0, 4)] } : task));
          setSelectedTask((current) => current ? { ...current, submissions: [result.data!, ...(current.submissions ?? []).slice(0, 4)] } : current);
        }
        setJourneyReloadKey((current) => current + 1);
      }
    } catch {
      setMessage('Không thể gửi bài lúc này. Nội dung của bạn vẫn được giữ lại để thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const answerReview = async () => {
    if (!firstReview || !reviewResponse.trim() || !reviewAttemptKey || busy) return;
    setBusy(true);
    try {
      const result = await answerSpacedReviewAction(firstReview.id, reviewResponse.trim(), reviewAttemptKey);
      if (result.success) {
        const remaining = reviews.filter((review) => review.id !== firstReview.id);
        setReviews(remaining);
        setReviewAttemptKey(remaining[0] ? `review:${remaining[0].id}:${crypto.randomUUID()}` : '');
        setReviewResponse('');
        const grading = result.data?.grading;
        setMessage(grading
          ? grading.serverGraded
            ? `${grading.isCorrect ? 'Đúng' : 'Chưa đúng'} · ${grading.nextDueAt ? `lần ôn tiếp theo: ${new Date(grading.nextDueAt).toLocaleString()}` : 'đã ghi nhận kết quả'}`
            : 'Câu trả lời đã được ghi nhận; phần này sẽ được kiểm tra lại khi có đủ thông tin.'
          : 'Đã cập nhật lịch ôn tập.');
        setJourneyReloadKey((current) => current + 1);
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage('Không thể ghi nhận câu trả lời lúc này. Câu trả lời vẫn được giữ lại để thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rounded-3xl border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-primary"><Sparkles className="size-5" /><CardTitle className="text-lg">Mục tiêu hiện tại</CardTitle></div>
            <CardDescription className="mt-1">Biết mình đang hướng tới đâu, còn thiếu gì và bước tiếp theo nên làm.</CardDescription>
          </div>
        </div>
      </CardHeader>
      {journeyError && <div className="mx-6 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
        <span>{journeyError}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => setJourneyReloadKey((current) => current + 1)}>Thử lại hành trình</Button>
      </div>}
      {supportingError && <div className="mx-6 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">
        <span>Một số bảng phụ chưa tải được: {supportingError}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => setSupportingReloadKey((current) => current + 1)}>Thử lại bảng phụ</Button>
      </div>}
      <CardContent className="grid gap-4 lg:grid-cols-3">
        {journey && <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4 lg:col-span-3" data-testid="goal-journey">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Bước tiếp theo</p><p className="mt-1 text-sm font-bold text-slate-800">{journeyStateCopy}</p><p className="mt-1 text-xs text-slate-600">Khoảng {journey.nextAction.estimatedMinutes || 5} phút</p></div>
            {journey.nextAction.targetId && journey.nextAction.action === 'LEARN_UNIT' && <Link href={buildLearningUnitHref(journey.nextAction.targetId)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Mở bước tiếp theo <ArrowRight className="size-3" /></Link>}
            {(journey.nextAction.action === 'VERIFY_CLAIM' || journey.nextAction.action === 'RETRIEVAL_DUE') && firstReview && <a href={`#retrieval-practice-${firstReview.id}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Mở ôn tập <ArrowRight className="size-3" /></a>}
            {(journey.nextAction.action === 'START_PRACTICE' || journey.nextAction.action === 'REVISE_PRACTICE') && activeTask && <a href={`#practical-task-${activeTask.id}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Mở bài thực hành <ArrowRight className="size-3" /></a>}
            {targetKnowledgeCheckId && <a href={`#knowledge-check-${targetKnowledgeCheckId}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Làm bài kiểm tra ngắn <ArrowRight className="size-3" /></a>}
            {journey.nextAction.action === 'RESELECT_PACK' && <Link href="/dashboard#goal-onboarding" className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Chọn gói kiến thức <ArrowRight className="size-3" /></Link>}
          </div>
          {missingCanonicalTarget && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900" role="alert"><span>Target của bước tiếp theo chưa có trong dữ liệu hiện tại; không tự chọn tài nguyên khác.</span><Button type="button" size="sm" variant="outline" onClick={() => setJourneyReloadKey((current) => current + 1)}>Tải lại target</Button></div>}
        {journey.path && <div className="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-3">{journey.path.units.map((unit) => { const statusLabel = unit.status === 'SKIP' ? 'Đã nắm' : unit.status === 'BLOCKED' ? 'Chưa thể mở' : 'Nên học'; const statusReason = unit.status === 'SKIP' ? 'Phần này đã được tính vào những gì bạn biết.' : unit.status === 'BLOCKED' ? `Chưa thể mở: ${unit.reasonCodes.join(', ') || 'server chưa cho phép'}.` : 'Đây là phần phù hợp với mục tiêu hiện tại.'; return <div key={unit.key} className={`rounded-lg border p-3 ${unit.status === 'SKIP' ? 'border-emerald-200 bg-emerald-50/70' : unit.status === 'BLOCKED' ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-white'}`}><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">{unit.title}</p><span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{statusLabel}</span></div><p className="mt-1 text-[11px] text-slate-600">{statusReason}</p>{unit.status === 'KEEP' && <Link href={buildLearningUnitHref(unit.id)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">Mở phần học <ArrowRight className="size-3" /></Link>}</div>; })}</div>}
        </div>}
        <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 lg:col-span-3">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">Bạn đã hiểu gì</p></div>
          {knowledgeState?.status === 'NEEDS_PUBLISHED_PACK' && <p className="mt-2 text-sm text-amber-800">Mục tiêu này đang được chuẩn bị nội dung học phù hợp.</p>}
          {knowledgeState?.status === 'NO_ACTIVE_GOAL' && <p className="mt-2 text-sm text-muted-foreground">Chọn một mục tiêu để xem phần kiến thức phù hợp.</p>}
          {knowledgeState?.status === 'READY' && <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">{knowledgeState.projections.map((claim) => <div key={claim.claimKey} className="rounded-lg border border-white/80 bg-white/80 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">{claim.description}</p><span className="text-[11px] font-bold text-primary">{claim.state === 'VERIFIED' ? 'Đã kiểm chứng' : claim.state === 'DEMONSTRATED' ? 'Đã thể hiện' : claim.state === 'INSUFFICIENT' ? 'Cần kiểm tra thêm' : claim.state === 'CONFLICT' ? 'Cần xem lại' : 'Chưa kiểm tra'}</span></div><p className="mt-2 text-[11px] text-slate-500">{claim.state === 'UNKNOWN' ? 'Chưa có bằng chứng đủ để xác nhận phần này.' : claim.state === 'INSUFFICIENT' ? 'Hãy hoàn thành bước kiểm tra hoặc thực hành được đề xuất.' : claim.state === 'CONFLICT' ? 'Các kết quả hiện chưa thống nhất.' : 'Bạn có thể xem lại phần giải thích và phản hồi liên quan.'}</p></div>)}</div>}
        </div>
        {false && <div className="rounded-xl border border-slate-200 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Route className="size-4 text-primary" /><p className="text-sm font-bold">Nội dung tham khảo</p></div>
        {topics.length > 0 && <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><span className="sr-only">Chủ đề học tập</span><select aria-label="Chủ đề học tập" value={selectedTopicKey} onChange={(event) => setTopicKey(event.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"><option value="">Tất cả chủ đề</option>{topics.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select></label>}
          </div>
          {firstPath ? <div className="mt-3 space-y-3">
            <div><p className="font-bold text-slate-800">{firstPath.title}</p><p className="text-xs text-muted-foreground">{firstPath.description}</p></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {firstPath.items.slice(0, 4).map((item) => <div key={item.id} className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-bold text-slate-500">Phần {item.order}</p><p className="mt-1 text-sm font-semibold text-slate-800">{item.course.title}</p><span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700"><Clock3 className="size-3" />Nội dung được cập nhật theo chủ đề</span><Link href={`/courses/${item.course.slug}${firstPath.topicKey ? `?topicKey=${encodeURIComponent(firstPath.topicKey)}` : ''}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">Xem nội dung <ArrowRight className="size-3" /></Link></div>)}
            </div>
          </div> : <p className="mt-3 text-sm text-muted-foreground">Chưa có nội dung tham khảo phù hợp; hãy bắt đầu từ phần học được đề xuất ở trên.</p>}
        </div>}

        <div id={firstReview ? `retrieval-practice-${firstReview.id}` : 'retrieval-practice'} className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2"><BrainCircuit className="size-4 text-primary" /><p className="text-sm font-bold">Ôn tập để nhớ lâu</p></div>
        {firstReview ? <div className="mt-3"><p className="text-sm font-semibold text-slate-800">{firstReview.prompt}</p><p className="mt-1 text-xs text-muted-foreground">Ôn lại phần này để nhớ lâu hơn.</p><label className="mt-3 block text-xs font-semibold text-slate-600" htmlFor="retrieval-response">Câu trả lời của bạn</label><textarea id="retrieval-response" value={reviewResponse} onChange={(event) => setReviewResponse(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-200 p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /><Button size="sm" className="mt-3" disabled={busy || !reviewResponse.trim()} onClick={() => void answerReview()}><CheckCircle2 className="size-4" /> Gửi câu trả lời</Button></div> : <p className="mt-3 text-sm text-muted-foreground">Hôm nay chưa có phần nào cần ôn lại.</p>}
        </div>

        {targetKnowledgeCheckId && <div id={`knowledge-check-${targetKnowledgeCheckId}`} className="rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <AssessmentPanel assessmentVersionId={targetKnowledgeCheckId} onCompleted={() => setJourneyReloadKey((current) => current + 1)} />
        </div>}

        <div id={activeTask ? `practical-task-${activeTask.id}` : 'practical-task'} className="rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Send className="size-4 text-primary" /><p className="text-sm font-bold">Bài thực hành</p></div>{tasks.length > 1 && <select className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs" value={selectedTask?.id ?? ''} onChange={(event) => { setSelectedTask(tasks.find((task) => task.id === event.target.value) ?? null); setSubmission(''); setSubmissionAttemptKey(''); }}>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select>}</div>
          {activeTask ? <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><div><p className="font-semibold text-slate-800">{activeTask.title}</p><p className="mt-1 text-sm text-muted-foreground">{activeTask.brief}</p><p className="mt-2 text-xs font-medium text-slate-500">{latestSubmission ? `Lần nộp ${latestSubmission.attemptNumber} · ${latestSubmission.status === 'APPROVED' ? 'Đã được chấp nhận' : latestSubmission.status === 'NEEDS_REVISION' ? 'Cần chỉnh sửa' : 'Đang chờ phản hồi'}` : 'Chưa nộp'}</p>{latestSubmission?.reviewNotes && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Phản hồi: {latestSubmission.reviewNotes}</p>}<p className="mt-2 text-xs font-medium text-slate-500">Bạn sẽ được xem xét theo: {activeTask.rubric.map((item) => item.label).join(' · ')}</p><textarea aria-label="Nội dung bài thực hành" value={submission} onChange={(event) => setSubmission(event.target.value)} placeholder="Mô tả cách bạn giải quyết task (ít nhất 10 ký tự)…" className="mt-3 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /></div><Button type="button" className="rounded-xl" disabled={!canSubmit} onClick={() => void submit()}>Gửi bài thực hành <ArrowRight className="size-4" /></Button></div> : <p className="mt-3 text-sm text-muted-foreground">Chưa có bài thực hành phù hợp cho mục tiêu này.</p>}
          {message && <p className="mt-3 text-xs font-medium text-muted-foreground" role="status">{message}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
