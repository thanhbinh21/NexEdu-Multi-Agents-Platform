import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildRoadmapCatalog, WAVE_A_SLUGS, MASTER_PLAN_SLUGS } from '../../data/canonical/build-catalog.js';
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
const manifests=dataset.roadmaps.map(r=>({id:r.id,slug:r.slug,status:r.status,contentReady:WAVE_A_SLUGS.includes(r.slug),scope:r.scope,coverageManifest:r.coverageManifest,branches:r.branches,relations:r.relations}));
const previous=JSON.parse(readFileSync(new URL('../../data/canonical/coverage/family-crosswalk.json',import.meta.url),'utf8')) as {id:string;researchFamily:string;itemId:string;previousDisposition:string}[];
const families=previous.map(f=>{
  const mappings=dataset.roadmaps.flatMap(r=>[r.coverageManifest,...r.branches.map(b=>b.coverageManifest)].flatMap(m=>m.requirements.flatMap(q=>q.outcomes.flatMap(o=>o.mappings.filter(m=>m.itemId===f.itemId).map(m=>({roadmapId:r.id,requirementId:q.id,outcomeId:m.outcomeId,status:o.status}))))));
  return {...f,currentDisposition:dataset.items.some(i=>i.id===f.itemId)?'PARTIAL':'MISSING',mappings,rationale:'Historical family breadth is not equivalent to the bounded Wave A minimum. Accepted mappings apply only to their exact outcomes; no whole-family acceptance is inferred.'};
});
writeFileSync('tasks/audits/roadmap-centric/CANONICAL-CORPUS.json',JSON.stringify(dataset,null,2)+'\n');
writeFileSync('data/generated/CANONICAL-CORPUS.json',JSON.stringify(dataset,null,2)+'\n');
writeFileSync('tasks/audits/roadmap-centric/WAVE-A-COVERAGE.json',JSON.stringify({contentHash,evidenceType:'TECHNICAL_DEVELOPMENT',contentReady:true,humanValidation:'PENDING',counts:{totalRoadmaps:dataset.roadmaps.length,masterPlanRoadmaps:dataset.roadmaps.filter(r=>MASTER_PLAN_SLUGS.includes(r.slug)).length,expandedTestingRoadmaps:dataset.roadmaps.filter(r=>!MASTER_PLAN_SLUGS.includes(r.slug)).length,items:dataset.items.length},roadmaps:manifests,families},null,2)+'\n');
writeFileSync('data/generated/WAVE-A-COVERAGE.json',JSON.stringify({contentHash,evidenceType:'TECHNICAL_DEVELOPMENT',contentReady:true,humanValidation:'PENDING',counts:{totalRoadmaps:dataset.roadmaps.length,masterPlanRoadmaps:dataset.roadmaps.filter(r=>MASTER_PLAN_SLUGS.includes(r.slug)).length,expandedTestingRoadmaps:dataset.roadmaps.filter(r=>!MASTER_PLAN_SLUGS.includes(r.slug)).length,items:dataset.items.length},roadmaps:manifests,families},null,2)+'\n');
console.log(JSON.stringify({contentHash,roadmaps:manifests.length,contentReady:manifests.filter(m=>m.contentReady).length,families:families.length,items:dataset.items.length}));
