'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BriefcaseBusiness, BookOpen, Check, Compass, RotateCcw, Target } from 'lucide-react';
import type { CatalogSelectionInput, LearningPathCatalogDto, LearningMode } from '@lms/types';
import {
  getCurrentGoalPlanAction,
  getGoalHistoryAction,
  getPublicLearningPathCatalogAction,
  resumeGoalAction,
  saveGoalPlanAction,
  type GoalPlanDto,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { catalogPathHref } from '@/lib/learning-path-catalog-ui';
import { PersonalPathEditor } from './personal-path-editor';
import { learningGoalLabel, learningLifecycleLabel } from '@/lib/learning-labels';
import { normalizeReturnIntent } from '@/lib/return-intent';

export type LearningGoalId = 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';

type Experience = 'BEGINNER' | 'SOME_EXPERIENCE' | 'WORKING_DEVELOPER';
type GoalHistory = GoalPlanDto[];

function isLearningMode(value: string | null): value is LearningMode {
  return value === 'KNOWLEDGE' || value === 'INTERVIEW';
}

function isTaxonomyKey(value: string | null): value is string {
  return Boolean(value && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value));
}

function isFocusValue(value: string | null): value is string {
  return Boolean(value && value.trim().length > 0 && value.trim().length <= 300 && !/[\u0000-\u001f\u007f]/.test(value));
}

function modeLabel(mode: LearningMode | undefined): string {
  return mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn kiến thức';
}

