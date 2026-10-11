// Read-only owner data and bounded gateway privacy diagnostic. No checkout/provider command.
import fs from 'node:fs';
import pg from 'pg';
import {resolveDevelopmentTarget} from '../../../../scripts/lib/development-targets.mjs';
process.loadEnvFile('.env');
if(process.env.NODE_ENV!=='development')throw Error('DEVELOPMENT_ONLY');
const out={capturedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',mode:'Read-only Payment data plus gateway aggregate reads; existing learner; no provider/money operation'};
const call=async(method,route,body,token)=>{const r=await fetch('http://localhost:8000'+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json()};};
const login=await call('POST','/auth/login',{email:process.env.E2E_STUDENT_FREE_EMAIL,password:process.env.E2E_PASSWORD});
out.login={status:login.status,role:login.body.data?.user?.role};
if(login.status===200){
 const c=new pg.Client({connectionString:resolveDevelopmentTarget('payment',{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});await c.connect();
 try{
  await c.query('BEGIN READ ONLY');
  const sample=await c.query("SELECT course_id, instructor_id,count(*)::int AS n,sum(amount)::text AS expected_total FROM orders WHERE status='COMPLETED' AND instructor_id<>$1 GROUP BY course_id,instructor_id ORDER BY course_id LIMIT 1",[login.body.data.user.id]);
  if(sample.rowCount){const row=sample.rows[0];out.data={foreignCreator:true,courseId:row.course_id,completedOrders:row.n,expectedTotal:Number(row.expected_total)};
   const anon=await call('POST','/payment/api/orders/analytics/revenue',{courseIds:[row.course_id]});
   const learner=await call('POST','/payment/api/orders/analytics/revenue',{courseIds:[row.course_id]},login.body.data.accessToken);
   out.responses={anonymous:{status:anon.status},learner:{status:learner.status,success:learner.body.success,totalRevenue:learner.body.data?.totalRevenue}};
   out.observed=learner.status===200&&learner.body.data?.totalRevenue===Number(row.expected_total)?'LEARNER_CAN_READ_FOREIGN_CREATOR_REVENUE_AGGREGATE':'UNKNOWN_OR_DENIED';
  }else out.observed='PENDING_NO_RETAINED_COMPLETED_ORDER_SAMPLE';
 }finally{await c.query('ROLLBACK');await c.end();}
}else out.observed='PENDING_EXISTING_LEARNER_LOGIN';
fs.writeFileSync(new URL('payment-analytics-runtime.json',import.meta.url),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));
