import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { resolveDevelopmentTarget, verifyDevelopmentTarget, targetEnvironment } from '../../scripts/lib/development-targets.mjs';

const root = process.cwd();
const local = path.join(root, '.tmp/wp09-quality-20261022-c1');
const output = path.join(root, 'docs/evidence/agent1/wp09-20261022-quality-v2-c1');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const json = p => JSON.parse(read(p));
const hash = v => createHash('sha256').update(v).digest('hex');
const save = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2) + '\n', {flag:'wx'});
const owner = 'nexedu-canonical-student-free';
const profileName = 'wp09-groq-quality-1024-20261022';
const action = process.argv[2];

if (action === 'prepare') {
  fs.mkdirSync(output, {recursive:true});
  const cases = json('services/learning-service/test/learning-operator/eval/v2/cases.json');
  const selected = cases.cases.find(c => c.id === 'G-001');
  save('approval.json', {kind:'PO_EXPLICIT_SINGLE_SMOKE', observedAt:new Date().toISOString(), model:'openai/gpt-oss-120b', provider:'groq', plan:'Free', paidUsd:0,
    selectedCaseId:selected.id, goal:selected.prompt, maxTasks:1, allowApply:false, maxDecisions:8, maxTools:12, maxCallMs:15000, maxActiveMs:120000,
    authorizeConfirmCreate:false, authorizeRerun:false, qualificationPass:false, source:'Current user message: WP09 Limited Groq Real-Model Smoke Test'});
  const quota = json('docs/evidence/agent1/wp09-20261022-bounded-v2/groq-quota-config.json');
  quota.logPath = 'docs/evidence/agent1/wp09-20261022-quality-v2-c1/provider-usage.jsonl';
  save('groq-quota-config.json', quota);
  let profile = read('docs/evidence/agent1/wp09-20261022-bounded-v2/profile-A-smoke-pending.env');
  profile = profile.replace('NEXEDU_OPERATOR_ENABLED=false','NEXEDU_OPERATOR_ENABLED=true')
    .replace('NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED=false','NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED=true')
    .replace('NEXEDU_OPERATOR_PROFILE_VERSION=wp09-groq-free-minimal-v2',`NEXEDU_OPERATOR_PROFILE_VERSION=${profileName}`)
    .replace(/^NEXEDU_OPERATOR_FIXTURE_TEXT_HASHES=.*$/m,`NEXEDU_OPERATOR_FIXTURE_TEXT_HASHES=${hash(JSON.stringify(selected.prompt))}`);
  fs.writeFileSync(path.join(output,'profile-A.env'),profile,{flag:'wx'});
  const manifest=json('services/learning-service/test/learning-operator/eval/v2/manifest.json');
  manifest.evaluationId='wp09-20261022-single-smoke-v2';
  manifest.casesPath='../../../../services/learning-service/test/learning-operator/eval/v2/cases.json';
  manifest.provider.approved=true; manifest.provider.profileVersion=profileName;
  manifest.budget.accountQuotaVerified=true; manifest.budget.evaluatorEnforcedQuota=true;
  manifest.budget.quotaConfigPath='docs/evidence/agent1/wp09-20261022-quality-v2-c1/groq-quota-config.json';
  manifest.budget.callTokenDayBatchCeilings={rpm:30,rpd:1000,tpm:8000,tpd:200000,maxRequests:8,batchTokens:200000};
  manifest.approval={...manifest.approval,providerCallsAuthorized:true,scope:'ONE_SMOKE_ONLY_NOT_BENCHMARK',selectedCaseIds:['G-001'],maxTasks:1,allowApply:false};
  manifest.frozen.profiles.A=profileName; manifest.frozen.status='ONE_SMOKE_APPROVED'; manifest.status='ONE_SMOKE_APPROVED';
  manifest.frozen.sourceBindings=manifest.frozen.sourceBindings.filter(b=>!b.name.includes('quota-template'));
  for(const filename of ['approval.json','groq-quota-config.json','profile-A.env']) {
    const p=`docs/evidence/agent1/wp09-20261022-quality-v2-c1/${filename}`;
    manifest.frozen.sourceBindings.push({name:`approved-smoke-${filename}`,path:p,sha256:hash(read(p))});
  }
  save('manifest.json',manifest);
  console.log('Prepared separate approved single-smoke profile/manifest; original v2 untouched');
}

