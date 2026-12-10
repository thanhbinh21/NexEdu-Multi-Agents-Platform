import { CANDIDATE_SOURCES as BASE_SOURCES } from './sources.js';
import { ENRICHMENT_PART2_SOURCES } from './enrichment-part2.js';
import { CANDIDATE_SOURCES_PART34 } from './enrichment-part34.js';
import { ENRICHMENT_PART1_SOURCES } from './enrichment-part1.js';
import { ENRICHMENT_PART4_REVIEW_SOURCES } from './enrichment-part4-review.js';
import { ENRICHMENT_PART3_REVIEW_SOURCES } from './enrichment-part3-review.js';
import { ENRICHMENT_PART4_FINAL_SOURCES } from './enrichment-part4-final.js';
import { ENRICHMENT_STATISTICS_SOURCES } from './enrichment-statistics.js';
import { ENRICHMENT_MOBILE_SOURCES } from './enrichment-mobile.js';
import { ENRICHMENT_PROGRAMMING_SOURCES } from './enrichment-programming.js';
import { GRAPHQL_SOURCES } from './enrichment-graphql.js';
import { DEMO_ENRICHMENT_SOURCES } from './enrichment-demo.js';
import { WAVE1_ENRICHMENT_SOURCES } from './enrichment-wave1.js';

export const CANDIDATE_SOURCES = [...BASE_SOURCES, ...ENRICHMENT_PART1_SOURCES, ...ENRICHMENT_PART2_SOURCES, ...CANDIDATE_SOURCES_PART34, ...ENRICHMENT_PART4_REVIEW_SOURCES, ...ENRICHMENT_PART3_REVIEW_SOURCES, ...ENRICHMENT_PART4_FINAL_SOURCES, ...ENRICHMENT_STATISTICS_SOURCES, ...ENRICHMENT_MOBILE_SOURCES, ...ENRICHMENT_PROGRAMMING_SOURCES, ...GRAPHQL_SOURCES, ...DEMO_ENRICHMENT_SOURCES, ...WAVE1_ENRICHMENT_SOURCES];

export const CANONICAL_SOURCES = CANDIDATE_SOURCES;
