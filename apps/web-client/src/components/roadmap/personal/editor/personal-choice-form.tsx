'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { PersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function PersonalChoiceForm({ document, onAdd }: { document: PersonalRoadmapDocument; onAdd: (choice: PersonalRoadmapDocument['choiceSets'][number], branches: PersonalRoadmapDocument['branches'], placements: PersonalRoadmapDocument['placements']) => void }) {
  const [title, setTitle] = useState('');
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');
  const [firstTitle, setFirstTitle] = useState('Nhánh A');
  const [secondTitle, setSecondTitle] = useState('Nhánh B');
  const candidates = document.placements.filter((placement) => !placement.choiceMembership);
  return <form className="space-y-2 rounded-xl border border-border p-3" onSubmit={(event) => event.preventDefault()}>
    <h3 className="text-sm font-semibold">Tạo lựa chọn nhánh</h3><label className="sr-only" htmlFor="personal-choice-title">Tên lựa chọn</label><Input id="personal-choice-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Chọn một hướng thực hành" maxLength={200} />
    <div className="grid gap-2 sm:grid-cols-2">{[[firstId, setFirstId, 'Nhánh thứ nhất'], [secondId, setSecondId, 'Nhánh thứ hai']].map(([value, setValue, label]) => <label key={label as string} className="grid gap-1 text-xs" htmlFor={`choice-${label}`}>
      {label as string}<Select id={`choice-${label}`} className="min-h-11 rounded-lg border border-border bg-background px-2" value={value as string} onChange={(event) => (setValue as (value: string) => void)(event.target.value)}><option value="">Chọn mục</option>{candidates.map((placement) => <option key={placement.id} value={placement.id}>{placement.context || placement.id}</option>)}</Select>
    </label>)}</div>
    <div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-xs">Tên nhánh thứ nhất<Input value={firstTitle} onChange={(event) => setFirstTitle(event.target.value)} maxLength={200} /></label><label className="grid gap-1 text-xs">Tên nhánh thứ hai<Input value={secondTitle} onChange={(event) => setSecondTitle(event.target.value)} maxLength={200} /></label></div>
    <Button type="button" variant="outline" disabled={candidates.length < 2 || !firstId || !secondId || firstId === secondId || document.choiceSets.length >= 50} onClick={() => { const value = title.trim(); if (!value || !firstId || !secondId || firstId === secondId) return; const choiceSetId = crypto.randomUUID(); const branchA = crypto.randomUUID(); const branchB = crypto.randomUUID(); const candidateA = crypto.randomUUID(); const candidateB = crypto.randomUUID(); const choice = { id: choiceSetId, title: value, required: true, candidates: [{ id: candidateA, kind: 'BRANCH' as const, branchId: branchA }, { id: candidateB, kind: 'BRANCH' as const, branchId: branchB }] }; const branches = [{ id: branchA, title: firstTitle.trim() || 'Nhánh A', choiceSetId }, { id: branchB, title: secondTitle.trim() || 'Nhánh B', choiceSetId }]; const placements = document.placements.map((placement) => placement.id === firstId ? { ...placement, branchId: branchA, choiceMembership: { choiceSetId, candidateId: candidateA } } : placement.id === secondId ? { ...placement, branchId: branchB, choiceMembership: { choiceSetId, candidateId: candidateB } } : placement); onAdd(choice, branches, placements); setTitle(''); }}><Plus aria-hidden="true" />Tạo hai nhánh từ mục đã chọn</Button>
  </form>;
}
