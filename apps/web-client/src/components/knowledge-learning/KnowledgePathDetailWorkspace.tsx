'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpenCheck, RotateCw, Save, Trash2 } from 'lucide-react';
import type { KnowledgeLearningPathDto, KnowledgeLearningPathExpansion, KnowledgeLearningPathItem, KnowledgeReviewAttemptDto } from '@lms/types';
import { mergeKnowledgeUnitIds } from '@lms/types';
import { expandKnowledgeLearningPath, getKnowledgeLearningPath, getKnowledgePathReviewHistory, updateKnowledgeLearningPath } from '@/app/actions/knowledge/knowledge-learning';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';
import { KnowledgeReferences } from '@/components/knowledge/KnowledgeReferences';
import { KnowledgeUnitComposer } from './KnowledgeUnitComposer';
import { Select } from '@/components/ui/select';

const TRACKS = ['Java/Spring Boot', 'Go', 'Python', 'TypeScript/Node.js', 'C#/.NET', 'Spring Boot', 'NestJS', 'ASP.NET Core'];
type ActivitySnapshot = { key: string; loading: boolean; error: string | null; attempts: KnowledgeReviewAttemptDto[] };

export function KnowledgePathDetailWorkspace({ initialPath, activeUnitId }: { initialPath: KnowledgeLearningPathDto; activeUnitId?: string }) {
  const router = useRouter();
  const [path, setPath] = useState(initialPath);
  const [selectedUnitId, setSelectedUnitId] = useState(activeUnitId ?? initialPath.resumeUnitNodeId ?? initialPath.items[0]?.nodeId ?? '');
  const [title, setTitle] = useState(initialPath.title);
  const [technology, setTechnology] = useState(initialPath.technology ?? '');
  const [includeOptional, setIncludeOptional] = useState(initialPath.includeOptional);
  const [selectedChoices, setSelectedChoices] = useState(initialPath.selectedChoices);
  const [orderedIds, setOrderedIds] = useState(initialPath.items.map(item => item.nodeId));
  const [expansion, setExpansion] = useState<KnowledgeLearningPathExpansion | null>(null);
  const [activitySnapshot, setActivitySnapshot] = useState<ActivitySnapshot>({ key: '', loading: true, error: null, attempts: [] });
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saveConfirmationOpen, setSaveConfirmationOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const itemsById = new Map(path.items.map(item => [item.nodeId, item]));
  const availableUnits = path.availableUnits ?? [];
  const availableModules = path.availableModules ?? [];
  const availableById = new Map(availableUnits.map(item => [item.id, item]));
  const compositionEntries = [
    ...availableModules.map(item => ({ id: item.id, title: item.title, kind: 'MODULE' as const })),
    ...availableUnits.map(item => ({ id: item.id, title: item.title, kind: 'UNIT' as const })),
  ];
  const orderedItems: KnowledgeLearningPathItem[] = orderedIds.flatMap(id => {
    const pinned = itemsById.get(id);
    if (pinned) return [pinned];
    const current = availableById.get(id);
    return current ? [{ nodeId: current.id, title: current.title, graphRevision: current.graphRevision, order: orderedIds.indexOf(id), contexts: [] }] : [];
  });
  const activeItem = itemsById.get(selectedUnitId) ?? orderedItems[0];
  const hasUnresolvedRequiredChoice = Boolean(expansion?.choices.some(choice => choice.required && !choice.selectedNodeId));
  const isDirty = title.trim() !== path.title || orderedIds.join('\u0000') !== path.items.map(item => item.nodeId).join('\u0000') || (!path.entryNodeId && (technology.trim() !== (path.technology ?? '') || includeOptional !== path.includeOptional));
  const trackSelectionChanged = technology.trim() !== (path.technology ?? '') || includeOptional !== path.includeOptional || JSON.stringify(selectedChoices) !== JSON.stringify(path.selectedChoices);

  const activityKey = `${path.id}:${path.revision}:${path.graphRevision}`;
  useEffect(() => {
    let active = true;
    void getKnowledgePathReviewHistory(path.id).then(result => {
      if (!active) return;
      if (!result.success || !result.data) {
        setActivitySnapshot({ key: activityKey, loading: false, error: result.message || 'Chưa tải được lịch sử tự kiểm tra.', attempts: [] });
        return;
      }
      setActivitySnapshot({ key: activityKey, loading: false, error: null, attempts: result.data });
    }).catch(() => {
      if (active) setActivitySnapshot({ key: activityKey, loading: false, error: 'Chưa tải được lịch sử tự kiểm tra. Hãy thử tải lại trang.', attempts: [] });
    });
    return () => { active = false; };
  }, [activityKey, path.id]);

  const activityLoading = activitySnapshot.key !== activityKey || activitySnapshot.loading;
  const activityError = activitySnapshot.key === activityKey ? activitySnapshot.error : null;

  const activityAttempts = useMemo(() => {
    const pathUnitIds = new Set(path.items.map(item => item.nodeId));
    const unique = new Map<string, KnowledgeReviewAttemptDto>();
    const activity = activitySnapshot.key === activityKey ? activitySnapshot.attempts : [];
    for (const attempt of activity) {
      const belongsToPath = attempt.pathId === path.id;
      const sharedCurrentUnit = attempt.graphRevision === path.graphRevision && pathUnitIds.has(attempt.unitNodeId);
      if (belongsToPath || sharedCurrentUnit) unique.set(attempt.id, attempt);
    }
    return [...unique.values()].sort((a, b) => Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt));
  }, [activityKey, activitySnapshot, path.graphRevision, path.id, path.items]);
  const activityUnitCount = new Set(activityAttempts.map(attempt => attempt.unitNodeId)).size;
  const latestActivityAt = activityAttempts[0]?.attemptedAt;

  function move(index: number, delta: number) {
    setOrderedIds(current => { const target = index + delta; if (target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next; });
  }
  function remove(id: string) { setOrderedIds(current => current.filter(item => item !== id)); }
  function removeUnits(unitIds: string[]) { const removed = new Set(unitIds); setOrderedIds(current => current.filter(id => !removed.has(id))); }
  function addUnits(unitIds: string[]) { setOrderedIds(current => mergeKnowledgeUnitIds(current, unitIds)); }

  function reloadLatest() {
    startTransition(async () => {
      const result = await getKnowledgeLearningPath(path.id);
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      setPath(result.data); setTitle(result.data.title); setTechnology(result.data.technology ?? ''); setIncludeOptional(result.data.includeOptional); setSelectedChoices(result.data.selectedChoices); setOrderedIds(result.data.items.map(item => item.nodeId)); setSelectedUnitId(result.data.resumeUnitNodeId ?? result.data.items[0]?.nodeId ?? ''); setExpansion(null);
      setMessage({ type: 'success', text: 'Đã tải revision hiện tại. Rà soát thay đổi trước khi lưu.' });
    });
  }
  function save() {
    if (!title.trim() || orderedIds.length === 0) { setMessage({ type: 'error', text: 'Lộ trình cần tên và ít nhất một Unit.' }); return; }
    setSaveConfirmationOpen(true);
  }
  function confirmSave() {
    setSaveConfirmationOpen(false);
    const resumeUnitNodeId = orderedIds.includes(selectedUnitId) ? selectedUnitId : orderedIds[0]!;
    setMessage(null);
    startTransition(async () => {
      const result = await updateKnowledgeLearningPath(path.id, { expectedRevision: path.revision, title: title.trim(), ...(!path.entryNodeId ? { technology: technology.trim() || null, includeOptional } : {}), orderedUnitIds: orderedIds, resumeUnitNodeId });
      if (!result.success || !result.data) {
        const text = result.code === 401 ? 'Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi thử tiếp.'
          : result.code === 403 ? 'Bạn không có quyền chỉnh sửa lộ trình này.'
            : result.code === 404 ? 'Không tìm thấy lộ trình. Tải lại để kiểm tra trạng thái.'
              : result.code === 409 ? 'Lộ trình đã thay đổi ở nơi khác. Tải revision mới nhất rồi rà soát trước khi lưu lại.'
                : 'Chưa lưu được lộ trình. Các thay đổi trên màn hình vẫn được giữ; hãy thử lại.';
        setMessage({ type: 'error', text });
        return;
      }
      setPath(result.data); setTitle(result.data.title); setTechnology(result.data.technology ?? ''); setIncludeOptional(result.data.includeOptional); setSelectedChoices(result.data.selectedChoices); setOrderedIds(result.data.items.map(item => item.nodeId)); setSelectedUnitId(result.data.resumeUnitNodeId ?? result.data.items[0]?.nodeId ?? ''); setExpansion(null);
      setMessage({ type: 'success', text: 'Đã lưu lộ trình. Nội dung và lịch sử ôn tập theo revision đã lưu.' });
    });
  }
  function selectUnit(nodeId: string) {
    setSelectedUnitId(nodeId);
    setMessage(null);
    const url = `/dashboard/knowledge-paths/${encodeURIComponent(path.id)}?unit=${encodeURIComponent(nodeId)}`;
    if (path.status === 'ARCHIVED') { router.replace(url, { scroll: false }); return; }
    if (nodeId === path.resumeUnitNodeId) { router.replace(url, { scroll: false }); return; }
    startTransition(async () => {
      const result = await updateKnowledgeLearningPath(path.id, { expectedRevision: path.revision, resumeUnitNodeId: nodeId });
      if (!result.success || !result.data) { setMessage({ type: 'error', text: `${result.message} Tải revision mới rồi thử lại.` }); return; }
      setPath(result.data); router.replace(url, { scroll: false });
    });
  }
  function previewRebuild(choices = selectedChoices) {
    if (!path.entryNodeId) { setMessage({ type: 'error', text: 'Lộ trình tùy chỉnh không có điểm bắt đầu để tính lại.' }); return; }
    setMessage(null);
    startTransition(async () => {
      const result = await expandKnowledgeLearningPath({ entryNodeId: path.entryNodeId!, technology: technology.trim() || null, includeOptional, selectedChoices: choices });
      if (!result.success || !result.data) { setExpansion(null); setMessage({ type: 'error', text: result.message }); return; }
      setSelectedChoices(result.data.selectedChoices);
      setExpansion(result.data);
    });
  }
  function rebuild() { previewRebuild(selectedChoices); }
  function applyRebuild() {
    if (!expansion?.units.length || hasUnresolvedRequiredChoice || expansion.technology !== (technology.trim() || null) || expansion.includeOptional !== includeOptional) return;
    const nextUnitIds = expansion.units.map(item => item.nodeId);
    const resumeUnitNodeId = path.resumeUnitNodeId && nextUnitIds.includes(path.resumeUnitNodeId)
      ? path.resumeUnitNodeId
      : nextUnitIds[0]!;
    setMessage(null);
    startTransition(async () => {
      const result = await updateKnowledgeLearningPath(path.id, { expectedRevision: path.revision, expectedGraphRevision: expansion.graphRevision, technology: expansion.technology, includeOptional: expansion.includeOptional, selectedChoices: expansion.selectedChoices, rebuildFromEntry: true, resumeUnitNodeId });
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      setPath(result.data); setTitle(result.data.title); setTechnology(result.data.technology ?? ''); setIncludeOptional(result.data.includeOptional); setSelectedChoices(result.data.selectedChoices); setOrderedIds(result.data.items.map(item => item.nodeId)); setSelectedUnitId(result.data.resumeUnitNodeId ?? result.data.items[0]?.nodeId ?? ''); setExpansion(null);
      setMessage({ type: 'success', text: 'Đã cập nhật các Unit theo Role/Skill và technology track đã chọn.' });
    });
  }

  const savedUnitIds = new Set(path.items.map(item => item.nodeId));
  const rebuiltUnitIds = expansion?.units.map(item => item.nodeId) ?? [];
  const retainedUnits = expansion?.units.filter(item => savedUnitIds.has(item.nodeId)) ?? [];
  const addedUnits = expansion?.units.filter(item => !savedUnitIds.has(item.nodeId)) ?? [];
  const removedUnits = path.items.filter(item => !rebuiltUnitIds.includes(item.nodeId));
  const expansionMatchesSettings = Boolean(expansion
    && expansion.technology === (technology.trim() || null)
    && expansion.includeOptional === includeOptional);

  return <div className="space-y-6">
    <Link href="/dashboard/knowledge-paths" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Lộ trình của tôi</Link>
    <PageHeader title={path.title} description={`${path.items.length} Unit · ${path.technology ?? 'không giới hạn technology track'} · Revision ${path.revision} · Graph r${path.graphRevision}`} actions={path.status === 'ACTIVE' ? <Button asChild variant="outline"><a href={`/dashboard/knowledge-paths/${encodeURIComponent(path.id)}/review${activeItem ? `?unit=${encodeURIComponent(activeItem.nodeId)}` : ''}`}><BookOpenCheck />Ôn tập và xem lịch sử</a></Button> : undefined} />
    {path.status === 'ARCHIVED' ? <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Lộ trình đã lưu trữ. Nội dung và lịch sử xem ở chế độ chỉ đọc.</p> : null}
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    <Card><CardHeader><CardTitle>Lịch sử tự kiểm tra</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
      {activityLoading ? <p role="status" className="text-muted-foreground">Đang tải các lượt đã lưu…</p> : null}
      {activityError ? <p role="alert" className="text-destructive">{activityError}</p> : null}
      {!activityLoading && !activityError ? <><p>{activityAttempts.length} lượt trong tối đa 100 lượt gần nhất · {activityUnitCount} Unit có câu trả lời hoặc ghi chú{latestActivityAt ? ` · gần nhất ${new Date(latestActivityAt).toLocaleString('vi-VN')}` : ''}.</p><p className="text-xs text-muted-foreground">Chỉ tính các lượt tự kiểm tra và ghi chú đã lưu. Lộ trình không theo dõi việc đọc, hoàn thành hay mastery.</p></> : null}
    </CardContent></Card>
    {path.missingPrerequisites.length ? <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm"><p className="font-semibold">Một số Unit có prerequisite cần học trước</p><p className="mt-1 text-xs text-muted-foreground">Thông báo dựa trên quan hệ trong Knowledge Graph; NexEdu chưa biết người học đã nắm kiến thức này hay chưa.</p><ul className="mt-2 list-disc pl-5">{path.missingPrerequisites.map(item => <li key={item.nodeId}>{item.title} — liên quan đến {item.requiredByUnitIds.map(id => itemsById.get(id)?.title ?? id).join(', ')}</li>)}</ul></div> : null}
    <div className="grid gap-6 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]"><div className="space-y-4">
      <Card><CardHeader><CardTitle>Chỉnh lộ trình cá nhân</CardTitle></CardHeader><CardContent className="space-y-3"><label className="block space-y-1 text-sm font-medium"><span>Tên</span><input aria-label="Tên lộ trình" value={title} onChange={event => setTitle(event.target.value)} disabled={pending || path.status === 'ARCHIVED'} maxLength={200} className="h-10 w-full rounded-md border px-3" /></label>
        <label className="block space-y-1 text-sm font-medium"><span>Technology track</span><input aria-label="Technology track" list={`track-options-${path.id}`} value={technology} onChange={event => { setTechnology(event.target.value); if (event.target.value.trim() !== (path.technology ?? '')) setSelectedChoices({}); setExpansion(null); }} disabled={pending || path.status === 'ARCHIVED'} placeholder="Ví dụ: Java/Spring Boot" className="h-10 w-full rounded-md border px-3" /><datalist id={`track-options-${path.id}`}>{TRACKS.map(track => <option key={track} value={track} />)}</datalist></label>
        {path.entryNodeId ? <><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeOptional} onChange={event => { setIncludeOptional(event.target.checked); setExpansion(null); }} disabled={pending || path.status === 'ARCHIVED'} />Bao gồm Unit tùy chọn</label><Button type="button" variant="outline" onClick={rebuild} disabled={pending || path.status === 'ARCHIVED' || !trackSelectionChanged}><RotateCw />Xem trước track mới</Button><p className="text-xs text-muted-foreground">Thay đổi track hoặc Unit tùy chọn chưa được lưu. Xem trước để so sánh danh sách trước khi áp dụng.</p></> : <p className="text-xs text-muted-foreground">Lộ trình tự chọn không có Role/Skill. Track là metadata và không thay đổi các Unit đã chọn.</p>}
        {expansion ? <div className="space-y-3 rounded-md bg-muted/40 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">Bản xem trước · {expansion.units.length} Unit</p><span className="text-xs text-muted-foreground">Graph r{expansion.graphRevision} · hiện tại r{path.graphRevision}</span></div>
          {expansion.graphRevision !== path.graphRevision ? <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">Áp dụng sẽ chuyển lộ trình từ graph r{path.graphRevision} sang r{expansion.graphRevision}.</p> : null}
          {!expansionMatchesSettings ? <p role="status" className="text-sm text-amber-800">Track hoặc lựa chọn đã đổi. Hãy xem trước lại trước khi áp dụng.</p> : null}
          <p className="text-xs text-muted-foreground">Giữ {retainedUnits.length} · thêm {addedUnits.length} · bỏ {removedUnits.length} Unit.</p>
          <ol className="list-decimal space-y-1 pl-5 text-xs">{expansion.units.map(item => <li key={item.nodeId}>{item.title}{savedUnitIds.has(item.nodeId) ? <span className="text-muted-foreground"> · giữ lại</span> : <span className="text-primary"> · thêm</span>}</li>)}</ol>
          {removedUnits.length ? <div className="text-xs"><p className="font-semibold">Sẽ bỏ</p><ul className="list-disc pl-5">{removedUnits.map(item => <li key={item.nodeId}>{item.title}</li>)}</ul></div> : null}
          {expansion.missingPrerequisites.map(item => <p key={item.nodeId} className="text-xs text-amber-800">Cần học trước: {item.title} (không tự thêm)</p>)}
          {expansion.choices.map(choice => <label key={`${choice.parentId}:${choice.group}`} className="block space-y-1 text-xs"><span>{choice.required ? 'Lựa chọn bắt buộc' : 'Lựa chọn tùy chọn'}</span><Select aria-label={`${choice.required ? 'Lựa chọn bắt buộc' : 'Lựa chọn tùy chọn'} ${choice.group}`} value={choice.selectedNodeId ?? ''} disabled={pending || path.status === 'ARCHIVED'} onChange={event => { const choices = { ...expansion.selectedChoices, [`${choice.parentId}:${choice.group}`]: event.target.value }; setSelectedChoices(choices); void previewRebuild(choices); }} className="h-9 w-full rounded-md border px-2"><option value="">Chưa chọn</option>{choice.options.map(option => <option key={option.nodeId} value={option.nodeId}>{option.title}</option>)}</Select>{choice.required && !choice.selectedNodeId ? <span className="block text-amber-800">Chọn một phương án trước khi áp dụng.</span> : null}</label>)}
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs">Dựng lại sẽ đặt lại các Unit được thêm thủ công và thứ tự đã sắp xếp. NexEdu giữ Unit đang tiếp tục nếu Unit đó vẫn còn trong danh sách mới.</p>
          <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={rebuild} disabled={pending || path.status === 'ARCHIVED'}>Cập nhật bản xem trước</Button><Button type="button" size="sm" onClick={applyRebuild} disabled={pending || path.status === 'ARCHIVED' || !expansionMatchesSettings || hasUnresolvedRequiredChoice || !expansion.units.length}>Áp dụng thứ tự mới</Button></div>
        </div> : null}
        <KnowledgeUnitComposer entries={compositionEntries} graphRevision={path.graphRevision} technology={path.technology} includeOptional={path.includeOptional} currentUnitIds={orderedIds} onAdd={addUnits} onRemove={removeUnits} disabled={pending || path.status === 'ARCHIVED'} />
        <ol className="space-y-2">{orderedItems.map((item, index) => <li key={item.nodeId} className={`flex items-center gap-2 rounded-md border p-2 text-sm ${activeItem?.nodeId === item.nodeId ? 'border-primary/40 bg-primary/5' : ''}`}><span className="w-6 text-center text-xs text-muted-foreground">{index + 1}</span><Link href={`/dashboard/knowledge-paths/${encodeURIComponent(path.id)}?unit=${encodeURIComponent(item.nodeId)}`} className="min-w-0 flex-1 text-left font-medium hover:text-primary" aria-current={selectedUnitId === item.nodeId ? 'page' : undefined} onClick={event => { event.preventDefault(); startTransition(async () => { await selectUnit(item.nodeId); }); }}>{item.title}</Link><Button type="button" size="icon-sm" variant="ghost" aria-label={`Đưa ${item.title} lên`} disabled={pending || path.status === 'ARCHIVED' || index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Đưa ${item.title} xuống`} disabled={pending || path.status === 'ARCHIVED' || index === orderedItems.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Bỏ ${item.title}`} disabled={pending || path.status === 'ARCHIVED' || orderedItems.length <= 1} onClick={() => remove(item.nodeId)}><Trash2 /></Button></li>)}</ol>
        <div className="flex flex-wrap gap-2"><Button type="button" onClick={save} disabled={pending || path.status === 'ARCHIVED' || !isDirty}><Save />Lưu thay đổi</Button>{message?.type === 'error' ? <Button type="button" variant="outline" onClick={reloadLatest} disabled={pending}><RotateCw />Tải revision mới</Button> : null}</div><p className="text-xs text-muted-foreground">Thứ tự Unit là kế hoạch cá nhân. Lưu không thay đổi course enrollment, assessment, entitlement hoặc lịch sử học.</p>
      </CardContent></Card>
    </div><section className="space-y-4" aria-labelledby="unit-study-title">
      {activeItem ? <><div id="unit-study-title" className="scroll-mt-4"><h2 className="text-xl font-bold">{activeItem.title}</h2><p className="text-xs text-muted-foreground">Unit · graph revision {activeItem.graphRevision} · {activeItem.contexts.join(' · ')}</p></div>
        {path.missingPrerequisites.filter(item => item.requiredByUnitIds.includes(activeItem.nodeId)).map(item => <div key={item.nodeId} className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">Prerequisite liên quan: <strong>{item.title}</strong>. Đây là gợi ý từ graph, không phải đánh giá kiến thức cá nhân.</div>)}
        {activeItem.content ? <><section className="rounded-lg border bg-white/70 p-4"><h3 className="font-semibold">Mục tiêu và phạm vi</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{activeItem.content.scope}</p><div className="mt-3 grid gap-4 sm:grid-cols-2"><div><h4 className="text-sm font-semibold">Trong phạm vi</h4><ul className="mt-1 list-disc pl-5 text-sm">{activeItem.content.inScope.map((item, index) => <li key={index}>{item}</li>)}</ul></div><div><h4 className="text-sm font-semibold">Ngoài phạm vi</h4><ul className="mt-1 list-disc pl-5 text-sm">{activeItem.content.outOfScope.map((item, index) => <li key={index}>{item}</li>)}</ul></div></div></section>
          {activeItem.content.coreIdeas.map((idea, index) => <article key={idea.id} className="rounded-lg border bg-white/70 p-4"><h3 className="font-semibold">{index + 1}. {idea.title}</h3><p className="mt-2 text-sm leading-relaxed">{idea.explanation}</p>{idea.examples.map((example, exampleIndex) => <div key={`${idea.id}-${exampleIndex}`} className="mt-3 rounded-md bg-muted/40 p-3"><h4 className="text-sm font-semibold">Ví dụ: {example.title}</h4><p className="mt-1 text-sm">{example.explanation}</p>{example.code ? <pre className="mt-2 overflow-x-auto rounded bg-slate-950 p-3 text-xs text-white"><code>{example.code}</code></pre> : null}{example.expectedResult ? <p className="mt-2 text-xs text-muted-foreground">Kết quả: {example.expectedResult}</p> : null}</div>)}</article>)}
          <KnowledgeReferences sources={activeItem.sources ?? []} references={activeItem.content.learningReferences} headingLevel={3} graphRevision={activeItem.graphRevision} /></> : <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Nội dung Unit theo revision đã ghim chưa khả dụng.</div>}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href={`/knowledge/${encodeURIComponent(activeItem.nodeId)}#creator-resources`}>Tài nguyên Creator liên quan</Link></Button>
          {path.status === 'ACTIVE' ? <Button asChild variant="outline"><a href={`/dashboard/knowledge-paths/${encodeURIComponent(path.id)}/review?unit=${encodeURIComponent(activeItem.nodeId)}`}>Ôn tập Unit này</a></Button> : null}
        </div>
      </> : <div className="rounded-lg border border-dashed p-8 text-sm text-muted-foreground">Lộ trình chưa có Unit.</div>}
    </section></div>
    <ConfirmDialog
      isOpen={saveConfirmationOpen}
      onClose={() => setSaveConfirmationOpen(false)}
      onConfirm={confirmSave}
      title="Xác nhận lưu lộ trình?"
      message="Lưu sẽ tạo revision mới cho nội dung lộ trình. Lịch sử học tập hiện có vẫn được giữ nguyên."
      confirmLabel="Lưu thay đổi"
    />
  </div>;
}
