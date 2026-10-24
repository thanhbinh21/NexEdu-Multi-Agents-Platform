'use client';

import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { PersonalItemRef, RoadmapDataset } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function PersonalItemPicker({ dataset, onAdd, existingRefs, actionLabel = 'Thêm' }: { dataset: RoadmapDataset; onAdd: (ref: PersonalItemRef, source?: { roadmapId: string; placementId: string }) => void; existingRefs: Set<string>; actionLabel?: string }) {
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(30);
  const matches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return dataset.items.filter((item) => !normalized || `${item.title} ${item.aliases?.join(' ')} ${item.tags?.join(' ')}`.toLocaleLowerCase().includes(normalized));
  }, [dataset.items, query]);
  const visibleMatches = matches.slice(0, visibleCount);
  const remainingCount = matches.length - visibleMatches.length;
  const sourceByItem = new Map(dataset.roadmaps.flatMap((roadmap) => roadmap.placements.map((placement) => [placement.itemId, { roadmapId: roadmap.id, placementId: placement.id }] as const)));
  return <section aria-labelledby="personal-item-picker-title" className="space-y-3">
    <h3 id="personal-item-picker-title" className="font-semibold">Chọn chủ đề chuẩn</h3>
    <label className="relative block" htmlFor="personal-item-search"><span className="sr-only">Tìm chủ đề chuẩn</span><Input id="personal-item-search" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleCount(30); }} placeholder="Tìm theo tên, bí danh hoặc thẻ" className="pl-10" /><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /></label>
    <p aria-live="polite" className="text-xs text-muted-foreground">Đang hiển thị {visibleMatches.length} trong {matches.length} chủ đề</p>
    <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border">{visibleMatches.map((item) => { const refKey = `CANONICAL:${item.id}`; const alreadyPresent = existingRefs.has(refKey); const source = sourceByItem.get(item.id); return <li key={item.id} className="flex items-center justify-between gap-3 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.title}</p><p className="text-xs text-muted-foreground">Mục chuẩn dùng chung</p></div><Button type="button" size="sm" variant="outline" disabled={alreadyPresent} onClick={() => onAdd({ kind: 'CANONICAL', itemId: item.id }, source)}>{alreadyPresent ? 'Đã thêm' : <><Plus aria-hidden="true" />{actionLabel}</>}</Button></li>; })}</ul>
    {!matches.length && <p className="text-sm text-muted-foreground">Không có chủ đề khớp.</p>}
    {remainingCount > 0 && <Button type="button" variant="outline" className="w-full" onClick={() => setVisibleCount((count) => Math.min(matches.length, count + 30))}>Xem thêm {Math.min(remainingCount, 30)} chủ đề</Button>}
  </section>;
}
