import { randomUUID } from 'node:crypto';
import type { RoadmapCatalogSnapshot, RoadmapItemView } from '@lms/types';
import { CoursePublicClient } from '../owner/course-public.client.js';

const course = new CoursePublicClient();

export async function getPublicRoadmapCatalog(signal?: AbortSignal): Promise<RoadmapCatalogSnapshot> {
  const snapshot = await course.getAgentSnapshot(randomUUID(), 'ai-companion', signal);
  return { dataset: snapshot.dataset };
}

export async function getPublicRoadmapItem(itemId: string, signal?: AbortSignal): Promise<RoadmapItemView | null> {
  const dataset = (await getPublicRoadmapCatalog(signal)).dataset;
  const item = dataset.items.find((row) => row.id === itemId);
  if (!item) return null;
  const mappings = dataset.itemResourceMappings.filter((row) => row.itemId === itemId);
  const resourceIds = new Set(mappings.map((row) => row.resourceId));
  const sourceIds = new Set(item.content.sourceIds);
  return {
    item,
    sources: dataset.sources.filter((source) => sourceIds.has(source.id)),
    resources: dataset.resources.filter((resource) => resourceIds.has(resource.id)),
    resourceMappings: mappings,
  };
}
