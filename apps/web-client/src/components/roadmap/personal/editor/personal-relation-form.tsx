'use client';

import { useState } from 'react';
import type { PersonalRoadmapDocument, PersonalRoadmapRelation } from '@lms/types';
import { validatePersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';

export function PersonalRelationForm({ document, onAdd }: { document: PersonalRoadmapDocument; onAdd: (relation: PersonalRoadmapRelation) => void }) {
  const [beforeId, setBeforeId] = useState('');
  const [afterId, setAfterId] = useState('');
  const [reason, setReason] = useState('');
  const [type, setType] = useState<PersonalRoadmapRelation['type']>('PREREQUISITE');
  const [error, setError] = useState('');
  const placements = document.placements;
  return <form className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); const relation = { id: crypto.randomUUID(), fromPlacementId: beforeId, toPlacementId: afterId, type, reason: reason.trim() }; if (!beforeId || !afterId || beforeId === afterId) { setError('Chọn hai mục khác nhau.'); return; } const validation = validatePersonalRoadmapDocument({ ...document, relations: [...document.relations, relation] }); if (validation.errors.length) { setError('Không thể thêm quan hệ: kiểm tra mục đã chọn, quan hệ trùng hoặc vòng lặp.'); return; } onAdd(relation); setError(''); setReason(''); }}>
    <h3 className="text-sm font-semibold sm:col-span-2">Quan hệ học tập</h3>
    <label className="grid gap-1 text-xs" htmlFor="relation-before">Mục cần học trước<Select id="relation-before" className="min-h-11 rounded-lg border border-border bg-background px-2" value={beforeId} onChange={(event) => setBeforeId(event.target.value)}><option value="">Chọn mục</option>{placements.map((placement) => <option key={placement.id} value={placement.id}>{placement.context || placement.id}</option>)}</Select></label>
    <label className="grid gap-1 text-xs" htmlFor="relation-after">Mục tiếp theo<Select id="relation-after" className="min-h-11 rounded-lg border border-border bg-background px-2" value={afterId} onChange={(event) => setAfterId(event.target.value)}><option value="">Chọn mục</option>{placements.map((placement) => <option key={placement.id} value={placement.id}>{placement.context || placement.id}</option>)}</Select></label>
    <label className="grid gap-1 text-xs" htmlFor="relation-type">Loại quan hệ<Select id="relation-type" className="min-h-10 rounded-lg border border-border bg-background px-2" value={type} onChange={(event) => setType(event.target.value as PersonalRoadmapRelation['type'])}><option value="PREREQUISITE">Nền tảng trước</option><option value="RECOMMENDED_BEFORE">Khuyến nghị trước</option></Select></label>
    <label className="grid gap-1 text-xs sm:col-span-2" htmlFor="relation-reason">Lý do (tùy chọn)<input id="relation-reason" className="min-h-10 rounded-lg border border-border bg-background px-2" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} /></label>
    <Button type="submit" variant="outline" disabled={placements.length < 2}>Thêm quan hệ</Button>
    {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
  </form>;
}
