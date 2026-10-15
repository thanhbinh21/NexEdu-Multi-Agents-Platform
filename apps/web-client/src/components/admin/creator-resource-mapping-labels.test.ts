import { describe, expect, it } from 'vitest';
import type { RoadmapDataset } from '@lms/types';
import { getRoadmapMappingLabels } from './creator-resource-mapping-labels';

const dataset = {
  items: [{ id: 'item-1', title: 'Build APIs', content: { outcomes: [{ id: 'outcome-1', description: 'Design an API' }] } }],
} as RoadmapDataset;

describe('getRoadmapMappingLabels', () => {
  it('resolves the target Item and outcomes from the canonical dataset', () => {
    expect(getRoadmapMappingLabels(dataset, 'item-1', ['outcome-1'])).toEqual({
      itemTitle: 'Build APIs',
      outcomeLabels: ['Design an API'],
    });
  });

  it('provides readable fallback text when an ID is no longer present', () => {
    expect(getRoadmapMappingLabels(dataset, 'removed-item', ['removed-outcome'])).toEqual({
      itemTitle: 'Item không còn trong Roadmap hiện tại',
      outcomeLabels: ['Kết quả không còn trong Roadmap hiện tại'],
    });
  });
});
