// Audit artifact builder. Does not load product modules or mutate product data.
const fs = require('node:fs');
const path = require('node:path');
const base = __dirname;
const read = name => { const raw=fs.readFileSync(path.join(base,name),'utf8').replace(/^\uFEFF/,'').trim(); try{return JSON.parse(raw);}catch{return JSON.parse(raw.slice(raw.indexOf('{')));} };
const inventory = read('test-case-inventory.json');
const setups = read('test-setup-inventory.json');
const rules = {
  'tests/architecture/service-database-isolation.test.ts': ['BOUNDARY', 'UPDATE', 'Regex guards foreign Prisma import spelling only; does not detect raw SQL, env URL or runtime foreign DB use.'],
  'tests/architecture/sepay-gateway-contract.test.ts': ['PAYMENT', 'KEEP', 'Static Kong exposure policy; receipt signature/idempotency are separately owner-tested.'],
  'tests/architecture/support-ticket-query.test.ts': ['SUPPORT', 'KEEP', 'Exact single ticket selection and rejection of duplicate/malformed inputs.'],
  'tests/architecture/support-context.test.ts': ['SUPPORT', 'KEEP', 'Exact typed version/attempt/context transport, URL limit, conflict and private-field exclusion. Owner authorization not established by helper output.'],
  'tests/architecture/return-intent.test.ts': ['IDENTITY', 'KEEP', 'Relative allowlisted nested continuation and exact versions; malicious path rejection. Legacy role aliases intentionally retained.'],
  'tests/architecture/notification-target.test.ts': ['NOTIFICATION', 'KEEP', 'Role-scoped same-origin routes, exact ticket dispatch, malformed metadata fallback.'],
  'tests/architecture/lesson-progress-sync.test.ts': ['LEARNING', 'KEEP', 'Whole-second persistence predicate, jitter and negative position normalization; not network persistence.'],
  'tests/architecture/learning-resource-bridge.test.ts': ['DISCOVERY', 'KEEP', 'Exact concept/id mapping, public versus enrolled resource gate and prerequisite selection; not semantic similarity/evidence transfer.'],
  'tests/architecture/kafka-contracts.test.ts': ['EVENTS', 'KEEP', 'Zod question/answer lineage schema; real outbox and broker consumption separate.'],
  'tests/architecture/draft-assistance-presentation.test.ts': ['AI-COMPATIBILITY', 'LEGACY-ONLY', 'Safe-off proposal presentation/retry/citation/abstention fallback helpers; no model quality qualification.'],
  'tests/tooling/m5-benchmark.test.ts': ['AI-COMPATIBILITY', 'LEGACY-ONLY', 'Synthetic preparation, exact hash/schema/citation/model/ledger guards; imports do not authorize provider calls or replay.'],
  'tests/tooling/m5-recovery.test.ts': ['AI-COMPATIBILITY', 'LEGACY-ONLY', 'Frozen input/review/attempt ordering and qualification guard helper assertions; no rerun of experiments.'],
  'tests/tooling/generate-inventory.test.ts': ['TOOLING', 'KEEP', 'Static route/topic parser determinism and workspace enumeration; scanner inventory is not semantic audit.'],
  'tests/tooling/development-targets.test.ts': ['DEVELOPMENT-SAFETY', 'KEEP', 'Allowlisted URL and owner command gate, credential-free error, mocked read-only transaction.'],
  'tests/tooling/development-identities.test.ts': ['DEVELOPMENT-SAFETY', 'KEEP', 'Stable development identity/password alias and idempotent credential reset. Legacy STUDENT/INSTRUCTOR aliases are intentional fixture inputs.'],
  'tests/tooling/copy-ai-to-learning-assessment.test.ts': ['LEGACY-MIGRATION', 'LEGACY-ONLY', 'Pure old-session field transform preserves pending/null lineage. No deployed historical migration replay evidence.'],
  'tests/seed/nextedu-simplification-publication.test.ts': ['CONTENT-VERSION', 'KEEP', 'Exact predecessor/draft/published/later history and duplicate version fail-closed gates.'],
  'tests/seed/nextedu-simplification-course.test.ts': ['CREATOR-CONTENT', 'KEEP', 'Exact revision and primary lesson resource save preserves authoring fields; rejects mismatched checkpoint.'],
  'tests/seed/canonical-version.test.ts': ['CONTENT-VERSION', 'KEEP', 'Occupied and newest draft version selection preserves published truth.'],
  'tests/seed/canonical-producer-contract.test.ts': ['FOUNDATION', 'KEEP', 'Content-derived producer identity and accepted standalone source-backed coverage pin. Seed data does not prove human learning.'],
  'tests/seed/canonical-course-mapping.test.ts': ['LEGACY-COMPLETION', 'LEGACY-ONLY', 'Exactly one completion-purpose producer; rejects ambiguity, does not substitute knowledge check.'],
  'tests/seed/canonical-catalog.test.ts': ['LEGACY-CURRICULUM', 'LEGACY-ONLY', 'Ten-course multi-chapter fixture/YouTube/free-paid/assessment checks validate historical corpus. They must not mandate this curriculum for new single-video creation.'],
  'tests/integration/goal-pack-publish-command.test.ts': ['CONTENT-VERSION', 'KEEP', 'Mocked Web action sends exact CAS timestamp and refuses missing revision without API call.'],
  'tests/integration/creator-pack-lifecycle-actions.test.ts': ['CONTENT-VERSION', 'KEEP', 'Mocked withdraw/restore preserve command ID, revision and expected actor across retries.'],
  'tests/integration/creator-pack-lifecycle-recovery.test.ts': ['CONTENT-VERSION', 'KEEP', 'Exact source/owner/version recovery with original command; bodyless/5xx remain uncertain, definite rejection resolved.'],
  'tests/integration/phase21-goal-journey.test.ts': ['LEARNING', 'KEEP', 'Safe unit link and pinned journey revision identity; unpinned editable goal helper.'],
  'tests/integration/gateway-smoke.test.ts': ['BOUNDARY', 'KEEP', 'Real Gateway/owner health and unauthenticated denial envelopes; owner checks gated by RUN_SERVICE_SMOKE.'],
};
for (const setup of setups.filter(s => s.file.startsWith('apps/web-client/'))) {
  let behavior = 'IDENTITY', action = 'KEEP', reason = 'Pure OAuth/cookie/draft helper and mocked Next action/callback assertions; no live Google consent or token exchange proof.';
  if (setup.file.includes('lesson-media')) [behavior,reason]=['MEDIA','Private proxy identity/receipt sanitization and allowlisted external/legacy YouTube; private byte playback separately exercised.'];
  if (setup.file.includes('learning-path')) [behavior,reason]=['CATALOG','Exact version/selection/return pin and truthful coverage label; helper checks do not prove authoring.'];
  if (setup.file.includes('creator-earnings')) [behavior,reason]=['PAYMENT','Refunded net exclusion and safe-off/unavailable payout copy; no settlement assertion.'];
  if (setup.file.includes('creator-content-overview')) [behavior,reason]=['CREATOR-CONTENT','Owner-unavailable stays unknown, draft/published/retired projection sorting; no false zero.'];
  rules[setup.file]=[behavior,action,reason];
}
const runs=[];
for(const name of fs.readdirSync(base).filter(n=>/results\.json$|vitest\.json$/.test(n))){
  try{const r=read(name);if(r.testResults)for(const f of r.testResults)for(const a of f.assertionResults||[])runs.push({file:f.name.replaceAll('\\','/').replace(/^.*?nexedu\//,''),title:a.title,fullTitle:a.fullName,status:a.status,evidence:name});}catch{}
}
const cases=inventory.cases.filter(c=>rules[c.file]).map(c=>{
  const [behavior,action,reason]=rules[c.file]; const setup=setups.find(s=>s.file===c.file);
  const pattern=new RegExp('^'+c.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/%[sdifjo#]/g,'.*')+'$');
  const variants=runs.filter(r=>r.file===c.file && pattern.test(r.title) && r.fullTitle?.startsWith(c.suites.join(' ')));
  const fileRuns=runs.filter(r=>r.file===c.file);
  return {...c,behavior,sourceMapping:setup?.imports.filter(i=>!i.includes('vitest'))||[],callerJourney:reason,assertionVerdict:'TEST-ASSERTION: exact callback/assertions preserved below; helper/mock/source-policy scope only unless gateway smoke',setupEvidence:setup,productAlignment:reason,proposedAction:action,proposedActionReason:reason,result:variants.length?variants:fileRuns.length?'EXECUTED FILE; declaration-to-variant join PENDING': 'NOT RUN: no durable matching runner artifact',runnerVariants:variants.length?variants:fileRuns,variantJoinStatus:variants.length?'EXACT TITLE JOIN':c.variantKind.includes('PARAMETERIZED')?'PENDING resolve each input to runner title':'PENDING runner artifact/join',reviewStatus:'ASSERTION/SETUP REVIEWED; source import mapping; full journey limits explicit'};
});
fs.writeFileSync(path.join(base,'root-web-test-map.json'),JSON.stringify({capturedAt:new Date().toISOString(),cases,count:cases.length,limit:'Case assertions/setup reviewed. Parameterized fuzzy joins remain PENDING; no automatic whole-system acceptance.'},null,2)+'\n');
const e2eRules={
 'access-recovery.spec.ts':['BOUNDARY','UPDATE','Read navigation/forged denial cases are retainable. Scenario1/2 accept both 200 and403, permitting false confidence; Scenario4 body/main visibility does not assert accessibility. Scenario5 mutates retained enrollment without restore; use bounded actor/enrollment and cleanup.'],
 'community-learning-bridge.spec.ts':['COMMUNITY','UPDATE','Hydration case only reads but relies on hard-coded paid learner rather than reusable identity; current login precondition unresolved. Expiry case mutates/deletes only newly created refresh token, requires verified Auth database wrapper.'],
 'core-learning-journey.spec.ts':['LEGACY-EVIDENCE','UPDATE','First case writes retained Goal/skill/path/submission/review/mastery without teardown and hard-codes old nexedu-demo actor versus canonical identity. Other cases use old seeded copy/framework; axe variants protect UI only. Use bounded current evidence fixture; Agent review never human validation.'],
 'core-product-journeys.spec.ts':['CORE-JOURNEY','UPDATE','Serial mixed mutating and readonly suite; S1 progress/S2 order/S3 answer/S4 attempts/cert/S5 support modify retained fixtures. I1/I2 pass slug to ID owner UI. A1/A2 regex matches loading h3 and h1. Keep negative/a11y invariants, split setup and replace stale selectors.'],
 'creator-course-authoring-draft.spec.ts':['LEGACY-CURRICULUM','UPDATE','Fixed title draft reused, revision/assessment writes without teardown. Legacy Course promise contract remains, but new authoring regression must use one-video fixture and guard cleanup.'],
 'creator-published-price-version.spec.ts':['OFFER-VERSION','UPDATE','Reuses fixed published Course and adds/republishes versions/content without cleanup. Preserve immutable offer contract with task-owned Course rather than retained history.'],
 'creator-evidence-review.spec.ts':['CREATOR-APPLICATION','UPDATE','Changes retained professional website, submits evidence and Admin approves; finally closes browser contexts only. Keep separate evidence versus eligibility invariant, require bounded identity/application.'],
 'creator-contribution-support.spec.ts':['SUPPORT','UPDATE','Reopens/reverifies/disposes and races replies on retained M4 ticket; ends CLOSED but preserves added history/version. Require unique case and reference cleanup.'],
 'creator-public-contribution.spec.ts':['CREATOR-CONTRIBUTION','UPDATE','Fixed private pack title reused, saves metadata with no cleanup. Right/ownership/CAS invariants relevant; bounded draft necessary.'],
 'creator-technology-publish-boundary.spec.ts':['TECHNOLOGY','UPDATE','Fixed slug may publish retained content when absent/unpublished; no cleanup. Independent reference/no mastery mapping policy relevant; use unique draft.'],
 'creator-studio-public-overview.spec.ts':['CREATOR-CONTRIBUTION','KEEP','Readonly Course-free Creator Studio/published pack exact key reload/mobile/console checks; P2 fixture precondition is distinct from runtime product policy.'],
 'creator-earnings-statement.spec.ts':['PAYMENT','LEGACY-ONLY','Readonly exact six-row historical fees/refund/payout fixture disclosure; historical synthetic settlement does not qualify provider-money.'],
 'creator-earnings-disabled-payout.spec.ts':['PAYMENT','KEEP','Readonly owner zero earnings versus unavailable response, injected GET-action outage/recovery and absent payout initiation.'],
 'creator-closure-continuity.spec.ts':['CREATOR-CONTINUITY','KEEP','Unique signup cleanup, task-owned order/project/pack cleanup and exact identity/history/CAS/lost-response protections. Credential/account cases mutate retained actor history even when ACTIVE restored: those two cases UPDATE bounded actor. Readonly closure check has accepted exact pin, not universal no-support policy.'],
 'pre-m6-admin-support-recovery.spec.ts':['SUPPORT','UPDATE','Creates unique ticket and lost-response reply but only closes ticket; no delete/outbox/event/notification cleanup. Runtime requires bounded cleanup plan before execution.'],
 'pre-m6-demo-consumption.spec.ts':['LEGACY-DEMO','LEGACY-ONLY','First case enrolls/completes retained learner with no restore; not replayed. Other two read approved Creator and demo disclosure; no real approval or human evidence.'],
 'pre-m6-product-journey.spec.ts':['DISCOVERY','UPDATE','Exact old pin/history obligations retained. Activity/Home labels and /dashboard/paths stale; 390 filter clear has intermittent unresolved outcome; API denials and guest quizzes remain valid.'],
 'pre-m6-learning-path-data.spec.ts':['CATALOG','UPDATE','Useful exact nine-module/source/quiz/optional Course fixture assertions; expected return origin omits newly explicit mode/role; title exact accepted corpus is not breadth demand.'],
 'nextedu-simplification.spec.ts':['SIMPLIFIED-CORE','KEEP','Readonly/local quiz/mobile/a11y/return intent/legacy reads; exact accepted corpus fixture. No generative call from prompt copying.'],
 'nextedu-simplification-policy.spec.ts':['SIMPLIFIED-CORE','KEEP','Unique task actors and exact cleanup; catalog CAS/idempotency/version pin, NONE/legacy support, paid resources, entitlement revoke and same-ID approval/revoke. Synthetic technical evidence only.'],
 'nextedu-simplification-consumer.spec.ts':['SIMPLIFIED-CORE','KEEP','Unique learner cleanup; real video/PDF/private recovery, exact pin/progress/content-only no-cert, catalog save/resume/two tabs/keyboard.'],
 'nextedu-simplification-authoring.spec.ts':['CREATOR-CONTENT','KEEP','Own unpublished unique single-video Paid draft and cleanup; normal UI round-trip, no publish or provider money.'],
 'm5-capability-disposition.spec.ts':['AI-COMPATIBILITY','LEGACY-ONLY','Generation permanently skipped historical rejection, manual cases require deleted task fixture/explicit flag; do not recreate/replay provider experiment for audit.'],
 'm5-ai-development.spec.ts':['AI-COMPATIBILITY','LEGACY-ONLY','Four frozen one-time evidence declarations excluded by normal config; immutable runner/ledger bytes, NOT RUN.'],
};
const observations=[];
function walk(report,file){for(const suite of report.suites||[])walk(suite,file);for(const spec of report.specs||[])for(const t of spec.tests||[])observations.push({file:'tests/e2e/'+spec.file.replaceAll('\\','/').split('/').pop(),line:spec.line,title:spec.title,expectedStatus:t.expectedStatus,result:t.status,actual:(t.results||[]).map(r=>({status:r.status,duration:r.duration,startTime:r.startTime,error:r.error?{message:r.error.message}:undefined})),evidence:file});}
const collection=read('e2e-collection.json');const collected=[];
function list(s){for(const q of s.suites||[])list(q);for(const q of s.specs||[])collected.push({file:'tests/e2e/'+q.file.replaceAll('\\','/').split('/').pop(),line:q.line,title:q.title,expectedStatuses:q.tests.map(t=>t.expectedStatus)});}list(collection);
for(const name of fs.readdirSync(base).filter(n=>/^e2e-.*results\.json$/.test(n))){try{walk(read(name),name);}catch{}}
const e2eCases=inventory.cases.filter(c=>c.file.startsWith('tests/e2e/')).map(c=>{
 const [behavior,action,reason]=e2eRules[path.basename(c.file)]||['UNKNOWN','PENDING','Rule missing'];const setup=setups.find(s=>s.file===c.file);
 let disposition=action,limit=reason;
 if(c.file.endsWith('creator-closure-continuity.spec.ts')&&/Creator credential exit|Account restriction/.test(c.title)){disposition='UPDATE';limit='NOT RUN: alters retained credential/account decision/event history; restoring ACTIVE does not restore versions/history. Use unique task actor.';}
 if(c.file.endsWith('access-recovery.spec.ts')&&/expired order|Scenario 3/.test(c.title))disposition='KEEP';
 const observed=observations.filter(o=>o.file===c.file&&o.line===c.line);const variants=collected.filter(o=>o.file===c.file&&o.line===c.line);
 return {...c,behavior,sourceMapping:{owner:behavior,exactEntryPoints:[...new Set((c.callback.match(/['"`]\/(?:course|learning|auth|payment|media|admin|dashboard|instructor|learn|community|technology|search|profile|support|creator|learning-packs)[^'"`\s]*/g)||[]))],imports:setup?.imports},assertionVerdict:'Callback/assertions read as technical browser/API evidence only; data/setup limits below',setupEvidence:setup,callerJourney:limit,productAlignment:limit,proposedAction:disposition,proposedActionReason:limit,discoveredVariants:variants,observedRuns:observed,result:observed.length?'See observedRuns; skips and failures retained':'NOT RUN',notRunReason:observed.length?null:limit,variantJoinStatus:variants.length?'EXACT FILE/REGISTRATION LINE JOIN; loop variants listed':c.file.endsWith('m5-ai-development.spec.ts')?'FROZEN EXCLUDED':'PENDING collection join'};
});
fs.writeFileSync(path.join(base,'e2e-test-map.json'),JSON.stringify({capturedAt:new Date().toISOString(),declarations:e2eCases.length,maintainedResolvedVariants:collected.length,frozenDeclarations:4,cases:e2eCases,limit:'Discovery expectedStatus passed is not execution PASS. Every actual attempt is retained; latest result does not erase earlier failure. Nested callback scope/setup may exceed scanned literals; source files reviewed before chosen executions.'},null,2)+'\n');
