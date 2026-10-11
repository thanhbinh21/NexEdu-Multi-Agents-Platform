'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, BookOpen, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { ApiResponse, KnowledgeLearningPathDto, KnowledgeLearningPathExpansion, KnowledgeNodeView } from '@lms/types';
import { archiveKnowledgeLearningPath, createKnowledgeLearningPath, expandKnowledgeLearningPath } from '@/app/actions/knowledge-learning';
import { getPublicKnowledgeGraph } from '@/app/actions/knowledge-foundation';
import { mergeKnowledgeUnitIds, type KnowledgeNodeKind } from '@lms/types';
import { KnowledgeUnitComposer } from './KnowledgeUnitComposer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';

const newKey = () => globalThis.crypto?.randomUUID?.() ?? `knowledge-path-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function KnowledgePathsWorkspace({ initialPaths, graphNodes, initialGraphError = null, initialEntryNodeId = '' }: { initialPaths: ApiResponse<KnowledgeLearningPathDto[]>; graphNodes: KnowledgeNodeView[]; initialGraphError?: string | null; initialEntryNodeId?: string }) {
  const router = useRouter();
  const [paths, setPaths] = useState(initialPaths.success ? initialPaths.data ?? [] : []);
  const [knowledgeNodes, setKnowledgeNodes] = useState(graphNodes);
  const [graphError, setGraphError] = useState(initialGraphError);
  const [graphLoading, setGraphLoading] = useState(false);
  const [entryNodeId, setEntryNodeId] = useState(initialEntryNodeId);
  const [technology, setTechnology] = useState('');
  const [includeOptional, setIncludeOptional] = useState(false);
  const [expansion, setExpansion] = useState<KnowledgeLearningPathExpansion | null>(null);
  const [customUnitIds, setCustomUnitIds] = useState<string[]>([]);
  const [customTechnology, setCustomTechnology] = useState('');
  const [customIncludeOptional, setCustomIncludeOptional] = useState(false);
  const [title, setTitle] = useState('Lộ trình kiến thức của tôi');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(initialPaths.success ? null : { type: 'error', text: initialPaths.message });
  const [pending, startTransition] = useTransition();
  const availableNodes = knowledgeNodes.filter(node => node.status === 'PUBLISHED');
  const entries = availableNodes;
  const compositionEntries = availableNodes.filter(node => node.kind === 'MODULE' || node.kind === 'UNIT')
    .map(node => ({ id: node.id, title: node.title, kind: node.kind as Extract<KnowledgeNodeKind, 'MODULE' | 'UNIT'> }));
  const currentGraphRevision = knowledgeNodes[0]?.graphRevision;
  const graphReady = !graphError && Boolean(currentGraphRevision) && availableNodes.length > 0;
  const tracks = [...new Set([...availableNodes.flatMap(node => node.technologies), 'Java', 'Go', 'Python', 'TypeScript/Node.js', 'C#/.NET', 'TypeScript', 'Node.js', 'C#', 'Spring Boot', 'NestJS', 'ASP.NET Core'])].sort();
  const activePaths = paths.filter(path => path.status === 'ACTIVE');
  const archivedPaths = paths.filter(path => path.status === 'ARCHIVED');
  const hasUnresolvedRequiredChoice = Boolean(expansion?.choices.some(choice => choice.required && !choice.selectedNodeId));

  async function reloadGraph() {
    setGraphLoading(true);
    try {
      const result = await getPublicKnowledgeGraph();
      if (!result.success || !result.data) {
        setGraphError(result.message || 'Danh mục kiến thức hiện không khả dụng.');
        return;
      }
      setKnowledgeNodes(result.data.nodes);
      setGraphError(null);
    } catch {
      setGraphError('Danh mục kiến thức hiện không khả dụng. Hãy thử tải lại.');
    } finally {
      setGraphLoading(false);
    }
  }

  async function previewExpansion(nextChoices?: Record<string, string>) {
    if (!graphReady) { setMessage({ type: 'error', text: 'Knowledge Graph chưa sẵn sàng. Hãy tải lại trước khi tạo lộ trình.' }); return; }
    if (!entryNodeId) { setMessage({ type: 'error', text: 'Chọn Role, Skill, Module hoặc Unit trước.' }); return; }
    const result = await expandKnowledgeLearningPath({ graphRevision: currentGraphRevision, entryNodeId, technology: technology || null, includeOptional, selectedChoices: nextChoices ?? expansion?.selectedChoices ?? {} });
    if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); setExpansion(null); return; }
    setExpansion(result.data); setMessage(null);
  }

  function addCustomUnits(unitIds: string[]) {
    setCustomUnitIds(current => mergeKnowledgeUnitIds(current, unitIds));
  }
  function moveCustomUnit(index: number, delta: number) {
    setCustomUnitIds(current => { const destination = index + delta; if (destination < 0 || destination >= current.length) return current; const next = [...current]; [next[index], next[destination]] = [next[destination], next[index]]; return next; });
  }

  function createFromEntry() {
    if (!expansion || hasUnresolvedRequiredChoice || !title.trim()) return;
    if (expansion.graphRevision !== currentGraphRevision) { setExpansion(null); setMessage({ type: 'error', text: 'Knowledge Graph đã đổi từ lúc xem trước. Hãy xem trước lại trước khi tạo lộ trình.' }); return; }
    startTransition(async () => {
      const latest = await expandKnowledgeLearningPath({ graphRevision: expansion.graphRevision, entryNodeId, technology: technology || null, includeOptional, selectedChoices: expansion.selectedChoices });
      if (!latest.success || !latest.data) { setMessage({ type: 'error', text: latest.message }); return; }
      if (latest.data.choices.some(choice => choice.required && !choice.selectedNodeId)) {
        setExpansion(latest.data); setMessage({ type: 'error', text: 'Chọn một phương án thay thế cho từng lựa chọn bắt buộc trước khi tiếp tục.' }); return;
      }
      const result = await createKnowledgeLearningPath({ idempotencyKey: newKey(), title: title.trim(), graphRevision: latest.data.graphRevision, entryNodeId, technology: technology || null, includeOptional, selectedChoices: latest.data.selectedChoices });
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      router.push(`/dashboard/knowledge-paths/${encodeURIComponent(result.data.id)}`);
    });
  }
  function createCustom() {
    if (!graphReady) { setMessage({ type: 'error', text: 'Knowledge Graph chưa sẵn sàng. Hãy tải lại trước khi tạo lộ trình.' }); return; }
    if (!title.trim() || customUnitIds.length === 0) { setMessage({ type: 'error', text: 'Thêm ít nhất một Unit và đặt tên lộ trình.' }); return; }
    startTransition(async () => {
      const result = await createKnowledgeLearningPath({ idempotencyKey: newKey(), title: title.trim(), graphRevision: currentGraphRevision!, technology: customTechnology.trim() || null, includeOptional: customIncludeOptional, orderedUnitIds: customUnitIds });
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      router.push(`/dashboard/knowledge-paths/${encodeURIComponent(result.data.id)}`);
    });
  }
  function archive(path: KnowledgeLearningPathDto) {
    startTransition(async () => {
      const result = await archiveKnowledgeLearningPath(path.id, path.revision);
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      setPaths(current => current.map(item => item.id === path.id ? result.data! : item));
      setMessage({ type: 'success', text: 'Đã lưu trữ lộ trình. Lịch sử học tập vẫn được giữ nguyên.' });
    });
  }

  return <div className="space-y-6">
    <PageHeader title="Lộ trình kiến thức của tôi" description="Bắt đầu từ một năng lực hoặc tự chọn các Unit. Lộ trình chỉ tổ chức thứ tự học, không xác nhận mastery." />
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    {graphError ? <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><p className="min-w-0 flex-1">Không tải được Knowledge Graph: {graphError}</p><Button type="button" variant="outline" onClick={() => void reloadGraph()} disabled={graphLoading}>{graphLoading ? 'Đang tải…' : 'Tải lại Knowledge Graph'}</Button></div> : null}
    {!graphError && availableNodes.length === 0 ? <p role="status" className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Knowledge Graph hiện chưa có Node đã xuất bản để tạo lộ trình.</p> : null}
    <Card><CardHeader><CardTitle>Tạo lộ trình</CardTitle></CardHeader><CardContent className="space-y-4">
      <label className="block space-y-1.5 text-sm font-medium"><span>Tên lộ trình</span><input aria-label="Tên lộ trình" value={title} maxLength={160} onChange={event => setTitle(event.target.value)} className="h-10 w-full rounded-md border px-3" disabled={pending} /></label>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-lg border p-4" aria-labelledby="entry-path-title"><div><h3 id="entry-path-title" className="font-semibold">Bắt đầu từ Knowledge Graph</h3><p className="text-xs text-muted-foreground">Chọn Role, Skill, Module hoặc Unit. Prerequisite còn thiếu được thông báo và không tự thêm.</p></div>
          <label className="block space-y-1 text-sm font-medium"><span>Điểm bắt đầu</span><select aria-label="Điểm bắt đầu" value={entryNodeId} onChange={event => { setEntryNodeId(event.target.value); setTechnology(''); setExpansion(null); }} disabled={pending || !graphReady} className="h-10 w-full rounded-md border px-3"><option value="">Chọn một Node</option>{entries.map(node => <option key={node.id} value={node.id}>{node.kind} · {node.title}</option>)}</select></label>
          <label className="block space-y-1 text-sm font-medium"><span>Technology track (tùy chọn)</span><input aria-label="Technology track (tùy chọn)" list="knowledge-track-options" value={technology} onChange={event => { setTechnology(event.target.value); setExpansion(null); }} disabled={pending || !graphReady} placeholder="Ví dụ: Java/Spring Boot" className="h-10 w-full rounded-md border px-3" /><datalist id="knowledge-track-options">{tracks.map(track => <option key={track} value={track} />)}</datalist></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeOptional} onChange={event => { setIncludeOptional(event.target.checked); setExpansion(null); }} disabled={pending || !graphReady} /> Bao gồm các Unit tùy chọn</label>
          {expansion ? <div className="space-y-3 rounded-md bg-muted/30 p-3"><div className="flex items-center justify-between gap-2"><h4 className="font-semibold">Thứ tự dự kiến ({expansion.units.length} Unit)</h4><span className="text-xs text-muted-foreground">Graph r{expansion.graphRevision}</span></div><ol className="list-decimal space-y-1 pl-5 text-sm">{expansion.units.map((unit, index) => <li key={unit.nodeId}><span className="font-medium">{unit.title}</span>{unit.contexts.length ? <span className="block text-xs text-muted-foreground">{unit.contexts.join(' · ')}</span> : null}<span className="sr-only"> Vị trí {index + 1}</span></li>)}</ol>
            {expansion.missingPrerequisites.length ? <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm"><p className="font-semibold">Kiến thức cần có trước (không tự thêm)</p><ul className="mt-1 list-disc pl-5">{expansion.missingPrerequisites.map(item => <li key={item.nodeId}>{item.title}</li>)}</ul></div> : null}
            {expansion.choices.map(choice => <label key={`${choice.parentId}:${choice.group}`} className="block space-y-1 text-sm font-medium"><span>{choice.required ? 'Lựa chọn bắt buộc' : 'Lựa chọn tùy chọn'}</span><select aria-label={`${choice.required ? 'Lựa chọn bắt buộc' : 'Lựa chọn tùy chọn'} ${choice.group}`} value={choice.selectedNodeId ?? ''} disabled={pending} onChange={event => { const selectedChoices = { ...expansion.selectedChoices, [`${choice.parentId}:${choice.group}`]: event.target.value }; setExpansion(null); void previewExpansion(selectedChoices); }} className="h-10 w-full rounded-md border px-3"><option value="">Chưa chọn</option>{choice.options.map(option => <option key={option.nodeId} value={option.nodeId}>{option.title}{option.technologies.length ? ` · ${option.technologies.join(', ')}` : ''}</option>)}</select>{choice.required && !choice.selectedNodeId ? <span className="block text-xs font-normal text-amber-800">Chọn một phương án trước khi tạo lộ trình.</span> : null}</label>)}
          </div> : null}
          <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => void previewExpansion()} disabled={pending || !graphReady || !entryNodeId}>Xem trước</Button><Button type="button" onClick={createFromEntry} disabled={pending || !graphReady || !expansion?.units.length || hasUnresolvedRequiredChoice}>Tạo từ điểm bắt đầu</Button></div>
        </section>
        <section className="space-y-3 rounded-lg border p-4" aria-labelledby="custom-path-title"><div><h3 id="custom-path-title" className="font-semibold">Tự chọn lộ trình</h3><p className="text-xs text-muted-foreground">Không cần Role. Thêm Module hoặc Unit, rồi sắp xếp theo mục tiêu của bạn.</p></div>
          <label className="block space-y-1 text-sm font-medium"><span>Technology track cho Module (tùy chọn)</span><input aria-label="Technology track cho Module" list="knowledge-track-options" value={customTechnology} onChange={event => setCustomTechnology(event.target.value)} disabled={pending || !graphReady} placeholder="Ví dụ: Java/Spring Boot" className="h-10 w-full rounded-md border px-3" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={customIncludeOptional} onChange={event => setCustomIncludeOptional(event.target.checked)} disabled={pending || !graphReady} />Bao gồm các Unit tùy chọn trong Module</label>
          <KnowledgeUnitComposer entries={compositionEntries} graphRevision={currentGraphRevision ?? 0} technology={customTechnology.trim() || null} includeOptional={customIncludeOptional} currentUnitIds={customUnitIds} onAdd={addCustomUnits} disabled={pending || !graphReady} />
          {customUnitIds.length ? <ol className="space-y-2">{customUnitIds.map((id, index) => { const unit = availableNodes.find(node => node.id === id); return <li key={id} className="flex items-center gap-2 rounded-md border p-2 text-sm"><span className="w-7 shrink-0 text-center text-xs text-muted-foreground">{index + 1}</span><span className="min-w-0 flex-1 font-medium">{unit?.title ?? id}</span><Button type="button" size="icon-sm" variant="ghost" aria-label={`Đưa ${unit?.title ?? id} lên`} disabled={pending || index === 0} onClick={() => moveCustomUnit(index, -1)}><ArrowUp /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Đưa ${unit?.title ?? id} xuống`} disabled={pending || index === customUnitIds.length - 1} onClick={() => moveCustomUnit(index, 1)}><ArrowDown /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Bỏ ${unit?.title ?? id}`} disabled={pending} onClick={() => setCustomUnitIds(current => current.filter((_, i) => i !== index))}><Trash2 /></Button></li>; })}</ol> : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Chưa chọn Unit.</p>}
          <Button type="button" onClick={createCustom} disabled={pending || !graphReady || !customUnitIds.length}><Save />Tạo lộ trình tùy chỉnh</Button>
        </section>
      </div>
    </CardContent></Card>
    <section className="space-y-3"><h2 className="text-lg font-bold">Đang học ({activePaths.length})</h2>{activePaths.length ? activePaths.map(path => <PathRow key={path.id} path={path} onArchive={() => archive(path)} disabled={pending} />) : <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Chưa có lộ trình đang học.</div>}</section>
    {archivedPaths.length ? <details><summary className="cursor-pointer font-semibold">Lộ trình đã lưu trữ ({archivedPaths.length})</summary><div className="mt-3 space-y-3">{archivedPaths.map(path => <PathRow key={path.id} path={path} />)}</div></details> : null}
  </div>;
}

function PathRow({ path, onArchive, disabled }: { path: KnowledgeLearningPathDto; onArchive?: () => void; disabled?: boolean }) {
  return <Card><CardContent className="flex flex-wrap items-center gap-3 p-4"><BookOpen className="size-5 text-primary" /><div className="min-w-0 flex-1"><h3 className="font-semibold">{path.title}</h3><p className="text-xs text-muted-foreground">{path.items.length} Unit · {path.technology ?? 'không giới hạn track'} · bản {path.revision}</p></div><Button asChild variant="outline"><a href={`/dashboard/knowledge-paths/${encodeURIComponent(path.id)}`}>{path.status === 'ACTIVE' ? 'Tiếp tục' : 'Mở lịch sử'}</a></Button>{onArchive ? <Button type="button" variant="ghost" onClick={onArchive} disabled={disabled}><RotateCcw />Lưu trữ</Button> : null}</CardContent></Card>;
}
