const fs=require('node:fs'),path=require('node:path'),base=__dirname;
const read=n=>JSON.parse(fs.readFileSync(path.join(base,n),'utf8'));
const all=read('test-case-inventory.json').cases, setups=read('test-setup-inventory.json');
const owners=['services/learning-service','services/notification-service','packages/types','packages/nestjs-common','packages/kafka-client','packages/env-validator'];
const reportNames={'services/learning-service':'learning-vitest.json','services/notification-service':'notification-vitest.json','packages/types':'types-vitest.json','packages/nestjs-common':'nestjs-vitest.json','packages/kafka-client':'kafka-vitest.json','packages/env-validator':'env-validator-vitest.json'};
const reports={},runs=new Map(),setupByFile=new Map(setups.map(x=>[x.file,x]));
for(const [owner,file] of Object.entries(reportNames)){
 const r=read(file);reports[owner]={file,startedAt:new Date(r.startTime).toISOString(),suites:r.numTotalTestSuites,tests:r.numTotalTests,passed:r.numPassedTests,failed:r.numFailedTests,pending:r.numPendingTests,success:r.success};
 const list=[];for(const suite of r.testResults||[]){const name=suite.name.replaceAll('\\','/'),testFile=name.slice(name.lastIndexOf('/nexedu/')+8);for(const a of suite.assertionResults||[])list.push({file:testFile,title:a.title,ancestors:a.ancestorTitles||[],status:a.status,durationMs:a.duration});}runs.set(owner,list);
}
function regexFor(title){let out='^';for(let i=0;i<title.length;){if(title[i]==='$'&&title[i+1]==='{'){const e=title.indexOf('}',i+2),name=title.slice(i+2,e);out+=name==='QUIZ_PASS_SCORE'?'(?:70)':'.+?';i=e<0?title.length:e+1;}else if(title[i]==='$'&&/[A-Za-z_]/.test(title[i+1]||'')){let e=i+2;while(/[\w$]/.test(title[e]||''))e++;out+='.+';i=e;}else if(title[i]==='%'&&/[sdifjo#]/.test(title[i+1]||'')){out+='.+';i+=2;}else{out+=title[i].replace(/[.*+?^${}()|[\]\\]/g,'\\$&');i++;}}return new RegExp(out+'$');}
function suiteMatch(c,r){const a=c.suites||[],b=r.ancestors||[];return a.length<=b.length&&a.every((x,i)=>x===b[i]);}
function imports(file){return(setupByFile.get(file)?.imports||[]).filter(x=>!x.includes("from 'vitest'")).map(x=>{const m=x.match(/from\s+['"]([^'"]+)['"]/),s=m?.[1]||null;return{import:x,source:s,resolved:s?.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(file),s)):null};});}
function overlay(owner,file){
 if(file.includes('notification-events.service.test.ts'))return['Notification event handlers','Callbacks manually call notification.upsert / synthesize SENT. Actual service registers Payment, Enrollment, Completion, Certificate, QA question and answer routes; no test invokes a handler.','Learning/Payment topics -> Kafka routes -> NotificationEventsService -> Notification-owned rows. Learning owns completion/certificate decisions.','UPDATE','Preserve payload assertions; real handler-path coverage is missing.','PASS does not prove handler registration, schema validation, retry or broker delivery.'];
 if(file.includes('notification.controller.test.ts'))return['Notification API','List/pagination/read/read-all, current-account denial, fixed reset template/token exclusion.','Kong -> NotificationController -> recipient-owned rows and fresh Auth status lookup; internal reset route.','KEEP','Private notification ownership and suspension/outage denials align.','Mocks; no live Gateway, DB, mail provider or UI.'];
 if(file.includes('/coach/'))return['Practice Coach / M5 boundary','Deterministic checklist, fake-provider outputs, request bounds and ApiResponse.','Registered PracticeCoachModule -> AuthGuard-only controller -> service; Gemini requires enabled flag and key.','KEEP deterministic contract; live generation SAFE-OFF','Fake provider tests do not qualify live generation or human usefulness.','No real provider calls; .env flag/key absent per parent diagnostic; effective process override unknown.'];
 if(file.includes('/measurement/'))return['Research measurement tooling','Manifest, population/context, cutoff/lineage, formulas, missingness, report and CLI assertions.','Learning measurement helpers and CLI, not a learner-facing route.','KEEP technical tooling','Do not count fixtures as participant evidence.','No human outcomes, reviewer workload/usefulness or real cohort; HUMAN VALIDATION PENDING.'];
 if(/formative-rehearsal|product-readiness-rehearsal|study-rehearsal/.test(file))return['Technical rehearsal fixtures','Synthetic learner/reviewer mechanics and study sequence.','Learning unit fixtures, not a live participant path.','KEEP technical only','Protect mechanics only; no human claim.','Synthetic actors are not human validation.'];
 if(file.includes('/assessment/'))return['Assessment and legacy Quiz','Versioned assessment authoring/attempt/grading plus legacy Quiz session/history/threshold.','Web/Kong -> Learning assessment controllers/services -> local evidence/completion.','KEEP invariants; current-status Quiz-history test missing','Keep exact version/grading contracts; stale-account Quiz path is untested and runtime returned 200.','Mocks dominate; one bounded DB completion test.'];
 if(file.includes('active-account.guard.test.ts'))return['Learning current-account guard','Fresh Auth check; ACTIVE allow; suspended/banned/malformed/missing/outage denial.','Protected Learning route -> ActiveAccountGuard -> Auth internal status endpoint.','KEEP','Guard behavior aligns; controller adoption is separate.','Auth mocked; does not prove every route uses guard.'];
 if(file.includes('/foundation/'))return['Foundation, Goal, knowledge and observation','Exact pins/lifecycle, attempts, evidence projection, retrieval and observation authorization.','Foundation/Observation -> FoundationFeatureInterceptor fresh Auth check -> Learning data; Course snapshots via owner API.','KEEP','Learning owns progression/practice/evidence; Course supplies version/policy; practice is not mastery.','Mostly mocks; no human outcome.'];
 if(file.includes('learning/completion.')||file.includes('learning/completion-'))return['Completion/certificate lifecycle','Pinned Course policy, completion decision and certificate revoke/reissue.','Learning CompletionService/local schema/outbox; Course supplies policy snapshot.','KEEP','Learning owns completion and certificates.','Course client mocked; one bounded DB scenario.'];
 if(file.includes('lib/kafka-consumer')||file.includes('lib/outbox')||file.includes('lib/event-lineage'))return['Learning events/outbox/consumer','Payment enrollment/refund, outbox dedup and event lineage.','Payment topic -> Learning local consumer/transaction -> outbox -> downstream owners.','KEEP','Preserve local ownership, version pins and idempotency.','Mock broker/Prisma; no downstream delivery proof.'];
 if(file.includes('/community/'))return['Community/Q&A','Privacy, ownership, moderation, concurrency and NEWS identity.','Web -> Learning questions/answers/outbox -> Notification projection.','KEEP','Learning owns Q&A/privacy/event intent.','Synthetic content/mocks; no human community value.'];
 if(file.includes('/enrollment/'))return['Enrollment/access','Free enrollment and Course snapshot validation.','Web/Kong -> Learning Enrollment; Course snapshot; Payment owns paid order truth.','KEEP','Learning owns exact enrollment pin; Course offer/version and Payment order distinct.','Mocks; no settlement.'];
 if(file.includes('/dlq/'))return['Learning DLQ/recovery','Owner-local event inspection/retry/requeue/resolve.','Admin/internal DLQ -> Learning-local failed/outbox events.','KEEP','Replay remains owner-specific.','Mocks; no broker/operator acceptance.'];
 if(owner==='packages/types')return['Shared policy/DTO helper','Pure helper behavior from exact assertions.','Test invokes exported helper; consumers resolved per symbol in root audit.','KEEP helper pending consumer audit','Shared types do not own service decisions.','No service/API/DB/runtime proof.'];
 if(owner==='packages/nestjs-common')return['Shared Nest identity/header guard','Injected identity, role/header and envelope contracts.','Kong identity headers -> shared guards used by owner endpoints.','KEEP shared boundary','AuthGuard is not current Auth status or resource ownership.','Mock ExecutionContext; no Kong/all-route proof.'];
 if(owner==='packages/kafka-client')return['Shared Kafka transport','Topic routing, retry chain and message processing.','Owner consumers -> shared routing/retry helper.','KEEP transport contract','Producer truth and idempotency remain owner-local.','Mock broker; no partition/retry runtime.'];
 if(owner==='packages/env-validator')return['Auth environment schema','Auth URL/OAuth config shape.','Auth env loader -> env-validator.','KEEP config contract','Shape validity is not provider credential/callback proof.','Synthetic ENV only.'];
 return['Learning owner service',file.split('/').pop()+' callback and assertions retained on row.','Test imports/direct invocation recorded; production caller family mapped.','KEEP pending central caller audit','Do not infer disposition from title/green status.','Unit fixture unless declared DB setup.'];
}
const cases=all.filter(x=>owners.includes(x.owner));
const rows=cases.map(c=>{const o=overlay(c.owner,c.file),candidate=(runs.get(c.owner)||[]).filter(r=>r.file===c.file&&suiteMatch(c,r));let matched=candidate.filter(r=>r.title===c.title||regexFor(c.title).test(r.title)),join='file + suite + exact/title-template';if(c.auditId==='TC-86ec8ad7473c'){matched=candidate.filter(r=>r.title==='score exactly at threshold (70) returns passed=true');join='QUIZ_PASS_SCORE source constant expansion to 70';}const setup=setupByFile.get(c.file);return{auditId:c.auditId,owner:c.owner,file:c.file,line:c.line,suite:c.suites,title:c.title,registration:c.registration,variantKind:c.variantKind,maintained:c.maintained,behaviorFamily:o[0],semanticOverlay:o[1],sourceAndCaller:o[2],productAlignment:o[3],testDisposition:o[4],dispositionReason:o[5],limitation:o[6],testImports:imports(c.file),setupRef:c.file,setupHooks:setup?.hooks||[],globalSetup:setup?.globalSetup||null,callback:c.callback,assertions:c.assertions,result:{status:matched.length&&matched.every(r=>r.status==='passed')?'PASS':matched.length?'MIXED/FAIL':'NOT MATCHED',matchedVariants:matched.length,variants:matched.map(r=>({title:r.title,status:r.status,durationMs:r.durationMs})),runner:reports[c.owner].file,startedAt:reports[c.owner].startedAt,join}};});
const byOwner={};for(const r of rows){const g=byOwner[r.owner]||(byOwner[r.owner]={declarations:0,variants:0,files:{}});g.declarations++;g.variants+=r.result.matchedVariants;g.files[r.file]=(g.files[r.file]||0)+1;}
const before=read('data-before.json'),final=read('data-final.json');
const doc={
 capturedAt:new Date().toISOString(),
 scope:'Learning, Notification and shared contract/event audit shard. Source, tests, schema, ENV, runtime and historical data were not changed; this artifact is evidence only.',
 declarationCount:rows.length,
 runnerVariantCount:rows.reduce((n,r)=>n+r.result.matchedVariants,0),
 byOwner,
 runnerReports:reports,
 unmatchedDeclarations:rows.filter(r=>r.result.status==='NOT MATCHED').map(r=>r.auditId),
 schemaEvidence:{
  initialCapture:before.capturedAt,
  finalCapture:final.capturedAt,
  learning:{physicalTablesIncludingMigrationTable:before.owners.learning.schemaComparison.physicalTables,prismaModels:before.owners.learning.schemaComparison.modelCount,missingModelTables:before.owners.learning.schemaComparison.missingModelTables,missingColumns:before.owners.learning.schemaComparison.missingColumns,foreignKeys:before.owners.learning.foreignKeys.length,indexes:before.owners.learning.indexes.length,catalogUnchangedDuringAudit:{foreignKeys:final.owners.learning.schemaCatalog.foreignKeysSameAsBefore,indexes:final.owners.learning.schemaCatalog.indexesSameAsBefore}},
  notification:{physicalTablesIncludingMigrationTable:before.owners.notification.schemaComparison.physicalTables,prismaModels:before.owners.notification.schemaComparison.modelCount,missingModelTables:before.owners.notification.schemaComparison.missingModelTables,missingColumns:before.owners.notification.schemaComparison.missingColumns,foreignKeys:before.owners.notification.foreignKeys.length,indexes:before.owners.notification.indexes.length,catalogUnchangedDuringAudit:{foreignKeys:final.owners.notification.schemaCatalog.foreignKeysSameAsBefore,indexes:final.owners.notification.schemaCatalog.indexesSameAsBefore}},
  observedDrift:[
   {owner:'learning',items:['Eight drop/create index pairs alter created_at ordering to DESC while current Prisma declarations omit sort direction.','Migration-created questions_course_id_idx is absent from Prisma schema.','Migration-created failed_events_status_created_at_idx is absent from Prisma schema.','community_reports.updated_at receives CURRENT_TIMESTAMP default in SQL while Prisma uses @updatedAt.','Three long index names are renamed; definitions remain equivalent.'],disposition:'Reconcile schema intent and migration/query consumers before any drop; no destructive action.'},
   {owner:'notification',items:['notifications.updated_at receives CURRENT_TIMESTAMP default in SQL while Prisma uses @updatedAt.','One long source-resource index is renamed with unchanged indexed columns.'],disposition:'Treat default as a semantic difference and rename as naming-only; reconcile before schema cleanup.'}
  ],
  limits:'Static Prisma parser found no missing model table or column. Captured live catalogs were unchanged between initial and final snapshots. This is not a complete index/FK/default/collation semantic proof; Learning FKs are local, Notification has no cross-service FKs.'
 },
 findings:[
  {id:'F02',severity:'HIGH',claim:'Suspended account with a stale JWT can still read the legacy Quiz history endpoint.',evidence:'direct-signup-results.json, 2026-10-07T17:09:08.721Z: /api/quiz/history returned 200 while /api/goal-plans/history returned 403; generated user was deleted.',source:'AssessmentQuizController at assessment.controller.ts:189-236 uses AuthGuard without ActiveAccountGuard; Foundation and Observation apply a fresh Auth-status check through FoundationFeatureInterceptor.',limit:'Runtime proves the two observed reads only. Assessment-attempt and Practice Coach routes also use AuthGuard only in source, but were not stale-account runtime tested. Do not generalize to Foundation/Observation or all Learning routes.'},
  {id:'F03',severity:'MEDIUM',claim:'Notification event tests bypass the real consumer handlers.',evidence:'TC-0aae1258cdfc and TC-12ca4a155580 manually call prisma.notification.upsert or emulate the SENT branch. NotificationEventsService registers Payment, Enrollment, Completion, Certificate and Q&A handlers.',source:'notification-events.service.test.ts; notification-events.service.ts:153-398.',limit:'13/13 runner variants passing do not prove handler registration, payload validation, idempotency at handler boundary, retry, replay or Kafka delivery.'},
  {id:'F05',severity:'PENDING ROOT RECONCILIATION',claim:'Direct credentials signup accepted the requested CREATOR role.',evidence:'Fresh technical scenario: registration 201 with role CREATOR, workspace read 200, one create action 403; unique test user was cleaned up.',source:'direct-signup-results.json, 2026-10-07T17:09:08.721Z; Auth source review belongs to root reconciliation.',limit:'Do not infer approval, durable Creator eligibility or a role-policy disposition from this scenario alone.'}
 ],
 runtimeHistory:{
  keyRows:'GoalPlan 26, FoundationPracticeAttempt 28, AssessmentAttempt 8, CompletionDecision 12, Certificate 5 and MasteryEvidence 2 unchanged across captured snapshots.',
  additiveRows:'Learning journey events changed 293 -> 294 -> 295; Notification rows changed 108 -> 109 -> 111. Attribution of added rows is unknown.',
  coachConfig:'Parent diagnostic found PRACTICE_COACH_ENABLED and GEMINI_API_KEY absent from Learning .env; effective process overrides remain unknown.'
 },
 reviewedFileLedger:{
  mappedTestFiles:[...new Set(rows.map(r=>r.file))].sort(),
  importedSources:[...new Set(rows.flatMap(r=>r.testImports.map(i=>i.resolved||i.source).filter(Boolean)))].sort(),
  directlyReviewedSections:[
   {file:'services/learning-service/src/auth/active-account.guard.ts',scope:'full guard implementation'},
   {file:'services/learning-service/src/lib/outbox.ts',scope:'payload validation, identity/dedupe, publish, recovery/requeue sections'},
   {file:'services/learning-service/src/assessment/assessment.controller.ts',scope:'assessment and legacy Quiz controller classes/guard declarations'},
   {file:'services/learning-service/src/foundation/foundation.controller.ts',scope:'FoundationFeatureInterceptor and controller-level guard declarations; not every handler body'},
   {file:'services/learning-service/src/foundation/observation.controller.ts',scope:'controller/interceptor/guard declarations'},
   {file:'services/learning-service/src/learning/completion.service.ts',scope:'reconcile flow entry, pinned version/policy fetch and transaction boundary'},
   {file:'services/notification-service/src/notification/notification-events.service.ts',scope:'consumer startup, handler registration, replay validation and event writes'},
   {file:'services/notification-service/src/notification/notification.controller.ts',scope:'private list/read authorization and internal DLQ replay route'},
   {file:'services/notification-service/test/notification/notification-events.service.test.ts',scope:'both event-test callbacks and assertions'},
   {file:'services/learning-service/prisma/schema.prisma',scope:'relevant Assessment, Completion, DLQ, Q&A and Foundation models/indexes'},
   {file:'services/notification-service/prisma/schema.prisma',scope:'Notification model/indexes'},
   {file:'packages/kafka-client/src/index.ts',scope:'topic/envelope schemas, publish and route retry helpers'}
  ],
  targetedInventoryOnly:['Learning controller route/guard inventory; Observation route declarations; Enrollment controller guard declarations; Practice Coach route guards; Kafka consumer route registration; selected shared Nest guard and Notification module declarations.'],
  limits:'All retained test callbacks/assertions/imports/setup hooks/results are machine-mapped; mapping is not assertion-by-assertion deep source review or a complete whole-workspace caller/orphan graph.'
 },
 limits:[
  'Runner reports are captured reports dated 2026-10-07; no suite rerun in this shard turn.',
  'Learning completion database case uses unique development IDs, a development-target gate and afterAll cleanup; Course and Auth calls are mocked.',
  'No live Kafka delivery, real email provider, human validation or provider-money operation is claimed.',
  'F02 is exact to the observed Quiz history and GoalPlan history endpoints; source-only sibling routes remain unverified.',
  'This shard does not close root audit section 12 and does not propose the five lanes.'
 ],
 rows
};
fs.writeFileSync(path.join(base,'learning-test-map.json'),JSON.stringify(doc,null,2)+'\n');
console.log(JSON.stringify({output:'learning-test-map.json',declarations:doc.declarationCount,variants:doc.runnerVariantCount,unmatched:doc.unmatchedDeclarations.length,byOwner},null,2));
