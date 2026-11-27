'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BrainCircuit, CheckCircle2, Send, Sparkles } from 'lucide-react';
import {
  answerSpacedReviewAction,
  getCurrentGoalPlanAction,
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
  type GoalPlanDto,
  type GoalJourneyDto,
} from '@/app/actions/learning';
import type { ApiResponse } from '@/lib/server/api-client';
import { Button } from '@/components/ui/button';
import { formatDateTimeVi } from '@/lib/format';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SoftSelect } from '@/components/ui/soft-select';
import type { LearningGoalId } from './goal-onboarding';
import { useObservationHeartbeat } from '@/hooks/learning/use-observation-heartbeat';
import { AssessmentPanel } from './lesson/assessment-panel';
import { GoalResourceDiscovery } from './goal-resource-discovery';
import { buildLearningUnitHref, getGoalJourneyContextKey, getJourneyStatusCopy } from '@/lib/learning/goal-journey';
import { catalogPathHref } from '@/lib/learning/learning-path-catalog-ui';
import { withCreatorResourceReturnIntent } from '@/lib/return-intent';

const LEARNING_FOUNDATION_ENABLED = process.env.NEXT_PUBLIC_LEARNING_FOUNDATION_ENABLED !== 'false';

export function LearningFoundationPanel({ userId, goalId, refreshKey = 0, compact = false }: { userId: string; goalId?: LearningGoalId; refreshKey?: number; compact?: boolean }) {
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
  const [goalPlan, setGoalPlan] = useState<GoalPlanDto | null>(null);
  const [knowledgeState, setKnowledgeState] = useState<KnowledgeStateDto | null>(null);
  const [journey, setJourney] = useState<GoalJourneyDto | null>(null);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [supportingError, setSupportingError] = useState<string | null>(null);
  const [supportingLoading, setSupportingLoading] = useState(false);
  const [journeyReloadKey, setJourneyReloadKey] = useState(0);
  const [supportingReloadKey, setSupportingReloadKey] = useState(0);
  const journeyContextKey = getGoalJourneyContextKey(journey);
  const journeyStatus = journey?.status;
  const journeyMode = journey?.mode;
  const journeyGoalId = journey?.goalId;
  const journeyGoalPlanId = journey?.goalPlanId;
  const hasJourneyProgression = Boolean(journey?.progression);
  const journeyKnowledgeStateRevision = journey?.knowledgeStateRevision;
  const journeyClaims = journey?.claims;

  useEffect(() => {
    let active = true;
    if (!LEARNING_FOUNDATION_ENABLED) return () => { active = false; };
    const loadJourney = async () => {
      await Promise.resolve();
      if (!active) return;
      setJourney(null);
      setJourneyError(null);
      try {
        const result = await getCurrentLearningJourneyAction(undefined, false, undefined, userId);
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
      setGoalPlan(null);
      setSelectedTask(null);
      setReviewAttemptKey('');
      setSubmissionAttemptKey('');
      setSupportingError(null);
      setSupportingLoading(false);

      if (journeyStatus !== 'READY') return;
      if (journeyMode === 'CATALOG_SELECTION' || journeyMode === 'PERSONAL_PATH') return;
      if (hasJourneyProgression) {
        setKnowledgeState({ goalPlanId: journeyGoalPlanId ?? null, status: 'READY', revision: journeyKnowledgeStateRevision ?? null, projections: journeyClaims ?? [] });
        return;
      }

      const activeGoalId = journeyGoalId ?? goalId;
      if (!activeGoalId) return;
      setSupportingLoading(true);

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

      const [pathsResult, tasksResult, reviewsResult, knowledgeResult, goalPlanResult] = await Promise.allSettled([
      getLearningPathsAction(activeGoalId),
      getPracticalTasksAction(activeGoalId, userId),
      getSpacedReviewQueueAction(userId),
      getCurrentKnowledgeStateAction(journeyGoalPlanId ?? undefined, userId),
      getCurrentGoalPlanAction(userId),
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
      apply(goalPlanResult, setGoalPlan);
      setSupportingLoading(false);
    };
    void loadSupporting();

    return () => { active = false; };
  }, [goalId, hasJourneyProgression, journeyClaims, journeyContextKey, journeyGoalId, journeyGoalPlanId, journeyKnowledgeStateRevision, journeyMode, journeyStatus, supportingReloadKey, userId]);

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
  const missingCanonicalTarget = Boolean(journey?.status === 'READY' && !supportingLoading && !supportingError && (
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

  const packLifecycle = journey?.packLifecycle ?? null;
  const journeyStateCopy = journey?.availability === 'WITHDRAWN'
    ? 'Phiên bản đã bị rút. Lịch sử và lượt tự luyện cũ vẫn được giữ; hãy xem lý do và chọn phiên bản thay thế nếu phù hợp.'
    : journey?.availability === 'MISSING'
      ? 'Không tìm thấy phiên bản đã ghim. Lịch sử vẫn được giữ; tải lại danh sách mục tiêu để kiểm tra lựa chọn tiếp theo.'
      : journey ? getJourneyStatusCopy(journey) : '';
  const placement = journey?.placement;
  const placementActionCopy = placement && journey ? (() => {
    if (journey.progression) {
      return placement.entryMode === 'FOUNDATION_FIRST'
        ? 'Bắt đầu bằng mô hình nền tảng, rồi tự kiểm tra. Lịch sử tự luyện chọn bước tiếp theo trong phạm vi và phần tiên quyết đã ghim; không xác nhận mastery.'
        : 'Thử tự kiểm tra trước để biết phần cần đọc lại. Lượt tự luyện chọn bước tiếp theo trong phạm vi đã ghim; kinh nghiệm tự khai không xác nhận kiến thức.';
    }
    switch (journey.nextAction.action) {
      case 'LEARN_UNIT':
        return placement.entryMode === 'FOUNDATION_FIRST'
          ? 'Bạn chọn mới bắt đầu nên hành trình mở bằng phần nền tảng. Chỉ bằng chứng đã ghi nhận cho từng yêu cầu mới có thể cho phép bỏ qua phần tương ứng; kinh nghiệm tự khai chưa xác nhận hiểu biết.'
          : 'Bằng chứng hiện có chưa xác nhận yêu cầu nền tảng này, nên đây là phần cần học tiếp. Kinh nghiệm tự khai chưa đủ để bỏ qua yêu cầu.';
      case 'TAKE_KNOWLEDGE_CHECK':
        return 'Bài kiểm tra ghi nhận bằng chứng cho các yêu cầu đã công bố trong gói. Kết quả chỉ áp dụng cho những yêu cầu đó; kinh nghiệm tự khai không thay thế kết quả kiểm tra.';
      case 'START_PRACTICE':
        return 'Bài thực hành thử cách áp dụng kiến thức vào yêu cầu cụ thể của gói. Kết quả và phản hồi sẽ giúp chọn bước tiếp theo; chúng không xác nhận năng lực ngoài yêu cầu này.';
      case 'REVISE_PRACTICE':
        return 'Bài thực hành trước cần được chỉnh sửa. Gửi lại sau khi cập nhật để tiếp tục theo mục tiêu; kinh nghiệm tự khai không thay thế phần phản hồi.';
      case 'VERIFY_CLAIM':
      case 'RETRIEVAL_DUE':
        return 'Bằng chứng học tập cho thấy đã đến lúc ôn và kiểm tra lại phần này. Kết quả ôn tập sẽ ảnh hưởng bước tiếp theo.';
      case 'GOAL_ACHIEVED':
        return 'Các yêu cầu đã ghim cho hành trình này đạt trạng thái theo bằng chứng hiện có. Kết quả chỉ áp dụng trong scope của gói, không xác nhận mục tiêu tự nhập hay outcome khác.';
      default:
        return 'Bước tiếp theo được chọn theo mục tiêu và bằng chứng hiện có cho yêu cầu đã công bố; mục tiêu tự nhập chưa được xác nhận coverage.';
    }
  })() : '';
  const supportedTopicTitles = placement?.focus.supportedUnitKeys
    .map((key) => journey?.path?.units.find((unit) => unit.key === key)?.title ?? key)
    .join(', ');
  const latestSubmission = (targetSubmissionId
    ? activeTask?.submissions?.find((candidate) => candidate.id === targetSubmissionId)
    : activeTask?.submissions?.[0]) ?? null;
  const canSubmit = Boolean(activeTask && submission.trim().length >= 10 && !busy);

  if (journey?.mode === 'PERSONAL_PATH' && journey.personalPath) {
    const personalItems = journey.items ?? [];
    const progression = journey.personalProgression;
    const nextItem = personalItems.find((item) => item.itemId === journey.nextAction.targetId);
    const nextHref = nextItem?.kind === 'KNOWLEDGE' && nextItem.availability === 'AVAILABLE'
      ? buildLearningUnitHref(nextItem.unitId, '/dashboard?resume=goal', journey.goalPlanId, journey.personalPathRevision)
      : nextItem?.kind === 'CREATOR' && nextItem.availability === 'AVAILABLE'
        ? withCreatorResourceReturnIntent(
          nextItem.access === 'AVAILABLE' ? nextItem.resourceHref : nextItem.access === 'LOCKED' ? nextItem.publicCourseHref : undefined,
          '/dashboard?resume=goal',
        ) ?? undefined
        : undefined;
    const nextActionLabel = nextItem?.kind === 'CREATOR'
      ? nextItem.access === 'LOCKED' ? 'Xem Course công khai' : 'Mở tài nguyên Creator'
      : 'Tiếp tục bài học';
    const modeCopy = journey.personalPath.mode === 'INTERVIEW' ? 'Ôn theo vai trò đã chọn' : 'Học và ôn kiến thức';
    return <section className="glass-panel flex flex-col gap-4 rounded-2xl border-white/70 p-5 shadow-xs" aria-labelledby="next-action-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wide text-primary">Lộ trình đang học · bản {journey.personalPathRevision ?? 0}</p><h2 id="next-action-title" className="mt-1 text-lg font-semibold">{journey.personalPath.title}</h2><p className="mt-1 text-sm text-muted-foreground">{modeCopy} · mẫu gốc: {journey.originalTemplate?.title ?? 'đã lưu'}</p></div>
        <div className="flex flex-wrap gap-2">{nextHref && <Button asChild><Link href={nextHref}>{nextActionLabel}</Link></Button>}<Button asChild variant="outline"><Link href="/my-roadmaps">Lộ trình của tôi</Link></Button></div>
      </div>
      {progression && <p className="text-sm text-muted-foreground">Đã tự kiểm tra {progression.recorded}/{progression.total} bài học trong lộ trình này. Kết quả không xác nhận năng lực ngoài phạm vi.</p>}
      {journey.originalTemplate?.notice && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{journey.originalTemplate.notice}</p>}
      {personalItems.length === 0
        ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-muted-foreground">Lộ trình chưa có bài học. Mở phần chỉnh sửa để thêm nội dung phù hợp.</p>
        : <ol className="flex flex-col gap-2" aria-label="Bài học trong lộ trình đã lưu">{personalItems.map((item, index) => {
          const href = item.kind === 'KNOWLEDGE' && item.availability === 'AVAILABLE'
            ? buildLearningUnitHref(item.unitId, '/dashboard?resume=goal', journey.goalPlanId, journey.personalPathRevision)
            : item.kind === 'CREATOR' && item.availability === 'AVAILABLE'
              ? withCreatorResourceReturnIntent(
                item.access === 'AVAILABLE' ? item.resourceHref : item.access === 'LOCKED' ? item.publicCourseHref : undefined,
                '/dashboard?resume=goal',
              ) ?? undefined
              : undefined;
          const status = item.kind === 'CREATOR'
            ? item.availability === 'UNKNOWN' ? 'Chưa kiểm tra được'
              : item.availability !== 'AVAILABLE' ? 'Chưa khả dụng'
                : item.access === 'AVAILABLE' ? 'Có thể mở'
                  : item.access === 'LOCKED' ? 'Cần ghi danh đúng phiên bản' : 'Chưa xác định được quyền truy cập'
            : item.availability === 'AVAILABLE' ? 'Có thể mở' : item.availability === 'UNKNOWN' ? 'Chưa kiểm tra được' : 'Không khả dụng';
          const itemActionLabel = item.kind === 'CREATOR'
            ? item.access === 'LOCKED' ? 'Xem Course công khai' : 'Mở tài nguyên Creator'
            : item.itemId === journey.nextAction.targetId ? 'Mở bước tiếp theo' : 'Mở bài học';
          return <li key={item.itemId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex min-w-0 items-start gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600">{index + 1}</span><div className="min-w-0"><p className="font-semibold text-slate-800">{item.title}</p><p className="mt-1 text-xs text-slate-600">{item.kind === 'CREATOR' ? `Tài nguyên Creator · ${status}` : `${item.sourceTitle || 'Bài học'} · ${status}`}</p>{item.reason && <p className="mt-1 text-xs text-amber-800">{item.reason}</p>}</div></div>
            {href && <Button asChild size="sm" variant="outline"><Link href={href}>{itemActionLabel}</Link></Button>}
            {item.kind === 'CREATOR' && item.availability === 'UNKNOWN' && <Button type="button" size="sm" variant="outline" onClick={() => setJourneyReloadKey((current) => current + 1)}>Kiểm tra lại quyền truy cập</Button>}
          </li>;
        })}</ol>}
    </section>;
  }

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
            ? `${grading.isCorrect ? 'Đúng' : 'Chưa đúng'} · ${grading.nextDueAt ? `lần ôn tiếp theo: ${formatDateTimeVi(grading.nextDueAt)}` : 'đã ghi nhận kết quả'}`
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

  if (journey?.mode === 'CATALOG_SELECTION' && journey.catalogSelection) {
    const selection = journey.catalogSelection;
    const detailHref = catalogPathHref(selection.catalogKey, selection.catalogVersion, '/learning-packs', selection);
    const modules = journey.modules ?? [];
    const nextModule = journey.nextAction.action === 'START_MODULE' || journey.nextAction.action === 'RESUME_MODULE'
      ? modules.find((module) => module.key === journey.nextAction.targetId)
      : undefined;
    const nextReference = nextModule?.references[0];
    const nextUnitHref = nextReference ? buildLearningUnitHref(nextReference.unitId, detailHref, journey.goalPlanId) : null;
    const progress = journey.catalogProgression;
    const pathCopy = journey.status === 'CATALOG_UNAVAILABLE'
      ? journey.catalogNotice || 'Phiên bản lộ trình hiện không khả dụng. Lịch sử và lượt tự luyện cũ vẫn được giữ.'
      : nextModule
        ? nextModule.progression === 'IN_PROGRESS' ? 'Tiếp tục mô-đun còn dang dở.' : nextModule.progression === 'NEEDS_REVISIT' ? 'Xem lại lượt tự kiểm tra gần nhất rồi thử lại.' : 'Bắt đầu mô-đun có nội dung phù hợp tiếp theo.'
        : progress?.total ? 'Đã ghi nhận tự luyện cho các mô-đun hiện khả dụng; kết quả không xác nhận mastery.' : 'Lộ trình chưa có mô-đun khả dụng để tự luyện.';
    const chooseHref = (() => {
      const params = new URLSearchParams({ mode: selection.mode, returnTo: '/learning-packs' });
      if (selection.topicKey) params.set('topic', selection.topicKey);
      if (selection.roleKey) params.set('role', selection.roleKey);
      if (selection.focus) params.set('focus', selection.focus);
      return `/learning-packs?${params.toString()}`;
    })();
    const moduleList = <div className="space-y-2">{modules.map((module) => {
      const reference = module.references[0];
      const unitHref = reference ? buildLearningUnitHref(reference.unitId, detailHref, journey.goalPlanId) : null;
      const status = module.status === 'PLANNED' ? 'Đang lên nội dung' : module.status === 'UNAVAILABLE' ? 'Hiện không khả dụng' : module.progression === 'SELF_CHECK_RECORDED' ? 'Đã tự kiểm tra' : module.progression === 'NEEDS_REVISIT' ? 'Cần xem lại' : module.progression === 'IN_PROGRESS' ? 'Đang học' : 'Chưa bắt đầu';
      return <div key={module.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div><p className="text-sm font-semibold text-slate-800">{module.title}</p><p className="mt-1 text-xs text-slate-600">{status}{module.totalAttempts > 0 ? ` · ${module.attempted}/${module.totalAttempts} câu tự luyện` : ''}</p></div>
        {unitHref && module.canStart && <Button asChild size="sm" variant="outline"><Link href={unitHref}>{module.key === journey.nextAction.targetId ? 'Mở bước tiếp theo' : 'Mở mô-đun'}</Link></Button>}
      </div>;
    })}</div>;
    if (compact) return <section className="glass-panel space-y-3 rounded-2xl border-white/70 p-5 shadow-xs" aria-labelledby="next-action-title">
      <h2 id="next-action-title" className="text-lg font-semibold">Đang học</h2>
      <p className="text-sm font-semibold text-slate-800">{selection.title} · {selection.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn'}</p>
      <h3 className="text-sm font-semibold text-slate-700">Tiếp theo</h3>
      <p className="text-sm leading-relaxed">{pathCopy}</p>
      {progress && <p className="text-sm text-muted-foreground">Đã tự kiểm tra {progress.recorded}/{progress.total} mô-đun có nội dung.{progress.planned ? ` ${progress.planned} mô-đun đang lên nội dung.` : ''} Tự luyện không xác nhận mastery.</p>}
      <div className="flex flex-wrap gap-2">{nextUnitHref && <Button asChild><Link href={nextUnitHref}>Tiếp tục học</Link></Button>}<Button asChild variant="outline"><Link href={detailHref}>Xem lộ trình</Link></Button>{journey.status === 'CATALOG_UNAVAILABLE' && <Button asChild variant="outline"><Link href={chooseHref}>Chọn lộ trình khác</Link></Button>}</div>
      {journey.catalogNotice && <p role="status" className="text-xs text-amber-800">{journey.catalogNotice}</p>}
      <div className="border-t border-border pt-3">
        <h3 className="text-sm font-semibold text-slate-700">Nội dung &amp; lịch sử</h3>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm"><Link href="/dashboard/creator-paths" className="font-medium text-primary underline">Lộ trình Creator của tôi</Link><Link href="/dashboard/activity" className="font-medium text-primary underline">Lịch sử hoạt động</Link></div>
      </div>
    </section>;

    return <Card className="glass-panel rounded-2xl border-white/70 shadow-xs">
      <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2 text-primary"><Sparkles className="size-5" /><CardTitle className="text-lg">Lộ trình đang học</CardTitle></div><CardDescription className="mt-1">{selection.title} · {selection.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn'}</CardDescription></div><Button asChild variant="outline"><Link href={detailHref}>Xem lộ trình</Link></Button></div></CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4"><p className="text-sm font-semibold text-slate-800">{pathCopy}</p>{progress && <p className="mt-2 text-sm text-slate-600">Đã tự kiểm tra {progress.recorded}/{progress.total} mô-đun có nội dung.{progress.planned ? ` ${progress.planned} mô-đun đang lên nội dung.` : ''} Tự luyện không xác nhận mastery.</p>}{journey.catalogNotice && <p role="status" className="mt-2 text-sm text-amber-800">{journey.catalogNotice}</p>}<div className="mt-3 flex flex-wrap gap-2">{nextUnitHref && <Button asChild><Link href={nextUnitHref}>Mở bước tiếp theo <ArrowRight className="size-4" /></Link></Button>}{journey.status === 'CATALOG_UNAVAILABLE' && <Button asChild variant="outline"><Link href={chooseHref}>Chọn lộ trình khác</Link></Button>}</div></div>
        {modules.length > 0 ? moduleList : <p className="text-sm text-muted-foreground">Chưa có mô-đun nào được công bố cho lựa chọn này.</p>}
      </CardContent>
    </Card>;
  }

  if (journey && journey.mode !== 'CATALOG_SELECTION') {
    const legacyUnitId = journey.mode === 'GUIDED_GOAL' && journey.nextAction.action === 'LEARN_UNIT' ? journey.nextAction.targetId : null;
    const legacyUnitHref = legacyUnitId ? buildLearningUnitHref(legacyUnitId, '/dashboard', journey.goalPlanId) : null;
    const copy = journey.mode === 'GUIDED_GOAL'
      ? 'Lộ trình đã lưu trước đây vẫn giữ phiên bản, tiến trình và lượt tự luyện. Mở lại bước còn dang dở hoặc xem lịch sử; lựa chọn mới bắt đầu trên catalog hiện tại.'
      : 'Chọn một lộ trình để lưu nhu cầu và tiếp tục tự luyện theo đúng phiên bản.';
    if (compact) return <section className="glass-panel space-y-3 rounded-2xl border-white/70 p-5 shadow-xs" aria-labelledby="next-action-title">
      <h2 id="next-action-title" className="text-lg font-semibold">Lộ trình đã lưu trước đây</h2>
      <p className="text-sm leading-relaxed">{copy}</p>
      <div className="flex flex-wrap gap-2">{legacyUnitHref && <Button asChild><Link href={legacyUnitHref}>Tiếp tục phần đang học</Link></Button>}<Button asChild variant="outline"><Link href="/my-roadmaps">Lộ trình của tôi</Link></Button></div>
      <div className="border-t border-border pt-3"><h3 className="text-sm font-semibold text-slate-700">Nội dung &amp; lịch sử</h3><div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm"><Link href="/dashboard/creator-paths" className="font-medium text-primary underline">Lộ trình Creator của tôi</Link><Link href="/dashboard/activity" className="font-medium text-primary underline">Lịch sử hoạt động</Link></div></div>
    </section>;
    return <Card className="glass-panel rounded-2xl border-white/70 shadow-xs">
      <CardHeader><CardTitle className="text-lg">{journey.mode === 'GUIDED_GOAL' ? 'Lộ trình đã lưu trước đây' : 'Bắt đầu với lộ trình'}</CardTitle><CardDescription>{copy}</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap gap-2">{legacyUnitHref && <Button asChild><Link href={legacyUnitHref}>Tiếp tục phần đang học</Link></Button>}<Button asChild variant="outline"><Link href="/my-roadmaps">Lộ trình của tôi</Link></Button><Button asChild variant="ghost"><Link href="/dashboard/activity">Xem lịch sử hoạt động</Link></Button></CardContent>
    </Card>;
  }

  if (compact) return <section className="glass-panel space-y-3 rounded-2xl border-white/70 p-5 shadow-xs" aria-labelledby="next-action-title">
    <h2 id="next-action-title" className="text-lg font-semibold">Bước tiếp theo</h2>
    {journeyError ? <><p role="status">{journeyError}</p><Button variant="outline" onClick={() => setJourneyReloadKey(key => key + 1)}>Tải lại hành trình</Button></> : !journey ? <p role="status">Đang tải hành trình học…</p> : <>
      <p className="text-base leading-relaxed">{journeyStateCopy}</p>
      {journey.nextAction.action === 'LEARN_UNIT' && journey.nextAction.targetId
        ? <Button asChild><Link href={buildLearningUnitHref(journey.nextAction.targetId, '/dashboard', journey.goalPlanId)}>Tiếp tục bài học</Link></Button>
        : <Button asChild><Link href={journey.status === 'READY' ? '/dashboard/activity' : '/roadmaps'}>{journey.status === 'READY' ? 'Xem lộ trình và hoạt động' : 'Tìm roadmap phù hợp'}</Link></Button>}
      <p className="text-sm text-muted-foreground">Tự luyện ghi nhận quá trình học; không tự xác nhận thành thạo.</p>
    </>}
    <div className="border-t border-border pt-3"><h3 className="text-sm font-semibold text-slate-700">Nội dung &amp; lịch sử</h3><div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm"><Link href="/dashboard/creator-paths" className="font-medium text-primary underline">Lộ trình Creator của tôi</Link><Link href="/dashboard/activity" className="font-medium text-primary underline">Lịch sử hoạt động</Link></div></div>
  </section>;

  return (
    <Card className="glass-panel rounded-2xl border-white/70 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-primary"><Sparkles className="size-5" /><CardTitle className="text-lg">Mục tiêu hiện tại</CardTitle></div>
            <CardDescription className="mt-1">Theo dõi evidence cho các yêu cầu đã ghim và bước tiếp theo trong scope của gói.</CardDescription>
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
        {!journey && !journeyError && <p className="text-sm text-slate-600 lg:col-span-3" role="status">Đang tải hành trình từ Learning owner…</p>}
        {journey && <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4 lg:col-span-3" data-testid="goal-journey">
          {journey.recentExploration && <Link className="mb-3 block text-sm underline" href={buildLearningUnitHref(journey.recentExploration.unitId)}>Tiếp tục phần tự luyện gần nhất · {formatDateTimeVi(journey.recentExploration.attemptedAt)}</Link>}
          {journey.progression && <p className="mb-3 text-sm" role="status">Đã tự luyện {journey.progression.recorded}/{journey.progression.total} phần. Tự kiểm tra ảnh hưởng bước học tiếp theo, không tạo mastery hoặc VERIFIED.</p>}
          {packLifecycle && ['RETIRED', 'WITHDRAWN'].includes(packLifecycle.status) && <div className={`mb-4 rounded-lg border p-3 text-xs ${packLifecycle.status === 'WITHDRAWN' ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`} role="status">
            <p className="font-semibold">{packLifecycle.title} · v{packLifecycle.version} · {packLifecycle.status === 'WITHDRAWN' ? 'Đã bị rút' : 'Đã ngừng nhận người học mới'}</p>
            {packLifecycle.status === 'WITHDRAWN'
              ? <p className="mt-1">{packLifecycle.reason || 'Chủ nội dung đã rút phiên bản này.'} Lượt tự luyện và bằng chứng cũ vẫn gắn với v{packLifecycle.version}; mục tiêu này không thể tiếp tục.</p>
              : <p className="mt-1">Phiên bản đã ghim vẫn phục vụ mục tiêu hiện tại.{packLifecycle.reason ? ` Lý do ngừng nhận người học mới: ${packLifecycle.reason}` : ''} Việc chọn bản mới cần xác nhận riêng; lượt tự luyện và bằng chứng cũ không tự chuyển.</p>}
            {packLifecycle.replacement && <p className="mt-1">Phiên bản thay thế được ghi nhận: {packLifecycle.replacement.title} · v{packLifecycle.replacement.version} · {packLifecycle.replacement.status}. {packLifecycle.replacement.contentAvailable ? 'Đây là lựa chọn riêng, không xác nhận tương đương kiến thức.' : 'Phiên bản thay thế hiện không khả dụng; lượt tự luyện và bằng chứng cũ không chuyển sang bản khác.'}</p>}
            {!packLifecycle.replacement && <p className="mt-1">Chủ nội dung chưa chỉ định phiên bản thay thế khả dụng.</p>}
            <Link href="/dashboard?editGoal=1#goal-onboarding" className="mt-2 inline-flex font-semibold underline">
              {packLifecycle.status === 'WITHDRAWN'
                ? packLifecycle.replacement?.contentAvailable ? 'Xem phiên bản thay thế' : 'Chọn gói kiến thức khác'
                : 'Xem lựa chọn phiên bản'}
            </Link>
          </div>}
          {placement && <div className="mb-4 rounded-lg border border-white/80 bg-white/80 p-3" data-testid="goal-placement">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Cách bắt đầu và nhịp học</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {placementActionCopy}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Còn khoảng {placement.schedule.remainingUnitMinutes} phút nội dung Unit, tương đương khoảng {placement.schedule.estimatedWeeksAtBudget} tuần đọc với ngân sách {placement.schedule.weeklyBudgetMinutes} phút/tuần. Đây là ước tính thời lượng đọc, chưa gồm kiểm tra, thực hành, ôn tập hoặc bảo đảm outcome.
              {placement.schedule.timeframeWeeks !== null && placement.schedule.requiredWeeklyBudgetMinutes !== null && (placement.schedule.meetsTimeframe
                ? ` Thời lượng đọc ước tính nằm trong kế hoạch ${placement.schedule.timeframeWeeks} tuần.`
                : ` Ước tính cần khoảng ${placement.schedule.requiredWeeklyBudgetMinutes} phút đọc mỗi tuần cho kế hoạch ${placement.schedule.timeframeWeeks} tuần.`)}
            </p>
            {placement.focus.status === 'OUTSIDE_COVERAGE' && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs leading-relaxed text-amber-900" role="status">
              Chủ đề “{placement.focus.requestedKey}” chưa được nối với phần học trong nội dung “{placement.focus.currentPackTitle}”. Các phần học hiện có: {supportedTopicTitles || 'chưa có phần học khả dụng'}. NEXEDU không suy ra phạm vi hỗ trợ từ từ khóa. Bạn có thể chọn trọng tâm trong các phần đã liệt kê; lựa chọn này không tự xác nhận năng lực.
            </p>}
            {placement.focus.status === 'SUPPORTED' && <p className="mt-1 text-xs text-slate-600">Trọng tâm đã chọn: {journey.path?.units.find((unit) => unit.key === placement.focus.matchedUnitKey)?.title ?? placement.focus.requestedKey}.</p>}
          </div>}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Bước tiếp theo</p><p className="mt-1 text-sm font-bold text-slate-800">{journeyStateCopy}</p>{journey.nextAction.estimatedMinutes > 0 && <p className="mt-1 text-xs text-slate-600">Khoảng {journey.nextAction.estimatedMinutes} phút</p>}</div>
            {journey.nextAction.targetId && journey.nextAction.action === 'LEARN_UNIT' && <Link href={buildLearningUnitHref(journey.nextAction.targetId, '/dashboard?resume=goal', journey.goalPlanId)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Mở bước tiếp theo <ArrowRight className="size-3" /></Link>}
            {(journey.nextAction.action === 'VERIFY_CLAIM' || journey.nextAction.action === 'RETRIEVAL_DUE') && firstReview && <a href={`#retrieval-practice-${firstReview.id}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Mở ôn tập <ArrowRight className="size-3" /></a>}
            {(journey.nextAction.action === 'START_PRACTICE' || journey.nextAction.action === 'REVISE_PRACTICE') && activeTask && <a href={`#practical-task-${activeTask.id}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Mở bài thực hành <ArrowRight className="size-3" /></a>}
            {targetKnowledgeCheckId && <a href={`#knowledge-check-${targetKnowledgeCheckId}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Làm bài kiểm tra ngắn <ArrowRight className="size-3" /></a>}
            {journey.nextAction.action === 'RESELECT_PACK' && <Link href="/dashboard?editGoal=1#goal-onboarding" className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90">Chọn gói kiến thức <ArrowRight className="size-3" /></Link>}
          </div>
          {missingCanonicalTarget && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900" role="alert"><span>Target của bước tiếp theo chưa có trong dữ liệu hiện tại; không tự chọn tài nguyên khác.</span><Button type="button" size="sm" variant="outline" onClick={() => setJourneyReloadKey((current) => current + 1)}>Tải lại target</Button></div>}
        {journey.path && <div className="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-3">{journey.path.units.map((unit) => { const progress = journey.progression?.units.find(item => item.unitId === unit.id); const statusLabel = progress?.status === 'SELF_CHECK_RECORDED' ? 'Đã tự luyện' : progress?.status === 'NEEDS_REVISIT' ? 'Cần xem lại' : unit.status === 'SKIP' ? 'Có thể bỏ qua' : unit.status === 'BLOCKED' ? 'Chưa thể mở' : 'Nên học'; const statusReason = progress?.status === 'SELF_CHECK_RECORDED' ? 'Đã ghi nhận tự luyện; chưa xác nhận mastery.' : progress?.status === 'NEEDS_REVISIT' ? 'Đáp án gần nhất cần xem lại; đọc phản hồi rồi thử tiếp.' : unit.status === 'SKIP' ? 'Bằng chứng hiện có cho phép bỏ qua phần này trong lộ trình hiện tại.' : unit.status === 'BLOCKED' ? `Chưa thể mở: ${unit.reasonCodes.join(', ') || 'server chưa cho phép'}.` : 'Đây là phần phù hợp với mục tiêu hiện tại.'; return <div key={unit.key} className={`rounded-lg border p-3 ${unit.status === 'SKIP' ? 'border-emerald-200 bg-emerald-50/70' : unit.status === 'BLOCKED' ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-white'}`}><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">{unit.title}</p><span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{statusLabel}</span></div><p className="mt-1 text-[11px] text-slate-600">{statusReason}</p>{unit.status === 'KEEP' && <Link href={buildLearningUnitHref(unit.id, '/dashboard?resume=goal', journey.goalPlanId)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">Mở phần học <ArrowRight className="size-3" /></Link>}</div>; })}</div>}
        {journey.status === 'READY' && <GoalResourceDiscovery journey={journey} knowledgeState={knowledgeState} goalPlan={goalPlan} learningPaths={paths} />}
        </div>}
        {knowledgeState && <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 lg:col-span-3">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">Bằng chứng cho yêu cầu đã ghim</p></div>
          {knowledgeState?.status === 'NEEDS_PUBLISHED_PACK' && <div className="mt-2 text-sm text-amber-800"><p>Goal đã lưu không còn quyết định lộ trình học mới. Bạn có thể bắt đầu từ một roadmap chuẩn.</p><Link href="/roadmaps" className="mt-2 inline-flex items-center gap-1 font-semibold text-primary hover:underline">Khám phá roadmap <ArrowRight className="size-3" /></Link></div>}
          {knowledgeState?.status === 'NO_ACTIVE_GOAL' && <p className="mt-2 text-sm text-muted-foreground">Chọn một mục tiêu để xem phần kiến thức phù hợp.</p>}
          {knowledgeState?.status === 'READY' && <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">{knowledgeState.projections.map((claim) => <div key={claim.claimKey} className="rounded-lg border border-white/80 bg-white/80 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">{claim.description}</p><span className="text-[11px] font-bold text-primary">{claim.state === 'VERIFIED' ? 'Đã kiểm chứng' : claim.state === 'DEMONSTRATED' ? 'Đã thể hiện' : claim.state === 'INSUFFICIENT' ? 'Cần kiểm tra thêm' : claim.state === 'CONFLICT' ? 'Cần xem lại' : 'Chưa kiểm tra'}</span></div><p className="mt-2 text-[11px] text-slate-500">{claim.state === 'UNKNOWN' ? 'Chưa có bằng chứng đủ để xác nhận phần này.' : claim.state === 'INSUFFICIENT' ? 'Hãy hoàn thành bước kiểm tra hoặc thực hành được đề xuất.' : claim.state === 'CONFLICT' ? 'Các kết quả hiện chưa thống nhất.' : 'Bạn có thể xem lại phần giải thích và phản hồi liên quan.'}</p></div>)}</div>}
        </div>}
        {journey?.status === 'READY' && !journey.progression && <div id={firstReview ? `retrieval-practice-${firstReview.id}` : 'retrieval-practice'} className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2"><BrainCircuit className="size-4 text-primary" /><p className="text-sm font-bold">Ôn tập để nhớ lâu</p></div>
        {firstReview ? <div className="mt-3"><p className="text-sm font-semibold text-slate-800">{firstReview.prompt}</p><p className="mt-1 text-xs text-muted-foreground">Ôn lại phần này để nhớ lâu hơn.</p><label className="mt-3 block text-xs font-semibold text-slate-600" htmlFor="retrieval-response">Câu trả lời của bạn</label><textarea id="retrieval-response" value={reviewResponse} onChange={(event) => setReviewResponse(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-200 p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /><Button size="sm" className="mt-3" disabled={busy || !reviewResponse.trim()} onClick={() => void answerReview()}><CheckCircle2 className="size-4" /> Gửi câu trả lời</Button></div> : <p className="mt-3 text-sm text-muted-foreground">Hôm nay chưa có phần nào cần ôn lại.</p>}
        </div>}

        {targetKnowledgeCheckId && <div id={`knowledge-check-${targetKnowledgeCheckId}`} className="rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <AssessmentPanel assessmentVersionId={targetKnowledgeCheckId} onCompleted={() => setJourneyReloadKey((current) => current + 1)} />
        </div>}

        {journey?.status === 'READY' && !journey.progression && <div id={activeTask ? `practical-task-${activeTask.id}` : 'practical-task'} className="rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Send className="size-4 text-primary" /><p className="text-sm font-bold">Bài thực hành</p></div>{tasks.length > 1 && !hasCanonicalPracticeTarget && <SoftSelect aria-label="Bài thực hành" size="sm" className="h-9 max-w-60 text-xs" value={selectedTask?.id ?? ''} onValueChange={(value) => { setSelectedTask(tasks.find((task) => task.id === value) ?? null); setSubmission(''); setSubmissionAttemptKey(''); }} options={tasks.map((task) => ({ value: task.id, label: task.title }))} />}</div>
          {activeTask ? <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><div><p className="font-semibold text-slate-800">{activeTask.title}</p><p className="mt-1 text-sm text-muted-foreground">{activeTask.brief}</p><p className="mt-2 text-xs font-medium text-slate-500">{latestSubmission ? `Lần nộp ${latestSubmission.attemptNumber} · ${latestSubmission.status === 'APPROVED' ? 'Đã được chấp nhận' : latestSubmission.status === 'NEEDS_REVISION' ? 'Cần chỉnh sửa' : 'Đang chờ phản hồi'}` : 'Chưa nộp'}</p>{latestSubmission?.reviewNotes && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Phản hồi: {latestSubmission.reviewNotes}</p>}<p className="mt-2 text-xs font-medium text-slate-500">Bạn sẽ được xem xét theo: {activeTask.rubric.map((item) => item.label).join(' · ')}</p><textarea aria-label="Nội dung bài thực hành" value={submission} onChange={(event) => setSubmission(event.target.value)} placeholder="Mô tả cách bạn giải quyết task (ít nhất 10 ký tự)…" className="mt-3 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" /></div><Button type="button" className="rounded-xl" disabled={!canSubmit} onClick={() => void submit()}>Gửi bài thực hành <ArrowRight className="size-4" /></Button></div> : <p className="mt-3 text-sm text-muted-foreground">Chưa có bài thực hành phù hợp cho mục tiêu này.</p>}
          {message && <p className="mt-3 text-xs font-medium text-muted-foreground" role="status">{message}</p>}
        </div>
        }
      </CardContent>
    </Card>
  );
}
