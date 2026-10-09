'use client';

import { useEffect, useState } from 'react';
import { BookOpenCheck, Download, FilePlus2, GitBranch, Pencil, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import {
  createAdminFoundationDraftAction,
  exportAdminFoundationPackAction,
  getAdminFoundationDraftAction,
  getAdminGoalPacksAction,
  getAdminPathVersionsAction,
  getAdminSkillFrameworkAction,
  publishAdminFoundationDraftAction,
  publishGoalPackVersionAction,
  restoreAdminFoundationVersionAction,
  reviewAdminFoundationDraftAction,
  updateAdminFoundationDraftAction,
  withdrawAdminFoundationVersionAction,
  type AdminFoundationDraftDto,
  type AdminGoalPackDto,
  type AdminPathVersionDto,
  type AdminSkillFrameworkDto,
} from '@/app/actions/admin';
import { editorStateToInput, draftToEditorState, firstUnitMissingConceptKeyIndex, GoalPackStructuredEditor, type GoalPackEditorState } from '@/components/instructor/goal-pack-structured-editor';
import type { CreatorGoalPackDraftInput } from '@/app/actions/instructor';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AdminReviewedFieldBaselineReview } from '@/components/admin/admin-reviewed-field-baseline-review';

export default function AdminLearningFoundationPage() {
  const [framework, setFramework] = useState<AdminSkillFrameworkDto | null>(null);
  const [paths, setPaths] = useState<AdminPathVersionDto[]>([]);
  const [packs, setPacks] = useState<AdminGoalPackDto[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeDraft, setActiveDraft] = useState<AdminFoundationDraftDto | null>(null);
  const [editor, setEditor] = useState<GoalPackEditorState>(() => draftToEditorState());
  const [changeSummary, setChangeSummary] = useState('');
  const [reviewNote, setReviewNote] = useState('Đã đối chiếu nội dung, ví dụ, đáp án và cơ sở sử dụng nguồn trên revision này.');
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState('');
  const [editorDirty, setEditorDirty] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [lifecycleTarget, setLifecycleTarget] = useState<{ versionId: string; action: 'WITHDRAW' | 'RESTORE' } | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');

  async function refreshPacks() {
    const result = await getAdminGoalPacksAction();
    if (result.success && result.data) setPacks(result.data);
    else if (!result.success) setMessage(result.message);
  }

  async function openDraft(versionId: string) {
    setEditorBusy(true);
    const result = await getAdminFoundationDraftAction(versionId);
    setEditorBusy(false);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể mở Foundation revision.');
      return;
    }
    setActiveDraft(result.data);
    setEditor(draftToEditorState(result.data));
    setChangeSummary(result.data.changeSummary || '');
    setExpectedUpdatedAt(result.data.updatedAt);
    setEditorDirty(false);
    setEditorOpen(true);
    setMessage(null);
  }

  function beginNewPack() {
    setActiveDraft(null);
    setEditor({ ...draftToEditorState(), key: `FOUNDATION_${crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`, goalId: 'FOUNDATION' });
    setChangeSummary('Initial NexEdu Foundation revision');
    setExpectedUpdatedAt('');
    setEditorDirty(true);
    setEditorOpen(true);
    setMessage(null);
  }

  async function beginRevision(versionId: string) {
    setEditorBusy(true);
    const result = await getAdminFoundationDraftAction(versionId);
    setEditorBusy(false);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể tải version nguồn cho revision mới.');
      return;
    }
    setActiveDraft(null);
    setEditor(draftToEditorState(result.data));
    setChangeSummary(`Revision mới dựa trên v${result.data.version}: `);
    setExpectedUpdatedAt('');
    setEditorDirty(true);
    setEditorOpen(true);
    setMessage(null);
  }

  async function saveDraft() {
    if (changeSummary.trim().length < 5) {
      setMessage('Change summary cần mô tả lý do thay đổi, tối thiểu 5 ký tự.');
      return;
    }
    const missingConceptKeyIndex = firstUnitMissingConceptKeyIndex(editor);
    if (missingConceptKeyIndex !== null) {
      setMessage(`Unit ${missingConceptKeyIndex + 1}: mở Ánh xạ kỹ thuật và nhập Concept key (ít nhất 2 ký tự).`);
      document.getElementById(`goal-pack-unit-mapping-${missingConceptKeyIndex}`)?.setAttribute('open', '');
      document.getElementById(`goal-pack-unit-concept-key-${missingConceptKeyIndex}`)?.focus();
      return;
    }
    const input: CreatorGoalPackDraftInput & { changeSummary: string } = { ...editorStateToInput(editor), changeSummary: changeSummary.trim() };
    setEditorBusy(true);
    const result = activeDraft
      ? await updateAdminFoundationDraftAction(activeDraft.id, { ...input, expectedUpdatedAt })
      : await createAdminFoundationDraftAction(input);
    setEditorBusy(false);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể lưu Foundation draft.');
      return;
    }
    setMessage('Draft đã lưu. Review cần chạy lại sau mỗi lần sửa nội dung.');
    await refreshPacks();
    await openDraft(result.data.id);
  }

  async function reviewDraft() {
    if (!activeDraft || editorDirty || reviewNote.trim().length < 10) {
      setMessage('Lưu hết thay đổi và ghi review note ít nhất 10 ký tự trước khi review.');
      return;
    }
    setEditorBusy(true);
    const result = await reviewAdminFoundationDraftAction(activeDraft.id, { expectedUpdatedAt, note: reviewNote.trim() });
    setEditorBusy(false);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể ghi internal review cho version này.');
      return;
    }
    setActiveDraft({ ...activeDraft, internalReview: result.data.internalReview, updatedAt: result.data.updatedAt });
    setExpectedUpdatedAt(result.data.updatedAt);
    setMessage('Internal review được gắn với đúng content hash của draft này.');
    await refreshPacks();
  }

  async function publishDraft() {
    if (!activeDraft || editorDirty) return;
    setEditorBusy(true);
    const result = await publishAdminFoundationDraftAction(activeDraft.id, expectedUpdatedAt);
    setEditorBusy(false);
    if (!result.success) {
      setMessage(result.message || 'Không thể publish Foundation revision.');
      return;
    }
    setMessage(`Đã publish ${activeDraft.key} v${result.data?.version}.`);
    setEditorOpen(false);
    setActiveDraft(null);
    await refreshPacks();
  }

  async function exportHistory(key: string) {
    const result = await exportAdminFoundationPackAction(key);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể xuất canonical history.');
      return;
    }
    const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${key.toLowerCase()}-foundation-history.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage('Đã tải canonical history. Lưu tệp trong scripts/seed/foundation-recovery/ để đưa revision vào backup/reseed nguồn.');
  }

  async function commitLifecycleCommand() {
    if (!lifecycleTarget || lifecycleReason.trim().length < 10) {
      setMessage('Lý do lifecycle cần ít nhất 10 ký tự.');
      return;
    }
    setEditorBusy(true);
    const current = await getAdminFoundationDraftAction(lifecycleTarget.versionId);
    if (!current.success || !current.data) {
      setEditorBusy(false);
      setMessage(current.message || 'Không thể tải version để xác nhận lifecycle.');
      return;
    }
    const command = { expectedUpdatedAt: current.data.updatedAt, reason: lifecycleReason.trim(), commandId: crypto.randomUUID() };
    const result = lifecycleTarget.action === 'WITHDRAW'
      ? await withdrawAdminFoundationVersionAction(lifecycleTarget.versionId, command)
      : await restoreAdminFoundationVersionAction(lifecycleTarget.versionId, command);
    setEditorBusy(false);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể lưu thay đổi lifecycle.');
      return;
    }
    setMessage(lifecycleTarget.action === 'WITHDRAW' ? 'Version đã rút khỏi phục vụ; history và lý do được giữ lại.' : 'Đã tạo bản restore thành draft mới; review và publish để phục vụ lại.');
    setLifecycleTarget(null);
    setLifecycleReason('');
    await refreshPacks();
    if (lifecycleTarget.action === 'RESTORE') await openDraft(result.data.id);
  }

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getAdminSkillFrameworkAction(),
      getAdminPathVersionsAction(),
      getAdminGoalPacksAction(),
    ]).then(([frameworkOutcome, pathOutcome, packOutcome]) => {
      if (!active) return;
      if (frameworkOutcome.status === 'fulfilled') {
        if (frameworkOutcome.value.success) setFramework(frameworkOutcome.value.data);
        else setMessage(frameworkOutcome.value.message);
      }
      if (pathOutcome.status === 'fulfilled') {
        if (pathOutcome.value.success && pathOutcome.value.data) setPaths(pathOutcome.value.data);
        else if (!pathOutcome.value.success) setMessage(pathOutcome.value.message);
      }
      if (packOutcome.status === 'fulfilled') {
        if (packOutcome.value.success && packOutcome.value.data) setPacks(packOutcome.value.data);
        else if (!packOutcome.value.success) setMessage(packOutcome.value.message);
      }
    });
    return () => { active = false; };
  }, []);

  const nonFoundationPacks = packs.filter((pack) => !pack.isFoundation);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Khung năng lực & Lộ trình"
        title="Nền tảng học tập"
        description="Theo dõi taxonomy, mô tả hành vi, phiên bản lộ trình và ranh giới nội dung học viên đang tiếp cận."
        variant="workspace"
      />

      {message && <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">{message}</div>}

      <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="border-b border-slate-200">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-base">NEXEDU Foundation</CardTitle>
              <CardDescription className="mt-1 max-w-3xl text-sm leading-6">Nội dung nền tảng do NEXEDU duy trì độc lập với Creator và Course. Admin có thể soạn draft, review nội bộ theo đúng revision, publish, sửa, rút và khôi phục.</CardDescription>
            </div>
            <Button type="button" onClick={beginNewPack}><FilePlus2 className="mr-2 size-4" />Tạo nội dung Foundation</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          {packs.filter((pack) => pack.isFoundation).length === 0 && <p className="text-sm text-slate-600">Chưa có NEXEDU Foundation pack. Tạo nội dung đầu tiên tại đây.</p>}
          {packs.filter((pack) => pack.isFoundation).map((pack) => {
            const latest = [...pack.versions].sort((a, b) => b.version - a.version)[0];
            const hasDraft = pack.versions.some((version) => version.status === 'DRAFT');
            const revisionSource = pack.versions.find((version) => version.status === 'PUBLISHED') ?? latest;
            return <section key={pack.id} className="space-y-3 border-b border-slate-200 pb-4 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="font-semibold text-slate-900">{pack.title}</h2><p className="mt-1 text-xs text-slate-600">{pack.key} · {pack.versions.length} phiên bản · Owner NEXEDU Foundation</p></div>
                <div className="flex flex-wrap gap-2">
                  {revisionSource && !hasDraft && <Button type="button" variant="outline" size="sm" disabled={editorBusy} onClick={() => void beginRevision(revisionSource.id)}>Tạo revision</Button>}
                  <Button type="button" variant="outline" size="sm" disabled={editorBusy} onClick={() => void exportHistory(pack.key)}><Download className="mr-1.5 size-3.5" />Xuất canonical history</Button>
                </div>
              </div>
              <div className="space-y-2">
                {[...pack.versions].sort((a, b) => b.version - a.version).map((version) => <div key={version.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">v{version.version}</span><StatusBadge status={version.status} size="sm" /><span className="text-xs text-slate-600">{version.unitCount} unit · {version.changeSummary || 'Không có change summary'}</span></div>
                    <div className="flex flex-wrap gap-2">
                      {version.status === 'DRAFT' && <Button type="button" size="sm" variant="outline" disabled={editorBusy} onClick={() => void openDraft(version.id)}><Pencil className="mr-1.5 size-3.5" />Sửa draft</Button>}
                      {(version.status === 'PUBLISHED' || version.status === 'RETIRED') && <Button type="button" size="sm" variant="outline" disabled={editorBusy} onClick={() => { setLifecycleTarget({ versionId: version.id, action: 'WITHDRAW' }); setLifecycleReason(''); }}>Rút khỏi phục vụ</Button>}
                      {(version.status === 'WITHDRAWN' || version.status === 'RETIRED') && <Button type="button" size="sm" variant="outline" disabled={editorBusy} onClick={() => { setLifecycleTarget({ versionId: version.id, action: 'RESTORE' }); setLifecycleReason(''); }}><RotateCcw className="mr-1.5 size-3.5" />Khôi phục thành draft</Button>}
                    </div>
                  </div>
                  {version.withdrawalReason && <p className="text-xs text-amber-900">Lý do rút: {version.withdrawalReason}</p>}
                  {lifecycleTarget?.versionId === version.id && <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
                    <Label htmlFor={`lifecycle-reason-${version.id}`} className="text-xs font-semibold">{lifecycleTarget.action === 'WITHDRAW' ? 'Lý do rút nội dung khỏi phục vụ' : 'Lý do tạo bản khôi phục'}</Label>
                    <Textarea id={`lifecycle-reason-${version.id}`} value={lifecycleReason} onChange={(event) => setLifecycleReason(event.target.value)} placeholder="Nêu rõ nội dung cần hạn chế hoặc lý do khôi phục version này." />
                    <div className="flex gap-2"><Button type="button" size="sm" disabled={editorBusy || lifecycleReason.trim().length < 10} onClick={() => void commitLifecycleCommand()}>{editorBusy ? 'Đang xử lý…' : lifecycleTarget.action === 'WITHDRAW' ? 'Xác nhận rút' : 'Tạo draft khôi phục'}</Button><Button type="button" size="sm" variant="outline" onClick={() => setLifecycleTarget(null)}>Hủy</Button></div>
                  </div>}
                </div>)}
              </div>
            </section>;
          })}
          <p className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">Backup nguồn: tải canonical history sau khi publish, lưu JSON trong <code>scripts/seed/foundation-recovery/</code> và đưa vào source control. Reseed sẽ khôi phục revision cùng IDs/history; snapshot không chứa learner answers.</p>
        </CardContent>
      </Card>

      {editorOpen && <Card className="rounded-2xl border-primary/25 bg-white shadow-sm">
        <CardHeader className="border-b border-slate-200">
          <CardTitle className="text-base">{activeDraft ? `Biên tập ${activeDraft.key} · v${activeDraft.version}` : 'Biên tập Foundation draft'}</CardTitle>
          <CardDescription>Chỉnh sửa bản nháp tạo revision mới. Review nội bộ chỉ áp dụng cho đúng content hash và cần thực hiện lại sau khi sửa.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1.5 text-xs"><span className="font-semibold">Pack key</span><Input disabled={Boolean(activeDraft)} value={editor.key} onChange={(event) => { setEditor((current) => ({ ...current, key: event.target.value.toUpperCase() })); setEditorDirty(true); }} placeholder="FOUNDATION_HTTP_REQUESTS" /></label>
            <label className="space-y-1.5 text-xs"><span className="font-semibold">Tiêu đề</span><Input value={editor.title} onChange={(event) => { setEditor((current) => ({ ...current, title: event.target.value })); setEditorDirty(true); }} placeholder="Nền tảng HTTP request/response" /></label>
          </div>
          <label className="block space-y-1.5 text-xs"><span className="font-semibold">Mô tả</span><Textarea value={editor.description} onChange={(event) => { setEditor((current) => ({ ...current, description: event.target.value })); setEditorDirty(true); }} placeholder="Phạm vi kiến thức và lợi ích cho người học." /></label>
          <label className="block space-y-1.5 text-xs"><span className="font-semibold">Prerequisites</span><Textarea value={editor.prerequisites.join('\n')} onChange={(event) => { setEditor((current) => ({ ...current, prerequisites: event.target.value.split('\n') })); setEditorDirty(true); }} placeholder="Mỗi dòng một kiến thức cần có hoặc được dạy trong path." /></label>
          <label className="block space-y-1.5 text-xs"><span className="font-semibold">Change summary</span><Textarea value={changeSummary} onChange={(event) => { setChangeSummary(event.target.value); setEditorDirty(true); }} placeholder="Lý do và tác động learner của revision này." /></label>
          <GoalPackStructuredEditor value={editor} onChange={(next) => { setEditor(next); setEditorDirty(true); }} courses={[]} assessmentReferences={{}} practicalReferences={[]} retrievalDefinitions={[]} editable />
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
            <Button type="button" disabled={editorBusy} onClick={() => void saveDraft()}>{editorBusy ? 'Đang lưu…' : 'Lưu draft'}</Button>
            {activeDraft && <>
              <Button type="button" variant="outline" disabled={editorBusy || editorDirty} onClick={() => void reviewDraft()}><ShieldCheck className="mr-1.5 size-4" />Review nội bộ</Button>
              <Button type="button" variant="outline" disabled={editorBusy || editorDirty || activeDraft.internalReview?.authority !== 'NEXEDU_INTERNAL'} onClick={() => void publishDraft()}><Send className="mr-1.5 size-4" />Publish version</Button>
            </>}
            <Button type="button" variant="ghost" disabled={editorBusy} onClick={() => { setEditorOpen(false); setActiveDraft(null); }}>Đóng editor</Button>
          </div>
          {activeDraft && <div className="space-y-2 rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-700">{activeDraft.internalReview?.authority === 'NEXEDU_INTERNAL' ? `Đã review nội bộ bởi Admin lúc ${activeDraft.internalReview.reviewedAt}.` : 'Chưa có internal review trên nội dung đã lưu.'}</p>
            <label className="block space-y-1 text-xs"><span className="font-semibold">Review note</span><Input value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} /></label>
          </div>}
        </CardContent>
      </Card>}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex items-center gap-2 text-primary">
              <ShieldCheck className="size-5" />
              <CardTitle className="text-base font-bold text-foreground">Khung kỹ năng đã công bố</CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              {framework ? `${framework.framework.name} · v${framework.version} · ${framework.skills.length} kỹ năng` : 'Chưa có framework nào được công bố.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {framework?.skills.map((skill) => (
              <details key={skill.key} className="rounded-xl border border-white/70 bg-white/60 p-3.5 shadow-xs">
                <summary className="cursor-pointer text-xs font-bold text-foreground">
                  {skill.name} <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">{skill.key}</span>
                </summary>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {skill.descriptors.map((descriptor) => (
                    <div key={descriptor.level} className="rounded-lg border border-white/70 bg-white/70 p-2.5 shadow-2xs">
                      <p className="text-[11px] font-bold text-foreground">Cấp độ {descriptor.level} · {descriptor.label}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">{descriptor.behavior}</p>
                    </div>
                  ))}
                </div>
              </details>
            ))}
            {framework && (
              <p className="text-[11px] text-muted-foreground font-mono">
                Quan hệ: {framework.associations.map((association) => `${association.fromSkillKey} ${association.relationType} ${association.toSkillKey}`).join(' · ') || 'Chưa khai báo'}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex items-center gap-2 text-primary">
              <GitBranch className="size-5" />
              <CardTitle className="text-base font-bold text-foreground">Phiên bản lộ trình học</CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">Chỉ hiển thị lộ trình đã ghim framework và phiên bản khóa học.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {paths.length === 0 && <p className="text-xs text-muted-foreground italic">Chưa có phiên bản lộ trình nào.</p>}
            {paths.map((path) => (
              <div key={path.id} className="rounded-xl border border-white/70 bg-white/60 p-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-bold text-foreground">{path.title}</p>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">v{path.version}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground font-medium">
                  {path.goalId} · framework v{path.frameworkVersion} · {path.items.length} bài học
                </p>
                <p className="mt-2 text-[10px] font-mono text-muted-foreground/80">
                  {path.items.map((item) => item.courseVersion ? `${item.courseVersion.title} (${item.courseVersion.status})` : 'Chưa có phiên bản').join(' · ')}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex items-center gap-2 text-primary">
            <BookOpenCheck className="size-5" />
            <CardTitle className="text-base font-bold text-foreground">Gói học tập theo mục tiêu (Goal Learning Packs)</CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Phiên bản gói là vùng chứa nội dung cho mục tiêu học tập; việc xuất bản không làm thay đổi lộ trình hoặc tiến độ của người học. Trạng thái sẵn sàng kiểm tra cấu trúc và mapping, không xác nhận độ chính xác, quyền sử dụng hoặc review chuyên môn của nội dung.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          {nonFoundationPacks.length === 0 && <p className="text-xs text-muted-foreground italic">Chưa có gói học tập nào trong mục Course/Creator.</p>}
          {nonFoundationPacks.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-white/70 bg-white/60 p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-foreground">{pack.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{pack.key} · {pack.description || 'Chưa có mô tả'}</p>
                </div>
                <span className="rounded-full bg-white/80 border border-white/80 px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground shadow-2xs">
                  {pack.versions.length} phiên bản
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {pack.versions.map((version) => (
                  <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/70 bg-white/70 px-3 py-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-foreground">v{version.version}</p>
                      <span className="text-[11px] text-muted-foreground">· {version.goalId} · {version.unitCount} bài ·</span>
                      <StatusBadge status={version.status} size="sm" />
                    </div>
                    {version.status === 'DRAFT' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <AdminReviewedFieldBaselineReview versionId={version.id} onReviewed={() => void refreshPacks()} />
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-xl h-7 text-xs font-semibold gap-1 bg-white/70 shadow-xs"
                          onClick={() => void publishGoalPackVersionAction(version.id, version.updatedAt).then(async (result) => {
                            setMessage(result.success ? `Đã xuất bản ${pack.key} v${version.version}.` : result.message);
                            if (result.success) await refreshPacks();
                          })}
                          disabled={!version.updatedAt}
                        >
                          <Send className="size-3" /> Xuất bản
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
