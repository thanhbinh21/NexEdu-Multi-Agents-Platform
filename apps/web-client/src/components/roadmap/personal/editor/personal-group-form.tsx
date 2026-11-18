'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { PersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function PersonalGroupForm({ document, onAdd }: { document: PersonalRoadmapDocument; onAdd: (group: { id: string; title: string; order: number; parentId?: string }) => void }) {
  const [title, setTitle] = useState('');
  const [parentId, setParentId] = useState('');
  const siblingCount = document.groups.filter((group) => (group.parentId ?? '') === parentId).length;
  return <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); const value = title.trim(); if (!value) return; onAdd({ id: crypto.randomUUID(), title: value, order: siblingCount, ...(parentId ? { parentId } : {}) }); setTitle(''); }}>
    <label className="sr-only" htmlFor="new-personal-group">Tên nhóm mới</label><Input id="new-personal-group" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tên nhóm mới" maxLength={200} />
    <label className="sr-only" htmlFor="personal-group-parent">Nhóm cha</label><Select id="personal-group-parent" className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm" value={parentId} onChange={(event) => setParentId(event.target.value)}><option value="">Nhóm gốc</option>{document.groups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}</Select>
    <Button type="submit" variant="outline" disabled={document.groups.length >= 100}><Plus aria-hidden="true" />Thêm nhóm</Button>
  </form>;
}