if (action === 'snapshot') {
  const target=resolveDevelopmentTarget('learning'); await verifyDevelopmentTarget(target);
  const db=new pg.Client({connectionString:target.connectionString,connectionTimeoutMillis:15000});
  await db.connect();
  try {
    await db.query('BEGIN READ ONLY');
    const live=await db.query(`SELECT count(*)::int AS count FROM learning_operator_tasks WHERE status IN ('QUEUED','RUNNING','WAITING_INPUT','WAITING_CONFIRMATION')`);
    const plans=await db.query('SELECT id,status,revision,md5(document::text) AS document_hash,md5(learning_state::text) AS learning_hash FROM personal_roadmaps WHERE owner_id=$1 ORDER BY id',[owner]);
    const commands=await db.query('SELECT count(*)::int AS count FROM personal_roadmap_commands WHERE owner_id=$1',[owner]);
    const smokeTasks=await db.query('SELECT id,status,"workerSlot","activeUsedMs","decisionCount","toolCount","actualUsdMicros","reservedUsdMicros",outcome FROM learning_operator_tasks WHERE "profileVersion" LIKE $1',[`${profileName}@%`]);
    const ops=await db.query('SELECT o.id,o.status,o."planId",o."receiptKey",o."grantAt" FROM learning_operator_operations o JOIN learning_operator_tasks t ON t.id=o."taskId" WHERE t."profileVersion" LIKE $1',[`${profileName}@%`]);
    const attempts=await db.query('SELECT a.id,a."attemptNumber",a.status,a.outcome,a."actualUsdMicros" FROM learning_operator_usage_attempts a JOIN learning_operator_tasks t ON t.id=a."taskId" WHERE t."profileVersion" LIKE $1 ORDER BY a."attemptNumber"',[`${profileName}@%`]);
    await db.query('ROLLBACK');
    const result={observedAt:new Date().toISOString(),targetGuard:'VERIFIED_READ_ONLY',liveTasks:live.rows[0].count,ownerPlans:plans.rows,ownerCommandCount:commands.rows[0].count,tasks:smokeTasks.rows,operations:ops.rows,attempts:attempts.rows};
    save(process.argv[3] ?? 'db-before.json', result);
    console.log(JSON.stringify({guard:result.targetGuard,liveTasks:result.liveTasks,plans:result.ownerPlans.length,smokeTasks:result.tasks.length}));
  } finally {await db.end();}
}

if (action === 'start') {
  const service=process.argv[3];
  const target=resolveDevelopmentTarget(service); await verifyDevelopmentTarget(target);
  const rootEnv=parseEnv(read('.env')); const serviceEnv=parseEnv(read(`services/${service}-service/.env`));
  const env=targetEnvironment(target,{...process.env,...rootEnv,...serviceEnv});
  env.PORT=({auth:'3001',course:'3002',learning:'3006'})[service];
  const args=[];
  if(service==='learning') {
    Object.assign(env,parseEnv(read('docs/evidence/agent1/wp09-20261022-quality-v2-c1/profile-'+(process.env.WP09_EVAL_ARM || 'A')+'.env')));
    env.NEXEDU_OPERATOR_API_KEY=serviceEnv.GROQ_API_KEY || rootEnv.GROQ_API_KEY;
    if(!env.NEXEDU_OPERATOR_API_KEY) throw new Error('Configured Groq key missing');
    if ((process.env.WP09_EVAL_ARM || 'A') === 'A') {
      env.NEXEDU_WP09_QUOTA_CONFIG='docs/evidence/agent1/wp09-20261022-quality-v2-c1/groq-quota-config.json';
      env.WP09_SMOKE_EVIDENCE=output;
      args.push('--import',pathToFileURL(path.join(local,'bootstrap.mjs')).href);
    }
  }
  args.push(path.join(root,`services/${service}-service/dist/main.js`));
  const log=fs.openSync(path.join(local,`${service}.log`),'a');
  const child=spawn(process.execPath,args,{cwd:path.join(root,`services/${service}-service`),env,windowsHide:true,detached:true,stdio:['ignore',log,log]});
  child.unref(); fs.closeSync(log);
  fs.writeFileSync(path.join(local,`${service}.pid`),String(child.pid));
  console.log(`${service} target verified; owned PID ${child.pid}`);
}
