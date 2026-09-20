'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, FilePlus2, KeyRound, LockKeyhole, RefreshCw, Rocket, Save, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusMessage } from '@/components/ui/status-message';
import { Textarea } from '@/components/ui/textarea';
import {
  createCreatorGoalPackDraftAction,
  getDraftAssistanceConfigAction,
  getCreatorAssessmentReferencesAction,
  getCreatorGoalPackDraftAction,
  getCreatorGoalPackPreflightAction,
  getCreatorGoalPacksAction,
  getCreatorPracticalReferencesAction,
  getCreatorRetrievalDefinitionsAction,
  getInstructorCoursesAction,
  publishCreatorGoalPackAction,
  updateCreatorGoalPackDraftAction,
  type CreatorAssessmentReferenceDto,
  type CreatorGoalId,
  type CreatorGoalPackDraftDto,
  type CreatorGoalPackDto,
  type CreatorGoalPackPreflightDto,
  type CreatorPracticalReferenceDto,
  type CreatorRetrievalDefinitionDto,
  type DraftAssistanceConfigDto,
  type CourseDto,
} from '@/app/actions/instructor';
import { draftToEditorState, editorStateToInput, GoalPackStructuredEditor, type GoalPackEditorState } from '@/components/instructor/goal-pack-structured-editor';
import { DraftAssistancePanel } from '@/components/instructor/draft-assistance-panel';

const GOAL_OPTIONS: Array<{ value: CreatorGoalId; label: string }> = [
  { value: 'FOUNDATION', label: 'Foundation' },
  { value: 'INTERVIEW', label: 'Interview' },
  { value: 'TECHNOLOGY_UPDATE', label: 'Technology update' },
];

function formatDate(value: string) {
  return new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
}

function statusLabel(status: string) {
  if (status === 'PUBLISHED') return 'Đã publish';
  if (status === 'RETIRED') return 'Đã retire';
  return 'Bản nháp';
}

