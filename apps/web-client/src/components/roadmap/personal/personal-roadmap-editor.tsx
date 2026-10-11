'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Archive, Pencil, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import type { PersonalItemRef, PersonalPlacement, PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapDocument, PersonalRoadmapProgressInput, PersonalRoadmapRelation, PersonalRoadmapView, RoadmapDataset } from '@lms/types';
import { personalPlacementId, validatePersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';
import { PersonalItemPicker } from './personal-item-picker';
import { PersonalItemForm } from './personal-item-form';
import { PersonalGroupForm } from './personal-group-form';
import { PersonalChoiceForm } from './personal-choice-form';
import { PersonalRelationForm } from './personal-relation-form';
import { PersonalRecovery } from './personal-recovery';
import { PersonalContinue } from './personal-continue';
import { PersonalRoadmapGraph } from './personal-roadmap-graph';
import { clearPersonalChoiceMembership, movePersonalGroup, personalGroupParentOptions, removePersonalGroup, removePersonalPlacement, setPersonalGroupParent } from './personal-document-edit';
import { personalApi, newPersonalCommandId } from './personal-client';
import { discardPersonalDraft, personalSnapshotDirty, reapplyPersonalDraft, retryPersonalCommand, undoPersonalDraft } from './personal-draft-state';

function personalPlacementLabel(placement: PersonalPlacement, document: PersonalRoadmapDocument, itemById: Map<string, RoadmapDataset['items'][number]>) {
  const ref = placement.ref;
  return ref.kind === 'CANONICAL'
    ? itemById.get(ref.itemId)?.title ?? `Chủ đề ${ref.itemId}`
    : document.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? 'Mục riêng';
}

export function PersonalRoadmapEditor(props: { planId: string; dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapEditorPage key={`${actorId ?? 'guest'}:${props.planId}`} {...props} />;
}

function PersonalRoadmapEditorPage({ planId, dataset }: { planId: string; dataset: RoadmapDataset | null }) {
  const router = useRouter();
  const actorId = usePersonalActorId();
  const draft = usePersonalDraft();
  const loadDraft = draft.load;
  const receiveRemote = draft.receiveRemote;
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  const requestScope = useRef({ actorId, planId, generation: 0 });
  const readSequence = useRef(0);
  const [view, setView] = useState<PersonalRoadmapView | null>(null);
  const [progress, setProgress] = useState<PersonalProgressView | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [originRequests, setOriginRequests] = useState<{ placementId: string; roadmapId: string; sourcePlacementId: string }[]>([]);
  const [focusPlacement, setFocusPlacement] = useState<string | null>(null);
  const [privatePicker, setPrivatePicker] = useState(false);
  const [editingPrivateItemId, setEditingPrivateItemId] = useState<string | null>(null);
  const [structureView, setStructureView] = useState<'sections' | 'graph'>('sections');
  const [pendingChoice, setPendingChoice] = useState<{ choiceSetId: string; candidateId: string | null; body: PersonalRoadmapProgressInput } | null>(null);
  const [choiceIntent, setChoiceIntent] = useState<{ choiceSetId: string; candidateId: string | null; ready: boolean } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<{ commandId: string; expectedRevision: number } | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const dirty = personalSnapshotDirty(draft.state);
  const document = draft.state.draft?.document ?? null;
  const itemById = useMemo(() => new Map(dataset?.items.map((item) => [item.id, item]) ?? []), [dataset]);
  const savedPlacementIds = useMemo(() => new Set(draft.state.base?.document.placements.map((placement) => placement.id) ?? []), [draft.state.base?.document.placements]);

  const refresh = useCallback(async () => {
    const generation = requestScope.current.generation;
    const sequence = ++readSequence.current;
    if (!actorId) { setLoading(false); setLoadError('Đăng nhập để mở lộ trình cá nhân.'); return; }
    const [result, progressResult] = await Promise.all([
      personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId),
      personalApi<PersonalProgressView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, undefined, actorId),
    ]);
    if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
    if (!result.success || !result.data) { setLoadError(result.message); setLoading(false); return; }
    if (!progressResult.success || !progressResult.data) { setLoadError(progressResult.message); setLoading(false); return; }
    setView(result.data); setProgress(progressResult.data); loadDraft(result.data); setLoadError(''); setLoading(false);
  }, [actorId, loadDraft, planId]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);
  useEffect(() => {
    const onHint = (event: Event) => {
      const detail = (event as CustomEvent<{ planId: string }>).detail;
      if (detail.planId !== planId) return;
      const generation = requestScope.current.generation;
      const sequence = ++readSequence.current;
      void personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId).then((result) => { if (activeRef.current && actorRef.current === actorId && requestScope.current.actorId === actorId && requestScope.current.planId === planId && requestScope.current.generation === generation && sequence === readSequence.current && result.success && result.data) receiveRemote(result.data); });
    };
    window.addEventListener('personal-roadmap-refresh-hint', onHint);
    return () => window.removeEventListener('personal-roadmap-refresh-hint', onHint);
  }, [actorId, receiveRemote, planId]);

  function changeDocument(change: (current: PersonalRoadmapDocument) => PersonalRoadmapDocument) {
    if (pendingArchive) return;
    draft.edit((current) => ({ ...current, document: change(current.document) }));
  }

  function addRef(ref: PersonalItemRef, source?: { roadmapId: string; placementId: string }) {
    if (!document) return;
    const id = personalPlacementId(ref);
    if (document.placements.some((placement) => placement.id === id)) { setFocusPlacement(id); return; }
    const groupId = document.groups[0]?.id;
    if (!groupId) return;
    const title = ref.kind === 'CANONICAL' ? itemById.get(ref.itemId)?.title ?? ref.itemId : document.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? 'Mục riêng';
    const savedPlacement = draft.state.base?.document.placements.find((item) => item.id === id && JSON.stringify(item.ref) === JSON.stringify(ref));
    const placement: PersonalPlacement = savedPlacement
      ? { ...savedPlacement, groupId, order: document.placements.length }
      : { id, ref, groupId, order: document.placements.length, importance: 'REQUIRED', context: title };
    changeDocument((current) => ({ ...current, placements: [...current.placements, placement] }));
    setFocusPlacement(id);
    if (source && !savedPlacement) setOriginRequests((current) => [...current.filter((item) => item.placementId !== id), { placementId: id, roadmapId: source.roadmapId, sourcePlacementId: source.placementId }]);
  }

  function addPrivate(item: PersonalRoadmapDocument['privateItems'][number]) {
    const ref: PersonalItemRef = { kind: 'PRIVATE', privateItemId: item.id };
    const id = personalPlacementId(ref);
    changeDocument((current) => ({ ...current,
      privateItems: current.privateItems.some((saved) => saved.id === item.id) ? current.privateItems.map((saved) => saved.id === item.id ? item : saved) : [...current.privateItems, item],
      placements: current.placements.some((placement) => placement.id === id) ? current.placements : [...current.placements, { id, ref, groupId: current.groups[0]?.id ?? '', order: current.placements.length, importance: 'REQUIRED', context: item.title }],
    }));
    setPrivatePicker(false);
    setEditingPrivateItemId(null);
    setFocusPlacement(id);
  }

  function reorder(placementId: string, delta: -1 | 1) {
    if (!document) return;
    changeDocument((current) => {
      const placements = [...current.placements].sort((a, b) => a.order - b.order);
      const index = placements.findIndex((item) => item.id === placementId);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= placements.length) return current;
      [placements[index], placements[target]] = [placements[target], placements[index]];
      return { ...current, placements: placements.map((placement, order) => ({ ...placement, order })) };
    });
  }

  async function save() {
    const state = draft.state;
    if (!state.base || !state.draft || state.pending || state.pendingCreate || pendingArchive || !dirty) return;
    const validation = validatePersonalRoadmapDocument(state.draft.document);
    if (validation.errors.length) { draft.setMessage(validation.errors.map((error) => error.reason).join(' · ')); return; }
    const commandId = newPersonalCommandId();
    const newCanonicalPlacements = new Set(state.draft.document.placements.filter((item) => item.ref.kind === 'CANONICAL' && !state.base!.document.placements.some((saved) => saved.id === item.id)).map((item) => item.id));
    const validOriginRequests = originRequests.filter((item) => newCanonicalPlacements.has(item.placementId));
    const body = { commandId, expectedRevision: state.base.revision, title: state.draft.title, document: state.draft.document, ...(validOriginRequests.length ? { originRequests: validOriginRequests } : {}) };
    const command = { commandId, method: 'PUT' as const, path: `/api/my-roadmaps/${encodeURIComponent(state.base.id)}`, body };
    draft.start(command);
    await executeCommand(command);
  }

  async function executeCommand(command = retryPersonalCommand(draft.state)) {
    if (!command) return;
    const generation = requestScope.current.generation;
    const result = await personalApi<{ planId: string; revision: number; commandId: string }>(command.path, { method: command.method, body: JSON.stringify(command.body) }, actorId);
    if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation) return;
    if (result.success && result.data) {
      draft.acknowledge(command.commandId, result.data.revision);
      setOriginRequests([]);
      const sequence = ++readSequence.current;
      const [latest, latestProgress] = await Promise.all([
        personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId),
        personalApi<PersonalProgressView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, undefined, actorId),
      ]);
      if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
      if (latest.success && latest.data) { setView(latest.data); draft.load(latest.data); }
      if (latestProgress.success && latestProgress.data) setProgress(latestProgress.data);
      else draft.setMessage('Đã xác nhận lưu. Chưa tải được phiên bản mới nhất; thử tải lại để tiếp tục.');
      return;
    }
    if (result.code === 409) {
      draft.reject(command.commandId, result.message);
      const sequence = ++readSequence.current;
      const latest = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId);
      if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
      if (latest.success && latest.data) { draft.receiveRemote(latest.data); setView(latest.data); }
      return;
    }
    if (result.code >= 400 && result.code < 500) draft.reject(command.commandId, result.message);
    else draft.setMessage(`${result.message} Giữ nguyên bản nháp và thử lại đúng yêu cầu.`);
  }

  async function reloadChoiceIntent() {
    const intent = choiceIntent;
    if (!intent || intent.ready || !actorId) return;
    const generation = requestScope.current.generation;
    const sequence = ++readSequence.current;
    const [latestView, latestProgress] = await Promise.all([
      personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId),
      personalApi<PersonalProgressView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, undefined, actorId),
    ]);
    if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
    if (!latestView.success || !latestView.data || !latestProgress.success || !latestProgress.data) {
      draft.setMessage('ChÆ°a táº£i Ä‘Æ°á»£c tráº¡ng thÃ¡i má»›i. Ã Ä‘á»‹nh chá»n nhÃ¡nh váº«n Ä‘Æ°á»£c giá»¯; thá»­ táº£i láº¡i.');
      return;
    }
    const stillAvailable = latestView.data.document.choiceSets.some((choice) => choice.id === intent.choiceSetId && (intent.candidateId === null || choice.candidates.some((candidate) => candidate.id === intent.candidateId)));
    setView(latestView.data); draft.load(latestView.data); setProgress(latestProgress.data);
    if (stillAvailable) {
      setChoiceIntent({ ...intent, ready: true });
      draft.setMessage('PhiÃ£n báº£n má»›i Ä‘Ã£ táº£i. Kiá»ƒm tra tráº¡ng thÃ¡i rá»“i Ã¡p dá»¥ng lá»±a chá»n Ä‘ang giá»¯.');
    } else {
      setChoiceIntent(null);
      draft.setMessage('Lá»±a chá»n nÃ y Ä‘Ã£ Ä‘á»•i hoáº·c bá»‹ bá» á»Ÿ nÆ¡i khÃ¡c. Kiá»ƒm tra cáº¥u trÃºc má»›i trÆ°á»›c khi chá»n láº¡i.');
    }
  }

  function undo() { if (pendingArchive) return; const next = undoPersonalDraft(draft.state); if (next !== draft.state) draft.replace(next); }
  function discard() { if (pendingArchive) return; const next = discardPersonalDraft(draft.state); if (next !== draft.state) { draft.replace(next); setOriginRequests([]); } }
  function reapply(keep: Set<string>) { if (pendingArchive) return; const next = reapplyPersonalDraft(draft.state, keep); if (next !== draft.state) draft.replace(next); }

  async function archive() {
    if (!view || dirty || draft.state.pendingCreate || archiveBusy) return;
    const generation = requestScope.current.generation;
    const body = pendingArchive ?? { commandId: newPersonalCommandId(), expectedRevision: view.revision };
    setPendingArchive(body);
    setArchiveBusy(true);
    const result = await personalApi(`/api/my-roadmaps/${planId}/archive`, { method: 'POST', body: JSON.stringify(body) }, actorId);
    if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation) return;
    setArchiveBusy(false);
    if (result.success) { setPendingArchive(null); router.replace('/my-roadmaps'); }
    else if (result.code === 409) {
      setPendingArchive(null);
      draft.setMessage('Lộ trình đã đổi ở nơi khác. Đang tải phiên bản mới nhất trước khi tiếp tục.');
      await refresh();
    } else if (result.code >= 400 && result.code < 500) { setPendingArchive(null); draft.setMessage(result.message); }
    else draft.setMessage(`${result.message} Yêu cầu lưu trữ vẫn được giữ để thử lại đúng lần gửi.`);
  }

  async function saveChoice(choiceSetId: string, candidateId: string | null) {
    if (!view || !progress || dirty || draft.state.pendingCreate || pendingArchive || view.status === 'ARCHIVED') return;
    if (pendingChoice && pendingChoice.choiceSetId !== choiceSetId) return;
    const generation = requestScope.current.generation;
    const intent = choiceIntent?.choiceSetId === choiceSetId && choiceIntent.ready ? choiceIntent.candidateId : candidateId;
    const command = pendingChoice ?? { choiceSetId, candidateId: intent, body: { commandId: newPersonalCommandId(), expectedPlanRevision: view.revision, expectedProgressRevision: progress.progressRevision, choiceChanges: { [choiceSetId]: intent } } };
    setPendingChoice(command);
    const result = await personalApi<PersonalRoadmapCommandAck>(`/api/my-roadmaps/${planId}/progress`, { method: 'PUT', body: JSON.stringify(command.body) }, actorId);
    if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation) return;
    if (!result.success) {
      if (result.code === 409) {
        setPendingChoice(null);
        setChoiceIntent({ choiceSetId, candidateId, ready: false });
      } else if (result.code >= 400 && result.code < 500) { setPendingChoice(null); setChoiceIntent(null); }
      draft.setMessage(result.message);
      if (result.code === 409) {
        const sequence = ++readSequence.current;
        const [latestView, latestProgress] = await Promise.all([
          personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId),
          personalApi<PersonalProgressView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, undefined, actorId),
        ]);
        const stillAvailable = latestView.data?.document.choiceSets.some((choice) => choice.id === choiceSetId && (candidateId === null || choice.candidates.some((candidate) => candidate.id === candidateId)));
        if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
        if (latestView.success && latestView.data && latestProgress.success && latestProgress.data && stillAvailable) {
          setView(latestView.data); draft.load(latestView.data); setProgress(latestProgress.data);
          setChoiceIntent({ choiceSetId, candidateId, ready: true });
        } else {
          setChoiceIntent({ choiceSetId, candidateId, ready: false });
          draft.setMessage(stillAvailable ? 'Đã xảy ra xung đột nhưng chưa tải được trạng thái mới. Hãy tải lại lộ trình trước khi chọn nhánh.' : 'Lựa chọn này đã đổi hoặc bị bỏ ở nơi khác. Kiểm tra cấu trúc mới trước khi chọn lại.');
        }
      }
      return;
    }
    setChoiceIntent(null);
    const sequence = ++readSequence.current;
    const latest = await personalApi<PersonalProgressView>(`/api/my-roadmaps/${planId}/progress`, undefined, actorId);
    if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
    if (latest.success && latest.data) { setProgress(latest.data); setPendingChoice(null); }
    else draft.setMessage('Đã xác nhận cập nhật. Chưa tải được tiến độ mới nhất; yêu cầu vẫn được giữ để thử lại đúng lần gửi.');
  }

  if (loading) return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang mở lộ trình" /></PublicPageShell>;
  if (view && (view.id !== planId || (draft.state.planId && draft.state.planId !== planId))) return <PublicPageShell mainClassName="py-6"><PublicState variant="error" title="Bản nháp khác vẫn đang được giữ" description="Lộ trình khác còn thay đổi chưa lưu hoặc một yêu cầu đang cần thử lại. Mở lại lộ trình đó để lưu, thử lại hoặc bỏ thay đổi trước khi chuyển tiếp." action={<Button asChild><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(draft.state.planId ?? view.id)}`}>Mở lộ trình đang giữ bản nháp</Link></Button>} /></PublicPageShell>;
  if (loadError || !view || !document || !draft.state.draft) return <PublicPageShell mainClassName="py-6"><PublicState variant="error" title="Không mở được lộ trình" description={loadError || 'Lộ trình không khả dụng.'} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /></PublicPageShell>;
  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title={view.title} description="Chủ đề chuẩn giữ nguyên nội dung và dùng chung tiến độ. Thay đổi cấu trúc chỉ lưu vào lộ trình riêng này." actions={<div className="flex flex-wrap gap-2">{view.status !== 'ARCHIVED' && <Button type="button" variant="outline" onClick={() => void archive()} disabled={dirty || archiveBusy}><Archive aria-hidden="true" />{pendingArchive ? archiveBusy ? 'Đang thử lại…' : 'Thử lại lưu trữ' : 'Lưu trữ'}</Button>}<Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps"><ArrowLeft aria-hidden="true" />Lộ trình của tôi</Link></Button></div>} />
    {view.status === 'ARCHIVED' && <p role="status" className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-900">Lộ trình đã lưu trữ và chỉ xem được.</p>}
    <PersonalContinue view={{ ...view, progress: progress ?? view.progress }} />
    <PersonalRecovery state={draft.state} onRetry={() => void executeCommand()} onReapply={reapply} onDismiss={discard} />
    {draft.state.message && !draft.state.remote && !draft.state.pending && <p role="status" className="text-sm text-muted-foreground">{draft.state.message}</p>}
    {pendingArchive && <p role="status" className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950">Kết quả lưu trữ chưa xác nhận. Nội dung đang bị khóa; chọn “Thử lại lưu trữ” để gửi đúng yêu cầu cũ.</p>}
    <div role="group" aria-label="Cách xem lộ trình" className="flex flex-wrap gap-2">
      <Button type="button" variant={structureView === 'sections' ? 'default' : 'outline'} aria-pressed={structureView === 'sections'} onClick={() => setStructureView('sections')}>Theo nhóm</Button>
      <Button type="button" variant={structureView === 'graph' ? 'default' : 'outline'} aria-pressed={structureView === 'graph'} onClick={() => setStructureView('graph')}>Sơ đồ</Button>
    </div>
    {structureView === 'sections' && <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.65fr)]">
      <fieldset disabled={!!pendingArchive} aria-label="Nội dung lộ trình" className="contents">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card/70 p-4">
          <label className="min-w-48 flex-1 space-y-1 text-sm font-medium" htmlFor="personal-plan-title">Tên lộ trình<Input id="personal-plan-title" value={draft.state.draft.title} maxLength={200} disabled={!!draft.state.pending || !!pendingArchive || view.status === 'ARCHIVED'} onChange={(event) => draft.edit((current) => ({ ...current, title: event.target.value }))} /></label>
          <Button type="button" onClick={() => void save()} disabled={!dirty || !!draft.state.pending || !!pendingArchive || view.status === 'ARCHIVED'}><Save aria-hidden="true" />Lưu thay đổi</Button>
          <Button type="button" variant="outline" onClick={undo} disabled={!draft.state.undo.length || !!draft.state.pending || !!pendingArchive}><Undo2 aria-hidden="true" />Hoàn tác</Button>
          <Button type="button" variant="outline" onClick={discard} disabled={!dirty || !!draft.state.pending || !!pendingArchive}>Bỏ thay đổi</Button>
        </div>
        <label className="grid gap-1 text-sm font-medium" htmlFor="personal-plan-note">Ghi chú lộ trình<textarea id="personal-plan-note" className="min-h-20 rounded-xl border border-border bg-background p-3" value={document.planNote} maxLength={5000} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => ({ ...current, planNote: event.target.value }))} /></label>
        {document.groups.map((group) => <section key={group.id} className="space-y-3 rounded-2xl border border-border bg-card/60 p-4" aria-labelledby={`group-${group.id}`}>
          <div className="flex flex-wrap items-center gap-2"><Input aria-label="Tên nhóm" value={group.title} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => ({ ...current, groups: current.groups.map((item) => item.id === group.id ? { ...item, title: event.target.value } : item) }))} /><h2 id={`group-${group.id}`} className="sr-only">{group.title}</h2></div>
          <ol className="space-y-2">{[...document.placements].filter((placement) => placement.groupId === group.id).sort((a, b) => a.order - b.order).map((placement) => {
            const ref = placement.ref;
            const label = ref.kind === 'CANONICAL'
              ? itemById.get(ref.itemId)?.title ?? `Chủ đề ${ref.itemId}`
              : document.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? 'Mục riêng đã lưu';
            return <li key={placement.id} className={`rounded-xl border p-3 ${focusPlacement === placement.id ? 'border-primary ring-1 ring-primary/30' : 'border-border'}`}>
              <div className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 font-medium">{label}</span><label className="sr-only" htmlFor={`importance-${placement.id}`}>Mức độ quan trọng</label><select id={`importance-${placement.id}`} className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm" value={placement.importance} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => ({ ...current, placements: current.placements.map((item) => item.id === placement.id ? { ...item, importance: event.target.value as PersonalPlacement['importance'] } : item) }))}><option value="REQUIRED">Bắt buộc</option><option value="RECOMMENDED">Khuyến nghị</option><option value="OPTIONAL">Tùy chọn</option></select><label className="sr-only" htmlFor={`move-group-${placement.id}`}>Nhóm</label><select id={`move-group-${placement.id}`} className="min-h-10 max-w-40 rounded-lg border border-border bg-background px-2 text-sm" value={placement.groupId} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => ({ ...current, placements: current.placements.map((item) => item.id === placement.id ? { ...item, groupId: event.target.value } : item) }))}>{document.groups.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}</select><Button type="button" size="icon-sm" variant="ghost" aria-label={`Di chuyển ${label} lên`} disabled={view.status === 'ARCHIVED'} onClick={() => reorder(placement.id, -1)}><ArrowUp aria-hidden="true" /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Di chuyển ${label} xuống`} disabled={view.status === 'ARCHIVED'} onClick={() => reorder(placement.id, 1)}><ArrowDown aria-hidden="true" /></Button>{savedPlacementIds.has(placement.id) ? <Button asChild variant="outline" size="sm"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(placement.id)}`}><Pencil aria-hidden="true" />Mở</Link></Button> : <><Button type="button" variant="outline" size="sm" disabled aria-describedby={`unsaved-placement-${placement.id}`}><Pencil aria-hidden="true" />Lưu cấu trúc trước</Button><span id={`unsaved-placement-${placement.id}`} className="sr-only">Cần lưu cấu trúc trước khi mở nội dung hoặc cập nhật tiến độ.</span></>}{ref.kind === 'PRIVATE' && <Button type="button" size="icon-sm" variant="ghost" aria-label={`Chỉnh sửa ${label}`} disabled={view.status === 'ARCHIVED'} onClick={() => { setEditingPrivateItemId(ref.privateItemId); setPrivatePicker(true); }}><Pencil aria-hidden="true" /></Button>}<Button type="button" size="icon-sm" variant="ghost" aria-label={`Bỏ ${label} khỏi lộ trình`} disabled={view.status === 'ARCHIVED'} onClick={() => { changeDocument((current) => removePersonalPlacement(current, placement.id)); setFocusPlacement(null); }}><Trash2 aria-hidden="true" /></Button></div>
              <label className="mt-3 grid gap-1 text-xs text-muted-foreground" htmlFor={`context-${placement.id}`}>Ngữ cảnh trong kế hoạch<input id={`context-${placement.id}`} className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm text-foreground" value={placement.context} maxLength={5000} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => ({ ...current, placements: current.placements.map((item) => item.id === placement.id ? { ...item, context: event.target.value } : item) }))} /></label>
            </li>;
          })}</ol>
          {document.placements.filter((placement) => placement.groupId === group.id).length === 0 && <p className="text-sm text-muted-foreground">Chưa có chủ đề trong nhóm.</p>}
        </section>)}
        <PersonalGroupForm document={document} onAdd={(group) => changeDocument((current) => ({ ...current, groups: [...current.groups, group] }))} />
        {document.groups.length > 0 && <section aria-label="Quản lý nhóm" className="space-y-3 rounded-xl border border-border p-3"><h2 className="font-semibold">Quản lý nhóm</h2>{document.groups.map((group) => {
          const siblings = document.groups.filter((item) => (item.parentId ?? '') === (group.parentId ?? '')).sort((a, b) => a.order - b.order);
          const siblingIndex = siblings.findIndex((item) => item.id === group.id);
          return <div key={group.id} className="flex flex-wrap items-center gap-2"><span className="min-w-32 flex-1 text-sm">{group.title}</span><label className="sr-only" htmlFor={`group-parent-${group.id}`}>Nhóm cha của {group.title}</label><select id={`group-parent-${group.id}`} className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm" value={group.parentId ?? ''} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => setPersonalGroupParent(current, group.id, event.target.value || null))}><option value="">Nhóm gốc</option>{personalGroupParentOptions(document, group.id).map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}</select><Button type="button" size="icon-sm" variant="ghost" aria-label={`Chuyển nhóm ${group.title} lên`} disabled={view.status === 'ARCHIVED' || siblingIndex <= 0} onClick={() => changeDocument((current) => movePersonalGroup(current, group.id, -1))}><ArrowUp aria-hidden="true" /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Chuyển nhóm ${group.title} xuống`} disabled={view.status === 'ARCHIVED' || siblingIndex >= siblings.length - 1} onClick={() => changeDocument((current) => movePersonalGroup(current, group.id, 1))}><ArrowDown aria-hidden="true" /></Button>{document.groups.length > 1 && <Button type="button" size="sm" variant="outline" disabled={view.status === 'ARCHIVED'} onClick={() => { const target = document.groups.find((item) => item.id !== group.id)!; changeDocument((current) => removePersonalGroup(current, group.id, target.id)); }}>Bỏ nhóm và chuyển mục</Button>}</div>;
        })}</section>}
        <PersonalChoiceForm document={document} onAdd={(choice, branches, placements) => changeDocument((current) => ({ ...current, choiceSets: [...current.choiceSets, choice], branches: [...current.branches, ...branches], placements }))} />
        <PersonalRelationForm document={document} onAdd={(relation: PersonalRoadmapRelation) => changeDocument((current) => ({ ...current, relations: [...current.relations, relation] }))} />
        {document.relations.length > 0 && <section aria-label="Quan hệ đã thêm" className="space-y-2 rounded-xl border border-border p-3"><h2 className="font-semibold">Quan hệ đã thêm</h2>{document.relations.map((relation) => <div key={relation.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{document.placements.find((item) => item.id === relation.fromPlacementId)?.context} → {document.placements.find((item) => item.id === relation.toPlacementId)?.context}{relation.reason ? ` · ${relation.reason}` : ''}</span><Button type="button" size="sm" variant="outline" disabled={view.status === 'ARCHIVED'} onClick={() => changeDocument((current) => ({ ...current, relations: current.relations.filter((item) => item.id !== relation.id) }))}>Bỏ quan hệ</Button></div>)}</section>}
      </div></fieldset>
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        {dataset ? <PersonalItemPicker dataset={dataset} onAdd={addRef} existingRefs={new Set(document.placements.map((placement) => `${placement.ref.kind}:${placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : placement.ref.privateItemId}`))} /> : <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Chưa tải được danh sách Item chuẩn. Mục hiện có vẫn giữ nguyên.</p>}
         {privatePicker ? <PersonalItemForm key={editingPrivateItemId ?? 'new-private-item'} document={document} item={editingPrivateItemId ? document.privateItems.find((item) => item.id === editingPrivateItemId) : undefined} onAdd={addPrivate} onCancel={() => { setPrivatePicker(false); setEditingPrivateItemId(null); }} /> : <Button type="button" variant="outline" className="w-full" disabled={view.status === 'ARCHIVED'} onClick={() => { setEditingPrivateItemId(null); setPrivatePicker(true); }}><Plus aria-hidden="true" />Tạo mục riêng tư</Button>}
      </aside>
    </section>}
    {structureView === 'graph' && <PersonalRoadmapGraph document={document} labels={Object.fromEntries(document.placements.map((placement) => [placement.id, personalPlacementLabel(placement, document, itemById)]))} savedPlacementIds={savedPlacementIds} selectedPlacementId={focusPlacement} progress={progress ?? view.progress} resolutions={view.resolutions} onOpen={(placementId) => { if (!savedPlacementIds.has(placementId)) { draft.setMessage('Lưu cấu trúc trước khi mở mục hoặc cập nhật tiến độ.'); return; } router.push(`/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(placementId)}`); }} />}
    <section aria-label="Lựa chọn nhánh" className="space-y-3">{document.choiceSets.map((choice) => <div key={choice.id} className="space-y-2 rounded-xl border border-border p-3"><label className="grid gap-1 text-sm font-semibold">Tên lựa chọn<Input value={choice.title} disabled={view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent} onChange={(event) => changeDocument((current) => ({ ...current, choiceSets: current.choiceSets.map((item) => item.id === choice.id ? { ...item, title: event.target.value } : item) }))} /></label><label className="grid gap-1 text-sm" htmlFor={`selected-choice-${choice.id}`}>Chọn nhánh<select id={`selected-choice-${choice.id}`} className="min-h-11 rounded-lg border border-border bg-background px-2" value={pendingChoice?.choiceSetId === choice.id ? pendingChoice.candidateId ?? '' : choiceIntent?.choiceSetId === choice.id ? choiceIntent.candidateId ?? '' : progress?.selectedChoices[choice.id] ?? ''} disabled={dirty || view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent} onChange={(event) => void saveChoice(choice.id, event.target.value || null)}><option value="">Chưa chọn</option>{choice.candidates.map((candidate) => { const branch = candidate.kind === 'BRANCH' ? document.branches.find((item) => item.id === candidate.branchId) : undefined; const placement = candidate.kind === 'ITEM' ? document.placements.find((item) => item.id === candidate.placementId) : undefined; return <option key={candidate.id} value={candidate.id}>{branch?.title ?? placement?.context ?? candidate.id}</option>; })}</select></label>{pendingChoice?.choiceSetId === choice.id && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void saveChoice(choice.id, pendingChoice.candidateId)}>Thử lại đúng lựa chọn</Button><span role="status" className="text-xs text-muted-foreground">Yêu cầu trước chưa được xác nhận; lựa chọn đang giữ nguyên để thử lại.</span></div>}{choiceIntent?.choiceSetId === choice.id && !choiceIntent.ready && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void reloadChoiceIntent()}>Tải tiến độ lựa chọn mới nhất</Button><span role="status" className="text-xs text-muted-foreground">Ý định lựa chọn đang được giữ. Tải trạng thái mới nhất trước khi gửi lại.</span></div>}{choiceIntent?.choiceSetId === choice.id && choiceIntent.ready && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={!!pendingChoice} onClick={() => { setChoiceIntent(null); void saveChoice(choice.id, choiceIntent.candidateId); }}>Áp dụng lại lựa chọn trên tiến độ mới</Button><span role="status" className="text-xs text-muted-foreground">Phiên bản tiến độ mới đã tải. Gửi lại sẽ tạo yêu cầu mới với revision hiện tại.</span></div>}{choice.candidates.filter((candidate) => candidate.kind === 'BRANCH').map((candidate) => { if (candidate.kind !== 'BRANCH') return null; const branch = document.branches.find((item) => item.id === candidate.branchId); if (!branch) return null; return <label key={candidate.id} className="grid gap-1 text-xs">Tên nhánh<Input value={branch.title} disabled={view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent} onChange={(event) => changeDocument((current) => ({ ...current, branches: current.branches.map((item) => item.id === branch.id ? { ...item, title: event.target.value } : item) }))} /></label>; })}<div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => changeDocument((current) => ({ ...current, choiceSets: current.choiceSets.filter((item) => item.id !== choice.id), branches: current.branches.filter((branch) => branch.choiceSetId !== choice.id), placements: current.placements.map((placement) => placement.choiceMembership?.choiceSetId === choice.id ? clearPersonalChoiceMembership(placement) : placement) }))} disabled={view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent}>Bỏ lựa chọn này</Button><span className="self-center text-xs text-muted-foreground">Lựa chọn thay đổi tuyến học, không xóa tiến độ Item.</span></div></div>)}</section>
    <p className="text-xs text-muted-foreground">{view.summary.percent === null ? 'Tiến độ phần bắt buộc chưa xác định vì lộ trình trống hoặc còn lựa chọn chưa giải quyết.' : `${view.summary.percent}% phần bắt buộc theo tự báo cáo.`} Thiếu điều kiện tiên quyết chỉ là cảnh báo; thứ tự của bạn được giữ nguyên.</p>
  </PublicPageShell>;
}