function selectionLabel(plan: GoalPlanDto): string {
  if (plan.personalPath) return `${plan.personalPath.title} · bản ${plan.personalPathRevision ?? 0}`;
  const saved = plan.catalogSelection;
  if (saved) {
    const selectedFocus = saved.focusModuleKey ?? saved.focus;
    const focusLabel = selectedFocus ? saved.modules.find((module) => module.key === selectedFocus)?.title ?? selectedFocus : '';
    const focus = focusLabel ? ` · trọng tâm ${focusLabel}` : '';
    return `${saved.title} · ${modeLabel(saved.mode)}${focus}`;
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

export function GoalOnboarding({
  userId,
  onGoalChange,
  catalogPaths: suppliedCatalogPaths,
  returnTo,
  initialCatalogSelection,
  onPlanChange,
}: {
  userId: string;
  onGoalChange?: (goalId: LearningGoalId) => void;
  catalogPaths?: LearningPathCatalogDto[];
  returnTo?: string | null;
  initialCatalogSelection?: CatalogSelectionInput;
  onPlanChange?: (plan: GoalPlanDto | null) => void;
}) {
  const searchParams = useSearchParams();
  const routeMode = isLearningMode(searchParams.get('mode')) ? searchParams.get('mode') as LearningMode : null;
  const routeTopic = isTaxonomyKey(searchParams.get('topic')) ? searchParams.get('topic')! : '';
  const routeRole = isTaxonomyKey(searchParams.get('role')) ? searchParams.get('role')! : '';
  const routeFocus = isFocusValue(searchParams.get('focus')) ? searchParams.get('focus')!.trim() : '';
  const routeFocusModuleKey = isFocusValue(searchParams.get('focusModuleKey')) ? searchParams.get('focusModuleKey')!.trim() : '';
  const initialCatalogVersionId = initialCatalogSelection?.catalogVersionId;
  const initialCatalogMode = initialCatalogSelection?.mode;
  const initialCatalogTopicKey = initialCatalogSelection?.topicKey;
  const initialCatalogRoleKey = initialCatalogSelection?.roleKey;
  const initialCatalogFocus = initialCatalogSelection?.focus;
  const initialCatalogFocusModuleKey = initialCatalogSelection?.focusModuleKey;
  const hasInitialCatalogSelection = initialCatalogVersionId !== undefined;
  const editRequested = searchParams.get('editGoal') === '1';
  const safeReturnTo = normalizeReturnIntent(returnTo) ?? '/learning-packs';
  const [mode, setMode] = useState<LearningMode>(initialCatalogSelection?.mode ?? routeMode ?? 'KNOWLEDGE');
  const [topicKey, setTopicKey] = useState(initialCatalogSelection?.topicKey ?? routeTopic);
  const [roleKey, setRoleKey] = useState(initialCatalogSelection?.roleKey ?? routeRole);
  const [focus, setFocus] = useState(initialCatalogSelection?.focus ?? routeFocus);
  const [focusModuleKey, setFocusModuleKey] = useState(initialCatalogFocusModuleKey ?? routeFocusModuleKey);
  const [experience, setExperience] = useState<Experience>('BEGINNER');
  const [selectedVersionId, setSelectedVersionId] = useState(initialCatalogSelection?.catalogVersionId ?? '');
  const [fetchedCatalogPaths, setFetchedCatalogPaths] = useState<LearningPathCatalogDto[]>([]);
  const catalogPaths = suppliedCatalogPaths ?? fetchedCatalogPaths;
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [plan, setPlan] = useState<GoalPlanDto | null>(null);
  const [personalPathDirty, setPersonalPathDirty] = useState(false);
  const [personalPathSaving, setPersonalPathSaving] = useState(false);
  const [history, setHistory] = useState<GoalHistory>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [ownerLoaded, setOwnerLoaded] = useState(false);
  const [editing, setEditing] = useState(editRequested);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);
  const pendingSaveRef = useRef<{ signature: string; key: string } | null>(null);
  const pendingResumeRef = useRef<{ planId: string; expectedActivePlanId: string | null; key: string } | null>(null);
  const conflictDraftRef = useRef<CatalogSelectionInput | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (suppliedCatalogPaths) return;
    let active = true;
    void getPublicLearningPathCatalogAction().then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setFetchedCatalogPaths(result.data);
        setCatalogError(null);
      } else {
        setCatalogError(result.message || 'Chưa tải được danh sách lộ trình.');
      }
    }).catch(() => { if (active) setCatalogError('Dịch vụ lộ trình học hiện không khả dụng.'); });
    return () => { active = false; };
  }, [catalogReloadKey, suppliedCatalogPaths]);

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
          if (currentPlan) {
            if (!conflictDraftRef.current) setExperience(currentPlan.experience);
            if (!conflictDraftRef.current && !hasInitialCatalogSelection && currentPlan.catalogSelection) {
              setMode(currentPlan.catalogSelection.mode);
              setTopicKey(currentPlan.catalogSelection.topicKey ?? '');
              setRoleKey(currentPlan.catalogSelection.roleKey ?? '');
              setFocus(currentPlan.catalogSelection.focus ?? '');
              setFocusModuleKey(currentPlan.catalogSelection.focusModuleKey ?? '');
              setSelectedVersionId(currentPlan.catalogSelection.catalogVersionId);
            }
            onGoalChange?.(currentPlan.goalId);
            const savedSelection = currentPlan.catalogSelection;
            const detailBaseMatches = Boolean(savedSelection && hasInitialCatalogSelection
              && savedSelection.catalogVersionId === initialCatalogVersionId
              && savedSelection.mode === initialCatalogMode
              && (savedSelection.topicKey ?? undefined) === initialCatalogTopicKey
              && (savedSelection.roleKey ?? undefined) === initialCatalogRoleKey
              && (savedSelection.focusModuleKey ?? undefined) === initialCatalogFocusModuleKey);
            const detailContextDiffers = Boolean(savedSelection && hasInitialCatalogSelection && (
              !detailBaseMatches
              || (initialCatalogFocus !== undefined && (savedSelection.focus ?? undefined) !== initialCatalogFocus)
              || (initialCatalogFocusModuleKey !== undefined && (savedSelection.focusModuleKey ?? undefined) !== initialCatalogFocusModuleKey)
            ));
            if (!conflictDraftRef.current && detailBaseMatches && initialCatalogFocus === undefined) {
              setFocus(savedSelection?.focus ?? '');
            }
            if (!conflictDraftRef.current && detailBaseMatches && initialCatalogFocusModuleKey === undefined) {
              setFocusModuleKey(savedSelection?.focusModuleKey ?? '');
            }
            if (conflictDraftRef.current) setEditing(true);
            else if (hasInitialCatalogSelection && (!savedSelection || detailContextDiffers)) setEditing(true);
            else if (!editRequested) setEditing(false);
          } else {
            setEditing(true);
            if (!conflictDraftRef.current) {
              setMode(initialCatalogMode ?? routeMode ?? 'KNOWLEDGE');
              setTopicKey(initialCatalogTopicKey ?? routeTopic);
              setRoleKey(initialCatalogRoleKey ?? routeRole);
              setFocus(initialCatalogFocus ?? routeFocus);
              setFocusModuleKey(initialCatalogFocusModuleKey ?? routeFocusModuleKey);
              if (hasInitialCatalogSelection) setSelectedVersionId(initialCatalogVersionId);
            }
          }
          setOwnerLoaded(true);
          setMessage(null);
        } else {
          setOwnerLoaded(false);
          setMessage(current.message || 'Chưa tải được lộ trình đã lưu. Tải lại trước khi thay đổi.');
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
          setMessage('Chưa kết nối được dịch vụ học tập. Lựa chọn hiện có chưa được thay đổi.');
          setHistoryError('Chưa tải được lịch sử lộ trình.');
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [editRequested, hasInitialCatalogSelection, initialCatalogFocus, initialCatalogFocusModuleKey, initialCatalogMode, initialCatalogRoleKey, initialCatalogTopicKey, initialCatalogVersionId, onGoalChange, onPlanChange, reloadKey, routeFocus, routeFocusModuleKey, routeMode, routeRole, routeTopic, userId]);

  const publishedPaths = useMemo(() => catalogPaths.filter((path) => path.version.status === 'PUBLISHED'), [catalogPaths]);
  const modePaths = publishedPaths.filter((path) => path.version.selection?.mode === mode);
  const topicOptions = [...new Set(modePaths.flatMap((path) => path.version.selection?.topicKey ? [path.version.selection.topicKey] : []))].sort();
  const roleOptions = [...new Set(modePaths.flatMap((path) => path.version.selection?.roleKey ? [path.version.selection.roleKey] : []))].sort();
  const selectedKey = mode === 'INTERVIEW' ? roleKey : topicKey;
  const availablePaths = modePaths.filter((path) => {
    const metadata = path.version.selection;
    return !selectedKey || (mode === 'INTERVIEW' ? metadata?.roleKey : metadata?.topicKey) === selectedKey;
  });
  const selectedPath = availablePaths.find((path) => path.version.id === selectedVersionId) ?? availablePaths[0] ?? null;
  const focusModules = selectedPath?.version.sections.flatMap((section) => section.modules)
    .filter((module) => module.canStart && module.references.length > 0) ?? [];
  const selectedFocusModule = focusModules.find((module) => module.key === focusModuleKey);
  const requestedVersionUnavailable = Boolean(hasInitialCatalogSelection && selectedVersionId === initialCatalogVersionId
    && !availablePaths.some((path) => path.version.id === initialCatalogVersionId));
  const activePlanId = plan?.id ?? null;

  const handlePersonalPathDirty = useCallback((dirty: boolean) => setPersonalPathDirty(dirty), []);
  const handlePersonalPathSaving = useCallback((isSaving: boolean) => setPersonalPathSaving(isSaving), []);
  const handlePersonalPathSaved = useCallback((saved: { planId: string; revision: number; snapshot: NonNullable<GoalPlanDto['personalPath']> }) => {
    setPlan((current) => current?.id === saved.planId
      ? { ...current, personalPath: saved.snapshot, personalPathRevision: saved.revision }
      : current);
    setHistory((current) => current.map((item) => item.id === saved.planId
      ? { ...item, personalPath: saved.snapshot, personalPathRevision: saved.revision }
      : item));
  }, []);
  const focusValid = focus.trim().length <= 300 && !/[\u0000-\u001f\u007f]/.test(focus);

  const changeMode = (nextMode: LearningMode) => {
    if (mode === nextMode) return;
    setMode(nextMode);
    setTopicKey('');
    setRoleKey('');
    setSelectedVersionId('');
    setFocusModuleKey('');
  };

  const saveSelection = async () => {
    if (!selectedPath || !ownerLoaded || saving || !focusValid) return;
    const metadata = selectedPath.version.selection;
    const catalogSelection: CatalogSelectionInput = {
      catalogVersionId: selectedPath.version.id,
      mode,
      ...(mode === 'KNOWLEDGE' && metadata?.topicKey ? { topicKey: metadata.topicKey } : {}),
      ...(mode === 'INTERVIEW' && metadata?.roleKey ? { roleKey: metadata.roleKey } : {}),
      ...(focus.trim() ? { focus: focus.trim() } : {}),
      ...(selectedFocusModule ? { focusModuleKey: selectedFocusModule.key } : {}),
    };
    const signature = JSON.stringify({ catalogSelection, experience, activePlanId });
    if (pendingSaveRef.current?.signature !== signature) pendingSaveRef.current = { signature, key: crypto.randomUUID() };
    const requestId = ++requestRef.current;
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveGoalPlanAction({
        catalogSelection,
        experience,
        expectedActivePlanId: activePlanId,
        idempotencyKey: pendingSaveRef.current.key,
      }, userId);
      if (requestId !== requestRef.current) return;
      if (result.success && result.data) {
        pendingSaveRef.current = null;
        conflictDraftRef.current = null;
        pendingResumeRef.current = null;
        setPlan(result.data);
        onPlanChange?.(result.data);
        setHistory((current) => [result.data!, ...current.filter((item) => item.id !== result.data!.id)]);
        setEditing(false);
        setMessage('Đã lưu lựa chọn lộ trình. Lượt tự luyện cũ vẫn gắn với phiên bản trước.');
        onGoalChange?.(result.data.goalId);
      } else if (result.code === 409) {
        pendingSaveRef.current = null;
        conflictDraftRef.current = catalogSelection;
        setMessage('Lộ trình đang hoạt động đã thay đổi ở nơi khác. Đang tải lại để giữ bản nháp của bạn trước khi xác nhận lại.');
        setReloadKey((current) => current + 1);
      } else {
        setMessage(result.message || 'Chưa lưu được lựa chọn. Giữ nguyên bản nháp và thử lại.');
      }
    } catch {
      if (requestId === requestRef.current) setMessage('Chưa xác nhận được thay đổi. Giữ nguyên bản nháp và thử lại cùng lượt khi kết nối phục hồi.');
    } finally {
      if (requestId === requestRef.current) setSaving(false);
    }
  };

  const resumeSelection = async (historical: GoalPlanDto) => {
    if (saving || personalPathSaving || !ownerLoaded || historical.id === activePlanId || historical.resumeAllowed !== true) return;
    if (personalPathDirty && !window.confirm('Bản nháp lộ trình riêng chưa lưu. Tiếp tục sẽ bỏ thay đổi này.')) return;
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
        setEditing(false);
        setMessage('Đã tiếp tục lộ trình đã lưu. Tiến trình cũ vẫn gắn với đúng phiên bản.');
        onGoalChange?.(result.data.goalId);
        setReloadKey((current) => current + 1);
      } else if (result.code === 409) {
        pendingResumeRef.current = null;
        setMessage('Lộ trình hoạt động đã thay đổi ở nơi khác. Đang tải lại trạng thái hiện tại.');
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

  if (plan && !editing) {
    const saved = plan.catalogSelection;
    const detailHref = saved ? catalogPathHref(saved.catalogKey, saved.catalogVersion, safeReturnTo, saved) : null;
    return <Card className="rounded-2xl border-primary/20 bg-primary/[0.04]">
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Target className="size-4" /></div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{plan.status === 'ACTIVE' ? 'Lộ trình đang học' : 'Lộ trình đã lưu'}</p>
              <p className="mt-1 font-bold text-slate-800">{selectionLabel(plan)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{lifecycleText(plan)}</p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Tự luyện ghi nhận tiến trình trong phạm vi đã chọn; không tự xác nhận thành thạo hay outcome ngoài phạm vi.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {detailHref && <Button asChild variant="outline"><Link href={detailHref}><BookOpen className="size-4" /> Xem lộ trình</Link></Button>}
            <Button type="button" variant="outline" disabled={saving || personalPathSaving} onClick={() => {
              if (personalPathDirty && !window.confirm('Bản nháp lộ trình riêng chưa lưu. Chọn lộ trình khác sẽ bỏ các thay đổi này.')) return;
              setPersonalPathDirty(false);
              setEditing(true);
              setMessage(null);
            }}><RotateCcw className="size-4" /> Chọn lộ trình khác</Button>
          </div>
        </div>
        {planNotice(plan) && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{planNotice(plan)}</p>}
        {plan.status === 'ACTIVE' && plan.catalogSelection && <PersonalPathEditor
          key={`${userId}:${plan.id}`}
          planId={plan.id}
          userId={userId}
          onDirtyChange={handlePersonalPathDirty}
          onSavingChange={handlePersonalPathSaving}
          onSaved={handlePersonalPathSaved}
        />}
        {history.length > 0 && <details className="rounded-xl border border-slate-200 bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold">Lịch sử lộ trình ({history.length})</summary>
          <HistoryList history={history} activePlanId={activePlanId} saving={saving || personalPathSaving} onResume={resumeSelection} />
        </details>}
        {historyError && <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800" role="status"><span>{historyError}</span><Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((current) => current + 1)}>Thử tải lịch sử</Button></div>}
        {message && <p className="text-sm text-muted-foreground" role="status">{message}</p>}
      </CardContent>
    </Card>;
  }

  return <Card className="rounded-2xl border-primary/20 bg-white shadow-sm">
    <CardHeader className="pb-3">
      <div className="flex items-center gap-2 text-primary"><Target className="size-5" /><CardTitle className="text-lg">Chọn lộ trình học</CardTitle></div>
      <CardDescription>Chọn cách học và chủ đề hoặc vai trò phù hợp. Kinh nghiệm là thông tin tự khai để chọn điểm bắt đầu; không phải bằng chứng năng lực.</CardDescription>
      <p className="text-xs leading-relaxed text-muted-foreground">Khi đổi lựa chọn, kế hoạch trước sẽ vào lịch sử. Phiên bản và lượt tự luyện cũ được giữ nguyên, không tự chuyển sang lộ trình mới.</p>
    </CardHeader>
    <CardContent className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-700">Cách học</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { mode: 'KNOWLEDGE' as const, title: 'Học và ôn kiến thức', description: 'Học các chủ đề nền tảng theo từng mô-đun.', icon: Compass },
            { mode: 'INTERVIEW' as const, title: 'Luyện phỏng vấn', description: 'Ôn kiến thức theo vai trò và phạm vi đã công bố.', icon: BriefcaseBusiness },
          ]).map((item) => {
            const Icon = item.icon;
            const active = mode === item.mode;
            return <button key={item.mode} type="button" aria-pressed={active} onClick={() => changeMode(item.mode)} className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-primary/40'}`}>
              <span className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-bold text-slate-800"><Icon className="size-4 text-primary" />{item.title}</span>{active && <Check className="size-4 text-primary" aria-hidden="true" />}</span>
              <span className="mt-2 block text-xs leading-5 text-muted-foreground">{item.description}</span>
            </button>;
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        {mode === 'KNOWLEDGE' ? <label className="space-y-2 text-sm font-semibold text-slate-700">Chủ đề
          <select value={topicKey} onChange={(event) => { setTopicKey(event.target.value); setSelectedVersionId(''); setFocusModuleKey(''); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Chọn chủ đề</option>{topicOptions.map((key) => <option key={key} value={key}>{key}</option>)}
          </select>
        </label> : <label className="space-y-2 text-sm font-semibold text-slate-700">Vai trò
          <select aria-label="Vai trò" value={roleKey} onChange={(event) => { setRoleKey(event.target.value); setSelectedVersionId(''); setFocusModuleKey(''); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Chọn vai trò</option>{roleOptions.map((key) => <option key={key} value={key}>{key}</option>)}
          </select>
        </label>}
        {availablePaths.length > 1 ? <label className="space-y-2 text-sm font-semibold text-slate-700">Lộ trình
          <select value={selectedPath?.version.id ?? ''} onChange={(event) => { setSelectedVersionId(event.target.value); setFocusModuleKey(''); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {availablePaths.map((path) => <option key={path.version.id} value={path.version.id}>{path.version.titleVi || path.version.title}</option>)}
          </select>
        </label> : <label className="space-y-2 text-sm font-semibold text-slate-700">Điểm bắt đầu
          <select value={experience} onChange={(event) => setExperience(event.target.value as Experience)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="BEGINNER">Mới bắt đầu</option><option value="SOME_EXPERIENCE">Đã có trải nghiệm</option><option value="WORKING_DEVELOPER">Đang đi làm</option>
          </select>
        </label>}
        {availablePaths.length > 1 && <label className="space-y-2 text-sm font-semibold text-slate-700">Điểm bắt đầu
          <select value={experience} onChange={(event) => setExperience(event.target.value as Experience)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="BEGINNER">Mới bắt đầu</option><option value="SOME_EXPERIENCE">Đã có trải nghiệm</option><option value="WORKING_DEVELOPER">Đang đi làm</option>
          </select>
        </label>}
        <label className="space-y-2 text-sm font-semibold text-slate-700">Ưu tiên mô-đun (không bắt buộc)
          <select value={focusModuleKey} onChange={(event) => setFocusModuleKey(event.target.value)} disabled={!selectedPath || focusModules.length === 0} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Theo thứ tự trong lộ trình</option>{focusModules.map((module) => <option key={module.key} value={module.key}>{module.title}</option>)}
          </select>
          <span className="block text-xs font-normal text-muted-foreground">Lựa chọn tự báo cáo này chỉ gợi ý một mô-đun đang được công bố; thứ tự và quyền truy cập vẫn do lộ trình và nội dung ghim quyết định.</span>
        </label>
        <label className="space-y-2 text-sm font-semibold text-slate-700">Ghi chú trọng tâm (không bắt buộc)
          <input value={focus} maxLength={300} onChange={(event) => setFocus(event.target.value)} placeholder="Ví dụ: xử lý retry an toàn trong API" aria-invalid={!focusValid} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <span className="block text-xs font-normal text-muted-foreground">Ghi lại ngữ cảnh bạn muốn tập trung. Ghi chú không thay đổi nội dung hoặc đánh giá.</span>
        </label>
      </div>

      {selectedPath ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Lộ trình đã chọn</p>
        <p className="mt-1 font-semibold text-slate-900">{selectedPath.version.titleVi || selectedPath.version.title}</p>
        <p className="mt-1 text-sm leading-5 text-slate-600">{selectedPath.version.description}</p>
        <p className="mt-2 text-xs text-slate-600">{selectedPath.version.coverage.note}</p>
        {requestedVersionUnavailable && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><p>Phiên bản đang xem không còn nhận lựa chọn mới. Bạn có thể xem lại lịch sử hoặc chủ động chọn phiên bản đang phát hành.</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setSelectedVersionId(selectedPath.version.id)}>Chọn bản {selectedPath.version.version} đang phát hành</Button></div>}
        {selectedPath.version.sections.flatMap((section) => section.modules).filter((module) => module.canStart).length === 0 && <p className="mt-2 text-xs text-amber-800">Chưa có mô-đun khả dụng để lưu lộ trình này.</p>}
      </div> : catalogError ? <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-amber-800"><span>{catalogError}</span><Button type="button" size="sm" variant="outline" onClick={() => setCatalogReloadKey((current) => current + 1)}>Tải lại danh sách</Button></div> : <p role="status" className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-muted-foreground">{catalogPaths.length === 0 ? 'Đang tải lộ trình hoặc chưa có nội dung phù hợp.' : 'Chưa có lộ trình đã công bố phù hợp với lựa chọn này.'}</p>}

      {plan && <p className="text-sm text-amber-800" role="note">Lưu lộ trình mới sẽ lưu lựa chọn hiện tại vào lịch sử. Tiến trình cũ không chuyển sang lựa chọn mới.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" className="rounded-xl font-bold" onClick={() => void saveSelection()} disabled={saving || !ownerLoaded || !selectedPath || !selectedKey || !focusValid || requestedVersionUnavailable || !selectedPath.version.sections.some((section) => section.modules.some((module) => module.canStart))}>{saving ? 'Đang lưu…' : plan ? 'Xác nhận đổi lộ trình' : 'Lưu lộ trình'}</Button>
        {plan && <Button type="button" variant="outline" disabled={saving} onClick={() => { setEditing(false); setMessage(null); }}>Giữ lựa chọn hiện tại</Button>}
        {!plan && selectedPath && <Button asChild variant="outline"><Link href={catalogPathHref(selectedPath.key, selectedPath.version.version, safeReturnTo, { mode: selectedPath.version.selection?.mode ?? mode, ...(selectedPath.version.selection?.topicKey ? { topicKey: selectedPath.version.selection.topicKey } : {}), ...(selectedPath.version.selection?.roleKey ? { roleKey: selectedPath.version.selection.roleKey } : {}), ...(focus ? { focus } : {}), ...(selectedFocusModule ? { focusModuleKey: selectedFocusModule.key } : {}) })}>Xem lộ trình</Link></Button>}
        {message && <p className="text-sm text-muted-foreground" role="status">{message}</p>}
      </div>
      {historyError && <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800" role="status"><span>{historyError}</span><Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((current) => current + 1)}>Thử tải lịch sử</Button></div>}
      {history.length > 0 && <details className="rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Lịch sử lộ trình ({history.length})</summary>
        <HistoryList history={history} activePlanId={activePlanId} saving={saving} onResume={resumeSelection} />
      </details>}
    </CardContent>
  </Card>;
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
