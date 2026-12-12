import { orderedRoadmapGroups, type RoadmapDetailView } from '@lms/types';

export interface HeroRoadmapPreview {
  id: string;
  title: string;
  topicCount: number;
  topics: Array<{ id: string; title: string; summary: string; group: string }>;
}

export function toHeroRoadmapPreview({ roadmap, items }: RoadmapDetailView): HeroRoadmapPreview {
  const groups = orderedRoadmapGroups(roadmap.groups);
  const itemById = new Map(items.map(item => [item.id, item]));
  const placements = [...roadmap.placements].sort((a, b) => a.order - b.order);
  const topics: HeroRoadmapPreview['topics'] = [];
  for (const group of groups) {
    const placement = placements.find(entry => entry.groupId === group.id && itemById.has(entry.itemId));
    const item = placement && itemById.get(placement.itemId);
    if (!item) continue;
    topics.push({ id: item.id, title: item.title, summary: item.summary, group: group.title });
    if (topics.length === 4) break;
  }
  if (!topics.length) {
    for (const placement of placements) {
      const item = itemById.get(placement.itemId);
      if (item) topics.push({ id: item.id, title: item.title, summary: item.summary, group: roadmap.title });
      if (topics.length === 4) break;
    }
  }
  return { id: roadmap.slug, title: roadmap.title, topicCount: roadmap.placements.length, topics };
}
