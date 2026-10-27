import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RoadmapDataset } from '@lms/types';
import { PersonalItemPicker } from './personal-item-picker';

function renderPicker(itemCount: number) {
  const dataset = {
    items: Array.from({ length: itemCount }, (_, index) => ({ id: `item-${index}`, title: `Item ${index}`, aliases: [], tags: [] })),
    roadmaps: [],
  } as unknown as RoadmapDataset;
  return renderToStaticMarkup(createElement(PersonalItemPicker, { dataset, onAdd: () => undefined, existingRefs: new Set<string>() }));
}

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
});
