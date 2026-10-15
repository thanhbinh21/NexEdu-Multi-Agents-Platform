import { beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import type { KnowledgeLearningPathDto, KnowledgeReviewQuestionSnapshot } from '@lms/types';
import { Client } from 'pg';

const gateway='http://localhost:8000';
const api='/learning/api/knowledge-learning-paths';
const tokens:Record<string,string>={};
let learningConnectionString='';
async function request(path:string,method='GET',body?:unknown,actor='STUDENT'){
  const response=await fetch(`${gateway}${path}`,{method,headers:{'Content-Type':'application/json',...(actor?{Authorization:`Bearer ${tokens[actor]}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(60_000)});
  return {status:response.status,body:await response.json()};
}
const unique=()=>`knowledge-runtime-${Date.now()}-${Math.random().toString(36).slice(2)}`;

describe.runIf(process.env.KNOWLEDGE_RUNTIME_TEST==='true')('Flexible knowledge learning through development Gateway',()=>{
  beforeAll(async()=>{
    if(process.env.NODE_ENV==='test')process.env.NODE_ENV='development';
    loadDevelopmentIdentityEnv();
    const targets=await resolveAndVerifyDevelopmentTargets(['auth','course','learning']);
    learningConnectionString=targets.find(target=>target.service==='learning')!.connectionString;
    for(const actor of resolveDevelopmentIdentities()){
      const response=await request('/auth/login','POST',{email:actor.email,password:actor.password},'');
      expect(response.status).toBe(200);tokens[actor.role]??=response.body.data.accessToken;
    }
  },60_000);

  it.each(['role.backend-developer','skill.programming','module.relational-data','unit.sql'])('starts from %s and preserves a single Unit identity',async entryNodeId=>{
    const result=await request(`${api}/expand`,'POST',{entryNodeId,technology:'Java'});
    expect(result.status).toBe(200);
    const ids=result.body.data.units.map((item:{nodeId:string})=>item.nodeId);
    expect(ids.length).toBeGreaterThan(0);expect(new Set(ids).size).toBe(ids.length);
    expect(result.body.data.graphRevision).toBeGreaterThan(0);
  });

  it.each(['Java','Go','Python','TypeScript','C#'])('builds Backend %s track without duplicating shared SQL',async technology=>{
    const result=await request(`${api}/expand`,'POST',{entryNodeId:'role.backend-developer',technology});
    expect(result.status).toBe(200);
    const ids=result.body.data.units.map((item:{nodeId:string})=>item.nodeId);
    expect(ids.filter((id:string)=>id==='unit.sql')).toHaveLength(1);
    if(technology!=='TypeScript')expect(ids).not.toContain('unit.nodejs-backend-fundamentals');
  });

  it.each(['role.frontend-developer','role.ai-ml-engineer','role.devops-engineer','role.data-engineer','role.qa-engineer'])('expands independent domain %s',async entryNodeId=>{
    const result=await request(`${api}/expand`,'POST',{entryNodeId,technology:'Python'});
    expect(result.status).toBe(200);expect(result.body.data.units.length).toBeGreaterThan(0);
  });

  it('rejects anonymous access, duplicate Units and unpublished entries',async()=>{
    expect((await request(api,'GET',undefined,'')).status).toBe(401);
    expect((await request(api,'POST',{idempotencyKey:unique(),title:'Invalid duplicates',orderedUnitIds:['unit.sql','unit.sql']})).status).toBe(400);
    expect((await request(`${api}/expand`,'POST',{entryNodeId:'unit.not-published'})).status).toBe(404);
  });

  it('persists roleless edits/resume/CAS and exact review attempts without awarding mastery',async()=>{
    const input={idempotencyKey:unique(),title:'Bounded development custom knowledge path',orderedUnitIds:['unit.sql','unit.http-api-fundamentals']};
    let path:KnowledgeLearningPathDto|undefined;
    try{
      const create=await request(api,'POST',input);expect(create.status).toBe(201);path=create.body.data;
      expect(path!.entryNodeId).toBeNull();expect(path!.items.map(item=>item.nodeId)).toEqual(input.orderedUnitIds);
      const repeated=await request(api,'POST',input);expect([200,201]).toContain(repeated.status);expect(repeated.body.data.id).toBe(path!.id);
      expect((await request(api,'POST',{...input,title:'Same key different content'})).status).toBe(409);
      expect([403,404]).toContain((await request(`${api}/${path!.id}`,'GET',undefined,'INSTRUCTOR')).status);
      const stale=await request(`${api}/${path!.id}`,'PUT',{expectedRevision:path!.revision+1,title:'Stale'});expect(stale.status).toBe(409);
      const edit=await request(`${api}/${path!.id}`,'PUT',{expectedRevision:path!.revision,orderedUnitIds:['unit.http-api-fundamentals','unit.sql','unit.software-testing'],resumeUnitNodeId:'unit.sql'});
      expect(edit.status).toBe(200);path=edit.body.data;
      expect(path!.items.map(item=>item.nodeId)).toEqual(['unit.http-api-fundamentals','unit.sql','unit.software-testing']);
      expect(path!.resumeUnitNodeId).toBe('unit.sql');
      const reload=await request(`${api}/${path!.id}`);expect(reload.body.data.items.find((item:{nodeId:string})=>item.nodeId==='unit.sql').content.coreIdeas.length).toBeGreaterThan(0);
      expect(reload.body.data.availableUnits.some((item:{id:string})=>item.id==='unit.software-testing')).toBe(true);
      expect(reload.body.data.availableUnits.every((item:{graphRevision:number})=>item.graphRevision===path!.graphRevision)).toBe(true);
      const questions=await request(`${api}/${path!.id}/review-questions?unitNodeId=unit.sql`);expect(questions.status).toBe(200);
      const bank=questions.body.data as KnowledgeReviewQuestionSnapshot[];
      const mcq=bank.find(question=>question.options?.length)!;expect(mcq).toBeTruthy();
      const reviewInput={idempotencyKey:unique(),unitNodeId:'unit.sql',expectedPathRevision:path!.revision,graphRevision:mcq.graphRevision,questionId:mcq.questionId,selectedOption:mcq.correctOption};
      const review=await request(`${api}/${path!.id}/reviews`,'POST',reviewInput);expect(review.status).toBe(201);
      expect(review.body.data).toMatchObject({correct:true,authority:'SELF_REPORTED',affectsMastery:false,pathRevision:path!.revision,graphRevision:mcq.graphRevision});
      const replay=await request(`${api}/${path!.id}/reviews`,'POST',reviewInput);expect([200,201]).toContain(replay.status);expect(replay.body.data.id).toBe(review.body.data.id);
      expect((await request(`${api}/${path!.id}/reviews`,'POST',{...reviewInput,selectedOption:(mcq.correctOption!+1)%mcq.options!.length})).status).toBe(409);
      const staleReview=await request(`${api}/${path!.id}/reviews`,'POST',{...reviewInput,idempotencyKey:unique(),expectedPathRevision:path!.revision+1});expect(staleReview.status).toBe(409);
      const reflection=bank.find(question=>!question.options)!;
      const reflective=await request(`${api}/${path!.id}/reviews`,'POST',{idempotencyKey:unique(),unitNodeId:'unit.sql',expectedPathRevision:path!.revision,graphRevision:reflection.graphRevision,questionId:reflection.questionId,reflection:'Development reflection; does not establish verified competency.'});
      expect(reflective.status).toBe(201);expect(reflective.body.data.correct).toBeNull();expect(reflective.body.data.affectsMastery).toBe(false);
      const history=await request(`${api}/${path!.id}/reviews`);expect(history.status).toBe(200);
      const ownHistory=(history.body.data as Array<{id:string;pathId:string}>).filter(attempt=>attempt.pathId===path!.id);
      expect(ownHistory.map(attempt=>attempt.id).sort()).toEqual([review.body.data.id,reflective.body.data.id].sort());
      const remove=await request(`${api}/${path!.id}`,'PUT',{expectedRevision:path!.revision,orderedUnitIds:['unit.http-api-fundamentals','unit.software-testing']});
      expect(remove.status).toBe(200);path=remove.body.data;
      expect(path!.items.map(item=>item.nodeId)).not.toContain('unit.sql');
      const afterRemoval=await request(`${api}/${path!.id}/reviews`);
      expect((afterRemoval.body.data as Array<{id:string;pathId:string}>).filter(attempt=>attempt.pathId===path!.id).map(attempt=>attempt.id).sort()).toEqual([review.body.data.id,reflective.body.data.id].sort());
    }finally{
      if(path){const current=await request(`${api}/${path.id}`);expect((await request(`${api}/${path.id}/archive`,'POST',{expectedRevision:current.body.data.revision})).status).toBe(200);}
    }
  },180_000);

  it('supports standalone Unit review separately from a Role or path',async()=>{
    const root='/learning/api/knowledge-units/unit.sql';
    const questions=await request(`${root}/review-questions`);expect(questions.status).toBe(200);
    const mcq=(questions.body.data as KnowledgeReviewQuestionSnapshot[]).find(question=>question.options?.length)!;
    const input={idempotencyKey:unique(),graphRevision:mcq.graphRevision,questionId:mcq.questionId,selectedOption:mcq.correctOption};
    const review=await request(`${root}/reviews`,'POST',input);expect(review.status).toBe(201);
    expect(review.body.data).toMatchObject({pathId:null,pathRevision:null,correct:true,affectsMastery:false});
    const history=await request(`${root}/reviews`);expect(history.body.data.some((row:{id:string})=>row.id===review.body.data.id)).toBe(true);
  },60_000);

  it('resolves advertised composite tracks and rejects incomplete required branches or implicit track changes',async()=>{
    for(const technology of ['Java/Spring Boot','TypeScript/Node.js','C#/.NET']){
      const preview=await request(`${api}/expand`,'POST',{entryNodeId:'role.backend-developer',technology});
      expect(preview.status).toBe(200);
      expect(preview.body.data.choices.filter((choice:{required:boolean;selectedNodeId:string|null})=>choice.required&&!choice.selectedNodeId)).toHaveLength(0);
    }
    const unresolved=await request(`${api}/expand`,'POST',{entryNodeId:'role.backend-developer',technology:'unknown-runtime'});
    expect(unresolved.status).toBe(200);
    expect(unresolved.body.data.choices.some((choice:{required:boolean;selectedNodeId:string|null})=>choice.required&&!choice.selectedNodeId)).toBe(true);
    expect((await request(api,'POST',{idempotencyKey:unique(),title:'Incomplete track must not persist',entryNodeId:'role.backend-developer',technology:'unknown-runtime'})).status).toBe(400);
    const created=await request(api,'POST',{idempotencyKey:unique(),title:'Bounded track guard fixture',entryNodeId:'role.backend-developer',technology:'Java'});
    expect(created.status).toBe(201);
    const path=created.body.data as KnowledgeLearningPathDto;
    try{
      expect((await request(`${api}/${path.id}`,'PUT',{expectedRevision:path.revision,technology:'Go',orderedUnitIds:path.items.map(item=>item.nodeId)})).status).toBe(400);
      expect((await request(`${api}/${path.id}`,'PUT',{expectedRevision:path.revision,technology:'unknown-runtime',rebuildFromEntry:true})).status).toBe(400);
      const unchanged=await request(`${api}/${path.id}`);expect(unchanged.body.data.technology).toBe('Java');expect(unchanged.body.data.revision).toBe(path.revision);
      const rebuilt=await request(`${api}/${path.id}`,'PUT',{expectedRevision:path.revision,technology:'Go',rebuildFromEntry:true});
      expect(rebuilt.status).toBe(200);expect(rebuilt.body.data.items.map((item:{nodeId:string})=>item.nodeId)).toContain('unit.go-fundamentals');
    }finally{
      const current=await request(`${api}/${path.id}`);expect((await request(`${api}/${path.id}/archive`,'POST',{expectedRevision:current.body.data.revision})).status).toBe(200);
    }
  },90_000);

  it('rejects a queued review after a concurrent archive commits under a real PostgreSQL row lock',async()=>{
    const created=await request(api,'POST',{idempotencyKey:unique(),title:'Bounded development concurrency fixture',orderedUnitIds:['unit.sql']});
    expect(created.status).toBe(201);
    const path=created.body.data as KnowledgeLearningPathDto;
    const bank=await request(`${api}/${path.id}/review-questions?unitNodeId=unit.sql`);
    const question=(bank.body.data as KnowledgeReviewQuestionSnapshot[]).find(question=>question.options?.length)!;
    const client=new Client({connectionString:learningConnectionString});
    let pending:Promise<Awaited<ReturnType<typeof request>>>|undefined;
    try{
      await client.connect();
      await client.query('BEGIN');
      await client.query('SELECT id FROM knowledge_learning_paths WHERE id=$1 FOR UPDATE',[path.id]);
      const backendPid=(await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      pending=request(`${api}/${path.id}/reviews`,'POST',{idempotencyKey:unique(),unitNodeId:'unit.sql',expectedPathRevision:path.revision,graphRevision:question.graphRevision,questionId:question.questionId,selectedOption:question.correctOption});
      // Direct owner DB coordination is confined to this new fixture. Detect
      // the real request waiting on our lock; no timing-only success claim.
      let blocked=false;
      const deadline=Date.now()+20_000;
      while(Date.now()<deadline){
        // PostgreSQL caches pg_stat_activity within a transaction. Refresh
        // its snapshot so a newly opened service session is visible.
        await client.query('SELECT pg_stat_clear_snapshot()');
        blocked=(await client.query('SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked',[backendPid])).rows[0].blocked;
        if(blocked)break;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      expect(blocked).toBe(true);
      await client.query("UPDATE knowledge_learning_paths SET status='ARCHIVED',revision=revision+1 WHERE id=$1 AND status='ACTIVE'",[path.id]);
      await client.query('COMMIT');
      const review=await pending;expect(review.status).toBe(409);
      const history=await request(`${api}/${path.id}/reviews`);expect(history.status).toBe(200);
      expect((history.body.data as Array<{pathId:string}>).filter(attempt=>attempt.pathId===path.id)).toHaveLength(0);
    }finally{
      await client.query('ROLLBACK').catch(()=>{});await client.end();
      if(pending)await pending.catch(()=>{});
      const current=await request(`${api}/${path.id}`);
      if(current.body.data?.status==='ACTIVE')expect((await request(`${api}/${path.id}/archive`,'POST',{expectedRevision:current.body.data.revision})).status).toBe(200);
    }
  },90_000);
});