export default function CreatorLearningPacksPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const versionId = searchParams.get('versionId');
  const [packs, setPacks] = useState<CreatorGoalPackDto[]>([]);
  const [draft, setDraft] = useState<CreatorGoalPackDraftDto | null>(null);
  const [editor, setEditor] = useState<GoalPackEditorState>(() => draftToEditorState());
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [assessmentReferences, setAssessmentReferences] = useState<Record<string, CreatorAssessmentReferenceDto[]>>({});
  const [practicalReferences, setPracticalReferences] = useState<CreatorPracticalReferenceDto[]>([]);
  const [retrievalDefinitions, setRetrievalDefinitions] = useState<CreatorRetrievalDefinitionDto[]>([]);
  const [draftAssistanceConfig, setDraftAssistanceConfig] = useState<DraftAssistanceConfigDto | null>(null);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [preflight, setPreflight] = useState<CreatorGoalPackPreflightDto | null>(null);
  const assessmentLoading = useRef(new Set<string>());

  const updateEditor = (updater: (current: GoalPackEditorState) => GoalPackEditorState) => {
    setPreflight(null);
    setEditor(updater);
  };

  const refreshList = useCallback(async () => {
    const result = await getCreatorGoalPacksAction();
    if (result.success && result.data) {
      setPacks(result.data);
      setErrorMessage('');
    } else {
      setErrorMessage(result.message || 'Không tải được danh sách goal pack.');
    }
    setLoadingList(false);
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitialData = async () => {
      const [packResult, courseResult, practicalResult, retrievalResult, assistanceConfigResult] = await Promise.all([
        getCreatorGoalPacksAction(),
        getInstructorCoursesAction(),
        getCreatorPracticalReferencesAction(),
        getCreatorRetrievalDefinitionsAction(),
        getDraftAssistanceConfigAction(),
      ]);
      if (!active) return;
      if (packResult.success && packResult.data) setPacks(packResult.data);
      else setErrorMessage(packResult.message || 'Không tải được danh sách goal pack.');
      setLoadingList(false);
      if (courseResult.success && courseResult.data) setCourses(courseResult.data);
      if (practicalResult.success && practicalResult.data) setPracticalReferences(practicalResult.data);
      if (retrievalResult.success && retrievalResult.data) setRetrievalDefinitions(retrievalResult.data);
      if (assistanceConfigResult.success && assistanceConfigResult.data) setDraftAssistanceConfig(assistanceConfigResult.data);
    };
    void loadInitialData();
    return () => { active = false; };
  }, [refreshList]);

  useEffect(() => {
    if (!versionId) return;

    const loadDraft = async () => {
      setLoadingDraft(true);
      const result = await getCreatorGoalPackDraftAction(versionId);
      if (!result.success || !result.data) {
        setDraft(null);
        setErrorMessage(result.message || 'Không tải được bản nháp.');
        setLoadingDraft(false);
        return;
      }

      setDraft(result.data);
      setEditor(draftToEditorState(result.data));
      setExpectedUpdatedAt(result.data.updatedAt);
      setErrorMessage('');
      setSuccessMessage('');
      setPreflight(null);
      setLoadingDraft(false);
    };

    void loadDraft();
  }, [versionId]);

  const courseIds = useMemo(() => [...new Set(editor.units.map((unit) => unit.courseId).filter(Boolean))], [editor.units]);
  const courseIdsKey = courseIds.join('|');

  useEffect(() => {
    const loadAssessmentReferences = async () => {
      for (const courseId of courseIds) {
        if (assessmentReferences[courseId] || assessmentLoading.current.has(courseId)) continue;
        assessmentLoading.current.add(courseId);
        const result = await getCreatorAssessmentReferencesAction(courseId);
        if (result.success && result.data) setAssessmentReferences((current) => ({ ...current, [courseId]: result.data ?? [] }));
        assessmentLoading.current.delete(courseId);
      }
    };
    void loadAssessmentReferences();
  }, [courseIdsKey, assessmentReferences, courseIds]);

  const editable = !draft || draft.status === 'DRAFT';
  const editorTitle = useMemo(() => draft ? `${draft.key} · v${draft.version}` : 'Tạo goal pack draft', [draft]);

  const openDraft = (id: string) => router.push(`/instructor/learning-packs?versionId=${encodeURIComponent(id)}`);

  const startNewDraft = () => {
    setDraft(null);
    setEditor(draftToEditorState());
    setExpectedUpdatedAt('');
    setErrorMessage('');
    setSuccessMessage('');
    setPreflight(null);
    router.push('/instructor/learning-packs');
  };

  const runPreflight = async () => {
    if (!versionId) return;
    setErrorMessage('');
    const result = await getCreatorGoalPackPreflightAction(versionId);
    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không chạy được publish preflight.');
      return;
    }
    setPreflight(result.data);
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    setPreflight(null);
    const input = editorStateToInput(editor);
    const result = versionId && expectedUpdatedAt
      ? await updateCreatorGoalPackDraftAction(versionId, { ...input, expectedUpdatedAt })
      : await createCreatorGoalPackDraftAction(input);

    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không lưu được bản nháp.');
      setSaving(false);
      return;
    }

    setExpectedUpdatedAt(result.data.updatedAt);
    setSuccessMessage('Đã lưu draft. Hãy chạy preflight trước khi publish.');
    await refreshList();
    if (!versionId) router.replace(`/instructor/learning-packs?versionId=${encodeURIComponent(result.data.id)}`);
    setSaving(false);
  };

  const handlePublish = async () => {
    if (!versionId) return;
    setPublishing(true);
    setErrorMessage('');
    setSuccessMessage('');
    const result = await publishCreatorGoalPackAction(versionId);
    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không publish được goal pack.');
      setPublishing(false);
      return;
    }
    setSuccessMessage('Đã publish goal pack. Snapshot này đã khóa; hãy tạo version mới nếu cần chỉnh sửa.');
    await refreshList();
    const refreshed = await getCreatorGoalPackDraftAction(versionId);
    if (refreshed.success && refreshed.data) {
      setDraft(refreshed.data);
      setEditor(draftToEditorState(refreshed.data));
      setExpectedUpdatedAt(refreshed.data.updatedAt);
    }
    setPublishing(false);
  };

  const handleDraftAssistanceApplied = async () => {
    if (!versionId) return;
    const refreshed = await getCreatorGoalPackDraftAction(versionId);
    if (refreshed.success && refreshed.data) {
      setDraft(refreshed.data);
      setEditor(draftToEditorState(refreshed.data));
      setExpectedUpdatedAt(refreshed.data.updatedAt);
      setPreflight(null);
    }
  };

  return (
    <div className="workspace-page">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div><div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary"><KeyRound className="size-3.5" /> Goal pack authoring</div><h1 className="workspace-page-title">Learning foundation packs</h1><p className="workspace-page-description">Author structured units, map producer references và publish sau khi vượt readiness preflight.</p></div>
        <Button type="button" variant="outline" className="rounded-xl font-bold" onClick={startNewDraft}><FilePlus2 className="mr-2 size-4" /> Draft mới</Button>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(16rem,0.75fr)_minmax(0,1.5fr)]">
        <Card className="rounded-2xl border-white/60 bg-white/55 backdrop-blur-md"><CardHeader className="flex flex-row items-start justify-between gap-3"><div><CardTitle className="text-base">Draft của bạn</CardTitle><CardDescription className="text-xs">Mở lại đúng version để tiếp tục chỉnh sửa.</CardDescription></div><Button type="button" variant="ghost" size="icon" aria-label="Tải lại danh sách draft" onClick={() => void refreshList()} disabled={loadingList}><RefreshCw className={`size-4 ${loadingList ? 'animate-spin' : ''}`} /></Button></CardHeader><CardContent className="space-y-3">{loadingList && <p className="rounded-xl border border-dashed p-4 text-xs text-muted-foreground">Đang tải draft...</p>}{!loadingList && packs.length === 0 && <p className="rounded-xl border border-dashed p-4 text-xs text-muted-foreground">Chưa có goal pack draft.</p>}{packs.map((pack) => <div key={pack.id} className="rounded-xl border border-slate-200/70 bg-white/55 p-3"><p className="truncate text-sm font-bold">{pack.key}</p><p className="mt-1 truncate text-xs text-muted-foreground">{pack.title}</p><div className="mt-3 space-y-1.5">{pack.versions.map((version) => <button key={version.id} type="button" onClick={() => openDraft(version.id)} className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${versionId === version.id ? 'border-primary/30 bg-primary/10' : 'border-transparent bg-black/[0.03] hover:border-primary/20 hover:bg-primary/[0.05]'}`}><span className="font-semibold">v{version.version} · {statusLabel(version.status)}</span><span className="text-muted-foreground">{version.unitCount} unit</span></button>)}</div></div>)}</CardContent></Card>

        <Card className="rounded-2xl border-white/60 bg-white/55 backdrop-blur-md"><CardHeader><div className="flex items-center justify-between gap-3"><div><CardTitle className="text-base">{editorTitle}</CardTitle><CardDescription className="text-xs">Draft có thể lưu từng bước; publish chỉ mở khi local và producer preflight đều READY.</CardDescription></div>{draft && <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${draft.status === 'DRAFT' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'}`}>{statusLabel(draft.status)}</span>}</div></CardHeader><CardContent className="space-y-5">{errorMessage && <StatusMessage type="error" message={errorMessage} />}{successMessage && <StatusMessage type="success" message={successMessage} />}{loadingDraft ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Đang tải bản nháp...</div> : <>
          {!editable && <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"><LockKeyhole className="mt-0.5 size-4 shrink-0" /> Version đã publish/retire là snapshot bất biến. Hãy tạo draft version mới để chỉnh sửa.</div>}
          <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="goal-pack-key">Pack key</Label><Input id="goal-pack-key" value={editor.key} disabled={!editable || Boolean(draft)} onChange={(event) => updateEditor((current) => ({ ...current, key: event.target.value.toUpperCase() }))} placeholder="FOUNDATION_RETRY" /><p className="text-[11px] text-muted-foreground">Key không đổi sau lần tạo đầu tiên.</p></div><div className="space-y-2"><Label htmlFor="goal-pack-goal">Goal</Label><select id="goal-pack-goal" value={editor.goalId} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, goalId: event.target.value as CreatorGoalId }))} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">{GOAL_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div></div>
          <div className="space-y-2"><Label htmlFor="goal-pack-title">Tiêu đề</Label><Input id="goal-pack-title" value={editor.title} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, title: event.target.value }))} placeholder="Backend reliability foundation" /></div><div className="space-y-2"><Label htmlFor="goal-pack-description">Mô tả</Label><Textarea id="goal-pack-description" value={editor.description} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, description: event.target.value }))} placeholder="Pack này giúp learner đạt được điều gì?" className="min-h-24" /></div><div className="space-y-2"><Label htmlFor="goal-pack-claims">Target claims <span className="font-normal text-muted-foreground">(mỗi dòng một claim)</span></Label><Textarea id="goal-pack-claims" value={editor.targetClaims.join('\n')} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, targetClaims: event.target.value.split('\n') }))} placeholder={'reason-about-retries\nchoose-idempotency-boundary'} className="min-h-28 font-mono text-sm" /></div>
          <GoalPackStructuredEditor value={editor} onChange={(next) => { setPreflight(null); setEditor(next); }} courses={courses} assessmentReferences={assessmentReferences} practicalReferences={practicalReferences} retrievalDefinitions={retrievalDefinitions} editable={editable} />
          {draft && draftAssistanceConfig && <DraftAssistancePanel versionId={versionId} draftUpdatedAt={expectedUpdatedAt || draft.updatedAt} editor={editor} config={draftAssistanceConfig} editable={editable} onApplied={handleDraftAssistanceApplied} />}
          {preflight && <div className={`rounded-xl border p-3 text-xs ${preflight.status === 'READY' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}><p className="font-bold">Preflight: {preflight.status === 'READY' ? 'sẵn sàng' : 'còn blocker'}</p>{preflight.blockers.length > 0 ? <ul className="mt-2 list-disc space-y-1 pl-4">{preflight.blockers.map((blocker, index) => <li key={`${blocker.source}-${blocker.referenceId || 'local'}-${index}`}>{blocker.source}: {blocker.reason}</li>)}</ul> : <p className="mt-1">Producer references đã resolve và local content contract đã đủ.</p>}</div>}
          <div className="flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-2 text-xs text-muted-foreground"><ArrowLeft className="size-3.5" /><Link href="/instructor" className="hover:text-primary">Về Creator overview</Link>{draft && <span>· Cập nhật {formatDate(draft.updatedAt)}</span>}</div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => void runPreflight()} disabled={!versionId || loadingDraft || saving || publishing} className="rounded-xl font-bold"><ShieldCheck className="mr-2 size-4" /> Preflight</Button><Button type="button" variant="outline" onClick={() => void handlePublish()} disabled={!versionId || !editable || preflight?.status !== 'READY' || saving || publishing} className="rounded-xl font-bold"><Rocket className="mr-2 size-4" /> {publishing ? 'Đang publish...' : 'Publish'}</Button><Button type="button" onClick={() => void handleSave()} disabled={saving || !editable} className="rounded-xl font-bold"><Save className="mr-2 size-4" /> {saving ? 'Đang lưu...' : draft ? 'Lưu draft' : 'Tạo & lưu draft'}</Button></div></div>
        </>}</CardContent></Card>
      </div>
    </div>
  );
}
