import { randomUUID } from 'node:crypto';
import { agentPublicRoadmapReadArgsV1Schema, agentRoadmapDetailArgsV1Schema } from '@lms/types';
import type { AgentPublicRoadmapDetailEntryV1 } from '../integrations/course/course-public.client.js';
import type { AgentPublicRoadmapReadArgsV1, AgentRoadmapDetailArgsV1, AgentReadPageV1, AgentRoadmapReadSummaryV1, RoadmapCatalogSnapshot, RoadmapItemView } from '@lms/types';
import { CoursePublicClient } from '../integrations/course/course-public.client.js';

const course = new CoursePublicClient();

export async function getPublicRoadmapCatalog(signal?: AbortSignal): Promise<RoadmapCatalogSnapshot> {
  const snapshot = await course.getAgentSnapshot(randomUUID(), 'ai-companion', signal);
  return { dataset: snapshot.dataset };
}

export async function getPublicRoadmapPage(query: AgentPublicRoadmapReadArgsV1, signal?: AbortSignal): Promise<AgentReadPageV1<AgentRoadmapReadSummaryV1>> {
  return course.searchRoadmaps({ version: 1, ...agentPublicRoadmapReadArgsV1Schema.parse(query) }, 'ai-companion', signal);
}

export async function getPublicRoadmapDetailPage(roadmapId: string, query: AgentRoadmapDetailArgsV1,
  signal?: AbortSignal): Promise<AgentReadPageV1<AgentPublicRoadmapDetailEntryV1>> {
  return course.readRoadmapDetail(roadmapId, { version: 1, ...agentRoadmapDetailArgsV1Schema.parse(query) }, 'ai-companion', signal);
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
