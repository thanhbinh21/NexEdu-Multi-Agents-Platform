'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BriefcaseBusiness, Check, Compass, LibraryBig, RotateCcw, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentGoalPlanAction, getCurrentLearningJourneyAction, getGoalLearningPacksAction, saveGoalPlanAction, getGoalHistoryAction, resumeGoalAction, type GoalPlanDto, type GoalLearningPackDto } from '@/app/actions/learning';
import { hasPinnedGoalPack } from '@/lib/goal-journey';
import { GUEST_GOAL_DRAFT_KEY } from '@/components/home/guest-goal-prompt';

export type LearningGoalId = 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';
type LearningTimeframe = 'FLEXIBLE' | 'ONE_MONTH' | 'THREE_MONTHS';
type LearningExperience = 'BEGINNER' | 'SOME_EXPERIENCE' | 'WORKING_DEVELOPER';
const CUSTOM_TOPIC_OPTION = '__CUSTOM_TOPIC__';

type GoalSelection = {
  goalId: LearningGoalId;
  timeframe: LearningTimeframe;
  experience: LearningExperience;
  topicKey?: string;
  targetOutcome?: string;
  weeklyBudgetMinutes?: number;
  implementationObstacle?: string;
  implementationAction?: string;
  packVersionId?: string;
};

export const LEARNING_GOALS: Array<{
  id: LearningGoalId;
  title: string;
  description: string;
  icon: typeof LibraryBig;
}> = [
  {
    id: 'FOUNDATION',
    title: 'Xây nền tảng',
    description: 'Tìm phần kiến thức nền và thử áp dụng trong phạm vi đã công bố.',
    icon: LibraryBig,
  },
  {
    id: 'INTERVIEW',
    title: 'Ôn chủ đề cho phỏng vấn',
    description: 'Khám phá nội dung liên quan nếu có; lựa chọn này không cam kết sẵn sàng phỏng vấn hay đi làm.',
    icon: BriefcaseBusiness,
  },
  {
    id: 'TECHNOLOGY_UPDATE',
    title: 'Tìm hiểu chủ đề công nghệ',
    description: 'Học từ Foundation supported và đóng góp đã review phù hợp. Tech News là nguồn khám phá riêng, không tự vào Goal.',
    icon: Compass,
  },
];

const TIMEFRAMES: Array<{ value: LearningTimeframe; label: string }> = [
  { value: 'FLEXIBLE', label: 'Linh hoạt' },
  { value: 'ONE_MONTH', label: 'Trong 1 tháng' },
  { value: 'THREE_MONTHS', label: 'Trong 3 tháng' },
];

const EXPERIENCES: Array<{ value: LearningExperience; label: string }> = [
  { value: 'BEGINNER', label: 'Mới bắt đầu' },
  { value: 'SOME_EXPERIENCE', label: 'Đã có trải nghiệm' },
  { value: 'WORKING_DEVELOPER', label: 'Đang đi làm' },
];

function storageKey(userId: string) {
  return `nexedu.learning-goal.v1:${userId}`;
}

