import type { Roadmap } from '../../../packages/types/src/roadmap.js';
import { ROLE_ROADMAPS } from './roles.js';
import { SKILL_ROADMAPS } from './skills.js';
import { EXPANDED_ROLE_ROADMAPS } from './roles-expanded.js';

export { ROLE_ROADMAPS, SKILL_ROADMAPS, EXPANDED_ROLE_ROADMAPS };

export const ALL_CANDIDATE_ROADMAPS: Roadmap[] = [
  ...ROLE_ROADMAPS,
  ...SKILL_ROADMAPS,
];

export const ALL_ROADMAPS = ALL_CANDIDATE_ROADMAPS;
