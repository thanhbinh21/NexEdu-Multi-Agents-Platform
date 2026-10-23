import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { resolveDevelopmentTarget, verifyDevelopmentTarget, targetEnvironment } from '../../../../scripts/lib/development-targets.mjs';

const root = process.cwd();
const local = path.join(root, '.tmp/wp09-gemini-20261022');
const output = path.join(root, 'docs/evidence/agent1/wp09-20261022-gemini-compare-v1');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const json = p => JSON.parse(read(p));
const hash = v => createHash('sha256').update(v).digest('hex');
const save = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2) + '\n', {flag:'wx'});
const owner = 'nexedu-canonical-student-free';
const profileName = 'wp09-gemini-compare-20261022';
const action = process.argv[2];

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
    Object.assign(env,parseEnv(read('docs/evidence/agent1/wp09-20261022-gemini-compare-v1/profile.env')));
    env.NEXEDU_OPERATOR_API_KEY=serviceEnv.GEMINI_API_KEY||serviceEnv.GOOGLE_API_KEY||rootEnv.GEMINI_API_KEY||rootEnv.GOOGLE_API_KEY;
    if(!env.NEXEDU_OPERATOR_API_KEY)throw Error('Existing Gemini key missing');
    const selectedKeyHash=hash(env.NEXEDU_OPERATOR_API_KEY);
    if(selectedKeyHash!==json('docs/evidence/agent1/wp09-20261022-gemini-compare-v1/model-access.json').keyFingerprintSha256
      || selectedKeyHash!==json('docs/evidence/agent1/wp09-20261022-gemini-compare-v1/gemini-free-proof.json').configuredKeyFingerprintSha256)throw Error('Configured key differs from approved model-access/proof binding');
    delete env.NEXEDU_WP09_QUOTA_CONFIG;
    env.NEXEDU_WP09_GEMINI_QUOTA_CONFIG='docs/evidence/agent1/wp09-20261022-gemini-compare-v1/gemini-quota-config.json';
    env.WP09_SMOKE_EVIDENCE=output;env.WP09_REPO_ROOT=root;
    args.push('--import',pathToFileURL(path.join(output,'bootstrap.mjs')).href);
  }
  args.push(path.join(root,`services/${service}-service/dist/main.js`));
  const log=fs.openSync(path.join(local,`${service}.log`),'a');
  const child=spawn(process.execPath,args,{cwd:path.join(root,`services/${service}-service`),env,windowsHide:true,detached:true,stdio:['ignore',log,log]});
  child.unref(); fs.closeSync(log);
  fs.writeFileSync(path.join(local,`${service}.pid`),String(child.pid));
  console.log(`${service} target verified; owned PID ${child.pid}`);
}