export function GoalOnboarding({ userId, onGoalChange }: { userId: string; onGoalChange?: (goalId: LearningGoalId) => void }) {
  const searchParams = useSearchParams();
  const editGoalRequested = searchParams.get('editGoal') === '1';
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [selectionOverride, setSelectionOverride] = useState<GoalSelection | null | undefined>(undefined);
  const [goalId, setGoalId] = useState<LearningGoalId>('FOUNDATION');
  const [timeframe, setTimeframe] = useState<LearningTimeframe>('FLEXIBLE');
  const [experience, setExperience] = useState<LearningExperience>('BEGINNER');
  const [topicKey, setTopicKey] = useState('');
  const [customTopicMode, setCustomTopicMode] = useState(false);
  const [targetOutcome, setTargetOutcome] = useState('');
  const [weeklyBudgetMinutes, setWeeklyBudgetMinutes] = useState('120');
  const [implementationObstacle, setImplementationObstacle] = useState('');
  const [implementationAction, setImplementationAction] = useState('');
  const [packs, setPacks] = useState<GoalLearningPackDto[]>([]);
  const [pinnedUnitOptions, setPinnedUnitOptions] = useState<Array<{ key: string; title: string; conceptKey?: string | null }>>([]);
  const [packVersionId, setPackVersionId] = useState('');
  const [serverSelection, setServerSelection] = useState<GoalSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [ownerLoaded, setOwnerLoaded] = useState(false);
  const [ownerReloadKey, setOwnerReloadKey] = useState(0);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [history, setHistory] = useState<GoalPlanDto[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const pendingGoalRef = useRef<{ signature: string; key: string } | null>(null);
  const conflictDraftRef = useRef<GoalSelection | null>(null);
  const pendingResumeRef = useRef<{ planId: string; expectedActivePlanId: string | null; key: string } | null>(null);
  const saveRequestRef = useRef(0);
  const guestDraftPendingRef = useRef(false);
  const handledEditGoalRequestRef = useRef<string | null>(null);

  useEffect(() => {
    ++saveRequestRef.current;
    pendingGoalRef.current = null;
    conflictDraftRef.current = null;
    pendingResumeRef.current = null;
    setOwnerLoaded(false);
    setServerSelection(null);
    setSelectionOverride(undefined);
    setHistory([]);
    setHistoryError(null);
    setSaving(false);
    return () => { ++saveRequestRef.current; };
  }, [userId]);

  useEffect(() => {
    if (!editGoalRequested) {
      handledEditGoalRequestRef.current = null;
      return;
    }
    if (!mounted || !ownerLoaded) return;

    const requestKey = `${userId}:editGoal`;
    if (handledEditGoalRequestRef.current === requestKey) return;
    handledEditGoalRequestRef.current = requestKey;
    setSelectionOverride(null);
  }, [editGoalRequested, mounted, ownerLoaded, userId]);

  useEffect(() => {
    if (!mounted) return;
    try {
      const raw = sessionStorage.getItem(GUEST_GOAL_DRAFT_KEY);
      const draft = raw ? JSON.parse(raw) as { targetOutcome?: unknown } : null;
      if (typeof draft?.targetOutcome === 'string' && draft.targetOutcome.trim()) {
        guestDraftPendingRef.current = true;
        const timer = window.setTimeout(() => {
          setTargetOutcome(draft.targetOutcome as string);
          setSelectionOverride(null);
        }, 0);
        return () => window.clearTimeout(timer);
      }
    } catch {
      sessionStorage.removeItem(GUEST_GOAL_DRAFT_KEY);
    }
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    void getCurrentGoalPlanAction(userId).then((result) => {
      if (!active) return;
      const preserveConflictDraft = conflictDraftRef.current !== null;
      setOwnerLoaded(result.success);
      if (!result.success) setSyncMessage('Chưa tải được mục tiêu từ tài khoản. Thử lại trước khi thay đổi.');
      if (result.success) { setActivePlanId(result.data?.id ?? null); setServerSelection(null); }
      if (result.success && result.data) {
        const next = { goalId: result.data.goalId, timeframe: result.data.timeframe, experience: result.data.experience, topicKey: result.data.topicKey ?? '', targetOutcome: result.data.targetOutcome ?? '', weeklyBudgetMinutes: result.data.weeklyBudgetMinutes ?? 120, implementationObstacle: result.data.implementationObstacle ?? '', implementationAction: result.data.implementationAction ?? '', packVersionId: result.data.packVersionId ?? undefined };
        setServerSelection(next);
        if (preserveConflictDraft) {
          setSyncMessage('Mục tiêu hiện tại đã được tải lại. Bản nháp của bạn được giữ nguyên; hãy kiểm tra phạm vi rồi xác nhận lưu.');
        } else {
          setGoalId(next.goalId);
          setTimeframe(next.timeframe);
          setExperience(next.experience);
          setTopicKey(next.topicKey ?? '');
          setCustomTopicMode(Boolean(next.topicKey));
          if (!guestDraftPendingRef.current) setTargetOutcome(next.targetOutcome ?? '');
          setWeeklyBudgetMinutes(String(next.weeklyBudgetMinutes ?? 120));
          setImplementationObstacle(next.implementationObstacle ?? '');
          setImplementationAction(next.implementationAction ?? '');
          setPackVersionId(result.data.packVersionId ?? '');
        }
        if (!guestDraftPendingRef.current) onGoalChange?.(next.goalId);
      } else if (result.success && preserveConflictDraft) {
        setSyncMessage('Mục tiêu hiện tại đã được tải lại. Bản nháp của bạn được giữ nguyên; hãy kiểm tra phạm vi rồi xác nhận lưu.');
      }
    }).catch(() => { if (active) { setOwnerLoaded(false); setSyncMessage('Chưa tải được mục tiêu từ tài khoản. Thử lại.'); } });
    return () => { active = false; };
  }, [mounted, onGoalChange, userId, ownerReloadKey]);

  useEffect(() => {
    let active = true;
    setHistory([]);
    setHistoryError(null);
    void getGoalHistoryAction(userId).then(result => {
      if (!active) return;
      if (result.success && result.data) setHistory(result.data);
      else setHistoryError('Chưa tải được lịch sử mục tiêu. Thử tải lại trước khi tiếp tục mục tiêu cũ.');
    }).catch(() => { if (active) setHistoryError('Chưa tải được lịch sử mục tiêu. Thử tải lại.'); });
    return () => { active = false; };
  }, [userId, historyReloadKey]);

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    void getCurrentLearningJourneyAction(undefined, false, undefined, userId).then((result) => {
      if (!active || !result.success || !result.data) return;
      setPinnedUnitOptions(result.data.path?.units.map((unit) => ({ key: unit.key, title: unit.title, conceptKey: unit.conceptKey })) ?? []);
    }).catch(() => { if (active) setSyncMessage('Chưa tải được phạm vi hành trình hiện tại.'); });
    return () => { active = false; };
  }, [mounted, userId]);

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    void getGoalLearningPacksAction(goalId).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setPacks(result.data);
      } else {
        setSyncMessage('Danh sách gói tạm thời chưa tải được; không suy ra rằng không có nội dung.');
      }
    }).catch(() => { if (active) setSyncMessage('Danh sách gói tạm thời chưa tải được.'); });
    return () => { active = false; };
  }, [goalId, mounted]);

  const selection = selectionOverride === undefined ? serverSelection : selectionOverride;

  useEffect(() => {
    if (selection?.goalId) onGoalChange?.(selection.goalId);
  }, [onGoalChange, selection?.goalId]);

  const selectedGoal = useMemo(
    () => LEARNING_GOALS.find((goal) => goal.id === selection?.goalId) ?? null,
    [selection],
  );
  const selectedPack = packs.find((pack) => pack.versionId === packVersionId);
  const currentPlanUnits = packVersionId && packVersionId === serverSelection?.packVersionId ? pinnedUnitOptions : [];
  const selectedTopicUnits = selectedPack?.units ?? currentPlanUnits;
  const selectedTopicIsInPack = Boolean(selectedTopicUnits.some((unit) => unit.key === topicKey || unit.conceptKey === topicKey));
  const selectedExperience = EXPERIENCES.find((item) => item.value === selection?.experience)?.label;
  const selectedTimeframe = TIMEFRAMES.find((item) => item.value === selection?.timeframe)?.label;
  const hasUnavailablePinnedPack = Boolean(packVersionId && !packs.some((pack) => pack.versionId === packVersionId));

  useEffect(() => {
    if (!topicKey || !packVersionId) return;
    if (selectedTopicUnits.some((unit) => unit.key === topicKey || unit.conceptKey === topicKey)) setCustomTopicMode(false);
  }, [packVersionId, selectedTopicUnits, topicKey]);

  if (!mounted) return null;

  const saveSelection = async () => {
    const nextSelection = { goalId, timeframe, experience, topicKey: topicKey.trim() || undefined, targetOutcome: targetOutcome.trim() || undefined, weeklyBudgetMinutes: Math.max(15, Number(weeklyBudgetMinutes) || 120), implementationObstacle: implementationObstacle.trim() || undefined, implementationAction: implementationAction.trim() || undefined, packVersionId: packVersionId || undefined };
    const signature = JSON.stringify({ nextSelection, activePlanId });
    if (pendingGoalRef.current?.signature !== signature) pendingGoalRef.current = { signature, key: crypto.randomUUID() };
    const requestId = ++saveRequestRef.current;
    setSaving(true);
    setSyncMessage(null);
    try {
      // The server is authoritative. Persist to local storage only after the
      // goal plan mutation succeeds, otherwise a failed request would make a
      // new goal appear active on the next render.
      const result = await saveGoalPlanAction({ ...nextSelection, expectedActivePlanId: activePlanId, idempotencyKey: pendingGoalRef.current.key }, userId);
      if (requestId !== saveRequestRef.current) return;
      if (result.success) {
        setActivePlanId(result.data?.id ?? null);
        pendingGoalRef.current = null;
        conflictDraftRef.current = null;
        setHistory([]);
        setHistoryReloadKey(key => key + 1);
        try {
          window.localStorage.setItem(storageKey(userId), JSON.stringify(nextSelection));
        } catch {
          // Private browsing or storage quotas must not block the current session.
        }
        setServerSelection(nextSelection);
        setSelectionOverride(nextSelection);
        sessionStorage.removeItem(GUEST_GOAL_DRAFT_KEY);
        onGoalChange?.(nextSelection.goalId);
        setSyncMessage('Đã đồng bộ với tài khoản của bạn.');
      } else {
        if (result.code === 409) {
          pendingGoalRef.current = null;
          conflictDraftRef.current = nextSelection;
          setSelectionOverride(null);
          setOwnerLoaded(false);
          setSyncMessage('Mục tiêu đã thay đổi ở nơi khác. Đang tải lại mục tiêu hiện tại; bản nháp được giữ nguyên để bạn kiểm tra trước khi xác nhận lưu.');
          setOwnerReloadKey(key => key + 1);
          setHistory([]);
          setHistoryReloadKey(key => key + 1);
        } else {
          setSyncMessage(result.message || 'Chưa xác nhận thay đổi. Giữ lựa chọn và thử lại cùng lượt.');
        }
      }
    } catch {
      if (requestId !== saveRequestRef.current) return;
      setSyncMessage('Chưa xác nhận thay đổi. Giữ lựa chọn và thử lại cùng lượt khi kết nối phục hồi.');
    } finally {
      if (requestId === saveRequestRef.current) setSaving(false);
    }
  };

  const resumeSelection = async (plan: GoalPlanDto) => {
    if (saving || !ownerLoaded) return;
    if (!pendingResumeRef.current || pendingResumeRef.current.planId !== plan.id) {
      pendingResumeRef.current = { planId: plan.id, expectedActivePlanId: activePlanId, key: crypto.randomUUID() };
    }
    const command = pendingResumeRef.current;
    const requestId = ++saveRequestRef.current;
    setSaving(true);
    try {
      const result = await resumeGoalAction(command.planId, command.expectedActivePlanId, command.key, userId);
      if (requestId !== saveRequestRef.current) return;
      setSyncMessage(result.message);
      if (result.success) {
        pendingResumeRef.current = null;
        setSelectionOverride(undefined);
        setOwnerReloadKey(key => key + 1);
        setHistory([]);
        setHistoryReloadKey(key => key + 1);
        onGoalChange?.(plan.goalId);
      } else if (result.code === 409) {
        pendingResumeRef.current = null;
        setOwnerReloadKey(key => key + 1);
        setHistory([]);
        setHistoryReloadKey(key => key + 1);
      }
    } catch {
      if (requestId === saveRequestRef.current) setSyncMessage('Chưa xác nhận đã tiếp tục mục tiêu. Thử lại cùng lượt.');
    } finally {
      if (requestId === saveRequestRef.current) setSaving(false);
    }
  };

  if (selection && selectedGoal && hasPinnedGoalPack(selection)) {
    return (
      <Card className="rounded-2xl border-primary/20 bg-primary/[0.04]">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Target className="size-4" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Mục tiêu học tập</p>
              <p className="mt-1 font-bold text-slate-800">{selectedGoal.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{selectedExperience} · {selectedTimeframe} · {selection?.weeklyBudgetMinutes ?? 120} phút/tuần</p>
              <p className="mt-1 text-xs text-muted-foreground">{selection?.topicKey ? `Trọng tâm: ${selectedTopicUnits.find((unit) => unit.key === selection.topicKey || unit.conceptKey === selection.topicKey)?.title ?? selection.topicKey}` : 'Trọng tâm: toàn bộ gói kiến thức'}</p>
              {selection?.targetOutcome && <p className="mt-1 text-xs text-muted-foreground">Kết quả bạn muốn: {selection.targetOutcome}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Lịch sử tự luyện giúp chọn bước tiếp theo. Chỉ bằng chứng đủ chuẩn mới xác nhận kiến thức.</p>
            </div>
          </div>
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => setSelectionOverride(null)}>
            <RotateCcw className="size-4" />
            Đổi mục tiêu
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border-primary/20 bg-white/70 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2 text-primary">
          <Target className="size-5" />
          <CardTitle className="text-lg">Bạn muốn đạt điều gì tiếp theo?</CardTitle>
        </div>
        <CardDescription>Nêu nhu cầu và chọn gói đã công bố nếu phạm vi của gói phù hợp. Goal ngoài coverage vẫn có thể được lưu để ghi nhận ý định, nhưng không tạo lời hứa hỗ trợ.</CardDescription>
        <div className="space-y-2 text-xs leading-relaxed text-muted-foreground" role="note">
          <p>Thời hạn là kế hoạch của bạn, không phải cam kết hoàn thành outcome. Goal text và chủ đề tự nhập cũng không tự xác nhận coverage; trạng thái học chỉ áp dụng cho yêu cầu đã công bố trong gói được ghim.</p>
          <Link href="/learning-packs" className="inline-flex font-semibold text-primary underline-offset-4 hover:underline">Khám phá gói kiến thức công khai</Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <fieldset>
          <legend className="sr-only">Mục tiêu học tập</legend>
          <div className="grid gap-3 md:grid-cols-3">
            {LEARNING_GOALS.map((goal) => {
              const Icon = goal.icon;
              const active = goal.id === goalId;
              return (
                <button
                  key={goal.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (goal.id === goalId) return;
                    setGoalId(goal.id);
                    setPackVersionId('');
                    setTopicKey('');
                    setCustomTopicMode(false);
                    setTargetOutcome('');
                    setImplementationObstacle('');
                    setImplementationAction('');
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-primary/40'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Icon className={`size-5 ${active ? 'text-primary' : 'text-slate-500'}`} />
                    {active && <Check className="size-4 text-primary" aria-hidden="true" />}
                  </div>
                  <p className="mt-3 text-sm font-bold text-slate-800">{goal.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{goal.description}</p>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Khoảng thời gian
            <select value={timeframe} onChange={(event) => setTimeframe(event.target.value as LearningTimeframe)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {TIMEFRAMES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <span className="block text-xs font-normal text-muted-foreground">Khoảng thời gian giúp bạn lập kế hoạch; NexEdu không bảo đảm kết quả theo thời hạn này.</span>
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Kinh nghiệm hiện tại
            <select value={experience} onChange={(event) => setExperience(event.target.value as LearningExperience)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {EXPERIENCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>

        <label className="block space-y-2 text-sm font-semibold text-slate-700">Gói kiến thức cho mục tiêu
          <select aria-label="Chọn learning pack" value={packVersionId} onChange={(event) => {
            setPackVersionId(event.target.value);
            setTopicKey('');
            setCustomTopicMode(false);
          }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Chưa pin pack (chỉ lưu goal)</option>
            {hasUnavailablePinnedPack && <option value={packVersionId}>Giữ gói đang ghim cho kế hoạch này</option>}
            {packs.map((pack) => <option key={pack.versionId} value={pack.versionId}>{pack.title} · v{pack.version} · {pack.coverage?.support === 'SUPPORTED_LIVE' ? 'O1–O4 được hỗ trợ' : 'Khám phá có giới hạn'}</option>)}
          </select>
          <span className="block text-xs font-normal text-muted-foreground">Xác nhận gói, phiên bản và trọng tâm trước khi lưu. Đổi phiên bản không chuyển hoặc chấm lại lượt cũ.</span>
          {serverSelection?.packVersionId && packVersionId !== serverSelection.packVersionId && <p className="text-sm font-normal text-amber-800" role="note">Bạn đang chọn một phiên bản khác cho mục tiêu mới. Kế hoạch trước sẽ vào lịch sử, giữ phiên bản và bằng chứng cũ. Các lượt tự luyện không tự chuyển giữa phiên bản.</p>}
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm font-semibold text-slate-700">Phần kiến thức muốn tập trung
            <select aria-label="Phần kiến thức muốn tập trung" value={customTopicMode ? CUSTOM_TOPIC_OPTION : topicKey} onChange={(event) => {
              if (event.target.value === CUSTOM_TOPIC_OPTION) {
                setCustomTopicMode(true);
                if (selectedTopicIsInPack) setTopicKey('');
                return;
              }
              setCustomTopicMode(false);
              setTopicKey(event.target.value);
            }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <option value="">Toàn bộ gói kiến thức</option>
              {selectedTopicUnits.map((unit) => <option key={unit.key} value={unit.key}>{unit.title}</option>)}
              <option value={CUSTOM_TOPIC_OPTION}>Chủ đề khác (chưa xác nhận coverage)</option>
            </select>
            {customTopicMode && <input aria-label="Chủ đề khác" value={topicKey} onChange={(event) => setTopicKey(event.target.value)} placeholder="Ví dụ: Kubernetes hoặc SQL" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />}
            <span className="block text-xs font-normal text-muted-foreground">Chỉ Unit/concept được map trong gói đã ghim nằm trong coverage của journey này. Chủ đề tự nhập chỉ ghi nhận nhu cầu, chưa được kiểm tra hoặc xác nhận hỗ trợ.</span>
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">Ngân sách học mỗi tuần (phút)
            <input type="number" min={15} max={10080} value={weeklyBudgetMinutes} onChange={(event) => setWeeklyBudgetMinutes(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700 md:col-span-2">Kết quả bạn muốn đạt (ghi chú của bạn)
            <textarea value={targetOutcome} onChange={(event) => setTargetOutcome(event.target.value)} placeholder="Mô tả outcome có thể quan sát được" className="min-h-20 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">Nếu gặp trở ngại...
            <input value={implementationObstacle} onChange={(event) => setImplementationObstacle(event.target.value)} placeholder="Ví dụ: không có thời gian buổi tối" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">Tôi sẽ hành động...
            <input value={implementationAction} onChange={(event) => setImplementationAction(event.target.value)} placeholder="Ví dụ: học 25 phút trước giờ làm" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" className="rounded-xl font-bold" onClick={() => void saveSelection()} disabled={saving || !ownerLoaded}>{saving ? 'Đang lưu…' : 'Xác nhận và lưu phạm vi này'}</Button>
          {!ownerLoaded && <Button variant="outline" onClick={() => setOwnerReloadKey(key => key + 1)}>Thử tải mục tiêu</Button>}
          {syncMessage && <p className="text-xs font-medium text-muted-foreground" role="status">{syncMessage}</p>}
        </div>
        {historyError && <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800" role="status"><span>{historyError}</span><Button type="button" size="sm" variant="outline" onClick={() => setHistoryReloadKey(key => key + 1)}>Thử tải lịch sử</Button></div>}
        {history.length > 0 && <details className="rounded-xl border p-3">
          <summary className="cursor-pointer text-sm font-semibold">Lịch sử mục tiêu ({history.length})</summary>
          <div className="mt-3 space-y-3">
            {history.map(plan => {
              const lifecycle = plan.packLifecycle;
              const replacement = lifecycle?.replacement;
              return <div key={plan.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{plan.targetOutcome || plan.topicKey || plan.goalId} · {lifecycle ? `${lifecycle.title} · v${lifecycle.version} · ${lifecycle.status}` : plan.packVersionId ? 'Không tìm thấy phiên bản đã ghim' : 'Chưa ghim phiên bản'} · {plan.status}</span>
                  {plan.id !== activePlanId && plan.resumeAllowed === true && <Button size="sm" variant="outline" disabled={saving || !ownerLoaded} onClick={() => void resumeSelection(plan)}>Xác nhận tiếp tục mục tiêu này</Button>}
                </div>
                {lifecycle?.status === 'WITHDRAWN' && <p className="mt-2 text-xs text-rose-800" role="status">Phiên bản này đã bị rút{lifecycle.reason ? `: ${lifecycle.reason}` : '.'} Lịch sử và lượt tự luyện vẫn gắn với phiên bản cũ.</p>}
                {lifecycle?.status === 'RETIRED' && <p className="mt-2 text-xs text-amber-800" role="status">Phiên bản này đã ngừng nhận người học mới.{lifecycle.reason ? ` Lý do: ${lifecycle.reason}` : ''} Mục tiêu đã ghim vẫn có thể tiếp tục nếu chủ nội dung còn cho phép.</p>}
                {replacement && <p className="mt-1 text-xs text-slate-700">Phiên bản thay thế được ghi nhận: {replacement.title} · v{replacement.version} · {replacement.status}. {replacement.contentAvailable ? 'Lượt tự luyện và bằng chứng cũ không tự chuyển sang phiên bản này.' : 'Phiên bản thay thế hiện không khả dụng; lịch sử và bằng chứng cũ được giữ nguyên.'}</p>}
                {lifecycle && ['RETIRED', 'WITHDRAWN'].includes(lifecycle.status) && !replacement && <p className="mt-1 text-xs text-slate-600">Chủ nội dung chưa chỉ định phiên bản thay thế khả dụng.</p>}
                {plan.packVersionId && !lifecycle && <p className="mt-2 text-xs text-slate-600" role="status">Không thể tiếp tục vì phiên bản đã ghim không còn trong Course. Lịch sử vẫn được giữ nguyên.</p>}
              </div>;
            })}
          </div>
        </details>}
      </CardContent>
    </Card>
  );
}
