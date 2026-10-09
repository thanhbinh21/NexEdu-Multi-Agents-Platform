// Audit-only recovery of the exact scenario fixture. No persistent schema/settings changes.
import fs from 'node:fs';
import pg from 'pg';
import { resolveDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
process.loadEnvFile('.env');
if(process.env.NODE_ENV!=='development')throw Error('DEVELOPMENT_ONLY');
const file=new URL('admin-catalog-runtime.json',import.meta.url);
const evidence=JSON.parse(fs.readFileSync(file));
const key='core-audit-ba5c0b7a-834d-41ae-b1b9-afd158f51ceb';
if(evidence.key!==key)throw Error('EXACT_KEY_GUARD');
const db=async(owner)=>{const c=new pg.Client({connectionString:resolveDevelopmentTarget(owner,{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});await c.connect();return c;};
const call=async(method,route,body,token)=>{const r=await fetch('http://localhost:8000'+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(45000)});return {status:r.status,body:await r.json()};};
const c=await db('course');
try{
 const login=await call('POST','/auth/login',{email:process.env.E2E_ADMIN_EMAIL,password:process.env.E2E_PASSWORD});
 if(login.status!==200)throw Error('LOGIN_FAILED');
 const actor=login.body.data.user.id,token=login.body.data.accessToken;
 const rows=await c.query("SELECT v.id,v.version,v.status,v.updated_at,to_char(v.updated_at,'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') AS utc_value,v.replacement_version_id,p.id AS path_id FROM platform_learning_path_versions v JOIN platform_learning_paths p ON p.id=v.path_id WHERE p.key=$1 AND p.owner_id=$2 ORDER BY v.version",[key,actor]);
 if(rows.rowCount!==2||rows.rows[0].version!==1||rows.rows[1].version!==2)throw Error('EXACT_TWO_VERSIONS_GUARD');
 const second=rows.rows[1];
 evidence.recovery={capturedAt:new Date().toISOString(),timestampDiagnostic:{pgParsedISO:second.updated_at.toISOString(),ownerUTCTimestamp:second.utc_value}};
 const withdrawn=second.status==='WITHDRAWN'?{status:200,body:{code:200,data:{status:'WITHDRAWN'}}}:await call('POST','/course/api/admin/learning-path-catalog/'+key+'/versions/'+second.id+'/withdraw',{expectedUpdatedAt:second.utc_value,reason:'End exact bounded technical audit fixture lifecycle.'},token);
 evidence.recovery.withdraw={status:withdrawn.status,code:withdrawn.body.code,state:withdrawn.body.data?.status,alreadyWithdrawn:second.status==='WITHDRAWN'};
 const exact=await call('GET','/course/api/public/learning-paths/'+key+'?version=2');
 evidence.recovery.exactRead={status:exact.status,state:exact.body.data?.version?.status,anyCanStart:exact.body.data?.version?.sections?.flatMap(s=>s.modules).some(m=>m.canStart)};
 const l=await db('learning');try{await l.query('BEGIN READ ONLY');const pins=await l.query("SELECT count(*)::int AS n FROM goal_plans WHERE catalog_selection->>'catalogVersionId'=ANY($1::text[]) OR path_version_id=ANY($1::text[])",[rows.rows.map(v=>v.id)]);if(pins.rows[0].n)throw Error('NO_LEARNING_PINS_GUARD');}finally{await l.query('ROLLBACK');await l.end();}
 await c.query('BEGIN');
 // User explicitly approved this exact cleanup exception on 2026-10-08.
 // ACCESS EXCLUSIVE lock prevents concurrent mutations during temporary trigger disable.
 // DDL and deletion roll back together on failure; the trigger is enabled before COMMIT.
 await c.query('LOCK TABLE platform_learning_path_versions IN ACCESS EXCLUSIVE MODE');
 const before=(await c.query("SELECT tgenabled,pg_get_triggerdef(oid) AS definition FROM pg_trigger WHERE tgrelid='platform_learning_path_versions'::regclass AND tgname='platform_learning_path_versions_immutable'")).rows;
 if(before.length!==1||before[0].tgenabled!=='O')throw Error('ENABLED_TRIGGER_GUARD');
 await c.query('ALTER TABLE platform_learning_path_versions DISABLE TRIGGER platform_learning_path_versions_immutable');
 const one=await c.query('DELETE FROM platform_learning_path_versions WHERE id=$1 AND path_id=$2 AND version=1',[rows.rows[0].id,rows.rows[0].path_id]);
 const two=await c.query('DELETE FROM platform_learning_path_versions WHERE id=$1 AND path_id=$2 AND version=2',[second.id,second.path_id]);
 const parent=await c.query('DELETE FROM platform_learning_paths WHERE id=$1 AND key=$2 AND owner_id=$3',[second.path_id,key,actor]);
 if(one.rowCount!==1||two.rowCount!==1||parent.rowCount!==1)throw Error('EXACT_DELETE_COUNTS');
 await c.query('ALTER TABLE platform_learning_path_versions ENABLE TRIGGER platform_learning_path_versions_immutable');
 const after=(await c.query("SELECT tgenabled,pg_get_triggerdef(oid) AS definition FROM pg_trigger WHERE tgrelid='platform_learning_path_versions'::regclass AND tgname='platform_learning_path_versions_immutable'")).rows;
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('TRIGGER_RESTORED_GUARD');
 await c.query('COMMIT');
 const remaining=await c.query('SELECT count(*)::int AS n FROM platform_learning_paths WHERE key=$1',[key]);
 evidence.cleanup={status:'EXACT_FIXTURE_REMOVED',versions:2,paths:1,remaining:remaining.rows[0].n,triggerRestored:JSON.stringify(before)===JSON.stringify(after),persistentSchemaChanges:0,authorization:'User explicitly approved temporary trigger disable in this exact cleanup transaction'};
 evidence.status=withdrawn.status===200&&exact.status===200&&exact.body.data?.version?.status==='WITHDRAWN'?'VERIFIED_BOUNDED_OWNER_API_WITH_RUNNER_TIMESTAMP_CORRECTION':'PARTIAL_RECOVERY';
}catch(error){await c.query('ROLLBACK').catch(()=>{});evidence.recoveryError=/^[A-Z0-9_]+$/.test(error.message)?error.message:'SANITIZED_RECOVERY_ERROR';evidence.cleanupDiagnostic={code:error.code,permissionDenied:/permission denied/i.test(error.message),constraint:error.constraint};process.exitCode=1;}
finally{await c.end();fs.writeFileSync(file,JSON.stringify(evidence,null,2)+'\n');}
console.log(JSON.stringify({status:evidence.status,recovery:evidence.recovery,cleanup:evidence.cleanup,error:evidence.recoveryError,diagnostic:evidence.cleanupDiagnostic}));
