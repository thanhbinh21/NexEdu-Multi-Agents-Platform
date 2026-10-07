import fs from 'node:fs';import crypto from 'node:crypto';import{parseEnv}from'node:util';
const mode=process.argv[2],base='scripts/fixtures/',protocolPath=base+'m5-v7-corrective-protocol.json',ledger=base+'m5-v7-corrective-runtime.jsonl';
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');const append=r=>fs.appendFileSync(ledger,JSON.stringify({observedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',...r})+'\n');
const paths=['services/course-service/src/draft-assistance/s2-operations.ts','services/course-service/src/draft-assistance/draft-assistance.service.ts','apps/web-client/src/components/instructor/draft-assistance-panel.tsx','apps/web-client/src/components/learning/unit-assistance-panel.tsx','tests/e2e/m5-capability-disposition.spec.ts','scripts/m5-v7-corrective.mjs'];
const corpus=JSON.parse(fs.readFileSync(base+'m5-v4-development-corpus.json','utf8'));
const env=parseEnv(fs.readFileSync('.env','utf8'));
async function call(route,body,token,method='POST'){const r=await fetch('http://localhost:8000'+route,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(45000)});const p=await r.json();return{status:r.status,data:p.data};}
if(mode==='freeze'){const fd=fs.openSync(protocolPath,'wx');fs.writeSync(fd,JSON.stringify({observedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',predecessor:'v7 API false supported role claim REJECT, unchanged original output',scope:'One corrective API rewrite + one UI rewrite. No prompt/wording tuning. Guards enforce cited role terms and selected-field apply isolation.',maxApiGenerations:1,maxUiGenerations:1,maxProviderPosts:8,files:Object.fromEntries(paths.map(p=>[p,sha(fs.readFileSync(p))])),corpusSha256:sha(fs.readFileSync(base+'m5-v4-development-corpus.json')),humanValidation:'HUMAN VALIDATION PENDING',productionQualified:false},null,2)+'\n');fs.closeSync(fd);console.log('CORRECTIVE_FROZEN');}
else if(mode==='measure'){
 const claim=fs.openSync(ledger+'.claimed','wx');fs.closeSync(claim);
 const protocol=JSON.parse(fs.readFileSync(protocolPath,'utf8'));for(const[p,h]of Object.entries(protocol.files))if(sha(fs.readFileSync(p))!==h)throw Error('FROZEN_SOURCE_CHANGED');
 const f=JSON.parse(fs.readFileSync(base+'m5-v7-runtime-fixture.json','utf8'));
 const login=await call('/auth/login',{email:env.E2E_INSTRUCTOR_EMAIL,password:env.E2E_PASSWORD});if(login.status!==200)throw Error('LOGIN_FAILED');const token=login.data.accessToken;
 const draft=await call('/course/api/creator/goal-pack-versions/'+f.versionId,null,token,'GET');
 const{sourceIds,selectedFieldText,...input}=corpus.positiveTasks.find(t=>t.request.operation==='rewrite').request;
 const sourceBundle=corpus.sourceSnapshots.filter(s=>sourceIds.includes(s.sourceId)).map(({title,uri,version,locator,excerpt})=>({title,uri,version,locator,excerpt}));
 const requestId=crypto.randomUUID();append({event:'START',protocolSha256:sha(fs.readFileSync(protocolPath)),requestId});const start=Date.now();
 const result=await call(`/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/draft-assistance`,{...input,requestId,expectedUpdatedAt:draft.data.updatedAt,sourceBundle,allowSelectedFieldProcessing:true},token);
 append({event:'RESULT',status:result.status,response:result.data,latencyMs:Date.now()-start,mainReview:'PENDING'});console.log(JSON.stringify({status:result.status,proposalStatus:result.data?.status,attempts:result.data?.usage?.attemptCount}));
}else throw Error('MODE_REQUIRED');
