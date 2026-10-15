import type { RoadmapDataset } from '../../packages/types/src/roadmap.js';

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, normalize(v)]));
  return value;
}
const equal = (a: unknown, b: unknown) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));

/** Three-way content import through the existing owner draft/CAS command. */
export function mergeRoadmapContentDelta(baseline: RoadmapDataset, next: RoadmapDataset, current: RoadmapDataset): RoadmapDataset {
  for (const key of ['id', 'roadmaps', 'resources', 'itemResourceMappings'] as const) {
    if (!equal(baseline[key], next[key])) throw new Error(`Structural delta is not allowed in content-only import: ${key}`);
  }
  if (!equal(baseline.items.map(i => i.id), next.items.map(i => i.id))) throw new Error('Stable Item identities must be preserved');
  const merged = structuredClone(current);
  for (const item of next.items) {
    const before = baseline.items.find(i => i.id === item.id)!;
    if (equal(before, item)) continue;
    for (const idea of before.content.coreIdeas) if (!item.content.coreIdeas.some(i => i.id === idea.id)) throw new Error(`Stable core idea removed: ${item.id}/${idea.id}`);
    for (const outcome of before.content.outcomes) if (!item.content.outcomes.some(o => o.id === outcome.id)) throw new Error(`Stable outcome removed: ${item.id}/${outcome.id}`);
    const index = merged.items.findIndex(i => i.id === item.id);
    if (index < 0 || (!equal(merged.items[index], before) && !equal(merged.items[index], item))) throw new Error(`Item conflict: ${item.id}`);
    merged.items[index] = structuredClone(item);
  }
  for (const source of beforeSources(baseline, next)) {
    const before = baseline.sources.find(s => s.id === source.id);
    const index = merged.sources.findIndex(s => s.id === source.id);
    if (index < 0) {
      if (before) throw new Error(`Source conflict: ${source.id}`);
      merged.sources.push(structuredClone(source));
    } else {
      if (!equal(merged.sources[index], before) && !equal(merged.sources[index], source)) throw new Error(`Source conflict: ${source.id}`);
      merged.sources[index] = structuredClone(source);
    }
  }
  return merged;
}

function beforeSources(baseline: RoadmapDataset, next: RoadmapDataset) {
  if (baseline.sources.some(s => !next.sources.some(n => n.id === s.id))) throw new Error('Stable source identities must be preserved');
  return next.sources.filter(s => !equal(s, baseline.sources.find(b => b.id === s.id)));
}
