import type { RoadmapDataset, RoadmapItem, RoadmapKind } from '@lms/types';

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Search only the owner-filtered public snapshot; stable IDs break ties. */
export function searchRoadmaps(dataset: RoadmapDataset, query: string, kind?: RoadmapKind) {
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  const matches = (values: string[]) => terms.every(term => normalizeSearch(values.join(' ')).includes(term));
  const roadmaps = dataset.roadmaps.filter(r => (!kind || r.kind === kind) && ['PREVIEW', 'SUPPORTED'].includes(r.status));
  const items = dataset.items.filter(item => matches([item.title, item.id, ...item.aliases ?? [], ...item.tags ?? []]))
    .sort((a, b) => normalizeSearch(a.title).localeCompare(normalizeSearch(b.title), 'vi') || a.id.localeCompare(b.id));
  const itemIds = new Set(items.map(item => item.id));
  const visibleItems: { item: RoadmapItem; slug: string; roadmapTitle: string }[] = [];
  for (const item of items) {
    const context = roadmaps.filter(r => r.placements.some(p => p.itemId === item.id))
      .sort((a, b) => Number(b.kind === 'SKILL_BASED') - Number(a.kind === 'SKILL_BASED') || a.slug.localeCompare(b.slug))[0];
    if (context) visibleItems.push({ item, slug: context.slug, roadmapTitle: context.title });
  }
  return {
    roadmaps: roadmaps.filter(r => !terms.length || matches([r.title, r.slug, r.description]) || r.placements.some(p => itemIds.has(p.itemId)))
      .sort((a, b) => normalizeSearch(a.title).localeCompare(normalizeSearch(b.title), 'vi') || a.id.localeCompare(b.id)),
    items: terms.length ? visibleItems : [],
  };
}
