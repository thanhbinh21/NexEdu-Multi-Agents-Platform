'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock3, ExternalLink, Loader2, ShieldCheck, RotateCcw } from 'lucide-react';
import {
  getFoundationPracticeAttemptsAction,
  getCurrentLearningJourneyAction,
  type GoalJourneyDto,
  getLearningUnitAction,
  getPublicLearningUnitAction,
  gradeFoundationPracticeAction,
  saveFoundationPracticeAttemptAction,
  type GoalLearningUnitDto,
  type GoalLearningUnitResponseDto,
} from '@/app/actions/learning';
import { listKnowledgeChecksAction, type KnowledgeCheckSummary } from '@/app/actions/assessment';
import { AssessmentPanel } from '@/components/learning/lesson/assessment-panel';
import { RetryReasoningLab } from '@/components/learning/lesson/retry-reasoning-lab';
import { UnitAssistancePanel } from '@/components/learning/lesson/unit-assistance-panel';
import { Button } from '@/components/ui/button';
import { PublicPageShell } from '@/components/shared/public-page';
import { ContributionProvenance } from '@/components/learning/lesson/contribution-provenance';
import { ModuleStudyGuide } from '@/components/learning/lesson/module-study-guide';
import { useObservationHeartbeat } from '@/hooks/learning/use-observation-heartbeat';
import { getSafeJourneyReturnPath, getJourneyStatusCopy, buildLearningUnitHref } from '@/lib/learning/goal-journey';
import { useAppSelector } from '@/lib/redux/hooks';
import { normalizeReturnIntent, withNestedReturnIntent, withReturnIntent } from '@/lib/return-intent';

const contentSections = [
  ['Mô hình tư duy', 'mentalModel'],
  ['Ví dụ', 'examples'],
  ['Phản ví dụ', 'counterexamples'],
  ['Hiểu nhầm thường gặp', 'misconceptions'],
  ['Đánh đổi', 'tradeoffs'],
  ['Dấu hiệu kiểm chứng', 'verificationCues'],
] as const;

type PendingPracticeSave = Parameters<typeof saveFoundationPracticeAttemptAction>[0];

function pendingPracticeRevision(payload: PendingPracticeSave): number | undefined {
  return typeof payload.expectedPersonalPathRevision === 'number'
    && Number.isSafeInteger(payload.expectedPersonalPathRevision)
    && payload.expectedPersonalPathRevision >= 0
    ? payload.expectedPersonalPathRevision
    : undefined;
}

function pendingPracticeEntryKey(payload: PendingPracticeSave): string {
  return `${payload.practiceKey}::revision:${pendingPracticeRevision(payload) ?? 'legacy'}`;
}

function readPendingPracticeSaves(raw: string | null, unitId: string, goalPlanId: string | null) {
  if (!raw) return [] as Array<[string, PendingPracticeSave]>;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return [];
    return Object.entries(saved).flatMap(([key, value]) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
      const payload = value as PendingPracticeSave;
      const hasValidRevision = payload.expectedPersonalPathRevision === undefined
        || (typeof payload.expectedPersonalPathRevision === 'number'
          && Number.isSafeInteger(payload.expectedPersonalPathRevision)
          && payload.expectedPersonalPathRevision >= 0);
      const isValid = payload.unitId === unitId
        && typeof payload.practiceKey === 'string'
        && (key === payload.practiceKey || key === pendingPracticeEntryKey(payload))
        && payload.goalPlanId === goalPlanId
        && typeof payload.response === 'string'
        && typeof payload.idempotencyKey === 'string'
        && hasValidRevision;
      return isValid ? [[key, payload] as [string, PendingPracticeSave]] : [];
    });
  } catch {
    return [] as Array<[string, PendingPracticeSave]>;
  }
}

function persistPendingPracticeSave(payload: PendingPracticeSave, draftKey: string, unitId: string, goalPlanId: string | null) {
  try {
    const retained = readPendingPracticeSaves(sessionStorage.getItem(draftKey), unitId, goalPlanId)
      .filter(([, current]) => current.practiceKey !== payload.practiceKey
        || pendingPracticeRevision(current) !== pendingPracticeRevision(payload));
    sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries([
      ...retained,
      [pendingPracticeEntryKey(payload), payload],
    ])));
  } catch { /* In-memory draft remains retryable when storage is unavailable. */ }
}

export default function LearningUnitPage() {
  const params = useParams<{ unitId: string }>();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const searchParams = useSearchParams();
  return <LearningUnitContent key={`${params.unitId}:${searchParams.get('goalPlanId') ?? 'exploration'}:${searchParams.get('personalPathRevision') ?? 'legacy'}:${isAuthenticated ? user?.id ?? 'authenticated' : 'guest'}`} />;
}

