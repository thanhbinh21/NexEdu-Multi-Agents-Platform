import { beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import type { KnowledgeCreatorResourceOption, KnowledgeResourceMappingDto } from '@lms/types';

const gateway='http://localhost:8000';
const tokens:Record<string,string>={};
async function request(path:string,method='GET',body?:unknown,actor?:string){
  const response=await fetch(`${gateway}${path}`,{method,headers:{'Content-Type':'application/json',...(actor?{Authorization:`Bearer ${tokens[actor]}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(60_000)});
  return {status:response.status,body:await response.json()};
}
const creatorPath='/course/api/creator/knowledge';
const adminPath='/course/api/admin/knowledge';

describe.runIf(process.env.KNOWLEDGE_RUNTIME_TEST==='true')('Creator resource mapping through normal development Gateway',()=>{
  let options:KnowledgeCreatorResourceOption[]=[];
  let versionId='';
  beforeAll(async()=>{
    if(process.env.NODE_ENV==='test')process.env.NODE_ENV='development';
    loadDevelopmentIdentityEnv();
    await resolveAndVerifyDevelopmentTargets(['auth','course']);
    for(const actor of resolveDevelopmentIdentities()){
      const response=await request('/auth/login','POST',{email:actor.email,password:actor.password});
      expect(response.status).toBe(200);tokens[actor.role]??=response.body.data.accessToken;
    }
    const courses=await request('/course/api/instructor/courses','GET',undefined,'INSTRUCTOR');
    expect(courses.status).toBe(200);
    // Reuse owned development content; this test does not publish or alter a Course.
    for(const course of courses.body.data.filter((c:{status:string,activeVersionId:string})=>c.status==='PUBLISHED'&&c.activeVersionId)){
      const response=await request(`${creatorPath}/resources?courseId=${course.id}&courseVersionId=${course.activeVersionId}`,'GET',undefined,'INSTRUCTOR');
      expect(response.status).toBe(200);
      const available=response.body.data as KnowledgeCreatorResourceOption[];
      if(available.some(option=>option.source.kind==='RESOURCE')){options=available;versionId=course.activeVersionId;break;}
    }
    expect(options.map(option=>option.source.kind)).toEqual(expect.arrayContaining(['COURSE','SECTION','LESSON','RESOURCE']));
  },90_000);

  it('rejects anonymous/learner mutations and ambiguous or missing exact-version sources',async()=>{
    expect((await request(`${creatorPath}/mappings`)).status).toBe(401);
    expect((await request(`${creatorPath}/mappings`,'GET',undefined,'STUDENT')).status).toBe(403);
    expect((await request(`${adminPath}/mappings`,'GET',undefined,'INSTRUCTOR')).status).toBe(403);
    const input={source:{kind:'COURSE',courseVersionId:versionId},targetNodeId:'unit.http-api-fundamentals',targetKind:'UNIT',coverage:'PARTIAL',context:'Development mapping acceptance'};
    expect((await request(`${creatorPath}/mappings`,'POST',{...input,source:{...input.source,resourceKey:'ambiguous'}},'INSTRUCTOR')).status).toBe(400);
    expect((await request(`${creatorPath}/mappings`,'POST',{...input,source:{kind:'LESSON',courseVersionId:versionId,lessonVersionId:'00000000-0000-4000-8000-000000000000'}},'INSTRUCTOR')).status).toBe(404);
    expect((await request(`${creatorPath}/mappings`,'POST',{...input,targetNodeId:'role.backend-developer',targetKind:'ROLE'},'INSTRUCTOR')).status).toBe(400);
  });

  it.each(['COURSE','SECTION','LESSON','RESOURCE'] as const)('proposes, reviews, corrects and withdraws %s without exposing content',async kind=>{
    const option=options.find(option=>option.source.kind===kind)!;
    const coverage=kind==='COURSE'?'FULL':kind==='SECTION'?'PARTIAL':kind==='LESSON'?'CONTEXT':'FULL';
    let mapping:KnowledgeResourceMappingDto|undefined;
    const input={source:option.source,targetNodeId:'unit.http-api-fundamentals',targetKind:'UNIT',coverage,context:`Bounded development ${kind} mapping; supplementary only.`};
    try{
      const previous=await request(`${creatorPath}/mappings?courseVersionId=${versionId}`,'GET',undefined,'INSTRUCTOR');
      expect(previous.status).toBe(200);
      const reusable=(previous.body.data as KnowledgeResourceMappingDto[]).find(row=>row.targetNodeId===input.targetNodeId&&Object.entries(option.source).every(([key,value])=>(row.source as unknown as Record<string,unknown>)[key]===value)&&/^Bounded development|^Corrected development/.test(row.context));
      const result=reusable
        ? await request(`${creatorPath}/mappings/${reusable.id}`,'PUT',{...input,expectedRevision:reusable.revision},'INSTRUCTOR')
        : await request(`${creatorPath}/mappings`,'POST',input,'INSTRUCTOR');
      expect(result.status).toBe(reusable?200:201);mapping=result.body.data;
      expect(mapping!.status).toBe('PROPOSED');expect(mapping!.coverage).toBe(coverage);
      const publicBefore=await request('/course/api/public/knowledge/nodes/unit.http-api-fundamentals/resources');
      expect(publicBefore.status).toBe(200);expect(publicBefore.body.data.some((row:{id:string})=>row.id===mapping!.id)).toBe(false);
      const stale=await request(`${adminPath}/mappings/${mapping!.id}/review`,'POST',{expectedRevision:mapping!.revision+1,decision:'APPROVE',reason:'Technical review stale check'},'ADMIN');
      expect(stale.status).toBe(409);
      const missingReason=await request(`${adminPath}/mappings/${mapping!.id}/review`,'POST',{expectedRevision:mapping!.revision,decision:'REJECT'},'ADMIN');
      expect(missingReason.status).toBe(400);
      const review=await request(`${adminPath}/mappings/${mapping!.id}/review`,'POST',{expectedRevision:mapping!.revision,decision:'APPROVE',reason:'Technical development mapping acceptance only'},'ADMIN');
      expect(review.status).toBe(200);mapping=review.body.data;
      const publicAfter=await request('/course/api/public/knowledge/nodes/unit.http-api-fundamentals/resources');
      const visible=publicAfter.body.data.find((row:{id:string})=>row.id===mapping!.id);
      expect(visible).toBeTruthy();expect(visible.source.courseVersionId).toBe(versionId);expect(visible.coverage).toBe(coverage);
      expect(JSON.stringify(visible)).not.toMatch(/"(?:uri|body|content|mediaAssetId|videoUrl|entitlement|mastery)"/);
      const replace=await request(`${creatorPath}/mappings/${mapping!.id}`,'PUT',{...input,context:`Corrected development ${kind} coverage; requires fresh review.`,expectedRevision:mapping!.revision},'INSTRUCTOR');
      expect(replace.status).toBe(200);mapping=replace.body.data;expect(mapping!.status).toBe('PROPOSED');
      const publicCorrected=await request('/course/api/public/knowledge/nodes/unit.http-api-fundamentals/resources');
      expect(publicCorrected.body.data.some((row:{id:string})=>row.id===mapping!.id)).toBe(false);
    }finally{
      if(mapping){
        const withdrawn=await request(`${creatorPath}/mappings/${mapping.id}/withdraw`,'POST',{expectedRevision:mapping.revision},'INSTRUCTOR');
        expect(withdrawn.status).toBe(200);
      }
    }
  },90_000);
});
