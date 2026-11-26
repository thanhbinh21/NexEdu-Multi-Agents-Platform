'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, Compass, Target } from 'lucide-react';
import {
  getCurrentGoalPlanAction,
  getGoalHistoryAction,
  resumeGoalAction,
  type GoalPlanDto,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { catalogPathHref } from '@/lib/learning/learning-path-catalog-ui';
import { PersonalPathEditor } from './personal-path-editor';
import { ConfirmDialog } from '@/components/ui/dialog';
import { learningGoalLabel, learningLifecycleLabel } from '@/lib/learning/learning-labels';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { guardUnsavedNavigation } from '@/lib/learning/unsaved-navigation';

type GoalHistory = GoalPlanDto[];

export type LearningGoalId = 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';

function selectionLabel(plan: GoalPlanDto): string {
  if (plan.personalPath) return `${plan.personalPath.title} · bản ${plan.personalPathRevision ?? 0}`;
  const saved = plan.catalogSelection;
  if (saved) {
    const selectedFocus = saved.focusModuleKey ?? saved.focus;
    const focusLabel = selectedFocus ? saved.modules.find((module) => module.key === selectedFocus)?.title ?? selectedFocus : '';
    const focus = focusLabel ? ` · trọng tâm ${focusLabel}` : '';
    const mode = saved.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn kiến thức';
    return `${saved.title} · ${mode}${focus}`;
  }
  return plan.targetOutcome || plan.topicKey || learningGoalLabel(plan.goalId);
}

function lifecycleText(plan: GoalPlanDto): string {
  const saved = plan.catalogSelection;
  if (plan.personalPath && saved) return `Mẫu ${saved.title} · bản gốc ${saved.catalogVersion} · bản riêng ${plan.personalPathRevision ?? 0}`;
  const lifecycle = plan.catalogLifecycle;
  if (saved && lifecycle && lifecycle.status !== 'PUBLISHED') {
    return `${saved.title} · bản ${saved.catalogVersion} · ${learningLifecycleLabel(lifecycle.status)}`;
  }
  if (saved) return `${saved.title} · bản ${saved.catalogVersion}`;
  if (plan.packLifecycle) return `${plan.packLifecycle.title} · bản ${plan.packLifecycle.version} · ${learningLifecycleLabel(plan.packLifecycle.status)}`;
  return plan.packVersionId ? 'Phiên bản kiến thức đã lưu' : 'Lộ trình trước đây';
}

function planNotice(plan: GoalPlanDto): string | null {
  const lifecycle = plan.catalogLifecycle;
  if (!lifecycle || lifecycle.status === 'PUBLISHED') return null;
  if (lifecycle.status === 'WITHDRAWN') return lifecycle.notice || 'Phiên bản đã được rút. Lịch sử và lượt tự luyện cũ vẫn được giữ.';
  if (lifecycle.status === 'RETIRED') return lifecycle.notice || 'Phiên bản đã ngừng nhận lựa chọn mới. Lịch sử vẫn gắn với phiên bản đã lưu.';
  if (lifecycle.status === 'MISSING') return 'Không tìm thấy phiên bản catalog đã lưu. Lịch sử vẫn được giữ; không tự thay bằng phiên bản mới.';
  return 'Chưa thể kiểm tra trạng thái phiên bản lúc này. Lựa chọn đã lưu vẫn được giữ.';
}

export function GoalOnboarding({ userId, returnTo, onPlanChange }: {
  userId: string;
  returnTo?: string | null;
  onPlanChange?: (plan: GoalPlanDto | null) => void;
}) {
  const safeReturnTo = normalizeReturnIntent(returnTo) ?? '/learning-packs';
  const [plan, setPlan] = useState<GoalPlanDto | null>(null);
  const [personalPathDirty, setPersonalPathDirty] = useState(false);
  const [personalPathSaving, setPersonalPathSaving] = useState(false);
  const [history, setHistory] = useState<GoalHistory>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [ownerLoaded, setOwnerLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; confirmLabel: string; variant?: 'danger'; onConfirm: () => void | Promise<void> } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const pendingResumeRef = useRef<{ planId: string; expectedActivePlanId: string | null; key: string } | null>(null);
  const requestRef = useRef(0);
  const router = useRouter();

  useEffect(() => {
    if (!personalPathDirty) return;
    return guardUnsavedNavigation((target) => setConfirmation({
      title: 'Bỏ thay đổi chưa lưu?',
      message: 'Rời trang sẽ bỏ bản nháp lộ trình riêng.',
      confirmLabel: 'Rời trang',
      variant: 'danger',
      onConfirm: () => router.push(target),
    }));
  }, [personalPathDirty, router]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setOwnerLoaded(false);
      try {
        const [current, savedHistory] = await Promise.all([getCurrentGoalPlanAction(userId), getGoalHistoryAction(userId)]);
        if (!active) return;
        if (current.success) {
          const currentPlan = current.data ?? null;
          setPlan(currentPlan);
          onPlanChange?.(currentPlan);
          setOwnerLoaded(true);
          setMessage(null);
        } else {
          setOwnerLoaded(false);
          setMessage(current.message || 'Chưa tải được lộ trình đã lưu. Tải lại để xem dữ liệu lịch sử.');
        }
        if (savedHistory.success && savedHistory.data) {
          setHistory(savedHistory.data);
          setHistoryError(null);
        } else {
          setHistoryError(savedHistory.message || 'Chưa tải được lịch sử lộ trình.');
        }
      } catch {
        if (active) {
          setOwnerLoaded(false);
          setMessage('Chưa kết nối được dịch vụ học tập. Lựa chọn và lịch sử chưa được thay đổi.');
          setHistoryError('Chưa tải được lịch sử lộ trình.');
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [onPlanChange, reloadKey, userId]);

  const handlePersonalPathSaved = useCallback((saved: { planId: string; revision: number; snapshot: NonNullable<GoalPlanDto['personalPath']> }) => {
    setPlan((current) => current?.id === saved.planId
      ? { ...current, personalPath: saved.snapshot, personalPathRevision: saved.revision }
      : current);
    setHistory((current) => current.map((item) => item.id === saved.planId
      ? { ...item, personalPath: saved.snapshot, personalPathRevision: saved.revision }
      : item));
  }, []);

  const resumeSelection = async (historical: GoalPlanDto, confirmed = false) => {
    const activePlanId = plan?.id ?? null;
    if (saving || personalPathSaving || !ownerLoaded || historical.id === activePlanId || historical.resumeAllowed !== true) return;
    if (!confirmed) {
      setConfirmation({
        title: 'Tiếp tục lộ trình đã lưu?',
        message: personalPathDirty ? 'Lộ trình này sẽ được chọn để học tiếp. Bản nháp lộ trình riêng hiện tại sẽ bị bỏ.'
          : 'Lộ trình này sẽ được chọn để học tiếp.',
        confirmLabel: 'Tiếp tục lộ trình',
        variant: personalPathDirty ? 'danger' : undefined,
        onConfirm: () => resumeSelection(historical, true),
      });
      return;
    }
    if (pendingResumeRef.current?.planId !== historical.id) {
      pendingResumeRef.current = { planId: historical.id, expectedActivePlanId: activePlanId, key: crypto.randomUUID() };
    }
    const command = pendingResumeRef.current;
    const requestId = ++requestRef.current;
    setSaving(true);
    setMessage(null);
    try {
      const result = await resumeGoalAction(command.planId, command.expectedActivePlanId, command.key, userId);
      if (requestId !== requestRef.current) return;
      if (result.success && result.data) {
        pendingResumeRef.current = null;
        setPlan(result.data);
        onPlanChange?.(result.data);
        setMessage('Đã tiếp tục lộ trình đã lưu. Tiến trình cũ vẫn gắn với đúng phiên bản.');
        setReloadKey((current) => current + 1);
      } else if (result.code === 409) {
        pendingResumeRef.current = null;
        setMessage('Lộ trình đang hoạt động đã thay đổi ở nơi khác. Đang tải lại trạng thái hiện tại.');
        setReloadKey((current) => current + 1);
      } else {
        setMessage(result.message || 'Chưa thể tiếp tục lộ trình này.');
      }
    } catch {
      if (requestId === requestRef.current) setMessage('Chưa xác nhận được việc tiếp tục lộ trình. Thử lại cùng lượt.');
    } finally {
      if (requestId === requestRef.current) setSaving(false);
    }
  };

  if (!ownerLoaded) {
    return <Card className="border-primary/15 bg-white"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><p role="status">{message || 'Đang tải lộ trình và lịch sử của bạn…'}</p><Button type="button" variant="outline" onClick={() => setReloadKey((current) => current + 1)}>Tải lại</Button></CardContent></Card>;
  }

  const activePlanId = plan?.id ?? null;
  const saved = plan?.catalogSelection;
  const detailHref = saved ? catalogPathHref(saved.catalogKey, saved.catalogVersion, safeReturnTo, saved) : null;
  return <div className="space-y-4">
    {plan ? <Card className="rounded-2xl border-primary/20 bg-primary/[0.04]">
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3"><div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Target className="size-4" /></div><div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{plan.status === 'ACTIVE' ? 'Lộ trình đã lưu' : 'Lộ trình lịch sử'}</p>
            <p className="mt-1 font-bold text-slate-800">{selectionLabel(plan)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{lifecycleText(plan)}</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Lượt tự luyện và tiến trình cũ vẫn gắn với phiên bản đã lưu.</p>
          </div></div>
          {detailHref && <Button asChild variant="outline"><Link href={detailHref}><BookOpen className="size-4" /> Xem lịch sử nội dung</Link></Button>}
        </div>
        {planNotice(plan) && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{planNotice(plan)}</p>}
        {plan.status === 'ACTIVE' && plan.catalogSelection && <PersonalPathEditor
          key={`${userId}:${plan.id}`}
          planId={plan.id}
          userId={userId}
          onDirtyChange={setPersonalPathDirty}
          onSavingChange={setPersonalPathSaving}
          onSaved={handlePersonalPathSaved}
        />}
      </CardContent>
    </Card> : <Card className="rounded-2xl border-primary/20 bg-white shadow-sm">
      <CardHeader className="pb-3"><CardTitle className="text-lg">Lộ trình Goal đã chuyển sang chế độ lịch sử</CardTitle><CardDescription>Lựa chọn mới được tạo trong Roadmap. Các mục tiêu và lượt học đã lưu vẫn được giữ để xem lại.</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap gap-2"><Button asChild><Link href="/roadmaps"><Compass className="size-4" />Khám phá roadmap</Link></Button><Button asChild variant="outline"><Link href="/my-roadmaps">Mở lộ trình của tôi</Link></Button></CardContent>
    </Card>}
    {history.length > 0 && <details className="rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold">Lịch sử lộ trình ({history.length})</summary><HistoryList history={history} activePlanId={activePlanId} saving={saving || personalPathSaving} onResume={resumeSelection} /></details>}
    {historyError && <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800" role="status"><span>{historyError}</span><Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((current) => current + 1)}>Thử tải lịch sử</Button></div>}
    {message && <p className="text-sm text-muted-foreground" role="status">{message}</p>}
    <ConfirmDialog
      isOpen={Boolean(confirmation)}
      onClose={() => setConfirmation(null)}
      onConfirm={() => confirmation?.onConfirm()}
      title={confirmation?.title ?? ''}
      message={confirmation?.message ?? ''}
      confirmLabel={confirmation?.confirmLabel ?? 'Xác nhận'}
      variant={confirmation?.variant ?? 'default'}
    />
  </div>;
}

function HistoryList({ history, activePlanId, saving, onResume }: { history: GoalHistory; activePlanId: string | null; saving: boolean; onResume: (plan: GoalPlanDto) => void }) {
  return <div className="mt-3 space-y-3">
    {history.map((item) => {
      const notice = planNotice(item);
      return <div key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><p className="font-semibold text-slate-800">{selectionLabel(item)}</p><p className="mt-1 text-xs text-slate-600">{lifecycleText(item)} · {learningLifecycleLabel(item.status)}</p></div>
          {item.id !== activePlanId && item.resumeAllowed === true && <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => onResume(item)}>Tiếp tục lộ trình này</Button>}
        </div>
        {notice && <p className="mt-2 text-xs text-amber-800" role="status">{notice}</p>}
        {item.packLifecycle?.replacement && <p className="mt-2 text-xs text-slate-600">Có phiên bản thay thế được ghi nhận: {item.packLifecycle.replacement.title} · bản {item.packLifecycle.replacement.version}. Lượt tự luyện và bằng chứng cũ không tự chuyển.</p>}
        {item.catalogSelection?.status === 'WITHDRAWN' && <p className="mt-2 text-xs text-rose-800">Phiên bản catalog đã bị rút. Lịch sử vẫn giữ nguyên.</p>}
      </div>;
    })}
  </div>;
}
