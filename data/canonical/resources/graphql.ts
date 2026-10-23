import type { RoadmapItemResourceMapping, RoadmapResource } from '../../../packages/types/src/roadmap.js';
import { GRAPHQL_ITEMS } from '../items/graphql.js';
import { GRAPHQL_SOURCES } from '../sources/enrichment-graphql.js';

export const GRAPHQL_RESOURCES: RoadmapResource[] = GRAPHQL_SOURCES.map(source => ({
  id: `resource.${source.id}`, sourceId: source.id, title: source.title, origin: 'EXTERNAL', access: 'FREE',
  kind: 'DOCUMENTATION', language: 'en', level: 'Nền tảng GraphQL; đối chiếu theo phạm vi từng tài liệu', reviewStatus: 'REVIEWED',
}));

export const GRAPHQL_RESOURCE_MAPPINGS: RoadmapItemResourceMapping[] = GRAPHQL_ITEMS.flatMap(item => item.content.learningReferences!.map(reference => ({
  itemId: item.id, resourceId: `resource.${reference.sourceId}`, supports: reference.supports,
  outcomeIds: [...new Set(item.content.coreIdeas.filter(idea => reference.coreIdeaIds.includes(idea.id)).flatMap(idea => idea.outcomeIds))],
  status: 'REVIEWED' as const,
})));
