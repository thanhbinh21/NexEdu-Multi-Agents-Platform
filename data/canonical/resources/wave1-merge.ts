import type { RoadmapResource, RoadmapItemResourceMapping } from '../../../packages/types/src/roadmap.js';

export function applyWave1ResourcePromotions(
  resources: RoadmapResource[],
  mappings: RoadmapItemResourceMapping[],
  promotedResourceIds: ReadonlySet<string>,
  promotedMappingKeys: ReadonlySet<string>,
  extraOutcomeIdsByMappingKey?: ReadonlyMap<string, readonly string[]>,
): { resources: RoadmapResource[]; mappings: RoadmapItemResourceMapping[] } {
  return {
    resources: resources.map(r =>
      promotedResourceIds.has(r.id) ? { ...r, reviewStatus: 'REVIEWED' as const } : r,
    ),
    mappings: mappings.map(m => {
      const key = `${m.itemId}::${m.resourceId}`;
      const extraOutcomes = extraOutcomeIdsByMappingKey?.get(key);
      const nextOutcomes = extraOutcomes?.length
        ? [...new Set([...m.outcomeIds, ...extraOutcomes])]
        : m.outcomeIds;
      const promoted = promotedMappingKeys.has(key);
      return promoted || extraOutcomes?.length
        ? { ...m, ...(promoted ? { status: 'REVIEWED' as const } : {}), outcomeIds: nextOutcomes }
        : m;
    }),
  };
}
