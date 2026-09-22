'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BriefcaseBusiness, Check, Compass, LibraryBig, RotateCcw, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentGoalPlanAction, getGoalLearningPacksAction, saveGoalPlanAction, type GoalLearningPackDto } from '@/app/actions/learning';
import { hasPinnedGoalPack } from '@/lib/goal-journey';
import { GUEST_GOAL_DRAFT_KEY } from '@/components/home/guest-goal-prompt';

export type LearningGoalId = 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';
type LearningTimeframe = 'FLEXIBLE' | 'ONE_MONTH' | 'THREE_MONTHS';
type LearningExperience = 'BEGINNER' | 'SOME_EXPERIENCE' | 'WORKING_DEVELOPER';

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
    description: 'Học có cấu trúc để hiểu chắc các khái niệm và workflow cốt lõi.',
    icon: LibraryBig,
  },
  {
    id: 'INTERVIEW',
    title: 'Chuẩn bị phỏng vấn',
    description: 'Tập trung vào skill gap, bài tập thực tế và bằng chứng năng lực.',
    icon: BriefcaseBusiness,
  },
  {
    id: 'TECHNOLOGY_UPDATE',
    title: 'Cập nhật công nghệ',
    description: 'Học nhanh một công nghệ hoặc workflow mới có giá trị thực tế.',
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

function readSelection(userId: string): GoalSelection | null {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoalSelection>;
    if (!parsed.goalId || !LEARNING_GOALS.some((goal) => goal.id === parsed.goalId)) return null;
    if (!parsed.timeframe || !TIMEFRAMES.some((item) => item.value === parsed.timeframe)) return null;
    if (!parsed.experience || !EXPERIENCES.some((item) => item.value === parsed.experience)) return null;
    return parsed as GoalSelection;
  } catch {
    return null;
  }
}

export function GoalOnboarding({ userId, onGoalChange }: { userId: string; onGoalChange?: (goalId: LearningGoalId) => void }) {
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
  const [targetOutcome, setTargetOutcome] = useState('');
  const [weeklyBudgetMinutes, setWeeklyBudgetMinutes] = useState('120');
  const [implementationObstacle, setImplementationObstacle] = useState('');
  const [implementationAction, setImplementationAction] = useState('');
  const [packs, setPacks] = useState<GoalLearningPackDto[]>([]);
  const [packVersionId, setPackVersionId] = useState('');
  const [serverSelection, setServerSelection] = useState<GoalSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const saveRequestRef = useRef(0);
  const guestDraftPendingRef = useRef(false);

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
    void getCurrentGoalPlanAction().then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        const next = { goalId: result.data.goalId, timeframe: result.data.timeframe, experience: result.data.experience, topicKey: result.data.topicKey ?? '', targetOutcome: result.data.targetOutcome ?? '', weeklyBudgetMinutes: result.data.weeklyBudgetMinutes ?? 120, implementationObstacle: result.data.implementationObstacle ?? '', implementationAction: result.data.implementationAction ?? '', packVersionId: result.data.packVersionId ?? undefined };
        setServerSelection(next);
        setGoalId(next.goalId);
        setTimeframe(next.timeframe);
        setExperience(next.experience);
        setTopicKey(next.topicKey ?? '');
        if (!guestDraftPendingRef.current) setTargetOutcome(next.targetOutcome ?? '');
        setWeeklyBudgetMinutes(String(next.weeklyBudgetMinutes ?? 120));
        setImplementationObstacle(next.implementationObstacle ?? '');
        setImplementationAction(next.implementationAction ?? '');
        setPackVersionId(result.data.packVersionId ?? '');
        if (!guestDraftPendingRef.current) onGoalChange?.(next.goalId);
      }
    });
    return () => { active = false; };
  }, [mounted, onGoalChange, userId]);

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    void getGoalLearningPacksAction(goalId).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setPacks(result.data);
        setPackVersionId((current) => result.data?.some((pack) => pack.versionId === current) ? current : result.data?.[0]?.versionId ?? '');
      }
    });
    return () => { active = false; };
  }, [goalId, mounted]);

  const persistedSelection = useMemo(
    () => (mounted ? readSelection(userId) : null),
    [mounted, userId],
  );
  const selection = selectionOverride === undefined ? (serverSelection ?? persistedSelection) : selectionOverride;

  useEffect(() => {
    if (selection?.goalId) onGoalChange?.(selection.goalId);
  }, [onGoalChange, selection?.goalId]);

  const selectedGoal = useMemo(
    () => LEARNING_GOALS.find((goal) => goal.id === selection?.goalId) ?? null,
    [selection],
  );

  if (!mounted) return null;

  const saveSelection = async () => {
    const nextSelection = { goalId, timeframe, experience, topicKey: topicKey.trim() || undefined, targetOutcome: targetOutcome.trim() || undefined, weeklyBudgetMinutes: Math.max(15, Number(weeklyBudgetMinutes) || 120), implementationObstacle: implementationObstacle.trim() || undefined, implementationAction: implementationAction.trim() || undefined, packVersionId: packVersionId || undefined };
    const requestId = ++saveRequestRef.current;
    setSaving(true);
    setSyncMessage(null);
    try {
      // The server is authoritative. Persist to local storage only after the
      // goal plan mutation succeeds, otherwise a failed request would make a
      // new goal appear active on the next render.
      const result = await saveGoalPlanAction(nextSelection);
      if (requestId !== saveRequestRef.current) return;
      if (result.success) {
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
        setSyncMessage('Không thể đồng bộ lúc này; mục tiêu chưa được thay đổi.');
      }
    } catch {
      if (requestId !== saveRequestRef.current) return;
      setSyncMessage('Không thể kết nối tới dịch vụ học tập; mục tiêu chưa được thay đổi.');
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
              <p className="mt-1 text-sm text-muted-foreground">Mục tiêu được lưu vào tài khoản để dùng cho path và gợi ý tiếp theo.</p>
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
        <CardDescription>Chọn một mục tiêu để NexEdu ưu tiên nội dung phù hợp. Bạn có thể đổi bất cứ lúc nào.</CardDescription>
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
                  onClick={() => setGoalId(goal.id)}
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
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Kinh nghiệm hiện tại
            <select value={experience} onChange={(event) => setExperience(event.target.value as LearningExperience)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {EXPERIENCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>

        <label className="block space-y-2 text-sm font-semibold text-slate-700">Gói kiến thức cho mục tiêu
          <select aria-label="Chọn learning pack" value={packVersionId} onChange={(event) => setPackVersionId(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Chưa pin pack (chỉ lưu goal)</option>
            {packs.map((pack) => <option key={pack.versionId} value={pack.versionId}>{pack.title} · v{pack.version}</option>)}
          </select>
          <span className="block text-xs font-normal text-muted-foreground">Gói đã phát hành định nghĩa phần cần đạt; bạn không phải tự đặt chuẩn.</span>
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm font-semibold text-slate-700">Chủ đề hoặc kết quả muốn đạt
            <input value={topicKey} onChange={(event) => setTopicKey(event.target.value)} placeholder="Ví dụ: nền tảng web" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">Ngân sách học mỗi tuần (phút)
            <input type="number" min={15} max={10080} value={weeklyBudgetMinutes} onChange={(event) => setWeeklyBudgetMinutes(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700 md:col-span-2">Kết quả bạn muốn đạt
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
          <Button type="button" className="rounded-xl font-bold" onClick={() => void saveSelection()} disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu mục tiêu'}</Button>
          {syncMessage && <p className="text-xs font-medium text-muted-foreground" role="status">{syncMessage}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
