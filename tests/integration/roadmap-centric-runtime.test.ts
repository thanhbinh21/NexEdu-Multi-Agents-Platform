import { beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import { validateRoadmapDataset, publicRoadmapDataset, type RoadmapDataset, type RoadmapAdminState } from '../../packages/types/src/roadmap.js';
import {ROADMAP_DATASET} from '../../data/canonical/dataset.js';
const tokens: Record<string,string>={};
async function request(path:string,method='GET',body?:unknown,actor?:string,extra:Record<string,string>={}) {
 const response=await fetch(`http://localhost:8000${path}`,{method,headers:{'Content-Type':'application/json',...(actor?{Authorization:`Bearer ${tokens[actor]}`} : {}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
 return {status:response.status,body:await response.json()};
}
const state=async():Promise<RoadmapAdminState>=>{const r=await request('/course/api/admin/roadmaps/state','GET',undefined,'editor');expect(r.status).toBe(200);return r.body.data;};
const progress=async(id:string)=>{const r=await request(`/learning/api/roadmap-progress/${id}`,'GET',undefined,'learner');expect(r.status).toBe(200);return r.body.data;};
describe.runIf(process.env.ROADMAP_RUNTIME_TEST==='true')('canonical Roadmap through development Kong/Neon',()=>{
 beforeAll(async()=>{
  process.env.NODE_ENV='development';loadDevelopmentIdentityEnv();await resolveAndVerifyDevelopmentTargets(['auth','course','learning']);const identities=resolveDevelopmentIdentities();
  for(const [name,actor] of [['learner',identities.find(i=>i.role==='STUDENT')!],['editor',{email:identities.find(i=>i.role==='ADMIN'&&i.id==='nexedu-canonical-admin')!.email,password:identities[0].password}],['reviewer',{email:'knowledge-reviewer@nexedu.test',password:identities[0].password}]] as const){const login=await request('/auth/login','POST',{email:actor.email,password:actor.password});expect(login.status).toBe(200);tokens[name]=login.body.data.accessToken;}
 },90000);
 it('serves shared core and reviewed free resources on six minimum routes',async()=>{
  const catalog=await request('/course/api/public/roadmaps');expect(catalog.status).toBe(200);expect(validateRoadmapDataset(catalog.body.data.dataset)).toEqual([]);expect(catalog.body.data.dataset).toEqual(publicRoadmapDataset(ROADMAP_DATASET));expect(catalog.body.data.dataset.roadmaps).toHaveLength(45);expect((await state()).dataset).toEqual(ROADMAP_DATASET);
  for(const slug of ['security-engineer','golang','rag-systems']){expect((await request(`/course/api/public/roadmaps/${slug}`)).status).toBe(404);expect((await request(`/learning/api/roadmap-progress/roadmap.${slug}`,'GET',undefined,'learner')).status).toBe(404);}
  for(const slug of ['backend','java','spring-boot','sql','git-github','networking']){const r=await request(`/course/api/public/roadmaps/${slug}`);expect(r.status).toBe(200);expect(r.body.data.roadmap.coverageManifest.requirements.every((q:any)=>q.status==='ACCEPTED')).toBe(true);for(const item of r.body.data.items){const v=await request(`/course/api/public/roadmap-items/${item.id}`);expect(v.status).toBe(200);expect(v.body.data.resources.some((r:any)=>r.access==='FREE')).toBe(true);}}
 },90000);
 it('rejects unauthenticated, forged and non-admin editorial writes',async()=>{
  expect((await request('/course/api/admin/roadmaps/state')).status).toBe(401);
  expect((await request('/course/api/admin/roadmaps/state','GET',undefined,'learner',{'x-user-role':'ADMIN','x-user-id':'forged-admin'})).status).toBe(403);
  expect((await request('/course/internal/roadmaps/snapshot')).status).not.toBe(200);
 });
 it('uses stable shared progress IDs and rejects stale CAS/invalid choices',async()=>{
  const before=await progress('roadmap.backend');const stale=await progress('roadmap.java');
  try{
   const update=await request('/learning/api/roadmap-progress/roadmap.backend','PUT',{expectedRevision:before.revision,itemId:'java-fundamentals',status:'REVIEWED',cursorItemId:'java-fundamentals',choices:{'backend.implementation-track':'backend.java'}},'learner');expect(update.status).toBe(200);expect(update.body.data).toMatchObject({evidenceType:'SELF_REPORTED',affectsMastery:false});
   expect((await progress('roadmap.java')).statuses['java-fundamentals']).toBe('REVIEWED');
   expect((await request('/learning/api/roadmap-progress/roadmap.java','PUT',{expectedRevision:stale.revision,itemId:'java-fundamentals',status:'COMPLETED'},'learner')).status).toBe(409);
   const current=await progress('roadmap.backend');expect((await request('/learning/api/roadmap-progress/roadmap.backend','PUT',{expectedRevision:current.revision,choices:{'backend.implementation-track':'absent'}},'learner')).status).toBe(400);
  }finally{const current=await progress('roadmap.backend');expect((await request('/learning/api/roadmap-progress/roadmap.backend','PUT',{expectedRevision:current.revision,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],cursorItemId:before.cursorItemId,choices:before.choices},'learner')).status).toBe(200);}
 },90000);
 it('CRUDs canonical data, keeps draft private, binds independent review and restores the seed',async()=>{
  const baseline=await state();const original:RoadmapDataset=structuredClone(baseline.dataset);
  const publicBefore=(await request('/course/api/public/roadmaps')).body.data;
  const draft=structuredClone(original);draft.roadmaps[0].description+=' Technical development fixture.';
  const save=async(data:RoadmapDataset)=>{const current=await state();const result=await request('/course/api/admin/roadmaps/draft','PUT',{dataset:data,expectedRevision:current.revision},'editor');expect(result.status).toBe(200);return result.body.data as RoadmapAdminState;};
  const publish=async()=>{const current=await state();expect((await request('/course/api/admin/roadmaps/review','POST',{expectedRevision:current.revision,note:'Independent actor technical/development review of exact canonical draft.'},'reviewer')).status).toBe(200);expect((await request('/course/api/admin/roadmaps/publish','POST',{expectedRevision:current.revision},'editor')).status).toBe(200);};
  try{
   let saved=await save(draft);expect((await request('/course/api/public/roadmaps')).body.data).toEqual(publicBefore);
   expect((await request('/course/api/admin/roadmaps/draft','PUT',{dataset:original,expectedRevision:baseline.revision},'editor')).status).toBe(409);
   expect((await request('/course/api/admin/roadmaps/draft','PUT',{dataset:{id:'invalid'},expectedRevision:saved.revision},'editor')).status).toBe(400);
   expect((await request('/course/api/admin/roadmaps/review','POST',{expectedRevision:saved.revision,note:'Forbidden self review'},'editor')).status).toBe(403);
   expect((await request('/course/api/admin/roadmaps/review','POST',{expectedRevision:saved.revision,note:'Technical review before edit invalidation'},'reviewer')).status).toBe(200);
   saved=await save(draft);expect(saved.status).toBe('DRAFT');expect((await request('/course/api/admin/roadmaps/publish','POST',{expectedRevision:saved.revision},'editor')).status).toBe(409);
   const source=draft.sources[0];draft.items.push({id:'test.r1.canonical-item',title:'Development CRUD Item',summary:'Technical fixture only',content:{scope:'Bounded technical edit scenario',inScope:['One teaching outcome'],outOfScope:['Human validation'],outcomes:[{id:'test.r1.outcome',description:'Explain a bounded behavior'}],coreIdeas:[{id:'test.r1.idea',title:'Teaching idea',explanation:'This content is a development fixture for CRUD, not a learning effectiveness claim.',sourceIds:[source.id],outcomeIds:['test.r1.outcome']}],sourceIds:[source.id]},provenance:{derivation:'NEXEDU_AUTHORED',topic:'Development CRUD',sourceIds:[source.id],accessedAt:source.accessedAt,sourceRevision:'Technical scenario',editorId:'development-editor'}});
   const route=draft.roadmaps.find(r=>r.slug==='java')!;route.placements.push({id:'test.r1.placement',itemId:'test.r1.canonical-item',groupId:route.groups[0].id,order:100,importance:'OPTIONAL',context:'Development public Item fixture'});
   await save(draft);await publish();expect((await request('/course/api/public/roadmap-items/test.r1.canonical-item')).status).toBe(200);
   draft.items=draft.items.filter(i=>i.id!=='test.r1.canonical-item');route.placements=route.placements.filter(p=>p.id!=='test.r1.placement');await save(draft);await publish();expect((await request('/course/api/public/roadmap-items/test.r1.canonical-item')).status).toBe(404);
  }finally{await save(original);await publish();expect((await request('/course/api/public/roadmaps')).body.data).toEqual(publicBefore);}
 },90000);
});
