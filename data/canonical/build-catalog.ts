import { validateRoadmapDataset, type RoadmapDataset } from '../../packages/types/src/roadmap.js';
import { CANDIDATE_ITEMS } from './items/index.js';
import { ALL_CANDIDATE_ROADMAPS } from './roadmaps/index.js';
import { CANDIDATE_SOURCES } from './sources/index.js';
import { ROADMAP_RESOURCES, ITEM_RESOURCE_MAPPINGS } from './resources/index.js';

export const WAVE_A_SLUGS = ['backend', 'java', 'spring-boot', 'sql', 'git-github', 'networking'];
export const MASTER_PLAN_SLUGS = [
  'ai-ml-engineer', 'android-developer', 'ansible', 'apache-kafka', 'api-designer',
  'aspnet-core', 'backend', 'bash', 'bi-analyst', 'cicd',
  'data-analyst', 'data-engineer', 'data-warehousing', 'database-administrator', 'devops',
  'django', 'docker', 'fastapi', 'frontend-react', 'frontend-vue', 'full-stack',
  'git-github', 'graphql', 'ios-developer', 'java', 'javascript',
  'kubernetes', 'linux', 'microservices', 'mobile-developer', 'mysql',
  'nestjs', 'network-engineer', 'networking', 'nodejs', 'postgresql',
  'python', 'qa', 'react', 'redis', 'spring-boot',
  'sql', 'sre-engineer', 'system-architect', 'system-design', 'typescript'
];

/** Compile canonical source modules without conversion, inference or review promotion. */
export function buildRoadmapCatalog(): RoadmapDataset {
  const dataset: RoadmapDataset = structuredClone({
    id: 'nexedu-roadmaps',
    items: CANDIDATE_ITEMS,
    roadmaps: ALL_CANDIDATE_ROADMAPS,
    sources: CANDIDATE_SOURCES,
    resources: ROADMAP_RESOURCES,
    itemResourceMappings: ITEM_RESOURCE_MAPPINGS,
  });
  dataset.roadmaps.sort((a, b) => a.slug.localeCompare(b.slug));
  const errors = validateRoadmapDataset(dataset);
  if (errors.length) throw new Error(errors.join('\n'));
  return dataset;
}
