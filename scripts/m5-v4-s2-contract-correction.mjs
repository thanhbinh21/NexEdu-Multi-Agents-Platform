// Bounded normal development API evidence; credentials never enter the ledger.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
import { PrismaClient } from '../services/course-service/src/generated/prisma/index.js';
import { resolveAndVerifyDevelopmentTargets } from './lib/development-targets.mjs';

const base = 'scripts/fixtures/';
const corpusPath = base + 'm5-v4-development-corpus.json';
const protocolPath = base + 'm5-v4-s2-contract-correction-protocol.json';
const fixturePath = base + 'm5-v4-dev-runtime-fixture.json';
const ledgerPath = base + 'm5-v4-s2-contract-correction.jsonl';
const preparationPath = base + 'm5-v4-runtime-preparation.json';
const env = parseEnv(fs.readFileSync('.env', 'utf8'));
const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
corpus.positiveTasks = corpus.positiveTasks.filter(task => task.lane === 'S2');
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const args = new Set(process.argv.slice(2));
const mode = args.has('--measure') ? 'measure' : null;
if (!mode) throw Error('CHOOSE_PREPARE_MEASURE_CLEANUP');
const safeWrite = (path, value) => fs.writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const sources = corpus.sourceSnapshots;
for (const s of sources) {
  if (sha(s.excerpt) !== s.excerptSha256 || sha(JSON.stringify({ uri: s.uri, version: s.version, locator: s.locator || null })) !== s.sourceId) throw Error('CORPUS_HASH_MISMATCH');
}
for (const fact of corpus.factOracle) if (!sources.find(s => s.sourceId === fact.sourceId)?.excerpt.includes(fact.quote)) throw Error('ORACLE_QUOTE_MISMATCH');
const { PrismaPg } = createRequire(new URL('../services/course-service/package.json', import.meta.url))('@prisma/adapter-pg');
const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['course']);
const dbUrl = new URL(connectionString); const sslMode = dbUrl.searchParams.get('sslmode');
dbUrl.searchParams.delete('sslmode'); dbUrl.searchParams.delete('channel_binding');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl.toString(), ssl: sslMode ? { rejectUnauthorized: !['require', 'prefer', 'no-verify'].includes(sslMode) } : undefined }) });
const key = 'M5_AI_ACCEPTANCE';
let measurementOpened = false;
const preparation = { classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', observedAt: new Date().toISOString(), providerCalls: 0, checks: [] };
function check(name, pass) { preparation.checks.push({ name, pass: Boolean(pass) }); if (!pass) throw Error('PREPARATION_' + name); }
async function call(route, body, token, method = 'POST') {
  const response = await fetch('http://localhost:8000' + route, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(45_000) });
  const json = await response.json(); return { status: response.status, data: json.data };
}
async function login(emailEnv) {
  const r = await call('/auth/login', { email: env[emailEnv], password: env.E2E_PASSWORD });
  if (r.status !== 200 || !r.data?.accessToken) { preparation.checks.push({ name: 'LOGIN_' + emailEnv, status: r.status, tokenPresent: Boolean(r.data?.accessToken) }); throw Error('DEVELOPMENT_LOGIN_FAILED'); }
  return { token: r.data.accessToken, userId: r.data.user.id };
}
function sourceMetadata(s) { return { title: s.title, uri: s.uri, version: s.version, locator: s.locator, reviewedAt: new Date().toISOString(), useBasis: 'ORIGINAL_PLATFORM_CONTENT', attribution: 'NexEdu synthetic development fixture' }; }
function sourceBundle(ids) { return sources.filter(s => ids.includes(s.sourceId)).map(s => ({ title: s.title, uri: s.uri, version: s.version, locator: s.locator, excerpt: s.excerpt })); }
async function getDraft(f, token) { const r = await call(`/course/api/creator/goal-pack-versions/${f.versionId}`, null, token, 'GET'); if (r.status !== 200) throw Error('DRAFT_UNAVAILABLE'); return r.data; }
function append(value) { fs.appendFileSync(ledgerPath, JSON.stringify(value) + '\n'); }
try {
  if (mode === 'prepare') {
    if (fs.existsSync(fixturePath) || await db.goalLearningPack.findUnique({ where: { key }, select: { id: true } })) throw Error('EXISTING_FIXTURE_NOT_OVERWRITTEN');
    const admin = await login('E2E_ADMIN_EMAIL'); const owner = await login('E2E_INSTRUCTOR_EMAIL'); const learner = await login('E2E_STUDENT_FREE_EMAIL');
    const fields = { ...corpus.manualBaseline.fields, summary: corpus.positiveTasks.find(t => t.request.operation === 'rewrite').request.selectedFieldText };
    const metadata = sources.map(sourceMetadata);
    const unit = { key: 'HTTP_V4', title: 'M5 synthetic HTTP development Unit', order: 0, conceptKey: 'm5-http-v4', ...fields, sourceReferences: metadata, freshnessAt: new Date().toISOString(), estimatedMinutes: 5, prerequisiteKeys: [], assessmentBlueprint: { claims: [], rubric: [] }, practiceItems: [] };
    const created = await call('/course/api/creator/goal-packs', { key, title: 'M5 v4 development fixture', description: 'Technical synthetic scenario, not human validation', goalId: 'FOUNDATION', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: metadata, units: [unit] }, owner.token);
    check('CREATE_OWNED_DRAFT', created.status === 201);
    const f = { key, versionId: created.data.id, ownerUserId: owner.userId, ownerEmailEnv: 'E2E_INSTRUCTOR_EMAIL', createdAt: new Date().toISOString(), corpusSha256: sha(fs.readFileSync(corpusPath)) };
    let draft = await getDraft(f, owner.token); f.unitId = draft.units[0].id; f.creatorUnitId = f.unitId;
    // Persist recovery ownership immediately; a preparation failure remains cleanable.
    safeWrite(fixturePath, f);
    for (const s of sources) {
      const reviewed = await call(`/course/api/admin/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-review`, { expectedUpdatedAt: draft.updatedAt, referenceId: s.sourceId, excerpt: s.excerpt, dataClass: 'SYNTHETIC', rightsConfirmed: true, externalProcessingAllowed: true, providers: ['gemini', 'groq'] }, admin.token);
      check('EDITORIAL_REVIEW_' + s.sourceId.slice(0, 8), reviewed.status === 200);
      const granted = await call(`/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-grant`, { expectedUpdatedAt: reviewed.data.updatedAt, referenceId: s.sourceId, expectedExcerptHash: s.excerptSha256, allow: true }, owner.token);
      check('EXPLICIT_OWNER_GRANT_' + s.sourceId.slice(0, 8), granted.status === 200);
      draft = await getDraft(f, owner.token);
    }
    const approvedUnit = await db.learningUnit.findUniqueOrThrow({ where: { id: f.unitId } });
    // Separate manually authored publication fixture. No generated output is published.
    const ownedVersion = await db.goalLearningPackVersion.findUniqueOrThrow({ where: { id: f.versionId }, select: { packId: true } });
    const published = await db.goalLearningPackVersion.create({ data: { packId: ownedVersion.packId, version: 2, goalId: 'FOUNDATION', title: 'M5 synthetic manual published fixture', status: 'PUBLISHED', ownerId: owner.userId, publishedAt: new Date(), sourceReferences: metadata } });
    const publishedUnit = await db.learningUnit.create({ data: { packVersionId: published.id, key: 'HTTP_V4_PUBLIC_CONTENT', title: unit.title, order: 0, conceptKey: unit.conceptKey, ...fields, sourceReferences: approvedUnit.sourceReferences, estimatedMinutes: 5, assessmentBlueprint: {}, practiceItems: [] } });
    f.learnerVersionId = published.id; f.learnerUnitId = publishedUnit.id; f.ownerUserId = owner.userId; safeWrite(fixturePath, f);
    const config = await call('/course/api/creator/draft-assistance/config', null, owner.token, 'GET'); check('CREATOR_SAFE_OFF', config.data?.enabled === false);
    const disabled = await call(`/course/api/learning-units/${f.learnerUnitId}/assistance`, { intent: 'SUMMARY' }, learner.token); check('LEARNER_SAFE_OFF', disabled.status === 200 && disabled.data.status === 'DISABLED');
    const publicPack = await call('/course/api/public/goal-packs/' + key, null, null, 'GET'); check('HIDDEN_SYNTHETIC_PACK', publicPack.status === 404);
    const invalid = await call(`/course/api/learning-units/${f.learnerUnitId}/assistance`, { intent: 'SUMMARY', question: 'PRIVATE TEST QUESTION' }, learner.token); check('STRICT_LEARNER_BOUNDARY', invalid.status === 400);
    safeWrite(preparationPath, preparation); console.log(JSON.stringify({ mode, checks: preparation.checks.length, pass: true, providerCalls: 0 }));
  } else if (mode === 'measure') {
    const previousRows = fs.readFileSync(base + 'm5-v4-runtime-acceptance.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
    const uiRows = fs.readFileSync(base + 'm5-v4-ui-acceptance.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
    if (uiRows.filter(row => row.event === 'UI_CASE_RESULT').length !== 2) throw Error('UI_MEASUREMENT_MUST_FINISH_FIRST');
    if (previousRows.at(-1)?.event !== 'RUN_END' || corpus.positiveTasks.some(task => { const results = previousRows.filter(row => row.event === 'TASK_RESULT' && row.taskId === task.id); return results.length !== 1 || results[0].httpStatus !== 400 || results[0].attemptCount !== 0; })) throw Error('S2_PRIOR_ZERO_PROVIDER_CONTRACT_FAILURE_REQUIRED');
    if (!args.has('--rotation-confirmed') || !args.has('--free-plans-confirmed')) throw Error('USER_CREDENTIAL_CONFIRMATION_REQUIRED');
    const protocol = JSON.parse(fs.readFileSync(protocolPath, 'utf8'));
    if (protocol.status !== 'MAIN_REVIEWED_FROZEN' || protocol.corpus.sha256 !== sha(fs.readFileSync(corpusPath))) throw Error('PROTOCOL_CORPUS_CHANGED');
    if (!protocol.frozenFiles || Object.keys(protocol.frozenFiles).length < 10) throw Error('MISSING_FROZEN_SOURCE_MANIFEST');
    for (const [p, h] of Object.entries(protocol.frozenFiles)) if (sha(fs.readFileSync(p)) !== h) throw Error('FROZEN_SOURCE_CHANGED');
    const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    if (f.corpusSha256 !== sha(fs.readFileSync(corpusPath))) throw Error('FIXTURE_CORPUS_CHANGED');
    const owner = await login(f.ownerEmailEnv); const learner = await login('E2E_STUDENT_FREE_EMAIL');
    const localConfig = parseEnv(fs.readFileSync('services/course-service/.env', 'utf8'));
    if (localConfig.NODE_ENV === 'production' || localConfig.DRAFT_ASSISTANCE_ENABLED !== 'true' || localConfig.UNIT_EXPLANATION_ENABLED !== 'true' || localConfig.DRAFT_ASSISTANCE_FALLBACK_ENABLED !== 'true' || !localConfig.GEMINI_API_KEY || !localConfig.GROQ_API_KEY || JSON.stringify(JSON.parse(localConfig.UNIT_EXPLANATION_PROVIDER_CANDIDATES || 'null')) !== JSON.stringify(protocol.candidateOrder)) throw Error('MEASUREMENT_CONFIG_MISMATCH');
    const configuredS2 = [
      { provider: 'gemini', model: localConfig.DRAFT_ASSISTANCE_GEMINI_MODEL },
      { provider: 'gemini', model: localConfig.DRAFT_ASSISTANCE_GEMINI_CONTROL_MODEL },
      { provider: 'groq', model: localConfig.DRAFT_ASSISTANCE_GROQ_MODEL },
    ];
    if (localConfig.DRAFT_ASSISTANCE_PROVIDER !== 'gemini' || JSON.stringify(configuredS2) !== JSON.stringify(protocol.candidateOrder)) throw Error('S2_MODEL_ORDER_MISMATCH');
    const config = await call('/course/api/creator/draft-assistance/config', null, owner.token, 'GET');
    if (config.status !== 200 || !config.data?.enabled || config.data.model !== protocol.candidateOrder[0].model) throw Error('LIVE_CONFIG_MISMATCH');
    const fd = fs.openSync(ledgerPath, 'wx'); fs.closeSync(fd); measurementOpened = true;
    append({ event: 'RUN_START', classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', observedAt: new Date().toISOString(), corpusSha256: f.corpusSha256, protocolSha256: sha(fs.readFileSync(protocolPath)), frozenFiles: protocol.frozenFiles, fixtureSha256: sha(fs.readFileSync(fixturePath)), credentialRotation: 'PO_CONFIRMED_REVOKED_ROTATED_NEW_ENV', billingAuthorized: false, runClaim: 'API_LEDGER_EXCLUSIVE_CREATE_UI_REQUIRES_RUN_END' });
    let postCount = 0; let previousStart = Math.max(0, ...[...previousRows, ...uiRows].filter(row => row.event === 'TASK_START' || row.event === 'UI_CASE_CLAIM').map(row => Date.parse(row.observedAt))); const completedTasks = new Set();
    for (const task of corpus.positiveTasks) {
      const wait = 65_000 - (Date.now() - previousStart); if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      for (const [p, h] of Object.entries(protocol.frozenFiles)) if (sha(fs.readFileSync(p)) !== h) throw Error('FROZEN_SOURCE_CHANGED_DURING_RUN');
      previousStart = Date.now();
      const requestId = task.request.requestId;
      append({ event: 'TASK_START', taskId: task.id, requestId: task.lane === 'S2' ? requestId : null, observedAt: new Date().toISOString() });
      let result; let attempts = []; let failureCode; let response;
      try {
        if (task.lane === 'S2') {
          const draft = await getDraft(f, owner.token);
          const { sourceIds, selectedFieldText, ...request } = task.request;
          result = await call(`/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/draft-assistance`, { ...request, requestId, expectedUpdatedAt: draft.updatedAt, sourceBundle: sourceBundle(sourceIds) }, owner.token);
          const row = await db.draftAssistanceProposal.findUnique({ where: { requestId: sha(JSON.stringify([owner.userId, requestId])) } });
          attempts = row?.usage?.attempts || []; failureCode = row?.usage?.failureCode; response = result.data;
          if (row?.status === 'PROPOSED') response = { ...response, operation: task.request.operation };
        } else {
          result = await call(`/course/api/learning-units/${f.learnerUnitId}/assistance`, task.request.body, learner.token);
          attempts = result.data?.attempts || []; failureCode = result.data?.reason; response = result.data;
        }
        postCount += attempts.length;
        append({ event: 'TASK_RESULT', taskId: task.id, httpStatus: result.status, latencyMs: Date.now() - previousStart, attempts, attemptCount: attempts.length, failureCode: failureCode || null, response, factualReview: 'MAIN_REVIEW_PENDING', productionQualified: false });
        completedTasks.add(task.id);
        if (postCount > 20) throw Error('API_POST_BUDGET_EXCEEDED');
      } catch (error) {
        append({ event: 'TASK_LOCAL_ERROR', taskId: task.id, latencyMs: Date.now() - previousStart, code: error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'LOCAL_RUNTIME_ERROR' });
        for (const pending of corpus.positiveTasks) if (!completedTasks.has(pending.id) && pending.id !== task.id) append({ event: 'TASK_NOT_RUN', taskId: pending.id, reason: 'RUN_INTERRUPTED' });
        throw error;
      }
    }
    if (completedTasks.size !== corpus.positiveTasks.length) throw Error('INCOMPLETE_API_RUN');
    append({ event: 'RUN_END', observedAt: new Date().toISOString(), completedTaskIds: [...completedTasks], apiPostCount: postCount, productionQualified: false });
    console.log(JSON.stringify({ mode, apiPostCount: postCount, evidence: ledgerPath, productionQualified: false }));
  } else {
    const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    const pack = await db.goalLearningPack.findUnique({ where: { key }, select: { id: true, ownerId: true } });
    if (pack && pack.ownerId !== f.ownerUserId) throw Error('CLEANUP_OWNER_MISMATCH');
    if (pack) await db.goalLearningPack.delete({ where: { id: pack.id } });
    safeWrite(base + 'm5-v4-runtime-cleanup.json', { observedAt: new Date().toISOString(), fixtureKey: key, deleted: Boolean(pack), flagsRestoration: 'MAIN_VERIFICATION_REQUIRED' });
    console.log(JSON.stringify({ mode, cleaned: Boolean(pack) }));
  }
} catch (error) {
  const code = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'LOCAL_RUNTIME_ERROR';
  if (mode === 'prepare') { preparation.failureCode = code; safeWrite(preparationPath, preparation); }
  if (measurementOpened) append({ event: 'RUN_FAILED', code });
  console.log(JSON.stringify({ mode, code })); process.exitCode = 1;
} finally {
  if (mode === 'prepare') fs.appendFileSync(base + 'm5-v4-runtime-preparation-attempts.jsonl', JSON.stringify(preparation) + '\n');
  await db.$disconnect();
}