function LearningUnitContent() {
  const params = useParams<{ unitId: string }>();
  const searchParams = useSearchParams();
  const unitId = String(params.unitId || '');
  const requestedReturnTo = searchParams.get('returnTo');
  const expectedGoalPlanId = searchParams.get('goalPlanId');
  const requestedPersonalPathRevision = searchParams.get('personalPathRevision');
  const parsedPersonalPathRevision = requestedPersonalPathRevision === null ? Number.NaN : Number(requestedPersonalPathRevision);
  const expectedPersonalPathRevision = Number.isSafeInteger(parsedPersonalPathRevision) && parsedPersonalPathRevision >= 0
    ? parsedPersonalPathRevision
    : undefined;
  const returnHref = normalizeReturnIntent(requestedReturnTo) || (requestedReturnTo?.startsWith('/dashboard') ? getSafeJourneyReturnPath(requestedReturnTo) : '/learning-packs');
  const [unit, setUnit] = useState<GoalLearningUnitResponseDto | null>(null);
  const [knowledgeChecks, setKnowledgeChecks] = useState<KnowledgeCheckSummary[]>([]);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [practiceResults, setPracticeResults] = useState<Record<string, { isCorrect: boolean; expectedAnswer: string; successFeedback: string; explanation: string; saveMessage?: string; restoredPending?: boolean }>>({});
  const [practiceAttempts, setPracticeAttempts] = useState<Array<{ id: string; practiceKey: string; response: string; isCorrect: boolean; attemptedAt: string; personalPathRevision: number | null }>>([]);
  const [practiceBusyKey, setPracticeBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [journey, setJourney] = useState<GoalJourneyDto | null>(null);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [pendingSaves, setPendingSaves] = useState<Record<string, PendingPracticeSave>>({});
  const [retainedPendingSaves, setRetainedPendingSaves] = useState<Record<string, PendingPracticeSave>>({});
  const [draftLoaded, setDraftLoaded] = useState(false);
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAppSelector((state) => state.auth);
  const draftKey = `nexedu.self-check.pending:${user?.id ?? 'guest'}:${unitId}:${expectedGoalPlanId ?? 'exploration'}`;
  const mountedRef = useRef(false);
  const practiceBusyRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  function acquirePracticeLock(itemKey: string): boolean {
    if (practiceBusyRef.current !== null) return false;
    practiceBusyRef.current = itemKey;
    setPracticeBusyKey(itemKey);
    return true;
  }

  function releasePracticeLock(itemKey: string) {
    if (practiceBusyRef.current === itemKey) practiceBusyRef.current = null;
    if (mountedRef.current) setPracticeBusyKey(current => current === itemKey ? null : current);
  }

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
    if (!active) return;
    if (!isAuthenticated || !user?.id) { setDraftLoaded(true); return; }
    try {
      const valid = readPendingPracticeSaves(sessionStorage.getItem(draftKey), unitId, expectedGoalPlanId);
      const current = valid.filter(([, payload]) => pendingPracticeRevision(payload) === expectedPersonalPathRevision);
      const retained = valid.filter(([, payload]) => pendingPracticeRevision(payload) !== expectedPersonalPathRevision);
      setPendingSaves(Object.fromEntries(current.map(([, payload]) => [payload.practiceKey, payload])));
      setRetainedPendingSaves(Object.fromEntries(retained.map(([, payload]) => [pendingPracticeEntryKey(payload), payload])));
      setPracticeAnswers(Object.fromEntries(current.map(([, payload]) => [payload.practiceKey, payload.response])));
      setPracticeResults(Object.fromEntries(current.map(([, payload]) => [payload.practiceKey, { isCorrect: payload.selfReportedCorrect, expectedAnswer: '', successFeedback: '', explanation: 'Lượt tự luyện đang chờ xác nhận lưu.', saveMessage: 'Thử lưu lại cùng lượt để đối chiếu với lịch sử.', restoredPending: true }])));
    } catch { /* Storage failure does not change server history. */ }
    setDraftLoaded(true);
    });
    return () => { active = false; };
  }, [draftKey, expectedGoalPlanId, expectedPersonalPathRevision, isAuthenticated, unitId, user?.id]);

  useEffect(() => {
    if (!draftLoaded || !isAuthenticated) return;
    try {
      const current = Object.values(pendingSaves).map(payload => [pendingPracticeEntryKey(payload), payload] as const);
      const combined = { ...retainedPendingSaves, ...Object.fromEntries(current) };
      if (Object.keys(combined).length) sessionStorage.setItem(draftKey, JSON.stringify(combined));
      else sessionStorage.removeItem(draftKey);
    } catch { /* Current in-memory draft remains retryable. */ }
  }, [draftKey, draftLoaded, isAuthenticated, pendingSaves, retainedPendingSaves]);

  // At-source effort and exposure observation instrumentation (18-A2, M17-08, Finding 10)
  useObservationHeartbeat({
    targetType: 'UNIT',
    targetId: unitId,
    unitKey: unit?.kind === 'CONTINUITY_NOTICE' ? undefined : unit?.key,
    packVersionId: unit?.kind === 'CONTINUITY_NOTICE' ? undefined : unit?.packVersionId ?? undefined,
    enabled: unit?.kind !== 'CONTINUITY_NOTICE' && Boolean(unit) && isAuthenticated,
  });

  useEffect(() => {
    if (isAuthLoading) return;
    let active = true;
    void (isAuthenticated ? getLearningUnitAction(unitId, user?.id) : getPublicLearningUnitAction(unitId)).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setError(null);
        setUnit(result.data);
      }
      else setError(result.code === 401 || result.code === 403 ? 'Hãy đăng nhập và kiểm tra quyền truy cập bài học.' : 'Không thể mở bài học. Hãy thử tải lại.');
    }).catch(() => { if (active) setError('Không thể mở bài học. Hãy thử tải lại.'); });
    return () => { active = false; };
  }, [isAuthenticated, isAuthLoading, unitId, reloadKey, user?.id]);

  useEffect(() => {
    if (!unit || unit.kind === 'CONTINUITY_NOTICE' || !unit.packVersionId || unit.courseId || unit.pack.isFoundation !== true || (!expectedGoalPlanId && unit.pack.coverage?.support !== 'SUPPORTED_LIVE')) return;
    let active = true;
    void getCurrentLearningJourneyAction(unit.packVersionId, !isAuthenticated, isAuthenticated ? expectedGoalPlanId ?? undefined : undefined, user?.id).then(result => {
      if (!active) return;
      if (result.success && result.data) { setJourney(result.data); setJourneyError(null); }
      else { setJourney(null); setJourneyError('Chưa tải được bước tiếp theo. Hãy thử lại.'); }
    }).catch(() => { if (active) { setJourney(null); setJourneyError('Chưa tải được bước tiếp theo.'); } });
    return () => { active = false; };
  }, [unit, isAuthenticated, practiceAttempts, reloadKey, expectedGoalPlanId, user?.id]);

  async function retrySave(itemKey: string, payload = pendingSaves[itemKey], lockAlreadyHeld = false) {
    if (!payload || !unit || unit.kind === 'CONTINUITY_NOTICE' || unit.pack.isFoundation !== true) return;
    if (!lockAlreadyHeld && !acquirePracticeLock(itemKey)) return;
    try {
      const saved = await saveFoundationPracticeAttemptAction(payload, user?.id);
      if (!mountedRef.current) return;
      if (!saved.success || !saved.data) throw new Error(saved.message || 'Chưa xác nhận đã lưu.');
      const confirmed = saved.data;
      setPracticeAttempts(current => [{
        id: confirmed.id,
        practiceKey: itemKey,
        response: payload.response,
        isCorrect: confirmed.isCorrect,
        attemptedAt: confirmed.attemptedAt,
        personalPathRevision: pendingPracticeRevision(payload) ?? null,
      }, ...current.filter(attempt => attempt.id !== confirmed.id)]);
      setPendingSaves(current => { const next = { ...current }; delete next[itemKey]; return next; });
      setPracticeResults(current => ({ ...current, [itemKey]: {
        ...current[itemKey],
        isCorrect: confirmed.isCorrect,
        explanation: current[itemKey]?.restoredPending
          ? 'Lượt tự luyện đã được đối chiếu với lịch sử. Bạn có thể đọc lại mô hình và chọn bước tiếp theo.'
          : current[itemKey]?.explanation ?? '',
        restoredPending: false,
        saveMessage: 'Đã lưu vào lịch sử tự luyện.',
      } }));
      setHistoryReloadKey(key => key + 1);
    } catch {
      if (mountedRef.current) {
        setPracticeResults(current => ({ ...current, [itemKey]: {
          ...current[itemKey],
          saveMessage: 'Chưa xác nhận đã lưu. Giữ câu trả lời và thử lưu lại cùng lượt.',
        } }));
      }
    } finally {
      if (!lockAlreadyHeld) releasePracticeLock(itemKey);
    }
  }
  useEffect(() => {
    if (!isAuthenticated || !unit || unit.kind === 'CONTINUITY_NOTICE' || !unit.courseId) return;
    let active = true;
    void listKnowledgeChecksAction(unit.courseId, unit.key).then((result) => {
      if (active && result.success && result.data) setKnowledgeChecks(result.data);
    }).catch(() => { if (active) setJourneyError('Chưa tải được bài kiểm tra. Thử tải lại.'); });
    return () => { active = false; };
  }, [isAuthenticated, unit]);

  useEffect(() => {
    if (!isAuthenticated || !unit || unit.kind === 'CONTINUITY_NOTICE' || unit.pack.isFoundation !== true || !unit.packVersionId || unit.practiceItems?.length === 0) return;
    let active = true;
    void getFoundationPracticeAttemptsAction(unit.packVersionId, unit.key, user?.id, expectedGoalPlanId ?? undefined).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        // The API scopes by actor, exact Unit and optional goal plan. Keep committed
        // history from older path revisions visible; only pending saves are revision-scoped.
        setPracticeAttempts(result.data);
        setHistoryError(null);
      }
      else setHistoryError('Chưa tải được lịch sử tự luyện. Hãy thử lại.');
    }).catch(() => { if (active) setHistoryError('Chưa tải được lịch sử tự luyện.'); });
    return () => { active = false; };
  }, [isAuthenticated, unit, reloadKey, historyReloadKey, expectedGoalPlanId, expectedPersonalPathRevision, user?.id]);

  async function submitPractice(item: NonNullable<GoalLearningUnitDto['practiceItems']>[number]) {
    if (!unit || unit.kind === 'CONTINUITY_NOTICE' || unit.pack.isFoundation !== true || practiceBusyRef.current !== null || pendingSaves[item.key]) return;
    const answer = practiceAnswers[item.key]?.trim();
    if (!answer) {
      setPracticeResults(current => ({ ...current, [item.key]: { isCorrect: false, expectedAnswer: '', successFeedback: '', explanation: 'Hãy chọn hoặc nhập câu trả lời trước khi kiểm tra.' } }));
      return;
    }
    if (!acquirePracticeLock(item.key)) return;
    try {
      const graded = await gradeFoundationPracticeAction(unit.id, item.key, answer);
      if (!mountedRef.current) return;
      if (!graded.success || !graded.data) {
        setPracticeResults(current => ({ ...current, [item.key]: { isCorrect: false, expectedAnswer: '', successFeedback: '', explanation: graded.message || 'Không thể kiểm tra câu trả lời lúc này.' } }));
        return;
      }
      const feedback = { isCorrect: graded.data.isCorrect, expectedAnswer: graded.data.expectedAnswer, successFeedback: graded.data.successFeedback, explanation: graded.data.explanation };
      setPracticeResults(current => ({ ...current, [item.key]: feedback }));
      if (isAuthenticated) {
        const payload: PendingPracticeSave = {
          goalPlanId: expectedGoalPlanId,
          ...(expectedPersonalPathRevision !== undefined ? { expectedPersonalPathRevision } : {}),
          packVersionId: graded.data.packVersionId,
          unitId: graded.data.unitId,
          unitKey: graded.data.unitKey,
          practiceKey: graded.data.practiceKey,
          response: answer,
          selfReportedCorrect: graded.data.isCorrect,
          idempotencyKey: crypto.randomUUID(),
        };
        persistPendingPracticeSave(payload, draftKey, unitId, expectedGoalPlanId);
        setPendingSaves(current => ({ ...current, [item.key]: payload }));
        await retrySave(item.key, payload, true);
      }
    } catch {
      if (mountedRef.current) setError('Chưa kết nối được dịch vụ tự kiểm tra. Câu trả lời được giữ; thử lại.');
    } finally {
      releasePracticeLock(item.key);
    }
  }
  const retainedPendingRevisions = new Map<number | undefined, number>();
  Object.values(retainedPendingSaves).forEach(payload => {
    const revision = pendingPracticeRevision(payload);
    retainedPendingRevisions.set(revision, (retainedPendingRevisions.get(revision) ?? 0) + 1);
  });

  if (error) return <UnitState message={error} returnHref={returnHref} onRetry={() => { setError(null); setReloadKey(key => key + 1); }} />;
  if (isAuthLoading || !unit) return <UnitState loading />;
  if (unit.kind === 'CONTINUITY_NOTICE') return <WithdrawnUnitNotice notice={unit} returnHref={returnHref} />;

  const isSupportedFoundation = unit.pack.isFoundation === true && unit.pack.coverage?.support === 'SUPPORTED_LIVE';
  const isPersonalPathJourney = journey?.mode === 'PERSONAL_PATH';
  const isPersonalPathContext = Boolean(expectedGoalPlanId && expectedPersonalPathRevision !== undefined);
  const personalPathNextItem = isPersonalPathJourney
    ? journey.items?.find(item => item.itemId === journey.nextAction.targetId)
    : undefined;
  const personalPathNextKnowledgeItem = personalPathNextItem?.kind === 'KNOWLEDGE' ? personalPathNextItem : null;
  const canUseUnitAssistance = !unit.studyGuide && isAuthenticated && ['LEARNER', 'STUDENT'].includes(user?.role ?? '');
  const verificationClaims = unit.outcomes?.length ? unit.outcomes : [unit.summary];
  const presentLearnerText = (value: string) => {
    if (value.startsWith('Inspect a concrete ')) return `Xem một tình huống thực tế về ${unit.title.toLowerCase()}.`;
    if (value.startsWith('Apply a shortcut that ignores ')) return 'Phân tích một cách làm tắt bỏ qua bằng chứng của phần này.';
    if (value.startsWith('A passing request or query automatically proves ')) return 'Một request chạy thành công chưa đủ chứng minh bạn đã hiểu phần này.';
    if (value.startsWith('Name the signal, expected result and stopping rule for ')) return 'Nêu tín hiệu, kết quả mong đợi và điều kiện dừng khi kiểm chứng phần này.';
    return value.replaceAll(unit.key, unit.title).replaceAll(unit.conceptKey, unit.title);
  };
  const isContribution = unit.pack.isFoundation === false && Boolean(unit.pack.contributionMetadata);
  const isFoundationPack = unit.pack.isFoundation === true;
  const supportQuery = new URLSearchParams({
    ...(isContribution ? {
      learningContext: 'contribution-unit',
      unitId: unit.id,
      ...(unit.packVersionId ? { packVersionId: unit.packVersionId } : {}),
      classification: 'CONTENT_CORRECTION',
    } : isFoundationPack ? {
      learningContext: 'foundation-unit',
      unitId: unit.id,
      ...(unit.packVersionId ? { packVersionId: unit.packVersionId } : {}),
      unitKey: unit.key,
      ...(expectedGoalPlanId ? { goalPlanId: expectedGoalPlanId } : {}),
    } : {}),
    sourceRoute: isContribution || isFoundationPack ? `/learn/unit/${unit.id}${expectedGoalPlanId ? `?goalPlanId=${encodeURIComponent(expectedGoalPlanId)}` : ''}` : '/support',
    subject: `${isContribution ? 'Báo lỗi đóng góp' : 'Báo lỗi nội dung học'} · ${unit.pack.key} v${unit.pack.version}`,
    message: `Phần học: ${unit.title}\n\nMô tả vấn đề và điều bạn mong đợi:`,
  });
  const supportHref = isContribution && !unit.packVersionId ? null : `/support?${supportQuery.toString()}`;
  const exactPackRoute = `/learning-packs/${encodeURIComponent(unit.pack.key)}${unit.packVersionId ? `?versionId=${encodeURIComponent(unit.packVersionId)}` : ''}`;
  const packReturn = new URL(returnHref, 'https://nexedu.invalid');
  const packHref = packReturn.pathname === `/learning-packs/${unit.pack.key}`
    ? withNestedReturnIntent(exactPackRoute, normalizeReturnIntent(packReturn.searchParams.get('returnTo')))
    : withNestedReturnIntent(exactPackRoute, returnHref);

  return (
    <PublicPageShell mainClassName="max-w-4xl py-8">
      <article className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={returnHref} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> Quay lại nội dung trước</Link>
          <Link href={packHref} className="text-sm font-semibold text-slate-600 hover:text-primary">Xem lộ trình học</Link>
        </div>
        <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><span>{unit.pack.contributionMetadata ? 'Đóng góp bổ sung' : unit.pack.coverage?.support === 'SUPPORTED_LIVE' ? 'Kiến thức nền được NEXEDU hỗ trợ' : 'Nội dung khám phá'}</span><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span></div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{unit.title}</h1>
          <p className="mt-3 text-base leading-7 text-slate-600">{unit.summary}</p>
          <p className="mt-4 text-xs font-medium text-slate-500">Nguồn: {unit.pack.title} · phiên bản v{unit.pack.version}{unit.courseVersion ? ` · nội dung ${unit.courseVersion.versionNumber}` : ''}</p>
        </header>
        {unit.pack.contributionMetadata && <ContributionProvenance metadata={unit.pack.contributionMetadata} review={unit.pack.contributionReview} version={unit.pack.version} versionId={unit.packVersionId} returnTo={withNestedReturnIntent(`/learn/unit/${encodeURIComponent(unit.id)}`, returnHref)} />}
        {canUseUnitAssistance && <UnitAssistancePanel key={unit.id} unitId={unit.id} expectedUserId={user?.id} />}
        {unit.continuityNotice && <section role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Phiên bản nội dung này đã được thay thế.</p>
          <p className="mt-1 leading-6">{unit.continuityNotice.reason} {unit.continuityNotice.contentAvailable ? 'Bạn vẫn có thể đọc nội dung đã ghim trong lịch sử.' : 'Nội dung đã được rút khỏi phục vụ.'}</p>
          {unit.continuityNotice.replacement && (unit.continuityNotice.replacement.contentAvailable && unit.continuityNotice.replacement.href ? <Link className="mt-2 inline-flex font-semibold underline underline-offset-4" href={withNestedReturnIntent(unit.continuityNotice.replacement.href, returnHref)}>Mở phiên bản v{unit.continuityNotice.replacement.version}: {unit.continuityNotice.replacement.title}</Link> : <p className="mt-2">Phiên bản thay thế đã ghi nhận v{unit.continuityNotice.replacement.version} · {unit.continuityNotice.replacement.status} · hiện không khả dụng.</p>)}
        </section>}
        <ModuleStudyGuide part="CORE" guide={unit.studyGuide} title={unit.title} summary={unit.summary} />
        <section className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5" aria-labelledby="mental-model-title">
          <h2 id="mental-model-title" className="text-base font-bold text-slate-900">Mô hình tư duy</h2>
          <p className="mt-2 whitespace-pre-wrap text-base leading-7 text-slate-700">{unit.mentalModel}</p>
        </section>
        {['RETRY_MENTAL_MODEL', 'IDEMPOTENCY_BOUNDARY', 'ERROR_REASONING'].includes(unit.key) && <RetryReasoningLab />}
        {unit.workedExample && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="worked-example-title">
          <h2 id="worked-example-title" className="text-base font-bold text-slate-900">Ví dụ có lời giải</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div><p className="text-xs font-semibold text-slate-500">Đầu vào</p><pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{unit.workedExample.input}</pre></div>
            <div><p className="text-xs font-semibold text-slate-500">Kết quả mong đợi</p><pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{unit.workedExample.expectedOutput}</pre></div>
          </div>
          <p className="whitespace-pre-wrap text-base leading-7 text-slate-700">{unit.workedExample.explanation}</p>
        </section>}
        <div className="grid gap-4 md:grid-cols-2">
          {contentSections.slice(1).filter(([, key]) => !unit.studyGuide || key === 'examples' || key === 'misconceptions').map(([label, key]) => {
            const values = (unit[key] as string[]).map(presentLearnerText);
            return <section key={key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-base font-bold text-slate-900">{label}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-7 text-slate-700">{values.map((value) => <li key={value}>{value}</li>)}</ul></section>;
          })}
        </div>
        {unit.pack.isFoundation === true && unit.practiceItems && unit.practiceItems.length > 0 && <section className="space-y-4 rounded-2xl border border-primary/20 bg-white p-5 shadow-sm" aria-labelledby="foundation-practice-title">
          <div>
            <h2 id="foundation-practice-title" className="text-base font-bold text-slate-900">Tự kiểm tra và nhận lời giải</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Đáp án được kiểm tra theo quy tắc xác định của bài. Đây là lượt tự luyện, không phải bài chấm điểm và không tạo VERIFIED hay mastery.</p>
            {!isAuthenticated && <p className="mt-1 text-xs text-slate-500">Bạn có thể luyện miễn phí. <Link className="font-semibold text-primary underline" href={withReturnIntent('/login', buildLearningUnitHref(unit.id, returnHref, expectedGoalPlanId))}>Đăng nhập để lưu lượt tự kiểm tra</Link> vào tài khoản.</p>}
          </div>
          {historyError && <div role="status"><p className="text-sm text-amber-800">{historyError} Kết quả hiện có chưa được xác nhận.</p><Button variant="outline" onClick={() => setReloadKey(key => key + 1)}>Thử tải lịch sử</Button></div>}
          {[...retainedPendingRevisions.entries()].map(([revision, count]) => <div key={revision ?? 'legacy'} role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p>{count} lượt tự luyện vẫn chờ xác nhận ở {revision === undefined ? 'ngữ cảnh trước khi cá nhân hóa' : `bản ${revision}`}.</p>
            <Link className="mt-1 inline-block font-semibold underline" href={buildLearningUnitHref(unit.id, returnHref, expectedGoalPlanId, revision)}>Mở đúng ngữ cảnh để thử lưu lại</Link>
          </div>)}
          {unit.practiceItems.map((item) => {
            const result = practiceResults[item.key];
            const lastAttempt = practiceAttempts.find((attempt) => attempt.practiceKey === item.key);
            const lastAttemptRevisionLabel = lastAttempt && expectedGoalPlanId
              && (lastAttempt.personalPathRevision ?? undefined) !== expectedPersonalPathRevision
              ? lastAttempt.personalPathRevision === null ? 'ngữ cảnh trước khi cá nhân hóa' : `bản ${lastAttempt.personalPathRevision}`
              : null;
            return <div key={item.key} className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">{item.prompt}</h3>
              {item.stimulus && <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{item.stimulus}</pre>}
              {item.choices && item.choices.length > 0 ? <fieldset className="space-y-2"><legend className="sr-only">Lựa chọn cho {item.prompt}</legend>{item.choices.map((choice) => <label key={choice.key} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700 has-[:checked]:border-primary has-[:checked]:bg-primary/5"><input type="radio" name={`practice-${item.key}`} value={choice.key} checked={practiceAnswers[item.key] === choice.key} onChange={() => { setPracticeAnswers((current) => ({ ...current, [item.key]: choice.key })); setPracticeResults((current) => { const next = { ...current }; delete next[item.key]; return next; }); }} className="mt-1" /><span>{choice.key}. {choice.text}</span></label>)}</fieldset> : item.type === 'TRUE_FALSE' ? <div className="flex gap-3">{[['true', 'Đúng'], ['false', 'Sai']].map(([value, label]) => <label key={value} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="radio" name={`practice-${item.key}`} value={value} checked={practiceAnswers[item.key] === value} onChange={() => setPracticeAnswers((current) => ({ ...current, [item.key]: value }))} />{label}</label>)}</div> : <input value={practiceAnswers[item.key] ?? ''} onChange={(event) => { setPracticeAnswers((current) => ({ ...current, [item.key]: event.target.value })); setPracticeResults((current) => { const next = { ...current }; delete next[item.key]; return next; }); }} aria-label="Câu trả lời" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" disabled={practiceBusyKey !== null || Boolean(pendingSaves[item.key]) || !practiceAnswers[item.key]?.trim()} onClick={() => void submitPractice(item)}>{practiceBusyKey === item.key ? <><Loader2 className="mr-2 size-4 animate-spin" /> Đang kiểm tra</> : <><RotateCcw className="mr-2 size-4" /> Kiểm tra đáp án</>}</Button>
                {lastAttempt && <p className="text-xs text-slate-500">Đã lưu lần gần nhất {new Date(lastAttempt.attemptedAt).toLocaleString('vi-VN')}{lastAttemptRevisionLabel ? ` · ${lastAttemptRevisionLabel}` : ''}: {lastAttempt.isCorrect ? 'đúng' : 'cần xem lại'}.</p>}
              </div>
              {result && <div role="status" className={`rounded-lg p-3 text-sm ${result.isCorrect ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-950'}`}>
                <p className="font-semibold">{result.isCorrect ? result.successFeedback : 'Chưa đúng. Hãy so câu trả lời với lời giải bên dưới.'}</p>
                {result.expectedAnswer && <p className="mt-1"><span className="font-semibold">Đáp án:</span> {result.expectedAnswer}</p>}
                <p className="mt-1 leading-6">{result.explanation}</p>
                {result.saveMessage && <p className="mt-2 text-xs font-semibold">{result.saveMessage}</p>}
                {pendingSaves[item.key] && <Button className="mt-2" variant="outline" disabled={practiceBusyKey !== null} onClick={() => void retrySave(item.key)}>Chỉ lưu lại lượt này</Button>}
              </div>}
            </div>;
          })}
        </section>}
        {unit.outcomes?.length ? <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="verification-title">
          <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-emerald-600" /><h2 id="verification-title" className="text-base font-bold text-slate-900">Bạn sẽ kiểm tra được gì</h2></div>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">{verificationClaims.map((claim) => <li key={claim} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />{claim}</li>)}</ul>
          <p className="mt-4 text-xs text-slate-500">Các ý này giúp bạn biết mình cần hiểu và kiểm chứng điều gì sau khi học.</p>
        </section> : null}
        {isAuthenticated && unit.courseId && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="knowledge-check-title">
          <div>
            <h2 id="knowledge-check-title" className="text-base font-bold text-slate-900">Kiểm tra kiến thức</h2>
            <p className="mt-1 text-sm text-slate-600">Bài kiểm tra ngắn giúp bạn kiểm tra mức hiểu trước khi chuyển sang phần tiếp theo.</p>
          </div>
          {knowledgeChecks.length > 0 ? knowledgeChecks.map((check) => <AssessmentPanel key={check.id} assessmentVersionId={check.id} onCompleted={() => undefined} />) : <p className="text-sm text-slate-500">Chưa có bài kiểm tra kiến thức được xuất bản cho bài học này.</p>}
        </section>}
        {journey?.mode === 'CATALOG_SELECTION' && <section className="rounded-2xl border border-primary/20 bg-primary/5 p-5" aria-labelledby="catalog-next-title">
          <h2 id="catalog-next-title" className="font-bold">Tiếp theo</h2>
          <p className="mt-2 text-sm leading-6">Tự luyện giúp bạn ôn các ý chính; kết quả không tự xác nhận mastery hoặc khả năng vượt phỏng vấn.</p>
          {journey.modules?.filter(module => module.key === journey.nextAction.targetId && module.canStart).flatMap(module => module.references.slice(0, 1).map(reference =>
            <Button asChild key={reference.unitId} className="mt-3"><Link href={buildLearningUnitHref(reference.unitId, returnHref, journey.goalPlanId)}>{module.title}</Link></Button>,
          ))}
          <Button asChild variant="outline" className="ml-2 mt-3"><Link href={returnHref}>Xem lộ trình đã lưu</Link></Button>
        </section>}
        {(isPersonalPathJourney || isPersonalPathContext) && !unit.courseId && <section className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5" aria-labelledby="personal-path-next-title">
          <h2 id="personal-path-next-title" className="text-base font-bold text-slate-900">Bước tiếp theo trong lộ trình đã lưu</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">{journeyError
            ? journeyError
            : !isPersonalPathJourney
              ? 'Đang tải bước tiếp theo từ lộ trình đã lưu…'
              : journey.nextAction.action === 'NO_ACTION'
                ? journey.nextAction.reasonCode === 'ALL_AVAILABLE_ITEMS_SELF_PRACTICED'
                  ? 'Bạn đã hoàn tất lượt tự luyện cho các mục kiến thức khả dụng trong lộ trình. Lịch sử đã lưu vẫn được giữ.'
                  : journey.nextAction.reasonCode === 'EMPTY_PERSONAL_PATH'
                    ? 'Lộ trình đã lưu hiện chưa có mục kiến thức. Hãy mở lộ trình để thêm mục phù hợp.'
                    : journey.nextAction.reasonCode === 'NO_AVAILABLE_KNOWLEDGE'
                      ? 'Hiện chưa có mục kiến thức khả dụng trong lộ trình. Lịch sử đã lưu vẫn được giữ; hãy kiểm tra trạng thái các mục trong lộ trình.'
                      : 'Lộ trình hiện chưa có mục kiến thức khả dụng tiếp theo. Lịch sử đã lưu vẫn được giữ.'
                : 'Bước tiếp theo được xác định từ các Unit có trong lộ trình đã lưu.'}</p>
          {personalPathNextKnowledgeItem && journey && <Button asChild className="mt-4"><Link href={buildLearningUnitHref(personalPathNextKnowledgeItem.unitId, returnHref, journey.goalPlanId, journey.personalPathRevision)}>{personalPathNextKnowledgeItem.unitId === unit.id ? 'Đọc lại Unit trong lộ trình' : 'Mở Unit tiếp theo'}</Link></Button>}
          {journey?.mode === 'PERSONAL_PATH' && journey.nextAction.action === 'NO_ACTION' && <Button asChild variant="outline" className="mt-4"><Link href={returnHref}>Xem lộ trình đã lưu</Link></Button>}
          {journeyError && <Button className="mt-4" variant="outline" onClick={() => setReloadKey(key => key + 1)}>Thử tải bước tiếp theo</Button>}
        </section>}
        {!unit.courseId && !isSupportedFoundation && !isPersonalPathJourney && !isPersonalPathContext && journey?.mode !== 'CATALOG_SELECTION' && <section className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5" aria-labelledby="unit-exploration-title">
          <h2 id="unit-exploration-title" className="text-base font-bold text-slate-900">Tiếp tục khám phá</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">{isContribution
            ? 'Đóng góp này bổ sung cách giải thích hoặc ví dụ; nó không tạo bước Goal tiếp theo, lượt tự kiểm tra được chấm/lưu hay learning evidence. Quay lại gói để chọn Unit khác.'
            : 'Nội dung này có thể được khám phá độc lập nhưng chưa tạo bước Goal tiếp theo được hỗ trợ. Quay lại gói để chọn Unit khác.'}</p>
        </section>}
        {isSupportedFoundation && !unit.courseId && !isPersonalPathJourney && !isPersonalPathContext && <section className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5" aria-labelledby="unit-next-step-title">
          <h2 id="unit-next-step-title" className="text-base font-bold text-slate-900">Thử kiểm chứng rồi chọn bước tiếp theo</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">{journey ? getJourneyStatusCopy(journey) : journeyError || 'Đang tải bước tiếp theo…'}</p>
          {journey?.nextAction.action === 'LEARN_UNIT' && journey.nextAction.targetId && <Button asChild className="mt-4"><Link href={buildLearningUnitHref(journey.nextAction.targetId, returnHref, journey.goalPlanId, journey.mode === 'PERSONAL_PATH' ? journey.personalPathRevision : undefined)}>{journey.nextAction.targetId === unit.id ? 'Đọc lại và tự kiểm tra phần này' : 'Mở phần học tiếp theo'}</Link></Button>}
          {journeyError && <Button className="mt-4" variant="outline" onClick={() => setReloadKey(key => key + 1)}>Thử tải bước tiếp theo</Button>}
          {!isAuthenticated && <Link className="mt-3 block text-sm underline" href={`/login?returnTo=${encodeURIComponent(buildLearningUnitHref(unit.id, returnHref, expectedGoalPlanId))}`}>Đăng nhập để lưu lượt tự luyện tại phần này</Link>}
        </section>}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Nguồn để học sâu</h2>
          <ul className="mt-3 space-y-4 text-sm">{unit.sourceReferences.map((source) => <li key={`${source.uri}-${source.version}`}>
            <a href={source.uri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">{source.title} <ExternalLink className="size-3.5" /></a>
            <p className="mt-1 text-xs leading-5 text-slate-500">{[source.owner, source.version, source.locator].filter(Boolean).join(' · ')} · Đối chiếu {new Date(source.reviewedAt).toLocaleDateString('vi-VN')}</p>
            {source.attribution && <p className="mt-1 text-xs leading-5 text-slate-500">{source.attribution}</p>}
          </li>)}</ul>
        </section>
        <ModuleStudyGuide part="PROMPTS" guide={unit.studyGuide} title={unit.title} summary={unit.summary} />
        {!unit.courseId && supportHref && <Link className="inline-flex text-sm font-semibold text-slate-600 underline underline-offset-4 hover:text-primary" href={supportHref}>Báo lỗi nội dung hoặc đáp án</Link>}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
          {!unit.courseId && <p className="mr-auto text-sm leading-6 text-slate-600">Quay lại lộ trình để chọn phần học tiếp theo.</p>}
          <Button asChild variant="outline"><Link href={unit.courseId || isPersonalPathJourney || isPersonalPathContext || returnHref.includes('catalogVersion=') ? returnHref : packHref}>{unit.courseId ? 'Quay lại mục tiêu' : 'Chọn phần tiếp theo'}</Link></Button>
          {unit.courseVersion?.courseId && <Button asChild variant="outline"><Link href={`/learn/${unit.courseVersion.courseId}`}>Xem khóa học đầy đủ</Link></Button>}
        </div>
      </article>
    </PublicPageShell>
  );
}

function UnitState({ loading, message, returnHref = '/dashboard', onRetry }: { loading?: boolean; message?: string; returnHref?: string; onRetry?: () => void }) {
  return <PublicPageShell mainClassName="flex items-center justify-center py-12 text-center">
    {loading ? <div role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải bài học...</div> : <div>
      <p role="alert" className="text-sm font-semibold text-rose-700">{message}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Thử tải lại đúng phần đang mở. Lỗi tải không có nghĩa phiên bản hoặc lịch sử học đã thay đổi; bạn cũng có thể quay lại nhu cầu học để chọn tài nguyên khác.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {onRetry && <Button onClick={onRetry}>Thử lại phần này</Button>}
        <Button asChild variant="outline"><Link href={returnHref}>Quay lại nội dung trước</Link></Button>
        <Button asChild variant="outline"><Link href="/learning-packs">Mở lộ trình học</Link></Button>
        <Button asChild variant="outline"><Link href="/creator-paths">Khám phá Lộ trình Creator</Link></Button>
      </div>
    </div>}
  </PublicPageShell>;
}

function WithdrawnUnitNotice({ notice, returnHref }: { notice: Extract<GoalLearningUnitResponseDto, { kind: 'CONTINUITY_NOTICE' }>; returnHref: string }) {
  return <PublicPageShell mainClassName="flex items-center justify-center py-10">
    <section className="w-full max-w-xl space-y-4 rounded-2xl border border-amber-300 bg-white p-6 shadow-sm" role="status">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Nội dung đã được rút</p>
      <h1 className="text-2xl font-bold text-slate-900">{notice.title}</h1>
      <p className="text-sm leading-6 text-slate-700">{notice.continuityNotice.reason}</p>
      {notice.continuityNotice.replacement && !notice.continuityNotice.replacement.contentAvailable && <p className="text-sm text-slate-600">Phiên bản thay thế đã ghi nhận v{notice.continuityNotice.replacement.version} · {notice.continuityNotice.replacement.status} · hiện không khả dụng.</p>}
      <div className="flex flex-wrap gap-2">
        {notice.continuityNotice.replacement?.contentAvailable && notice.continuityNotice.replacement.href ? <Button asChild><Link href={withNestedReturnIntent(notice.continuityNotice.replacement.href, returnHref)}>Mở nội dung thay thế v{notice.continuityNotice.replacement.version}</Link></Button> : <Button asChild><Link href={withNestedReturnIntent('/learning-packs', returnHref)}>Khám phá nội dung học khác</Link></Button>}
        <Button asChild variant="outline"><Link href={returnHref}>Quay lại mục tiêu</Link></Button>
      </div>
    </section>
  </PublicPageShell>;
}
