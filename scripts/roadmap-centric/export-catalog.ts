import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildRoadmapCatalog, WAVE_A_SLUGS } from '../../data/canonical/build-catalog.js';
import { validateRoadmapDataset } from '../../packages/types/src/roadmap.js';
const dataset=buildRoadmapCatalog();
const errors=validateRoadmapDataset(dataset);if(errors.length)throw new Error(errors.join('\n'));
const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,value])=>[key,canonical(value)])):value;
const contentHash=createHash('sha256').update(JSON.stringify(canonical(dataset))).digest('hex');
if (process.argv.includes('--content-only')) {
  // Regenerate the runtime importer input; historical coverage evidence stays unchanged.
  writeFileSync('data/generated/CANONICAL-CORPUS.json', JSON.stringify(dataset, null, 2) + '\n');
  console.log(JSON.stringify({ contentHash, items: dataset.items.length, roadmaps: dataset.roadmaps.length, mode: 'content-only-export' }));
  process.exit(0);
}
const families = JSON.parse(readFileSync(new URL('../../data/canonical/coverage/family-crosswalk.json', import.meta.url), 'utf8')) as unknown[];
// Historical acceptance snapshots are never export destinations.
writeFileSync('data/generated/CANONICAL-CORPUS.json', JSON.stringify(dataset, null, 2) + '\n');
console.log(JSON.stringify({ contentHash, roadmaps: dataset.roadmaps.length,
  contentReady: dataset.roadmaps.filter(roadmap => WAVE_A_SLUGS.includes(roadmap.slug)).length,
  families: families.length, items: dataset.items.length }));
