'use client';

import { useMemo, useState, useTransition } from 'react';
import { Plus, RefreshCw, Save, ShieldCheck, Trash2 } from 'lucide-react';
import type { ApiResponse, KnowledgeNodeDocument, KnowledgeNodeKind, KnowledgeSource, KnowledgeUnitContent } from '@lms/types';
import type { KnowledgeAdminState, AdminKnowledgeNodeRow } from './knowledge-ui-types';
import { archiveAdminKnowledgeNode, createAdminKnowledgeNode, deleteAdminKnowledgeRelationship, getAdminKnowledgeNodes, getAdminKnowledgeState, publishAdminKnowledgeGraph, putAdminKnowledgeRelationship, reviewAdminKnowledgeGraph, updateAdminKnowledgeNode } from '@/app/actions/knowledge-foundation';
import { KNOWLEDGE_KIND_LABELS } from './knowledge-labels';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';
import { UnitContentEditor } from './UnitContentEditor';
import { KnowledgeSourceMetadataEditor } from './KnowledgeSourceMetadataEditor';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { findKnowledgeUnitAncestorPaths, getCompatibleRelationshipNodes, validateKnowledgeRelationshipDraft } from './knowledge-relationship-editor';

type StateResult = ApiResponse<KnowledgeAdminState>;
type NodesResult = ApiResponse<AdminKnowledgeNodeRow[]>;
type DraftDocument = KnowledgeNodeDocument;
type NodeKind = KnowledgeNodeKind;
const UNIT_CONTENT: KnowledgeUnitContent = { scope: '', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [], reviewQuestions: [], sourceIds: [], granularityRationale: '', reviewQuestionRationale: '' };
function emptyDocument(id: string, kind: NodeKind): DraftDocument { return { id, kind, title: '', summary: '', domains: [], technologies: [], language: 'vi', competency: [], ...(kind === 'UNIT' ? { content: structuredClone(UNIT_CONTENT) } : {}) }; }
function textArea(className = '') { return `w-full rounded-md border bg-background p-2.5 text-sm ${className}`; }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function isDraftDocument(value: unknown): value is DraftDocument {
  if (!isRecord(value) || typeof value.id !== 'string' || !['ROLE', 'SKILL', 'MODULE', 'UNIT'].includes(String(value.kind)) || typeof value.title !== 'string' || typeof value.summary !== 'string' || typeof value.language !== 'string' || !['domains', 'technologies', 'competency'].every(key => Array.isArray(value[key]) && value[key].every(item => typeof item === 'string'))) return false;
  if (value.kind !== 'UNIT') return true;
  const content = value.content;
  if (isRecord(content) && content.learningReferences !== undefined && (!Array.isArray(content.learningReferences)
    || content.learningReferences.some(ref => !isRecord(ref) || typeof ref.sourceId !== 'string' || typeof ref.supports !== 'string'
      || !Array.isArray(ref.coreIdeaIds) || !ref.coreIdeaIds.every(id => typeof id === 'string')
      || (ref.section !== undefined && typeof ref.section !== 'string')
      || ['startSeconds','endSeconds'].some(key => ref[key] !== undefined && (!Number.isSafeInteger(ref[key]) || Number(ref[key]) < 0))))) return false;
  if (!isRecord(content) || !['scope', 'granularityRationale', 'reviewQuestionRationale'].every(key => typeof content[key] === 'string') || !['inScope', 'outOfScope', 'outcomes', 'sourceIds', 'coreIdeas', 'reviewQuestions'].every(key => Array.isArray(content[key]))) return false;
  if (!(content.inScope as unknown[]).every(item => typeof item === 'string') || !(content.outOfScope as unknown[]).every(item => typeof item === 'string') || !(content.outcomes as unknown[]).every(item => typeof item === 'string') || !(content.sourceIds as unknown[]).every(item => typeof item === 'string')) return false;
  if (!(content.coreIdeas as unknown[]).every(idea => isRecord(idea) && typeof idea.id === 'string' && typeof idea.title === 'string' && typeof idea.explanation === 'string' && Array.isArray(idea.sourceIds) && idea.sourceIds.every(item => typeof item === 'string') && Array.isArray(idea.examples) && idea.examples.every(example => isRecord(example) && typeof example.title === 'string' && typeof example.explanation === 'string'))) return false;
  return (content.reviewQuestions as unknown[]).every(question => isRecord(question) && typeof question.id === 'string' && typeof question.prompt === 'string' && typeof question.answer === 'string' && typeof question.explanation === 'string' && Array.isArray(question.coreIdeaIds) && question.coreIdeaIds.every(item => typeof item === 'string') && (question.options === undefined || Array.isArray(question.options) && question.options.every(item => typeof item === 'string')) && (question.correctOption === undefined || Number.isSafeInteger(question.correctOption)));
}
function SplitValues({ label, values, onChange, hint }: { label: string; values: string[]; onChange: (values: string[]) => void; hint?: string }) {
  const normalizedValues = values.join('\n');
  const [text, setText] = useState(normalizedValues);
  const [previousValues, setPreviousValues] = useState(normalizedValues);
  if (normalizedValues !== previousValues) { setPreviousValues(normalizedValues); setText(normalizedValues); }
  return <label className="block space-y-1.5 text-sm font-medium"><span>{label}</span><textarea value={text} onChange={event => { const next = event.target.value; setText(next); onChange(next.split('\n').map(value => value.trim()).filter(Boolean)); }} rows={3} className={textArea()} aria-label={label} /><span className="block text-xs font-normal text-muted-foreground">{hint ?? 'Mỗi ý một dòng.'}</span></label>;
}
function shortId(prefix: string) { return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`; }

export function AdminKnowledgeWorkspace({ stateResult, nodesResult }: { stateResult: StateResult; nodesResult: NodesResult }) {
  const [state, setState] = useState(stateResult.success ? stateResult.data : null);
  const [nodes, setNodes] = useState(nodesResult.success ? nodesResult.data ?? [] : []);
  const [selectedId, setSelectedId] = useState('');
  const [kind, setKind] = useState<NodeKind>('UNIT');
  const [draft, setDraft] = useState<DraftDocument>(() => emptyDocument('', 'UNIT'));
  const [nodeId, setNodeId] = useState('');
  const [sources, setSources] = useState<KnowledgeSource[]>(stateResult.success ? stateResult.data?.sources ?? [] : []);
  const [advancedText, setAdvancedText] = useState('');
  const [advancedDirty, setAdvancedDirty] = useState(false);
  const [advancedError, setAdvancedError] = useState('');
  const [relation, setRelation] = useState({ id: '', sourceId: '', targetId: '', type: 'Contains' as 'Contains' | 'Requires', optional: false, alternativeGroup: '', prerequisiteGroup: '', technologies: '', order: 0, context: '' });
  const [reviewNote, setReviewNote] = useState('');
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(nodesResult.success && stateResult.success ? null : { type: 'error', text: nodesResult.message || stateResult.message || 'Không tải được dữ liệu quản trị.' });
  const [pending, startTransition] = useTransition();
  const selected = useMemo(() => nodes.find(node => node.id === selectedId), [nodes, selectedId]);
  const unitContent = draft.kind === 'UNIT' ? draft.content : undefined;
  const relationSources = useMemo(() => getCompatibleRelationshipNodes(nodes, relation.type, 'source', relation.targetId), [nodes, relation.type, relation.targetId]);
  const relationTargets = useMemo(() => getCompatibleRelationshipNodes(nodes, relation.type, 'target', relation.sourceId), [nodes, relation.type, relation.sourceId]);
  const relationNodeById = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const selectedRelationUnits = useMemo(() => [...new Set([relation.sourceId, relation.targetId])]
    .map(id => relationNodeById.get(id))
    .filter((node): node is AdminKnowledgeNodeRow => node?.kind === 'UNIT'), [relation.sourceId, relation.targetId, relationNodeById]);
  const selectedUnitBranches = useMemo(() => selectedRelationUnits.map(unit => ({
    id: unit.id,
    title: unit.document.title,
    paths: findKnowledgeUnitAncestorPaths(unit.id, nodes, state?.relationships ?? []).map(path =>
      path.map(id => relationNodeById.get(id)?.document.title ?? id).join(' → ')),
  })), [nodes, relationNodeById, selectedRelationUnits, state?.relationships]);

  function loadDraft(row?: AdminKnowledgeNodeRow) {
    const next = row ? structuredClone(row.document) : emptyDocument('', kind);
    setSelectedId(row?.id ?? ''); setNodeId(row?.id ?? ''); setKind(row?.kind ?? kind); setDraft(next); setAdvancedText(JSON.stringify(next, null, 2)); setAdvancedDirty(false); setAdvancedError('');
  }
  function selectNode(id: string) { loadDraft(nodes.find(node => node.id === id)); }
  function updateDraft(patch: Partial<DraftDocument>) { setAdvancedDirty(false); setDraft(current => ({ ...current, ...patch })); }

  async function reload(preferredId?: string) {
    const [nextState, nextNodes] = await Promise.all([getAdminKnowledgeState(), getAdminKnowledgeNodes()]);
    if (!nextState.success || !nextState.data || !nextNodes.success || !nextNodes.data) { setMessage({ type: 'error', text: nextState.success ? nextNodes.message : nextState.message }); return false; }
    setState(nextState.data); setNodes(nextNodes.data); setSources(nextState.data.sources);
    const refreshed = preferredId ? nextNodes.data.find(row => row.id === preferredId) : undefined;
    if (preferredId && refreshed) loadDraft(refreshed);
    return true;
  }

  function run(operation: () => Promise<{ success: boolean; message: string }>, successText: string, refreshNodeId?: string) {
    startTransition(async () => {
      const result = await operation();
      if (!result.success) { setMessage({ type: 'error', text: result.message }); return; }
      const refreshed = await reload(refreshNodeId);
      if (refreshed) setMessage({ type: 'success', text: successText });
    });
  }

  function setKindAndDocument(nextKind: NodeKind) { const next = emptyDocument(nodeId, nextKind); setKind(nextKind); setAdvancedDirty(false); setDraft(next); setAdvancedText(JSON.stringify(next, null, 2)); }
  function saveNode() {
    if (!state) return;
    const document = draft;
    if (advancedDirty && advancedError) { setMessage({ type: 'error', text: 'JSON nâng cao chưa hợp lệ; sửa cú pháp hoặc tiếp tục chỉnh sửa qua form.' }); return; }
    const expectedId = selected?.id ?? nodeId.trim();
    const expectedKind = selected?.kind ?? kind;
    if (!expectedId || document.id !== expectedId || document.kind !== expectedKind) { setMessage({ type: 'error', text: 'ID và cấp kiến thức phải khớp node đang tạo hoặc chỉnh sửa.' }); return; }
    if (selected) run(() => updateAdminKnowledgeNode(selected.id, { document, expectedGraphRevision: state.revision, sources }), 'Đã lưu bản nháp kiến thức.', selected.id);
    else run(() => createAdminKnowledgeNode({ id: expectedId, kind: expectedKind, document, expectedGraphRevision: state.revision, sources }), 'Đã tạo bản nháp kiến thức.', expectedId);
  }

  function saveRelation() {
    if (!state) return;
    const optional = relation.type === 'Contains' && relation.optional;
    const alternativeGroup = relation.type === 'Contains' ? relation.alternativeGroup.trim() : '';
    const prerequisiteGroup = relation.type === 'Requires' ? relation.prerequisiteGroup.trim() : '';
    const validation = validateKnowledgeRelationshipDraft({ ...relation, optional, alternativeGroup, prerequisiteGroup }, nodes);
    if (validation) { setMessage({ type: 'error', text: validation }); return; }
    const payload = {
      id: relation.id || `${relation.sourceId}-${relation.type.toLowerCase()}-${relation.targetId}`.slice(0, 120),
      sourceId: relation.sourceId,
      targetId: relation.targetId,
      type: relation.type,
      optional,
      order: relation.order,
      context: relation.context.trim(),
      technologies: relation.technologies.split(',').map(item => item.trim()).filter(Boolean),
      ...(alternativeGroup ? { alternativeGroup } : {}),
      ...(prerequisiteGroup ? { prerequisiteGroup } : {}),
    };
    run(() => putAdminKnowledgeRelationship(payload, state.revision, Boolean(relation.id)), 'Đã lưu quan hệ.');
  }

  function changeRelationType(type: 'Contains' | 'Requires') {
    setRelation(current => {
      const next = { ...current, type, ...(type === 'Contains' ? { prerequisiteGroup: '' } : { optional: false, alternativeGroup: '' }) };
      const validSources = getCompatibleRelationshipNodes(nodes, type, 'source', next.targetId);
      const sourceId = validSources.some(node => node.id === next.sourceId) ? next.sourceId : '';
      const validTargets = getCompatibleRelationshipNodes(nodes, type, 'target', sourceId);
      const targetId = validTargets.some(node => node.id === next.targetId) ? next.targetId : '';
      return { ...next, sourceId, targetId };
    });
  }

  function changeRelationEndpoint(endpoint: 'sourceId' | 'targetId', id: string) {
    setRelation(current => {
      const oppositeKey = endpoint === 'sourceId' ? 'targetId' : 'sourceId';
      const oppositeEndpoint = oppositeKey === 'sourceId' ? 'source' : 'target';
      const next = { ...current, [endpoint]: id };
      const compatibleOpposites = getCompatibleRelationshipNodes(nodes, current.type, oppositeEndpoint, id);
      if (compatibleOpposites.some(node => node.id === next[oppositeKey])) return next;
      return oppositeKey === 'sourceId' ? { ...next, sourceId: '' } : { ...next, targetId: '' };
    });
  }

  async function confirmArchive() {
    if (!state || !selected) return false;
    const reason = archiveReason.trim();
    if (reason.length < 10 || reason.length > 2000) {
      setMessage({ type: 'error', text: 'Lý do lưu trữ cần từ 10 đến 2000 ký tự.' });
      return false;
    }
    const result = await archiveAdminKnowledgeNode(selected.id, state.revision, reason);
    if (!result.success) { setMessage({ type: 'error', text: result.message }); return false; }
    setNodes(current => current.map(row => row.id === selected.id ? { ...row, status: 'ARCHIVED' } : row));
    const refreshed = await reload(selected.id);
    if (!refreshed) {
      setMessage({ type: 'error', text: 'Đã lưu trữ node nhưng không tải lại được dữ liệu. Dùng nút Tải lại để đồng bộ trạng thái.' });
      return true;
    }
    setMessage({ type: 'success', text: 'Đã lưu trữ node.' });
    return true;
  }

  return <div className="space-y-6">
    <PageHeader title="Quản lý tri thức chuẩn" description="Biên tập nội dung có cấu trúc, liên kết node, review và publish bản đồ tri thức." actions={<Button variant="outline" onClick={() => startTransition(async () => { if (await reload(selectedId || undefined)) setMessage(null); })} disabled={pending}><RefreshCw className="mr-2 size-4" />Tải lại</Button>} />
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    {!state ? <div role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm">{stateResult.message}</div> : <>
      <div className="flex flex-wrap gap-3 rounded-lg border bg-white/70 p-4 text-sm"><span>Revision: <strong>{state.revision}</strong></span><span>Đã publish: <strong>{state.publishedRevision ?? 'Chưa có'}</strong></span><span>Review: <strong>{state.reviewedRevision ?? 'Chưa review'}</strong></span><span>Nguồn: <strong>{state.sources.length}</strong></span></div>
      <div className="grid gap-6 xl:grid-cols-[minmax(16rem,0.8fr)_minmax(24rem,1.5fr)]">
        <Card><CardHeader><CardTitle>Knowledge Node Registry ({nodes.length})</CardTitle></CardHeader><CardContent className="space-y-2">{nodes.map(row => <button key={row.id} type="button" onClick={() => selectNode(row.id)} className={`w-full rounded-lg border p-3 text-left ${selectedId === row.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'}`}><span className="flex items-center justify-between gap-2"><strong className="truncate text-sm">{row.document.title}</strong><span className="text-xs text-muted-foreground">{row.status}</span></span><span className="mt-1 block text-xs text-muted-foreground">{KNOWLEDGE_KIND_LABELS[row.kind]} · {row.id}</span></button>)}{nodes.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có node trong registry.</p> : null}</CardContent></Card>
        <div className="space-y-6">
          <Card><CardHeader><CardTitle>{selected ? 'Chỉnh sửa bản nháp' : 'Tạo Knowledge Node'}</CardTitle></CardHeader><CardContent><fieldset disabled={pending} className="space-y-5 disabled:opacity-80">
            {!selected ? <div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1.5 text-sm font-medium"><span>ID</span><input aria-label="ID" value={nodeId} onChange={event => { setNodeId(event.target.value); updateDraft({ id: event.target.value }); }} placeholder="java-fundamentals" className="h-10 w-full rounded-md border px-3" /></label><label className="block space-y-1.5 text-sm font-medium"><span>Cấp</span><select aria-label="Cấp" value={kind} onChange={event => setKindAndDocument(event.target.value as NodeKind)} className="h-10 w-full rounded-md border px-3">{Object.entries(KNOWLEDGE_KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div> : <p className="text-sm text-muted-foreground">{selected.id} · {selected.status} · revision {selected.revision}</p>}
            <section className="space-y-3"><h3 className="font-semibold">Thông tin node</h3><div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1.5 text-sm font-medium"><span>Tên kiến thức</span><input aria-label="Tên kiến thức" value={draft.title} onChange={event => updateDraft({ title: event.target.value })} className="h-10 w-full rounded-md border px-3" /></label><label className="block space-y-1.5 text-sm font-medium"><span>Ngôn ngữ</span><input aria-label="Ngôn ngữ" value={draft.language} onChange={event => updateDraft({ language: event.target.value })} placeholder="vi" className="h-10 w-full rounded-md border px-3" /></label></div><label className="block space-y-1.5 text-sm font-medium"><span>Mô tả ngắn</span><textarea aria-label="Mô tả ngắn" value={draft.summary} onChange={event => updateDraft({ summary: event.target.value })} rows={3} className={textArea()} /></label><div className="grid gap-3 sm:grid-cols-2"><SplitValues label="Lĩnh vực" values={draft.domains} onChange={domains => updateDraft({ domains })} /><SplitValues label="Công nghệ" values={draft.technologies} onChange={technologies => updateDraft({ technologies })} /><SplitValues label="Năng lực" values={draft.competency} onChange={competency => updateDraft({ competency })} /></div></section>
            {unitContent ? <UnitContentEditor content={unitContent} sources={sources} onChange={content => updateDraft({ content })} /> : null}
            <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">JSON nâng cao (tùy chọn)</summary><p className="my-2 text-xs text-muted-foreground">Dùng cho trường mở rộng chưa có control chuyên biệt. Các trường trong JSON hợp lệ được lưu như nội dung của form.</p><textarea value={advancedDirty ? advancedText : JSON.stringify(draft, null, 2)} onChange={event => { const value = event.target.value; setAdvancedText(value); setAdvancedDirty(true); let parsed: unknown; try { parsed = JSON.parse(value); } catch { setAdvancedError('JSON chưa hợp lệ.'); return; } if (!isDraftDocument(parsed)) { setAdvancedError('JSON cần là Knowledge Node đầy đủ; Unit phải có đầy đủ phạm vi, ý trọng tâm, ví dụ, câu hỏi và nguồn.'); return; } setDraft(parsed); setAdvancedError(''); }} rows={14} spellCheck={false} className="w-full rounded-md border bg-slate-950 p-3 font-mono text-xs text-slate-50" aria-label="JSON nâng cao" />{advancedError ? <p role="alert" className="mt-2 text-sm text-destructive">{advancedError}</p> : null}</details>
            <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">Danh mục nguồn tham khảo ({sources.length})</summary><p className="my-2 text-xs text-muted-foreground">Nguồn được đăng ký cùng lần lưu draft. Chỉ thêm nguồn có thể kiểm chứng và căn cứ sử dụng rõ ràng.</p><div className="space-y-3">{sources.map((source, index) => <article key={`${source.id}-${index}`} className="grid gap-2 rounded-md bg-muted/30 p-3 sm:grid-cols-2"><input aria-label="Source ID" value={source.id} readOnly={Boolean(state?.sources.some(registered => registered.id === source.id))} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, id: event.target.value } : item))} placeholder="ID nguồn" className="h-9 rounded-md border px-3 text-sm" /><input aria-label="Tên nguồn" value={source.title} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, title: event.target.value } : item))} placeholder="Tên tài liệu" className="h-9 rounded-md border px-3 text-sm" /><input aria-label="Tổ chức nguồn" value={source.organization} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, organization: event.target.value } : item))} placeholder="Tổ chức" className="h-9 rounded-md border px-3 text-sm" /><input aria-label="URL nguồn" type="url" value={source.url} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, url: event.target.value } : item))} placeholder="https://..." className="h-9 rounded-md border px-3 text-sm" /><input aria-label="Phiên bản nguồn" value={source.version} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, version: event.target.value } : item))} placeholder="Phiên bản / edition" className="h-9 rounded-md border px-3 text-sm" /><input aria-label="Ngày truy cập nguồn" type="date" value={source.accessedAt.slice(0, 10)} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, accessedAt: event.target.value } : item))} className="h-9 rounded-md border px-3 text-sm" /><textarea aria-label="Căn cứ sử dụng nguồn" value={source.useBasis} onChange={event => setSources(current => current.map((item, i) => i === index ? { ...item, useBasis: event.target.value } : item))} placeholder="Căn cứ sử dụng / giấy phép" rows={2} className={textArea('sm:col-span-2')} /><KnowledgeSourceMetadataEditor source={source} onChange={next => setSources(current => current.map((item, i) => i === index ? next : item))} />{state?.sources.some(registered => registered.id === source.id) ? <p className="text-xs text-muted-foreground">Metadata nguồn đã đăng ký có thể cập nhật; provenance không thể xóa.</p> : <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setSources(current => current.filter((_, i) => i !== index))}><Trash2 className="mr-1 size-4" />Xóa nguồn mới</Button>}</article>)}<Button type="button" variant="outline" size="sm" onClick={() => setSources(current => [...current, { id: shortId('source'), title: '', organization: '', url: '', version: '', accessedAt: new Date().toISOString().slice(0, 10), useBasis: '' }])}><Plus className="mr-1 size-4" />Thêm nguồn</Button></div></details>
            <div className="flex flex-wrap gap-2"><Button aria-label="Lưu bản nháp" onClick={saveNode} disabled={pending || !state || !(selected?.id ?? nodeId).trim()}><Save className="mr-2 size-4" />Lưu bản nháp</Button>{selected ? <Button variant="outline" onClick={() => loadDraft()} disabled={pending}>Node mới</Button> : null}{selected && selected.status !== 'ARCHIVED' ? <Button type="button" variant="outline" disabled={pending} onClick={() => { setArchiveReason(''); setArchiveDialogOpen(true); }}>Lưu trữ node</Button> : null}</div>
          </fieldset></CardContent></Card>
          <Card><CardHeader><CardTitle>Quan hệ giữa node</CardTitle></CardHeader><CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1 text-sm font-medium">Node nguồn<select aria-label="Node nguồn" value={relation.sourceId} onChange={event => changeRelationEndpoint('sourceId', event.target.value)} className="h-10 w-full rounded-md border px-3"><option value="">Chọn node</option>{relationSources.map(node => <option key={node.id} value={node.id}>{node.document.title} ({node.id})</option>)}</select></label><label className="block space-y-1 text-sm font-medium">Node đích<select aria-label="Node đích" value={relation.targetId} onChange={event => changeRelationEndpoint('targetId', event.target.value)} className="h-10 w-full rounded-md border px-3"><option value="">Chọn node</option>{relationTargets.map(node => <option key={node.id} value={node.id}>{node.document.title} ({node.id})</option>)}</select></label><label className="block space-y-1 text-sm font-medium">Quan hệ<select aria-label="Quan hệ" value={relation.type} onChange={event => changeRelationType(event.target.value as typeof relation.type)} className="h-10 w-full rounded-md border px-3"><option>Contains</option><option>Requires</option></select></label><label className="block space-y-1 text-sm font-medium">Thứ tự<input type="number" value={relation.order} onChange={event => setRelation({ ...relation, order: Number(event.target.value) })} className="h-10 w-full rounded-md border px-3" /></label></div>
            {selectedUnitBranches.length ? <div className="space-y-2 rounded-md border bg-muted/20 p-3"><p className="text-sm font-medium">Nhánh tri thức chứa Unit đang chọn</p>{selectedUnitBranches.map(branch => <div key={branch.id} className="space-y-1"><p className="text-xs font-semibold text-muted-foreground">{branch.title}</p>{branch.paths.length ? <ul className="space-y-1 text-sm">{branch.paths.map((path, index) => <li key={`${branch.id}:${index}`}>{path}</li>)}</ul> : <p className="text-xs text-muted-foreground">Chưa có nhánh Role, Skill hoặc Module liên kết với Unit này.</p>}</div>)}</div> : null}
            <div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1 text-sm font-medium">Nhóm lựa chọn<input value={relation.alternativeGroup} onChange={event => setRelation({ ...relation, alternativeGroup: event.target.value })} placeholder="runtime-track" disabled={pending || relation.type !== 'Contains'} className="h-10 w-full rounded-md border px-3 disabled:cursor-not-allowed disabled:opacity-60" /></label><label className="block space-y-1 text-sm font-medium">Nhóm điều kiện tiên quyết<input value={relation.prerequisiteGroup} onChange={event => setRelation({ ...relation, prerequisiteGroup: event.target.value })} placeholder="one-database-skill" disabled={pending || relation.type !== 'Requires'} className="h-10 w-full rounded-md border px-3 disabled:cursor-not-allowed disabled:opacity-60" /></label><label className="block space-y-1 text-sm font-medium">Công nghệ áp dụng<input value={relation.technologies} onChange={event => setRelation({ ...relation, technologies: event.target.value })} placeholder="Java, Spring Boot" disabled={pending} className="h-10 w-full rounded-md border px-3 disabled:opacity-60" /></label></div>
            <label className="block space-y-1 text-sm font-medium">Ngữ cảnh<textarea value={relation.context} onChange={event => setRelation({ ...relation, context: event.target.value })} rows={2} disabled={pending} className={textArea('disabled:opacity-60')} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={relation.optional} onChange={event => setRelation({ ...relation, optional: event.target.checked })} disabled={pending || relation.type !== 'Contains'} />Quan hệ tùy chọn</label><Button variant="outline" onClick={saveRelation} disabled={pending || !state || !relation.sourceId || !relation.targetId}>Lưu quan hệ</Button>
            {state.relationships.map(edge => <div key={edge.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"><span>{edge.sourceId} —{edge.type}→ {edge.targetId}{edge.optional ? ' (tùy chọn)' : ''}{edge.alternativeGroup ? ` · lựa chọn: ${edge.alternativeGroup}` : ''}{edge.prerequisiteGroup ? ` · điều kiện: ${edge.prerequisiteGroup}` : ''}</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setRelation({ id: edge.id, sourceId: edge.sourceId, targetId: edge.targetId, type: edge.type, optional: edge.optional, alternativeGroup: edge.alternativeGroup ?? '', prerequisiteGroup: edge.prerequisiteGroup ?? '', technologies: edge.technologies?.join(', ') ?? '', order: edge.order, context: edge.context })}>Sửa</Button><Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => deleteAdminKnowledgeRelationship(edge.id, state.revision), 'Đã xóa quan hệ.')}>Xóa</Button></div></div>)}
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Review và publish</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-muted-foreground">Review cần admin khác với editor. Ghi chú tối thiểu 10 ký tự; publish cần review đúng revision hiện tại.</p><textarea value={reviewNote} onChange={event => setReviewNote(event.target.value)} rows={2} placeholder="Ghi chú review (tối thiểu 10 ký tự)" className={textArea()} /><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={pending || reviewNote.trim().length < 10} onClick={() => run(() => reviewAdminKnowledgeGraph({ expectedGraphRevision: state.revision, decision: 'APPROVED', note: reviewNote }), 'Review được ghi nhận.')}><ShieldCheck className="mr-2 size-4" />Approve review</Button><Button variant="outline" disabled={pending || reviewNote.trim().length < 10} onClick={() => run(() => reviewAdminKnowledgeGraph({ expectedGraphRevision: state.revision, decision: 'REJECTED', note: reviewNote }), 'Đã từ chối revision.')}>Reject</Button><Button disabled={pending} onClick={() => run(() => publishAdminKnowledgeGraph(state.revision), 'Đã publish graph.')}>Publish kiến thức</Button></div>{state.reviewNote ? <p className="text-xs text-muted-foreground">Review gần nhất: {state.reviewNote} · {state.reviewedBy ?? 'Admin'}</p> : null}</CardContent></Card>
        </div>
      </div>
    </>}
    <ConfirmDialog
      isOpen={archiveDialogOpen}
      onClose={() => { setArchiveDialogOpen(false); setArchiveReason(''); }}
      onConfirm={confirmArchive}
      title="Lưu trữ Knowledge Node?"
      message="Node sẽ bị ẩn khỏi bản đồ đang hoạt động. Lý do được lưu trong lịch sử kiểm duyệt."
      confirmLabel="Lưu trữ node"
      loadingLabel="Đang lưu trữ..."
      loading={pending}
      variant="danger"
      confirmationReason={{ value: archiveReason, onChange: setArchiveReason, label: 'Lý do lưu trữ', minLength: 10, maxLength: 2000 }}
    />
  </div>;
}

