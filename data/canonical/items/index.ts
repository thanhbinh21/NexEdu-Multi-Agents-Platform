import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
import { CANDIDATE_ITEMS_PART1 } from './part1-frontend-backend.js';
import { CANDIDATE_ITEMS_PART2 } from './part2-backend-data.js';
import { CANDIDATE_ITEMS_PART3 } from './part3-devops-cloud.js';
import { CANDIDATE_ITEMS_PART4 } from './part4-aiml-security-qa.js';
import { GRAPHQL_ITEMS } from './graphql.js';

export {
  CANDIDATE_ITEMS_PART1,
  CANDIDATE_ITEMS_PART2,
  CANDIDATE_ITEMS_PART3,
  CANDIDATE_ITEMS_PART4,
};

export const CANDIDATE_ITEMS: RoadmapItem[] = [
  ...CANDIDATE_ITEMS_PART1,
  ...CANDIDATE_ITEMS_PART2,
  ...CANDIDATE_ITEMS_PART3,
  ...CANDIDATE_ITEMS_PART4,
  ...GRAPHQL_ITEMS,
];

export const CANONICAL_ITEMS = CANDIDATE_ITEMS;
