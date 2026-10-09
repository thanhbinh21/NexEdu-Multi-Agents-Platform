// Audit-only bounded existing owner API scenario; exact fixture cleanup, no seed/reset.
import fs from 'node:fs';
import crypto from 'node:crypto';
import pg from 'pg';
import { resolveDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
process.loadEnvFile('.env');
if(process.env.NODE_ENV!=='development'||!process.env.E2E_PASSWORD)throw Error('DEVELOPMENT_PRECONDITION');
const key='core-audit-'+crypto.randomUUID();
const output={capturedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',scenario:'Existing Admin Catalog owner API lifecycle; Web caller remains separately audited',key,results:[],cleanup:{}};
let author,reviewer,firstId;
const call=async(method,route,body,token,label)=>{
 const r=await fetch('http://localhost:8000'+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(45000)});
 const e=await r.json();if(label)output.results.push({label,status:r.status,success:e.success,code:e.code,state:e.data?.status,version:e.data?.version,reviewStatus:e.data?.reviewStatus});return {status:r.status,e};
};
const dbFor=async(owner)=>{const d=new pg.Client({connectionString:resolveDevelopmentTarget(owner,{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});await d.connect();return d;};
const ownVersion=async(id)=>{const d=await dbFor('course');try{await d.query('BEGIN READ ONLY');const r=await d.query('SELECT v.id,v.updated_at,v.status,v.content_hash,v.composition,v.title FROM platform_learning_path_versions v JOIN platform_learning_paths p ON p.id=v.path_id WHERE p.key=$1 AND p.owner_id=$2 AND v.id=$3',[key,author.id,id]);if(r.rowCount!==1)throw Error('EXACT_OWNER_VERSION');return r.rows[0];}finally{await d.query('ROLLBACK');await d.end();}};
const expect=(actual,wanted)=>{if(actual!==wanted)throw Error('UNEXPECTED_STATUS_'+actual+'_EXPECTED_'+wanted);};
try{
 const a=await call('POST','/auth/login',{email:process.env.E2E_ADMIN_EMAIL||'admin@nexedu.test',password:process.env.E2E_PASSWORD},undefined,'author-login');
 const b=await call('POST','/auth/login',{email:process.env.E2E_CONTENT_REVIEWER_EMAIL||'content-reviewer@nexedu.test',password:process.env.E2E_PASSWORD},undefined,'reviewer-login');
 if(a.status!==200||b.status!==200){output.status='PENDING_EXISTING_REVIEWER_CREDENTIAL';}
 else{
 author={id:a.e.data.user.id,token:a.e.data.accessToken};reviewer={id:b.e.data.user.id,token:b.e.data.accessToken};
 if(author.id===reviewer.id||a.e.data.user.role!=='ADMIN'||b.e.data.user.role!=='ADMIN')throw Error('DISTINCT_ADMIN_PRECONDITION');
 const original=await call('GET','/course/api/public/learning-paths/java-foundations?version=2');expect(original.status,200);
 const base=original.e.data.version,section=base.sections.find(s=>s.modules.some(m=>m.references.length));const mod=section.modules.find(m=>m.references.length);
 const input={key,title:'Audit technical catalog fixture',description:'Bounded owner API lifecycle only; no human learning qualification.',audience:['Development audit actors'],outcomes:['Verify version and permission contracts'],aliases:[],prerequisites:[],technologyKeys:[],selection:{mode:'KNOWLEDGE',topicKey:'audit-technical'},sections:[{key:'audit-section',title:'Audit section',summary:'Bounded technical owner lifecycle.',order:0,prerequisites:[],modules:[{key:'audit-module',title:'Audit module',summary:'Reuse exact existing published Foundation references.',order:0,estimatedMinutes:mod.estimatedMinutes,prerequisites:[],references:mod.references.map(r=>({packVersionId:r.packVersionId,unitKey:r.unitKey})),learnMore:mod.learnMore,optionalCourses:[]}]}]};
 const create=await call('POST','/course/api/admin/learning-path-catalog',input,author.token,'create-v1');expect(create.status,201);firstId=create.e.data.id;
 expect((await call('POST','/course/api/admin/learning-path-catalog',input,author.token,'duplicate-key')).status,409);
 const route='/course/api/admin/learning-path-catalog/'+key+'/versions/'+firstId;
 expect((await call('POST',route+'/publish',{expectedUpdatedAt:create.e.data.updatedAt},author.token,'publish-unreviewed')).status,400);
 expect((await call('POST',route+'/review',{expectedUpdatedAt:create.e.data.updatedAt,decision:'APPROVED',note:'Technical development self-review rejection check.'},author.token,'self-review')).status,400);
 const updated=await call('PUT',route,{...input,title:'Audit technical catalog revision',expectedUpdatedAt:create.e.data.updatedAt},author.token,'update-v1');expect(updated.status,200);
 expect((await call('PUT',route,{...input,expectedUpdatedAt:create.e.data.updatedAt},author.token,'stale-update')).status,409);
 const review=await call('POST',route+'/review',{expectedUpdatedAt:updated.e.data.updatedAt,decision:'APPROVED',note:'Technical development review of exact reference and version contract.'},reviewer.token,'distinct-review');expect(review.status,200);
 const race=await Promise.all([call('POST',route+'/publish',{expectedUpdatedAt:review.e.data.updatedAt},author.token,'publish-race-1'),call('POST',route+'/publish',{expectedUpdatedAt:review.e.data.updatedAt},author.token,'publish-race-2')]);
 if(JSON.stringify(race.map(r=>r.status).sort())!=='[200,409]')throw Error('PUBLISH_RACE_CONTRACT');
 const first=await ownVersion(firstId),firstSemantic=JSON.stringify({contentHash:first.content_hash,composition:first.composition,title:first.title});
 const next=await call('POST','/course/api/admin/learning-path-catalog/'+key+'/versions',{},author.token,'create-v2');expect(next.status,201);
 const nextRoute='/course/api/admin/learning-path-catalog/'+key+'/versions/'+next.e.data.id;
 const nextReview=await call('POST',nextRoute+'/review',{expectedUpdatedAt:next.e.data.updatedAt,decision:'APPROVED',note:'Technical development review of next exact catalog revision.'},reviewer.token,'review-v2');expect(nextReview.status,200);
 expect((await call('POST',nextRoute+'/publish',{expectedUpdatedAt:nextReview.e.data.updatedAt},author.token,'publish-v2')).status,200);
 const old=await ownVersion(firstId);output.history={v1Retired:old.status==='RETIRED',v1SemanticUnchanged:JSON.stringify({contentHash:old.content_hash,composition:old.composition,title:old.title})===firstSemantic};
 const second=await ownVersion(next.e.data.id);
 expect((await call('POST',nextRoute+'/withdraw',{expectedUpdatedAt:second.updated_at.toISOString(),reason:'End bounded technical audit fixture lifecycle.'},author.token,'withdraw-v2')).status,200);
 const withdrawn=await call('GET','/course/api/public/learning-paths/'+key+'?version=2',undefined,undefined,'withdrawn-exact-read');expect(withdrawn.status,200);output.withdrawn={state:withdrawn.e.data.version.status,canStart:withdrawn.e.data.version.sections.flatMap(s=>s.modules).some(m=>m.canStart)};
 if(!output.history.v1Retired||!output.history.v1SemanticUnchanged||output.withdrawn.canStart)throw Error('LIFECYCLE_INVARIANT');output.status='VERIFIED_BOUNDED_OWNER_API';
 }
}catch(error){output.status='FAIL_OR_PENDING';output.error=/^[A-Z0-9_]+$/.test(error.message)?error.message:'SCENARIO_ERROR_SANITIZED';process.exitCode=1;}
finally{
 const d=await dbFor('course');try{
  await d.query('BEGIN');const paths=await d.query('SELECT id FROM platform_learning_paths WHERE key=$1 AND owner_id=$2',[key,author?.id||'']);
  if(paths.rowCount>1)throw Error('CLEANUP_PATH_GUARD');
  if(paths.rowCount){const versions=await d.query('SELECT id FROM platform_learning_path_versions WHERE path_id=$1',[paths.rows[0].id]);const ids=versions.rows.map(v=>v.id);const l=await dbFor('learning');try{await l.query('BEGIN READ ONLY');const pins=await l.query("SELECT count(*)::int AS n FROM goal_plans WHERE catalog_selection->>'catalogVersionId'=ANY($1::text[]) OR path_version_id=ANY($1::text[])",[ids]);if(pins.rows[0].n)throw Error('CLEANUP_PIN_GUARD');}finally{await l.query('ROLLBACK');await l.end();}
   await d.query('UPDATE platform_learning_path_versions SET replacement_version_id=NULL WHERE path_id=$1',[paths.rows[0].id]);output.cleanup.versions=(await d.query('DELETE FROM platform_learning_path_versions WHERE path_id=$1',[paths.rows[0].id])).rowCount;output.cleanup.paths=(await d.query('DELETE FROM platform_learning_paths WHERE id=$1 AND key=$2 AND owner_id=$3',[paths.rows[0].id,key,author.id])).rowCount;
  }else output.cleanup.paths=0;await d.query('COMMIT');
 }catch(error){await d.query('ROLLBACK');output.cleanup.status='PENDING_EXACT_FIXTURE';throw error;}finally{await d.end();fs.writeFileSync(new URL('admin-catalog-runtime.json',import.meta.url),JSON.stringify(output,null,2)+'\n');}
}
console.log(JSON.stringify(output));
