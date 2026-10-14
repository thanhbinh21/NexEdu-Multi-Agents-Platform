import { describe, expect, it } from 'vitest';
import { ROADMAP_DATASET } from '../../data/canonical/dataset.js';
import { mergeRoadmapContentDelta } from '../../scripts/roadmap-centric/content-delta.js';

describe('canonical content import into shared draft', () => {
  it('preserves unrelated Admin changes and is idempotent', () => {
    const baseline = structuredClone(ROADMAP_DATASET);
    const next = structuredClone(baseline);
    next.items[0].content.coreIdeas[0].explanation += ' Nội dung biên soạn mới.';
    const draft = structuredClone(baseline);
    draft.roadmaps[0].description += ' Admin đang sửa riêng.';
    draft.items[1].summary += ' Admin đang sửa Item khác.';
    const merged = mergeRoadmapContentDelta(baseline, next, draft);
    expect(merged.items[0]).toEqual(next.items[0]);
    expect(merged.items[1]).toEqual(draft.items[1]);
    expect(merged.roadmaps).toEqual(draft.roadmaps);
    expect(mergeRoadmapContentDelta(baseline, next, merged)).toEqual(merged);
  });
  it('rejects concurrent editing of an Item or source touched by the delta', () => {
    const baseline = structuredClone(ROADMAP_DATASET), next = structuredClone(baseline), draft = structuredClone(baseline);
    next.items[0].summary += ' Task';
    draft.items[0].summary += ' Admin';
    expect(() => mergeRoadmapContentDelta(baseline, next, draft)).toThrow('Item conflict');
    draft.items[0] = structuredClone(baseline.items[0]);
    next.sources[0].title += ' Task';
    draft.sources[0].title += ' Admin';
    expect(() => mergeRoadmapContentDelta(baseline, next, draft)).toThrow('Source conflict');
  });
  it('adds a reviewed source once while preserving another new draft source', () => {
    const baseline = structuredClone(ROADMAP_DATASET), next = structuredClone(baseline), draft = structuredClone(baseline);
    const source = { ...baseline.sources[0], id: 'task.source', url: 'https://example.org/task' };
    const unrelated = { ...baseline.sources[0], id: 'admin.source', url: 'https://example.org/admin' };
    next.sources.push(source);
    draft.sources.push(unrelated);
    const merged = mergeRoadmapContentDelta(baseline, next, draft);
    expect(merged.sources).toContainEqual(source);
    expect(merged.sources).toContainEqual(unrelated);
    expect(mergeRoadmapContentDelta(baseline, next, merged)).toEqual(merged);
  });
  it('rejects structural changes and removal of stable content identities', () => {
    const baseline = structuredClone(ROADMAP_DATASET), next = structuredClone(baseline);
    next.roadmaps[0].placements[0].order += 1;
    expect(() => mergeRoadmapContentDelta(baseline, next, baseline)).toThrow('Structural delta');
    next.roadmaps = structuredClone(baseline.roadmaps);
    next.items[0].content.coreIdeas.shift();
    expect(() => mergeRoadmapContentDelta(baseline, next, baseline)).toThrow('Stable core idea');
  });
});
