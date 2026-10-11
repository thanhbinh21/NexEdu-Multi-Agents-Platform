import { readFileSync, existsSync } from 'node:fs';
import { validateRoadmapDataset, type RoadmapDataset } from '../../packages/types/src/roadmap.js';

function loadDataset(): RoadmapDataset {
  const generatedUrl = new URL('../generated/CANONICAL-CORPUS.json', import.meta.url);
  const auditUrl = new URL('../../tasks/audits/roadmap-centric/CANONICAL-CORPUS.json', import.meta.url);
  const targetUrl = existsSync(generatedUrl) ? generatedUrl : auditUrl;
  return JSON.parse(readFileSync(targetUrl, 'utf8')) as RoadmapDataset;
}

export const ROADMAP_DATASET = loadDataset();
const errors = validateRoadmapDataset(ROADMAP_DATASET);
if (errors.length) throw new Error(errors.join('\n'));
