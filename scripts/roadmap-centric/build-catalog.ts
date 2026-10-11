import {validateRoadmapDataset,type RoadmapDataset} from '../../packages/types/src/roadmap.js';
import {CANDIDATE_ITEMS} from './candidate-items.js';
import {ALL_CANDIDATE_ROADMAPS} from './candidate-roadmaps.js';
import {CANDIDATE_SOURCES} from './candidate-sources.js';
import {ROADMAP_RESOURCES} from './resources.js';
import {ITEM_RESOURCE_MAPPINGS} from './resource-mappings.js';
export const WAVE_A_SLUGS=['backend','java','spring-boot','sql','git-github','networking'];
export const MASTER_PLAN_SLUGS=['ai-ml-engineer','backend','data-engineer','devops','docker','frontend','full-stack','git-github','java','javascript','kubernetes','linux','networking','nodejs','python','qa','react','spring-boot','sql','typescript'];
/** Compile canonical source modules without conversion, inference or review promotion. */
export function buildRoadmapCatalog():RoadmapDataset {
 const dataset:RoadmapDataset=structuredClone({id:'nexedu-roadmaps',items:CANDIDATE_ITEMS,roadmaps:ALL_CANDIDATE_ROADMAPS,sources:CANDIDATE_SOURCES,resources:ROADMAP_RESOURCES,itemResourceMappings:ITEM_RESOURCE_MAPPINGS});
 dataset.roadmaps.sort((a,b)=>a.slug.localeCompare(b.slug));
 const errors=validateRoadmapDataset(dataset);if(errors.length)throw new Error(errors.join('\n'));
 return dataset;
}
