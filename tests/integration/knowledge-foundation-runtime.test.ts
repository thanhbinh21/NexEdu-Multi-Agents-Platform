import { beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { KNOWLEDGE_FOUNDATION_DATASET as dataset } from '../../scripts/knowledge-foundation/dataset.js';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';

const gateway='http://localhost:8000';
const tokens:Record<string,string>={};
async function request(path:string,method='GET',body?:unknown,actor?:string,extra:Record<string,string>={}){
  const response=await fetch(`${gateway}${path}`,{method,headers:{'Content-Type':'application/json',...(actor?{Authorization:`Bearer ${tokens[actor]}`}:{ }),...extra},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(180_000)});
  return {status:response.status,body:await response.json()};
}
const state=async()=>{const response=await request('/course/api/admin/knowledge/state','GET',undefined,'admin');expect(response.status).toBe(200);return response.body.data;};

describe.runIf(process.env.KNOWLEDGE_RUNTIME_TEST==='true')('Knowledge Foundation through normal Gateway development runtime',()=>{
  beforeAll(async()=>{
    if(process.env.NODE_ENV==='test')process.env.NODE_ENV='development';
    loadDevelopmentIdentityEnv();
    await resolveAndVerifyDevelopmentTargets(['auth','course']);
    const actors=resolveDevelopmentIdentities();
    for(const [key,actor] of [['admin',actors.find(a=>a.role==='ADMIN')!],['learner',actors.find(a=>a.role==='STUDENT')!],['creator',actors.find(a=>a.role==='INSTRUCTOR')!],['importer',{email:'knowledge-importer@nexedu.test',password:actors[0].password}],['reviewer',{email:'knowledge-reviewer@nexedu.test',password:actors[0].password}]] as const){
      const login=await request('/auth/login','POST',{email:actor.email,password:actor.password});
      expect(login.status).toBe(200);tokens[key]=login.body.data.accessToken;
    }
  },60_000);
  it('serves all four tiers and answered free Units without a login or Creator course',async()=>{
    const result=await request('/course/api/public/knowledge/nodes');expect(result.status).toBe(200);
    expect(result.body.data.nodes).toHaveLength(dataset.nodes.length);
    expect(new Set(result.body.data.nodes.map((node:{kind:string})=>node.kind))).toEqual(new Set(['ROLE','SKILL','MODULE','UNIT']));
    const unit=await request('/course/api/public/knowledge/nodes/unit.sql');expect(unit.status).toBe(200);
    expect(unit.body.data.content.reviewQuestions.every((q:{answer:string,explanation:string})=>q.answer&&q.explanation)).toBe(true);
    expect(unit.body.data.graphRevision).toBeGreaterThan(0);
    const searched=await request('/course/api/public/knowledge/nodes?kind=UNIT&q=SQL');expect(searched.body.data.nodes.map((n:{id:string})=>n.id)).toContain('unit.sql');
  });
  it('resolves curated sources for all 22 free Units with language and scoped coverage',async()=>{
    for(const node of dataset.nodes.filter(node=>node.kind==='UNIT')){
      const result=await request(`/course/api/public/knowledge/nodes/${node.id}`);
      expect(result.status).toBe(200);
      const published=result.body.data;
      expect(published.content.learningReferences).toEqual(node.content!.learningReferences);
      for(const ref of published.content.learningReferences){
        const source=published.sources.find((source:{id:string})=>source.id===ref.sourceId);
        expect(source).toMatchObject({category:'KNOWLEDGE'});
        expect(source.language).toMatch(/^(vi|en)$/);
      }
      expect(published.sources.every((source:{category?:string})=>source.category!=='FRAMEWORK')).toBe(true);
    }
  },120_000);
  it.each(['Java','Go','Python','TypeScript','C#'])('expands Backend %s with a single reusable Unit identity',async track=>{
    const result=await request(`/course/api/public/knowledge/nodes/role.backend-developer/expand?technology=${encodeURIComponent(track)}`);expect(result.status).toBe(200);
    expect(result.body.data.unitIds).toContain('unit.sql');
    expect(new Set(result.body.data.unitIds).size).toBe(result.body.data.unitIds.length);
    if(track!=='TypeScript')expect(result.body.data.unitIds).not.toContain('unit.nodejs-backend-fundamentals');
  });
  it('rejects anonymous writes and forged learner Admin headers',async()=>{
    expect((await request('/course/api/admin/knowledge/state')).status).toBe(401);
    expect((await request('/course/api/admin/knowledge/state','GET',undefined,'learner',{'x-user-role':'ADMIN','x-user-id':'nexedu-canonical-admin'})).status).toBe(403);
    expect((await request('/course/api/admin/knowledge/state','GET',undefined,'creator')).status).toBe(403);
  });
  it('supports draft edit/CAS/review isolation/archive while preserving the active corpus',async()=>{
    const id=`role.acceptance-${Date.now().toString(36)}`;
    const document={id,kind:'ROLE',title:`Development acceptance ${id}`,summary:'Technical lifecycle fixture; not published as career guidance.',domains:['development'],technologies:[],language:'en',competency:['Verify editorial lifecycle']};
    let created=false;
    try{
      let graph=await state();
      const create=await request('/course/api/admin/knowledge/nodes','POST',{id,kind:'ROLE',document,expectedGraphRevision:graph.revision},'importer');expect(create.status).toBe(201);created=true;
      expect((await request(`/course/api/public/knowledge/nodes/${id}`)).status).toBe(404);
      const stale=await request(`/course/api/admin/knowledge/nodes/${id}/draft`,'PUT',{document,expectedGraphRevision:graph.revision},'importer');expect(stale.status).toBe(409);
      graph=await state();
      const edit=await request(`/course/api/admin/knowledge/nodes/${id}/draft`,'PUT',{document:{...document,summary:'Edited technical fixture, with no educational publication claim.'},expectedGraphRevision:graph.revision},'importer');expect(edit.status).toBe(200);
      graph=await state();
      expect((await request('/course/api/admin/knowledge/publish','POST',{expectedGraphRevision:graph.revision},'admin')).status).toBe(409);
      expect((await request('/course/api/admin/knowledge/review','POST',{expectedGraphRevision:graph.revision,decision:'APPROVED',note:'Attempted self-review must fail.'},'importer')).status).toBe(403);
      const invalid=await request('/course/api/admin/knowledge/relationships','POST',{expectedGraphRevision:graph.revision,relationship:{id:'rel.acceptance-invalid',sourceId:id,targetId:'unit.sql',type:'Contains',optional:false,order:0,context:'Invalid skipped tier'}},'importer');expect(invalid.status).toBe(400);
    }finally{
      if(created){const graph=await state();expect((await request(`/course/api/admin/knowledge/nodes/${id}/archive`,'POST',{expectedGraphRevision:graph.revision,reason:'Development technical fixture complete; no published content.'},'importer')).status).toBe(200);}
    }
    const graph=await state();
    expect((await request('/course/api/admin/knowledge/review','POST',{expectedGraphRevision:graph.revision,decision:'APPROVED',note:'Technical lifecycle fixture archived; canonical dataset content and relationships unchanged from independently reviewed source.'},'reviewer')).status).toBe(200);
    expect((await request('/course/api/admin/knowledge/publish','POST',{expectedGraphRevision:graph.revision},'admin')).status).toBe(200);
    expect((await request('/course/api/admin/knowledge/publish','POST',{expectedGraphRevision:graph.revision},'admin')).status).toBe(200);
    expect((await request('/course/api/public/knowledge/nodes')).body.data.nodes).toHaveLength(dataset.nodes.length);
  },180_000);
});
