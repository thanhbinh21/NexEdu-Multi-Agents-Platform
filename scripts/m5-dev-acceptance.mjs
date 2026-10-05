// Normal development owner/API acceptance. No provider activation or secret output.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { parseEnv } from 'node:util';
import { PrismaClient } from '../services/course-service/src/generated/prisma/index.js';
import { createRequire } from 'node:module';
import { resolveAndVerifyDevelopmentTargets } from './lib/development-targets.mjs';

const env = parseEnv(fs.readFileSync('.env', 'utf8'));
const { PrismaPg } = createRequire(new URL('../services/course-service/package.json',import.meta.url))('@prisma/adapter-pg');
const api = 'http://localhost:8000';
const artifact = 'scripts/fixtures/m5-dev-runtime-acceptance.json';
const evidence = { classification:'TECHNICAL_DEVELOPMENT_EVIDENCE', observedAt:new Date().toISOString(), providerCalls:0, humanValidation:'PENDING', checks:[] };
async function call(route, body, token, method='POST') {
  const response=await fetch(api+route,{method,headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25_000)});
  const result=await response.json();return {status:response.status,data:result.data};
}
function check(name, actual, expected) {
  evidence.checks.push({name,actual,expected,pass:actual===expected});
  if(actual!==expected) throw Error(name);
}
async function login(name) {
  const result=await call('/auth/login',{email:env[name],password:env.E2E_PASSWORD});
  check('login-'+name,result.status,200);
  return result.data.accessToken;
}
const [{connectionString}]=await resolveAndVerifyDevelopmentTargets(['course']);
const url=new URL(connectionString);const sslMode=url.searchParams.get('sslmode');url.searchParams.delete('sslmode');url.searchParams.delete('channel_binding');
const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),ssl:sslMode?{rejectUnauthorized:!['require','prefer','no-verify'].includes(sslMode)}:undefined})});
const key='M5_AI_ACCEPTANCE';
let fixtureCreated=false;
try {
  if(await db.goalLearningPack.findUnique({where:{key},select:{id:true}})) throw Error('EXISTING_FIXTURE_NOT_OVERWRITTEN');
  const admin=await login('E2E_ADMIN_EMAIL');
  const creator=await login('E2E_INSTRUCTOR_EMAIL');
  const student=await login('E2E_STUDENT_FREE_EMAIL');
  const corpus=JSON.parse(fs.readFileSync('scripts/fixtures/m5-dev-qualification-corpus-v3.json','utf8'));
  const source={...corpus.source,reviewedAt:new Date().toISOString(),useBasis:'ORIGINAL_PLATFORM_CONTENT',attribution:'NexEdu synthetic development fixture'};
  delete source.excerpt;
  const fields=corpus.manualBaseline.fields;
  const unit={key:'HTTP_SYNTHETIC',title:'Synthetic public HTTP unit',order:0,conceptKey:'http-exchange',...fields,sourceReferences:[source],freshnessAt:new Date().toISOString(),estimatedMinutes:5,prerequisiteKeys:[],assessmentBlueprint:{claims:[],rubric:[]},practiceItems:[]};
  const created=await call('/course/api/creator/goal-packs',{key,title:'M5 synthetic acceptance',description:'Bounded development scenario',goalId:'FOUNDATION',targetClaims:[],requirements:[],prerequisites:[],sourceReferences:[source],units:[unit]},admin);
  check('create-owner-draft',created.status,201);fixtureCreated=true;
  const versionId=created.data.id;
  let draft=await call(`/course/api/creator/goal-pack-versions/${versionId}`,null,admin,'GET');
  const unitId=draft.data.units[0].id;
  const referenceId=crypto.createHash('sha256').update(JSON.stringify({uri:source.uri,version:source.version,locator:source.locator||null})).digest('hex');
  const reviewBody={expectedUpdatedAt:draft.data.updatedAt,referenceId,excerpt:corpus.source.excerpt,dataClass:'SYNTHETIC',rightsConfirmed:true,externalProcessingAllowed:true,providers:['gemini','groq']};
  const denied=await call(`/course/api/admin/goal-pack-versions/${versionId}/units/${unitId}/ai-source-review`,reviewBody,creator);
  check('non-admin-review-denied',denied.status,403);
  const reviewed=await call(`/course/api/admin/goal-pack-versions/${versionId}/units/${unitId}/ai-source-review`,reviewBody,admin);
  check('admin-review',reviewed.status,200);
  const grants=await call(`/course/api/creator/goal-pack-versions/${versionId}/units/${unitId}/ai-source-reviews`,null,admin,'GET');
  check('review-does-not-grant-owner-consent',grants.data.sources[0].allowed,false);
  const grantBody={expectedUpdatedAt:reviewed.data.updatedAt,referenceId,expectedExcerptHash:grants.data.sources[0].excerptHash,allow:true};
  const foreign=await call(`/course/api/creator/goal-pack-versions/${versionId}/units/${unitId}/ai-source-grant`,grantBody,creator);
  check('foreign-owner-grant-denied',foreign.status,403);
  const granted=await call(`/course/api/creator/goal-pack-versions/${versionId}/units/${unitId}/ai-source-grant`,grantBody,admin);
  check('actual-owner-grant',granted.status,200);
  const config=await call('/course/api/creator/draft-assistance/config',null,admin,'GET');
  check('creator-serving-safe-off',config.data.enabled,false);
  const proposal=await call(`/course/api/creator/goal-pack-versions/${versionId}/units/${unitId}/draft-assistance`,{requestId:crypto.randomUUID(),expectedUpdatedAt:granted.data.updatedAt,claim:'Local private note',unitOutline:'Local private outline',learnerLevel:'BEGINNER',sourceBundle:[corpus.source]},admin);
  check('safe-off-keeps-provider-disabled',proposal.status,409);
  const publicFixture=await call(`/course/api/public/goal-packs/${key}`,null,null,'GET');
  check('synthetic-fixture-not-public',publicFixture.status,404);
  const publicSearch=await call('/course/api/public/discovery?q=HTTP&kind=UNIT',null,null,'GET');
  check('public-discovery',publicSearch.status,200);
  const publicUnit=publicSearch.data.items[0]?.id;
  if(publicUnit) {
    const anonymous=await call(`/course/api/learning-units/${publicUnit}/assistance`,{intent:'SUMMARY'});
    check('learner-assistance-auth-required',anonymous.status,401);
    const assistance=await call(`/course/api/learning-units/${publicUnit}/assistance`,{intent:'SUMMARY'},student);
    check('learner-safe-off-api',assistance.status,200);
    check('learner-safe-off-reading-fallback',assistance.data.status,'DISABLED');
    check('learner-manual-path',assistance.data.fallback.kind,'READ_UNIT');
  }
} catch(error) {
  evidence.failureCode=error instanceof Error && /^[A-Za-z0-9_-]+$/.test(error.message)?error.message:'LOCAL_ACCEPTANCE_FAILURE';
  process.exitCode=1;
} finally {
  if(fixtureCreated) await db.goalLearningPack.delete({where:{key}});
  await db.$disconnect();
  fs.writeFileSync(artifact,JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({checks:evidence.checks.length,pass:evidence.checks.every(item=>item.pass),failureCode:evidence.failureCode,providerCalls:0,fixtureCleaned:fixtureCreated}));
}
