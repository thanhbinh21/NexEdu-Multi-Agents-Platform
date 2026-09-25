'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, FilePlus2, KeyRound, LockKeyhole, RefreshCw, Rocket, Save, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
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
    <div className="space-y-8">
      <PageHeader
        eyebrow="Goal Pack Authoring"
        title="Learning Foundation Packs"
        description="Author structured units, map producer references và xuất bản sau khi vượt qua readiness preflight."
        variant="workspace"
        actions={
          <Button type="button" variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={startNewDraft}>
            <FilePlus2 className="mr-2 size-4" /> Draft mới
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(16rem,0.75fr)_minmax(0,1.5fr)]">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-white/50 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Draft của bạn</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Mở lại đúng version để tiếp tục chỉnh sửa.</CardDescription>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Tải lại danh sách draft" onClick={() => void refreshList()} disabled={loadingList}>
              <RefreshCw className={`size-4 ${loadingList ? 'animate-spin' : ''}`} />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {loadingList && <p className="rounded-xl border border-dashed border-white/60 p-4 text-xs text-muted-foreground">Đang tải draft...</p>}
            {!loadingList && packs.length === 0 && <p className="rounded-xl border border-dashed border-white/60 p-4 text-xs text-muted-foreground">Chưa có goal pack draft.</p>}
            {packs.map((pack) => (
              <div key={pack.id} className="glass-panel rounded-xl border-white/70 p-3.5">
                <p className="truncate text-sm font-bold text-foreground">{pack.key}</p>
                <p className="mt-1 truncate text-xs font-semibold text-muted-foreground">{pack.title}</p>
                <div className="mt-3 space-y-1.5">
                  {pack.versions.map((version) => (
                    <button
                      key={version.id}
                      type="button"
                      onClick={() => openDraft(version.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all ${
                        versionId === version.id
                          ? 'border-primary/40 bg-primary/10 text-primary shadow-xs'
                          : 'border-white/60 bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground'
                      }`}
                    >
                      <span>v{version.version} · {statusLabel(version.status)}</span>
                      <span className="text-muted-foreground">{version.unitCount} unit</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold text-foreground">{editorTitle}</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">Draft có thể lưu từng bước; publish chỉ mở khi local và producer preflight đều READY.</CardDescription>
              </div>
              {draft && <StatusBadge status={draft.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED'} customLabel={statusLabel(draft.status)} size="sm" />}
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            {errorMessage && <StatusMessage type="error" message={errorMessage} />}
            {successMessage && <StatusMessage type="success" message={successMessage} />}
            {loadingDraft ? (
              <div className="rounded-xl border border-dashed border-white/60 p-8 text-center text-sm font-medium text-muted-foreground">Đang tải bản nháp...</div>
            ) : (
              <>
                {!editable && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50/60 p-3 text-xs font-semibold text-amber-900">
                    <LockKeyhole className="mt-0.5 size-4 shrink-0 text-amber-700" /> Version đã publish/retire là snapshot bất biến. Hãy tạo draft version mới để chỉnh sửa.
                  </div>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="goal-pack-key" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pack key</Label>
                    <Input id="goal-pack-key" value={editor.key} disabled={!editable || Boolean(draft)} onChange={(event) => updateEditor((current) => ({ ...current, key: event.target.value.toUpperCase() }))} placeholder="FOUNDATION_RETRY" className="rounded-xl" />
                    <p className="text-[11px] text-muted-foreground">Key không đổi sau lần tạo đầu tiên.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="goal-pack-goal" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Goal</Label>
                    <Select
                      id="goal-pack-goal"
                      value={editor.goalId}
                      disabled={!editable}
                      onChange={(event) => updateEditor((current) => ({ ...current, goalId: event.target.value as CreatorGoalId }))}
                      options={GOAL_OPTIONS}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="goal-pack-title" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tiêu đề</Label>
                  <Input id="goal-pack-title" value={editor.title} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, title: event.target.value }))} placeholder="Backend reliability foundation" className="rounded-xl" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="goal-pack-description" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Mô tả</Label>
                  <Textarea id="goal-pack-description" value={editor.description} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, description: event.target.value }))} placeholder="Pack này giúp learner đạt được điều gì?" className="min-h-24" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="goal-pack-claims" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Target claims <span className="font-normal text-muted-foreground">(mỗi dòng một claim)</span></Label>
                  <Textarea id="goal-pack-claims" value={editor.targetClaims.join('\n')} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, targetClaims: event.target.value.split('\n') }))} placeholder={'reason-about-retries\nchoose-idempotency-boundary'} className="min-h-28 font-mono text-sm" />
                </div>
                <GoalPackStructuredEditor value={editor} onChange={(next) => { setPreflight(null); setEditor(next); }} courses={courses} assessmentReferences={assessmentReferences} practicalReferences={practicalReferences} retrievalDefinitions={retrievalDefinitions} editable={editable} />
                {draft && draftAssistanceConfig && <DraftAssistancePanel versionId={versionId} draftUpdatedAt={expectedUpdatedAt || draft.updatedAt} editor={editor} config={draftAssistanceConfig} editable={editable} onApplied={handleDraftAssistanceApplied} />}
                {preflight && (
                  <div className={`rounded-xl border p-4 text-xs font-medium ${preflight.status === 'READY' ? 'border-emerald-300/70 bg-emerald-50/70 text-emerald-900' : 'border-amber-300/70 bg-amber-50/70 text-amber-900'}`}>
                    <p className="font-bold text-sm">Preflight: {preflight.status === 'READY' ? 'Sẵn sàng xuất bản' : 'Còn điều kiện chưa đạt'}</p>
                    {preflight.blockers.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4">
                        {preflight.blockers.map((blocker, index) => <li key={`${blocker.source}-${blocker.referenceId || 'local'}-${index}`}>{blocker.source}: {blocker.reason}</li>)}
                      </ul>
                    ) : (
                      <p className="mt-1">Producer references đã resolve và local content contract đã đáp ứng đầy đủ.</p>
                    )}
                  </div>
                )}
                <div className="flex flex-col gap-3 border-t border-white/50 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <ArrowLeft className="size-3.5" />
                    <Link href="/instructor" className="hover:text-primary transition-colors">Về Creator overview</Link>
                    {draft && <span>· Cập nhật {formatDate(draft.updatedAt)}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={() => void runPreflight()} disabled={!versionId || loadingDraft || saving || publishing} className="rounded-xl font-bold bg-white/70 shadow-xs">
                      <ShieldCheck className="mr-2 size-4" /> Preflight
                    </Button>
                    <Button type="button" variant="outline" onClick={() => void handlePublish()} disabled={!versionId || !editable || preflight?.status !== 'READY' || saving || publishing} className="rounded-xl font-bold bg-white/70 shadow-xs">
                      <Rocket className="mr-2 size-4" /> {publishing ? 'Đang xuất bản...' : 'Xuất bản'}
                    </Button>
                    <Button type="button" onClick={() => void handleSave()} disabled={saving || !editable} className="rounded-xl font-bold shadow-xs">
                      <Save className="mr-2 size-4" /> {saving ? 'Đang lưu...' : draft ? 'Lưu draft' : 'Tạo & lưu draft'}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
