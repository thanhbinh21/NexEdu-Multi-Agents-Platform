'use client';

import { useId, useMemo, useReducer } from 'react';
import { Plus, Search } from 'lucide-react';
import type { RoadmapDataset } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';

export type PersonalPickerItem = {
  item: RoadmapDataset['items'][number];
  source?: { roadmapId: string; placementId: string };
};

export type PersonalItemPickerState = { query: string; visibleCount: number; selectedIds: string[] };

type PersonalItemPickerAction =
  | { type: 'query'; value: string }
  | { type: 'more' }
  | { type: 'clear' }
  | { type: 'toggle'; id: string; checked: boolean; limit: number };

const initialState: PersonalItemPickerState = { query: '', visibleCount: 30, selectedIds: [] };

export function personalItemPickerReducer(state: PersonalItemPickerState, action: PersonalItemPickerAction): PersonalItemPickerState {
  if (action.type === 'query') return { ...state, query: action.value, visibleCount: 30 };
  if (action.type === 'more') return { ...state, visibleCount: state.visibleCount + 30 };
  if (action.type === 'clear') return { ...state, selectedIds: [] };
  if (!action.checked) return { ...state, selectedIds: state.selectedIds.filter((id) => id !== action.id) };
  if (state.selectedIds.includes(action.id) || state.selectedIds.length >= action.limit) return state;
  return { ...state, selectedIds: [...state.selectedIds, action.id] };
}

function normalizePickerSearch(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
}

export function matchesPersonalItemQuery(item: Pick<RoadmapDataset['items'][number], 'id' | 'title' | 'aliases' | 'tags'>, query: string) {
  const normalized = normalizePickerSearch(query.trim());
  return !normalized || normalizePickerSearch(`${item.title} ${item.aliases?.join(' ')} ${item.tags?.join(' ')}`).includes(normalized);
}

export function PersonalItemPicker({
  dataset,
  onAdd,
  existingRefs,
  remaining,
  replace = false,
  onPrivate,
  onCancel,
}: {
  dataset: RoadmapDataset;
  onAdd: (items: PersonalPickerItem[]) => void;
  existingRefs: ReadonlySet<string>;
  remaining: number;
  replace?: boolean;
  onPrivate: () => void;
  onCancel: () => void;
}) {
  const pickerId = useId().replace(/:/g, '');
  const [state, dispatch] = useReducer(personalItemPickerReducer, initialState);
  const matches = useMemo(() => {
    return dataset.items.filter((item) => matchesPersonalItemQuery(item, state.query));
  }, [dataset.items, state.query]);
  const visibleMatches = matches.slice(0, state.visibleCount);
  const remainingCount = matches.length - visibleMatches.length;
  const sourceByItem = useMemo(() => new Map(dataset.roadmaps.filter((roadmap) => roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW').flatMap((roadmap) => roadmap.placements.map((placement) => [placement.itemId, { roadmapId: roadmap.id, placementId: placement.id }] as const))), [dataset.roadmaps]);
  const itemById = useMemo(() => new Map(dataset.items.map((item) => [item.id, item])), [dataset.items]);
  const selectedItems = state.selectedIds.flatMap((id) => {
    const item = itemById.get(id);
    if (!item || existingRefs.has(`CANONICAL:${id}`)) return [];
    const source = sourceByItem.get(id);
    return [source ? { item, source } : { item }];
  });
  const selectionLimit = replace ? 1 : Math.max(0, remaining);

  return <section aria-labelledby="personal-item-picker-title" className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
    <h3 id="personal-item-picker-title" className="sr-only">Chọn chủ đề chuẩn</h3>
    <label className="relative block shrink-0" htmlFor="personal-item-search"><span className="sr-only">Tìm chủ đề chuẩn</span><Input id="personal-item-search" value={state.query} onChange={(event) => dispatch({ type: 'query', value: event.target.value })} placeholder="Tìm theo tên, bí danh hoặc thẻ" className="min-w-0 pl-10" /><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /></label>
    <p aria-live="polite" className="shrink-0 text-xs text-muted-foreground">Đang hiển thị {visibleMatches.length} trong {matches.length} chủ đề{selectedItems.length > 0 ? ` · Đã chọn ${selectedItems.length} mục` : ''}</p>
    {matches.length ? <ul className="min-h-20 min-w-0 w-full max-h-[min(18rem,35dvh)] overflow-y-auto rounded-xl border border-border divide-y divide-border">
      {visibleMatches.map((item) => {
        const id = `CANONICAL:${item.id}`;
        const alreadyPresent = existingRefs.has(id);
        const selected = state.selectedIds.includes(item.id);
        const cannotAddMore = !replace && state.selectedIds.length >= selectionLimit;
        const disabled = !selected && (alreadyPresent || cannotAddMore);
        const inputId = `${pickerId}-${encodeURIComponent(item.id)}`;
        return <li key={item.id} className="flex min-w-0 items-center gap-2.5 pl-3 has-checked:bg-primary/5 hover:bg-muted/50">
          <Checkbox id={inputId} checked={selected} disabled={disabled} aria-label={item.title} className="shrink-0" onChange={(event) => dispatch({ type: 'toggle', id: item.id, checked: event.currentTarget.checked, limit: selectionLimit })} />
          <label htmlFor={inputId} className={`flex min-w-0 flex-1 items-start py-3 pr-3 text-sm font-medium ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}><span className="min-w-0 wrap-anywhere">{item.title}{alreadyPresent && <span className="block text-xs text-muted-foreground">Đã có trong lộ trình</span>}</span></label>
        </li>;
      })}
    </ul> : <p className="min-h-20 py-3 text-sm text-muted-foreground">Không có chủ đề khớp.</p>}
    {remainingCount > 0 && <Button type="button" variant="outline" className="w-full shrink-0" onClick={() => dispatch({ type: 'more' })}>Xem thêm {Math.min(remainingCount, 30)} chủ đề</Button>}
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border pt-3">
      {selectedItems.length > 0
        ? <Button type="button" size="sm" variant="ghost" onClick={() => dispatch({ type: 'clear' })}>Bỏ chọn tất cả</Button>
        : <Button type="button" size="sm" variant="ghost" disabled={!selectionLimit} onClick={onPrivate}><Plus aria-hidden="true" />Tạo mục riêng tư</Button>}
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        {!selectionLimit && <span className="text-sm text-muted-foreground">Lộ trình đã đủ 500 mục.</span>}
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Hủy</Button>
        <Button type="button" size="sm" disabled={!selectedItems.length || selectedItems.length > selectionLimit} onClick={() => onAdd(selectedItems)}>{replace ? 'Thay thế mục' : `Thêm ${selectedItems.length} mục`}</Button>
      </div>
    </div>
  </section>;
}
