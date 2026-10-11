import {readFileSync} from 'node:fs';
import {validateRoadmapDataset,type RoadmapDataset} from '../../packages/types/src/roadmap.js';
export const ROADMAP_DATASET=JSON.parse(readFileSync(new URL('../../tasks/audits/roadmap-centric/CANONICAL-CORPUS.json',import.meta.url),'utf8')) as RoadmapDataset;
const errors=validateRoadmapDataset(ROADMAP_DATASET);if(errors.length)throw new Error(errors.join('\n'));
