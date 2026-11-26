'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Archive, Pencil, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import type { PersonalItemRef, PersonalPlacement, PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapDocument, PersonalRoadmapProgressInput, PersonalRoadmapRelation, PersonalRoadmapView, RoadmapDataset } from '@lms/types';
import { personalPlacementId, personalRoadmapWarnings, validatePersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog, Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { PageHeader } from '@/components/ui/page-header';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';
import { PersonalItemPicker } from './personal-item-picker';
import { PersonalItemForm } from './personal-item-form';
import { PersonalGroupForm } from './personal-group-form';
import { PersonalChoiceForm } from './personal-choice-form';
import { PersonalRelationForm } from './personal-relation-form';
import { PersonalRecovery } from './personal-recovery';
import { PersonalContinue } from '../learning/personal-continue';
import { PersonalRoadmapWarnings } from '../learning/personal-learning-summary';
import { PersonalRoadmapGraph } from '../learning/personal-roadmap-graph';
import { clearPersonalChoiceMembership, movePersonalGroup, movePersonalPlacement, reorderPersonalPlacement, replacePersonalPlacement, personalGroupParentOptions, personalResourceSelectionRestoreCount, removePersonalGroup, removePersonalPlacement, setPersonalGroupParent } from './personal-document-edit';
import { orderedRoadmapGroups } from '../../roadmap-group-order';
import { personalApi, newPersonalCommandId } from '../personal-client';
import { discardPersonalDraft, personalSnapshotDirty, reapplyPersonalDraft, retryPersonalCommand, undoPersonalDraft } from './personal-draft-state';
import { Select } from '@/components/ui/select';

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
  const editDraft = draft.edit;
  const receiveRemote = draft.receiveRemote;
  const setDraftMessage = draft.setMessage;
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  const requestScope = useRef({ actorId, planId, generation: 0 });
  const readSequence = useRef(0);
  const focusRefreshAt = useRef(0);
  const [view, setView] = useState<PersonalRoadmapView | null>(null);
  const [progress, setProgress] = useState<PersonalProgressView | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [originRequests, setOriginRequests] = useState<{ placementId: string; roadmapId: string; sourcePlacementId: string }[]>([]);
  const [focusPlacement, setFocusPlacement] = useState<string | null>(null);
  const [privatePicker, setPrivatePicker] = useState(false);
  const [editingPrivateItemId, setEditingPrivateItemId] = useState<string | null>(null);
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);
  const [restoredResourceSelectionCount, setRestoredResourceSelectionCount] = useState(0);
  const resourceSelectionSubmission = useRef<{ revision: number; document: unknown } | null>(null);
  const recordRestoredSelections = useCallback((latest: PersonalRoadmapView) => {
    const submitted = resourceSelectionSubmission.current;
    if (!submitted || latest.revision < submitted.revision) return;
    resourceSelectionSubmission.current = null;
    setRestoredResourceSelectionCount(personalResourceSelectionRestoreCount(submitted.document, latest.document));
  }, []);
  const [structureView, setStructureView] = useState<'sections' | 'graph'>('sections');
  const [editMode, setEditMode] = useState(true);
  const [pickerTarget, setPickerTarget] = useState<{ groupId: string; afterId?: string; replaceId?: string } | null>(null);
  const [pendingChoice, setPendingChoice] = useState<{ choiceSetId: string; candidateId: string | null; body: PersonalRoadmapProgressInput } | null>(null);
  const [choiceIntent, setChoiceIntent] = useState<{ choiceSetId: string; candidateId: string | null; ready: boolean } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<{ commandId: string; expectedRevision: number } | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<'save' | 'archive' | 'discard' | 'retry' | null>(null);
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
    if (!result.success || !result.data) { setLoadError('Hãy kiểm tra quyền truy cập hoặc thử tải lại.'); setLoading(false); return; }
    if (!progressResult.success || !progressResult.data) { setLoadError(progressResult.message); setLoading(false); return; }
    recordRestoredSelections(result.data);
    setView(result.data); setProgress(progressResult.data); loadDraft(result.data); setLoadError(''); setLoading(false);
  }, [actorId, loadDraft, planId, recordRestoredSelections]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);
  useEffect(() => {
    const onHint = (event: Event) => {
      const detail = (event as CustomEvent<{ planId: string; kind?: string }>).detail;
      if (detail.kind === 'progress' || detail.planId === planId) void refresh();
    };
    const onFocus = () => {
      if (window.document.visibilityState !== 'visible' || Date.now() - focusRefreshAt.current < 1000) return;
      focusRefreshAt.current = Date.now();
      void refresh();
    };
    window.addEventListener('personal-roadmap-refresh-hint', onHint);
    window.addEventListener('focus', onFocus);
    window.document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('personal-roadmap-refresh-hint', onHint);
      window.removeEventListener('focus', onFocus);
      window.document.removeEventListener('visibilitychange', onFocus);
    };
  }, [planId, refresh]);

  function changeDocument(change: (current: PersonalRoadmapDocument) => PersonalRoadmapDocument) {
    if (pendingArchive || pendingChoice || choiceIntent || draft.state.pending || draft.state.remote) return;
    setRestoredResourceSelectionCount(0);
    draft.edit((current) => ({ ...current, document: change(current.document) }));
  }

  function addRef(ref: PersonalItemRef, source?: { roadmapId: string; placementId: string }) {
    if (!document) return;
    const id = personalPlacementId(ref);
    if (document.placements.some((placement) => placement.id === id)) { setFocusPlacement(id); return; }
    const groupId = pickerTarget?.groupId ?? orderedRoadmapGroups(document.groups)[0]?.id;
    if (!groupId) return;
    const title = ref.kind === 'CANONICAL' ? itemById.get(ref.itemId)?.title ?? ref.itemId : document.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? 'Mục riêng';
    const savedPlacement = draft.state.base?.document.placements.find((item) => item.id === id && JSON.stringify(item.ref) === JSON.stringify(ref));
    const placement: PersonalPlacement = savedPlacement
      ? { ...clearPersonalChoiceMembership(savedPlacement), groupId, order: document.placements.length }
      : { id, ref, groupId, order: document.placements.length, importance: 'REQUIRED', context: title };
    if (pickerTarget?.replaceId) {
      changeDocument((current) => replacePersonalPlacement(current, pickerTarget.replaceId!, placement));
      draft.setMessage('Đã thay mục trong bản nháp. Quan hệ và vị trí nhánh được giữ; tiến độ thuộc từng Item, không chuyển sang mục thay thế. Kiểm tra nền tảng trước khi lưu.');
    } else {
      changeDocument((current) => {
        const after = pickerTarget?.afterId ? current.placements.find(item => item.id === pickerTarget.afterId) : current.placements.filter(item => item.groupId === groupId).at(-1);
        const added = { ...placement, ...(after?.branchId && pickerTarget?.afterId ? { branchId: after.branchId, choiceMembership: after.choiceMembership } : {}) };
        const index = after ? current.placements.findIndex(item => item.id === after.id) + 1 : current.placements.length;
        const placements = [...current.placements]; placements.splice(index, 0, added);
        return { ...current, placements: placements.map((item, order) => ({ ...item, order })) };
      });
    }
    setPickerTarget(null);
    setFocusPlacement(id);
    if (source && !savedPlacement) setOriginRequests((current) => [...current.filter((item) => item.placementId !== id), { placementId: id, roadmapId: source.roadmapId, sourcePlacementId: source.placementId }]);
  }

  function addPrivate(item: PersonalRoadmapDocument['privateItems'][number]) {
    const ref: PersonalItemRef = { kind: 'PRIVATE', privateItemId: item.id };
    const id = personalPlacementId(ref);
    changeDocument((current) => {
      const next = { ...current, privateItems: current.privateItems.some((saved) => saved.id === item.id) ? current.privateItems.map((saved) => saved.id === item.id ? item : saved) : [...current.privateItems, item] };
      if (current.placements.some(placement => placement.id === id)) return next;
      const placement: PersonalPlacement = { id, ref, groupId: pickerTarget?.groupId ?? current.groups[0]?.id ?? '', order: current.placements.length, importance: 'REQUIRED', context: item.title };
      if (pickerTarget?.replaceId) return replacePersonalPlacement(next, pickerTarget.replaceId, placement);
      const after = pickerTarget?.afterId ? current.placements.find(p => p.id === pickerTarget.afterId) : current.placements.filter(p => p.groupId === placement.groupId).at(-1);
      const placements = [...current.placements];
      placements.splice(after ? current.placements.findIndex(p => p.id === after.id) + 1 : placements.length, 0, { ...placement, ...(after?.branchId && pickerTarget?.afterId ? { branchId: after.branchId, choiceMembership: after.choiceMembership } : {}) });
      return { ...next, placements: placements.map((p, order) => ({ ...p, order })) };
    });
    setPickerTarget(null);
    setPrivatePicker(false);
    setEditingPrivateItemId(null);
    setFocusPlacement(id);
  }

  function reorder(placementId: string, delta: -1 | 1) {
    if (!document) return;
    changeDocument((current) => movePersonalPlacement(current, placementId, delta));
  }

  function handleDirectRemove(placementId: string) {
    if (!document) return;
    const node = document.placements.find(item => item.id === placementId);
    const label = node ? personalPlacementLabel(node, document, itemById) : 'mục';
    changeDocument(current => removePersonalPlacement(current, placementId));
    setFocusPlacement(null);
    setRemovedNotice(label);
  }

  async function save() {
    const state = draft.state;
    if (!state.base || !state.draft || state.pending || state.pendingCreate || pendingArchive || !dirty) return;
    setRemovedNotice(null);
    setRestoredResourceSelectionCount(0);
    const validation = validatePersonalRoadmapDocument(state.draft.document);
    if (validation.errors.length) { draft.setMessage('Một số mục hoặc liên kết trong bản nháp chưa hợp lệ. Hãy kiểm tra trước khi lưu.'); return; }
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
    if (typeof command.body === 'object' && command.body !== null && 'document' in command.body
      && 'expectedRevision' in command.body && typeof command.body.expectedRevision === 'number') {
      resourceSelectionSubmission.current = { revision: command.body.expectedRevision + 1, document: command.body.document };
    }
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
      if (latest.success && latest.data) {
        setView(latest.data);
        recordRestoredSelections(latest.data);
        draft.load(latest.data);
      }
      if (latestProgress.success && latestProgress.data) setProgress(latestProgress.data);
      else draft.setMessage('Đã xác nhận lưu. Chưa tải được phiên bản mới nhất; thử tải lại để tiếp tục.');
      return;
    }
    if (result.code === 409) {
      resourceSelectionSubmission.current = null;
      draft.reject(command.commandId, 'Chưa lưu được lộ trình. Bản nháp vẫn được giữ để bạn kiểm tra.');
      const sequence = ++readSequence.current;
      const latest = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId);
      if (!activeRef.current || actorRef.current !== actorId || requestScope.current.actorId !== actorId || requestScope.current.planId !== planId || requestScope.current.generation !== generation || sequence !== readSequence.current) return;
      if (latest.success && latest.data) { draft.receiveRemote(latest.data); setView(latest.data); }
      return;
    }
    if (result.code >= 400 && result.code < 500) { resourceSelectionSubmission.current = null; draft.reject(command.commandId, 'Chưa lưu được lộ trình. Bản nháp vẫn được giữ để bạn kiểm tra.'); }
    else draft.setMessage('Chưa xác nhận được lần lưu. Hãy thử lại yêu cầu đang chờ.');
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
      draft.setMessage('Chưa tải được trạng thái mới. Ý định chọn nhánh vẫn được giữ; thử tải lại.');
      return;
    }
    const stillAvailable = latestView.data.document.choiceSets.some((choice) => choice.id === intent.choiceSetId && (intent.candidateId === null || choice.candidates.some((candidate) => candidate.id === intent.candidateId)));
    setView(latestView.data); draft.load(latestView.data); setProgress(latestProgress.data);
    if (stillAvailable) {
      setChoiceIntent({ ...intent, ready: true });
      draft.setMessage('Phiên bản mới đã tải. Kiểm tra trạng thái rồi áp dụng lựa chọn đang giữ.');
    } else {
      setChoiceIntent(null);
      draft.setMessage('Lựa chọn này đã đổi hoặc bị bỏ ở nơi khác. Kiểm tra cấu trúc mới trước khi chọn lại.');
    }
  }

  function undo() { if (pendingArchive) return; const next = undoPersonalDraft(draft.state); if (next !== draft.state) draft.replace(next); }
  function discard() { if (pendingArchive) return; const next = discardPersonalDraft(draft.state); if (next !== draft.state) { draft.replace(next); setOriginRequests([]); setRemovedNotice(null); } }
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
    } else if (result.code >= 400 && result.code < 500) { setPendingArchive(null); draft.setMessage('Chưa lưu trữ được lộ trình. Hãy kiểm tra rồi thử lại.'); }
    else draft.setMessage('Chưa xác nhận được lần lưu trữ. Hãy thử lại yêu cầu đang chờ.');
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
      draft.setMessage('Chưa lưu được lựa chọn. Hãy kiểm tra tiến độ rồi thử lại.');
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
  const warnings = personalRoadmapWarnings(document, progress ?? view.progress, view.resolutions, view.currentPrerequisites).filter(warning => warning.reason !== 'UNRESOLVED_REQUIRED_CHOICE');
  const orderedGroups = orderedRoadmapGroups(document.groups);
  return <PublicPageShell mainClassName="flex flex-col gap-4 py-5 md:py-6">
    <PageHeader variant="workspace" className="py-1 md:py-2" title={view.title} description="Học theo bản đồ của bạn. Chọn một mục để đọc, hoặc tùy chỉnh lộ trình khi cần." actions={<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(planId)}`}>Mở chế độ học</Link></Button>{view.status !== 'ARCHIVED' && <Button type="button" variant="outline" onClick={() => setConfirmation('archive')} disabled={dirty || archiveBusy}><Archive aria-hidden="true" />{archiveBusy ? 'Đang lưu trữ…' : pendingArchive ? 'Thử lại lưu trữ' : 'Lưu trữ'}</Button>}<Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps"><ArrowLeft aria-hidden="true" />Lộ trình của tôi</Link></Button></div>} />
    {view.status === 'ARCHIVED' && <p role="status" className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-900">Lộ trình đã lưu trữ và chỉ xem được.</p>}
    <PersonalContinue view={{ ...view, progress: progress ?? view.progress }} onCustomize={() => setEditMode(true)} />
    {document.planNote && <details className="rounded-xl border border-border bg-card/70 p-3"><summary className="cursor-pointer rounded-lg py-1 text-sm font-medium">Ghi chú lộ trình</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{document.planNote}</p></details>}
    <PersonalRecovery state={draft.state} onRetry={() => setConfirmation('retry')} onReapply={reapply} onDismiss={() => setConfirmation('discard')} />
    {restoredResourceSelectionCount > 0 && <p role="status" className="text-sm text-muted-foreground">Đã khôi phục {restoredResourceSelectionCount} lựa chọn tài nguyên đã lưu cho mục vừa thêm lại.</p>}
    {pendingArchive && !archiveBusy && <p role="status" className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950">Kết quả lưu trữ chưa xác nhận. Nội dung đang bị khóa; chọn “Thử lại lưu trữ” để gửi đúng yêu cầu cũ.</p>}
    <div role="group" aria-label="Cách xem lộ trình" className="flex flex-wrap gap-2">
      <Button type="button" variant={structureView === 'sections' ? 'default' : 'outline'} aria-pressed={structureView === 'sections'} onClick={() => setStructureView('sections')}>Theo phần</Button>
      <Button type="button" variant={structureView === 'graph' ? 'default' : 'outline'} aria-pressed={structureView === 'graph'} onClick={() => setStructureView('graph')}>Sơ đồ</Button>
      {view.status === 'ACTIVE' && <Button type="button" variant="outline" className="sm:ml-auto" aria-pressed={editMode} disabled={!!pendingArchive} onClick={() => { setEditMode(current => !current); setFocusPlacement(null); }}><Pencil aria-hidden="true" />{editMode ? 'Thu gọn công cụ' : 'Tùy chỉnh lộ trình'}</Button>}
    </div>
    {editMode && <fieldset disabled={!!draft.state.pending || !!pendingArchive || !!draft.state.remote || !!pendingChoice || !!choiceIntent} className="min-w-0 space-y-3 rounded-2xl border border-primary/20 bg-card/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Tùy chỉnh bản đồ học tập</h2>
          <p className="mt-1 text-sm text-muted-foreground">Thay, thêm, bỏ hoặc sắp xếp mục. Thay đổi chỉ áp dụng sau khi lưu.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {orderedGroups.length > 0 && <Button type="button" variant="outline" onClick={() => setPickerTarget({ groupId: orderedGroups[0].id })}><Plus aria-hidden="true" />Thêm mục học chuẩn</Button>}
          <Button type="button" onClick={() => setConfirmation('save')} disabled={!dirty}><Save aria-hidden="true" />Lưu thay đổi</Button>
          <Button type="button" variant="outline" onClick={undo} disabled={!draft.state.undo.length}><Undo2 aria-hidden="true" />Hoàn tác</Button>
          <Button type="button" variant="ghost" onClick={() => setConfirmation('discard')} disabled={!dirty}>Bỏ thay đổi</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-muted/40 p-3">
        <label className="min-w-48 flex-1 space-y-1 text-sm font-medium" htmlFor="personal-plan-title">
          Tên lộ trình
          <Input
            id="personal-plan-title"
            value={draft.state.draft.title}
            maxLength={200}
            disabled={!!draft.state.pending || !!pendingArchive || view.status === 'ARCHIVED'}
            onChange={(event) => draft.edit((current) => ({ ...current, title: event.target.value }))}
          />
        </label>
      </div>
      {!document.placements.length && <Button type="button" variant="outline" disabled={!document.groups.length} onClick={() => setPickerTarget({ groupId: orderedGroups[0].id })}><Plus aria-hidden="true" />Thêm mục đầu tiên</Button>}
    </fieldset>}
    {removedNotice && (
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
        <span>Đã bỏ {removedNotice} khỏi lộ trình — Hoàn tác; tiến độ học vẫn giữ.</span>
        <Button type="button" size="sm" variant="outline" onClick={() => { undo(); setRemovedNotice(null); }}>
          <Undo2 aria-hidden="true" />Hoàn tác
        </Button>
      </div>
    )}
    <section aria-label="Lựa chọn nhánh" className="space-y-3">{document.choiceSets.map((choice) => <div key={choice.id} className="space-y-2 rounded-xl border border-border p-3">{editMode ? <label className="grid gap-1 text-sm font-semibold">Tên lựa chọn<Input value={choice.title} disabled={view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent} onChange={(event) => changeDocument((current) => ({ ...current, choiceSets: current.choiceSets.map((item) => item.id === choice.id ? { ...item, title: event.target.value } : item) }))} /></label> : <h2 className="font-semibold">{choice.title}</h2>}<label className="grid gap-1 text-sm" htmlFor={`selected-choice-${choice.id}`}>Chọn nhánh<Select id={`selected-choice-${choice.id}`} className="min-h-11 rounded-lg border border-border bg-background px-2" value={pendingChoice?.choiceSetId === choice.id ? pendingChoice.candidateId ?? '' : choiceIntent?.choiceSetId === choice.id ? choiceIntent.candidateId ?? '' : progress?.selectedChoices[choice.id] ?? ''} disabled={dirty || view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent} onChange={(event) => void saveChoice(choice.id, event.target.value || null)}><option value="">Chưa chọn</option>{choice.candidates.map((candidate) => { const branch = candidate.kind === 'BRANCH' ? document.branches.find((item) => item.id === candidate.branchId) : undefined; const placement = candidate.kind === 'ITEM' ? document.placements.find((item) => item.id === candidate.placementId) : undefined; return <option key={candidate.id} value={candidate.id}>{branch?.title ?? (placement && personalPlacementLabel(placement, document, itemById)) ?? 'Mục học'}</option>; })}</Select></label>{pendingChoice?.choiceSetId === choice.id && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void saveChoice(choice.id, pendingChoice.candidateId)}>Thử lại đúng lựa chọn</Button><span role="status" className="text-xs text-muted-foreground">Yêu cầu trước chưa được xác nhận; lựa chọn đang giữ nguyên để thử lại.</span></div>}{choiceIntent?.choiceSetId === choice.id && !choiceIntent.ready && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void reloadChoiceIntent()}>Tải tiến độ lựa chọn mới nhất</Button><span role="status" className="text-xs text-muted-foreground">Ý định lựa chọn đang được giữ. Tải trạng thái mới nhất trước khi gửi lại.</span></div>}{choiceIntent?.choiceSetId === choice.id && choiceIntent.ready && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={!!pendingChoice} onClick={() => { setChoiceIntent(null); void saveChoice(choice.id, choiceIntent.candidateId); }}>Áp dụng lại lựa chọn trên tiến độ mới</Button><span role="status" className="text-xs text-muted-foreground">Phiên bản tiến độ mới đã tải. Gửi lại sẽ tạo yêu cầu mới với revision hiện tại.</span></div>}{editMode && choice.candidates.filter((candidate) => candidate.kind === 'BRANCH').map((candidate) => { if (candidate.kind !== 'BRANCH') return null; const branch = document.branches.find((item) => item.id === candidate.branchId); if (!branch) return null; return <label key={candidate.id} className="grid gap-1 text-xs">Tên nhánh<Input value={branch.title} disabled={view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent} onChange={(event) => changeDocument((current) => ({ ...current, branches: current.branches.map((item) => item.id === branch.id ? { ...item, title: event.target.value } : item) }))} /></label>; })}{editMode && <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => changeDocument((current) => ({ ...current, choiceSets: current.choiceSets.filter((item) => item.id !== choice.id), branches: current.branches.filter((branch) => branch.choiceSetId !== choice.id), placements: current.placements.map((placement) => placement.choiceMembership?.choiceSetId === choice.id ? clearPersonalChoiceMembership(placement) : placement) }))} disabled={view.status === 'ARCHIVED' || !!pendingChoice || !!choiceIntent}>Bỏ lựa chọn này</Button><span className="self-center text-xs text-muted-foreground">Lựa chọn thay đổi tuyến học, không xóa tiến độ Item.</span></div>}</div>)}</section>
    {dirty && <p role="status" className="text-sm font-medium text-primary">Bản đồ đang hiển thị bản nháp. Lưu thay đổi để áp dụng; mục mới chưa mở được trước khi lưu.</p>}
    <PersonalRoadmapWarnings document={document} warnings={warnings} items={dataset?.items ?? []} />
    <PersonalRoadmapGraph
      document={document}
      layout={structureView}
      labels={Object.fromEntries(document.placements.map((placement) => [placement.id, personalPlacementLabel(placement, document, itemById)]))}
      savedPlacementIds={savedPlacementIds}
      selectedPlacementId={editMode ? focusPlacement : null}
      progress={progress ?? view.progress}
      resolutions={view.resolutions}
      onOpen={(placementId) => router.push(`/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(placementId)}`)}
      onEdit={editMode && !draft.state.pending && !draft.state.remote && !pendingArchive && !pendingChoice && !choiceIntent ? (id) => setFocusPlacement(id) : undefined}
      onAdd={editMode && !draft.state.pending && !draft.state.remote && !pendingArchive && !pendingChoice && !choiceIntent ? (groupId) => setPickerTarget({ groupId }) : undefined}
      onAddAfter={editMode && !draft.state.pending && !draft.state.remote && !pendingArchive && !pendingChoice && !choiceIntent ? (groupId, afterId) => setPickerTarget({ groupId, afterId }) : undefined}
      onRemove={editMode && !draft.state.pending && !draft.state.remote && !pendingArchive && !pendingChoice && !choiceIntent ? handleDirectRemove : undefined}
      onMoveStep={editMode && !draft.state.pending && !draft.state.remote && !pendingArchive && !pendingChoice && !choiceIntent ? reorder : undefined}
      onReorder={editMode && !draft.state.pending && !draft.state.remote && !pendingArchive && !pendingChoice && !choiceIntent ? (placementId, destination) => changeDocument((current) => reorderPersonalPlacement(current, placementId, destination)) : undefined}
    />
    {editMode && <details className="rounded-2xl border border-border bg-card/70 p-4"><summary className="cursor-pointer rounded-lg py-1 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Tùy chỉnh nâng cao: các phần và quan hệ</summary><p className="my-3 text-sm text-muted-foreground">Dùng khi cần thay đổi cấu trúc sâu hơn. Quan hệ không được tạo vòng lặp; điều kiện tiên quyết còn thiếu được hiển thị cảnh báo.</p><section className="space-y-4">
      <fieldset disabled={!!pendingArchive || !!draft.state.pending || !!draft.state.remote || !!pendingChoice || !!choiceIntent} aria-label="Nội dung lộ trình" className="contents">
      <div className="space-y-4">
        <label className="grid gap-1 text-sm font-medium" htmlFor="personal-plan-note">Ghi chú lộ trình<textarea id="personal-plan-note" className="min-h-20 rounded-xl border border-border bg-background p-3" value={document.planNote} maxLength={5000} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => ({ ...current, planNote: event.target.value }))} /></label>
        <PersonalGroupForm document={document} onAdd={(group) => changeDocument((current) => ({ ...current, groups: [...current.groups, group] }))} />
        {document.groups.length > 0 && <section aria-label="Quản lý nhóm" className="space-y-3 rounded-xl border border-border p-3"><h2 className="font-semibold">Quản lý nhóm</h2>{orderedGroups.map((group) => {
          const siblings = orderedGroups.filter((item) => (item.parentId ?? '') === (group.parentId ?? ''));
          const siblingIndex = siblings.findIndex((item) => item.id === group.id);
          return <div key={group.id} className="flex flex-wrap items-center gap-2"><Input className="min-w-0 flex-1" aria-label={`Tên phần ${group.title}`} value={group.title} onChange={(event) => changeDocument(current => ({ ...current, groups: current.groups.map(item => item.id === group.id ? { ...item, title: event.target.value } : item) }))} /><label className="sr-only" htmlFor={`group-parent-${group.id}`}>Nhóm cha của {group.title}</label><Select id={`group-parent-${group.id}`} className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm" value={group.parentId ?? ''} disabled={view.status === 'ARCHIVED'} onChange={(event) => changeDocument((current) => setPersonalGroupParent(current, group.id, event.target.value || null))}><option value="">Nhóm gốc</option>{orderedRoadmapGroups(personalGroupParentOptions(document, group.id)).map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}</Select><Button type="button" size="icon-sm" variant="ghost" aria-label={`Chuyển nhóm ${group.title} lên`} disabled={view.status === 'ARCHIVED' || siblingIndex <= 0} onClick={() => changeDocument((current) => movePersonalGroup(current, group.id, -1))}><ArrowUp aria-hidden="true" /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Chuyển nhóm ${group.title} xuống`} disabled={view.status === 'ARCHIVED' || siblingIndex >= siblings.length - 1} onClick={() => changeDocument((current) => movePersonalGroup(current, group.id, 1))}><ArrowDown aria-hidden="true" /></Button>{document.groups.length > 1 && <Button type="button" size="sm" variant="outline" disabled={view.status === 'ARCHIVED'} onClick={() => { const target = orderedGroups.find((item) => item.id !== group.id)!; changeDocument((current) => removePersonalGroup(current, group.id, target.id)); }}>Bỏ nhóm và chuyển mục</Button>}</div>;
        })}</section>}
        <PersonalChoiceForm document={document} onAdd={(choice, branches, placements) => changeDocument((current) => ({ ...current, choiceSets: [...current.choiceSets, choice], branches: [...current.branches, ...branches], placements }))} />
        <PersonalRelationForm document={document} onAdd={(relation: PersonalRoadmapRelation) => changeDocument((current) => ({ ...current, relations: [...current.relations, relation] }))} />
        {document.relations.length > 0 && <section aria-label="Quan hệ đã thêm" className="space-y-2 rounded-xl border border-border p-3"><h2 className="font-semibold">Quan hệ đã thêm</h2>{document.relations.map((relation) => <div key={relation.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{document.placements.find((item) => item.id === relation.fromPlacementId)?.context} → {document.placements.find((item) => item.id === relation.toPlacementId)?.context}{relation.reason ? ` · ${relation.reason}` : ''}</span><Button type="button" size="sm" variant="outline" disabled={view.status === 'ARCHIVED'} onClick={() => changeDocument((current) => ({ ...current, relations: current.relations.filter((item) => item.id !== relation.id) }))}>Bỏ quan hệ</Button></div>)}</section>}
      </div></fieldset>
    </section></details>}


    <Dialog open={editMode && !!focusPlacement && !pickerTarget && !privatePicker} onOpenChange={(open) => { if (!open) setFocusPlacement(null); }} aria-labelledby="personal-node-title" aria-describedby="personal-node-description">
      <DialogContent onClose={() => setFocusPlacement(null)} className="max-h-[85dvh] overflow-y-auto">
        {(() => { const node = document.placements.find(item => item.id === focusPlacement); if (!node) return <DialogTitle id="personal-node-title">Mục không còn trong bản nháp</DialogTitle>; const label = personalPlacementLabel(node, document, itemById); const privateItemId = node.ref.kind === 'PRIVATE' ? node.ref.privateItemId : null; const privateItem = privateItemId ? document.privateItems.find(item => item.id === privateItemId) : undefined; const siblings = document.placements.filter(item => item.groupId === node.groupId && item.branchId === node.branchId); const index = siblings.findIndex(item => item.id === node.id); return <>
          <DialogTitle id="personal-node-title" className="pr-6">{label}</DialogTitle><DialogDescription id="personal-node-description" className="mt-2">{privateItem?.purpose === 'UNSUPPORTED_SKILL' ? 'Đây là thông tin về kỹ năng chưa được hỗ trợ, không có nội dung học. Bạn có thể sắp xếp hoặc bỏ mục này.' : 'Tùy chỉnh mục này trong bản đồ của bạn. Tiến độ và nội dung Item được giữ theo từng mục.'}</DialogDescription>
          <fieldset disabled={!!draft.state.pending || !!pendingArchive || !!draft.state.remote || !!pendingChoice || !!choiceIntent} className="mt-5 space-y-4">
            <div className="grid gap-2 sm:grid-cols-2"><Button type="button" variant="outline" onClick={() => setPickerTarget({ groupId: node.groupId, replaceId: node.id })}><Pencil aria-hidden="true" />Thay thế mục</Button><Button type="button" variant="outline" onClick={() => setPickerTarget({ groupId: node.groupId, afterId: node.id })}><Plus aria-hidden="true" />Thêm mục phía sau</Button></div>
            <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={index <= 0} onClick={() => reorder(node.id, -1)}><ArrowUp aria-hidden="true" />Đưa lên</Button><Button type="button" variant="outline" disabled={index >= siblings.length - 1} onClick={() => reorder(node.id, 1)}><ArrowDown aria-hidden="true" />Đưa xuống</Button></div>
            <label className="grid gap-1 text-sm font-medium" htmlFor="personal-node-group">Chuyển sang phần<Select id="personal-node-group" className="min-h-11 w-full rounded-xl border border-border bg-background px-3" value={node.groupId} onChange={(event) => changeDocument(current => ({ ...current, placements: current.placements.map(item => item.id === node.id ? { ...item, groupId: event.target.value } : item) }))}>{orderedGroups.map(group => <option key={group.id} value={group.id}>{group.title}</option>)}</Select></label>
            <details className="rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Mức độ và ghi chú của mục</summary><label className="mt-3 grid gap-1 text-sm" htmlFor="personal-node-importance">Mức độ<Select id="personal-node-importance" className="min-h-11 rounded-lg border border-border bg-background px-2" value={node.importance} onChange={(event) => changeDocument(current => ({ ...current, placements: current.placements.map(item => item.id === node.id ? { ...item, importance: event.target.value as PersonalPlacement['importance'] } : item) }))}><option value="REQUIRED">Bắt buộc</option><option value="RECOMMENDED">Khuyến nghị</option><option value="OPTIONAL">Tùy chọn</option></Select></label><label className="mt-3 grid gap-1 text-sm" htmlFor="personal-node-context">Ghi chú<Input id="personal-node-context" value={node.context} maxLength={5000} onChange={(event) => changeDocument(current => ({ ...current, placements: current.placements.map(item => item.id === node.id ? { ...item, context: event.target.value } : item) }))} /></label></details>
            {node.ref.kind === 'PRIVATE' && privateItem?.purpose !== 'UNSUPPORTED_SKILL' && <Button type="button" variant="outline" onClick={() => { setEditingPrivateItemId(node.ref.kind === 'PRIVATE' ? node.ref.privateItemId : null); setPrivatePicker(true); }}>Sửa nội dung riêng tư</Button>}
            <div className="border-t border-border pt-4"><p className="mb-2 text-xs text-muted-foreground">Bỏ mục cũng bỏ quan hệ liên quan khỏi bản đồ này. Lịch sử học Item vẫn được giữ.</p><Button type="button" variant="outline" className="text-destructive" onClick={() => handleDirectRemove(node.id)}><Trash2 aria-hidden="true" />Bỏ khỏi lộ trình</Button></div>
          </fieldset>
        </>; })()}
      </DialogContent>
    </Dialog>
    <Dialog open={!!pickerTarget || privatePicker} onOpenChange={(open) => { if (!open) { setPickerTarget(null); setPrivatePicker(false); setEditingPrivateItemId(null); } }} aria-labelledby="personal-picker-title" aria-describedby="personal-picker-description">
      <DialogContent onClose={() => { setPickerTarget(null); setPrivatePicker(false); setEditingPrivateItemId(null); }} className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle id="personal-picker-title" className="pr-6">{privatePicker ? 'Mục học riêng tư' : pickerTarget?.replaceId ? 'Thay thế mục học' : 'Thêm vào lộ trình'}</DialogTitle><DialogDescription id="personal-picker-description" className="mt-2 mb-4">{pickerTarget?.replaceId ? 'Chọn Item mới. Giữ vị trí, nhánh và quan hệ; không chuyển tiến độ hoặc tài nguyên của Item cũ.' : 'Chọn một chủ đề chuẩn hoặc tạo mục riêng tư.'}</DialogDescription>
        <fieldset disabled={!!draft.state.pending || !!pendingArchive || !!draft.state.remote || !!pendingChoice || !!choiceIntent}>
          {privatePicker ? <PersonalItemForm key={editingPrivateItemId ?? 'new-private-item'} document={document} item={editingPrivateItemId ? document.privateItems.find(item => item.id === editingPrivateItemId) : undefined} onAdd={addPrivate} onCancel={() => { setPrivatePicker(false); setEditingPrivateItemId(null); }} /> : <div className="space-y-4">{dataset ? <PersonalItemPicker dataset={dataset} actionLabel={pickerTarget?.replaceId ? 'Thay thế' : 'Thêm'} onAdd={addRef} existingRefs={new Set(document.placements.map(placement => `${placement.ref.kind}:${placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : placement.ref.privateItemId}`))} /> : <p role="status" className="text-sm text-muted-foreground">Chưa tải được danh sách chủ đề chuẩn. Các mục đã lưu vẫn được giữ.</p>}<Button type="button" variant="outline" onClick={() => { setEditingPrivateItemId(null); setPrivatePicker(true); }}><Plus aria-hidden="true" />Tạo mục riêng tư</Button></div>}
        </fieldset>
      </DialogContent>
    </Dialog>
    <p className="text-xs text-muted-foreground">{view.summary.percent === null ? 'Tiến độ phần bắt buộc chưa xác định vì lộ trình trống hoặc còn lựa chọn chưa giải quyết.' : `${view.summary.percent}% phần bắt buộc theo tự báo cáo.`} Thiếu điều kiện tiên quyết chỉ là cảnh báo; thứ tự của bạn được giữ nguyên.</p>
    <ConfirmDialog isOpen={confirmation === 'save'} onClose={() => setConfirmation(null)}
      title="Lưu thay đổi lộ trình?" message="Nội dung và thứ tự trong bản nháp sẽ được áp dụng vào lộ trình của bạn."
      confirmLabel="Xác nhận lưu" onConfirm={save} />
    <ConfirmDialog isOpen={confirmation === 'discard'} onClose={() => setConfirmation(null)}
      title="Bỏ thay đổi chưa lưu?" message="Bản nháp sẽ bị bỏ. Bạn sẽ quay về lộ trình đã lưu."
      confirmLabel="Bỏ thay đổi" variant="danger" onConfirm={discard} />
    <ConfirmDialog isOpen={confirmation === 'archive'} onClose={() => setConfirmation(null)}
      title="Lưu trữ lộ trình?" message={`“${view.title}” sẽ chuyển vào danh sách đã lưu trữ. Bạn có thể khôi phục khi cần.`}
      confirmLabel="Xác nhận lưu trữ" onConfirm={archive} />
    <ConfirmDialog isOpen={confirmation === 'retry'} onClose={() => setConfirmation(null)}
      title="Kiểm tra lần lưu trước?" message="NexEdu sẽ gửi lại đúng yêu cầu đang chờ để tránh lưu trùng."
      confirmLabel="Gửi lại yêu cầu" onConfirm={() => executeCommand()} />
  </PublicPageShell>;
}
