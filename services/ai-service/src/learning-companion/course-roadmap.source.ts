import { recordAiCacheEvent } from '../observability/ai-runtime-metrics.service.js';
import { randomUUID } from 'node:crypto';
import { agentPublicRoadmapReadArgsV1Schema, agentRoadmapDetailArgsV1Schema } from '@lms/types';
import type { AgentPublicRoadmapDetailEntryV1 } from '../integrations/course/course-public.client.js';
import type { AgentPublicRoadmapReadArgsV1, AgentRoadmapDetailArgsV1, AgentReadPageV1, AgentRoadmapReadSummaryV1, RoadmapCatalogSnapshot, RoadmapItemView } from '@lms/types';
import { CoursePublicClient } from '../integrations/course/course-public.client.js';

const course = new CoursePublicClient();
const CATALOG_CACHE_TTL_MS = 60_000;
let cachedCatalog: { snapshot: RoadmapCatalogSnapshot; expiresAt: number } | undefined;
let inflightCatalog: Promise<RoadmapCatalogSnapshot> | undefined;

export function clearPublicRoadmapCatalogCache(): void {
  cachedCatalog = undefined;
  inflightCatalog = undefined;
}

function awaitWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error('Aborted'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new Error('Aborted'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => { signal.removeEventListener('abort', onAbort); resolve(value); },
      (error) => { signal.removeEventListener('abort', onAbort); reject(error); },
    );
  });
}

export async function getPublicRoadmapCatalog(signal?: AbortSignal, options?: { fresh?: boolean }): Promise<RoadmapCatalogSnapshot> {
  if (signal?.aborted) throw signal.reason ?? new Error('Aborted');
  const now = Date.now();
  if (!options?.fresh && cachedCatalog && cachedCatalog.expiresAt > now) {
    recordAiCacheEvent('catalog', 'hit');
    return cachedCatalog.snapshot;
  }
  recordAiCacheEvent('catalog', options?.fresh ? 'fresh' : inflightCatalog ? 'coalesced' : 'miss');
  if (!inflightCatalog || options?.fresh) {
    const current: Promise<RoadmapCatalogSnapshot> = course.getAgentSnapshot(randomUUID(), 'ai-companion')
      .then((snapshot) => {
        const result: RoadmapCatalogSnapshot = { dataset: snapshot.dataset };
        if (inflightCatalog === current) cachedCatalog = { snapshot: result, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS };
        return result;
      })
      .finally(() => {
        if (inflightCatalog === current) inflightCatalog = undefined;
      });
    inflightCatalog = current;
  }
  return awaitWithSignal(inflightCatalog, signal);
}

export async function getPublicRoadmapPage(query: AgentPublicRoadmapReadArgsV1, signal?: AbortSignal): Promise<AgentReadPageV1<AgentRoadmapReadSummaryV1>> {
  return course.searchRoadmaps({ version: 1, ...agentPublicRoadmapReadArgsV1Schema.parse(query) }, 'ai-companion', signal);
}

export async function getPublicRoadmapDetailPage(roadmapId: string, query: AgentRoadmapDetailArgsV1,
  signal?: AbortSignal): Promise<AgentReadPageV1<AgentPublicRoadmapDetailEntryV1>> {
  return course.readRoadmapDetail(roadmapId, { version: 1, ...agentRoadmapDetailArgsV1Schema.parse(query) }, 'ai-companion', signal);
}

export async function getPublicRoadmapItem(itemId: string, signal?: AbortSignal,
  datasetFromRead?: RoadmapCatalogSnapshot['dataset']): Promise<RoadmapItemView | null> {
  const dataset = datasetFromRead ?? (await getPublicRoadmapCatalog(signal)).dataset;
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
