// One-time M5 v6 contract-correction evidence runner. Preserve after freeze; never a normal test path.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { parseEnv } from 'node:util';
const base = 'scripts/fixtures/';
const protocolPath = base + 'm5-v6-s5-contract-protocol.json';
const ledgerPath = base + 'm5-v6-s5-contract-runtime.jsonl';
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const append = value => fs.appendFileSync(ledgerPath, JSON.stringify({ observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', ...value }) + '\n');
const mode = process.argv[2];
const paths = ['scripts/fixtures/m5-v6-s5-contract-correction.mjs', ...['unit-explanation.domain.ts','unit-explanation.service.ts','source-quote-spans.ts','rejected-output-diagnostics.ts','text-provider.ts','text-provider-v4.ts','grounded-entailment-v4.ts','source-policy.ts'].map(p=>'services/course-service/src/draft-assistance/'+p)];
if (mode === 'freeze') {
  if (fs.existsSync(protocolPath)) throw Error('ALREADY_FROZEN');
  const protocol = { observedAt: new Date().toISOString(), tasks: ['EXPLAIN','QA_MEANING'], maxApiGenerations: 2, maxUiGenerations: 1, maxProviderPosts: 12, cause: 'Provider JSON schema omitted unchanged owner bounds; diagnostics discarded invalid-schema shapes. No owner constraint widening.', stop: 'One corrective API call per intent; no further quality tuning', predecessor: 'm5-v6-integrated-protocol.json', files: Object.fromEntries(paths.map(p=>[p,hash(fs.readFileSync(p))])), corpusSha256: hash(fs.readFileSync(base+'m5-v4-development-corpus.json')) };
  fs.writeFileSync(protocolPath,JSON.stringify(protocol,null,2)+'\n');
  append({event:'PROTOCOL_FROZEN',protocolSha256:hash(fs.readFileSync(protocolPath))});
  console.log('Contract-correction protocol frozen');
} else {
  if (!['EXPLAIN','QA_MEANING'].includes(mode)) throw Error('SELECT_BOUNDED_INTENT');
  const lockPath=base+'m5-final-runtime.lock';fs.closeSync(fs.openSync(lockPath,'wx'));
  try {
    const protocolBytes=fs.readFileSync(protocolPath);const protocol=JSON.parse(protocolBytes);const protocolSha256=hash(protocolBytes);
    for(const [p,h] of Object.entries(protocol.files)) if(hash(fs.readFileSync(p))!==h)throw Error('FROZEN_SOURCE_CHANGED');
    if(hash(fs.readFileSync(base+'m5-v4-development-corpus.json'))!==protocol.corpusSha256)throw Error('CORPUS_CHANGED');
    const rows=fs.readFileSync(ledgerPath,'utf8').trim().split(/\r?\n/).map(JSON.parse);
    if(!rows.some(r=>r.event==='PROTOCOL_FROZEN'&&r.protocolSha256===protocolSha256))throw Error('PROTOCOL_CHANGED');
    if(rows.some(r=>r.event==='TASK_START'&&r.intent===mode))throw Error('ALREADY_ATTEMPTED');
    const last=rows.filter(r=>r.event==='TASK_RESULT').at(-1);
    if(last){const wait=Math.max(0,65_000-(Date.now()-Date.parse(last.observedAt)));if(wait){console.log(JSON.stringify({pacingWaitMs:wait}));await new Promise(r=>setTimeout(r,Math.min(wait,60_000)));if(wait>60_000)await new Promise(r=>setTimeout(r,wait-60_000));}}
    const env=parseEnv(fs.readFileSync('.env','utf8'));const fixture=JSON.parse(fs.readFileSync(base+'m5-final-runtime-fixture.json'));
    const login=await fetch('http://localhost:8000/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:env.E2E_STUDENT_FREE_EMAIL,password:env.E2E_PASSWORD})}).then(r=>r.json());
    if(!login.data?.accessToken)throw Error('LOGIN_FAILED');
    append({event:'TASK_START',intent:mode,protocolSha256,unitId:fixture.learnerUnitId,buildSha256:hash(fs.readFileSync('services/course-service/dist/draft-assistance/unit-explanation.domain.js'))});
    const started=Date.now();const response=await fetch('http://localhost:8000/course/api/learning-units/'+fixture.learnerUnitId+'/assistance',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+login.data.accessToken},body:JSON.stringify({intent:mode}),signal:AbortSignal.timeout(45_000)});const body=await response.json();
    append({event:'TASK_RESULT',intent:mode,protocolSha256,httpStatus:response.status,latencyMs:Date.now()-started,response:body.data,mainReview:'PENDING'});
    console.log(JSON.stringify({intent:mode,httpStatus:response.status,status:body.data?.status,reason:body.data?.reason,attempts:body.data?.attemptCount}));
  } finally {fs.unlinkSync(lockPath);}
}
