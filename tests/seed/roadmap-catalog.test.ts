import {describe,it,expect} from 'vitest';
import {buildRoadmapCatalog,WAVE_A_SLUGS,MASTER_PLAN_SLUGS} from '../../scripts/roadmap-centric/build-catalog.js';
import {ROADMAP_DATASET} from '../../scripts/roadmap-centric/dataset.js';
import {validateRoadmapDataset,roadmapNextItem,publicRoadmapDataset} from '../../packages/types/src/roadmap.js';
import {CANDIDATE_ITEMS} from '../../scripts/roadmap-centric/candidate-items.js';
describe('canonical Roadmap seed',()=>{
  it('rejects ambiguous public routes and invalid optional learning evidence',()=>{
    const data=buildRoadmapCatalog();
    const supported=structuredClone(data);supported.roadmaps.find(r=>r.slug==='backend')!.status='SUPPORTED';expect(validateRoadmapDataset(supported)).toContain('Supported roadmap offers unsupported branch: roadmap.backend/backend.java');
    supported.roadmaps.find(r=>r.slug==='backend')!.branches[0].status='SUPPORTED';expect(validateRoadmapDataset(supported)).toEqual([]);
    supported.roadmaps.find(r=>r.slug==='backend')!.placements.push({id:'extra.required',itemId:'rust-traits-error-handling',groupId:'foundation',order:100,importance:'REQUIRED',context:'Uncovered extension'});expect(validateRoadmapDataset(supported).some(e=>e.startsWith('Supported route has unready Item outcome:'))).toBe(true);
    const obsolete=structuredClone(data);Object.assign(obsolete.roadmaps[0],{contentRevision:1});expect(validateRoadmapDataset(obsolete)).toContain('Obsolete Roadmap field: contentRevision');
    const duplicate=structuredClone(data);duplicate.roadmaps[1].slug=duplicate.roadmaps[0].slug;expect(validateRoadmapDataset(duplicate)).toContain('Duplicate roadmap slug');
    const question=structuredClone(data),item=question.items[0];
    item.content.reviewQuestions=[{id:'check',prompt:'Reason about the concept',answer:'An explanation',explanation:'A supported explanation',coreIdeaIds:[item.content.coreIdeas[0].id],options:['First','Second'],correctOption:2}];
    expect(validateRoadmapDataset(question)).toContain(`Invalid questions: ${item.id}`);
    item.content.reviewQuestions[0].correctOption=0;expect(validateRoadmapDataset(question)).toEqual([]);
    item.content.learningReferences=[{sourceId:item.content.sourceIds[0],supports:'This idea',coreIdeaIds:['unknown.idea']}];expect(validateRoadmapDataset(question)).toContain(`Invalid learning references: ${item.id}`);
  });
  it('builds one catalog with all six complete minimum mappings and shared Backend branch closure',()=>{
    const data=buildRoadmapCatalog();expect(validateRoadmapDataset(data)).toEqual([]);expect(data).toEqual(ROADMAP_DATASET);expect(data.roadmaps).toHaveLength(70);
    expect(data.roadmaps.filter(r=>MASTER_PLAN_SLUGS.includes(r.slug))).toHaveLength(20);expect(data.roadmaps.filter(r=>!MASTER_PLAN_SLUGS.includes(r.slug))).toHaveLength(50);
    const visible=publicRoadmapDataset(data);expect(visible.roadmaps).toHaveLength(20);expect(visible.roadmaps.every(r=>r.status==='PREVIEW')).toBe(true);expect(validateRoadmapDataset(visible)).toEqual([]);
    expect(data.items.find(i=>i.id==='data-modeling-fundamentals')!.content.coreIdeas.find(i=>i.id==='dm.tradeoffs')!.outcomeIds).toEqual(['data-modeling-fundamentals.outcome.4']);
    expect(data.itemResourceMappings.find(m=>m.itemId==='linux-fundamentals'&&m.resourceId==='resource.src.linux-resolv')!.outcomeIds).toEqual(['linux-fundamentals.outcome.3']);
    expect(new Set(data.items.map(i=>JSON.stringify(i.content.coreIdeas.map(c=>c.explanation)))) .size).toBe(data.items.length);
    for(const candidate of CANDIDATE_ITEMS.filter(i=>i.content.examples||i.content.reviewQuestions)){const item=data.items.find(i=>i.id===candidate.id)!;expect(item.content).toEqual(candidate.content);}
    for(const slug of WAVE_A_SLUGS){const roadmap=data.roadmaps.find(r=>r.slug===slug)!;for(const r of roadmap.coverageManifest.requirements)for(const o of r.outcomes){expect(o.mappings.length).toBeGreaterThan(0);for(const m of o.mappings)expect(data.items.find(i=>i.id===m.itemId)!.content.coreIdeas.filter(i=>m.coreIdeaIds.includes(i.id)).every(i=>i.outcomeIds.includes(m.outcomeId))).toBe(true);}}
    const backend=data.roadmaps.find(r=>r.slug==='backend')!;
    expect(backend.branches[0].coverageManifest.requirements.some(r=>r.id==='spring.mvc-validation')).toBe(true);
    expect(backend.placements.some(p=>p.itemId==='spring-boot-web'&&p.branchId==='backend.java')).toBe(true);
    expect(backend.placements.some(p=>p.itemId==='sql-transactions'&&p.branchId==='backend.java')).toBe(true);
    const java=data.roadmaps.find(r=>r.slug==='java')!;
    expect(java.coverageManifest.requirements.find(r=>r.id==='io')!.outcomes[0].mappings[0]).toMatchObject({itemId:'java-io-streams',outcomeId:'java-io-streams.outcome.io',coreIdeaIds:['jios.io-boundaries']});
    const bad=structuredClone(data);bad.roadmaps[0].coverageManifest.requirements[0].outcomes[0].mappings[0].outcomeId='unrelated';expect(validateRoadmapDataset(bad)).not.toEqual([]);
    expect(roadmapNextItem(backend,{}, {},'spring-boot-web')).toBe('programming-foundations');
    expect(roadmapNextItem(backend,{}, {'backend.implementation-track':'backend.java'},'spring-boot-web')).toBe('spring-boot-web');
    expect(data.items.find(i=>i.id==='cicd-pipeline-design')!.content.coreIdeas.find(i=>i.id==='cicd.dependency-cache')!.outcomeIds).toContain('cicd.outcome.caching');
    expect(data.items.find(i=>i.id==='networking-fundamentals')!.content.coreIdeas.find(i=>i.id==='network.request-diagnosis')!.outcomeIds).toEqual(['networking-fundamentals.outcome.request-trace']);
    const noResource=structuredClone(data);noResource.resources.find(r=>r.id===java.coverageManifest.requirements[0].outcomes[0].mappings[0].resourceIds[0])!.reviewStatus='PENDING';expect(validateRoadmapDataset(noResource)).not.toEqual([]);
    const noCandidate=structuredClone(data);noCandidate.roadmaps.find(r=>r.slug==='backend')!.choiceSets[0].candidates.push({id:'missing.choice',kind:'ITEM',itemId:'java-io-streams'});expect(validateRoadmapDataset(noCandidate)).not.toEqual([]);
  });
});
