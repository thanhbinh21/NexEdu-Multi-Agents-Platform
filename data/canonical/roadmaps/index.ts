import type { Roadmap } from '../../../packages/types/src/roadmap.js';
import { ROLE_ROADMAPS as BASE_ROLE_ROADMAPS } from './roles.js';
import { SKILL_ROADMAPS as BASE_SKILL_ROADMAPS } from './skills.js';
import { EXPANDED_ROLE_ROADMAPS } from './roles-expanded.js';
import { CANONICAL_ITEMS } from '../items/index.js';
import { CANONICAL_RESOURCES, CANONICAL_ITEM_RESOURCE_MAPPINGS } from '../resources/index.js';
import { applyWave1RoadmapUpgrades } from './wave1-merge.js';
import { WAVE1_ROLE_UPGRADES } from './wave1-upgrades-roles.js';
import { WAVE1_SKILL_UPGRADES } from './wave1-upgrades-skills.js';

const lookup = {
  items: CANONICAL_ITEMS,
  resources: CANONICAL_RESOURCES,
  itemResourceMappings: CANONICAL_ITEM_RESOURCE_MAPPINGS,
};

export const ROLE_ROADMAPS: Roadmap[] = applyWave1RoadmapUpgrades(
  BASE_ROLE_ROADMAPS,
  WAVE1_ROLE_UPGRADES,
  lookup,
);
export const SKILL_ROADMAPS: Roadmap[] = applyWave1RoadmapUpgrades(
  BASE_SKILL_ROADMAPS,
  WAVE1_SKILL_UPGRADES,
  lookup,
);
export { EXPANDED_ROLE_ROADMAPS };

export const ALL_CANDIDATE_ROADMAPS: Roadmap[] = [
  ...ROLE_ROADMAPS,
  ...SKILL_ROADMAPS,
];

export const ALL_ROADMAPS = ALL_CANDIDATE_ROADMAPS;
