'use client';
import { useState } from 'react';
import { validateRoadmapDataset, type RoadmapAdminState, type RoadmapDataset } from '@lms/types';
import { getRoadmapAdminState, saveRoadmapDraft, reviewRoadmapDraft, publishRoadmapDraft } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
type Collection = 'roadmaps' | 'items' | 'resources' | 'sources';
export function RoadmapEditor({ initial }: { initial: RoadmapAdminState }) {
  const [state, setState] = useState(initial);
  const [dataset, setDataset] = useState(initial.dataset);
  const [collection, setCollection] = useState<Collection>('roadmaps');
  const [selected, setSelected] = useState(initial.dataset.roadmaps[0]?.id ?? '');
  const [editor, setEditor] = useState(JSON.stringify(initial.dataset.roadmaps[0] ?? {}, null, 2));
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  function select(kind: Collection, id: string) { setCollection(kind); setSelected(id); setEditor(JSON.stringify(dataset[kind].find(row => row.id === id) ?? {}, null, 2)); }
  async function save() {
    let next: RoadmapDataset;
    try {
      const row = JSON.parse(editor);
      if (!row.id) throw new Error('Bản ghi cần định danh ổn định.');
      if (selected && row.id !== selected) throw new Error('Giữ định danh ổn định khi sửa; dùng Tạo mới cho bản ghi mới.');
      next = { ...dataset, [collection]: selected ? dataset[collection].map(v => v.id === selected ? row : v) : [...dataset[collection], row] };
      const errors = validateRoadmapDataset(next); if (errors.length) throw new Error(errors.join('\n'));
    } catch (error) { setMessage(error instanceof Error ? error.message : 'JSON không hợp lệ'); return; }
    setPending(true);
    try { const result = await saveRoadmapDraft(next, state.revision); if (result.success && result.data) { setState(result.data); setDataset(result.data.dataset); setSelected(JSON.parse(editor).id); setDirty(false); setMessage('Đã lưu bản nháp. Cần tài khoản Admin khác kiểm duyệt trước khi xuất bản.'); } else setMessage(`${result.message} Nội dung sửa được giữ lại; tải dữ liệu hiện tại mới trước khi xử lý xung đột.`); } finally { setPending(false); }
  }
  async function lifecycle(action: 'reload' | 'review' | 'publish') {
    setPending(true);
    try {
      if (action === 'publish') { const r = await publishRoadmapDraft(state.revision); if (!r.success) { setMessage(r.message); return; } }
      if (action === 'review') { const r = await reviewRoadmapDraft(state.revision, note); if (!r.success) { setMessage(r.message); return; } }
      const r = await getRoadmapAdminState(); if (r.success && r.data) { setState(r.data); setDataset(r.data.dataset); setEditor(JSON.stringify(r.data.dataset[collection].find(v => v.id === selected) ?? {}, null, 2)); setDirty(false); setMessage(action === 'reload' ? 'Đã tải lại dữ liệu hiện tại' : action === 'review' ? 'Đã kiểm duyệt bản nháp' : 'Đã xuất bản bản xuất bản'); } else setMessage(r.message);
    } finally { setPending(false); }
  }
  async function remove() {
    const next = { ...dataset, [collection]: dataset[collection].filter(row => row.id !== selected) };
    const errors = validateRoadmapDataset(next);
    if (errors.length) { setMessage(`Chưa thể loại bản ghi còn được tham chiếu. Sửa placement, relation hoặc resource liên quan trước:\n${errors.join('\n')}`); return; }
    setPending(true);
    try { const r = await saveRoadmapDraft(next, state.revision); if (r.success && r.data) { setState(r.data); setDataset(r.data.dataset); const row = r.data.dataset[collection][0]; setSelected(row?.id ?? ''); setEditor(JSON.stringify(row ?? {}, null, 2)); setMessage('Đã loại khỏi bản nháp. Snapshot đã xuất bản và lịch sử vẫn giữ nguyên; cần kiểm duyệt trước xuất bản.'); } else setMessage(r.message); } finally { setPending(false); }
  }
  return <div className="space-y-4"><p>Phiên bản nháp {state.revision} · Đã xuất bản {state.publishedRevision ?? 'chưa có'} · Đã kiểm duyệt {state.reviewedRevision ?? 'chưa có'}</p><p>Chỉnh từng Roadmap (group, placement, relation), Item (core content), resource hoặc source. JSON là trình soạn dữ liệu; lưu và xuất bản không cần sửa source code.</p>
    <div className="flex flex-wrap gap-4"><label>Loại dữ liệu<select disabled={dirty || pending} value={collection} onChange={e => { const kind = e.target.value as Collection; select(kind, dataset[kind][0]?.id ?? ''); }} className="ml-2 rounded-lg border p-2">{(['roadmaps', 'items', 'resources', 'sources'] as const).map(c => <option key={c} value={c}>{c}</option>)}</select></label><label>Bản ghi<select disabled={dirty || pending} value={selected} onChange={e => select(collection, e.target.value)} className="ml-2 max-w-full rounded-lg border p-2">{dataset[collection].map(row => <option key={row.id} value={row.id}>{'title' in row ? row.title : row.id}</option>)}</select></label><Button variant="outline" disabled={dirty || pending} onClick={() => { setSelected(''); setEditor('{}'); setDirty(true); }}>Tạo mới</Button></div>
    <label className="block">Dữ liệu bản ghi<textarea className="mt-2 min-h-96 w-full rounded-lg border bg-background p-3 font-mono text-sm" spellCheck={false} value={editor} onChange={e => { setEditor(e.target.value); setDirty(true); }} disabled={pending} /></label>
    <div className="flex flex-wrap gap-3"><Button onClick={save} disabled={pending || !dirty}>Lưu bản nháp</Button><Button variant="outline" onClick={() => lifecycle('reload')} disabled={pending}>Tải lại và bỏ bản sửa chưa lưu</Button><Button variant="outline" onClick={remove} disabled={pending || dirty || !selected}>Loại khỏi bản nháp</Button></div>
    <label className="block">Ghi chú kiểm duyệt<input className="ml-3 rounded-lg border p-2" value={note} onChange={e => setNote(e.target.value)} /></label><div className="flex gap-3"><Button variant="outline" disabled={pending || dirty || !note.trim()} onClick={() => lifecycle('review')}>Kiểm duyệt bản nháp</Button><Button disabled={pending || dirty || state.reviewedRevision !== state.revision} onClick={() => lifecycle('publish')}>Xuất bản</Button></div><p className="whitespace-pre-line" role="status">{message}</p>
    {state.reviewNote && <p>Kiểm duyệt hiện tại: {state.reviewNote}</p>}
    <details><summary>Lịch sử xuất bản</summary><ul className="space-y-3">{state.publicationHistory?.map(p => <li key={p.catalogRevision}>Revision {p.catalogRevision} · {p.publishedAt}<p>Người xuất bản: {p.publishedBy} · Người kiểm duyệt: {p.editorialAudit.reviewedBy ?? 'Chưa ghi nhận'}</p><p>{p.editorialAudit.reviewNote}</p><p className="break-all text-sm">Hash: {p.contentHash}</p></li>)}</ul></details>
  </div>;
}
