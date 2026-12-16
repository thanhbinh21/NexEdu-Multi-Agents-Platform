'use client';

import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import type { PersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function PersonalGroupForm({ document, onAdd, onCancel }: { document: PersonalRoadmapDocument; onAdd: (group: { id: string; title: string; order: number; parentId?: string }) => void; onCancel?: () => void }) {
  const formId = useId();
  const quick = Boolean(onCancel);
  const [title, setTitle] = useState('');
  const [parentId, setParentId] = useState('');
  const effectiveParentId = quick ? '' : parentId;
  const siblingCount = document.groups.filter((group) => (group.parentId ?? '') === effectiveParentId).length;
  return <form className="flex min-w-0 flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); const value = title.trim(); if (!value) return; onAdd({ id: crypto.randomUUID(), title: value, order: siblingCount, ...(effectiveParentId ? { parentId: effectiveParentId } : {}) }); setTitle(''); }}>
    <label className="sr-only" htmlFor={`${formId}-title`}>{quick ? 'Tên phần học' : 'Tên nhóm mới'}</label><Input id={`${formId}-title`} autoFocus={quick} required className="min-w-36 flex-1" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={quick ? 'Tên phần học' : 'Tên nhóm mới'} maxLength={200} />
    {!quick && <><label className="sr-only" htmlFor={`${formId}-parent`}>Nhóm cha</label><Select id={`${formId}-parent`} className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm" value={parentId} onChange={(event) => setParentId(event.target.value)}><option value="">Nhóm gốc</option>{document.groups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}</Select></>}
    <Button type="submit" variant="outline" disabled={!title.trim() || document.groups.length >= 100}><Plus aria-hidden="true" />{quick ? 'Tạo phần' : 'Thêm nhóm'}</Button>
    {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Hủy</Button>}
  </form>;
}
