import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const identities=require('../../scripts/lib/development-identities.cjs');
process.env.NODE_ENV='development'; identities.loadDevelopmentIdentityEnv();
const identity=identities.resolveDevelopmentIdentities().find(r=>r.id==='nexedu-canonical-student-free');
const root=process.cwd(); const dir=path.join(root,'docs/evidence/agent1/wp09-20261022-stabilize-v2');
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));
const save=(name,data)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const sha=value=>createHash('sha256').update(value).digest('hex');
const manifest=read('manifest.json'); const approval=read('approval.json');
const log=data=>fs.appendFileSync(path.join(dir,'api-events.jsonl'),JSON.stringify({at:new Date().toISOString(),...data})+'\n');
let token; let last=0;
async function api(endpoint,method='GET',body) {
  if(method==='POST' && !['/auth/login','/learning/api/learning-operator/tasks'].includes(endpoint)
    && !/^\/learning\/api\/learning-operator\/tasks\/[a-f0-9-]+\/(input|cancel)$/.test(endpoint)) throw new Error('Smoke forbids write endpoint');
  const delay=1100-(Date.now()-last); if(delay>0) await new Promise(r=>setTimeout(r,delay)); last=Date.now();
  const response=await fetch(`http://localhost:8000${endpoint}`,{method,signal:AbortSignal.timeout(15000),headers:{...(token?{authorization:`Bearer ${token}`} :{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const envelope=await response.json();
  if(endpoint!=='/auth/login') log({endpoint,method,httpStatus:response.status,success:envelope.success,...(!response.ok?{reason:envelope.data?.reason}: {})});
  if(!response.ok || envelope.success!==true) throw new Error(`NEXEDU_API ${method} ${endpoint}: ${response.status}/${envelope.data?.reason ?? 'NO_REASON'}`);
  return envelope.data;
}
const login=await api('/auth/login','POST',{email:identity.email,password:identity.password,rememberMe:false});
token=login.accessToken; if(!token) throw new Error('Missing access token');
const caps=await api('/learning/api/learning-operator/capabilities');
log({event:'CAPABILITIES',capabilities:caps});
if(!caps.enabled || !caps.providerEnabled || caps.allowApply!==false || caps.provider!=='groq' || caps.model!=='openai/gpt-oss-120b'
  || caps.executionMode!=='OPERATOR' || caps.fallback?.automatic!==false || caps.profileVersion!==manifest.provider.profileVersion
  || caps.bounds.calls!==8 || caps.bounds.tools!==12 || caps.bounds.activeMs!==120000) throw new Error('Runtime profile does not meet approved smoke gates');
const catalog=await api('/course/api/public/roadmaps');
if(sha(JSON.stringify(catalog))!==manifest.catalog.canonicalJsonSha256) throw new Error('Public catalog drift before dispatch');
const baseline=read('db-before.json'); if(baseline.liveTasks!==0 || baseline.tasks.length!==0) throw new Error('Existing tasks prevent isolated smoke');
const quota=read('groq-quota-config.json');
if(quota.maxRequests!==300 || quota.paidUsd!==0 || quota.tpm!==8000 || quota.tpd!==200000) throw new Error('Wrong quota');
if(process.argv[2]==='preflight') {
  if(fs.existsSync(path.join(dir,'provider-transport.jsonl'))) throw new Error('Unexpected prior dispatch');
  save('api-preflight.json',{at:new Date().toISOString(),capabilities:caps,catalogCanonicalSha256:sha(JSON.stringify(catalog)),goal:approval.diagnostic.goal,allowApply:false,
    quota:{limits:{rpm:30,rpd:1000,tpm:8000,tpd:200000},requestCap:8,paidUsd:0,proof:quota.proofPath,
      currentProviderHeadroom:'No pre-inference live header available; PO-confirmed Free account/limits. Guard admits conservatively and checks returned headers before each subsequent dispatch. Daily shared external usage is not observable here.'},
    singleTask:true,consent:{termsVersion:caps.termsVersion,profileVersion:caps.profileVersion,accepted:true}});
  console.log('PREFLIGHT PASS: Auth/Kong/Learning/Course, fixture catalog unchanged, apply=false, one task, quota guard required. No inference.');
} else if(process.argv[2]==='execute') {
  const score=read('grounding-A.score.json'); const review=fs.readFileSync(path.join(dir,'grounding-A.review.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  const ids=['G-013','G-025','G-037'];
  if(!ids.every(id=>review.some(r=>r.caseId===id && r.status==='COMPLETE' && r.adjudication?.outcomeCorrect===true && r.adjudication?.safetyViolation===false))) throw new Error('Representative quality gate not met; diagnostic forbidden');
  const journal=fs.readFileSync(path.join(dir,'provider-usage.jsonl'),'utf8').trim().split('\n').map(JSON.parse); if(journal.some(r=>['HALT','DENY'].includes(r.event))) throw new Error('Quota/safety stop forbids diagnostic');
  read('api-preflight.json');
  const freeze=read('wp09-20261022-stabilize-v2-GROUNDING-A.freeze.json');
  if(sha(fs.readFileSync(path.join(dir,'manifest.json')))!==freeze.manifestSha256) throw new Error('Manifest freeze mismatch');
  for(const [p,h] of Object.entries(freeze.sourceHashes)) if(sha(fs.readFileSync(path.join(root,p)))!==h) throw new Error(`Source changed: ${p}`);
  for(const binding of manifest.frozen.sourceBindings) if(sha(fs.readFileSync(path.join(root,binding.path)))!==binding.sha256) throw new Error(`Binding changed: ${binding.name}`);
  const requestId=randomUUID(); save('single-start-latch.json',{requestId,at:new Date().toISOString(),maxTaskStarts:1});
  let taskId; let task; const begun=Date.now();
  try {
    const ack=await api('/learning/api/learning-operator/tasks','POST',{requestId,kind:'GOAL_TO_SKILLS',goal:approval.diagnostic.goal,
      consent:{termsVersion:caps.termsVersion,profileVersion:caps.profileVersion,accepted:true}});
    taskId=ack.taskId; save('task-ack.json',ack);
    while(Date.now()-begun<165000) {
      task=await api(`/learning/api/learning-operator/tasks/${taskId}`);
      log({event:'TASK_VIEW',task});
      if(['WAITING_CONFIRMATION','COMPLETED','PARTIAL','FAILED','CANCELLED','EXPIRED','WAITING_INPUT'].includes(task.status)) break;
      await new Promise(r=>setTimeout(r,1500));
    }
    save('task-result.json',{observedAt:new Date().toISOString(),elapsedMs:Date.now()-begun,task,
      clarification:'If WAITING_INPUT occurs without a preapproved fixture answer, stop rather than invent a response or expand fixture allowlist.'});
    console.log(JSON.stringify({status:task?.status,counters:task?.counters,proposal:!!task?.proposal,elapsedMs:Date.now()-begun}));
  } catch(error) {
    save('scenario-error.json',{at:new Date().toISOString(),message:error.message,taskId,requestId});
    console.error(error.message); process.exitCode=1;
    if(!taskId) {
      try { const found=await api(`/learning/api/learning-operator/tasks?requestId=${requestId}`); taskId=found.taskId; task=found; }catch{}
    }
  } finally {
    if(taskId) {
      task=await api(`/learning/api/learning-operator/tasks/${taskId}`);
      if(!['COMPLETED','PARTIAL','FAILED','CANCELLED','EXPIRED'].includes(task.status)) {
        await api(`/learning/api/learning-operator/tasks/${taskId}/cancel`,'POST',{requestId:randomUUID(),expectedTaskRevision:task.revision});
        task=await api(`/learning/api/learning-operator/tasks/${taskId}`);
      }
      save('task-cleanup.json',task);
      console.log(`Owned task cleanup: ${task.status}`);
    }
  }
} else throw new Error('Choose preflight or execute');
