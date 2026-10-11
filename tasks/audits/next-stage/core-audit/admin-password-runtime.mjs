// Unique audit user; existing Admin; only task-owned password changes and exact cleanup.
import fs from 'node:fs';import crypto from 'node:crypto';import pg from 'pg';
import {resolveDevelopmentTarget} from '../../../../scripts/lib/development-targets.mjs';
process.loadEnvFile('.env');if(process.env.NODE_ENV!=='development')throw Error('DEVELOPMENT_ONLY');
const nonce=crypto.randomUUID(),email='core-audit-password-'+nonce+'@nexedu.test';
const oldPassword=crypto.randomBytes(24).toString('base64url'),newPassword=crypto.randomBytes(24).toString('base64url');
const out={capturedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',scenario:'Admin password reset versus previously issued refresh token; exact new audit user only',responses:[],cleanup:{}};let id;
const call=async(method,route,body,token,label)=>{const r=await fetch('http://localhost:8000'+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const b=await r.json();out.responses.push({label,status:r.status,success:b.success,code:b.code});return {status:r.status,b};};
try{
 const admin=await call('POST','/auth/login',{email:process.env.E2E_ADMIN_EMAIL,password:process.env.E2E_PASSWORD},undefined,'existing-admin-login');if(admin.status!==200)throw Error('ADMIN_LOGIN');
 const signup=await call('POST','/auth/register',{name:'Audit password recovery fixture',email,password:oldPassword,accountType:'LEARNER'},undefined,'task-user-register');if(signup.status!==201)throw Error('REGISTER');id=signup.b.data.user.id;
 const user=await call('POST','/auth/login',{email,password:oldPassword},undefined,'task-user-login');if(user.status!==200)throw Error('USER_LOGIN');
 const changed=await call('PATCH','/auth/admin/users/'+id+'/password',{password:newPassword},admin.b.data.accessToken,'admin-reset-task-user');if(changed.status!==200)throw Error('RESET');
 const refreshed=await call('POST','/auth/refresh',{refreshToken:user.b.data.refreshToken},undefined,'old-refresh-after-admin-reset');
 out.observed=refreshed.status===200?'OLD_REFRESH_TOKEN_STILL_VALID_AFTER_ADMIN_PASSWORD_RESET':'OLD_REFRESH_DENIED';
}catch(e){out.error=/^[A-Z0-9_]+$/.test(e.message)?e.message:'SANITIZED_SCENARIO_ERROR';process.exitCode=1;}
finally{
 const c=new pg.Client({connectionString:resolveDevelopmentTarget('auth',{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});await c.connect();try{await c.query('BEGIN');const own=await c.query('SELECT id FROM users WHERE email=$1',[email]);if(own.rowCount>1||(id&&own.rows[0]?.id!==id))throw Error('EXACT_ACTOR_GUARD');if(own.rowCount){id=own.rows[0].id;const credential=await c.query('SELECT count(*)::int AS n FROM creator_credentials WHERE user_id=$1',[id]);if(credential.rows[0].n)throw Error('NO_CREDENTIAL_GUARD');out.cleanup.users=(await c.query('DELETE FROM users WHERE id=$1 AND email=$2',[id,email])).rowCount;}else out.cleanup.users=0;await c.query('COMMIT');out.cleanup.remaining=(await c.query('SELECT count(*)::int AS n FROM users WHERE email=$1',[email])).rows[0].n;out.cleanup.status='EXACT_TASK_USER_REMOVED';}catch(e){await c.query('ROLLBACK');out.cleanup.status='PENDING';out.cleanup.code=e.code;process.exitCode=1;}finally{await c.end();fs.writeFileSync(new URL('admin-password-runtime.json',import.meta.url),JSON.stringify(out,null,2)+'\n');}
}
console.log(JSON.stringify(out));
