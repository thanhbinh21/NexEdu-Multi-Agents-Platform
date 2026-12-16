import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RoadmapDataset } from '@lms/types';
import { matchesPersonalItemQuery, PersonalItemPicker, personalItemPickerReducer, type PersonalItemPickerState } from './personal-item-picker';

function renderPicker(itemCount: number, existingRefs = new Set<string>()) {
  const dataset = {
    items: Array.from({ length: itemCount }, (_, index) => ({ id: `item-${index}`, title: `Item ${index}`, aliases: [], tags: [] })),
    roadmaps: [],
  } as unknown as RoadmapDataset;
  return renderToStaticMarkup(createElement(PersonalItemPicker, {
    dataset,
    onAdd: () => undefined,
    onPrivate: () => undefined,
    onCancel: () => undefined,
    existingRefs,
    remaining: 500,
  }));
}

const emptyPickerState: PersonalItemPickerState = { query: '', visibleCount: 30, selectedIds: [] };

describe('PersonalItemPicker', () => {
  it('reports the full local match count and offers the remaining batch', () => {
    const markup = renderPicker(35);

    expect(markup.match(/<li\b/g)).toHaveLength(30);
    expect(markup).toContain('Đang hiển thị 30 trong 35 chủ đề');
    expect(markup).toContain('Xem thêm 5 chủ đề');
  });

  it('does not offer more results when all local matches are visible', () => {
    const markup = renderPicker(2);

    expect(markup.match(/<li\b/g)).toHaveLength(2);
    expect(markup).toContain('Đang hiển thị 2 trong 2 chủ đề');
    expect(markup).not.toContain('Xem thêm');
  });

  it('retains selections while searching and enforces the remaining-item limit', () => {
    const selected = personalItemPickerReducer(emptyPickerState, { type: 'toggle', id: 'item-1', checked: true, limit: 2 });
    const full = personalItemPickerReducer(selected, { type: 'toggle', id: 'item-2', checked: true, limit: 2 });
    const atLimit = personalItemPickerReducer(full, { type: 'toggle', id: 'item-3', checked: true, limit: 2 });
    const searched = personalItemPickerReducer(atLimit, { type: 'query', value: 'React' });
    const cleared = personalItemPickerReducer(searched, { type: 'clear' });

    expect(atLimit).toBe(full);
    expect(searched).toEqual({ query: 'React', visibleCount: 30, selectedIds: ['item-1', 'item-2'] });
    expect(cleared.selectedIds).toEqual([]);
  });

  it('renders labeled checkboxes and a single batch action', () => {
    const markup = renderPicker(2);

    expect(markup.match(/type="checkbox"/g)).toHaveLength(2);
    expect(markup).toContain('aria-label="Item 0"');
    expect(markup).toContain('Thêm 0 mục');
    expect(markup).toContain('Tạo mục riêng tư');
    expect(markup).not.toContain('Mục chuẩn dùng chung');
    expect(markup.match(/<li\b/g)).toHaveLength(2);
  });

  it('does not let an item already on the roadmap be selected again', () => {
    const markup = renderPicker(2, new Set(['CANONICAL:item-1']));

    expect(markup).toMatch(/<input type="checkbox"[^>]*disabled=""[^>]*aria-label="Item 1"/);
  });

  it('matches Vietnamese item names without requiring accents', () => {
    expect(matchesPersonalItemQuery({ id: 'item', title: 'Đường dẫn học tập', aliases: [], tags: [] }, 'duong dan hoc tap')).toBe(true);
  });
});
