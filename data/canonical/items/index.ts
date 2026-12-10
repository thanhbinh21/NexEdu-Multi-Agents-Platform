import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
import { CANDIDATE_ITEMS_PART1 } from './part1-frontend-backend.js';
import { CANDIDATE_ITEMS_PART2 } from './part2-backend-data.js';
import { CANDIDATE_ITEMS_PART3 } from './part3-devops-cloud.js';
import { CANDIDATE_ITEMS_PART4 } from './part4-aiml-security-qa.js';
import { GRAPHQL_ITEMS } from './graphql.js';
import { WAVE1_FRONTEND_ITEMS } from './wave1-frontend.js';
import { WAVE1_BACKEND_ITEMS } from './wave1-backend.js';
import { WAVE1_DEVOPS_CLOUD_ITEMS } from './wave1-devops-cloud.js';
import { WAVE1_DATA_AI_QA_ITEMS } from './wave1-data-ai-qa.js';
import { applyWave1ItemEnrichments } from './wave1-merge.js';
import { WAVE1_ENRICH_PART1 } from './wave1-enrich-part1.js';
import { WAVE1_ENRICH_PART2 } from './wave1-enrich-part2.js';
import { WAVE1_ENRICH_PART3 } from './wave1-enrich-part3.js';
import { WAVE1_ENRICH_PART4 } from './wave1-enrich-part4.js';

export {
  CANDIDATE_ITEMS_PART1,
  CANDIDATE_ITEMS_PART2,
  CANDIDATE_ITEMS_PART3,
  CANDIDATE_ITEMS_PART4,
};

const BASE_CANDIDATE_ITEMS: RoadmapItem[] = [
  ...CANDIDATE_ITEMS_PART1,
  ...CANDIDATE_ITEMS_PART2,
  ...CANDIDATE_ITEMS_PART3,
  ...CANDIDATE_ITEMS_PART4,
  ...GRAPHQL_ITEMS,
  ...WAVE1_FRONTEND_ITEMS,
  ...WAVE1_BACKEND_ITEMS,
  ...WAVE1_DEVOPS_CLOUD_ITEMS,
  ...WAVE1_DATA_AI_QA_ITEMS,
];

export const CANDIDATE_ITEMS: RoadmapItem[] = applyWave1ItemEnrichments(BASE_CANDIDATE_ITEMS, [
  ...WAVE1_ENRICH_PART1,
  ...WAVE1_ENRICH_PART2,
  ...WAVE1_ENRICH_PART3,
  ...WAVE1_ENRICH_PART4,
]);

export const CANONICAL_ITEMS = CANDIDATE_ITEMS;
