// Bounded audit scenario only. No retained actor modifications, no secret output.
import fs from 'node:fs';import crypto from 'node:crypto';import pg from 'pg';import {resolveDevelopmentTarget} from '../../../../scripts/lib/development-targets.mjs';
process.loadEnvFile('.env');
if(process.env.NODE_ENV!=='development'||!process.env.E2E_PASSWORD)throw Error('DEVELOPMENT_PRECONDITION_MISSING');
const email='core-audit-signup-'+crypto.randomUUID()+'@nexedu.test';let userId;
const evidence={capturedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',scenario:'Direct credentials signup requests CREATOR; checks owner boundaries; unique actor cleanup'};
const req=async(route,method='GET',body,token)=>{const r=await fetch('http://localhost:8000'+route,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});return {status:r.status,payload:await r.json()};};
try{
 const registration=await req('/auth/register','POST',{email,password:process.env.E2E_PASSWORD,name:'Audit technical signup fixture',accountType:'CREATOR'});
 userId=registration.payload.data?.user?.id||registration.payload.data?.id;
 evidence.registration={status:registration.status,success:registration.payload.success,role:registration.payload.data?.user?.role||registration.payload.data?.role};
 if(!userId)throw Error('SIGNUP_RESPONSE_NO_ID');
 const login=await req('/auth/login','POST',{email,password:process.env.E2E_PASSWORD});const token=login.payload.data?.accessToken;
 evidence.login={status:login.status,role:login.payload.data?.user?.role};
 const workspace=await req('/course/api/creator/goal-packs','GET',undefined,token);evidence.workspaceRead={status:workspace.status,success:workspace.payload.success};
 const create=await req('/course/api/courses','POST',{format:'SINGLE_VIDEO',title:'Audit denied unapproved Creator fixture',idempotencyKey:crypto.randomUUID()},token);evidence.create={status:create.status,success:create.payload.success};
 const admin=await req('/auth/login','POST',{email:process.env.E2E_ADMIN_EMAIL,password:process.env.E2E_PASSWORD});
 const restriction=await req('/auth/admin/users/'+userId+'/status','PATCH',{status:'SUSPENDED',reason:'Bounded audit technical scenario; task-owned identity only.'},admin.payload.data?.accessToken);
 evidence.restriction={status:restriction.status,success:restriction.payload.success};
 if(restriction.status!==200)throw Error('RESTRICTION_PRECONDITION_FAILED');
 const quiz=await req('/learning/api/quiz/history','GET',undefined,token);
 const foundation=await req('/learning/api/goal-plans/history','GET',undefined,token);
 evidence.staleTokenReads={quiz:{status:quiz.status,success:quiz.payload.success},foundation:{status:foundation.status,success:foundation.payload.success}};
}finally{
 const db=new pg.Client({connectionString:resolveDevelopmentTarget('auth',{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});await db.connect();
 try{const actor=(await db.query('SELECT id FROM users WHERE email=$1',[email])).rows[0];if(actor){userId=actor.id;await db.query('BEGIN');await db.query('DELETE FROM notification_outbox WHERE recipient_user_id=$1',[userId]);await db.query('DELETE FROM audit_logs WHERE resource_id=$1',[userId]);const deleted=await db.query('DELETE FROM users WHERE id=$1 AND email=$2 RETURNING id',[userId,email]);await db.query('COMMIT');evidence.cleanup={deletedUsers:deleted.rowCount};}else evidence.cleanup={deletedUsers:0};}catch(e){await db.query('ROLLBACK');throw e;}finally{await db.end();}
 if(userId){const notifications=new pg.Client({connectionString:resolveDevelopmentTarget('notification',{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});await notifications.connect();try{await notifications.query('DELETE FROM notifications WHERE user_id=$1',[userId]);}finally{await notifications.end();}}
 fs.writeFileSync(new URL('direct-signup-results.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
}
console.log(JSON.stringify(evidence));
